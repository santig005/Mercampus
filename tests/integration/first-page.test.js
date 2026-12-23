import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

import { listingKey } from '@/lib/product-listing';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

// T-31. The query itself is covered through GET /api/products; this is what the
// pages add on top: reading the URL and the cookie, and never throwing.
const cookieJar = new Map();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: name => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

let getFirstPage;
let route;

const names = page => page.products.map(product => product.name).sort();
const EAFIT_ANTOJOS = ['Arepa de queso', 'Buñuelo', 'Jugo de mango'];

describe('getFirstPage (T-31)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    ({ getFirstPage } = await import('@/server/products/getFirstPage'));
    route = await import('@/app/api/products/route.js');
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    cookieJar.clear();
    const { ids } = await seedDatabase();
    // The seed's EIA seller is pending; approved, each campus has a listing.
    await Seller.updateOne({ _id: ids.pendingSeller }, { $set: { approved: true } });
  });

  it('answers exactly what the API answers, in props a client component can take', async () => {
    const page = await getFirstPage({}, 'antojos');
    const response = await route.GET(
      new Request('http://localhost/api/products?section=antojos&university=Universidad+EAFIT&limit=12')
    );

    expect({ products: page.products, nextCursor: page.nextCursor }).toEqual(await response.json());
    expect(names(page)).toEqual(EAFIT_ANTOJOS);
    expect(page.key).toBe(
      listingKey({
        product: '',
        category: '',
        sellerId: '',
        availability: 'all',
        university: 'Universidad EAFIT',
        section: 'antojos',
        sort: 'default',
      })
    );
  });

  it('reads the filters from the URL, and the first of a repeated one', async () => {
    expect(names(await getFirstPage({ product: 'mango' }, 'antojos'))).toEqual(['Jugo de mango']);
    expect(names(await getFirstPage({ category: ['Frituras', 'Frutas'] }, 'antojos'))).toEqual([
      'Buñuelo',
    ]);
    expect(names(await getFirstPage({ availability: 'nonsense' }, 'antojos'))).toEqual(
      EAFIT_ANTOJOS
    );
    expect(names(await getFirstPage({}, 'marketplace'))).toEqual(['Termo Mercampus']);
  });

  it('lists the campus in the cookie, and ignores one that is not ours', async () => {
    cookieJar.set('selectedUniversity', 'Universidad EIA');
    expect(names(await getFirstPage({}, 'antojos'))).toEqual([
      'Brownie de chocolate',
      'Galletas de avena',
    ]);

    // The university ends up in a $regex: this would match every campus.
    cookieJar.set('selectedUniversity', '.*');
    expect(names(await getFirstPage({}, 'antojos'))).toEqual(EAFIT_ANTOJOS);
  });

  it('hands over a cursor the API continues from', async () => {
    const { sellerId } = await Product.findOne({ name: 'Arepa de queso' }).lean();
    await Product.insertMany(
      Array.from({ length: 12 }, (_, i) => ({
        name: `Relleno ${i}`,
        price: 1000,
        description: 'Producto de prueba.',
        images: ['https://ik.imagekit.io/seed/relleno.jpg'],
        section: 'antojos',
        category: ['Otros'],
        sellerId,
        availability: true,
      }))
    );

    const page = await getFirstPage({}, 'antojos');
    expect(page.products).toHaveLength(12);

    const response = await route.GET(
      new Request(
        `http://localhost/api/products?section=antojos&university=Universidad+EAFIT&limit=12&cursor=${page.nextCursor}`
      )
    );
    const next = await response.json();
    expect(next.products).toHaveLength(3);
    const ids = [...page.products, ...next.products].map(product => product._id);
    expect(new Set(ids).size).toBe(15);
  });

  it('gives null, not an error, for a bad parameter or a failed query', async () => {
    expect(await getFirstPage({ sellerId: 'not-an-id' }, 'antojos')).toBeNull();

    const find = vi.spyOn(Seller, 'find').mockImplementation(() => {
      throw new mongoose.Error('down');
    });
    expect(await getFirstPage({}, 'antojos')).toBeNull();
    find.mockRestore();
  });

  it('gives up on a query that hangs', async () => {
    const find = vi
      .spyOn(Seller, 'find')
      .mockReturnValue({ distinct: () => new Promise(() => {}) });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const page = getFirstPage({}, 'antojos');
      await vi.advanceTimersByTimeAsync(3000);
      expect(await page).toBeNull();
    } finally {
      vi.useRealTimers();
      find.mockRestore();
    }
  });
});
