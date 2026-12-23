import { setRequestLocale } from 'next-intl/server';

import SellerListing from '@/components/seller/SellerListing';
import { getSharedItemMetadata } from '@/server/metadata/getSharedItemMetadata';

// T-212: a store opened from this list leaves ?vendedor=<id> in the address.
// Without it, the root layout's metadata applies, as before.
export async function generateMetadata({ params, searchParams }) {
  const { locale } = await params;
  return (await getSharedItemMetadata(await searchParams, locale)) ?? {};
}

export default async function page({ params }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SellerListing />;
}
