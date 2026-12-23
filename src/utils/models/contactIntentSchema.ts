import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

import { CONTACT_PLACES } from '@/utils/resources/contactPlaces';

/**
 * T-144. One tap on "contact by WhatsApp".
 *
 * The owner's decision: the product, the store, the place and the time, and
 * NOTHING about the buyer - no user id, IP, cookie, session or device. Do not
 * add one: tests/unit/contact-intent-schema.test.js lists the exact fields.
 *
 * Not an `Order`: a tap is not a sale, and T-40's state machine could never
 * move it forward.
 */
const contactIntentSchema = new Schema(
  {
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true },
    // Absent when the contact came from a store and not from a product.
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    place: { type: String, enum: CONTACT_PLACES, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

// The seller's panel: one store, by date.
contactIntentSchema.index({ sellerId: 1, createdAt: -1 });

export type ContactIntentDoc = InferSchemaType<typeof contactIntentSchema>;

export const ContactIntent: Model<ContactIntentDoc> =
  (mongoose.models.ContactIntent as Model<ContactIntentDoc>) ||
  mongoose.model<ContactIntentDoc>('ContactIntent', contactIntentSchema);
