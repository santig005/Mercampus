// @vitest-environment jsdom
// T-206: whoever is sent to the login comes back to where they were.
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminReportsPage from '@/app/admin/reports/page.jsx';
import AdminSellersPage from '@/app/admin/sellers/page.jsx';
import SellerPanelPage from '@/app/antojos/sellers/panel/page.jsx';
import Navbar from '@/components/header/Navbar';
import SideBar from '@/components/seller/SideBar';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

const { nav, router, redirect } = vi.hoisted(() => ({
  nav: { pathname: '/', search: '' },
  router: { push: vi.fn() },
  // The real one throws too: nothing after it runs.
  redirect: vi.fn(url => {
    throw new Error(`redirect ${url}`);
  }),
}));

vi.mock('next/navigation', () => ({
  redirect,
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ userId: null }),
  useSession: () => ({ isLoaded: true, session: null }),
  useUser: () => ({ user: null }),
  UserButton: () => null,
  SignOutButton: () => null,
}));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));
vi.mock('@/context/SellerContext', () => ({ useSeller: () => ({ seller: false }) }));
vi.mock('@/components/university/UniversitySelector', () => ({ default: () => null }));
vi.mock('@/server/orders/getSellerPanelStats', () => ({
  getSellerPanelStats: async () => ({ status: 'no-session' }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const ID = 'a'.repeat(24);

describe.each([
  ['the header button', Navbar, { es: es.Navbar.signInAria, en: en.Navbar.signInAria }],
  ['the sidebar entry', SideBar, { es: es.SideBar.signIn, en: en.SideBar.signIn }],
  // T-210
  [
    'the sidebar sign-up',
    SideBar,
    { es: es.SideBar.signUp, en: en.SideBar.signUp },
    '/auth/register',
  ],
])('%s', (_, Component, names, page = '/auth/login') => {
  it.each([
    ['es', `/antojos/${ID}`, '', `/auth/login?redirect_url=%2Fantojos%2F${ID}`],
    ['en', `/en/antojos/${ID}`, '', `/en/auth/login?redirect_url=%2Fen%2Fantojos%2F${ID}`],
    // A product opened over the list lives in the query.
    ['es', '/antojos', `producto=${ID}`, `/auth/login?redirect_url=%2Fantojos%3Fproducto%3D${ID}`],
    ['es', '/', '', '/auth/login'],
    ['en', '/en', '', '/en/auth/login'],
    ['en', '/en/auth/login', '', '/en/auth/login'],
  ])('%s %s?%s', (locale, pathname, search, expected) => {
    Object.assign(nav, { pathname, search });
    render(
      <NextIntlClientProvider locale={locale} messages={{ es, en }[locale]}>
        <Component />
      </NextIntlClientProvider>
    );
    const link = screen.getByRole('link', { name: names[locale], hidden: true });
    expect(link.getAttribute('href')).toBe(expected.replace('/auth/login', page));
  });
});

it.each([
  ['/admin/sellers', AdminSellersPage],
  ['/admin/reports', AdminReportsPage],
])('%s without a session', (path, Page) => {
  window.history.replaceState(null, '', path);
  render(<Page />);
  expect(router.push.mock.calls).toEqual([[`/auth/login?redirect_url=${encodeURIComponent(path)}`]]);
});

it('the sales panel without a session', async () => {
  await expect(SellerPanelPage()).rejects.toThrow('redirect');
  expect(redirect.mock.calls).toEqual([['/auth/login?redirect_url=%2Fantojos%2Fsellers%2Fpanel']]);
});
