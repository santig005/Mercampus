import { getTranslations, setRequestLocale } from 'next-intl/server';

import AntojosListing from '@/components/products/AntojosListing';
import { getSharedItemMetadata } from '@/server/metadata/getSharedItemMetadata';
import { getFirstPage } from '@/server/products/getFirstPage';

// T-152: a Server Component so this route can have metadata of its own and,
// since T-31, the first page of products in its HTML. The listing itself
// (session greeting, search, grid) is interactive and lives in AntojosListing. Before this, the page was 'use client' and could
// not export metadata, so /antojos - where every visit to `/` lands -
// rendered the root layout's generic title and description.
//
// The title is the bare name; the root layout's template adds " · Mercampus"
// (T-76).
export async function generateMetadata({ params, searchParams }) {
  const { locale } = await params;
  const shared = await getSharedItemMetadata(await searchParams, locale);
  if (shared) return shared;

  const t = await getTranslations({ locale, namespace: 'Antojos' });
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

export default async function page({ params, searchParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AntojosListing initialPage={await getFirstPage(await searchParams, 'antojos')} />;
}
