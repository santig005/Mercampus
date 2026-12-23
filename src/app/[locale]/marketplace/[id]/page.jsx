import ProductPage from '@/components/products/ProductPage'
import React from 'react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getProductForMetadata } from '@/server/products/getProductForMetadata'
import { getProductForPage } from '@/server/products/getPublicProduct'
import { buildProductMetadata } from '@/lib/metadata'
import { buildProductJsonLd, serializeJsonLd } from '@/lib/structured-data'

// T-81 (product detail zone): see the comment in
// src/app/[locale]/antojos/[id]/page.jsx - same migration, same reasoning
// (moved from the now-deleted src/app/marketplace/[id]/page.jsx), only the
// `section` prop differs.
export async function generateMetadata({ params }) {
  const { id, locale } = await params;
  const product = await getProductForMetadata(id);
  if (!product) notFound();
  return buildProductMetadata(product, {
    locale,
    t: await getTranslations({ locale, namespace: 'LinkPreview' }),
  });
}

export default async function page({ params }) {
  const { id } = await params;
  const product = await getProductForPage(id);
  if (!product) notFound();
  const preview = await getProductForMetadata(id);

  return (
    <>
      {/* T-151: Product + Offer JSON-LD, same builder as the antojos detail
          page - see src/lib/structured-data.ts for what it does and does
          not emit. */}
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildProductJsonLd(id, preview)) }}
      />
      <ProductPage product={product} section="marketplace"/>
    </>
  )
}
