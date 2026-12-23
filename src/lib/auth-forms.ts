// T-199: the pure rules shared by the sign-in, sign-up and recovery forms.

/** Clerk's code for a rejected request; undefined when Clerk never answered. */
export const authErrorCode = (error: unknown): string | undefined =>
  (error as { errors?: { code?: string }[] } | undefined)?.errors?.[0]?.code;

/**
 * The text to show for anything thrown by a Clerk call.
 *
 * Only an API answer carries `errors[0].code`. A dropped request is a plain
 * TypeError and Clerk's runtime errors have no list, so anything without a
 * code is treated as "the request did not get through".
 */
export function authErrorMessage(
  error: unknown,
  known: Record<string, string>,
  t: (key: 'connection' | 'unknown') => string
): string {
  const code = authErrorCode(error);
  if (!code) return t('connection');
  return Object.hasOwn(known, code) ? known[code] : t('unknown');
}
