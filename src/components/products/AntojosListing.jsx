'use client';

import CategoryGrid from '@/components/CategoryGrid';
import ProductGrid from '@/components/products/ProductGrid';
import SearchBox from '@/components/SearchBox';
import UniversityQuestion from '@/components/university/UniversityQuestion';
import { useGreetingName } from '@/utils/hooks/useGreetingName';
import { useTranslations } from 'next-intl';
import React, { useRef } from 'react';

// T-81: moved from src/app/antojos/page.jsx (deleted) as part of the i18n
// listing zone migration. The unmigrated sub-routes under src/app/antojos
// (/antojos/[id], /antojos/sellers/*, ...) are untouched - see
// src/app/[locale]/antojos/layout.jsx.
//
// ProductGridFavorite and SignOutButton were imported here in the original
// file but never rendered - dropped rather than carried over. (T-81, rule 9:
// ProductGridFavorite itself is dead too - its only importers were this file
// and marketplace/page.jsx, both unused, and it calls an undefined
// `getItems()`. Left alone; not this PR's job to delete it.)
//
// T-152: moved again, out of src/app/[locale]/antojos/page.jsx, so that page
// can be a Server Component and export generateMetadata - a 'use client'
// page cannot, which is why /antojos rendered the root layout's default
// title and description. The greeting is now the page's <h1>; it was an
// <h2> with no <h1> above it, so the listing had no page heading at all.
const AntojosListing = ({ initialPage }) => {
  const firstName = useGreetingName();
  const t = useTranslations('Antojos');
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
        {/* T-88 (audit finding F22): signed out this read "Hola, calma tus antojos" -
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
          <SearchBox ref={searchBox} />
        </div>
        <div className='flex flex-col gap-4'>
          <div className=''>
            <CategoryGrid />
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
          <ProductGrid initialPage={initialPage} onClearFilters={handleClearFilters} />
        </div>
      </div>
    </div>
  );
};

export default AntojosListing;
