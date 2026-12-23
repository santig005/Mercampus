'use client';
import { logger } from '@/lib/logger';

import React, { useState } from 'react';
import { ClerkLoaded, ClerkLoading, useSignIn } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import ProvidersButton from '@/components/auth/ProvidersButton';
import { TbChevronLeft } from 'react-icons/tb';
import SubmitButton from '@/components/general/SubmitButton';
import InputFields from '@/components/auth/register/InputFields';
import FormErrorModal from '@/components/modals/FormErrorModal';
import ForgotPassword from '@/components/auth/ForgotPassword';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import { APP_HOME } from '@/lib/app-home';
import {
  assertAnswered,
  authErrorCode,
  authErrorMessage,
  safeRedirectPath,
  withRedirect,
} from '@/lib/auth-forms';

// T-81 (auth zone): the heading, subtitle, field labels and the cross-link
// to /auth/register below moved into messages/{es,en}.json under
// 'SignInForm'. The Clerk error dictionary further down (passwordErrorMessages)
// stays Spanish-only for now - it is duplicated near-verbatim in SignUpForm
// and ForgotPassword, so translating it here alone would leave the other two
// half-done; see ROADMAP.md T-81 for that as a rule 9 finding, not fixed in
// this PR. ForgotPassword's own modal (heading, buttons, verification copy)
// is untouched for the same file-count-ceiling reason the seller profile
// zone scoped SellerPage.jsx out.
export default function SignInForm({ redirectUrl }) {
  const router = useRouter();
  const t = useTranslations('SignInForm');
  const tErrors = useTranslations('AuthErrors');
  const locale = useLocale();
  const { isLoaded, signIn, setActive } = useSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState('');
  const [forgotPassword, setForgotPassword] = useState(false);

  const passwordErrorMessages = {
    form_password_length_too_short:
      'La contraseña debe tener al menos 8 caracteres',
    form_password_must_contain_number:
      'La contraseña debe contener al menos un número',
    form_password_must_contain_special_character:
      'La contraseña debe contener al menos un carácter especial',
    form_password_must_contain_uppercase:
      'La contraseña debe contener al menos una mayúscula',
    form_password_must_contain_lowercase:
      'La contraseña debe contener al menos una minúscula',
    form_password_pwned: 'La contraseña es insegura',
    form_identifier_exists:
      'El correo electrónico ingresado ya está registrado',
    form_param_nil: 'Ingresa tu apellido por favor',
    client_state_invalid: 'El estado del cliente es inválido',
    form_code_incorrect: 'El código de verificación es incorrecto',
    verification_failed: 'La verificación ha fallado',
    form_password_incorrect: 'La contraseña es incorrecta',
    form_identifier_not_found:
      'El correo electrónico no se encuentra registrado',
    session_not_found: 'La sesión no se encuentra registrada',
    session_exists:
      'Ya has iniciado sesión, si quieres cambiar de cuenta, cierra sesión primero',
    strategy_for_user_invalid:
      'Al parecer ya has creado una cuenta con google o microsoft, intenta iniciar sesión con el mismo proveedor',
  };

  // Where to go once there is a session. The page they asked for gets a full
  // load: it may be in the other language, which a client navigation would not
  // switch, and the seller screens send away anyone the root layout has not
  // seen sign in yet.
  const leave = () => {
    const wanted = safeRedirectPath(redirectUrl, window.location.origin);
    if (wanted) window.location.assign(wanted);
    else router.push(localizedHref(APP_HOME, locale));
  };

  // Handle the submission of the sign-in form
  const handleSubmit = async e => {
    e.preventDefault();

    if (!isLoaded || loading) {
      return;
    }
    setLoading(true);
    setErrorCode('');

    // Start the sign-in process using the email and password provided
    try {
      const signInAttempt = await signIn.create({
        identifier: email,
        password,
      });

      // If sign-in process is complete, set the created session as active
      // and redirect the user
      if (signInAttempt.status === 'complete') {
        await setActive({ session: signInAttempt.createdSessionId });
        leave();
        // Stays busy: the form is still on screen while the next page loads.
        return;
      } else {
        assertAnswered(signInAttempt);
        // A second factor or a forced new password: no screen here for either.
        logger.error('Sign-in did not complete', { status: signInAttempt.status });
        setErrorCode(tErrors('incompleteSignIn'));
      }
    } catch (err) {
      // See https://clerk.com/docs/custom-flows/error-handling
      // for more info on error handling
      logger.error('Sign-in failed', { code: authErrorCode(err) ?? err?.name });
      setErrorCode(authErrorMessage(err, passwordErrorMessages, tErrors));
    }
    setLoading(false);
  };
  return (
    <>
      {/* <h1>Sign in</h1>
      <form onSubmit={e => handleSubmit(e)}>
        <div>
          <label htmlFor='email'>Enter email address</label>
          <input
            onChange={e => setEmail(e.target.value)}
            id='email'
            name='email'
            type='email'
            value={email}
          />
        </div>
        <div>
          <label htmlFor='password'>Enter password</label>
          <input
            onChange={e => setPassword(e.target.value)}
            id='password'
            name='password'
            type='password'
            value={password}
          />
        </div>
        <button type='submit'>Sign in</button>
      </form> */}
      <div className='flex flex-col h-dvh'>
        {/* Errors modal */}
        <FormErrorModal
          attentionLabel={tErrors('attention')}
          message={errorCode}
          onClose={() => setErrorCode('')}
        />

        {/* Forgot password */}
        {forgotPassword && (
          <ForgotPassword
            setForgotPassword={setForgotPassword}
            onSignedIn={leave}
          />
        )}

        {/* content */}
        <div
          id='register-bg'
          className={`h-1/4 bg-[#393939] flex flex-col justify-center items-center`}
        >
          <Link
            href={localizedHref(APP_HOME, locale)}
            aria-label={t('backAria')}
            className='btn btn-circle absolute top-4 left-4'
          >
            <TbChevronLeft className='icon' />
          </Link>
          <h2 className='text-2xl font-semibold text-white'>{t('heading')}</h2>
          <p className='text-white'>{t('subtitle')}</p>
        </div>
        <div className='h-full relative bg-[#393939]'>
          <div className='bg-base-100 text-base-content rounded-t-3xl h-full w-full absolute px-6 pt-6 overflow-hidden overflow-y-auto pb-16'>
            {/* T-163: the page is server-rendered, the form is not. Submitting
                it before React is running would be a native GET, with the
                password in the URL. */}
            <ClerkLoading>
              <div className='flex justify-center py-16'>
                <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
              </div>
            </ClerkLoading>
            <ClerkLoaded>
              <form onSubmit={handleSubmit}>
                <div className='flex flex-col gap-7'>
                  <InputFields
                    title={t('emailLabel')}
                    type='email'
                    placeholder='johndoe@gmail.com'
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                  <InputFields
                    title={t('passwordLabel')}
                    type='password'
                    placeholder='********'
                    secureText={true}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />

                  <SubmitButton
                    className='btn-primary w-full'
                    disabled={email.length === 0 || password.length === 0}
                    busy={loading}
                  >
                    {t('submit')}
                  </SubmitButton>
                  <div className='flex justify-center'>
                    <button
                      type='button'
                      className='text-center text-primary'
                      onClick={() => setForgotPassword(true)}
                    >
                      <span className='text-black dark:text-base-content'>
                        {t('forgotPasswordQuestion')}
                      </span>{' '}
                      {t('forgotPasswordCta')}
                    </button>
                  </div>
                </div>
              </form>
            </ClerkLoaded>
            {/* <div className='divider my-6'>O también puedes</div>
            <div className='flex flex-col gap-3'>
              <ProvidersButton />
            </div> */}
            <div className='mt-4 flex justify-center'>
              <Link
                href={withRedirect(
                  localizedHref('/auth/register', locale),
                  redirectUrl
                )}
                className='text-center text-primary'
              >
                <span className='text-black dark:text-base-content'>
                  {t('noAccountQuestion')}
                </span>{' '}
                {t('noAccountCta')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
