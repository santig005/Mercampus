import mongoose from 'mongoose';
import { createTranslator } from 'next-intl';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import { Seller } from '@/utils/models/sellerSchema';

// T-212: /antojos?producto=<id> is previewed as the product's own page.
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }) =>
    createTranslator({ locale, messages: { es, en }[locale], namespace }),
  setRequestLocale() {},
}));
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null }) }));
// The pages' components are not what is under test.
vi.mock('@/components/products/ProductPage', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerPage', () => ({ default: () => null }));

const UNKNOWN_ID = '64b7f1c2a1b2c3d4e5f60718';

let getSharedItemMetadata;
let productPage;
let sellerPage;
let ids;

const ownPage = (page, id, locale) => page.generateMetadata({ params: Promise.resolve({ id, locale }) });

describe('getSharedItemMetadata (T-212)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    ({ getSharedItemMetadata } = await import('@/server/metadata/getSharedItemMetadata'));
    productPage = await import('@/app/[locale]/antojos/[id]/page');
    sellerPage = await import('@/app/[locale]/antojos/sellers/[id]/page');
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
  });

  it.each(['es', 'en'])('is what the own page says (%s)', async locale => {
    const product = await getSharedItemMetadata({ producto: ids.approvedProduct }, locale);
    expect(product.openGraph.title).toMatch(/^Arepa de queso · \$\s6\.000$/);
    expect(product).toEqual(await ownPage(productPage, ids.approvedProduct, locale));

    const seller = await getSharedItemMetadata({ vendedor: ids.approvedSeller }, locale);
    expect(seller.title).toBe('Arepas El Parche');
    expect(seller).toEqual(await ownPage(sellerPage, ids.approvedSeller, locale));
  });

  it('points a product at its own section, whichever list it was opened from', async () => {
    const { alternates } = await getSharedItemMetadata({ producto: ids.marketplaceProduct }, 'en');
    expect(alternates.canonical).toBe(`/en/marketplace/${ids.marketplaceProduct}`);
  });

  it('says nothing of what is unknown, pending or paused', async () => {
    const nothing = async searchParams =>
      expect(await getSharedItemMetadata(searchParams, 'es')).toBeNull();

    await nothing({ producto: UNKNOWN_ID });
    await nothing({ vendedor: UNKNOWN_ID });
    await nothing({ producto: ids.pendingProduct });
    await nothing({ vendedor: ids.pendingSeller });

    await Seller.findByIdAndUpdate(ids.approvedSeller, { paused: true });
    await nothing({ producto: ids.approvedProduct });
    await nothing({ vendedor: ids.approvedSeller });
  });

  it('shows a seller saved before `paused` or `logo` existed', async () => {
    await Seller.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(ids.approvedSeller) },
      { $unset: { paused: '', logo: '' } }
    );
    expect(await getSharedItemMetadata({ producto: ids.approvedProduct }, 'es')).not.toBeNull();
    const seller = await getSharedItemMetadata({ vendedor: ids.approvedSeller }, 'es');
    expect(seller.openGraph.images[0].url).toContain('sellerlogos');
  });

  it('asks the database once', async () => {
    const queries = [];
    mongoose.set('debug', (collection, method) => {
      if (method !== 'createIndex') queries.push(`${collection}.${method}`);
    });
    try {
      await getSharedItemMetadata({ producto: ids.approvedProduct }, 'es');
      expect(queries).toEqual(['products.aggregate']);
      queries.length = 0;
      await getSharedItemMetadata({ vendedor: ids.approvedSeller }, 'es');
      expect(queries).toEqual(['sellers.findOne']);
    } finally {
      mongoose.set('debug', false);
    }
  });
});
