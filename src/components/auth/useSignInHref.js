'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import { signInHref, signUpHref } from '@/lib/auth-forms';

// T-206: the auth links for the page on screen. The query is part of it: a
// product opened over the list lives there (?producto=).
function useAuthHref(hrefFrom) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const locale = useLocale();
  return hrefFrom(search ? `${pathname}?${search}` : pathname, locale);
}

export const useSignInHref = () => useAuthHref(signInHref);
export const useSignUpHref = () => useAuthHref(signUpHref);
