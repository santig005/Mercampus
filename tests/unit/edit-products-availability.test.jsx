// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import EditProductsPage from '@/app/[locale]/antojos/sellers/products/edit/page.jsx';
import { SellerProvider } from '@/context/SellerContext';
import { getOwnProducts, updateProduct } from '@/services/productService';
import { getSchedules } from '@/services/scheduleService';
import { updateSeller } from '@/services/sellerService';

const router = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/services/productService', () => ({
  getOwnProducts: vi.fn(),
  updateProduct: vi.fn(),
}));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/services/scheduleService', () => ({ getSchedules: vi.fn() }));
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

const renderPage = () =>
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
        <EditProductsPage />
      </SellerProvider>
    </NextIntlClientProvider>
  );
const show = async () => {
  renderPage();
  await screen.findByText('Arepa');
};

const card = () => within(screen.getByText('Arepa').closest('a'));
const productSwitch = () => screen.getByRole('checkbox', { name: /Arepa/ });
const closeStore = () => screen.getByRole('button', { name: messages.StoreToday.close });
const reopenStore = () => screen.getByRole('button', { name: messages.StoreToday.reopen });

beforeEach(() => {
  vi.resetAllMocks();
  // Not answered: the products' own status is what the badge has until then.
  getSchedules.mockReturnValue(new Promise(() => {}));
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
});

// A write the test answers by hand, so what happens meanwhile can be seen.
const deferred = mock => {
  const calls = [];
  mock.mockImplementation(
    () => new Promise((resolve, reject) => calls.push({ resolve, reject }))
  );
  return calls;
};
const settle = action => act(async () => action());
const alerts = () => screen.queryAllByRole('alert').map(alert => alert.textContent);

describe('a switch that fails says so in place (T-205)', () => {
  const productError = messages.EditProductsPage.productError.replace('{name}', 'Arepa');

  it("a product's: once the real state is known, beside that product", async () => {
    await show();
    const write = deferred(updateProduct);
    fireEvent.click(productSwitch());
    expect(productSwitch().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(productSwitch());
    expect(updateProduct).toHaveBeenCalledTimes(1);
    expect(alerts()).toEqual([]);

    await settle(() => write[0].reject(new Error('500')));
    expect(alerts()).toEqual([productError]);
    expect(productSwitch().checked).toBe(true);
    expect(productSwitch().hasAttribute('aria-disabled')).toBe(false);

    // The message leaves with the next try.
    fireEvent.click(productSwitch());
    expect(alerts()).toEqual([]);
    await settle(() => write[1].resolve({}));
    expect(productSwitch().checked).toBe(false);
    expect(alerts()).toEqual([]);
  });

  it('says it too when asking for the real state fails', async () => {
    await show();
    updateProduct.mockRejectedValue(new Error('offline'));
    getOwnProducts.mockRejectedValue(new Error('offline'));
    fireEvent.click(productSwitch());
    await waitFor(() => expect(alerts()).toEqual([productError]));
    expect(productSwitch().checked).toBe(true);
  });

  it('says nothing when the change had landed after all', async () => {
    await show();
    updateProduct.mockRejectedValue(new Error('timeout'));
    getOwnProducts.mockResolvedValue({ products: [arepa(false)] });
    fireEvent.click(productSwitch());
    await waitFor(() => expect(productSwitch().hasAttribute('aria-disabled')).toBe(false));
    expect(productSwitch().checked).toBe(false);
    expect(alerts()).toEqual([]);
  });

  it('one product failing leaves another one, still being saved, alone', async () => {
    const cafe = { ...arepa(), _id: 'p2', name: 'Café' };
    getOwnProducts.mockResolvedValue({ products: [arepa(), cafe] });
    await show();
    const cafeSwitch = () => screen.getByRole('checkbox', { name: /Café/ });
    const writes = deferred(updateProduct);
    fireEvent.click(productSwitch());
    fireEvent.click(cafeSwitch());
    expect(updateProduct).toHaveBeenCalledTimes(2);

    // The server still has Café on: its write has not been answered yet.
    await settle(() => writes[0].reject(new Error('500')));
    expect(productSwitch().checked).toBe(true);
    expect(cafeSwitch().checked).toBe(false);
    expect(cafeSwitch().getAttribute('aria-disabled')).toBe('true');
    await settle(() => writes[1].resolve({}));
    expect(cafeSwitch().checked).toBe(false);
    expect(alerts()).toEqual([productError]);
  });

  it("the store's: says so, and waits for its own request only (T-218)", async () => {
    await show();
    const writes = deferred(updateSeller);
    fireEvent.click(closeStore());
    fireEvent.click(closeStore());
    expect(updateSeller).toHaveBeenCalledTimes(1);
    expect(updateSeller).toHaveBeenCalledWith('s1', { closedForToday: true });
    expect(closeStore().disabled).toBe(true);
    expect(productSwitch().hasAttribute('aria-disabled')).toBe(false);

    await settle(() => writes[0].reject(new Error('500')));
    expect(alerts()).toEqual([messages.StoreToday.closeError]);

    fireEvent.click(closeStore());
    expect(alerts()).toEqual([]);
    const closedUntil = new Date(Date.now() + 3_600_000).toISOString();
    await settle(() => writes[1].resolve({ seller: { ...seller, closedUntil } }));
    expect(reopenStore()).toBeTruthy();
    // The products of a closed store say it too, without a reload.
    expect(card().getByText('Cerrado por hoy')).toBeTruthy();
    expect(getOwnProducts).toHaveBeenCalledTimes(1);
  });

  it('closing the store does not reload the products over one being saved', async () => {
    await show();
    deferred(updateProduct);
    updateSeller.mockResolvedValue({ seller });
    fireEvent.click(productSwitch());
    fireEvent.click(closeStore());
    await settle(() => {});
    expect(productSwitch().checked).toBe(false);
  });
});

describe('the list that could not be loaded (T-210)', () => {
  const { loadError } = messages.EditProductsPage;
  const retry = () => screen.getByRole('button', { name: messages.LoadError.retry });

  it('says so instead of looking empty, and tries again on request', async () => {
    const reads = deferred(getOwnProducts);
    renderPage();
    await settle(() => reads[0].reject(new Error('offline')));
    expect(alerts()[0]).toContain(loadError);
    // The store's own button does not depend on the products.
    expect(closeStore()).toBeTruthy();

    fireEvent.click(retry());
    expect(alerts()).toEqual([]);
    await settle(() => reads[1].reject(new Error('offline')));
    expect(alerts()[0]).toContain(loadError);

    fireEvent.click(retry());
    await settle(() => reads[2].resolve({ products: [arepa()] }));
    expect(alerts()).toEqual([]);
    expect(screen.getByText('Arepa')).toBeTruthy();
  });

  it('a seller without products is not told that it failed', async () => {
    getOwnProducts.mockResolvedValue({ products: [] });
    renderPage();
    await screen.findByRole('heading', { name: messages.EditProductsPage.heading });
    expect(alerts()).toEqual([]);
  });
});
