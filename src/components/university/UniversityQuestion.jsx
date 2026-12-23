'use client';
import { useId, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useUniversity } from '@/context/UniversityContext';
import { PRODUCT_PARAM, SELLER_PARAM } from '@/lib/modal-url';
import { universities } from '@/utils/resources/universities';

/**
 * T-219: asks a visitor with no saved university for it, once.
 *
 * `listRef` is what takes the focus afterwards: the button that had it is gone.
 */
export default function UniversityQuestion({ listRef, className = '' }) {
  const t = useTranslations('UniversityQuestion');
  const { university, setUniversity, isUndecided } = useUniversity();
  const searchParams = useSearchParams();
  // A link shared to one product or seller. Decided when the page opens, so
  // the list does not move when a product is opened or closed over it.
  const [isSharedLink] = useState(
    () => searchParams.has(PRODUCT_PARAM) || searchParams.has(SELLER_PARAM)
  );
  const [announcement, setAnnouncement] = useState('');
  const labelId = useId();

  const isAsking = isUndecided && !isSharedLink;
  if (!isAsking && !announcement) return null;

  const answer = chosen => {
    setUniversity(chosen);
    setAnnouncement(t('answered', { university: chosen }));
    listRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <p role='status' className='sr-only'>
        {announcement}
      </p>
      {isAsking && (
        <div
          role='group'
          aria-labelledby={labelId}
          // Hidden for who chose before the cookie existed: the server cannot
          // tell, and they would see it until React starts.
          className={`flex flex-col gap-3 rounded-lg border border-base-300 bg-base-100 p-4 text-base-content [[data-university-saved]_&]:hidden ${className}`}
        >
          <p id={labelId} className='text-lg font-semibold'>
            {t('question')}
          </p>
          <div className='flex flex-wrap gap-2'>
            {universities.map(name => (
              <button
                key={name}
                type='button'
                className='btn btn-secondary'
                onClick={() => answer(name)}
              >
                {name}
              </button>
            ))}
            <button type='button' className='btn btn-ghost' onClick={() => answer(university)}>
              {t('notNow')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
