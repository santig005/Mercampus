// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminSellersPage from '@/app/admin/sellers/page.jsx';

const mocks = vi.hoisted(() => ({
  approveSeller: vi.fn(),
  session: { session: { user: { id: 'user_admin' } }, isLoaded: true },
  router: { push: () => {} },
}));
vi.mock('@clerk/nextjs', () => ({ useSession: () => mocks.session }));
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));
vi.mock('@/components/seller/index/SellerCard', () => ({
  default: ({ seller }) => <h2>{seller.businessName}</h2>,
}));
vi.mock('@/services/sellerService', () => ({
  approveSeller: mocks.approveSeller,
  getSellerHistory: async () => [],
}));

const SELLERS = [
  { _id: '1', businessName: 'Arepas', approved: false, createdAt: '2026-01-01' },
  { _id: '2', businessName: 'Jugos', approved: true, createdAt: '2026-01-01' },
];
const switchOf = name => screen.getByRole('checkbox', { name: `Aprobación de ${name}` });
const respond = (ok = true) => ({ ok, json: async () => (ok ? { sellers: SELLERS } : {}) });

beforeEach(async () => {
  mocks.approveSeller.mockReset();
  vi.stubGlobal('fetch', vi.fn(async () => respond()));
  render(<AdminSellersPage />);
  await screen.findByText('Arepas');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('approving sellers (T-201, R13)', () => {
  it('a failed approval keeps the list, says what failed and shows the real state', async () => {
    let fail;
    mocks.approveSeller.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    fireEvent.click(switchOf('Arepas'));
    expect(switchOf('Arepas').checked).toBe(true);
    // One request at a time per seller.
    expect(switchOf('Arepas').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(switchOf('Arepas'));
    expect(mocks.approveSeller).toHaveBeenCalledTimes(1);

    fail(new Error('HTTP 500'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No se pudo aprobar a Arepas');
    expect(switchOf('Arepas').checked).toBe(false);
    expect(switchOf('Arepas').getAttribute('aria-disabled')).toBeNull();
    expect(switchOf('Jugos').checked).toBe(true);

    // Trying again clears the message.
    mocks.approveSeller.mockResolvedValue({});
    fireEvent.click(switchOf('Arepas'));
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(switchOf('Arepas').getAttribute('aria-disabled')).toBeNull());
    expect(switchOf('Arepas').checked).toBe(true);
  });

  it('a failed rejection does too', async () => {
    mocks.approveSeller.mockRejectedValue(new Error('HTTP 500'));
    fireEvent.click(switchOf('Jugos'));
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar a Jugos' });
    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo'), {
      target: { value: 'Datos falsos' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo rechazar a Jugos');
    expect(switchOf('Jugos').checked).toBe(true);
    expect(switchOf('Arepas')).toBeTruthy();
  });

  it('a failed refresh keeps the sellers already on screen', async () => {
    fetch.mockResolvedValue(respond(false));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByText('Error al cargar vendedores')).toBeTruthy();
    expect(switchOf('Arepas')).toBeTruthy();
  });
});

describe('reject dialog (T-201, R18)', () => {
  it('is a native modal that Escape closes, with focus back on the switch', async () => {
    switchOf('Jugos').focus();
    fireEvent.click(switchOf('Jugos'));
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar a Jugos' });
    expect(dialog.tagName).toBe('DIALOG');
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Motivo del rechazo'));

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(switchOf('Jugos'));
    expect(mocks.approveSeller).not.toHaveBeenCalled();
  });

  it('cannot be closed while the rejection is being sent', async () => {
    mocks.approveSeller.mockReturnValue(new Promise(() => {}));
    fireEvent.click(switchOf('Jugos'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo'), {
      target: { value: 'Datos falsos' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(dialog.open).toBe(true);
  });
});
