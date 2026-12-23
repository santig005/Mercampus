import { addBreadcrumb, captureException, captureMessage, init } from '@sentry/nextjs';

import type { ErrorReporter } from '@/lib/error-reporter';
import { SENTRY_COMMON_INIT_OPTIONS } from '@/lib/sentry';

// T-208: import this file only with `import()` (src/lib/browser-errors.ts). It
// is what brings the whole browser SDK along.
export function startSentry(dsn: string): ErrorReporter {
  init({ dsn, ...SENTRY_COMMON_INIT_OPTIONS });
  return { addBreadcrumb, captureException, captureMessage };
}
