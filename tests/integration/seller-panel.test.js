import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// Same stubbed Clerk session as sellerContextData.test.js / autorizacion.test.js.
const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
}));

const signInAs = clerkId => {
  session.userId = clerkId;
};
const signOut = () => {
  session.userId = null;
};

// From the seed.
const APPROVED_OWNER_CLERK_ID = 'user_seed_carlos';
const PENDING_OWNER_CLERK_ID = 'user_seed_laura';
const BUYER_CLERK_ID = 'user_seed_ana';

let getSellerPanelStats;
let Order;
let Seller;
let ContactIntent;
let ids;

describe('getSellerPanelStats (T-44, T-144)', () => {
  beforeAll(async () => {
    // connectDB reads MONGO_URI when imported, so it has to be set before
    // loading the module (same order as sellerContextData.test.js).
    process.env.MONGO_URI = await startTestDb();
    ({ getSellerPanelStats } = await import('@/server/orders/getSellerPanelStats'));
    ({ Order } = await import('@/utils/models/orderSchema'));
    ({ Seller } = await import('@/utils/models/sellerSchema'));
    ({ ContactIntent } = await import('@/utils/models/contactIntentSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    await ContactIntent.deleteMany({});
    signOut();
  });

  it('sin sesion: no-session', async () => {
    expect(await getSellerPanelStats()).toEqual({ status: 'no-session' });
  });

  it('usuario sin perfil de vendedor: no-seller', async () => {
    signInAs(BUYER_CLERK_ID);
    expect(await getSellerPanelStats()).toEqual({ status: 'no-seller' });
  });

  it('vendedor sin aprobar: not-approved', async () => {
    signInAs(PENDING_OWNER_CLERK_ID);
    expect(await getSellerPanelStats()).toEqual({ status: 'not-approved' });
  });

  it('approved seller with no orders and no contacts: no sales block, contacts at zero (T-144)', async () => {
    signInAs(APPROVED_OWNER_CLERK_ID);

    expect(await getSellerPanelStats()).toEqual({
      status: 'ok',
      sellerId: ids.approvedSeller,
      contacts: { thisWeek: 0, lastWeek: 0, last30Days: 0, topProducts: [] },
      orders: null,
    });
  });

  it('solo cuenta los pedidos de este vendedor, no los de otro', async () => {
    signInAs(APPROVED_OWNER_CLERK_ID);
    const seller = await Seller.findOne({ businessName: 'Arepas El Parche' });
    const otherSellerId = new mongoose.Types.ObjectId();
    const buyerId = new mongoose.Types.ObjectId();

    await Order.create([
      {
        buyerId,
        sellerId: seller._id,
        lineItems: [{ productId: new mongoose.Types.ObjectId(), name: 'Arepa de queso', price: 6000, quantity: 2 }],
        status: 'completed',
        history: [
          { status: 'pending', at: new Date() },
          { status: 'completed', at: new Date() },
        ],
      },
      {
        buyerId,
        sellerId: otherSellerId, // a different seller entirely
        lineItems: [{ productId: new mongoose.Types.ObjectId(), name: 'No es mio', price: 1000, quantity: 1 }],
        status: 'completed',
        history: [
          { status: 'pending', at: new Date() },
          { status: 'completed', at: new Date() },
        ],
      },
    ]);

    const result = await getSellerPanelStats();

    expect(result.status).toBe('ok');
    expect(result.orders.totalOrders).toBe(1);
    expect(result.orders.topProducts).toEqual([{ name: 'Arepa de queso', quantity: 2 }]);
  });

  it('mezcla de estados: cancelacion, ventas y horas pico reflejan solo lo real', async () => {
    signInAs(APPROVED_OWNER_CLERK_ID);
    const seller = await Seller.findOne({ businessName: 'Arepas El Parche' });
    const buyerId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const now = new Date();

    await Order.create([
      {
        buyerId,
        sellerId: seller._id,
        lineItems: [{ productId, name: 'Arepa de queso', price: 6000, quantity: 1 }],
        status: 'completed',
        createdAt: now,
        history: [
          { status: 'pending', at: now },
          { status: 'completed', at: now },
        ],
      },
      {
        buyerId,
        sellerId: seller._id,
        lineItems: [{ productId, name: 'Arepa de queso', price: 6000, quantity: 1 }],
        status: 'cancelled',
        createdAt: now,
        history: [
          { status: 'pending', at: now },
          { status: 'cancelled', at: now },
        ],
      },
    ]);

    const result = await getSellerPanelStats();

    expect(result.status).toBe('ok');
    expect(result.orders.totalOrders).toBe(2);
    expect(result.orders.cancelledOrders).toBe(1);
    expect(result.orders.cancellationRate).toBe(50);
    // Only the completed order counts as a sale / top product.
    expect(result.orders.topProducts).toEqual([{ name: 'Arepa de queso', quantity: 1 }]);
    // Both orders count towards peak hours, cancelled or not.
    const totalPeakHourOrders = result.orders.peakHours.reduce((sum, entry) => sum + entry.orders, 0);
    expect(totalPeakHourOrders).toBe(2);
  });

  it('el resultado es JSON plano, no documentos de Mongoose', async () => {
    signInAs(APPROVED_OWNER_CLERK_ID);
    const result = await getSellerPanelStats();

    expect(() => JSON.stringify(result)).not.toThrow();
  });
});

// Its own `now`, a Wednesday, so no test depends on the day it runs.
describe('getContactStats (T-144)', () => {
  const NOW = new Date('2026-12-23T15:00:00Z');
  let getContactStats;
  let Product;
  let seeded;

  const tap = (createdAt, overrides = {}) => ({
    sellerId: new mongoose.Types.ObjectId(seeded.approvedSeller),
    place: 'product_page',
    createdAt: new Date(createdAt),
    ...overrides,
  });
  const stats = sellerId => getContactStats(new mongoose.Types.ObjectId(sellerId), NOW);

  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    ({ getContactStats } = await import('@/server/contacts/getContactStats'));
    ({ Product } = await import('@/utils/models/productSchema'));
    ({ ContactIntent } = await import('@/utils/models/contactIntentSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids: seeded } = await seedDatabase());
    await ContactIntent.deleteMany({});
  });

  it('splits the weeks at midnight on Monday in Bogotá', async () => {
    await ContactIntent.create([
      tap('2026-12-21T05:00:00Z'), // Monday 00:00
      tap('2026-12-23T14:00:00Z'),
      tap('2026-12-21T04:59:59Z'), // Sunday 23:59
      tap('2026-12-14T04:59:59Z'), // two weeks ago
      tap('2026-11-24T04:59:59Z'), // 31 days ago
    ]);

    expect(await stats(seeded.approvedSeller)).toMatchObject({
      thisWeek: 2,
      lastWeek: 1,
      last30Days: 4,
    });
  });

  it('ranks the products of the last 30 days, without a deleted one', async () => {
    const [arepa, bunuelo] = await Promise.all(
      ['Arepa de queso', 'Buñuelo'].map(name => Product.findOne({ name }))
    );
    await ContactIntent.create([
      tap('2026-12-22T15:00:00Z', { productId: bunuelo._id }),
      tap('2026-12-10T15:00:00Z', { productId: bunuelo._id }),
      tap('2026-12-22T15:00:00Z', { productId: arepa._id }),
      tap('2026-10-01T15:00:00Z', { productId: arepa._id }),
      tap('2026-12-22T15:00:00Z', { productId: new mongoose.Types.ObjectId() }),
      tap('2026-12-22T15:00:00Z', { place: 'seller_page' }),
    ]);

    const { topProducts, last30Days } = await stats(seeded.approvedSeller);
    expect(topProducts).toEqual([
      { id: bunuelo._id.toString(), name: 'Buñuelo', contacts: 2 },
      { id: arepa._id.toString(), name: 'Arepa de queso', contacts: 1 },
    ]);
    expect(last30Days).toBe(5);
  });

  it("never counts another store's contacts", async () => {
    await ContactIntent.create([tap('2026-12-22T15:00:00Z')]);

    expect(await stats(seeded.pendingSeller)).toEqual({
      thisWeek: 0,
      lastWeek: 0,
      last30Days: 0,
      topProducts: [],
    });
  });

  it('reads through the index', async () => {
    await ContactIntent.syncIndexes();
    const plan = await ContactIntent.find({
      sellerId: seeded.approvedSeller,
      createdAt: { $gte: NOW },
    }).explain('queryPlanner');

    expect(JSON.stringify(plan.queryPlanner.winningPlan)).toContain('IXSCAN');
  });
});
