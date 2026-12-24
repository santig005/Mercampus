import { cache } from 'react';

export { withTimeout } from '@/lib/with-timeout';

/**
 * One read per request, however many times the page and its metadata ask.
 *
 * `cache` is only exported by React's react-server build - the one Next resolves
 * for Server Components. Vitest resolves the regular build, where the import
 * lands as undefined, so fall back to calling straight through.
 */
export const perRequest = <T>(read: (id: string) => Promise<T>): ((id: string) => Promise<T>) =>
  typeof cache === 'function' ? cache(read) : read;

/** The same JSON the API answers: ObjectIds and dates cannot be props. */
export const asJson = (value: unknown) => JSON.parse(JSON.stringify(value));

// Longer than the listing's 3 s: these pages have nothing to show without it.
export const PAGE_READ_TIMEOUT_MS = 8000;
