'use client';

import React, { useEffect, useState } from 'react';
import { categoriesList } from '@/utils/categoriesList';
import { marketplaceCategoriesList } from '@/utils/marketplaceCategoriesList';
import { useRouter, useSearchParams } from 'next/navigation';
import { readLocalStorage, useLocalStorage } from '@/utils/hooks/useLocalStorage';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';

const DEFAULT_CATEGORY = 'Todos';

export default function CategoryGrid({ section = 'antojos' }) {
  const [activeCategory, setActiveCategory] = useLocalStorage(
    `category_${section}`,
    DEFAULT_CATEGORY
  );
  const router = useRouter();
  const searchParams = useSearchParams();
  // `category.name` stays the stored Spanish value everywhere below - the
  // URL (?category=Dulces), localStorage and the API filter all key off it.
  // Only the chip's visible text follows the locale.
  const categoryLabel = useCategoryLabel();

  // The category list for this section
  const currentCategoriesList = section === 'marketplace' ? marketplaceCategoriesList : categoriesList;

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    const currentCategory = params.get('category');
    // T-163: read here, not from `activeCategory`, which is still the default
    // when this effect runs on the first load of the page.
    const savedCategory = readLocalStorage(`category_${section}`, DEFAULT_CATEGORY);

    if (currentCategory) {
      setActiveCategory(currentCategory);
    } else if (savedCategory && savedCategory !== DEFAULT_CATEGORY) {
      params.set('category', savedCategory);
      router.replace(`?${params.toString()}`);
    }
  }, [section]);

  const handleChangeCategory = category => {
    setActiveCategory(category);
    const params = new URLSearchParams(searchParams.toString());

    if (category !== DEFAULT_CATEGORY) {
      params.set('category', category);
    } else {
      params.delete('category');
    }

    router.push(`?${params.toString()}`);
  };

  return (
    <div className='flex gap-2 overflow-x-auto whitespace-nowrap py-2 hide-scrollbar px-2'>
      {currentCategoriesList.map(category => (
        <button
          key={category.name}
          className={`btn hover:text-primary hover:bg-primary/25 hover:border-primary ${
            category.name === activeCategory
              ? 'category-active'
              : 'bg-base-100 text-base-content'
          } rounded-full`}
          onClick={() => handleChangeCategory(category.name)}
        >
          {category.icon && (
            <div className='size-8'>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={category.icon}
                alt=''
                className='img object-contain w-full h-full pointer-events-none'
              />
            </div>
          )}
          <p className='pointer-events-none select-none'>{categoryLabel(category.name)}</p>
        </button>
      ))}
    </div>
  );
}
