'use client';

import CategoryGrid from '@/components/CategoryGrid';
import ProductGrid from '@/components/products/ProductGrid';
import SearchBox from '@/components/SearchBox';
import UniversityQuestion from '@/components/university/UniversityQuestion';
import { useGreetingName } from '@/utils/hooks/useGreetingName';
import { useTranslations } from 'next-intl';
import React, { useRef } from 'react';

// T-31: out of src/app/[locale]/marketplace/page.jsx, for the same reasons as
// AntojosListing (T-152): the page is a Server Component with its own metadata,
// and the greeting is its <h1>.
const MarketplaceListing = ({ initialPage }) => {
  const firstName = useGreetingName();
  const t = useTranslations('Marketplace');
  const listHeading = useRef(null);
  const searchBox = useRef(null);
  const handleClearFilters = () => {
    searchBox.current.clear();
    // The button that was pressed goes away with the filters.
    listHeading.current.focus({ preventScroll: true });
  };

  return (
    <div className='mx-auto flex max-w-7xl flex-col gap-4'>
      <div className='flex flex-col gap-4'>
        {/* T-88 (audit finding F22): signed out this read "Hola, explora el marketplace" -
            the comma was there for a name that never arrives. The greeting
            only exists when there is somebody to greet, and a Clerk account
            with no first name falls into the same branch as a visitor rather
            than rendering "Hola , ...". */}
        {firstName ? (
          <h1 className='title !font-normal px-2'>
            {t('greetingHi')}{' '}
            <span className='text-primary font-bold'>{firstName}</span>
            , <span className='font-semibold'>{t('greetingTailWithName')}</span>
          </h1>
        ) : (
          <h1 className='title !font-normal px-2'>
            <span className='font-semibold'>{t('greetingTailNoName')}</span>
          </h1>
        )}
        <div className='px-2'>
          <SearchBox ref={searchBox} section="marketplace" />
        </div>
        <div className='flex flex-col gap-4'>
          <div className=''>
            <CategoryGrid section="marketplace" />
          </div>
        </div>
      </div>
      <UniversityQuestion listRef={listHeading} className='mx-2' />
      <div className='flex flex-col gap-2'>
        {/* T-73: dark:bg-base-100 - ver la nota en Layout.jsx sobre
            bg-primary (rinde blanco fijo via override en main.css). */}
        <h2
          ref={listHeading}
          tabIndex={-1}
          className='title w-full bg-primary dark:bg-base-100 px-2'
        >
          {t('allHeading')}
        </h2>
        <div className='px-2'>
          <ProductGrid section="marketplace" initialPage={initialPage} onClearFilters={handleClearFilters} />
        </div>
      </div>
    </div>
  );
};

export default MarketplaceListing;
