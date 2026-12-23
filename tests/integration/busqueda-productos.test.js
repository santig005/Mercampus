import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { EAFIT, PRODUCTS, SEARCHES, STORES } from '../search-cases.js';
import { clearTestDb, startTestDb, stopTestDb } from '../setup.js';

import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

let productsRoute;

const get = query =>
  productsRoute.GET(new Request(`http://localhost/api/products?${query}`));

const namesFrom = async response => (await response.json()).products.map(p => p.name);

beforeAll(async () => {
  process.env.MONGO_URI = await startTestDb();
  productsRoute = await import('@/app/api/products/route');
}, 120_000);

afterAll(async () => {
  await stopTestDb();
});

describe('GET /api/products · search (T-24)', () => {
  beforeEach(async () => {
    await seedDatabase();
  });

  it('a term without an accent finds the seeded product with an ñ', async () => {
    // From the seed: "Buñuelo".
    const nombres = await namesFrom(await get('section=antojos&product=bunuelo'));
    expect(nombres).toContain('Buñuelo');
  });

  it('still works as a live search: a short prefix finds the product', async () => {
    const nombres = await namesFrom(await get('section=antojos&product=are'));
    expect(nombres).toContain('Arepa de queso');
  });

  it('a term that appears in no name brings back nothing', async () => {
    const nombres = await namesFrom(await get('section=antojos&product=pizza'));
    expect(nombres).toEqual([]);
  });

  it('the search respects the approved-seller filter', async () => {
    // "Brownie de chocolate" belongs to the seller awaiting approval.
    const nombres = await namesFrom(await get('section=antojos&product=brownie'));
    expect(nombres).toEqual([]);
  });

  it('a term with regex special characters does not break the query', async () => {
    const response = await get('section=antojos&product=' + encodeURIComponent('a(b'));
    expect(response.status).toBe(200);
  });
});

const createStores = stores =>
  Seller.create(
    stores.map(store => ({
      ...store,
      phoneNumber: 3000000000,
      userId: new mongoose.Types.ObjectId(),
    }))
  );

// One minute apart, the first one newest: the listing's order is the array's.
const NEWEST = Date.UTC(2026, 0, 1);
const insertProducts = products =>
  Product.insertMany(
    products.map((product, i) => ({
      price: 1000,
      description: 'Producto de prueba para la búsqueda.',
      images: ['https://ik.imagekit.io/seed/busqueda.jpg'],
      section: 'antojos',
      createdAt: new Date(NEWEST - i * 60_000),
      ...product,
    }))
  );

const search = async (text, extra = {}) => {
  const response = await get(
    new URLSearchParams({ section: 'antojos', university: EAFIT, product: text, ...extra })
  );
  expect(response.status).toBe(200);
  return response.json();
};

const searchAllPages = async (text, extra) => {
  const pages = [];
  let cursor = '';
  do {
    const body = await search(text, { ...extra, cursor });
    pages.push(body.products.map(p => p.name));
    cursor = body.nextCursor;
  } while (cursor && pages.length < 20);
  return pages;
};

describe('GET /api/products · word search (T-211)', () => {
  beforeAll(async () => {
    await clearTestDb();
    const stores = await createStores(Object.values(STORES));
    const ids = Object.fromEntries(Object.keys(STORES).map((key, i) => [key, stores[i]._id]));
    await insertProducts(
      PRODUCTS.map(({ store, category, ...product }) => ({
        ...product,
        category: [category],
        sellerId: ids[store],
      }))
    );
  });

  it.each(SEARCHES)('%j finds %j (%s)', async (text, expected) => {
    const { products, nextCursor } = await search(text, { limit: 50 });
    expect(products.map(p => p.name).sort()).toEqual([...expected].sort());
    expect(nextCursor).toBeNull();
  });

  it('text over the length limit is still a 400, not a query', async () => {
    const response = await get(new URLSearchParams({ product: 'jugo '.repeat(30) }));
    expect(response.status).toBe(400);
  });
});

describe('GET /api/products · word search, order and pages (T-211)', () => {
  // "Arepas Ana" matches "arepa" by its store name; "Otra" does not.
  const NAMES_FIRST = ['Arepa de queso', 'Arepa de huevo', 'Arepa apagada'];
  const THEN_BY_STORE = ['Tinto', 'Jugo de lulo', 'Pandebono', 'Buñuelo apagado'];

  beforeEach(async () => {
    await clearTestDb();
    const [ana, other] = await createStores([
      { businessName: 'Arepas Ana', approved: true, university: EAFIT },
      { businessName: 'Otra', approved: true, university: EAFIT },
    ]);
    const product = (name, sellerId, price, availability = true) => ({
      name,
      sellerId: sellerId._id,
      price,
      availability,
      category: ['Otros'],
    });
    await insertProducts([
      product('Tinto', ana, 1000),
      product('Arepa apagada', ana, 7000, false),
      product('Jugo de lulo', ana, 4000),
      product('Arepa de queso', other, 6000),
      product('Buñuelo apagado', ana, 2000, false),
      product('Pandebono', ana, 3000),
      product('Arepa de huevo', ana, 5000),
      product('Empanada', other, 2500),
    ]);
  });

  it.each([1, 2, 3, 50])('own name first, then available first, by pages of %i', async limit => {
    const pages = await searchAllPages('arepa', { limit });

    expect(pages.flat()).toEqual([...NAMES_FIRST, ...THEN_BY_STORE]);
    expect(pages.slice(0, -1).every(page => page.length === limit)).toBe(true);
    expect(pages.at(-1).length).toBeGreaterThan(0);
  });

  it.each([
    ['available', ['Arepa de queso', 'Arepa de huevo', 'Tinto', 'Jugo de lulo', 'Pandebono']],
    ['unavailable', ['Arepa apagada', 'Buñuelo apagado']],
  ])('keeps the order with only %s', async (availability, expected) => {
    const pages = await searchAllPages('arepa', { availability, limit: 1 });
    expect(pages.flat()).toEqual(expected);
  });

  it('the other sorts are left as they were', async () => {
    const pages = await searchAllPages('arepa', { sort: 'price_asc', limit: 2 });
    expect(pages.flat()).toEqual([
      'Tinto',
      'Buñuelo apagado',
      'Pandebono',
      'Jugo de lulo',
      'Arepa de huevo',
      'Arepa de queso',
      'Arepa apagada',
    ]);
  });

  it('nothing is left out when the last product seen is deleted', async () => {
    const first = await search('arepa', { limit: 1 });
    await Product.deleteOne({ _id: first.products[0]._id });
    const rest = await search('arepa', { limit: 50, cursor: first.nextCursor });

    expect(rest.products.map(p => p.name)).toEqual([...NAMES_FIRST.slice(1), ...THEN_BY_STORE]);
  });
});

describe('GET /api/products · word search, 2,000 products (T-211)', () => {
  const STORE_COUNT = 60;
  const WORDS = ['Arepa', 'Brownie', 'Jugo', 'Empanada', 'Galleta', 'Torta', 'Postre', 'Pan'];
  const FLAVOURS = ['queso', 'chocolate', 'mango', 'pollo', 'avena', 'limón', 'coco'];
  const CATEGORIES = ['Dulces', 'Frutas', 'Frituras', 'Galletas', 'Repostería', 'Otros'];

  beforeAll(async () => {
    await clearTestDb();
    const stores = await createStores(
      Array.from({ length: STORE_COUNT }, (_, i) => ({
        businessName: `Tienda ${WORDS[i % WORDS.length]} ${i}`,
        approved: true,
        university: EAFIT,
      }))
    );
    await insertProducts(
      Array.from({ length: 2000 }, (_, i) => ({
        name: `${WORDS[i % WORDS.length]} de ${FLAVOURS[i % FLAVOURS.length]} ${i}`,
        category: [CATEGORIES[i % CATEGORIES.length]],
        sellerId: stores[i % STORE_COUNT]._id,
        availability: i % 3 !== 0,
      }))
    );
    await Product.syncIndexes();
  });

  it('every search stays well under half a second', async () => {
    const medians = {};
    for (const text of [
      '',
      'jugo mango',
      'brownies',
      'tienda',
      'pizza',
      'uno dos tres cuatro cinco seis siete ocho',
      'jugos mangos brownies chocolates empanadas limones galletas tortas',
    ]) {
      const times = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        await search(text, { limit: 12 });
        times.push(performance.now() - start);
      }
      medians[text || '(no search)'] = Math.round(times.sort((a, b) => a - b)[3]);
    }
    // Printed so the numbers can be read in the CI log.
    console.info('T-211 search over 2,000 products, median ms:', JSON.stringify(medians));
    expect(Math.max(...Object.values(medians))).toBeLessThan(500);
  });
});
