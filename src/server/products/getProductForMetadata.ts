import { getProductForPage } from '@/server/products/getPublicProduct';

export type ProductPreview = {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string | undefined;
  // T-151: the Product JSON-LD wants every image, not just the first one the
  // Open Graph tags use, plus `section` to build the same canonical URL
  // src/lib/sitemap.ts already builds for the sitemap entry.
  images: string[];
  section: string;
  storeName: string;
};

// The part of the product the Open Graph tags and the JSON-LD use. It shares the
// page's read (T-31b), so it is null exactly when the page is a 404.
export async function getProductForMetadata(id: string): Promise<ProductPreview | null> {
  const product = await getProductForPage(id);
  if (!product) return null;

  return {
    id: product._id,
    name: product.name,
    description: product.description,
    price: product.price,
    image: product.images?.[0],
    images: product.images ?? [],
    section: product.section,
    storeName: product.sellerId.businessName,
  };
}
