'use client';
import { logger } from '@/lib/logger';

import React, { useEffect, useRef, useState } from 'react';
import { ClerkLoaded, ClerkLoading, useSignUp } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import ProvidersButton from '@/components/auth/ProvidersButton';
import InputFields from '@/components/auth/register/InputFields';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { TbChevronLeft } from 'react-icons/tb';
import { FcCheckmark } from 'react-icons/fc';
import { FcHighPriority } from 'react-icons/fc';
import { IoClose } from 'react-icons/io5';
import Link from 'next/link';
import { IoIosWarning } from 'react-icons/io';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import { APP_HOME } from '@/lib/app-home';

// T-81 (auth zone): heading, subtitle, field labels, the password-strength
// checklist, the password-mismatch message and the cross-link to
// /auth/login moved into messages/{es,en}.json under 'SignUpForm'. The
// verification modal (OTP entry) and the Clerk error dictionary
// (passwordErrorMessages) are untouched on purpose - see the note at the top
// of SignInForm.jsx for why (duplicated across three files, and untestable
// without a real Clerk submission); recorded as a rule 9 follow-up in
// ROADMAP.md T-81, not fixed here.
export default function SignUpForm() {
  const t = useTranslations('SignUpForm');
  const locale = useLocale();
  const { isLoaded, signUp, setActive } = useSignUp();
  const [userName, setUserName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPasswordMatch, setIsPasswordMatch] = useState({
    match: false,
    onFalse: 'border-transparent',
    onTrue: 'border-green-500',
  });
  // const [code, setCode] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const router = useRouter();
  const [passwordSecurity, setPasswordSecurity] = useState({
    length: false,
    number: false,
    specialCharacter: false,
    uppercase: false,
    lowercase: false,
  });
  const [parent] = useAutoAnimate();
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState(false);

  // One ref per input
  const codeInputRefs = useRef([]);
  const [code, setCode] = useState('');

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
    form_identifier_not_found:
      'El correo electrónico no se encuentra registrado',
    session_not_found: 'La sesión no se encuentra registrada',
    session_exists:
      'Ya has iniciado sesión, si quieres registrarte con otra cuenta, cierra sesión primero',
  };

  // Handle submission of the sign-up form
  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);

    if (!isLoaded) return;

    // Start the sign-up process using the email and password provided
    try {
      if (password !== confirmPassword) {
        setErrorCode('Las contraseñas no coinciden');
        return;
      }
      await signUp.create({
        firstName: userName.split(' ')[0],
        lastName: userName.split(' ')[1] || '',
        emailAddress,
        password,
      });

      // Send the user an email with the verification code
      await signUp.prepareEmailAddressVerification({
        strategy: 'email_code',
      });

      // Set 'verifying' true to display second form
      // and capture the OTP code
      setVerifying(true);
    } catch (err) {
      // See https://clerk.com/docs/custom-flows/error-handling
      // for more info on error handling
      setErrorCode(
        passwordErrorMessages[
          JSON.stringify(err.errors[0].code, null, 2).replace(/['"]+/g, '')
        ] || JSON.stringify(err, null, 2)
      );
    }
    setLoading(false);
  };

  const verifyPassword = e => {
    const confirmPassword = e;
    setConfirmPassword(confirmPassword);

    if (password === confirmPassword) {
      setIsPasswordMatch({ ...isPasswordMatch, match: true });
    } else {
      setIsPasswordMatch({ ...isPasswordMatch, match: false });
    }
  };

  const checkPasswordSecurity = password => {
    setPassword(password);
    if (password === confirmPassword) {
      setIsPasswordMatch({ ...isPasswordMatch, match: true });
    } else {
      setIsPasswordMatch({ ...isPasswordMatch, match: false });
    }

    const newSecurity = {
      length: password.length >= 8,
      number: /[0-9]/.test(password),
      specialCharacter: /[!@#$%^&*(),.?":{}|<>]/.test(password),
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
    };

    setPasswordSecurity(newSecurity);
  };

  // Handle the submission of the verification form
  const handleVerify = async e => {
    if (code.length < 6) {
      setErrorCode('Ingresa el código de verificación');
      return;
    }
    // e.preventDefault();
    try {
      setLoading(true);

      if (!isLoaded) return;
      // Use the code the user provided to attempt verification
      const completeSignUp = await signUp.attemptEmailAddressVerification({
        code,
      });

      // If verification was completed, set the session to active
      // and redirect the user
      if (completeSignUp.status === 'complete') {
        setVerification(true);
        await setActive({ session: completeSignUp.createdSessionId });
        router.push(localizedHref(APP_HOME, locale));
      } else {
        // If the status is not complete, check why. User may need to
        // complete further steps.
        logger.error(JSON.stringify(completeSignUp, null, 2));
      }
    } catch (err) {
      // See https://clerk.com/docs/custom-flows/error-handling
      // for more info on error handling
      logger.error('Error:', JSON.stringify(err, null, 2));
      logger.debug(err);
      setErrorCode(
        passwordErrorMessages[
          JSON.stringify(err.errors[0].code, null, 2).replace(/['"]+/g, '')
        ] || JSON.stringify(err, null, 2)
      );
    }
    setLoading(false);
  };

  // Handle a change in the inputs
  const handleInput = (e, index) => {
    const value = e.target.value.slice(0, 1); // Only one digit
    if (!/^\d*$/.test(value)) return; // Digits only

    // Update the whole code string
    const newCodeArray = code.split('');
    newCodeArray[index] = value;
    const newCode = newCodeArray.join('');
    setCode(newCode);

    // Move focus to the next input unless this is the last one
    if (value && index < 5) {
      codeInputRefs.current[index + 1].focus();
    }

    // Check whether every field is filled and submit the code automatically
    // if (newCode.length === 6 && !newCode.includes('')) {
    //   handleVerify(newCode); // calls the verify function with the code
    // }
  };

  // Manejar el pegado de texto
  const handlePaste = e => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').slice(0, 6); // Take only the first 6 characters
    setCode(pasteData);

    // Fill the inputs with the pasted values
    pasteData.split('').forEach((char, i) => {
      if (codeInputRefs.current[i]) {
        codeInputRefs.current[i].value = char;
      }
    });

    // Focus the last pasted input
    const lastIndex = Math.min(pasteData.length - 1, 5);
    codeInputRefs.current[lastIndex].focus();
  };

  // Handle keys (delete and navigation)
  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      codeInputRefs.current[index - 1].focus();
    }
  };

  return (
    <>
      <div className='flex flex-col h-dvh relative'>
        {/* Verification modal */}
        {verifying && (
          <dialog id='errors' className={`modal modal-open`}>
            <div className='modal-box' ref={parent}>
              <h3 className='font-bold text-lg text-center'>
                Ingrese código de verificación
              </h3>
              <p className='py-2 text-xs'>
                Al correo <span className='text-green-500'>{emailAddress}</span>{' '}
                ha sido enviado un código de verificación de 6 dígitos,
                ingresalo a continuación
              </p>
              <div className='flex gap-2 justify-center mt-4'>
                {[0, 1, 2, 3, 4, 5].map(index => (
                  <input
                    className='text-2xl size-12 p-2 rounded-lg border border-base-300 focus-within:shadow-md focus-within:border-primary text-center'
                    key={index}
                    type='number'
                    maxLength={1}
                    onChange={e => handleInput(e, index)}
                    ref={el => (codeInputRefs.current[index] = el)}
                    value={code[index] || ''} // Show the current value in each input
                    autoFocus={index === 0}
                    onKeyDown={e => handleKeyDown(e, index)}
                    onPaste={handlePaste}
                    disabled={loading}
                  />
                ))}
              </div>
              <button
                type='button'
                className='btn btn-primary mt-4 w-full'
                onClick={() => handleVerify(code)} // The code is passed here too
                disabled={loading}
              >
                {loading ? (
                  <span className='loading loading-infinity loading-lg'></span>
                ) : (
                  'Verificar'
                )}
              </button>
              {verification && (
                <p className='py-2 text-xs'>
                  <span className='text-green-500'>
                    Su correo ha sido verificado correctamente
                  </span>
                </p>
              )}
            </div>
          </dialog>
        )}

        {/* Errors modal */}
        <dialog
          id='errors'
          className={`modal ${errorCode ? 'modal-open' : ''}`}
        >
          <div className='modal-box bg-[#fde6e6] p-3'>
            <div className='flex justify-start items-center gap-3 w-full'>
              <div className=''>
                <FcHighPriority className='text-red-400 text-4xl' />
              </div>
              <div className='w-full'>
                <h3 className='font-bold text-lg flex justify-between'>
                  ¡Atención!
                  <form method='dialog'>
                    {/* if there is a button in form, it will close the modal */}
                    <button
                      className='font-normal'
                      onClick={() => setErrorCode('')}
                    >
                      <IoClose className='text-red-400 text-2xl' />
                    </button>
                  </form>
                </h3>
                <p className='py-2'>{errorCode}</p>
              </div>
            </div>
          </div>
        </dialog>

        {/* content */}
        <div
          id='register-bg'
          className={
            'h-1/4 bg-[#393939] flex flex-col justify-center items-center sticky top-0 left-0'
          }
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
          <div className='bg-base-100 text-base-content rounded-t-3xl h-max w-full absolute px-6 pt-6 overflow-hidden overflow-y-auto pb-16'>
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
                    title={t('fullNameLabel')}
                    type='text'
                    placeholder='John Doe'
                    value={userName}
                    onChange={e => setUserName(e.target.value)}
                    required
                  />
                  <InputFields
                    title={t('emailLabel')}
                    type='email'
                    placeholder='johndoe@gmail.com'
                    value={emailAddress}
                    onChange={e => setEmailAddress(e.target.value)}
                    required
                  />
                  <div className='flex flex-col gap-2' ref={parent}>
                    <InputFields
                      title={t('passwordLabel')}
                      type='password'
                      placeholder='********'
                      value={password}
                      secureText={true}
                      onChange={e => checkPasswordSecurity(e.target.value)}
                      className={`border ${
                        isPasswordMatch.match && password.length > 0
                          ? isPasswordMatch.onTrue
                          : isPasswordMatch.onFalse
                      }`}
                      required
                    />
                    {password.length > 0 && (
                      <ul className=''>
                        <li
                          className={`flex items-center gap-1 ${
                            passwordSecurity.length
                              ? 'text-green-400'
                              : 'text-red-400'
                          }`}
                        >
                          {passwordSecurity.length ? (
                            <FcCheckmark />
                          ) : (
                            <FcHighPriority />
                          )}{' '}
                          {t('passwordReqLength')}
                        </li>
                        <li
                          className={`flex items-center gap-1 ${
                            passwordSecurity.number
                              ? 'text-green-400'
                              : 'text-red-400'
                          }`}
                        >
                          {passwordSecurity.number ? (
                            <FcCheckmark />
                          ) : (
                            <FcHighPriority />
                          )}{' '}
                          {t('passwordReqNumber')}
                        </li>
                        <li
                          className={`flex items-center gap-1 ${
                            passwordSecurity.uppercase
                              ? 'text-green-400'
                              : 'text-red-400'
                          }`}
                        >
                          {passwordSecurity.uppercase ? (
                            <FcCheckmark />
                          ) : (
                            <FcHighPriority />
                          )}{' '}
                          {t('passwordReqUppercase')}
                        </li>
                        {/* <li
                          className={`flex items-center gap-1 ${
                            passwordSecurity.specialCharacter
                              ? 'text-green-400'
                              : 'text-red-400'
                          }`}
                        >
                          {passwordSecurity.specialCharacter ? (
                            <FcCheckmark />
                          ) : (
                            <FcHighPriority />
                          )}{' '}
                          Al menos un carácter especial (@$!%*?&)
                        </li> */}
                      </ul>
                    )}
                  </div>
                  {/* <p></p> */}

                  <div className='flex flex-col gap-2' ref={parent}>
                    <InputFields
                      title={t('confirmPasswordLabel')}
                      type='password'
                      placeholder='********'
                      value={confirmPassword}
                      secureText={true}
                      onChange={e => verifyPassword(e.target.value)}
                      className={`border ${
                        isPasswordMatch.match && confirmPassword.length > 0
                          ? isPasswordMatch.onTrue
                          : isPasswordMatch.onFalse
                      }`}
                    />
                    {!isPasswordMatch.match && confirmPassword.length > 0 && (
                      <p className='text-red-400'>{t('passwordMismatch')}</p>
                    )}
                  </div>

                  <button
                    type='submit'
                    className='btn btn-primary'
                    disabled={
                      !passwordSecurity.length ||
                      !passwordSecurity.number ||
                      // !passwordSecurity.specialCharacter ||
                      !passwordSecurity.uppercase ||
                      !isPasswordMatch.match ||
                      loading
                    }
                  >
                    {loading ? (
                      <span className='loading loading-infinity loading-lg'></span>
                    ) : (
                      t('submit')
                    )}
                  </button>
                </div>
              </form>
            </ClerkLoaded>
            {/* <div className='divider'>O también puedes</div>
            <div className='flex flex-col gap-3'>
              <ProvidersButton />
            </div> */}
            <div className='mt-4 flex justify-center'>
              <Link
                href={localizedHref('/auth/login', locale)}
                className='text-center text-primary'
              >
                <span className='text-black dark:text-base-content'>
                  {t('haveAccountQuestion')}
                </span>{' '}
                {t('haveAccountCta')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
