import { publicSellerFilter } from '@/lib/public-visibility';
import { productIdSchema } from '@/lib/validators/product';
import { asJson, PAGE_READ_TIMEOUT_MS, perRequest, withTimeout } from '@/server/pageRead';
import { toPublicProduct, type PopulatedProduct } from '@/server/products/publicProduct';
import { connectDB } from '@/utils/connectDB';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { Product } from '@/utils/models/productSchema';

export type PublicProduct = Omit<ReturnType<typeof toPublicProduct>, '_id'> & { _id: string };

/**
 * One product as GET /api/products/[id] answers it, or null. The caller connects
 * and validates the id first.
 *
 * T-97 (audit finding F28): the owner is populated behind publicSellerFilter()
 * and checked before being dereferenced. Reading `product.sellerId._id` straight
 * away made every product whose seller is not visible answer 500: 17 of 112 on
 * 2026-09-08.
 *
 * Null for two different reasons on purpose: the product does not exist, or its
 * owner is not public. Telling them apart would say "this product exists but you
 * may not see it".
 */
export async function getPublicProduct(id: string) {
  const product = (await Product.findById(id)
    .populate({ path: 'sellerId', model: 'Seller', match: publicSellerFilter() })
    .lean()) as unknown as PopulatedProduct | null;

  if (!product?.sellerId) return null;

  const sellerId = product.sellerId._id;
  const schedules = (await getSchedulesBySeller([sellerId])).get(sellerId.toString()) ?? [];

  return toPublicProduct(product, schedules, new Date());
}

/**
 * T-31b: the same answer for the product pages. Null means 404, a malformed id
 * included. Rejects when the read fails or is slow, which shows the error page.
 */
export const getProductForPage = perRequest<PublicProduct | null>(async id => {
  const parsedId = productIdSchema.safeParse(id);
  if (!parsedId.success) return null;

  const read = connectDB().then(() => getPublicProduct(parsedId.data));
  return asJson(await withTimeout(read, PAGE_READ_TIMEOUT_MS, 'product page'));
});
