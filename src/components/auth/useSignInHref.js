'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import { signInHref } from '@/lib/auth-forms';

// T-206: the login link for the page on screen. The query is part of it: a
// product opened over the list lives there (?producto=).
export function useSignInHref() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const locale = useLocale();
  return signInHref(search ? `${pathname}?${search}` : pathname, locale);
}
