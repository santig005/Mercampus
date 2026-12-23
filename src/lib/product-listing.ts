// T-31: how a listing page's URL becomes a query. The server renders the first
// page from it and ProductGrid asks for the rest, so both must read the URL the
// same way.

export const PAGE_SIZE = 12;

/** `sort` is not here: it is ProductGrid's own state, never in the URL. */
export function listingFilters(params: URLSearchParams) {
  const availability = params.get('availability');
  return {
    product: params.get('product') ?? '',
    category: params.get('category') ?? '',
    sellerId: params.get('sellerId') ?? '',
    // T-123: anything unrecognised is "both".
    availability: availability === 'available' || availability === 'unavailable' ? availability : 'all',
  };
}

export type ListingQuery = ReturnType<typeof listingFilters> & {
  university: string;
  section: string;
  sort: string;
};

/** Two queries with the same key list the same products. */
export const listingKey = (query: ListingQuery) =>
  JSON.stringify([
    query.product,
    query.category,
    query.sellerId,
    query.availability,
    query.university,
    query.section,
    query.sort,
  ]);
