'use client';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useSeller } from '@/context/SellerContext';
import { useUniversity } from '@/context/UniversityContext';
import { localizedHref } from '@/i18n/routing';

/** T-219: a list with nothing in it yet for this university, and what to do next. */
export default function EmptyUniversity({ message }) {
  const t = useTranslations('EmptyUniversity');
  const locale = useLocale();
  const { selectorRef } = useUniversity();
  // An object for whoever has a store, approved or not (getSellerContextData).
  const { seller } = useSeller();
  const hasStore = Boolean(seller) && seller !== 'None';

  return (
    <div className='flex w-full flex-col items-center gap-4 px-2 py-8 text-center'>
      <p className='text-lg font-semibold text-balance dark:text-base-content'>{message}</p>
      <div className='flex flex-wrap justify-center gap-2'>
        <button
          type='button'
          className='btn btn-primary'
          onClick={() => selectorRef.current?.open()}
        >
          {t('otherUniversity')}
        </button>
        {!hasStore && (
          <Link
            href={localizedHref('/antojos/sellers/register', locale)}
            className='btn btn-secondary'
          >
            {t('becomeSeller')}
          </Link>
        )}
      </div>
    </div>
  );
}
