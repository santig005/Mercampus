import type * as Sentry from '@sentry/nextjs';
import type { Breadcrumb, ErrorEvent, ExhaustiveDataCollection } from '@sentry/nextjs';

/**
 * Shared by the two `Sentry.init` calls (`src/instrumentation.ts` for node
 * and edge, `src/instrumentation-client.ts` for the browser).
 *
 * Everything below is an allow-list: what isn't named here isn't sent. See
 * docs/observability.md for what each part covers.
 */

type InitOptions = Parameters<typeof Sentry.init>[0];
type Integrations = { name: string }[];
type Exceptions = NonNullable<ErrorEvent['exception']>['values'];
type Stacktrace = NonNullable<NonNullable<Exceptions>[number]['stacktrace']>;

const REDACTED = '[redacted]';

// Order matters: whole blobs go first, so that later rules can't leave half
// of one behind. No lookbehind: this ships to browsers, and older Safari
// refuses to parse the file.
const TEXT_RULES: [RegExp, string][] = [
  // user:password@ in a connection string
  [/\/\/[^/\s@]+@/g, `//${REDACTED}@`],
  // Query string and fragment of any URL or path
  [/((?:https?:\/)?\/[^\s"'`<>?#]*)[?#][^\s"'`<>]*/g, '$1'],
  [/\?[^\s"'`<>=]*=[^\s"'`<>]*/g, ''],
  // Dumped objects: JSON.stringify(...), Mongo's `dup key: { email: ... }`
  [/\{[\s\S]*\}|\{[\s\S]*$/g, REDACTED],
  // Quoted input: JSON.parse and Mongoose errors repeat the offending value
  [/"[^"]*(?:"|$)/g, REDACTED],
  [/value `[^`]*(?:`|$)/g, `value ${REDACTED}`],
  [/[\p{L}\p{N}_.+%-]{1,64}(?:@|%40)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/giu, REDACTED],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, REDACTED],
  [/\b(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{1,4}\b/gi, REDACTED],
  // Mongo and Clerk ids, session tokens, JWT segments
  [/\b(?=[\w-]*\d)[\w-]{24,}\b/g, '[id]'],
  // Phone numbers, with or without prefix and separators
  [/\+?\d(?:[\s().-]{0,2}\d){6,}/g, REDACTED],
];

function scrubText(text: string): string {
  return TEXT_RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}

const scrubUrl = (url: string) => scrubText(url.split(/[?#]/)[0]);

// Script paths keep their name: Sentry matches source maps by it, and a
// chunk hash would otherwise look like an id.
const scrubScriptUrl = (url: string) => {
  const path = url.split(/[?#]/)[0];
  return /\.[cm]?[jt]sx?$/.test(path) ? path : scrubText(path);
};

function pick<T extends object>(source: T, keys: readonly string[]): Partial<T> {
  return Object.fromEntries(
    Object.entries(source).filter(([key, value]) => keys.includes(key) && value !== undefined)
  ) as Partial<T>;
}

/** Keeps the named keys, scrubs the strings and drops nested objects. */
function pickPrimitives(source: object, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(pick(source, keys))
      .filter(([, value]) => value === null || typeof value !== 'object')
      .map(([key, value]) => [key, typeof value === 'string' ? scrubText(value) : value])
  );
}

// What src/lib/logger.ts and its callers attach. A new key has to be added
// here to reach Sentry; it is always in Vercel's log.
const LOG_KEYS = [
  'message', 'error', 'stack', 'detail', 'status', 'reason', 'scope', 'approved', 'method', 'path',
  'pathSource',
];

// `console` repeats whole log lines, and `ui.*` the labels of what was
// clicked or typed into: neither is collected.
const BREADCRUMB_CATEGORIES = ['log', 'http', 'fetch', 'xhr', 'navigation'];
const BREADCRUMB_KEYS = [
  ...LOG_KEYS, 'url', 'from', 'to', 'status_code', 'http.request.method',
];

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (!BREADCRUMB_CATEGORIES.includes(breadcrumb.category ?? '')) return null;
  return {
    ...pick(breadcrumb, ['type', 'category', 'level', 'timestamp']),
    ...(breadcrumb.message ? { message: scrubText(breadcrumb.message) } : {}),
    ...(breadcrumb.data ? { data: pickPrimitives(breadcrumb.data, BREADCRUMB_KEYS) } : {}),
  };
}

function scrubStacktrace(stacktrace: Stacktrace): Stacktrace {
  return {
    ...stacktrace,
    frames: stacktrace.frames?.map(({ vars, ...frame }) => ({
      ...frame,
      ...(frame.filename ? { filename: scrubScriptUrl(frame.filename) } : {}),
      ...(frame.abs_path ? { abs_path: scrubScriptUrl(frame.abs_path) } : {}),
    })),
  };
}

function scrubExceptions(values: Exceptions): Exceptions {
  return values?.map(({ type, value, mechanism, stacktrace, ...rest }) => ({
    ...pick(rest, ['module', 'thread_id']),
    ...(type ? { type: scrubText(type) } : {}),
    ...(value ? { value: scrubText(value) } : {}),
    ...(mechanism ? { mechanism: { ...mechanism, data: undefined } } : {}),
    ...(stacktrace ? { stacktrace: scrubStacktrace(stacktrace) } : {}),
  }));
}

function scrubContexts(contexts: NonNullable<ErrorEvent['contexts']>): ErrorEvent['contexts'] {
  const { trace, nextjs, response } = contexts;
  return {
    ...pick(contexts, ['runtime', 'os']),
    // Without `data`, which holds the attributes of the active span.
    ...(trace
      ? { trace: pick(trace, ['trace_id', 'span_id', 'parent_span_id']) as typeof trace }
      : {}),
    ...(nextjs
      ? {
          nextjs: pickPrimitives(nextjs, [
            'request_path', 'router_kind', 'router_path', 'route_type',
          ]),
        }
      : {}),
    ...(response ? { response: pick(response, ['status_code']) } : {}),
  };
}

const SAFE_EVENT_KEYS = [
  'type', 'event_id', 'timestamp', 'level', 'platform', 'environment', 'release', 'dist', 'sdk',
  'modules', 'debug_meta',
];

/**
 * `beforeSend`: runs last, so it also covers what the app or a dependency
 * attached by hand. Not kept: user, server name, cookies, headers, body,
 * local variables, and any context or extra not named above.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  const { message, transaction, tags, fingerprint, request, exception, breadcrumbs, contexts, extra } =
    event;
  return {
    ...(pick(event, SAFE_EVENT_KEYS) as ErrorEvent),
    ...(message ? { message: scrubText(message) } : {}),
    ...(event.logentry?.message ? { logentry: { message: scrubText(event.logentry.message) } } : {}),
    ...(transaction ? { transaction: scrubUrl(transaction) } : {}),
    ...(tags ? { tags: pickPrimitives(tags, Object.keys(tags)) as typeof tags } : {}),
    ...(fingerprint ? { fingerprint: fingerprint.map(scrubText) } : {}),
    ...(request
      ? {
          request: {
            ...pick(request, ['method']),
            ...(request.url ? { url: scrubUrl(request.url) } : {}),
          },
        }
      : {}),
    ...(exception ? { exception: { values: scrubExceptions(exception.values) } } : {}),
    ...(breadcrumbs
      ? { breadcrumbs: breadcrumbs.map(scrubBreadcrumb).filter(crumb => crumb !== null) }
      : {}),
    ...(contexts ? { contexts: scrubContexts(contexts) } : {}),
    ...(extra ? { extra: pickPrimitives(extra, LOG_KEYS) } : {}),
  };
}

// Sessions skip every beforeSend* hook and carry the user's id or e-mail.
const DROPPED_INTEGRATIONS = ['BrowserSession', 'ProcessSession', 'Console'];

export const SENTRY_COMMON_INIT_OPTIONS = {
  // Every category defaults to "collect". ExhaustiveDataCollection makes
  // typecheck fail when an SDK update adds one, so it gets decided here.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: false, response: false },
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    // Our own source code, not data.
    frameContextLines: 5,
  } satisfies ExhaustiveDataCollection,
  // Errors only. A sampler and not `tracesSampleRate: 0`: with the latter, a
  // request whose `sentry-trace` header says "sampled" is still traced.
  tracesSampler: () => 0,
  // No trace headers on calls to Clerk, ImageKit or anyone else.
  tracePropagationTargets: [],
  integrations: <T extends Integrations>(defaults: T) =>
    defaults.filter(({ name }) => !DROPPED_INTEGRATIONS.includes(name)) as T,
  beforeSend: scrubSentryEvent,
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSendLog: () => null,
  beforeSendMetric: () => null,
} satisfies InitOptions;
