// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AntojosListing from '@/components/products/AntojosListing';
import MarketplaceListing from '@/components/products/MarketplaceListing';
import SellerGrid from '@/components/seller/index/SellerGrid';
import UniversitySelector from '@/components/university/UniversitySelector';
import { UniversityProvider } from '@/context/UniversityContext';
import { getProducts } from '@/services/productService';
import { getSellers } from '@/services/sellerService';

// T-219: an empty university is not a failed search.
const nav = vi.hoisted(() => ({ search: '', listeners: new Set() }));
const env = vi.hoisted(() => ({ seller: false }));
const go = href => {
  nav.search = href.replace(/^\?/, '');
  nav.listeners.forEach(notify => notify());
};

vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        callback => {
          nav.listeners.add(callback);
          return () => nav.listeners.delete(callback);
        },
        () => nav.search
      )
    ),
}));
vi.mock('@/context/SellerContext', () => ({ useSeller: () => ({ seller: env.seller }) }));
vi.mock('@/utils/hooks/useGreetingName', () => ({ useGreetingName: () => null }));
vi.mock('@/services/productService', () => ({ getProducts: vi.fn() }));
vi.mock('@/services/sellerService', () => ({ getSellers: vi.fn() }));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({}) }));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref() {}, inView: false }) }));

const show = (list, { locale = 'es', search = '', university = 'Universidad EIA' } = {}) => {
  nav.search = search;
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
      <UniversityProvider cookieValue={university}>
        <UniversitySelector />
        {list}
      </UniversityProvider>
    </NextIntlClientProvider>
  );
};
const becomeSeller = name => screen.queryByRole('link', { name });

beforeEach(() => {
  nav.push = vi.fn(go);
  nav.replace = vi.fn(go);
  env.seller = false;
  window.localStorage.clear();
  getProducts.mockReset().mockResolvedValue({ products: [], nextCursor: null });
  getSellers.mockReset().mockResolvedValue({ sellers: [] });
});
afterEach(cleanup);

const LISTS = [
  ['antojos', <AntojosListing key='a' />, 'Todavía no hay productos en la Universidad EIA', 'There are no products at Universidad EIA yet'],
  ['marketplace', <MarketplaceListing key='m' />, 'Todavía no hay productos de marketplace en la Universidad EIA', 'There are no marketplace products at Universidad EIA yet'],
  ['antojos sellers', <SellerGrid key='sa' />, 'Todavía no hay vendedores de antojos en la Universidad EIA', 'There are no food sellers at Universidad EIA yet'],
  ['marketplace sellers', <SellerGrid key='sm' section='marketplace' />, 'Todavía no hay vendedores de marketplace en la Universidad EIA', 'There are no marketplace sellers at Universidad EIA yet'],
];

describe.each(LISTS)('an empty university: %s (T-219)', (_, list, spanish, english) => {
  it('says so by name, in both languages', async () => {
    show(list);
    expect(await screen.findByText(spanish)).toBeTruthy();
    expect(becomeSeller('Quiero ser vendedor').getAttribute('href')).toBe('/antojos/sellers/register');
    cleanup();

    show(list, { locale: 'en' });
    expect(await screen.findByText(english)).toBeTruthy();
    expect(becomeSeller('Become a seller').getAttribute('href')).toBe('/en/antojos/sellers/register');
  });

  it('"Ver otra universidad" opens the selector of the header', async () => {
    show(list);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver otra universidad' }));

    expect(document.activeElement).toBe(screen.getByRole('listbox', { name: 'Universidad:' }));
  });

  it('does not offer a seller to become one', async () => {
    env.seller = { _id: 's1', approved: false };
    show(list);
    await screen.findByText(spanish);
    expect(becomeSeller('Quiero ser vendedor')).toBeNull();
    cleanup();

    // Signed in, with no store.
    env.seller = 'None';
    show(list);
    await screen.findByText(spanish);
    expect(becomeSeller('Quiero ser vendedor')).not.toBeNull();
  });
});

describe('no results for a filter (T-219)', () => {
  it.each([
    ['product=sushi', '“sushi”'],
    ['category=Dulces', 'Dulces'],
    ['availability=available', 'Disponibles ahora'],
    ['product=sushi&category=Dulces&availability=unavailable', '“sushi”, Dulces, No disponibles'],
  ])('%s: says what was filtered', async (search, filters) => {
    show(<AntojosListing />, { search });
    expect(
      await screen.findByText(`No hay resultados en la Universidad EIA para: ${filters}`)
    ).toBeTruthy();
    expect(screen.queryByText(/Todavía no hay/)).toBeNull();
    expect(becomeSeller('Quiero ser vendedor')).toBeNull();
  });

  it('names the category in English too', async () => {
    show(<AntojosListing />, { search: 'category=Dulces', locale: 'en' });
    expect(await screen.findByText('No results at Universidad EIA for: Sweets')).toBeTruthy();
  });

  it('clears the address, the search box and the remembered category together', async () => {
    show(<AntojosListing />, { search: 'product=sushi&category=Dulces&theme=dark' });
    const clear = await screen.findByRole('button', { name: 'Borrar búsqueda y filtros' });

    vi.useFakeTimers();
    try {
      await act(async () => fireEvent.click(clear));
      expect(nav.push).toHaveBeenCalledExactlyOnceWith('?theme=dark');
      expect(screen.getByRole('textbox').value).toBe('');
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));

      // Neither the box nor the chips put it back.
      await act(async () => vi.advanceTimersByTime(1000));
      expect(nav.push).toHaveBeenCalledTimes(1);
      expect(JSON.parse(window.localStorage.getItem('category_antojos'))).toBe('Todos');

      // And the box still searches.
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'sushi' } });
      await act(async () => vi.advanceTimersByTime(1000));
      expect(nav.push).toHaveBeenLastCalledWith('?product=sushi');
    } finally {
      vi.useRealTimers();
    }
  });
});

it('a store list never says that a university is empty before asking (T-219)', async () => {
  show(<SellerGrid />, { university: 'Universidad EIA' });
  await screen.findByText(/no hay vendedores de antojos en la Universidad EIA/);

  getSellers.mockReturnValue(new Promise(() => {}));
  fireEvent.click(screen.getByRole('button', { name: /Universidad:/ }));
  fireEvent.click(screen.getByRole('option', { name: 'Universidad Nacional' }));

  expect(screen.queryByText(/no hay vendedores/)).toBeNull();
});
