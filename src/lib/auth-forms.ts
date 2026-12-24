// T-199: the pure rules shared by the sign-in, sign-up and recovery forms.
import { localizedHref, routing, stripLocalePrefix } from '@/i18n/routing';
import { APP_HOME } from '@/lib/app-home';

/** Clerk's code for a rejected request; undefined when Clerk never answered. */
export const authErrorCode = (error: unknown): string | undefined =>
  (error as { errors?: { code?: string }[] } | undefined)?.errors?.[0]?.code;

/**
 * Throws when Clerk resolved without reaching its server.
 *
 * Offline, clerk-js swallows the failed request and hands back the attempt as
 * it was: no status, or the one an earlier try left. Read as an answer, that
 * would tell someone without signal that their account needs another step, or
 * that a code is on its way.
 */
export function assertAnswered(attempt: { status: string | null }): void {
  if (!attempt.status || !navigator.onLine) {
    throw new Error('Clerk did not get an answer');
  }
}

/** Clerk's codes, to our message in `AuthErrors` (messages/*.json). */
export const AUTH_ERROR_KEYS: Record<string, string> = {
  form_password_length_too_short: 'passwordShort',
  form_password_must_contain_number: 'passwordNumber',
  form_password_must_contain_special_character: 'passwordSpecial',
  form_password_must_contain_uppercase: 'passwordUppercase',
  form_password_must_contain_lowercase: 'passwordLowercase',
  form_password_not_strong_enough: 'passwordWeak',
  form_password_pwned: 'passwordExposed',
  form_password_compromised: 'passwordExposed',
  form_password_incorrect: 'passwordIncorrect',
  form_password_validation_failed: 'passwordIncorrect',
  form_password_or_identifier_incorrect: 'credentialsIncorrect',
  form_param_format_invalid: 'emailInvalid',
  form_identifier_exists: 'emailTaken',
  form_identifier_not_found: 'emailNotFound',
  form_param_nil: 'missingField',
  form_code_incorrect: 'codeIncorrect',
  verification_expired: 'codeExpired',
  verification_failed: 'codeExpired',
  client_state_invalid: 'stalePage',
  session_not_found: 'stalePage',
  session_exists: 'sessionExists',
  strategy_for_user_invalid: 'otherProvider',
  form_conditional_param_value_disallowed: 'otherProviderReset',
  too_many_requests: 'tooManyAttempts',
  user_locked: 'tooManyAttempts',
  captcha_invalid: 'captcha',
  captcha_unavailable: 'captcha',
  captcha_missing_token: 'captcha',
};

/**
 * The text to show for anything thrown by a Clerk call.
 *
 * Only an API answer carries `errors[0].code`. A dropped request is a plain
 * TypeError and Clerk's runtime errors have no list, so anything without a
 * code is treated as "the request did not get through".
 */
export function authErrorMessage(
  error: unknown,
  t: (key: string) => string
): string {
  const code = authErrorCode(error);
  if (!code) return t('connection');
  return t(Object.hasOwn(AUTH_ERROR_KEYS, code) ? AUTH_ERROR_KEYS[code] : 'unknown');
}

/** The code in a pasted text, which may bring spaces, a dash or a line break. */
export const pastedCode = (text: string): string => text.replace(/\D/g, '').slice(0, 6);

// Decodes until nothing changes, so '%252F' cannot hide a slash.
// Throws on malformed encoding.
function fullyDecoded(path: string): string {
  let decoded = path;
  for (let next; (next = decodeURIComponent(decoded)) !== decoded; ) decoded = next;
  return decoded;
}

// Backslashes and control characters: browsers read '/\' as '//' and drop tabs
// and newlines, so what we check would not be what they open.
const AMBIGUOUS = /[\\\x00-\x20\x7f]/;

// Pages nobody should land on after signing in: the auth screens (a loop) and
// the API (not a page). Any two-letter segment counts as a locale.
const NOT_A_DESTINATION = /^(\/[a-z]{2})?\/(auth|api|trpc)(\/|$)/i;

/**
 * `redirect_url` as a path of this site, or null when it is anything else.
 *
 * The parameter is written by whoever made the link, so it is only trusted
 * after proving it stays on `origin`. Clerk's own check
 * (`allowedRedirectOrigins`) covers its prebuilt components, not these forms,
 * and does not know about our auth pages.
 */
export function safeRedirectPath(raw: unknown, origin: string): string | null {
  if (typeof raw !== 'string' || AMBIGUOUS.test(raw)) return null;
  if (raw.startsWith('//')) return null;
  if (!raw.startsWith('/') && !raw.startsWith(`${origin}/`)) return null;

  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;

    const path = fullyDecoded(url.pathname);
    if (AMBIGUOUS.test(path.replaceAll(' ', '')) || path.includes('//')) return null;
    if (/\/\.{1,2}(\/|$)/.test(path) || NOT_A_DESTINATION.test(path)) return null;

    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/** Hands the requested destination to the other form, which checks it itself. */
export const withRedirect = (href: string, raw: unknown): string =>
  typeof raw === 'string' && raw
    ? `${href}?redirect_url=${encodeURIComponent(raw)}`
    : href;

// Never requested: only what `safeRedirectPath` resolves a path against, for
// callers on the server, which do not know their own origin.
const ANY_ORIGIN = 'https://this-site.invalid';

/**
 * The auth page `page` in `locale`, set to come back to `from`: the path, with
 * its query, the visitor is on. Without a locale it is the default one, for the
 * routes that only exist in Spanish.
 *
 * The auth pages and the landing are not worth coming back to, so from there
 * the form picks the destination.
 */
function authHref(page: string, from: unknown, locale: string = routing.defaultLocale): string {
  const back = safeRedirectPath(from, ANY_ORIGIN);
  const isLanding = back !== null && stripLocalePrefix(back.split(/[?#]/)[0]) === '/';
  return withRedirect(localizedHref(page, locale), isLanding ? null : back);
}

export const signInHref = (from: unknown, locale?: string): string =>
  authHref('/auth/login', from, locale);

export const signUpHref = (from: unknown, locale?: string): string =>
  authHref('/auth/register', from, locale);

/** Where the auth pages send someone who already has a session. */
export const signedInDestination = (raw: unknown, origin: string, locale: string): string =>
  safeRedirectPath(raw, origin) ?? localizedHref(APP_HOME, locale);

/** Clerk's return address for Google, carrying where to go afterwards. */
export const oauthCallbackHref = (destination: string): string =>
  withRedirect('/auth/callback', destination);

/**
 * What Clerk needs on that page. It has no locale of its own (Clerk's address,
 * see routing.ts), so the language is the destination's.
 *
 * Without these, Clerk would send a new account to '/', and a cancelled attempt
 * to the Spanish login with nowhere to go back to.
 */
export function oauthCallbackProps(raw: unknown) {
  const destination = safeRedirectPath(raw, ANY_ORIGIN) ?? APP_HOME;
  const locale = routing.locales.find(candidate => destination.startsWith(`/${candidate}/`));
  const signUpUrl = signUpHref(destination, locale);
  return {
    signInForceRedirectUrl: destination,
    signUpForceRedirectUrl: destination,
    signInUrl: signInHref(destination, locale),
    signUpUrl,
    continueSignUpUrl: signUpUrl,
    verifyEmailAddressUrl: signUpUrl,
  };
}

const NAME_PARTICLE = /^(de|del|la|las|los|y)$/i;

/**
 * Splits a full name into Clerk's two fields without losing a word.
 *
 * Colombians usually write one or two given names and then two surnames, so
 * four names or more start with two given names. Three are ambiguous ("Ana
 * Gómez Pérez", "Ana María Gómez") and are read as one given name, which is
 * what the greeting shows. Particles stay with the word they introduce:
 * "Ana de la Hoz" is two names, not four.
 */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const names: string[] = [];
  let particles = '';
  for (const word of fullName.split(/\s+/).filter(Boolean)) {
    if (NAME_PARTICLE.test(word)) {
      particles += `${word} `;
    } else {
      names.push(particles + word);
      particles = '';
    }
  }
  if (particles) names.push(particles.trim());

  const given = names.length > 3 ? 2 : 1;
  return {
    firstName: names.slice(0, given).join(' '),
    lastName: names.slice(given).join(' '),
  };
}
