import http from 'node:http';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FAKE_DSN, PII, envelopes, leaked, sentEvents, sentItemTypes, withRecordingTransport,
} from '../sentry-recorder.js';

vi.mock('@sentry/nextjs', async importOriginal => withRecordingTransport(await importOriginal()));

const Sentry = await import('@sentry/nextjs');
const { register, onRequestError } = await import('@/instrumentation');
const { logger } = await import('@/lib/logger');

const PATH = `/api/sellers/${PII.mongoId}?email=${PII.encodedEmail}&q=${PII.search}`;

// A real server and a real request: the SDK reads the cookies, the body and
// the address on its own, the way it does under `next start`.
async function request(handler) {
  const server = http.createServer(async (req, res) => {
    try {
      for await (const chunk of req) void chunk;
      await handler(req);
    } finally {
      res.end('ok');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await fetch(`http://127.0.0.1:${server.address().port}${PATH}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${PII.bearer}`,
        cookie: `__session=${PII.cookie}; prefs=${PII.cookie}`,
        'content-type': 'application/json',
        'x-forwarded-for': PII.ip,
        'x-custom': PII.email,
        referer: `https://mercampus.example${PATH}`,
      },
      body: JSON.stringify({ businessName: PII.body, email: PII.email }),
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  await Sentry.flush(2000);
}

beforeAll(async () => {
  process.env.SENTRY_DSN = FAKE_DSN;
  process.env.LOG_LEVEL = 'warn';
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await register();
});

beforeEach(() => {
  envelopes.length = 0;
});

afterAll(async () => {
  await Sentry.close(100);
  delete process.env.SENTRY_DSN;
  delete process.env.LOG_LEVEL;
});

describe('what the node SDK would send', () => {
  it('sends an error from a request without anything that identifies the person', async () => {
    await request(async req => {
      Sentry.setUser({
        id: PII.clerkId, email: PII.email, username: PII.name, ip_address: PII.ip,
      });
      onRequestError(
        new Error('Seller lookup failed'),
        { path: req.url, method: req.method, headers: req.headers },
        { routerKind: 'App Router', routePath: '/api/sellers/[id]', routeType: 'route' }
      );
    });

    expect(sentEvents()).toHaveLength(1);
    expect(leaked()).toEqual([]);

    const [event] = sentEvents();
    const [exception] = event.exception.values;
    expect(exception.value).toBe('Seller lookup failed');
    expect(exception.stacktrace.frames.at(-1).filename).toContain('sentry-envelope-node.test.js');
    expect(exception.stacktrace.frames.at(-1).lineno).toBeGreaterThan(0);
    expect(event.transaction).toBe('POST /api/sellers/[id]');
    expect(event.contexts.nextjs).toMatchObject({
      router_path: '/api/sellers/[id]', request_path: '/api/sellers/[id]',
    });
    expect(event).not.toHaveProperty('user');
    expect(event).not.toHaveProperty('server_name');
  });

  it('covers an error captured by hand inside a request', async () => {
    await request(async () => {
      Sentry.captureException(new Error('boom'), {
        extra: { seller: { name: PII.name, phone: PII.phone } },
        contexts: { form: { email: PII.email } },
        tags: { contact: PII.email },
      });
    });

    expect(sentEvents()).toHaveLength(1);
    expect(leaked()).toEqual([]);
    expect(sentEvents()[0].request).toMatchObject({ method: 'POST' });
    expect(sentEvents()[0].request.url).toMatch(/\/api\/sellers\/\[id\]$/);
  });

  it('covers messages, breadcrumbs and extras that come from the logger', async () => {
    await request(async () => {
      console.warn(`rendering for ${PII.name}`, { email: PII.email });
      logger.warn('retrying', { path: PATH, seller: PII.name, error: `no route for ${PII.phone}` });
      logger.error('Error creating user:', {
        error: `E11000 duplicate key error dup key: { email: "${PII.email}" }`,
        profile: { name: PII.name },
      });
      logger.error(JSON.stringify({ firstName: PII.name, emailAddress: PII.email }, null, 2));
    });

    expect(sentEvents()).toHaveLength(2);
    expect(leaked()).toEqual([]);
    const created = sentEvents().find(event => event.extra?.error);
    expect(created.extra.error).toBe('E11000 duplicate key error dup key: [redacted]');
    expect(created.breadcrumbs).toContainEqual(
      expect.objectContaining({
        category: 'log',
        message: 'retrying',
        data: { path: '/api/sellers/[id]', error: 'no route for [redacted]' },
      })
    );
  });

  it('sends no spans, even when the caller asks for them to be sampled', async () => {
    Sentry.continueTrace(
      { sentryTrace: `${'a'.repeat(32)}-${'b'.repeat(16)}-1`, baggage: undefined },
      () => Sentry.startSpan({ name: `GET ${PATH}`, attributes: { email: PII.email } }, () => {})
    );
    await Sentry.flush(2000);

    expect(sentItemTypes().filter(type => type !== 'client_report')).toEqual([]);
    expect(leaked()).toEqual([]);
  });

  it('sends no logs and no metrics', async () => {
    Sentry.logger.info(`signed in ${PII.email}`);
    Sentry.metrics.count('sign_in', 1, { attributes: { email: PII.email } });
    await Sentry.flush(2000);

    expect(sentItemTypes().filter(type => type !== 'client_report')).toEqual([]);
  });
});
