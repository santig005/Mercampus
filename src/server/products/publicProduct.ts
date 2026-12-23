import type { Types } from 'mongoose';

import { toPublicSeller } from '@/lib/public-visibility';
import { productAvailability } from '@/lib/store-availability';
import { publicSchedules, type LeanSchedule } from '@/utils/lib/schedules';
import type { ProductDoc } from '@/utils/models/productSchema';
import type { SellerDoc } from '@/utils/models/sellerSchema';

/** A lean product whose `sellerId` has been populated with its seller. */
export type PopulatedProduct = Omit<ProductDoc, 'sellerId'> & {
  _id: Types.ObjectId;
  sellerId: SellerDoc & { _id: Types.ObjectId };
};

/**
 * A product as the public routes answer it: the listing, the detail and a
 * seller's own list (T-165: one shape, because ProductModal cannot tell them
 * apart).
 *
 * T-184: `availabilityStatus` is computed first and the seller trimmed after,
 * in that order on purpose. The status needs `availabilityOverrideUntil`
 * (T-83), which is private, so the routes keep populating the whole seller and
 * the trimming happens here, on the way out - not in the query.
 *
 * `now` is the caller's, so every product in one response agrees on it (T-123).
 */
export function toPublicProduct(
  product: PopulatedProduct,
  schedules: LeanSchedule[],
  now: Date
) {
  return {
    ...product,
    sellerId: toPublicSeller(product.sellerId),
    schedules: publicSchedules(schedules),
    // T-122: from the numeric days, not the names publicSchedules() writes.
    availabilityStatus: productAvailability(
      product.availability,
      schedules,
      now,
      product.sellerId.availabilityOverrideUntil
    ),
  };
}
