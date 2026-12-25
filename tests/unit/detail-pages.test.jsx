// @vitest-environment jsdom
import { NextIntlClientProvider } from 'next-intl';
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ProductPage from '@/components/products/ProductPage';
import SellerPage from '@/components/seller/SellerPage';
import { getSellerProducts } from '@/services/productService';

// T-31b: both pages render from the data the server hands them.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/UniversityContext', () => ({ useSuggestedUniversity: () => {} }));
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/services/productService', () => ({ getSellerProducts: vi.fn() }));
vi.mock('@/components/modals/ModalStack', () => ({
  useModalStack: () => ({ openProduct() {}, openSeller() {} }),
}));

const schedules = [{ day: 'Lunes', startTime: '08:00', endTime: '16:00' }];
const seller = {
  _id: '64b7f0c2a1b2c3d4e5f60718',
  businessName: 'Arepas El Parche',
  description: 'Fritos recién hechos.',
  phoneNumber: 3001234567,
  logo: 'https://ik.imagekit.io/seed/logo.jpg',
  availability: true,
};
const product = {
  _id: '64b7f0c2a1b2c3d4e5f60001',
  name: 'Arepa de queso',
  price: 6000,
  description: 'Con queso costeño.',
  images: ['https://ik.imagekit.io/seed/arepa.jpg'],
  section: 'antojos',
  category: ['Frituras'],
  availability: true,
  availabilityStatus: { state: 'available' },
  sellerId: seller,
  schedules,
};
const other = { ...product, _id: '64b7f0c2a1b2c3d4e5f60002', name: 'Buñuelo', price: 2500 };

const app = page => (
  <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
    {page}
  </NextIntlClientProvider>
);
const productPage = data => app(<ProductPage product={data} />);
const sellerPage = products => app(<SellerPage seller={{ ...seller, schedules }} products={products} />);

// The server has no `window`, and jsdom does.
const htmlOf = page => {
  vi.stubGlobal('window', undefined);
  try {
    return renderToString(page);
  } finally {
    vi.unstubAllGlobals();
  }
};

let container;
let root;
let errors;
let fetchSpy;

const hydrate = page =>
  act(async () => {
    container.innerHTML = htmlOf(page);
    root = hydrateRoot(container, page);
  });
const heading = () => container.querySelector('h1')?.textContent;
const button = text =>
  [...container.querySelectorAll('button')].find(node => node.textContent.includes(text));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // Neither exists in jsdom.
  HTMLDialogElement.prototype.showModal = function open() {
    this.open = true;
  };
  Element.prototype.scrollTo = () => {};
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no request expected'));
  getSellerProducts.mockReset().mockResolvedValue({ products: [other] });
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  vi.restoreAllMocks();
});

describe('ProductPage (T-31b)', () => {
  it('is complete in the server HTML', () => {
    const html = htmlOf(productPage(product));

    expect(html).toMatch(/<h1[^>]*>Arepa de queso<\/h1>/);
    expect(html).toMatch(/\$\s6\.000/);
    for (const text of ['Con queso costeño.', 'Arepas El Parche', 'Lunes', '08:00']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('wa.me/+573001234567');
    expect(html).not.toContain('loading');
  });

  it('hydrates cleanly without asking for the product', async () => {
    await hydrate(productPage(product));

    expect(heading()).toBe('Arepa de queso');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows the new product, all of it, when the page changes to another', async () => {
    await hydrate(productPage(product));
    await act(async () => root.render(productPage(other)));

    expect(heading()).toBe('Buñuelo');
    expect(container.textContent).not.toContain('Arepa de queso');
    expect(container.textContent).toMatch(/\$\s2\.500/);
  });

  it('still shares its own link', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await hydrate(productPage(product));

    await act(async () => button('Recomendar a un amigo').click());
    await act(async () => button('Compartir por WhatsApp').click());

    expect(decodeURIComponent(open.mock.calls[0][0])).toContain(
      `${window.location.origin}/antojos/${product._id}?source=share`
    );
  });
});

describe('SellerPage (T-31b)', () => {
  it('is complete in the server HTML, products included', () => {
    const html = htmlOf(sellerPage([product]));

    expect(html).toMatch(/<h1[^>]*>Arepas El Parche<\/h1>/);
    for (const text of ['Fritos recién hechos.', 'Lunes', '08:00', 'Arepa de queso']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('loading');
  });

  it('says what its products say about the store (T-218)', () => {
    const availabilityStatus = { state: 'closed', nextOpening: { day: 3, startTime: '14:00' } };
    const html = htmlOf(
      app(<SellerPage seller={{ ...seller, schedules, availabilityStatus }} products={[]} />)
    );
    expect(html).toContain('Cerrado ahora · abre mié 14:00');
    expect(html).not.toContain('Disponible<');
  });

  it('hydrates cleanly without asking for anything', async () => {
    await hydrate(sellerPage([product]));

    expect(heading()).toBe('Arepas El Parche');
    expect(container.textContent).toContain('Arepa de queso');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getSellerProducts).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('asks the API for the products only when the server could not read them', async () => {
    await hydrate(sellerPage(null));

    expect(getSellerProducts).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Buñuelo');
    expect(errors).not.toHaveBeenCalled();
  });
});
