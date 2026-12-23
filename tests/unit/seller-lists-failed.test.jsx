// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import SellerGrid from '@/components/seller/index/SellerGrid';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';
import { getSellerProducts } from '@/services/productService';
import { getSellers } from '@/services/sellerService';

// T-200 (R7): the same rule as ProductGrid's, in the two seller lists.
const env = vi.hoisted(() => ({ university: 'Universidad EAFIT' }));

vi.mock('@/services/sellerService', () => ({ getSellers: vi.fn() }));
vi.mock('@/services/productService', () => ({ getSellerProducts: vi.fn() }));
vi.mock('@/context/UniversityContext', () => ({
  useUniversity: () => ({ university: env.university }),
}));
vi.mock('@/context/SellerContext', () => ({ useSeller: () => ({ seller: false }) }));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({}) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const seller = { _id: 's1', businessName: 'El Parche', logo: '/logo.svg', availability: true };
const product = {
  _id: 'p1',
  name: 'Arepa',
  category: ['Snacks'],
  price: 5000,
  images: ['/arepa.jpg'],
  section: 'antojos',
};

const withIntl = (list, locale = 'es') => (
  <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
    {list}
  </NextIntlClientProvider>
);

beforeEach(() => {
  vi.resetAllMocks();
  env.university = 'Universidad EAFIT';
});
afterEach(cleanup);

describe.each([
  {
    name: 'SellerGrid',
    list: <SellerGrid />,
    load: getSellers,
    answer: { sellers: [seller] },
    none: { sellers: [] },
    shown: 'El Parche',
    empty: 'Todavía no hay vendedores de antojos en la Universidad EAFIT',
    failed: { es: /No pudimos cargar los vendedores/, en: /couldn't load the sellers/ },
  },
  {
    name: 'SellerProductsBySection',
    list: <SellerProductsBySection sellerId='s1' />,
    load: getSellerProducts,
    answer: { products: [product] },
    none: { products: [] },
    shown: 'Arepa',
    empty: 'Este vendedor aún no tiene productos disponibles.',
    failed: { es: /No pudimos cargar los productos/, en: /couldn't load this seller's products/ },
  },
])('$name when loading fails (T-200)', ({ list, load, answer, none, shown, empty, failed }) => {
  it('says so instead of looking empty, and retries', async () => {
    load.mockRejectedValueOnce(new Error('500')).mockResolvedValue(answer);
    render(withIntl(list));

    expect((await screen.findByRole('alert')).textContent).toMatch(failed.es);
    expect(screen.queryByText(empty)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(shown)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('speaks English under /en', async () => {
    load.mockRejectedValue(new Error('500'));
    render(withIntl(list, 'en'));

    expect((await screen.findByRole('alert')).textContent).toMatch(failed.en);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('an empty answer keeps its text', async () => {
    load.mockResolvedValue(none);
    render(withIntl(list));

    expect(await screen.findByText(empty)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

it('SellerGrid does not show one campus\'s failure while it loads another', async () => {
  getSellers.mockRejectedValueOnce(new Error('500')).mockReturnValue(new Promise(() => {}));
  const { rerender } = render(withIntl(<SellerGrid />));
  await screen.findByRole('alert');

  env.university = 'Universidad EIA';
  rerender(withIntl(<SellerGrid />));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('SellerProductsBySection ignores a slow answer for the previous seller (T-204)', async () => {
  const answers = {};
  getSellerProducts.mockImplementation(id => new Promise((resolve, reject) => (answers[id] = { resolve, reject })));
  const { rerender } = render(withIntl(<SellerProductsBySection sellerId='s1' />));
  rerender(withIntl(<SellerProductsBySection sellerId='s2' />));

  // Not even its failure, or the end of its loading.
  await act(async () => answers.s1.resolve({ products: [{ ...product, name: 'Ajeno' }] }));
  expect(screen.queryByText('Ajeno')).toBeNull();
  expect(document.querySelector('.loading')).toBeTruthy();

  await act(async () => answers.s2.resolve({ products: [product] }));
  expect(screen.getByText('Arepa')).toBeTruthy();

  rerender(withIntl(<SellerProductsBySection sellerId='s3' />));
  rerender(withIntl(<SellerProductsBySection sellerId='s4' />));
  await act(async () => answers.s4.resolve({ products: [product] }));
  await act(async () => answers.s3.reject(new Error('500')));
  expect(screen.getByText('Arepa')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it.each([
  ['es', 'Logo de El Parche'],
  ['en', 'El Parche logo'],
])('SellerCard names its logo in %s (T-204)', async (locale, name) => {
  getSellers.mockResolvedValue({ sellers: [seller] });
  render(withIntl(<SellerGrid />, locale));
  expect(await screen.findByRole('img', { name })).toBeTruthy();
});

it.each([
  ['closed', { state: 'closed', nextOpening: { day: 3, startTime: '14:00' } }, 'Cerrado ahora · abre mié 14:00'],
  ['without a timetable', { state: 'no-schedule' }, 'Consultar horario'],
])('SellerCard says what the products say: %s (T-218)', async (_name, availabilityStatus, text) => {
  getSellers.mockResolvedValue({ sellers: [{ ...seller, availabilityStatus }] });
  render(withIntl(<SellerGrid />));
  expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.queryByText('Disponible')).toBeNull();
});
