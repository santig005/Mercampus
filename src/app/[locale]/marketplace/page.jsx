import { getTranslations, setRequestLocale } from 'next-intl/server';

import MarketplaceListing from '@/components/products/MarketplaceListing';
import { getFirstPage } from '@/server/products/getFirstPage';

// T-31: same shape as src/app/[locale]/antojos/page.jsx.
export async function generateMetadata({ params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Marketplace' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

export default async function page({ params, searchParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <MarketplaceListing initialPage={await getFirstPage(await searchParams, 'marketplace')} />
  );
}
