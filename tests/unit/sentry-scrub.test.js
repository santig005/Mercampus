import { describe, expect, it } from 'vitest';

import { scrubBreadcrumb, scrubSentryEvent } from '@/lib/sentry';

// CLAUDE.md rule 6: no secret, no PII leaves this app. `dataCollection`
// (src/lib/sentry.ts) already keeps most of this off the event, but a
// dependency or our own code can still attach it, so the scrubber has to
// work on its own. tests/unit/sentry-envelope-*.test.js cover both together.
const scrubMessage = message => scrubSentryEvent({ message }).message;

describe('scrubSentryEvent', () => {
  it('keeps only the method and the path of a request', () => {
    const event = {
      request: {
        method: 'POST',
        url: 'https://mercampus.example/api/sellers?email=ana%40uni.example#top',
        query_string: 'email=ana%40uni.example',
        data: { businessName: 'Arepas Ana' },
        cookies: { __session: 'abc' },
        headers: { Authorization: 'Bearer secret', 'Content-Type': 'application/json' },
        env: { REMOTE_ADDR: '190.24.7.9' },
      },
    };

    expect(scrubSentryEvent(event).request).toEqual({
      method: 'POST',
      url: 'https://mercampus.example/api/sellers',
    });
  });

  it('drops the user, the server name, unknown contexts and unknown extras', () => {
    const event = {
      user: { id: 'user_abc123', email: 'ana@uni.example' },
      server_name: 'laptop-de-ana',
      contexts: { profile: { name: 'Ana' }, trace: { trace_id: 'a', data: { name: 'Ana' } } },
      extra: { arguments: ['Ana'], status: 403, detail: { name: 'Ana' } },
    };

    expect(scrubSentryEvent(event)).toEqual({
      contexts: { trace: { trace_id: 'a' } },
      extra: { status: 403 },
    });
  });

  it('drops local variables and keeps the frame, with script names intact', () => {
    const filename = 'app:///_next/static/chunks/app/global-error-0a1b2c3d4e5f6789.js';
    const event = {
      exception: {
        values: [
          {
            type: 'Error',
            value: 'boom',
            stacktrace: {
              frames: [
                { filename: `${filename}?dpl=1`, lineno: 3, vars: { email: 'ana@uni.example' } },
                { filename: 'https://mercampus.example/antojos?email=ana@uni.example', lineno: 1 },
              ],
            },
          },
        ],
      },
    };

    expect(scrubSentryEvent(event).exception.values[0].stacktrace.frames).toEqual([
      { filename, lineno: 3 },
      { filename: 'https://mercampus.example/antojos', lineno: 1 },
    ]);
  });

  it('leaves an event with nothing sensitive untouched', () => {
    const event = { message: 'algo falló', level: 'error', tags: { seller: 'xyz' } };

    expect(scrubSentryEvent(event)).toEqual(event);
  });

  it.each([
    ['an e-mail', 'no user ana.gomez+x@uni.example here', 'no user [redacted] here'],
    ['an encoded e-mail', 'no user ana%40uni.example', 'no user [redacted]'],
    ['a phone number', 'sent to +57 (300) 123-4567', 'sent to [redacted]'],
    ['an IPv4 address', 'from 190.24.7.9', 'from [redacted]'],
    ['an IPv6 address', 'from 2800:e2:1:2::5', 'from [redacted]'],
    ['a Mongo id', 'GET /api/products/65f1a2b3c4d5e6f708192a3b', 'GET /api/products/[id]'],
    ['a Clerk id', 'no user_2abcDEFghiJKLmnoPQRstuVWXyz', 'no [id]'],
    ['a URL query', 'fetch https://a.example/b?name=Ana%20G failed', 'fetch https://a.example/b failed'],
    ['a password', 'mongodb+srv://ana:pw@db.example/x', 'mongodb+srv://[redacted]@db.example/x'],
    ['dumped JSON', 'Error: {"firstName": "Ana"}', 'Error: [redacted]'],
    ['cut-off JSON', 'Error: {"firstName": "Ana', 'Error: [redacted]'],
    ['a quoted value', 'Cast failed for value "Ana" at path "_id"', 'Cast failed for value [redacted] at path [redacted]'],
    ['a Mongoose value', 'Validator failed for path `phone` with value `Ana`', 'Validator failed for path `phone` with value [redacted]'],
  ])('removes %s from free text', (_name, message, expected) => {
    expect(scrubMessage(message)).toBe(expected);
  });

  it.each([
    "Cannot read properties of undefined (reading 'name')",
    'Request failed with status 500 after 3000 ms',
    'GET /api/products/[id]',
  ])('leaves a useful message alone: %s', message => {
    expect(scrubMessage(message)).toBe(message);
  });
});

describe('scrubBreadcrumb', () => {
  it.each(['console', 'ui.click', 'ui.input', undefined])('drops category %s', category => {
    expect(scrubBreadcrumb({ category, message: 'Ana' })).toBeNull();
  });

  it('keeps the address of a request without its query', () => {
    const data = { method: 'GET', url: '/api/products?product=Ana', status_code: 500, body: 'Ana' };

    expect(scrubBreadcrumb({ category: 'fetch', type: 'http', data })).toEqual({
      category: 'fetch',
      type: 'http',
      data: { method: 'GET', url: '/api/products', status_code: 500 },
    });
  });
});
