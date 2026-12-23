import { logger } from '@/lib/logger';
import { publicSellerFilter } from '@/lib/public-visibility';
import { asJson, PAGE_READ_TIMEOUT_MS, withTimeout } from '@/server/pageRead';
import { toPublicProduct, type PopulatedProduct } from '@/server/products/publicProduct';
import { connectDB } from '@/utils/connectDB';
import { isSellerOwnerOrAdmin } from '@/utils/lib/auth';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

/**
 * Every product of one seller, as GET /api/products/seller/[id] answers it. The
 * caller connects and validates the id first.
 *
 * T-166: a seller the public may not see (unapproved or paused) has an empty
 * list, except for its owner and for an admin, who reviews a pending seller on
 * its public page (T-170).
 */
export async function getSellerProducts(id: string, section?: 'antojos' | 'marketplace') {
  // Lowercase: getSchedulesBySeller keys its map by ObjectId.toString(),
  // which is always lowercase hex, and the regex accepts either case.
  const sellerId = id.toLowerCase();

  const isPublic = await Seller.exists({ _id: sellerId, ...publicSellerFilter() });
  if (!isPublic && !(await isSellerOwnerOrAdmin(sellerId))) return [];

  const [products, schedulesBySeller] = await Promise.all([
    Product.find({ sellerId, ...(section && { section }) })
      .populate({ path: 'sellerId', model: 'Seller' })
      .lean() as unknown as Promise<PopulatedProduct[]>,
    getSchedulesBySeller([sellerId]),
  ]);

  // One seller, so one set of schedules for every product.
  const schedules = schedulesBySeller.get(sellerId) ?? [];
  const now = new Date();

  // An admin can ask for an id whose seller no longer exists: its leftover
  // products have no owner to show.
  return products
    .filter(product => product.sellerId)
    .map(product => toPublicProduct(product, schedules, now));
}

/**
 * T-31b: the same list for the seller page, which has already found the seller.
 * Null when it could not be read: the browser then asks the API.
 */
export async function getSellerProductsForPage(id: string) {
  try {
    const read = connectDB().then(() => getSellerProducts(id));
    return asJson(await withTimeout(read, PAGE_READ_TIMEOUT_MS, "seller page's products"));
  } catch (error) {
    logger.error('getSellerProductsForPage: leaving the products to the browser', error);
    return null;
  }
}
