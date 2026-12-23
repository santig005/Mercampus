import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-31b: what the product and seller pages hand to the browser is exactly what
// the public API answers, for whoever is asking.
const session = vi.hoisted(() => ({ userId: null, publicMetadata: {} }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => ({
    users: { getUser: async () => ({ publicMetadata: session.publicMetadata }) },
  }),
}));

const UNKNOWN_ID = '64b7f1c2a1b2c3d4e5f60718';

let routes;
let getProductForPage;
let getSellerForPage;
let getSellerProductsForPage;
let Seller;
let ids;

const answer = async (route, id) => {
  const response = await route.GET(new Request(`http://localhost/api/${id}`), {
    params: Promise.resolve({ id }),
  });
  return response.json();
};

describe('data of the detail pages (T-31b)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    routes = {
      product: await import('@/app/api/products/[id]/route.js'),
      seller: await import('@/app/api/sellers/[id]/route.js'),
      sellerProducts: await import('@/app/api/products/seller/[id]/route.js'),
    };
    ({ getProductForPage } = await import('@/server/products/getPublicProduct'));
    ({ getSellerForPage } = await import('@/server/sellers/getPublicSeller'));
    ({ getSellerProductsForPage } = await import('@/server/products/getSellerProducts'));
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    session.userId = null;
    session.publicMetadata = {};
  });

  it('a product is the API’s answer', async () => {
    const product = await getProductForPage(ids.approvedProduct);

    expect(product.name).toBe('Arepa de queso');
    expect(product).toEqual(await answer(routes.product, ids.approvedProduct));
  });

  it('a seller and its products are the API’s answers', async () => {
    const seller = await getSellerForPage(ids.approvedSeller);
    const products = await getSellerProductsForPage(ids.approvedSeller);

    expect(seller.schedules[0].day).toBe('Lunes');
    expect({ seller }).toEqual(await answer(routes.seller, ids.approvedSeller));
    expect(products).toHaveLength(4);
    expect({ products }).toEqual(await answer(routes.sellerProducts, ids.approvedSeller));
  });

  it.each([UNKNOWN_ID, 'not-an-id'])('nothing for %s', async id => {
    await expect(getProductForPage(id)).resolves.toBeNull();
    await expect(getSellerForPage(id)).resolves.toBeNull();
  });

  it('nothing for the product of a pending or paused seller', async () => {
    await expect(getProductForPage(ids.pendingProduct)).resolves.toBeNull();

    await Seller.findByIdAndUpdate(ids.approvedSeller, { paused: true });
    await expect(getProductForPage(ids.approvedProduct)).resolves.toBeNull();
  });

  // T-170: the admin reviews a pending seller on this page.
  it('a pending seller is shown, its products only to an admin', async () => {
    expect((await getSellerForPage(ids.pendingSeller)).businessName).toBe('Postres Laura');
    await expect(getSellerProductsForPage(ids.pendingSeller)).resolves.toEqual([]);

    session.userId = 'user_admin_without_mongo_document';
    session.publicMetadata = { role: 'admin' };
    await expect(getSellerProductsForPage(ids.pendingSeller)).resolves.toHaveLength(2);
  });
});
