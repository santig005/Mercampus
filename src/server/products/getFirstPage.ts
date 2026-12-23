import { cookies } from 'next/headers';

import { logger } from '@/lib/logger';
import { listingFilters, listingKey, PAGE_SIZE } from '@/lib/product-listing';
import { DEFAULT_UNIVERSITY, knownUniversity, UNIVERSITY_COOKIE } from '@/lib/university';
import { productQuerySchema } from '@/lib/validators/product';
import { asJson, withTimeout } from '@/server/pageRead';
import { listProducts } from '@/server/products/listProducts';
import { connectDB } from '@/utils/connectDB';

type SearchParams = Record<string, string | string[] | undefined>;

// The browser can still ask by itself, so no longer than this.
const TIMEOUT_MS = 3000;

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
    const page = await withTimeout(
      connectDB().then(() => listProducts(parsed.data)),
      TIMEOUT_MS,
      'first page'
    );
    return { key: listingKey(query), ...asJson(page) };
  } catch (error) {
    logger.error('getFirstPage: leaving the first page to the browser', error);
    return null;
  }
}
