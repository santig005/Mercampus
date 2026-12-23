import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
}));

// From the seed.
const APPROVED_OWNER = 'user_seed_carlos';
const PENDING_OWNER = 'user_seed_laura';
const BUYER = 'user_seed_ana';
// A well-formed id that belongs to nothing.
const UNKNOWN_ID = '64b7f1c2a1b2c3d4e5f60718';

let route;
let ContactIntent;
let Seller;
let RATE_LIMITS;
let ids;

const post = (body, { ip = '203.0.113.7' } = {}) =>
  route.POST(
    new Request('http://localhost/api/contacts', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    })
  );

const saved = () => ContactIntent.find().lean();

// Every answer is the same one, saved or not.
const send = async (...args) => {
  const response = await post(...args);
  expect(response.status).toBe(204);
  expect(await response.text()).toBe('');
};

beforeAll(async () => {
  process.env.MONGO_URI = await startTestDb();
  route = await import('@/app/api/contacts/route');
  ({ ContactIntent } = await import('@/utils/models/contactIntentSchema'));
  ({ Seller } = await import('@/utils/models/sellerSchema'));
  ({ RATE_LIMITS } = await import('@/server/rate-limit/rateLimit'));
}, 120_000);

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  ({ ids } = await seedDatabase());
  await ContactIntent.deleteMany({});
  session.userId = null;
});

describe('POST /api/contacts (T-144)', () => {
  it('saves a visitor without a session: product, store, place and time, and no other key', async () => {
    const before = Date.now();
    await send({ place: 'product_page', productId: ids.approvedProduct });

    const [contact, ...others] = await saved();
    expect(others).toEqual([]);
    expect(Object.keys(contact).sort()).toEqual([
      '_id',
      'createdAt',
      'place',
      'productId',
      'sellerId',
    ]);
    expect(contact.productId.toString()).toBe(ids.approvedProduct);
    expect(contact.sellerId.toString()).toBe(ids.approvedSeller);
    expect(contact.place).toBe('product_page');
    expect(contact.createdAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('saves a contact from a store without a product', async () => {
    await send({ place: 'seller_modal', sellerId: ids.approvedSeller });

    const [contact] = await saved();
    expect(Object.keys(contact).sort()).toEqual(['_id', 'createdAt', 'place', 'sellerId']);
    expect(contact.sellerId.toString()).toBe(ids.approvedSeller);
  });

  it('saves the same keys for a signed-in buyer, and nothing that names them', async () => {
    session.userId = BUYER;
    await send({ place: 'product_modal', productId: ids.approvedProduct });

    const [contact] = await saved();
    expect(Object.keys(contact).sort()).toEqual([
      '_id',
      'createdAt',
      'place',
      'productId',
      'sellerId',
    ]);
    expect(JSON.stringify(contact)).not.toContain(BUYER);
  });

  it("does not count the owner's own tap, on a product or on the store", async () => {
    session.userId = APPROVED_OWNER;
    await send({ place: 'product_page', productId: ids.approvedProduct });
    await send({ place: 'seller_page', sellerId: ids.approvedSeller });

    expect(await saved()).toEqual([]);
  });

  it('counts a seller who contacts another store', async () => {
    session.userId = PENDING_OWNER;
    await send({ place: 'seller_page', sellerId: ids.approvedSeller });

    expect(await saved()).toHaveLength(1);
  });

  it("takes the store from the product, whatever store the body names", async () => {
    await send({
      place: 'product_page',
      productId: ids.approvedProduct,
      sellerId: ids.pendingSeller,
      createdAt: '2020-01-01T00:00:00Z',
      clerkId: BUYER,
    });

    const [contact] = await saved();
    expect(contact.sellerId.toString()).toBe(ids.approvedSeller);
    expect(contact.createdAt.getFullYear()).toBeGreaterThan(2020);
    expect(contact).not.toHaveProperty('clerkId');
  });

  it('ignores a product or a store that does not exist or is not approved', async () => {
    await send({ place: 'product_page', productId: UNKNOWN_ID });
    await send({ place: 'product_page', productId: ids.pendingProduct });
    await send({ place: 'seller_page', sellerId: UNKNOWN_ID });
    await send({ place: 'seller_page', sellerId: ids.pendingSeller });

    expect(await saved()).toEqual([]);
  });

  it('ignores a paused store and its products', async () => {
    await Seller.updateOne({ _id: ids.approvedSeller }, { $set: { paused: true } });
    await send({ place: 'product_page', productId: ids.approvedProduct });
    await send({ place: 'seller_page', sellerId: ids.approvedSeller });

    expect(await saved()).toEqual([]);
  });

  it.each([
    ['not JSON', () => 'nope'],
    ['empty', () => ''],
    ['null', () => 'null'],
    ['no place', () => ({ productId: ids.approvedProduct })],
    ['an unknown place', () => ({ place: 'home', productId: ids.approvedProduct })],
    ['a malformed id', () => ({ place: 'product_page', productId: 'nope' })],
    ['an operator as the id', () => ({ place: 'product_page', productId: { $ne: null } })],
    ['a product place with only a store', () => ({ place: 'product_page', sellerId: ids.approvedSeller })],
    ['a store place with only a product', () => ({ place: 'seller_page', productId: ids.approvedProduct })],
  ])('ignores a body that is wrong: %s', async (_, body) => {
    await send(body());

    expect(await saved()).toEqual([]);
  });

  it('stops saving over the limit, with the same answer, and only for that visitor', async () => {
    const { limit } = RATE_LIMITS.contact;
    const contact = { place: 'product_page', productId: ids.approvedProduct };
    for (let i = 0; i <= limit; i += 1) await send(contact);
    expect(await saved()).toHaveLength(limit);

    await send(contact, { ip: '203.0.113.8' });
    expect(await saved()).toHaveLength(limit + 1);
  });

  it('has its own bucket', async () => {
    await send({ place: 'product_page', productId: ids.approvedProduct });

    const keys = (await mongoose.connection.collection('ratelimits').find().toArray()).map(
      ({ key }) => key
    );
    expect(keys).toEqual([expect.stringMatching(/^contact:/)]);
  });
});
