import * as Sentry from '@sentry/nextjs';

import { setErrorReporter } from '@/lib/error-reporter';
import { SENTRY_COMMON_INIT_OPTIONS } from '@/lib/sentry';

// T-60: off by default. With SENTRY_DSN unset (every environment until
// T-60b sets it in Vercel), this never calls Sentry.init, so there is no
// Sentry client, no network call, and src/lib/logger.ts has no
// reporter to call.
export async function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;

  // Both runtimes share this call: edge ignores the one node-only option.
  Sentry.init({
    dsn,
    // The host name. Only the node SDK has the option; beforeSend drops it too.
    includeServerName: false,
    ...SENTRY_COMMON_INIT_OPTIONS,
  });
  setErrorReporter(Sentry);
}

// Reports errors from nested React Server Components that `register()`'s
// try/catch can't reach. Always exported (unlike Sentry.init above, this
// line itself makes no network call): captureRequestError no-ops when
// Sentry.init was never called, same guard as everywhere else.
export const onRequestError = Sentry.captureRequestError;
