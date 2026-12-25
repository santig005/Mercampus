// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import { ModalStackProvider } from '@/components/modals/ModalStack';
import ProductPage from '@/components/products/ProductPage';
import SellerPage from '@/components/seller/SellerPage';
import { UniversityProvider, useUniversity } from '@/context/UniversityContext';

// T-153: a shared link leads to a list with that store in it.
const env = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(env.search),
}));
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const seller = {
  _id: '64b7f0c2a1b2c3d4e5f60718',
  businessName: 'Arepas El Parche',
  description: '',
  phoneNumber: 3001234567,
  logo: 'https://ik.imagekit.io/seed/logo.jpg',
  university: 'Universidad EIA',
  schedules: [],
};
const product = {
  _id: '64b7f0c2a1b2c3d4e5f60001',
  name: 'Arepa de queso',
  price: 6000,
  images: [],
  sellerId: seller,
  schedules: [],
};

function Header() {
  const { university, setUniversity, isUndecided } = useUniversity();
  return (
    <button data-undecided={isUndecided} onClick={() => setUniversity('Universidad Nacional')}>
      header: {university}
    </button>
  );
}

const app = (page, cookie) => (
  <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
    <UniversityProvider cookieValue={cookie}>
      <Header />
      <ModalStackProvider>{page}</ModalStackProvider>
    </UniversityProvider>
  </NextIntlClientProvider>
);
const open = (page, cookie) => act(async () => render(app(page, cookie)));
const header = () => screen.getByText(/^header:/);
const shown = () => header().textContent.replace('header: ', '');

beforeEach(() => {
  env.search = '';
  window.localStorage.clear();
  document.cookie = 'selectedUniversity=; path=/; max-age=0';
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async url =>
    Response.json(url.includes('/sellers/') ? { seller } : product)
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each([
  ['a product page', () => <ProductPage product={product} />, ''],
  ['a store page', () => <SellerPage seller={seller} products={[]} />, ''],
  ['a list opened with ?producto=', () => null, `producto=${product._id}`],
  ['a list opened with ?vendedor=', () => null, `vendedor=${seller._id}`],
])('%s', (_name, page, search) => {
  beforeEach(() => {
    env.search = search;
  });

  it('gives its university to who has none, as a guess that is not saved', async () => {
    await open(page());

    expect(shown()).toBe('Universidad EIA');
    expect(header().dataset.undecided).toBe('true');
    expect(document.cookie).not.toContain('selectedUniversity');
    expect(window.localStorage.getItem('selectedUniversity')).toBeNull();
  });

  it('leaves alone who chose one', async () => {
    await open(page(), 'Universidad de Antioquia');

    expect(shown()).toBe('Universidad de Antioquia');
  });

  it('leaves alone who chose before the cookie existed', async () => {
    window.localStorage.setItem('selectedUniversity', JSON.stringify('Universidad de Antioquia'));
    await open(page());

    expect(shown()).toBe('Universidad de Antioquia');
  });

  it('gives way to a choice', async () => {
    await open(page());
    act(() => header().click());

    expect(shown()).toBe('Universidad Nacional');
    expect(decodeURIComponent(document.cookie)).toContain('Universidad Nacional');
  });
});

it.each([undefined, 'Universidad Inventada'])('a store at %s changes nothing', async university => {
  await open(<SellerPage seller={{ ...seller, university }} products={[]} />);

  expect(shown()).toBe('Universidad EAFIT');
});
