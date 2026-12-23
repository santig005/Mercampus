import { cache } from 'react';

/**
 * Rejects when `work` takes longer than `ms`: with Mongo down, the driver waits
 * 30 s before it gives up, and a page must not.
 */
export const withTimeout = <T>(work: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
};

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
