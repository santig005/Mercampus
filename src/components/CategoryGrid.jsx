'use client';

import React, { startTransition, useEffect, useOptimistic } from 'react';
import { categoriesList } from '@/utils/categoriesList';
import { marketplaceCategoriesList } from '@/utils/marketplaceCategoriesList';
import { useRouter, useSearchParams } from 'next/navigation';
import { readLocalStorage, useLocalStorage } from '@/utils/hooks/useLocalStorage';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';

const DEFAULT_CATEGORY = 'Todos';

export default function CategoryGrid({ section = 'antojos' }) {
  const [, rememberCategory] = useLocalStorage(`category_${section}`, DEFAULT_CATEGORY);
  const router = useRouter();
  const searchParams = useSearchParams();
  // T-200: the lit chip is the category in the address, the one the list below
  // is showing, so Back and Forward move it too. Optimistic because the address
  // only changes once the server has answered.
  const [activeCategory, showCategory] = useOptimistic(
    searchParams.get('category') || DEFAULT_CATEGORY
  );
  // `category.name` stays the stored Spanish value everywhere below - the
  // URL (?category=Dulces), localStorage and the API filter all key off it.
  // Only the chip's visible text follows the locale.
  const categoryLabel = useCategoryLabel();

  // The category list for this section
  const currentCategoriesList = section === 'marketplace' ? marketplaceCategoriesList : categoriesList;

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    const currentCategory = params.get('category');
    // T-163: read here, not from the hook, which still has the default when this
    // effect runs on the first load of the page.
    const savedCategory = readLocalStorage(`category_${section}`, DEFAULT_CATEGORY);

    if (currentCategory) {
      rememberCategory(currentCategory);
    } else if (savedCategory && savedCategory !== DEFAULT_CATEGORY) {
      params.set('category', savedCategory);
      router.replace(`?${params.toString()}`);
    }
    // Only on arriving at a section: with the address as a dependency, Back to
    // the whole list would be sent to the saved category again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const handleChangeCategory = category => {
    rememberCategory(category);
    const params = new URLSearchParams(searchParams.toString());

    if (category !== DEFAULT_CATEGORY) {
      params.set('category', category);
    } else {
      params.delete('category');
    }

    startTransition(() => {
      showCategory(category);
      router.push(`?${params.toString()}`);
    });
  };

  return (
    <div className='flex gap-2 overflow-x-auto whitespace-nowrap py-2 hide-scrollbar px-2'>
      {currentCategoriesList.map(category => (
        <button
          key={category.name}
          type='button'
          aria-pressed={category.name === activeCategory}
          className={`btn ${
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
