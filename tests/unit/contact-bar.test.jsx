// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ProductModal from '@/components/products/ProductModal';
import ProductPage from '@/components/products/ProductPage';
import SellerModal from '@/components/seller/index/SellerModal';
import SellerPage from '@/components/seller/SellerPage';

// T-215: what is in the contact bar and what is in the page. Its height and what
// it leaves in sight are measured in a browser (contact-bar.spec.js).
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/UniversityContext', () => ({ useSuggestedUniversity: () => {} }));
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({ openSeller() {} }) }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const seller = {
  _id: '64b7f0c2a1b2c3d4e5f60718',
  businessName: 'Arepas El Parche',
  phoneNumber: 3001234567,
  instagramUser: 'elparche',
  schedules: [],
};
const product = {
  _id: '64b7f0c2a1b2c3d4e5f60799',
  name: 'Arepa de queso',
  price: 6000,
  images: [],
  schedules: [],
  sellerId: seller,
};

const SCREENS = [
  ['ProductPage', <ProductPage key='1' product={product} />, /^\$\s6\.000/],
  [
    'ProductModal',
    <ProductModal key='2' theKey='x' product={product} open onClose={() => {}} onOpenSeller={() => {}} />,
    /^\$\s6\.000/,
  ],
  ['SellerPage', <SellerPage key='3' seller={seller} products={[]} />, /^\s*WhatsApp$/],
  ['SellerModal', <SellerModal key='4' seller={seller} open onClose={() => {}} />, /^\s*WhatsApp$/],
];

const show = element =>
  render(
    <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
      {element}
    </NextIntlClientProvider>
  );

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function open() {
    this.open = true;
  };
});
afterEach(cleanup);

describe.each(SCREENS)('%s (T-215)', (_, element, barText) => {
  it('the bar holds WhatsApp, the price of a product, and nothing else to press', () => {
    show(element);
    const bar = document.querySelector('[data-contact-bar]');

    expect(bar.textContent).toMatch(barText);
    expect(bar.querySelectorAll('a, button')).toHaveLength(1);
    expect(bar.querySelector('a').getAttribute('href')).toContain('wa.me/');
  });

  it('recommending is in the page, inside what scrolls', () => {
    show(element);
    const button = screen.getByRole('button', { name: 'Recomendar a un amigo', hidden: true });

    expect(button.closest('.modal-box')).not.toBeNull();
    expect(button.closest('[data-contact-bar]')).toBeNull();
  });
});
