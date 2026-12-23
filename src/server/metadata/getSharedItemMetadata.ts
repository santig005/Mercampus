import { Types } from 'mongoose';
import { getTranslations } from 'next-intl/server';

import { logger } from '@/lib/logger';
import { buildProductMetadata, buildSellerMetadata } from '@/lib/metadata';
import { PRODUCT_PARAM, SELLER_PARAM } from '@/lib/modal-url';
import { publicSellerFilter } from '@/lib/public-visibility';
import { productIdSchema } from '@/lib/validators/product';
import { sellerIdSchema } from '@/lib/validators/seller';
import { withTimeout } from '@/server/pageRead';
import type { ProductPreview } from '@/server/products/getProductForMetadata';
import type { SellerPreview } from '@/server/sellers/getSellerForMetadata';
import { connectDB } from '@/utils/connectDB';
import { Product, type ProductDoc } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

type SearchParams = Record<string, string | string[] | undefined>;

// The list is fine without this, so it waits no longer than for its products.
const TIMEOUT_MS = 3000;

type ProductWithStore = Pick<
  ProductDoc,
  'name' | 'description' | 'price' | 'images' | 'section'
> & { _id: Types.ObjectId; store: { businessName: string } };

// One query, with the store joined in the database. getPublicProduct() needs
// three: it also reads the timetable, which a preview does not show.
async function findProduct(id: string): Promise<ProductPreview | null> {
  const [product] = await Product.aggregate<ProductWithStore>([
    { $match: { _id: new Types.ObjectId(id) } },
    {
      $lookup: {
        from: Seller.collection.name,
        let: { sellerId: '$sellerId' },
        pipeline: [
          { $match: { $expr: { $eq: ['$_id', '$$sellerId'] }, ...publicSellerFilter() } },
          { $project: { businessName: 1 } },
        ],
        as: 'store',
      },
    },
    // Drops the product when its seller is not public.
    { $unwind: '$store' },
    { $project: { name: 1, description: 1, price: 1, images: 1, section: 1, store: 1 } },
  ]);
  if (!product) return null;

  const { _id, store, images, ...rest } = product;
  return {
    ...rest,
    id: String(_id),
    image: images?.[0],
    images: images ?? [],
    storeName: store.businessName,
  };
}

// Not getSellerForMetadata(): the seller's page also shows a seller who is
// waiting for approval (T-170), and a list must not name one.
async function findSeller(id: string): Promise<SellerPreview | null> {
  // Not lean: an old document relies on the schema's defaults (T-136).
  const seller = await Seller.findOne({ _id: id, ...publicSellerFilter() }).select(
    'businessName description slogan logo'
  );
  if (!seller) return null;

  return {
    id: String(seller._id),
    businessName: seller.businessName,
    description: seller.description ?? undefined,
    slogan: seller.slogan ?? undefined,
    logo: seller.logo,
  };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * T-212: a list's address while a product or a store is open over it
 * (?producto=, ?vendedor=) is what people copy, so it is previewed as that
 * item's own page. Null when there is nothing to say, a failed read included:
 * the list then keeps its own metadata.
 */
export async function getSharedItemMetadata(searchParams: SearchParams, locale: string) {
  // The product first, as ModalStack shows them.
  const productId = productIdSchema.safeParse(first(searchParams[PRODUCT_PARAM]));
  const sellerId = sellerIdSchema.safeParse(first(searchParams[SELLER_PARAM]));
  if (!productId.success && !sellerId.success) return null;

  const read = async () => {
    await connectDB();
    const language = { locale, t: await getTranslations({ locale, namespace: 'LinkPreview' }) };

    if (productId.success) {
      const product = await findProduct(productId.data);
      return product && buildProductMetadata(product, language);
    }
    const seller = await findSeller(sellerId.data!);
    return seller && buildSellerMetadata(seller, language);
  };

  try {
    return await withTimeout(read(), TIMEOUT_MS, 'shared item preview');
  } catch (error) {
    logger.error('getSharedItemMetadata: the list keeps its own preview', error);
    return null;
  }
}
