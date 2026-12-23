// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import AdminLayout from '@/app/admin/layout.jsx';

const nav = vi.hoisted(() => ({ pathname: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_admin' }) }));
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ userId: 'user_admin' }),
  useUser: () => ({ user: { publicMetadata: { role: 'admin' } } }),
  UserButton: () => null,
  SignOutButton: ({ children }) => children,
}));
vi.mock('@/context/SellerContext', () => ({ useSeller: () => ({ seller: 'None' }) }));
vi.mock('@/components/university/UniversitySelector', () => ({ default: () => null }));

afterEach(cleanup);

describe('admin chrome (T-168)', () => {
  it.each([
    ['/admin/sellers', 'Gestionar vendedores'],
    ['/admin/reports', 'Gestionar reportes'],
  ])('%s has the sidebar, with its own item as the current one', async (pathname, item) => {
    nav.pathname = pathname;
    render(
      <NextIntlClientProvider locale='es' messages={messages}>
        {await AdminLayout({ children: <p>panel</p> })}
      </NextIntlClientProvider>
    );

    expect(screen.getByText('panel')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Antojitos' }).getAttribute('href')).toBe('/antojos');
    const current = screen.getAllByRole('link', { current: 'page' });
    expect(current.map(link => link.textContent.trim())).toEqual([item]);
  });
});
