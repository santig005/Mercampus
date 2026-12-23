import type { Types } from 'mongoose';

import { toPublicSeller } from '@/lib/public-visibility';
import { productAvailability, storeAvailability } from '@/lib/store-availability';
import { publicSchedules, type LeanSchedule } from '@/utils/lib/schedules';
import type { ProductDoc } from '@/utils/models/productSchema';
import type { SellerDoc } from '@/utils/models/sellerSchema';

/** A lean product whose `sellerId` has been populated with its seller. */
export type PopulatedProduct = Omit<ProductDoc, 'sellerId'> & {
  _id: Types.ObjectId;
  sellerId: SellerDoc & { _id: Types.ObjectId };
};

// T-191: the product's own fields a visitor may read. An allow-list, like
// PUBLIC_SELLER_FIELDS, so a field added to the schema stays private until
// someone adds it here. Left out: `createdAt`, `updatedAt`, `__v` and `stock`,
// which no buyer screen reads. The listing's cursor and the sitemap take their
// dates from the stored document, not from this.
const PUBLIC_PRODUCT_FIELDS = [
  '_id',
  'name',
  'price',
  'description',
  'images',
  'section',
  'category',
  'availability',
] as const;

type PublicProductField = (typeof PUBLIC_PRODUCT_FIELDS)[number];

/** A field the document does not have stays absent. */
const pickPublicFields = (product: PopulatedProduct) =>
  Object.fromEntries(
    PUBLIC_PRODUCT_FIELDS.filter(field => field in product).map(field => [
      field,
      product[field],
    ])
  ) as Pick<PopulatedProduct, PublicProductField>;

/**
 * A product as the public routes answer it: the listing, the detail and a
 * seller's own list (T-165: one shape, because ProductModal cannot tell them
 * apart).
 *
 * T-184: `availabilityStatus` is computed first and the seller trimmed after,
 * in that order on purpose. The status needs `availabilityOverrideUntil`
 * (T-83) and `closedUntil` (T-218), which are private, so the routes keep populating the whole seller and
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
    ...pickPublicFields(product),
    // T-218: with its own badge, because SellerModal opens from a product too.
    sellerId: {
      ...toPublicSeller(product.sellerId),
      availabilityStatus: storeAvailability(schedules, now, product.sellerId),
    },
    schedules: publicSchedules(schedules),
    // T-122: from the numeric days, not the names publicSchedules() writes.
    availabilityStatus: productAvailability(
      product.availability,
      schedules,
      now,
      product.sellerId
    ),
  };
}
