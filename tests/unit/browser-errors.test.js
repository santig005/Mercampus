// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startBrowserErrors } from '@/lib/browser-errors';
import { getErrorReporter, setErrorReporter } from '@/lib/error-reporter';

const sentry = {
  addBreadcrumb: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
};
const startSentry = vi.fn(() => sentry);
const loadSentry = vi.fn(async () => ({ startSentry }));

const pageIs = readyState =>
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(readyState);
const crash = error => window.dispatchEvent(new ErrorEvent('error', { error, message: 'x' }));

// Removes the window listeners of a start() whose Sentry never arrived.
let cleanUp;
beforeEach(() => {
  const add = vi.spyOn(window, 'addEventListener');
  cleanUp = () => add.mock.calls.forEach(([type, fn]) => window.removeEventListener(type, fn));
});

afterEach(() => {
  cleanUp();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  setErrorReporter(undefined);
});

describe('browser errors before Sentry is there (T-208)', () => {
  it('waits for the page to load before it downloads anything', async () => {
    pageIs('loading');
    startBrowserErrors('dsn', loadSentry);
    expect(loadSentry).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(startSentry).toHaveBeenCalledWith('dsn'));
    expect(getErrorReporter()).toBe(sentry);
  });

  it('downloads at once when something breaks first, and hands it over', async () => {
    pageIs('loading');
    startBrowserErrors('dsn', loadSentry);
    const error = new Error('broke while loading');
    getErrorReporter().addBreadcrumb({ message: 'before' });
    crash(error);

    await vi.waitFor(() => expect(sentry.captureException).toHaveBeenCalledTimes(1));
    expect(sentry.captureException).toHaveBeenCalledWith(error, {
      mechanism: { handled: false, type: 'auto.browser.global_handlers.onerror' },
    });
    expect(sentry.addBreadcrumb).toHaveBeenCalledWith({
      message: 'before',
      timestamp: expect.any(Number),
    });
    expect(sentry.addBreadcrumb.mock.invocationCallOrder[0]).toBeLessThan(
      sentry.captureException.mock.invocationCallOrder[0]
    );
  });

  it('keeps a rejected promise and a logged message too', async () => {
    pageIs('loading');
    startBrowserErrors('dsn', loadSentry);
    const reason = new Error('rejected');
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
    getErrorReporter().captureMessage('logged', { level: 'error' });

    await vi.waitFor(() => expect(sentry.captureMessage).toHaveBeenCalledTimes(1));
    expect(sentry.captureException).toHaveBeenCalledWith(reason, expect.anything());
  });

  it('leaves the window to Sentry once it is there, so nothing is sent twice', async () => {
    pageIs('complete');
    startBrowserErrors('dsn', loadSentry);
    await vi.waitFor(() => expect(getErrorReporter()).toBe(sentry));
    // Stands for Sentry's own; with none, Vitest reports the error as its own.
    window.addEventListener('error', () => {});
    crash(new Error('later'));
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('keeps the errors when the download fails, and sends them at the next try', async () => {
    pageIs('loading');
    loadSentry.mockRejectedValueOnce(new Error('offline'));
    startBrowserErrors('dsn', loadSentry);
    crash(new Error('first'));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(sentry.captureException).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(sentry.captureException).toHaveBeenCalledTimes(1));
    expect(loadSentry).toHaveBeenCalledTimes(2);
  });
});
