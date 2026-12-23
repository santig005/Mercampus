import { getTranslations, setRequestLocale } from 'next-intl/server';

import SellerListing from '@/components/seller/SellerListing';
import { getSharedItemMetadata } from '@/server/metadata/getSharedItemMetadata';

// T-212: a store opened from this list leaves ?vendedor=<id> in the address.
export async function generateMetadata({ params, searchParams }) {
  const { locale } = await params;
  const shared = await getSharedItemMetadata(await searchParams, locale);
  if (shared) return shared;

  const title = await getTranslations({ locale, namespace: 'PageTitles' });
  const t = await getTranslations({ locale, namespace: 'SellerList' });
  return { title: title('sellers'), description: t('metaDescription') };
}

export default async function page({ params }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SellerListing />;
}
