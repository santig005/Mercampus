import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import {
  FAKE_DSN, PII, envelopes, leaked, sentEvents, withRecordingTransport,
} from '../sentry-recorder.js';

// The build Next picks for src/middleware on the edge runtime. By path,
// because the package only exposes it under the `edge` export condition.
vi.mock('@sentry/nextjs', async () =>
  withRecordingTransport(
    await import('../../node_modules/@sentry/nextjs/build/cjs/edge/index.js')
  )
);

const Sentry = await import('@sentry/nextjs');
const { register, onRequestError } = await import('@/instrumentation');

beforeAll(async () => {
  process.env.SENTRY_DSN = FAKE_DSN;
  await register();
});

afterAll(async () => {
  await Sentry.close(100);
  delete process.env.SENTRY_DSN;
});

it('the edge SDK sends an error without anything that identifies the person', async () => {
  Sentry.setUser({ id: PII.clerkId, email: PII.email, ip_address: PII.ip });
  onRequestError(
    new Error('Middleware failed'),
    {
      path: `/antojos/sellers/${PII.mongoId}?email=${PII.encodedEmail}&q=${PII.search}`,
      method: 'GET',
      headers: {
        authorization: `Bearer ${PII.bearer}`,
        cookie: `__session=${PII.cookie}; prefs=${PII.cookie}`,
        'x-forwarded-for': PII.ip,
        'x-custom': PII.email,
      },
    },
    { routerKind: 'App Router', routePath: '/antojos/sellers/[id]', routeType: 'middleware' }
  );
  await Sentry.flush(2000);

  expect(sentEvents()).toHaveLength(1);
  expect(leaked()).toEqual([]);
  expect(envelopes.join('')).toContain('Middleware failed');
  expect(sentEvents()[0].transaction).toBe('GET /antojos/sellers/[id]');
  expect(sentEvents()[0].exception.values[0].stacktrace.frames.length).toBeGreaterThan(0);
});
