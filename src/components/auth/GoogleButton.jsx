'use client';

import { useEffect, useState } from 'react';
import { useSignIn } from '@clerk/nextjs';
import { useLocale, useTranslations } from 'next-intl';
import { FcGoogle } from 'react-icons/fc';
import SubmitButton from '@/components/general/SubmitButton';
import { localizedHref } from '@/i18n/routing';
import { APP_HOME } from '@/lib/app-home';
import {
  assertAnswered,
  authErrorCode,
  authErrorMessage,
  oauthCallbackHref,
  safeRedirectPath,
} from '@/lib/auth-forms';
import { logger } from '@/lib/logger';

// T-220: one button for both forms. Google does not tell us beforehand whether
// the person has an account; Clerk signs them in or creates it on the way back
// (see /auth/callback).
export default function GoogleButton({ redirectUrl, onError }) {
  const t = useTranslations('GoogleButton');
  const tErrors = useTranslations('AuthErrors');
  const locale = useLocale();
  const { signIn } = useSignIn();
  const [busy, setBusy] = useState(false);

  // Coming back from Google with the browser's back button restores the page
  // as it was left: busy.
  useEffect(() => {
    const free = event => event.persisted && setBusy(false);
    window.addEventListener('pageshow', free);
    return () => window.removeEventListener('pageshow', free);
  }, []);

  const goToGoogle = async () => {
    setBusy(true);
    onError('');
    const destination =
      safeRedirectPath(redirectUrl, window.location.origin) ?? localizedHref(APP_HOME, locale);
    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: oauthCallbackHref(destination),
        redirectUrlComplete: destination,
      });
      assertAnswered(signIn);
      // Stays busy: this page is still on screen while Google's loads.
    } catch (err) {
      logger.error('Google sign-in failed', { code: authErrorCode(err) ?? err?.name });
      onError(authErrorMessage(err, tErrors));
      setBusy(false);
    }
  };

  return (
    <>
      <SubmitButton type='button' className='btn-outline w-full' busy={busy} onClick={goToGoogle}>
        <span className='flex items-center gap-2'>
          <FcGoogle className='icon' aria-hidden='true' />
          {t('label')}
        </span>
      </SubmitButton>
      <div className='divider my-6'>{t('or')}</div>
    </>
  );
}
