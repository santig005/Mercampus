import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-165: a product opened from a seller's product list (product -> seller ->
// product) showed no seller and no schedule, and its WhatsApp button had no
// number, because this route returned bare Product documents - `sellerId` as
// a plain id, no `schedules` - while ProductModal expects the listing's shape.

// T-166: the route asks who is calling when the seller is not public.
const session = vi.hoisted(() => ({ userId: null, publicMetadata: {} }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => ({
    users: { getUser: async () => ({ publicMetadata: session.publicMetadata }) },
  }),
}));

// From the seed. The admin has no Mongo User document on purpose: approving a
// seller does not need one, so reviewing its products must not either.
const APPROVED_OWNER = 'user_seed_carlos';
const PENDING_OWNER = 'user_seed_laura';
const BUYER = 'user_seed_ana';
const ADMIN = 'user_admin_without_mongo_document';

const signInAs = (clerkId, publicMetadata = {}) => {
  session.userId = clerkId;
  session.publicMetadata = publicMetadata;
};

let route;
let Seller;
let ids;

describe('GET /api/products/seller/[id] (T-165)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    route = await import('@/app/api/products/seller/[id]/route.js');
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    signInAs(null);
  });

  const get = (id, query = '') =>
    route.GET(new Request(`http://localhost/api/products/seller/${id}${query}`), {
      params: Promise.resolve({ id }),
    });

  it('each product carries the populated seller, like the listing', async () => {
    const response = await get(ids.approvedSeller);

    expect(response.status).toBe(200);
    const { products } = await response.json();
    expect(products.length).toBeGreaterThan(0);
    for (const product of products) {
      // The fields ProductModal reads for the header and the WhatsApp link.
      expect(product.sellerId._id).toBe(ids.approvedSeller);
      expect(product.sellerId.businessName).toBe('Arepas El Parche');
      expect(product.sellerId.phoneNumber).toBeTruthy();
    }
  });

  it('each product carries the seller schedules, with day names', async () => {
    const { products } = await (await get(ids.approvedSeller)).json();

    for (const product of products) {
      expect(product.schedules.length).toBeGreaterThan(0);
      expect(product.schedules[0].day).toBe('Lunes');
    }
  });

  it('each product carries availabilityStatus, like the listing', async () => {
    const { products } = await (await get(ids.approvedSeller)).json();

    for (const product of products) {
      expect(product.availabilityStatus).toBeDefined();
    }
  });

  it('an uppercase id still finds the schedules', async () => {
    const { products } = await (await get(ids.approvedSeller.toUpperCase())).json();

    expect(products.length).toBeGreaterThan(0);
    expect(products[0].schedules.length).toBeGreaterThan(0);
  });

  it('filters by section', async () => {
    const { products } = await (await get(ids.approvedSeller, '?section=marketplace')).json();

    for (const product of products) {
      expect(product.section).toBe('marketplace');
    }
  });

  it('400, not 500, for a malformed id', async () => {
    const response = await get('not-an-id');

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toMatch(/CastError|Cast to ObjectId/);
  });

  it('400 for an unknown section', async () => {
    expect((await get(ids.approvedSeller, '?section=otra')).status).toBe(400);
  });

  // T-166. `owner` and `other` are named per case, so "another seller" is
  // always someone with a store of their own, not just any user.
  describe.each([
    {
      state: 'pending',
      sellerKey: 'pendingSeller',
      owner: PENDING_OWNER,
      other: APPROVED_OWNER,
      productNames: ['Brownie de chocolate', 'Galletas de avena'],
      arrange: async () => {},
    },
    {
      state: 'paused',
      sellerKey: 'approvedSeller',
      owner: APPROVED_OWNER,
      other: PENDING_OWNER,
      productNames: ['Arepa de queso', 'Buñuelo', 'Jugo de mango', 'Termo Mercampus'],
      arrange: async () => {
        await Seller.findByIdAndUpdate(ids.approvedSeller, { paused: true });
      },
    },
  ])('a $state seller (T-166)', ({ sellerKey, owner, other, productNames, arrange }) => {
    beforeEach(arrange);

    const names = async () => {
      const response = await get(ids[sellerKey]);
      expect(response.status).toBe(200);
      return (await response.json()).products.map(product => product.name).sort();
    };

    it('signed out: no products', async () => {
      expect(await names()).toEqual([]);
    });

    it('a buyer: no products', async () => {
      signInAs(BUYER);
      expect(await names()).toEqual([]);
    });

    it('another seller: no products', async () => {
      signInAs(other);
      expect(await names()).toEqual([]);
    });

    it('the owner: all of them', async () => {
      signInAs(owner);
      expect(await names()).toEqual(productNames);
    });

    it('the owner, with an uppercase id', async () => {
      signInAs(owner);
      const { products } = await (await get(ids[sellerKey].toUpperCase())).json();
      expect(products).toHaveLength(productNames.length);
    });

    it('an admin: all of them', async () => {
      signInAs(ADMIN, { role: 'admin' });
      expect(await names()).toEqual(productNames);
    });

    // The owner and the admin get more products, not more of the seller.
    it('an admin still gets only the public seller fields', async () => {
      signInAs(ADMIN, { role: 'admin' });
      const { products } = await (await get(ids[sellerKey])).json();
      for (const product of products) {
        expect(product.sellerId).not.toHaveProperty('userId');
        expect(product.sellerId).not.toHaveProperty('approved');
      }
    });

    it('answers a stranger exactly like an id that matches nothing', async () => {
      const [hidden, unknown] = await Promise.all([
        get(ids[sellerKey]),
        get('64b7f1c2a1b2c3d4e5f60718'),
      ]);

      expect(unknown.status).toBe(hidden.status);
      expect(await unknown.json()).toEqual(await hidden.json());
    });
  });
});
