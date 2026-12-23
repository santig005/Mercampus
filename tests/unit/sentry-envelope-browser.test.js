// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FAKE_DSN, PII, envelopes, leaked, sentEvents, sentItemTypes, withRecordingTransport,
} from '../sentry-recorder.js';

// By path: Vitest resolves the package to its node build even under jsdom.
vi.mock('@sentry/nextjs', async () =>
  withRecordingTransport(
    await import('../../node_modules/@sentry/nextjs/build/cjs/index.client.js')
  )
);

const PAGE = `/antojos/sellers/${PII.mongoId}?email=${PII.encodedEmail}&product=${PII.search}`;

let Sentry;

beforeAll(async () => {
  process.env.NEXT_PUBLIC_SENTRY_DSN = FAKE_DSN;
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
  window.history.replaceState({}, '', PAGE);
  // Without a release the SDK discards sessions, and the test below proves nothing.
  window.SENTRY_RELEASE = { id: 'test-release' };
  Sentry = await import('@sentry/nextjs');
  await import('@/instrumentation-client');
  // T-208: the SDK arrives after the page, not with it.
  await vi.waitFor(() => expect(Sentry.getClient()).toBeDefined());
});

beforeEach(() => {
  envelopes.length = 0;
});

afterAll(async () => {
  await Sentry.close(100);
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  vi.unstubAllGlobals();
});

describe('what the browser SDK would send', () => {
  it('sends an error without the page query, the user or what was clicked', async () => {
    Sentry.setUser({ id: PII.clerkId, email: PII.email, username: PII.name });
    document.body.innerHTML = `<button aria-label="${PII.name}" title="${PII.email}">x</button>`;
    document.querySelector('button').click();
    await fetch(`/api/sellers/${PII.mongoId}?email=${PII.encodedEmail}`, {
      method: 'POST', body: PII.body,
    });
    window.history.pushState({}, '', `/antojos?product=${PII.search}#${PII.encodedEmail}`);
    window.history.pushState({}, '', PAGE);

    Sentry.captureException(new Error(`Could not load ${PII.email}`));
    await Sentry.flush(2000);

    expect(sentEvents()).toHaveLength(1);
    expect(leaked()).toEqual([]);

    const [event] = sentEvents();
    expect(event.exception.values[0].value).toBe('Could not load [redacted]');
    expect(event.exception.values[0].stacktrace.frames.length).toBeGreaterThan(0);
    expect(event.request.url).toMatch(/\/antojos\/sellers\/\[id\]$/);
    // Tells Sentry not to fill in the address from the connection.
    expect(event.sdk.settings.infer_ip).toBe('never');
    expect(event.breadcrumbs.map(({ category }) => category)).toEqual(
      expect.arrayContaining(['fetch', 'navigation'])
    );
    expect(event.breadcrumbs.find(({ category }) => category === 'fetch').data).toMatchObject({
      url: '/api/sellers/[id]', method: 'POST', status_code: 500,
    });
  });

  it('sends no session, which would carry the user id', async () => {
    Sentry.setUser({ id: PII.email });
    document.dispatchEvent(new Event('visibilitychange'));
    // The session waits for the page to be idle, one second at most.
    await new Promise(resolve => setTimeout(resolve, 1500));
    Sentry.setUser({ id: PII.clerkId });
    await Sentry.flush(2000);

    expect(sentItemTypes().filter(type => type !== 'client_report')).toEqual([]);
  });

  it('records no replay', () => {
    expect(Sentry.getClient().getIntegrationByName('Replay')).toBeUndefined();
  });
});
