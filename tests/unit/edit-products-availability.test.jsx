// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import EditProductsPage from '@/app/[locale]/antojos/sellers/products/edit/page.jsx';
import { SellerProvider } from '@/context/SellerContext';
import { getOwnProducts, updateProduct } from '@/services/productService';
import { updateSeller } from '@/services/sellerService';

const router = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/services/productService', () => ({
  getOwnProducts: vi.fn(),
  updateProduct: vi.fn(),
}));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const CLOSED = { state: 'closed', nextOpening: { day: 2, startTime: '06:38' } };
const CLOSED_LABEL = 'Cerrado ahora · abre mar 6:38';

const arepa = (availability = true) => ({
  _id: 'p1',
  name: 'Arepa',
  category: ['Snacks'],
  price: 5000,
  images: ['/arepa.jpg'],
  section: 'antojos',
  availability,
  availabilityStatus: availability ? CLOSED : { state: 'off' },
  statusWhenOn: CLOSED,
});

const seller = { _id: 's1', businessName: 'El Parche', approved: true, availability: true };

const show = async () => {
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
        <EditProductsPage />
      </SellerProvider>
    </NextIntlClientProvider>
  );
  await screen.findByText('Arepa');
};

const card = () => within(screen.getByText('Arepa').closest('a'));
const productSwitch = () => screen.getByRole('checkbox', { name: /Arepa/ });
const sellerSwitch = () => screen.getByRole('checkbox', { name: /El Parche/ });
const sellerBadge = () =>
  within(screen.getByRole('heading', { name: 'Mi disponibilidad' }).parentElement);

beforeEach(() => {
  vi.resetAllMocks();
  getOwnProducts.mockResolvedValue({ products: [arepa()] });
});
afterEach(cleanup);

describe('availability on the seller product list (T-192)', () => {
  it('the badge follows the switch, off and back to the store state', async () => {
    updateProduct.mockResolvedValue({});
    await show();
    expect(card().getByText(CLOSED_LABEL)).toBeTruthy();

    fireEvent.click(productSwitch());
    expect(card().getByText('No disponible')).toBeTruthy();
    await waitFor(() => expect(updateProduct).toHaveBeenCalledWith('p1', { availability: false }));

    // Not "Disponible": switching a product on does not open the store.
    fireEvent.click(productSwitch());
    expect(card().getByText(CLOSED_LABEL)).toBeTruthy();
  });

  it('a failed write puts switch and badge back, even if the reload fails too', async () => {
    await show();
    updateProduct.mockRejectedValue(new Error('500'));
    getOwnProducts.mockRejectedValue(new Error('offline'));

    fireEvent.click(productSwitch());
    expect(card().getByText('No disponible')).toBeTruthy();

    await waitFor(() => expect(card().getByText(CLOSED_LABEL)).toBeTruthy());
    expect(productSwitch().checked).toBe(true);
  });

  it('a write that landed without an answer shows what the server has', async () => {
    await show();
    updateProduct.mockRejectedValue(new Error('timeout'));
    getOwnProducts.mockClear();
    getOwnProducts.mockResolvedValue({ products: [arepa(false)] });

    fireEvent.click(productSwitch());

    await waitFor(() => expect(getOwnProducts).toHaveBeenCalled());
    await waitFor(() => expect(productSwitch().checked).toBe(false));
    expect(card().getByText('No disponible')).toBeTruthy();
  });

  it("the store's own switch goes back when its write fails", async () => {
    await show();
    updateSeller.mockRejectedValue(new Error('500'));

    fireEvent.click(sellerSwitch());
    expect(sellerBadge().getByText('No disponible')).toBeTruthy();

    await waitFor(() => expect(sellerBadge().getByText('Disponible')).toBeTruthy());
    expect(sellerSwitch().checked).toBe(true);
  });
});
