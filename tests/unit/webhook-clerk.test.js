// T-188: every answer of the Clerk webhook, without a database.
// tests/integration/webhook-clerk.test.js covers what it writes.
import { Webhook } from 'svix';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as route from '@/app/api/webhooks/route';

const mocks = vi.hoisted(() => ({
  headers: new Map(),
  createOrUpdateUser: vi.fn(),
  deleteUser: vi.fn(),
}));
vi.mock('next/headers', () => ({
  headers: async () => ({ get: name => mocks.headers.get(name) ?? null }),
}));
vi.mock('@/utils/lib/createUser', () => ({
  createOrUpdateUser: mocks.createOrUpdateUser,
  deleteUser: mocks.deleteUser,
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

// Generated here, only for the test.
const SECRET = `whsec_${Buffer.from('mercampus-test-secret-32bytes!!').toString('base64')}`;

const send = async (event, { signature, without } = {}) => {
  const body = JSON.stringify(event);
  const now = new Date();
  mocks.headers = new Map([
    ['svix-id', 'msg_test'],
    ['svix-timestamp', String(Math.floor(now.getTime() / 1000))],
    ['svix-signature', signature ?? new Webhook(SECRET).sign('msg_test', now, body)],
  ]);
  mocks.headers.delete(without);
  const response = await route.POST(
    new Request('http://localhost/api/webhooks', { method: 'POST', body })
  );
  return [response.status, await response.text()];
};
const USER = {
  id: 'user_1',
  first_name: null,
  last_name: null,
  email_addresses: [{ email_address: 'ana@example.test' }],
  image_url: 'https://img.test/ana.png',
};
const untouched = () => {
  expect(mocks.createOrUpdateUser).not.toHaveBeenCalled();
  expect(mocks.deleteUser).not.toHaveBeenCalled();
};

beforeEach(() => vi.stubEnv('WEBHOOK_SECRET', SECRET));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it('only answers POST', () => {
  expect(Object.keys(route)).toEqual(['POST']);
});

it('throws when the secret is not set', async () => {
  vi.stubEnv('WEBHOOK_SECRET', '');
  await expect(send({ type: 'user.created', data: USER })).rejects.toThrow('WEBHOOK_SECRET');
  untouched();
});

it.each(['svix-id', 'svix-timestamp', 'svix-signature'])('400 without %s', async without => {
  expect(await send({ type: 'user.created', data: USER }, { without })).toEqual([
    400,
    'Error occured -- no svix headers',
  ]);
  untouched();
});

it('400 with a bad signature', async () => {
  expect(await send({ type: 'user.deleted', data: USER }, { signature: 'v1,bad' })).toEqual([
    400,
    'Error occured',
  ]);
  untouched();
});

describe.each(['user.created', 'user.updated'])('%s', type => {
  it('passes the fields on as they come', async () => {
    expect(await send({ type, data: USER })).toEqual([200, 'User is created or updated']);
    expect(mocks.createOrUpdateUser.mock.calls).toEqual([
      ['user_1', null, null, USER.email_addresses, USER.image_url],
    ]);
  });

  it('400 when it cannot be saved, so that Clerk sends it again', async () => {
    mocks.createOrUpdateUser.mockRejectedValue(new Error('down'));
    expect(await send({ type, data: USER })).toEqual([400, 'Error occured']);
  });
});

describe('user.deleted', () => {
  it('deletes by id', async () => {
    expect(await send({ type: 'user.deleted', data: { id: 'user_1' } })).toEqual([
      200,
      'User is deleted',
    ]);
    expect(mocks.deleteUser.mock.calls).toEqual([['user_1']]);
  });

  it('deletes nobody without an id', async () => {
    expect(await send({ type: 'user.deleted', data: { deleted: true } })).toEqual([200, '']);
    untouched();
  });

  it('400 when it fails', async () => {
    mocks.deleteUser.mockRejectedValue(new Error('down'));
    expect(await send({ type: 'user.deleted', data: { id: 'user_1' } })).toEqual([
      400,
      'Error occured',
    ]);
  });
});

it('an event it does not know: 200, and nothing happens', async () => {
  expect(await send({ type: 'session.created', data: { id: 'sess_1' } })).toEqual([200, '']);
  untouched();
});
