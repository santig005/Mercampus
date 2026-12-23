import type { FilterQuery, Types } from 'mongoose';

import { searchWords, wordRegex } from '@/utils/lib/search';
import type { ProductDoc } from '@/utils/models/productSchema';

type NamedSeller = { _id: Types.ObjectId; businessName: string };

export type ProductSearch = {
  /** Every word is in the product's name, its category or its store's name. */
  anywhere: FilterQuery<ProductDoc>;
  /** Every word is in the product's own name. */
  inName: FilterQuery<ProductDoc>;
  isInName: (name: string) => boolean;
};

/**
 * T-211: what the visitor typed, as filters for the listing. Null when it has
 * no letter or digit, so it can match nothing.
 *
 * `sellers` are the ones the listing may show: a store is only ever found
 * among those.
 */
export function buildProductSearch(
  text: string,
  sellers: NamedSeller[]
): ProductSearch | null {
  const patterns = searchWords(text).map(wordRegex);
  if (patterns.length === 0) return null;

  return {
    anywhere: {
      $and: patterns.map(pattern => {
        const stores = sellers.filter(seller => pattern.test(seller.businessName));
        return {
          $or: [
            { name: pattern },
            { category: pattern },
            ...(stores.length > 0
              ? [{ sellerId: { $in: stores.map(store => store._id) } }]
              : []),
          ],
        };
      }),
    },
    inName: { $and: patterns.map(name => ({ name })) },
    isInName: name => patterns.every(pattern => pattern.test(name)),
  };
}
