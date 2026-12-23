import CardLink from '@/components/general/CardLink';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import { parseIfJSON } from '@/utils/utilFn';
import { useTranslations } from 'next-intl';
import React from 'react';
import { sellerCardClassName } from '@/lib/card-variant';

// Same variant rule as ProductCard: 'standalone' (the default) brings its own
// background, shadow and scale animation; 'embedded' leans on the wrapping
// container for that look. The className logic lives in
// src/lib/card-variant.js: see there for why.
// `onOpen` (T-200): same as ProductCard's.
export default function SellerCard({
  seller,
  isClicked,
  variant = 'standalone',
  onOpen,
}) {
  const t = useTranslations('SellerCard');
  const { businessName, slogan, description, logo, availability, availabilityStatus } = seller;

  return (
    <div className={`relative ${sellerCardClassName({ variant, isClicked })}`}>
      {/* Smaller on the narrowest phones, where the longest status needs the room. */}
      <div className='size-[76px] min-[360px]:size-24 rounded-md overflow-hidden aspect-square flex-shrink-0'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className='img-full' src={logo} alt={t('logoAlt', { name: businessName })} />
      </div>
      {/* min-w-0: this column may be narrower than its text, which is then cut. */}
      <div className='flex flex-col justify-between min-w-0'>
        <h2 className='my-card-title m-0 p-0 truncate w-60 max-w-full'>
          {onOpen ? (
            <CardLink path={`/antojos/sellers/${seller._id}`} onOpen={onOpen}>
              {businessName}
            </CardLink>
          ) : (
            businessName
          )}
        </h2>
        <p className='card-description text-sm truncate w-60 max-w-full'>
          {parseIfJSON(description)}
        </p>
        <h4 className='my-card-subtitle text-orange-700 dark:text-primary/90 m-0 p-0 truncate w-60 max-w-full'>
          {slogan}
        </h4>
        {/* /admin/sellers sends only `availability`, what the cron last saved. */}
        <AvailabilityBadge availability={availability} status={availabilityStatus} />
      </div>
    </div>
  );
}
