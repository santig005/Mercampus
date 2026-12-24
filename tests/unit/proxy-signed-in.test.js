// T-222: the login and register pages for someone who is already signed in.
// Clerk's session check is a stand-in here; tests/e2e/signed-in/auth-pages.spec.js
// does it with a real one.
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://mercampus.test';
const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', async original => ({
  ...(await original()),
  clerkMiddleware: handler => req => handler(async () => session, req),
}));
vi.mock('next-intl/middleware', () => ({
  default: () => () => new Response(null, { headers: { 'x-reached-intl': '1' } }),
}));

const { default: proxy } = await import('@/proxy');

const visit = (path, dest = 'document') =>
  proxy(new NextRequest(`${ORIGIN}${path}`, { headers: { 'sec-fetch-dest': dest } }));
const showsTheForm = res => expect(res.headers.get('x-reached-intl')).toBe('1');

beforeEach(() => {
  session.userId = 'user_1';
});

describe('signed in', () => {
  it.each([
    ['/auth/login', '/antojos'],
    ['/auth/register', '/antojos'],
    ['/en/auth/login', '/en/antojos'],
    ['/en/auth/register', '/en/antojos'],
    ['/auth/login?redirect_url=%2Fmarketplace%3Fq%3Da', '/marketplace?q=a'],
    [`/auth/login?redirect_url=${encodeURIComponent(`${ORIGIN}/en/antojos`)}`, '/en/antojos'],
  ])('%s goes to %s', async (path, destination) => {
    const res = await visit(path);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${ORIGIN}${destination}`);
  });

  it.each(['https://elsewhere.test/x', '//elsewhere.test', '/auth/login', '/api/products'])(
    'does not follow redirect_url=%s',
    async raw => {
      const res = await visit(`/auth/login?redirect_url=${encodeURIComponent(raw)}`);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/antojos`);
    }
  );

  it('a move inside the app still gets the form, so nobody bounces', async () =>
    showsTheForm(await visit('/auth/login?redirect_url=%2Fantojos%2Fproduct%2Fadd', 'empty')));

  it('other pages are left alone', async () => showsTheForm(await visit('/antojos')));
});

it('signed out: the form', async () => {
  session.userId = null;
  showsTheForm(await visit('/auth/login'));
});
