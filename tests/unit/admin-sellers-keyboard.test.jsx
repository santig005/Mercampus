// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminSellersPage from '@/app/admin/sellers/page.jsx';
import messages from '../../messages/es.json';

// T-204: the admin's seller cards and history dialog without a mouse.
const mocks = vi.hoisted(() => ({
  session: { session: { user: { id: 'user_admin' } }, isLoaded: true },
  router: { push: vi.fn() },
}));
vi.mock('@clerk/nextjs', () => ({ useSession: () => mocks.session }));
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));
vi.mock('@/services/sellerService', () => ({
  approveSeller: vi.fn(),
  getSellerHistory: async () => [
    { _id: 'h1', action: 'reject', reason: 'Datos falsos', actorClerkId: 'user_admin', createdAt: '2026-01-02' },
  ],
}));

const SELLERS = [
  { _id: '1', businessName: 'Arepas', logo: '/a.png', approved: true, createdAt: '2026-01-01' },
];

beforeEach(async () => {
  mocks.router.push.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ sellers: SELLERS }) })));
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <AdminSellersPage />
    </NextIntlClientProvider>
  );
  await screen.findByText('Arepas');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('history dialog (T-204)', () => {
  const opener = () => screen.getByRole('button', { name: 'Historial' });
  const open = async () => {
    opener().focus();
    fireEvent.click(opener());
    return screen.findByRole('dialog', { name: 'Historial de Arepas' });
  };

  it('is a native modal that Escape closes, with focus back on its button', async () => {
    const dialog = await open();
    expect(dialog.tagName).toBe('DIALOG');
    expect(await within(dialog).findByText('Datos falsos')).toBeTruthy();
    within(dialog).getByRole('button', { name: 'Cerrar' }).focus();

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener());
  });

  it('its button closes it, and it opens again', async () => {
    fireEvent.click(within(await open()).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await open()).open).toBe(true);
  });
});

describe('seller card (T-204)', () => {
  const link = () => screen.getByRole('link', { name: 'Arepas' });

  it('has one link, to the seller, with no control inside another', () => {
    expect(link().getAttribute('href')).toBe('/antojos/sellers/1');
    expect(document.querySelectorAll('a')).toHaveLength(1);
    expect(document.querySelector('a a, a button, button a, button button')).toBeNull();
  });

  it('opens the seller once, from the link or from the rest of the card', () => {
    fireEvent.click(link());
    expect(mocks.router.push.mock.calls).toEqual([['/antojos/sellers/1']]);

    fireEvent.click(screen.getByText('Registrado:'));
    expect(mocks.router.push).toHaveBeenCalledTimes(2);
  });

  it('leaves a new tab to the browser', () => {
    // jsdom cannot open one, and says so unless it is stopped here.
    window.addEventListener('click', event => event.preventDefault(), { once: true });
    fireEvent.click(link(), { ctrlKey: true });
    expect(mocks.router.push).not.toHaveBeenCalled();
  });
});
