// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AdminLayout from '@/app/admin/layout.jsx';
import messages from '../../messages/es.json';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/sellers',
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

const show = async () =>
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      {await AdminLayout({ children: <button>page</button> })}
    </NextIntlClientProvider>
  );
const menuButton = () => screen.getByRole('button', { name: 'Menú' });
const firstLink = () => screen.getByRole('link', { name: 'Antojitos' });
const isOpen = () => {
  const { checked } = document.getElementById('my-dibujador');
  expect(menuButton().getAttribute('aria-expanded')).toBe(String(checked));
  return checked;
};

describe('menu button (T-201, R17)', () => {
  it('is a real button, tied to the menu; the checkbox takes no Tab stop', async () => {
    await show();
    expect(isOpen()).toBe(false);
    expect(document.getElementById(menuButton().getAttribute('aria-controls'))).toBeTruthy();
    expect(document.getElementById('my-dibujador').classList.contains('hidden')).toBe(true);
    expect(document.querySelectorAll('input[type=checkbox]:not(.hidden, .toggle)')).toHaveLength(0);
  });

  it('opens with focus inside, and closes with Escape giving it back', async () => {
    await show();
    menuButton().focus();
    fireEvent.click(menuButton());
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(firstLink());

    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(menuButton());
  });

  it('closes with the button, the dimmed background and a menu link', async () => {
    await show();
    for (const close of [
      () => menuButton(),
      () => screen.getByLabelText('Cerrar menú lateral', { selector: 'label' }),
      () => screen.getByRole('link', { name: 'Gestionar vendedores' }),
    ]) {
      fireEvent.click(menuButton());
      expect(isOpen()).toBe(true);
      fireEvent.click(close());
      expect(isOpen()).toBe(false);
      expect(document.activeElement).toBe(menuButton());
    }
  });

  it('opened with the mouse, focus goes to the panel and no link is repainted', async () => {
    await show();
    fireEvent.click(menuButton(), { detail: 1 });
    expect(document.activeElement).toBe(firstLink().closest('ul'));
  });

  it('closes when Tab leaves it for the page behind, without pulling focus back', async () => {
    await show();
    fireEvent.click(menuButton());
    act(() => screen.getByText('page').focus());
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(screen.getByText('page'));
  });
});
