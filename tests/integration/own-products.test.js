import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-166: what the seller's edit screen reads now that the public route hides
// unapproved and paused sellers.
const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => {
    throw new Error('Reading your own products must not reach Clerk.');
  },
}));

const APPROVED_OWNER = 'user_seed_carlos';
const PENDING_OWNER = 'user_seed_laura';
const BUYER = 'user_seed_ana';

let route;
let Product;
let Schedule;
let Seller;
let ids;

const read = async () => {
  const response = await route.GET();
  expect(response.status).toBe(200);
  return (await response.json()).products;
};

describe('GET /api/products/mine (T-166)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    route = await import('@/app/api/products/mine/route.js');
    ({ Product } = await import('@/utils/models/productSchema'));
    ({ Schedule } = await import('@/utils/models/scheduleSchema'));
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    session.userId = null;
  });

  it('401 without a session', async () => {
    expect((await route.GET()).status).toBe(401);
  });

  it('403 for a user with no seller profile', async () => {
    session.userId = BUYER;
    expect((await route.GET()).status).toBe(403);
  });

  it('an approved seller gets every section, and nobody else\'s products', async () => {
    session.userId = APPROVED_OWNER;
    const products = await read();

    expect(products.map(product => product.name).sort()).toEqual([
      'Arepa de queso',
      'Buñuelo',
      'Jugo de mango',
      'Termo Mercampus',
    ]);
    expect(new Set(products.map(product => product.sellerId))).toEqual(
      new Set([ids.approvedSeller])
    );
  });

  it('a pending seller keeps seeing its products', async () => {
    session.userId = PENDING_OWNER;
    expect((await read()).map(product => product.name).sort()).toEqual([
      'Brownie de chocolate',
      'Galletas de avena',
    ]);
  });

  it('a paused seller keeps seeing its products', async () => {
    await Seller.findByIdAndUpdate(ids.approvedSeller, { paused: true });
    session.userId = APPROVED_OWNER;
    expect(await read()).toHaveLength(4);
  });

  it('carries the badge status, override included', async () => {
    // One slot a minute long, on a day that is not today in any time zone:
    // closed whenever the test runs, unless the override says otherwise.
    await Schedule.deleteMany({ sellerId: ids.approvedSeller });
    const inThreeDays = ((new Date().getUTCDay() + 2) % 7) + 1;
    await Schedule.create({
      sellerId: ids.approvedSeller,
      day: inThreeDays,
      startTime: '10:00',
      endTime: '10:01',
    });
    session.userId = APPROVED_OWNER;
    const status = async () =>
      (await read()).find(product => product.name === 'Arepa de queso').availabilityStatus;

    expect((await status()).state).toBe('closed');

    await Seller.findByIdAndUpdate(ids.approvedSeller, {
      availabilityOverrideUntil: new Date(Date.now() + 60 * 60 * 1000),
    });
    expect(await status()).toEqual({ state: 'available' });
  });

  it('says what the badge will be once a switched-off product is on (T-192)', async () => {
    await Schedule.deleteMany({ sellerId: ids.approvedSeller });
    await Product.updateMany({ sellerId: ids.approvedSeller }, { availability: false });
    session.userId = APPROVED_OWNER;

    const [product] = await read();
    expect(product.availabilityStatus).toEqual({ state: 'off' });
    expect(product.statusWhenOn).toEqual({ state: 'no-schedule' });
  });
});
