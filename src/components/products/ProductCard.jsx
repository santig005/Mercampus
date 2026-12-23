/* eslint-disable @next/next/no-img-element */
import React from 'react';
import { useTranslations } from 'next-intl';
import CardLink from '@/components/general/CardLink';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import { priceFormat } from '@/utils/utilFn';
import { productCardClassName } from '@/lib/card-variant';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';

// variant='standalone' (the default): a loose card on the page background,
// with its own shadow and the scale animation on click.
// variant='embedded': no background or shadow, for when the wrapping container
// already provides that look (the product editing row, for instance).
// The className logic lives in src/lib/card-variant.js: see there for why.
// T-81 (seller products): rendered by the already-migrated listing and
// seller-profile zones as well as this zone's own product list, so its own
// `imageAlt` copy moved into messages/{es,en}.json too - it was still
// hardcoded Spanish, reachable in English on those two shipped zones.
// `onOpen` (T-200) turns the card into a link to the product that runs it on a
// normal click. Without it there is no link inside: the seller's own list
// already wraps the card in one.
// `showStore={false}` (T-212): for a list that is already one store's.
export default function ProductCard({
  product,
  isClicked,
  variant = 'standalone',
  onOpen,
  showStore = true,
}) {
  const t = useTranslations('ProductCard');
  const categoryLabel = useCategoryLabel();
  const { name, availability, availabilityStatus, category, price, images } = product;
  const storeName = showStore ? product.sellerId?.businessName : undefined;

  const renderCategories = () => {
    try {
      return category.map((cat, index) => (
        <span
          key={index}
          className='my-card-subtitle text-[11px] mr-1 px-1 py-[2px] rounded-md bg-[#ff950b]/15'
        >
          {categoryLabel(cat)}
        </span>
      ));
    } catch (error) {
      return <span className='my-card-subtitle'>{category}</span>;
    }
  };

  return (
    <div className={`relative ${productCardClassName({ variant, isClicked })}`}>
      {/* Narrower on the smallest phones, where the "closed" status needs the room. */}
      <div className='h-24 w-24 min-[390px]:w-32 rounded-md overflow-hidden flex-shrink-0'>
        <img className='img-full' src={images[0]} alt={t('imageAlt', { name })} />
      </div>
      {/* min-w-0: this column may be narrower than its text, which is then cut. */}
      <div className='flex flex-col justify-between min-w-0 md:flex-1'>
        <h2 className='my-card-title leading-5 truncate w-60 max-w-full md:w-full block'>
          {onOpen ? (
            <CardLink path={`/${product.section || 'antojos'}/${product._id}`} onOpen={onOpen}>
              {name}
            </CardLink>
          ) : (
            name
          )}
        </h2>
        {storeName && (
          <p className='text-xs leading-4 truncate w-60 max-w-full md:w-full text-base-content/80'>
            {storeName}
          </p>
        )}
        <div className='my-card-subtitle truncate w-60 max-w-full md:w-full block text-orange-700 dark:text-primary/90'>
          {renderCategories()}
        </div>
        <p className='text-base leading-5 font-bold'>{priceFormat(price)}</p>
        <AvailabilityBadge availability={availability} status={availabilityStatus} size='md' />
      </div>
    </div>
  );
}
