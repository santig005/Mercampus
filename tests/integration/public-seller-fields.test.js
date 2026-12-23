import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-184: the four public routes that embed a seller answer with
// PUBLIC_SELLER_FIELDS and trimmed schedules, like GET /api/sellers/[id] has
// since T-136. Signed out in every case.
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: null }),
  clerkClient: async () => {
    throw new Error('A signed-out request must not reach Clerk.');
  },
}));

// Written out rather than imported: comparing the route against the constant it
// uses would pass whatever the constant said.
const PUBLIC_FIELDS = [
  '_id',
  'availability',
  'availabilityStatus',
  'businessName',
  'description',
  'instagramUser',
  'logo',
  'phoneNumber',
  'slogan',
];

// T-191: the same for the product itself.
const PUBLIC_PRODUCT_FIELDS = [
  '_id',
  'availability',
  'availabilityStatus',
  'category',
  'description',
  'images',
  'name',
  'price',
  'schedules',
  'section',
  'sellerId',
];

// The seed's approved seller opens Mon/Wed 08:00-16:00 and Fri 10:00-18:00.
const MONDAY_8PM = new Date('2024-01-02T01:00:00.000Z');

const CLOSED_TODAY = {
  state: 'closed',
  closedToday: true,
  nextOpening: { day: 3, startTime: '08:00' },
};

let productsRoute;
let productRoute;
let sellerProductsRoute;
let sellersRoute;
let Product;
let Schedule;
let Seller;
let ids;

const request = path => new Request(`http://localhost/api${path}`);
const json = async response => {
  expect(response.status).toBe(200);
  return response.json();
};

// Each returns the products of one response, so the same checks run on all.
const productReads = [
  [
    'GET /api/products',
    async () =>
      (await json(await productsRoute.GET(request('/products?section=antojos&limit=20'))))
        .products,
  ],
  [
    'GET /api/products/[id]',
    async () => [
      await json(
        await productRoute.GET(request(`/products/${ids.approvedProduct}`), {
          params: Promise.resolve({ id: ids.approvedProduct }),
        })
      ),
    ],
  ],
  [
    'GET /api/products/seller/[id]',
    async () =>
      (
        await json(
          await sellerProductsRoute.GET(request(`/products/seller/${ids.approvedSeller}`), {
            params: Promise.resolve({ id: ids.approvedSeller }),
          })
        )
      ).products,
  ],
];

const readSellers = async (query = '') =>
  (await json(await sellersRoute.GET(request(`/sellers${query}`)))).sellers;

describe('public seller fields (T-184)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    productsRoute = await import('@/app/api/products/route');
    productRoute = await import('@/app/api/products/[id]/route');
    sellerProductsRoute = await import('@/app/api/products/seller/[id]/route');
    sellersRoute = await import('@/app/api/sellers/route');
    ({ Product } = await import('@/utils/models/productSchema'));
    ({ Schedule } = await import('@/utils/models/scheduleSchema'));
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    // Every optional field set, so none is absent just for being empty. The
    // override runs past MONDAY_8PM, the closed hour the clock is set to.
    await Seller.findByIdAndUpdate(ids.approvedSeller, {
      instagramUser: 'arepas',
      availabilityOverrideUntil: new Date(MONDAY_8PM.getTime() + 60 * 60 * 1000),
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MONDAY_8PM);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const expectPublicSchedules = schedules => {
    expect(schedules.map(schedule => schedule.day)).toEqual(['Lunes', 'Miércoles', 'Viernes']);
    for (const schedule of schedules) {
      expect(Object.keys(schedule).sort()).toEqual(['day', 'endTime', 'startTime']);
    }
  };

  describe.each(productReads)('%s', (_name, read) => {
    it('the seller carries exactly the public fields, with their values', async () => {
      const products = await read();

      expect(products.length).toBeGreaterThan(0);
      for (const product of products) {
        expect(Object.keys(product.sellerId).sort()).toEqual(PUBLIC_FIELDS);
        expect(product.sellerId).toMatchObject({
          _id: ids.approvedSeller,
          businessName: 'Arepas El Parche',
          phoneNumber: 3001234567,
          instagramUser: 'arepas',
        });
      }
    });

    it('the schedules carry only what the table renders', async () => {
      for (const product of await read()) {
        expectPublicSchedules(product.schedules);
      }
    });

    // The order that matters: the status comes from a field that is then
    // removed. Trimmed too early, this seller reads as closed.
    it('a running override still counts, though it is not in the answer', async () => {
      const product = (await read()).find(({ name }) => name === 'Arepa de queso');

      expect(product.availabilityStatus).toEqual({ state: 'available' });
      expect(product.sellerId.availabilityStatus).toEqual({ state: 'available' });
      expect(JSON.stringify(product)).not.toContain('availabilityOverrideUntil');
    });

    // T-218: the same for the closing, and the store says what its products say.
    it('a store closed for today says so, without the date', async () => {
      await Seller.findByIdAndUpdate(ids.approvedSeller, {
        availabilityOverrideUntil: null,
        closedUntil: new Date('2024-01-02T05:00:00.000Z'),
      });
      const product = (await read()).find(({ name }) => name === 'Arepa de queso');

      expect(product.availabilityStatus).toEqual(CLOSED_TODAY);
      expect(product.sellerId.availabilityStatus).toEqual(CLOSED_TODAY);
      expect(JSON.stringify(product)).not.toContain('closedUntil');
    });

    // T-191: no createdAt, updatedAt, __v or stock.
    it('the product carries exactly the public fields', async () => {
      const stored = await Product.findById(ids.approvedProduct).lean();
      for (const field of ['createdAt', 'updatedAt', '__v', 'stock']) {
        expect(stored).toHaveProperty(field);
      }

      for (const product of await read()) {
        expect(Object.keys(product).sort()).toEqual(PUBLIC_PRODUCT_FIELDS);
      }
    });

    it("the product's own fields are untouched", async () => {
      const product = (await read()).find(({ name }) => name === 'Arepa de queso');

      expect(product).toMatchObject({
        _id: ids.approvedProduct,
        price: 6000,
        section: 'antojos',
        category: ['Comida rápida'],
        availability: true,
      });
      expect(product.images).toHaveLength(1);
    });
  });

  describe('GET /api/sellers', () => {
    it('each seller carries exactly the public fields and its schedules', async () => {
      const sellers = await readSellers();

      expect(sellers).toHaveLength(1);
      expect(Object.keys(sellers[0]).sort()).toEqual([...PUBLIC_FIELDS, 'schedules'].sort());
      expect(sellers[0].businessName).toBe('Arepas El Parche');
      expectPublicSchedules(sellers[0].schedules);
    });

    it('the badge is computed, dates left out (T-218)', async () => {
      // What the scheduled job last saved does not matter.
      await Seller.findByIdAndUpdate(ids.approvedSeller, { availability: false });
      expect((await readSellers())[0].availabilityStatus).toEqual({ state: 'available' });

      await Seller.findByIdAndUpdate(ids.approvedSeller, {
        availabilityOverrideUntil: null,
        closedUntil: new Date('2024-01-02T05:00:00.000Z'),
      });
      const sellers = await readSellers();
      expect(sellers[0].availabilityStatus).toEqual(CLOSED_TODAY);
      expect(JSON.stringify(sellers)).not.toMatch(/closedUntil|availabilityOverrideUntil/);
    });

    it('one query for the timetables of every store (T-218)', async () => {
      await Seller.findByIdAndUpdate(ids.pendingSeller, { approved: true });
      const find = vi.spyOn(Schedule, 'find');
      expect(await readSellers()).toHaveLength(2);
      expect(find).toHaveBeenCalledTimes(1);
      find.mockRestore();
    });

    // `university` is filtered on and then dropped.
    it('still filters by university', async () => {
      expect(await readSellers('?university=universidad%20eafit')).toHaveLength(1);
      expect(await readSellers('?university=Universidad%20EIA')).toEqual([]);
    });
  });
});
