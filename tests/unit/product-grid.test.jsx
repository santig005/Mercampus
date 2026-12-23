// @vitest-environment jsdom
import React, { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ProductGrid from '@/components/products/ProductGrid';
import { logger } from '@/lib/logger';
import { listingKey } from '@/lib/product-listing';
import { getProducts } from '@/services/productService';

// T-31: when the grid uses the server's first page and when it asks the API.
const env = vi.hoisted(() => ({ search: '', university: 'Universidad EAFIT', inView: false }));

vi.mock('@/services/productService', () => ({ getProducts: vi.fn() }));
vi.mock('@/components/products/ProductCard', () => ({
  default: ({ product }) => <p className='card'>{product.name}</p>,
}));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({ openProduct() {} }) }));
vi.mock('@/context/UniversityContext', () => ({
  useUniversity: () => ({ university: env.university }),
}));
vi.mock('next-intl', () => ({ useTranslations: () => key => key, useLocale: () => 'es' }));
vi.mock('@/context/SellerContext', () => ({ useSeller: () => ({ seller: false }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace() {} }),
  useSearchParams: () => new URLSearchParams(env.search),
}));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('react-intersection-observer', () => ({
  useInView: () => ({ ref: () => {}, inView: env.inView }),
}));

const EAFIT = 'Universidad EAFIT';
const serverPage = (names, { nextCursor = null, ...query } = {}) => ({
  key: listingKey({
    product: '',
    category: '',
    sellerId: '',
    availability: 'all',
    university: EAFIT,
    section: 'antojos',
    sort: 'default',
    ...query,
  }),
  products: names.map(name => ({ _id: name, name })),
  nextCursor,
});
const apiPage = (names, nextCursor = null) => ({
  products: names.map(name => ({ _id: name, name })),
  nextCursor,
});

let container;
let root;
let errors;

const cards = () => [...container.querySelectorAll('.card')].map(card => card.textContent);
const render = initialPage => act(async () => root.render(<ProductGrid initialPage={initialPage} />));
const hydrate = initialPage =>
  act(async () => {
    container.innerHTML = renderToString(<ProductGrid initialPage={initialPage} />);
    root = hydrateRoot(container, <ProductGrid initialPage={initialPage} />);
  });
const sortBy = value =>
  act(async () => {
    const select = container.querySelector('select');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {
      this.callback([{ isIntersecting: true }]);
    }
    disconnect() {}
  };
  Object.assign(env, { search: '', university: EAFIT, inView: false });
  getProducts.mockReset().mockResolvedValue(apiPage(['from the API']));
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

describe('ProductGrid with a server-rendered first page (T-31)', () => {
  it('has the products in its HTML, hydrates cleanly and does not ask again', async () => {
    expect(renderToString(<ProductGrid initialPage={serverPage(['Arepa'])} />)).toContain('Arepa');

    await hydrate(serverPage(['Arepa']));

    expect(cards()).toEqual(['Arepa']);
    expect(getProducts).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('asks the API when the server had nothing to hand over', async () => {
    await hydrate(null);

    expect(cards()).toEqual(['from the API']);
    expect(getProducts).toHaveBeenCalledTimes(1);
  });

  it('takes the page that comes with a new URL, and the old one again on the way back', async () => {
    const all = serverPage(['Arepa', 'Mango']);
    const filtered = serverPage(['Mango'], { product: 'mango' });
    await hydrate(all);

    env.search = 'product=mango';
    await render(filtered);
    expect(cards()).toEqual(['Mango']);

    env.search = '';
    await render(all);
    expect(cards()).toEqual(['Arepa', 'Mango']);
    expect(getProducts).not.toHaveBeenCalled();
  });

  it('keeps the loaded pages when the same URL is rendered again', async () => {
    env.inView = true;
    getProducts.mockResolvedValue(apiPage(['Second']));
    await hydrate(serverPage(['First'], { nextCursor: 'c1' }));

    expect(getProducts).toHaveBeenCalledTimes(1);
    expect(getProducts.mock.calls[0][0]).toMatchObject({ cursor: 'c1', university: EAFIT });
    expect(cards()).toEqual(['First', 'Second']);

    // SearchBox pushes the URL again after a category change.
    await render(serverPage(['First'], { nextCursor: 'c1' }));
    expect(cards()).toEqual(['First', 'Second']);
  });

  it('asks the API for another sort or campus, and again when coming back', async () => {
    const page = serverPage(['Arepa']);
    await hydrate(page);

    await sortBy('price_asc');
    expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'price_asc' }));
    expect(cards()).toEqual(['from the API']);

    await sortBy('default');
    expect(getProducts).toHaveBeenCalledTimes(2);

    env.university = 'Universidad EIA';
    await render(page);
    expect(getProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ university: 'Universidad EIA', sort: 'default' })
    );
  });

  it('can still load more after a filter changed in the middle of loading more', async () => {
    env.inView = true;
    getProducts.mockReturnValueOnce(new Promise(() => {})); // never answers
    await hydrate(serverPage(['First'], { nextCursor: 'c1' }));
    expect(getProducts).toHaveBeenCalledTimes(1);

    getProducts.mockResolvedValue(apiPage(['Mango 2']));
    env.search = 'product=mango';
    await render(serverPage(['Mango 1'], { product: 'mango', nextCursor: 'c2' }));

    expect(cards()).toEqual(['Mango 1', 'Mango 2']);
  });
});

// T-200 (R7): "it failed" and "there is nothing" are different answers.
describe('ProductGrid when loading fails (T-200)', () => {
  const alert = () => container.querySelector('[role="alert"]');
  const retry = () => act(async () => alert().querySelector('button').click());

  beforeEach(() => vi.spyOn(logger, 'error').mockImplementation(() => {}));

  it('says so when neither the server nor the API gave a first page, and retries', async () => {
    getProducts.mockRejectedValueOnce(new Error('500'));
    await hydrate(null);

    expect(alert().textContent).toContain('loadError');
    expect(container.textContent).not.toContain('emptyAntojos');

    await retry();
    expect(getProducts).toHaveBeenCalledTimes(2);
    expect(alert()).toBeNull();
    expect(cards()).toEqual(['from the API']);
  });

  it('announces it again when the retry fails too', async () => {
    getProducts.mockRejectedValue(new Error('offline'));
    await hydrate(null);
    const first = alert();

    await retry();
    // A new element: screen readers announce an alert when it appears.
    expect(alert()).not.toBeNull();
    expect(alert()).not.toBe(first);
  });

  it('an empty answer is still the empty text, with nothing to retry', async () => {
    getProducts.mockResolvedValue(apiPage([]));
    await hydrate(null);

    expect(container.textContent).toContain('emptyAntojos');
    expect(alert()).toBeNull();
  });

  it('a failed later page keeps the list and asks for that same page on retry', async () => {
    env.inView = true;
    getProducts.mockRejectedValue(new Error('500'));
    await hydrate(serverPage(['First'], { nextCursor: 'c1' }));

    expect(cards()).toEqual(['First']);
    expect(alert().textContent).toContain('loadMoreError');
    // The end of the list is still on screen: it must not ask again by itself.
    expect(getProducts).toHaveBeenCalledTimes(1);

    getProducts.mockResolvedValue(apiPage(['Second']));
    // Also when the reader has scrolled away from the end.
    env.inView = false;
    await retry();
    expect(getProducts.mock.calls[1][0]).toMatchObject({ cursor: 'c1' });
    expect(cards()).toEqual(['First', 'Second']);
    expect(alert()).toBeNull();
  });

  it('another filter starts clean after a failure', async () => {
    getProducts.mockRejectedValueOnce(new Error('500'));
    await hydrate(null);

    env.search = 'product=mango';
    await render(serverPage(['Mango'], { product: 'mango' }));
    expect(alert()).toBeNull();
    expect(cards()).toEqual(['Mango']);
  });
});
