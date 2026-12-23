import { getTranslations } from 'next-intl/server';

import NotFoundMessage from '@/components/general/NotFoundMessage';
import { routing } from '@/i18n/routing';

// T-90: every 404 of the app, for an address with no page and for a page that
// calls notFound(). Without this file it is Next's own, with no way back.
//
// No title from here, not even the root layout's: NotFoundMessage renders it,
// because the language comes from the address and only it can read that.
export const metadata = { title: null };

export default async function NotFound() {
  const texts = await Promise.all(
    routing.locales.map(async locale => {
      const t = await getTranslations({ locale, namespace: 'NotFound' });
      return [locale, { title: t('title'), heading: t('heading'), body: t('body'), cta: t('cta') }];
    })
  );

  return <NotFoundMessage texts={Object.fromEntries(texts)} />;
}
