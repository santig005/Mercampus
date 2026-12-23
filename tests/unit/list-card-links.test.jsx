// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ProductGrid from '@/components/products/ProductGrid';
import SellerGrid from '@/components/seller/index/SellerGrid';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';

// T-200 (R10): every card in a list is one link, named after what it opens.
const stack = vi.hoisted(() => ({ openProduct: vi.fn(), openSeller: vi.fn() }));
const data = vi.hoisted(() => ({
  product: {
    _id: '64b000000000000000000001',
    name: 'Termo',
    category: ['Hogar'],
    price: 5000,
    images: ['/termo.jpg'],
    section: 'marketplace',
  },
  seller: { _id: '64b000000000000000000002', businessName: 'El Parche', logo: '/logo.svg' },
}));

vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => stack }));
vi.mock('@/context/UniversityContext', () => ({ useUniversity: () => ({ university: 'x' }) }));
vi.mock('@/services/productService', () => ({
  getProducts: async () => ({ products: [data.product], nextCursor: null }),
  getSellerProducts: async () => ({ products: [data.product] }),
}));
vi.mock('@/services/sellerService', () => ({ getSellers: async () => ({ sellers: [data.seller] }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref() {}, inView: false }) }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const productPath = `/marketplace/${data.product._id}`;
const sellerPath = `/antojos/sellers/${data.seller._id}`;

describe.each([
  ['ProductGrid', <ProductGrid key='g' section='marketplace' />, 'Termo', productPath, 'openProduct', data.product],
  ['SellerProductsBySection', <SellerProductsBySection key='s' sellerId='s1' />, 'Termo', productPath, 'openProduct', data.product],
  ['SellerGrid', <SellerGrid key='v' />, 'El Parche', sellerPath, 'openSeller', data.seller],
])('%s cards (T-200)', (_, list, name, path, opener, item) => {
  const show = async (locale = 'es') => {
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        {list}
      </NextIntlClientProvider>
    );
    return screen.findByRole('link', { name });
  };
  // Whether the browser would follow the link itself.
  const click = (link, init) => {
    const event = createEvent.click(link, init);
    // jsdom cannot navigate; this runs after React's handler.
    let followed;
    window.addEventListener('click', e => { followed = !e.defaultPrevented; e.preventDefault(); }, { once: true });
    fireEvent(link, event);
    return followed;
  };

  it('is one link to the real page, with nothing else to press inside', async () => {
    const link = await show();
    expect(link.getAttribute('href')).toBe(path);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(within(link).queryByRole('button')).toBeNull();
    // Still a heading, for whoever moves through the page by headings.
    expect(screen.getByRole('heading', { name })).toBeTruthy();
  });

  it('keeps the language in the address', async () => {
    expect((await show('en')).getAttribute('href')).toBe(`/en${path}`);
  });

  it('a normal click, or Enter, opens the dialog and leaves the focus on the card', async () => {
    const link = await show();
    expect(click(link)).toBe(false);
    expect(stack[opener]).toHaveBeenCalledWith(item);
    expect(document.activeElement).toBe(link);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }])(
    'a click with %o is the browser\'s',
    async modifier => {
      expect(click(await show(), modifier)).toBe(true);
      expect(stack[opener]).not.toHaveBeenCalled();
    }
  );
});
