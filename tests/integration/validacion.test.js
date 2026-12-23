import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

const session = vi.hoisted(() => ({ userId: null }));

// Since T-12c identity is the token's clerkId: there is no need to stub
// clerkClient() ni currentUser().
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
}));

const OWNER = 'user_seed_carlos'; // from the seed: owner of the approved seller

const put = body =>
  new Request('http://localhost/api', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });

let productRoute;
let sellerRoute;
let Product;
let Seller;
let ids;

describe('validation at the edge', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    productRoute = await import('@/app/api/products/[id]/route.js');
    sellerRoute = await import('@/app/api/sellers/[id]/route.js');
    ({ Product } = await import('@/utils/models/productSchema'));
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    session.userId = OWNER;
  });

  it('400 with the field detail when the type does not match', async () => {
    const response = await productRoute.PUT(put({ price: 'gratis' }), {
      params: Promise.resolve({ id: ids.approvedProduct }),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.fields.map(f => f.field)).toContain('price');
  });

  // The add and edit forms send the price as the string their text input
  // holds, in the Colombian format. Until this change "9.000" answered 400 -
  // and a naive Number() would have stored it as 9, which is why the check
  // reads the stored document rather than trusting the status.
  it('accepts a price the way the forms send it, "9.000", and stores 9000', async () => {
    const response = await productRoute.PUT(put({ price: '9.000' }), {
      params: Promise.resolve({ id: ids.approvedProduct }),
    });

    expect(response.status).toBe(200);
    const product = await Product.findById(ids.approvedProduct).lean();
    expect(product.price).toBe(9000);
  });

  it('400 if the category does not belong to the section, instead of a 500 on save', async () => {
    const response = await productRoute.PUT(
      put({ section: 'antojos', category: ['Tecnología'] }),
      { params: Promise.resolve({ id: ids.approvedProduct }) }
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.fields[0].field).toBe('category');
    expect(body.fields[0].message).toContain('Tecnología');
  });

  it('400 if the name comes empty', async () => {
    const response = await productRoute.PUT(put({ name: '   ' }), {
      params: Promise.resolve({ id: ids.approvedProduct }),
    });

    expect(response.status).toBe(400);
  });

  it('does not let the client reassign the product to another seller', async () => {
    const antes = await Product.findById(ids.approvedProduct);

    const response = await productRoute.PUT(
      put({ name: 'Arepa', sellerId: ids.pendingSeller }),
      { params: Promise.resolve({ id: ids.approvedProduct }) }
    );

    expect(response.status).toBe(200);
    const despues = await Product.findById(ids.approvedProduct);
    // sellerId is not declared in the validation schema, so Zod drops it
    // before it ever reaches Mongoose.
    expect(despues.sellerId.toString()).toBe(antes.sellerId.toString());
  });

  it('does not let a seller self-approve through the body', async () => {
    await Seller.findByIdAndUpdate(ids.approvedSeller, { approved: false });

    const response = await sellerRoute.PUT(
      put({ slogan: 'Nuevo eslogan', approved: true }),
      { params: Promise.resolve({ id: ids.approvedSeller }) }
    );

    expect(response.status).toBe(200);
    const seller = await Seller.findById(ids.approvedSeller);
    expect(seller.slogan).toBe('Nuevo eslogan');
    expect(seller.approved).toBe(false);
  });

  it('400 if the phone number is not numeric', async () => {
    const response = await sellerRoute.PUT(put({ phoneNumber: '300-123' }), {
      params: Promise.resolve({ id: ids.approvedSeller }),
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.fields.map(f => f.field)).toContain('phoneNumber');
  });

  it('accepts a valid body', async () => {
    const response = await productRoute.PUT(
      put({ name: 'Arepa con todo', price: 9000 }),
      { params: Promise.resolve({ id: ids.approvedProduct }) }
    );

    expect(response.status).toBe(200);
    const product = await Product.findById(ids.approvedProduct);
    expect(product.name).toBe('Arepa con todo');
    expect(product.price).toBe(9000);
  });

  describe('query params', () => {
    it('400 if sellerId is not an ObjectId, instead of a 500 CastError', async () => {
      const productsRoute = await import('@/app/api/products/route.js');

      const response = await productsRoute.GET(
        new Request('http://localhost/api/products?sellerId=no-es-un-id')
      );

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.fields.map(f => f.field)).toContain('sellerId');
    });

    it('a query with no params still returns the listing', async () => {
      const productsRoute = await import('@/app/api/products/route.js');

      const response = await productsRoute.GET(
        new Request('http://localhost/api/products')
      );

      expect(response.status).toBe(200);
      const { products } = await response.json();
      expect(products.length).toBeGreaterThan(0);
    });
  });
});
