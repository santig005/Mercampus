// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ProductModal from '@/components/products/ProductModal';
import ProductPage from '@/components/products/ProductPage';
import SellerModal from '@/components/seller/index/SellerModal';
import SellerPage from '@/components/seller/SellerPage';

const { sendGAEvent } = vi.hoisted(() => ({ sendGAEvent: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/UniversityContext', () => ({ useSuggestedUniversity: () => {} }));
vi.mock('@next/third-parties/google', () => ({ sendGAEvent }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/modals/ModalStack', () => ({
  useModalStack: () => ({ openSeller: vi.fn() }),
}));
vi.mock('@/components/products/share/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/reports/ReportDialog', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const seller = {
  _id: '64b7f0c2a1b2c3d4e5f60718',
  businessName: 'Arepas El Parche',
  phoneNumber: 3001234567,
  schedules: [],
};
const product = {
  _id: '64b7f0c2a1b2c3d4e5f60799',
  name: 'Arepa de queso',
  price: 6000,
  description: 'Con queso',
  images: [],
  schedules: [],
  sellerId: seller,
};

const PRODUCT_LINK = 'Contactar a Arepas El Parche por WhatsApp';
const PRODUCT_TEXT =
  'Hola Arepas El Parche, te vi en Mercampus. Estoy interesado en el producto Arepa de queso. Podrías decirme dónde te encuentras?';
const PRODUCT_EVENT = [
  'event',
  'click_whatsapp_product',
  {
    action: 'Clicked WhatsApp Link',
    product_name: product.name,
    product_id: product._id,
    seller_name: seller.businessName,
  },
];
const SELLER_TEXT = 'Hola Arepas El Parche, te vi en Mercampus ';
const SELLER_EVENT = [
  'event',
  'click_whatsapp_seller',
  {
    action: 'Clicked WhatsApp Link',
    seller_name: seller.businessName,
    seller_id: seller._id,
  },
];

const SCREENS = [
  ['ProductPage', <ProductPage key='1' product={product} />, PRODUCT_LINK, PRODUCT_TEXT, PRODUCT_EVENT, { place: 'product_page', productId: product._id }],
  [
    'ProductModal',
    <ProductModal key='2' product={product} theKey='x' open onClose={() => {}} onOpenSeller={() => {}} />,
    PRODUCT_LINK,
    PRODUCT_TEXT,
    PRODUCT_EVENT,
    { place: 'product_modal', productId: product._id },
  ],
  ['SellerPage', <SellerPage key='3' seller={seller} products={[]} />, 'WhatsApp', SELLER_TEXT, SELLER_EVENT, { place: 'seller_page', sellerId: seller._id }],
  [
    'SellerModal',
    <SellerModal key='4' seller={seller} open onClose={() => {}} />,
    'WhatsApp',
    SELLER_TEXT,
    SELLER_EVENT,
    { place: 'seller_modal', sellerId: seller._id },
  ],
];

const link = (screenElement, name) => {
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      {screenElement}
    </NextIntlClientProvider>
  );
  return screen.getByRole('link', { name, hidden: true });
};

const fetchMock = vi.fn();
const sent = () => fetchMock.mock.calls.map(([, options]) => JSON.parse(options.body));

beforeEach(() => {
  sendGAEvent.mockClear();
  fetchMock.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', fetchMock);
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each(SCREENS)('%s · contact by WhatsApp (T-144)', (_, element, name, text, event, contact) => {
  it('is a plain link to the seller, with the message written', () => {
    const anchor = link(element, name);

    expect(anchor.getAttribute('href')).toBe(
      `https://wa.me/+573001234567?text=${encodeURIComponent(text)}`
    );
    expect(anchor.getAttribute('target')).toBe('_blank');
  });

  it('sends the Google Analytics event, and leaves the navigation alone', () => {
    const anchor = link(element, name);
    sendGAEvent.mockClear();

    // fireEvent returns false when something called preventDefault().
    expect(fireEvent.click(anchor)).toBe(true);
    expect(sendGAEvent.mock.calls).toEqual([event]);
  });

  it('sends what was tapped and where, in a request that outlives the page', () => {
    fireEvent.click(link(element, name));

    expect(sent()).toEqual([contact]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/contacts');
    expect(options).toMatchObject({ method: 'POST', keepalive: true });
  });
});

describe('the count never gets in the way of WhatsApp (T-144)', () => {
  const [, element, name] = SCREENS[0];

  it.each([
    ['the network fails', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))],
    [
      'fetch itself throws',
      () =>
        fetchMock.mockImplementation(() => {
          throw new Error('no fetch');
        }),
    ],
    ['the server never answers', () => fetchMock.mockReturnValue(new Promise(() => {}))],
  ])('the link still opens when %s', async (_, breakIt) => {
    const anchor = link(element, name);
    breakIt();

    expect(fireEvent.click(anchor)).toBe(true);
    // An unhandled rejection here would fail the run.
    await new Promise(resolve => setTimeout(resolve));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('counts the same product and place once every 30 minutes', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T15:00:00Z'));
    const anchor = link(element, name);

    fireEvent.click(anchor);
    vi.setSystemTime(new Date('2026-12-23T15:29:59Z'));
    fireEvent.click(anchor);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-23T15:30:00Z'));
    fireEvent.click(anchor);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('counts another place apart', () => {
    fireEvent.click(link(element, name));
    cleanup();
    fireEvent.click(link(SCREENS[1][1], name));

    expect(sent().map(({ place }) => place)).toEqual(['product_page', 'product_modal']);
  });

  it('still counts when the browser blocks sessionStorage', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(fireEvent.click(link(element, name))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

// T-144: a contact link written by hand is a contact nobody counts.
describe('no other file builds a WhatsApp contact link', () => {
  const HOSTS = /wa\.me|whatsapp\.com|whatsapp:\/\//i;
  // Not contacts with a seller: the Mercampus team's number, and sharing, which
  // opens WhatsApp with no number at all.
  const ALLOWED = {
    'components/contact/WhatsAppContactLink.jsx': HOSTS,
    'utils/resources/support.js': /wa\.me\/\$\{SUPPORT_WHATSAPP_NUMBER\}/,
    'components/products/share/ShareButton.jsx': /wa\.me\/\?text=/,
    'components/game/SquirrelGame.jsx': /wa\.me\/\?text=/,
  };

  const isComment = line => /^\s*(?:\/\/|\/?\*|\{\/\*)/.test(line);

  it('every address of WhatsApp is in the shared component or in an exception', () => {
    const offenders = readdirSync('src', { recursive: true })
      .map(file => file.replaceAll('\\', '/'))
      .filter(file => /\.[jt]sx?$/.test(file))
      .flatMap(file =>
        readFileSync(join('src', file), 'utf8')
          .split('\n')
          .filter(line => HOSTS.test(line) && !isComment(line) && !ALLOWED[file]?.test(line))
          .map(line => `${file}: ${line.trim()}`)
      );

    expect(offenders).toEqual([]);
  });
});
