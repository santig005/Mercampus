import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setErrorReporter } from '@/lib/error-reporter';
import { logger } from '@/lib/logger';

const Sentry = {
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  addBreadcrumb: vi.fn(),
};

describe('logger -> Sentry bridge', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    setErrorReporter(Sentry);
  });

  afterEach(() => {
    vi.resetAllMocks();
    setErrorReporter(undefined);
    delete process.env.LOG_LEVEL;
  });

  it('reports nothing when Sentry was never initialized', () => {
    setErrorReporter(undefined);
    process.env.LOG_LEVEL = 'error';

    logger.error('fallo al guardar', new Error('conexión rechazada'));
    logger.warn('reintentando');

    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
  });

  it('captureException when the context is an Error, once Sentry is initialized', () => {
    process.env.LOG_LEVEL = 'error';
    const error = new Error('conexión rechazada');

    logger.error('fallo al guardar', error);

    expect(Sentry.captureException).toHaveBeenCalledWith(error, expect.anything());
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });

  it('captureMessage when the context is not an Error', () => {
    process.env.LOG_LEVEL = 'error';

    logger.error('rechazado', { status: 403, sellerId: 'xyz' });

    expect(Sentry.captureMessage).toHaveBeenCalledWith('rechazado', expect.anything());
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('captureMessage when there is no context at all', () => {
    process.env.LOG_LEVEL = 'error';

    logger.error('algo falló sin más detalle');

    expect(Sentry.captureMessage).toHaveBeenCalledWith('algo falló sin más detalle', expect.anything());
  });

  it('warn adds a breadcrumb instead of capturing an event', () => {
    process.env.LOG_LEVEL = 'warn';

    logger.warn('reintentando', { attempt: 2 });

    expect(Sentry.addBreadcrumb).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });

  it('debug and info never reach Sentry, initialized or not', () => {
    process.env.LOG_LEVEL = 'debug';

    logger.debug('detalle');
    logger.info('informativo');

    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
  });

  it('a level below the configured threshold never reaches Sentry either', () => {
    process.env.LOG_LEVEL = 'error';

    logger.warn('por debajo del umbral');

    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
  });
});
