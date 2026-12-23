import { getSellerForPage } from '@/server/sellers/getPublicSeller';

export type SellerPreview = {
  id: string;
  businessName: string;
  description: string | undefined;
  slogan: string | undefined;
  logo: string;
};

// Same as getProductForMetadata: what the Open Graph tags use, from the page's
// own read.
export async function getSellerForMetadata(id: string): Promise<SellerPreview | null> {
  const seller = await getSellerForPage(id);
  if (!seller) return null;

  return {
    id: String(seller._id),
    businessName: seller.businessName,
    description: seller.description ?? undefined,
    slogan: seller.slogan ?? undefined,
    logo: seller.logo,
  };
}
