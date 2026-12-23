import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { titleMetadata } from '@/lib/metadata';

type Props = { params: Promise<{ locale?: string }> };

/**
 * T-213: the metadata of a screen that only needs a name (`PageTitles` in
 * messages/*.json); the root layout's template adds the site. A client page
 * cannot export metadata, so its folder's layout.jsx does.
 */
export const pageTitle =
  (name: string, rest: Metadata = {}) =>
  async ({ params }: Props): Promise<Metadata> => {
    // The routes outside [locale] have no such param.
    const locale = (await params).locale ?? (await getLocale());
    const t = await getTranslations({ locale, namespace: 'PageTitles' });
    // The template again: a layout's plain title would take it from the pages below.
    return { title: { default: t(name), template: titleMetadata.template }, ...rest };
  };

/** The same for a screen behind a session, which no search engine should list. */
export const privatePageTitle = (name: string) =>
  pageTitle(name, { robots: { index: false, follow: false } });
