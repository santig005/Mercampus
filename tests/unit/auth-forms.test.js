// T-199: the pure rules behind the sign-in, sign-up and recovery forms.
import { ClerkAPIResponseError } from '@clerk/shared/error';
import { describe, expect, it } from 'vitest';

import { authErrorMessage } from '@/lib/auth-forms';

describe('authErrorMessage', () => {
  const t = key => `t:${key}`;
  const known = { form_code_incorrect: 'Código incorrecto' };
  const clerkError = code =>
    new ClerkAPIResponseError('x', { status: 422, data: [{ code, message: 'raw' }] });

  it.each([
    ['a code we know', clerkError('form_code_incorrect'), 'Código incorrecto'],
    ['a code we do not', clerkError('brand_new_code'), 't:unknown'],
    ['a code named like an object method', clerkError('toString'), 't:unknown'],
    ['a failed request', new TypeError('Failed to fetch'), 't:connection'],
    ['no errors listed', new ClerkAPIResponseError('x', { status: 502, data: [] }), 't:connection'],
    ['nothing at all', undefined, 't:connection'],
  ])('%s', (_, error, expected) => {
    expect(authErrorMessage(error, known, t)).toBe(expected);
  });
});
