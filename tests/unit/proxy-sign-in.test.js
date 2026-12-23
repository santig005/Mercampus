// T-206: where the gate sends someone without a session. The real
// clerkMiddleware runs here, with made-up keys: a request that carries no
// cookie is signed out without asking Clerk's servers.
import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { PROTECTED_PATHS } from '@/lib/route-guards';

const ORIGIN = 'https://mercampus.test';

// Vitest cannot resolve next-intl's import of next/server. The marker shows
// when a request got as far as locale negotiation.
vi.mock('next-intl/middleware', () => ({
  default: () => () => new Response(null, { headers: { 'x-reached-intl': '1' } }),
}));

let proxy;
beforeAll(async () => {
  vi.stubEnv(
    'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
    `pk_test_${Buffer.from('example.clerk.accounts.dev$').toString('base64')}`
  );
  vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_made_up');
  vi.stubEnv('NEXT_PUBLIC_CLERK_SIGN_IN_URL', '/auth/login');
  ({ default: proxy } = await import('@/proxy'));
});

const visit = path => proxy(new NextRequest(`${ORIGIN}${path}`), {});

async function expectLogin(path, login) {
  const res = await visit(path);
  expect(res.status).toBe(307);
  expect(res.headers.get('x-reached-intl')).toBeNull();
  const location = new URL(res.headers.get('location'));
  expect(location.origin + location.pathname).toBe(`${ORIGIN}${login}`);
  expect(location.searchParams.get('redirect_url')).toBe(`${ORIGIN}${path}`);
}

describe('the gate sends people to the login in their language', () => {
  it.each([...PROTECTED_PATHS, '/admin/sellers', '/admin/reports'])('%s', async path => {
    await expectLogin(path, '/auth/login');
    await expectLogin(`/en${path}`, '/en/auth/login');
  });

  it('keeps the query', () =>
    expectLogin('/en/antojos/product/add?a=1&b=%2Fx', '/en/auth/login'));

  it('only a whole /en segment is English', () =>
    // Gated as Spanish: "/en" further along is not a locale.
    expectLogin('/antojos/product/add/en/x', '/auth/login'));
});

describe('everything else answers as before', () => {
  it.each(['/api/sellers/admin', '/api/reports/admin'])('%s is a 401', async path => {
    const res = await visit(path);
    expect(res.status).toBe(401);
    expect(res.headers.get('location')).toBeNull();
    expect(await res.json()).toEqual({ error: 'No autenticado.' });
  });

  it.each(['/api/products', '/antojos/sellers/panel', '/en/api/products'])(
    '%s is not gated here',
    async path => {
      const res = await visit(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    }
  );

  it.each(['/antojos', '/en/antojos', '/en/auth/login', '/en'])(
    '%s goes on to locale negotiation',
    async path => {
      expect((await visit(path)).headers.get('x-reached-intl')).toBe('1');
    }
  );
});
