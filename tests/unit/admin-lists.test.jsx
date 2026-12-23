// @vitest-environment jsdom
// T-188: how the two admin lists load, refresh and fail.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminReportsPage from '@/app/admin/reports/page.jsx';
import AdminSellersPage from '@/app/admin/sellers/page.jsx';

const mocks = vi.hoisted(() => ({ auth: {}, router: { push: vi.fn() } }));
vi.mock('@clerk/nextjs', () => ({ useSession: () => mocks.auth }));
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));
vi.mock('@/components/seller/index/SellerCard', () => ({
  default: ({ seller }) => <h2>{seller.businessName}</h2>,
}));
vi.mock('@/services/sellerService', () => ({ approveSeller: vi.fn(), getSellerHistory: vi.fn() }));

const report = name => ({ _id: name, targetType: 'seller', reason: 'other', details: name, createdAt: '2026-01-01' });
const seller = name => ({ _id: name, businessName: name, approved: true, createdAt: '2026-01-01' });

let requests;
const answer = (index, body, ok = true) =>
  act(async () => requests[index].resolve({ ok, json: async () => body }));
const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
const isLoading = () => screen.queryByRole('button', { name: 'Cargando...' })?.disabled === true;

beforeEach(() => {
  requests = [];
  mocks.router.push.mockClear();
  mocks.auth = { isLoaded: true, session: { id: 'one' } };
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve, reject) => requests.push({ resolve, reject }))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each([
  ['reports', AdminReportsPage, '/api/reports/admin', name => ({ reports: [report(name)] }), 'Error al cargar reportes'],
  ['sellers', AdminSellersPage, '/api/sellers/admin', name => ({ sellers: [seller(name)] }), 'Error al cargar vendedores'],
])('%s', (_, Page, url, body, failure) => {
  it('shows it is loading, then the list', async () => {
    render(<Page />);
    expect(fetch.mock.calls).toEqual([[url]]);
    expect(isLoading()).toBe(true);
    await answer(0, body('Arepas'));
    expect(isLoading()).toBe(false);
    expect(screen.getByText('Arepas')).toBeTruthy();
  });

  it('says why it failed, and a refresh clears that', async () => {
    render(<Page />);
    await answer(0, { message: 'Sin permiso' }, false);
    expect(screen.getByText('Sin permiso')).toBeTruthy();
    refresh();
    expect(isLoading()).toBe(true);
    expect(screen.queryByText('Sin permiso')).toBeNull();
    await answer(1, {}, false);
    expect(screen.getByText(failure)).toBeTruthy();
    refresh();
    await act(async () => requests[2].reject(new Error('sin red')));
    expect(screen.getByText('sin red')).toBeTruthy();
    refresh();
    await answer(3, body('Jugos'));
    expect(screen.queryByText('sin red')).toBeNull();
    expect(screen.getByText('Jugos')).toBeTruthy();
  });

  it('waits for the session, and without one goes to the login', () => {
    mocks.auth = { isLoaded: false };
    const { rerender } = render(<Page />);
    expect(mocks.router.push).not.toHaveBeenCalled();
    mocks.auth = { isLoaded: true, session: null };
    rerender(<Page />);
    expect(mocks.router.push).toHaveBeenCalledTimes(1);
    expect(mocks.router.push.mock.calls[0][0]).toContain('/auth/login');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads again when the session changes', async () => {
    const { rerender } = render(<Page />);
    await answer(0, body('Arepas'));
    mocks.auth = { isLoaded: true, session: { id: 'two' } };
    rerender(<Page />);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(isLoading()).toBe(true);
    await answer(1, body('Jugos'));
    expect(screen.getByText('Jugos')).toBeTruthy();
  });

  it('ignores an answer that a newer request has replaced', async () => {
    const { rerender } = render(<Page />);
    mocks.auth = { isLoaded: true, session: { id: 'two' } };
    rerender(<Page />);
    await answer(1, body('Jugos'));
    await answer(0, body('Arepas'));
    expect(screen.getByText('Jugos')).toBeTruthy();
    expect(screen.queryByText('Arepas')).toBeNull();
  });
});
