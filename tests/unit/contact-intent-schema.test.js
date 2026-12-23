import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import '@/utils/connectDB';
import { ContactIntent } from '@/utils/models/contactIntentSchema';

const sellerId = new mongoose.Types.ObjectId();
const productId = new mongoose.Types.ObjectId();

describe('ContactIntent (T-144)', () => {
  it('has the product, the store, the place and the time, and no other field', () => {
    expect(Object.keys(ContactIntent.schema.paths).sort()).toEqual([
      '_id',
      'createdAt',
      'place',
      'productId',
      'sellerId',
    ]);
  });

  it('drops anything about the buyer that somebody tries to save', () => {
    const contact = new ContactIntent({
      sellerId,
      productId,
      place: 'product_page',
      clerkId: 'user_x',
      ip: '203.0.113.7',
    });

    expect(Object.keys(contact.toObject()).sort()).toEqual([
      '_id',
      'place',
      'productId',
      'sellerId',
    ]);
  });

  it('needs a store and a known place, but not a product', () => {
    expect(new ContactIntent({ sellerId, place: 'seller_page' }).validateSync()).toBeUndefined();
    expect(
      Object.keys(new ContactIntent({ place: 'somewhere' }).validateSync().errors).sort()
    ).toEqual(['place', 'sellerId']);
  });

  it("has an index for the panel's query", () => {
    expect(ContactIntent.schema.indexes().map(([keys]) => keys)).toEqual([
      { sellerId: 1, createdAt: -1 },
    ]);
  });

  it('is registered by connectDB, which is what creates it in production', () => {
    expect(mongoose.models.ContactIntent).toBe(ContactIntent);
  });
});
