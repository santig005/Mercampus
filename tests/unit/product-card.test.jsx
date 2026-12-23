// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import ProductCard from '@/components/products/ProductCard';
import ProductGrid from '@/components/products/ProductGrid';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';
import { listingKey } from '@/lib/product-listing';
import { getProducts } from '@/services/productService';

// T-212: the card says who sells the product.
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({ openProduct() {} }) }));
vi.mock('@/context/UniversityContext', () => ({
  useUniversity: () => ({ university: 'Universidad EAFIT' }),
}));
vi.mock('@/services/productService', () => ({ getProducts: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref() {}, inView: true }) }));

const STORE = 'Arepas El Parche';
const product = {
  _id: '64b000000000000000000001',
  name: 'Arepa de queso',
  category: ['Frituras'],
  price: 6000,
  images: ['/arepa.jpg'],
  section: 'antojos',
  availabilityStatus: { state: 'available' },
  sellerId: { _id: '64b000000000000000000002', businessName: STORE },
};

const app = (node, [locale, messages] = ['es', es]) => (
  <NextIntlClientProvider locale={locale} messages={messages}>
    {node}
  </NextIntlClientProvider>
);
const show = (node, language) => render(app(node, language));

afterEach(cleanup);

describe('ProductCard (T-212)', () => {
  it.each([
    ['es', es],
    ['en', en],
  ])('names the store (%s)', (...language) => {
    show(<ProductCard product={product} />, language);
    expect(screen.getByText(STORE)).toBeTruthy();
  });

  it('does not add the store to the name of the card’s link', () => {
    show(<ProductCard product={product} onOpen={() => {}} />);
    expect(screen.getByRole('link', { name: 'Arepa de queso' })).toBeTruthy();
  });

  it('leaves the line out when the product comes without its store', () => {
    // GET /api/products/mine answers `sellerId` as a plain id.
    const lines = data => {
      const { container } = show(<ProductCard product={data} />);
      return container.querySelectorAll('p').length;
    };
    expect(lines({ ...product, sellerId: 'abc' })).toBe(lines(product) - 1);
  });

  it('is not repeated on the store’s own page', () => {
    show(<SellerProductsBySection sellerId='s1' initialProducts={[product]} />);
    expect(screen.getByText('Arepa de queso')).toBeTruthy();
    expect(screen.queryByText(STORE)).toBeNull();
  });

  it('is in the server’s HTML and in the products "load more" brings', async () => {
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        this.observe = () => callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    };
    getProducts.mockResolvedValue({
      products: [{ ...product, _id: 'p2', sellerId: { businessName: 'Postres Laura' } }],
      nextCursor: null,
    });
    const key = listingKey({
      product: '',
      category: '',
      sellerId: '',
      availability: 'all',
      university: 'Universidad EAFIT',
      section: 'antojos',
      sort: 'default',
    });
    const grid = <ProductGrid initialPage={{ key, products: [product], nextCursor: 'next' }} />;

    expect(renderToString(app(grid))).toContain(STORE);

    show(grid);
    expect(await screen.findByText('Postres Laura')).toBeTruthy();
    expect(screen.getByText(STORE)).toBeTruthy();
  });
});
