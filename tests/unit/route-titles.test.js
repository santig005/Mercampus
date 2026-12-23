import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import { titleMetadata } from '@/lib/metadata';

// T-213. Fourteen screens were all called "Mercampus". This reads the routes from
// the folders, so a new page without a title of its own fails here.

vi.mock('next-intl/server', () => ({
  getLocale: async () => 'es',
  setRequestLocale: () => {},
  getTranslations: async options => {
    const { locale, namespace } = typeof options === 'string' ? { namespace: options } : options;
    return createTranslator({ locale: locale ?? 'es', messages: { es, en }[locale ?? 'es'], namespace });
  },
}));
vi.mock('@clerk/nextjs', () => {
  const nothing = () => null;
  return {
    AuthenticateWithRedirectCallback: nothing,
    ClerkLoaded: nothing,
    ClerkLoading: nothing,
    SignOutButton: nothing,
    UserButton: nothing,
    useAuth: nothing,
    useClerk: nothing,
    useSession: nothing,
    useSignIn: nothing,
    useSignUp: nothing,
    useUser: nothing,
  };
});
vi.mock('@clerk/nextjs/server', () => ({ auth: nothingAsync, clerkClient: nothingAsync }));
vi.mock('@/server/products/getProductForMetadata', () => ({
  getProductForMetadata: async id => ({ id, name: 'Arepa', storeName: 'El Parche', price: 6000 }),
}));
vi.mock('@/server/sellers/getSellerForMetadata', () => ({
  getSellerForMetadata: async id => ({ id, businessName: 'El Parche' }),
}));
vi.mock('@/server/metadata/getSharedItemMetadata', () => ({
  getSharedItemMetadata: async ({ vendedor }) => (vendedor ? { title: 'El Parche' } : null),
}));
async function nothingAsync() {
  return {};
}

const files = import.meta.glob('/src/app/**/{page,layout}.{jsx,tsx}');
const pages = Object.keys(files).filter(file => /\/page\.\w+$/.test(file));
const routeOf = file => file.replace(/^\/src\/app|\/page\.\w+$/g, '') || '/';

/** The page's own metadata, or that of the layout beside it. */
async function metadataOf(file, locale, searchParams = {}) {
  const folder = file.replace(/page\.\w+$/, '');
  const beside = Object.keys(files).find(other => other.startsWith(`${folder}layout.`));
  for (const candidate of [file, beside]) {
    if (!candidate) continue;
    const { metadata, generateMetadata } = await files[candidate]();
    if (metadata) return metadata;
    if (generateMetadata) {
      const params = file.includes('[locale]') ? { locale, id: 'a'.repeat(24) } : {};
      return generateMetadata({
        params: Promise.resolve(params),
        searchParams: Promise.resolve(searchParams),
      });
    }
  }
  return {};
}
const titleOf = ({ title }) => title?.absolute ?? title?.default ?? title;

const PRIVATE = /^\/admin|\/product\/add|\/sellers\/(approving|panel|products|profile|register|schedules)/;
// One page per product: the two have the same name only in this test.
const PRODUCT_PAGES = ['/[locale]/antojos/[id]', '/[locale]/marketplace/[id]'];

describe('every route has a title of its own (T-213)', () => {
  it('finds the routes', () => {
    expect(pages.length).toBeGreaterThan(20);
  });

  it.each(pages.map(file => [routeOf(file), file]))('%s', async (route, file) => {
    for (const locale of ['es', 'en']) {
      const metadata = await metadataOf(file, locale);
      const title = titleOf(metadata);
      expect(title, 'no title').toBeTruthy();
      expect(title).not.toBe(titleMetadata.default);
      // A title in a layout must not take the site's name from the pages below.
      if (metadata.title?.default) expect(metadata.title.template).toBe(titleMetadata.template);
      if (PRIVATE.test(route)) expect(metadata.robots).toEqual({ index: false, follow: false });
    }
  });

  it.each(['es', 'en'])('no two routes share it (%s)', async locale => {
    const titles = await Promise.all(
      pages
        .filter(file => !PRODUCT_PAGES.includes(routeOf(file)))
        .map(async file => titleOf(await metadataOf(file, locale)))
    );
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
  });

  it('the store list has its own, and the shared store’s when there is one', async () => {
    const list = pages.find(file => file.includes('/sellers/list/'));
    expect(titleOf(await metadataOf(list, 'es'))).toBe('Vendedores');
    expect(titleOf(await metadataOf(list, 'en'))).toBe('Sellers');
    expect(titleOf(await metadataOf(list, 'es', { vendedor: 'x' }))).toBe('El Parche');
  });
});
