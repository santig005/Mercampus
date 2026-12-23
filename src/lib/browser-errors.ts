import { setErrorReporter, type ErrorReporter } from '@/lib/error-reporter';

// Enough for a page that breaks while loading; a loop of errors must not grow
// it without end.
const MAX_QUEUED = 30;

/**
 * T-208: error reporting that does not delay the page. Sentry downloads once
 * the page has loaded, or at the first error if that comes before. What happens
 * until then is kept and handed over in order, so nothing is lost by waiting.
 */
export function startBrowserErrors(
  dsn: string,
  loadSentry = () => import('@/lib/sentry-browser')
) {
  const queue: ((sentry: ErrorReporter) => void)[] = [];
  let loading = false;

  const load = async () => {
    if (loading) return;
    loading = true;
    try {
      const { startSentry } = await loadSentry();
      // From here on Sentry has its own listeners.
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      const sentry = startSentry(dsn);
      setErrorReporter(sentry);
      queue.splice(0).forEach(send => send(sentry));
    } catch {
      // No network, or a new deploy removed the file: try again at the next
      // error or when the connection returns, with the queue intact.
      loading = false;
      window.addEventListener('online', load, { once: true });
    }
  };

  const enqueue = (send: (sentry: ErrorReporter) => void) => {
    if (queue.length < MAX_QUEUED) queue.push(send);
  };

  const reporter: ErrorReporter = {
    addBreadcrumb: breadcrumb => {
      const timestamp = Date.now() / 1000;
      enqueue(sentry => sentry.addBreadcrumb({ timestamp, ...breadcrumb }));
    },
    captureException: (error, hint) => {
      enqueue(sentry => sentry.captureException(error, hint));
      void load();
    },
    captureMessage: (message, context) => {
      enqueue(sentry => sentry.captureMessage(message, context));
      void load();
    },
  };

  // `handled: false` is how Sentry tells a crash from a reported error.
  const unhandled = (type: string) => ({ mechanism: { handled: false, type } });
  function onError(event: ErrorEvent) {
    reporter.captureException(
      event.error ?? new Error(event.message),
      unhandled('auto.browser.global_handlers.onerror')
    );
  }
  function onRejection(event: PromiseRejectionEvent) {
    reporter.captureException(
      event.reason,
      unhandled('auto.browser.global_handlers.onunhandledrejection')
    );
  }

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  setErrorReporter(reporter);

  if (document.readyState === 'complete') void load();
  // The timeout leaves the page's own `load` work go first.
  else window.addEventListener('load', () => setTimeout(load, 0), { once: true });
}
