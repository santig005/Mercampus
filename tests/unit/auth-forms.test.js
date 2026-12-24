// T-199: the pure rules behind the sign-in, sign-up and recovery forms.
import { ClerkAPIResponseError } from '@clerk/shared/error';
import { describe, expect, it } from 'vitest';

import {
  AUTH_ERROR_KEYS,
  authErrorMessage,
  safeRedirectPath,
  signInHref,
  signUpHref,
  splitFullName,
  withRedirect,
  oauthCallbackProps,
} from '@/lib/auth-forms';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

const ORIGIN = 'https://mercampus.test';

describe('safeRedirectPath accepts pages of this site', () => {
  it.each([
    ['/antojos/sellers/register', '/antojos/sellers/register'],
    // The shape the middleware sends (redirectToSignIn).
    [`${ORIGIN}/en/antojos/sellers/register`, '/en/antojos/sellers/register'],
    [`${ORIGIN}/`, '/'],
    ['/antojos?q=caf%C3%A9%2Fpan&sort=price#top', '/antojos?q=caf%C3%A9%2Fpan&sort=price#top'],
    // An outside address in the query is data, not a destination.
    ['/antojos?from=https://evil.test', '/antojos?from=https://evil.test'],
    ['/authors', '/authors'],
    ['/apis', '/apis'],
  ])('%s', (raw, expected) => {
    expect(safeRedirectPath(raw, ORIGIN)).toBe(expected);
  });
});

describe('safeRedirectPath rejects everything else', () => {
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['empty', ''],
    ['repeated parameter', ['/antojos', '/marketplace']],
    ['another host', 'https://evil.test/antojos'],
    ['our host as a prefix', `${ORIGIN}.evil.test/antojos`],
    ['our host as user info', `${ORIGIN}@evil.test/antojos`],
    ['another port', `${ORIGIN}:8443/antojos`],
    ['another scheme on our host', 'http://mercampus.test/antojos'],
    ['protocol-relative', '//evil.test'],
    ['protocol-relative to us', '//mercampus.test/antojos'],
    ['three slashes', '///evil.test'],
    ['double slash after our origin', `${ORIGIN}//evil.test`],
    ['double slash after dot segments', '/antojos/..//evil.test'],
    ['backslash', '/\\evil.test'],
    ['two backslashes', '\\\\evil.test'],
    ['encoded slash', '/%2Fevil.test'],
    ['encoded backslash', '/%5Cevil.test'],
    ['double-encoded slash', '/%252Fevil.test'],
    ['fully encoded', '%2F%2Fevil.test'],
    ['tab inside', '/\t/evil.test'],
    ['newline inside', '/\n/evil.test'],
    ['encoded newline', '/%0A/evil.test'],
    ['leading space', ' //evil.test'],
    ['broken encoding', '/%E0%A4%A'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,hi'],
    ['blob: of our origin', `blob:${ORIGIN}/1`],
    ['relative path', 'antojos'],
    ['scheme without slashes', 'https:antojos'],
    ['sign-in', '/auth/login'],
    ['sign-in, absolute', `${ORIGIN}/auth/login?redirect_url=/antojos`],
    ['sign-in, trailing slash', '/auth/login/'],
    ['sign-in, other case', '/Auth/Login'],
    ['sign-in, English', '/en/auth/login'],
    ['sign-in, explicit Spanish', '/es/auth/login'],
    ['sign-in, encoded', '/auth/%6Cogin'],
    ['sign-in, double-encoded', '/%2561uth/login'],
    ['sign-in through dot segments', '/antojos/../auth/login'],
    ['sign-in through encoded dot segments', '/antojos/%2e%2e/auth/login'],
    ['sign-in through double-encoded dots', '/antojos/%252e%252e/auth/login'],
    ['sign-up', '/en/auth/register'],
    ['OAuth callback', '/auth/callback'],
    ['an API route', '/api/products'],
  ])('%s', (_, raw) => {
    expect(safeRedirectPath(raw, ORIGIN)).toBeNull();
  });
});

describe('withRedirect', () => {
  it('carries the destination, encoded', () => {
    expect(withRedirect('/en/auth/register', `${ORIGIN}/antojos?a=1&b=2`)).toBe(
      '/en/auth/register?redirect_url=https%3A%2F%2Fmercampus.test%2Fantojos%3Fa%3D1%26b%3D2'
    );
  });

  it.each([undefined, '', ['/a', '/b']])('leaves the link alone for %s', raw => {
    expect(withRedirect('/auth/login', raw)).toBe('/auth/login');
  });
});

describe.each([
  ['signInHref (T-206)', signInHref, '/auth/login'],
  ['signUpHref (T-210)', signUpHref, '/auth/register'],
])('%s', (_, hrefFrom, page) => {
  const back = href => new URL(href, ORIGIN).searchParams.get('redirect_url');

  it.each([
    ['/antojos/abc', 'es', '/auth/login?redirect_url=%2Fantojos%2Fabc'],
    ['/en/antojos/abc', 'en', '/en/auth/login?redirect_url=%2Fen%2Fantojos%2Fabc'],
    ['/admin/sellers', 'es', '/auth/login?redirect_url=%2Fadmin%2Fsellers'],
  ])('%s (%s)', (from, locale, expected) => {
    expect(hrefFrom(from, locale)).toBe(expected.replace('/auth/login', page));
  });

  it('keeps the query, as one parameter', () => {
    const from = '/antojos?q=caf%C3%A9&producto=1&redirect_url=https://evil.test';
    expect(back(hrefFrom(from, 'es'))).toBe(from);
  });

  it.each([
    '/',
    '/en',
    '/?utm_source=x',
    '/auth/login',
    '/en/auth/login?redirect_url=%2Fantojos',
    '/auth/register',
    '/auth/callback',
    '/%61uth/login',
  ])('%s has nothing to come back to', from => {
    expect(hrefFrom(from, 'es')).toBe(page);
    expect(hrefFrom(from, 'en')).toBe(`/en${page}`);
  });

  it.each([
    'https://evil.test/antojos',
    'https:evil.test',
    '//evil.test',
    '///evil.test',
    '/\\evil.test',
    '\\\\evil.test',
    '/%2Fevil.test',
    '/%5Cevil.test',
    '/%252Fevil.test',
    '%2F%2Fevil.test',
    '/\t/evil.test',
    '/%0A/evil.test',
    '/antojos/..//evil.test',
    'javascript:alert(1)',
    'data:text/html,hi',
    '/api/products',
    '/%E0%A4%A',
    '',
    undefined,
    null,
  ])('drops %s', from => {
    expect(hrefFrom(from, 'en')).toBe(`/en${page}`);
  });
});

describe('splitFullName keeps every word', () => {
  it.each([
    ['Ana', 'Ana', ''],
    ['Ana Gómez', 'Ana', 'Gómez'],
    ['Ana Gómez Pérez', 'Ana', 'Gómez Pérez'],
    ['Ana María Gómez Pérez', 'Ana María', 'Gómez Pérez'],
    ['Ana María Gómez Pérez Ruiz', 'Ana María', 'Gómez Pérez Ruiz'],
    ['Ana de la Hoz', 'Ana', 'de la Hoz'],
    ['María del Mar Gómez Pérez', 'María del Mar', 'Gómez Pérez'],
    ['  Ana   Gómez  ', 'Ana', 'Gómez'],
    ['Ana de', 'Ana', 'de'],
    ['', '', ''],
  ])('%s', (full, firstName, lastName) => {
    expect(splitFullName(full)).toEqual({ firstName, lastName });
  });
});

describe('authErrorMessage', () => {
  const clerkError = code =>
    new ClerkAPIResponseError('x', { status: 422, data: [{ code, message: 'raw' }] });

  it.each([
    ['a code we know', clerkError('form_code_incorrect'), 'codeIncorrect'],
    ['a code we do not', clerkError('brand_new_code'), 'unknown'],
    ['a code named like an object method', clerkError('toString'), 'unknown'],
    ['a code named like one of our keys', clerkError('codeIncorrect'), 'unknown'],
    ['a failed request', new TypeError('Failed to fetch'), 'connection'],
    ['no errors listed', new ClerkAPIResponseError('x', { status: 502, data: [] }), 'connection'],
    ['nothing at all', undefined, 'connection'],
  ])('%s', (_, error, expected) => {
    expect(authErrorMessage(error, key => key)).toBe(expected);
  });

  it.each(Object.entries(AUTH_ERROR_KEYS))('%s has copy in both languages', (_, key) => {
    expect(es.AuthErrors[key]).toBeTruthy();
    expect(en.AuthErrors[key]).toBeTruthy();
    expect(en.AuthErrors[key]).not.toBe(es.AuthErrors[key]);
  });
});

describe('T-220 · the page Google sends people back to', () => {
  it.each([
    ['/antojos/abc?x=1', '/antojos/abc?x=1', ''],
    ['/en/antojos/abc', '/en/antojos/abc', '/en'],
    // Anyone can write this address, so it is checked like the forms' own.
    ['https://evil.test/', '/antojos', ''],
    ['/auth/callback', '/antojos', ''],
    [undefined, '/antojos', ''],
    [['/a', '/b'], '/antojos', ''],
  ])('%s', (raw, destination, prefix) => {
    const back = `?redirect_url=${encodeURIComponent(destination)}`;
    const signUpUrl = `${prefix}/auth/register${back}`;
    expect(oauthCallbackProps(raw)).toEqual({
      signInForceRedirectUrl: destination,
      signUpForceRedirectUrl: destination,
      signInUrl: `${prefix}/auth/login${back}`,
      signUpUrl,
      continueSignUpUrl: signUpUrl,
      verifyEmailAddressUrl: signUpUrl,
    });
  });
});
