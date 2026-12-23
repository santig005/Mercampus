'use client';
import { useTranslations } from 'next-intl';

// T-200: a list that could not load. `role='alert'` announces it when it
// appears, so callers remove it while they retry.
export default function LoadError({ message, onRetry }) {
  const t = useTranslations('LoadError');
  return (
    <div role='alert' className='w-full flex flex-col items-center gap-3 px-2 py-4 text-center'>
      <p>{message}</p>
      <button type='button' className='btn btn-primary' onClick={onRetry}>
        {t('retry')}
      </button>
    </div>
  );
}
