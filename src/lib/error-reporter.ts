import type * as Sentry from '@sentry/nextjs';

/**
 * Where errors go, for code that runs on both sides (src/lib/logger.ts).
 *
 * T-208: only types come from Sentry here. Importing the SDK itself put
 * ~100 KB (gzip) of it in front of every page. The server sets this in
 * src/instrumentation.ts and the browser in src/lib/browser-errors.ts.
 * Nothing is set without a DSN, so callers use `getErrorReporter()?.`.
 */
export type ErrorReporter = {
  captureException: (
    error: unknown,
    hint?: Parameters<typeof Sentry.captureException>[1]
  ) => void;
  captureMessage: (
    message: string,
    context?: Parameters<typeof Sentry.captureMessage>[1]
  ) => void;
  addBreadcrumb: (breadcrumb: Sentry.Breadcrumb) => void;
};

// On globalThis, like Sentry's own client: the server bundles this module more
// than once, and a module variable would be a different one in each copy.
const holder = globalThis as typeof globalThis & { __errorReporter?: ErrorReporter };

export const getErrorReporter = () => holder.__errorReporter;

export function setErrorReporter(reporter: ErrorReporter | undefined) {
  holder.__errorReporter = reporter;
}
