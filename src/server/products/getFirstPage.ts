import { cookies } from 'next/headers';

import { logger } from '@/lib/logger';
import { listingFilters, listingKey, PAGE_SIZE } from '@/lib/product-listing';
import { DEFAULT_UNIVERSITY, knownUniversity, UNIVERSITY_COOKIE } from '@/lib/university';
import { productQuerySchema } from '@/lib/validators/product';
import { listProducts } from '@/server/products/listProducts';
import { connectDB } from '@/utils/connectDB';

type SearchParams = Record<string, string | string[] | undefined>;

// With Mongo down, the driver waits 30 s before it gives up. The page must not.
const TIMEOUT_MS = 3000;

const withTimeout = <T>(work: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('first page timed out')), TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
};

// A repeated parameter arrives as an array; the browser's `get()` reads the first.
const toUrlSearchParams = (searchParams: SearchParams) => {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }
  return params;
};

/**
 * T-31: the listing's first page, for the page that renders it on the server.
 *
 * `key` says which query it answers, so ProductGrid can tell whether it is the
 * one on screen. Null when there is nothing to hand over (invalid parameters, a
 * failed or slow query): ProductGrid then asks the API, as it did before.
 */
export async function getFirstPage(
  searchParams: SearchParams,
  section: 'antojos' | 'marketplace'
) {
  const saved = knownUniversity((await cookies()).get(UNIVERSITY_COOKIE)?.value);
  const query = {
    ...listingFilters(toUrlSearchParams(searchParams)),
    university: saved ?? DEFAULT_UNIVERSITY,
    section,
    sort: 'default',
  };

  const parsed = productQuerySchema.safeParse({ ...query, limit: PAGE_SIZE });
  if (!parsed.success) return null;

  try {
    const page = await withTimeout(connectDB().then(() => listProducts(parsed.data)));
    // The same JSON the API answers: ObjectIds and dates cannot be props.
    return { key: listingKey(query), ...JSON.parse(JSON.stringify(page)) };
  } catch (error) {
    logger.error('getFirstPage: leaving the first page to the browser', error);
    return null;
  }
}
