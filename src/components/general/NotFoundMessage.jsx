'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { localizedHref, routing } from '@/i18n/routing';
import { SITE_NAME } from '@/lib/metadata';

// T-213: the language comes from the address. An address with no page never goes
// through next-intl's middleware, so on the server it is always Spanish.
export default function NotFoundMessage({ texts }) {
  const prefix = usePathname().split('/')[1];
  const locale = routing.locales.find(candidate => candidate === prefix) ?? routing.defaultLocale;
  const { title, heading, body, cta } = texts[locale];

  // T-221: <html> comes from the root layout, in Spanish for the same reason.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <main
      lang={locale}
      className='min-h-screen bg-base-100 text-base-content flex items-center justify-center px-6'
    >
      <title>{`${title} · ${SITE_NAME}`}</title>
      <div className='flex flex-col items-center gap-4 text-center max-w-md'>
        <p className='text-5xl font-bold text-orange-700 dark:text-primary'>404</p>
        <h1 className='text-2xl font-bold'>{heading}</h1>
        <p className='text-base-content/70'>{body}</p>
        {/* Not a <Link>: the layout around this page may be in the other
            language, and only a full load renders it again. */}
        <a href={localizedHref('/antojos', locale)} className='btn btn-primary mt-2'>
          {cta}
        </a>
      </div>
    </main>
  );
}
