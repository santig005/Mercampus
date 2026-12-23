import type { FilterQuery } from 'mongoose';
import type { z } from 'zod';

import { publicSellerFilter } from '@/lib/public-visibility';
import { SORT_CONFIGS } from '@/lib/sorting/product-sort';
import {
  AVAILABILITY_PHASES,
  encodeProductCursor,
  type AvailabilityPhase,
  type ProductCursor,
  type productQuerySchema,
} from '@/lib/validators/product';
import { getAvailableSellerIds } from '@/server/products/availableSellers';
import { buildProductSearch } from '@/server/products/productSearch';
import { toPublicProduct, type PopulatedProduct } from '@/server/products/publicProduct';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { escapeRegex } from '@/utils/lib/search';
import { Product, type ProductDoc } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

/**
 * One page of the public listing, for GET /api/products and for the pages that
 * render their first page on the server (T-31). The caller connects first, and
 * the query must come out of productQuerySchema.
 */
export async function listProducts(query: z.output<typeof productQuerySchema>) {
  const {
    product,
    category,
    sellerId,
    university,
    section,
    sort,
    availability,
    limit,
    cursor,
  } = query;
  const sortConfig = SORT_CONFIGS[sort];
  // productQuerySchema rejects a cursor made for another sort, which is what
  // makes the cast true: TypeScript cannot tie the two together.
  const afterCursor = () =>
    cursor && (sortConfig.buildCursorFilter as (c: ProductCursor) => object)(cursor);

  // This used to be a populate({match: {approved, university}}) that pulled
  // the WHOLE collection, populated it, and only then dropped in JS the
  // products of unapproved sellers or sellers from another university. That
  // breaks any pagination in Mongo: a limit()/skip() over the unfiltered
  // query has no idea how many of those items will survive the later filter.
  // Resolving it up front, as eligible ids, lets Product.find paginate over
  // exactly the products that are going to be shown.
  //
  // T-71: `paused` belongs right here next to `approved`, not in a filter over
  // the page Mongo already returned - a paused seller has to be gone before
  // the limit is counted, for the same reason.
  //
  // It has to be `$ne: true`, never `paused: false`: none of the 54 sellers
  // already in the database carry the field (measured read-only against the
  // real one), and an equality filter doesn't match a missing field, so
  // `false` would have emptied the listing for everybody instead of hiding
  // the paused ones. `$ne: true` matches the old field-less documents too,
  // which is why the schema default is enough and no migration is needed.
  const eligibleSellers = await Seller.find({
    ...publicSellerFilter(),
    university: { $regex: escapeRegex(university), $options: 'i' },
  })
    .select('businessName')
    .lean();
  const eligibleSellerIds = eligibleSellers.map(seller => seller._id);

  if (sellerId) {
    const isEligible = eligibleSellerIds.some(id => id.toString() === sellerId);
    if (!isEligible) {
      return { products: [], nextCursor: null };
    }
  }

  const filter: FilterQuery<ProductDoc> = {
    sellerId: sellerId || { $in: eligibleSellerIds },
  };

  if (category) {
    filter.category = { $in: [category] };
  }

  // Only spaces is no search at all; only symbols is one that finds nothing.
  const search = product.trim() ? buildProductSearch(product, eligibleSellers) : null;
  if (product.trim() && !search) {
    return { products: [], nextCursor: null };
  }
  if (search) {
    filter.$and = [search.anywhere];
  }

  if (section) {
    filter.section = section;
  }

  // T-123: one clock for the whole request, so the filter, the order and every
  // badge on the page (getPopulatedProducts) agree on what "now" is.
  const now = new Date();

  // Only looked up when something uses it: 'newest' and the price sorts with
  // both options selected ignore availability entirely.
  const availableSellerIds =
    availability === 'all' && sort !== 'default'
      ? null
      : await getAvailableSellerIds(eligibleSellerIds, now);

  // "Available" is the T-122 badge's rule: the product switched on AND its
  // seller open now or without a schedule. `availability: true`, not
  // `$ne: false`: the badge reads a missing field as switched off, so the
  // filter has to as well.
  const phaseFilter = (phase: AvailabilityPhase): FilterQuery<ProductDoc> =>
    phase === 'available'
      ? { availability: true, sellerId: { $in: availableSellerIds } }
      : {
          $or: [
            { availability: { $ne: true } },
            { sellerId: { $nin: availableSellerIds } },
          ],
        };

  // $and rather than merging into `filter`: the phase and the cursor bring
  // their own `sellerId` and `$or`, and a merge would overwrite the listing's.
  // One extra item is requested to know whether there is a next page without a
  // second countDocuments query.
  const findPage = async (
    conditions: (FilterQuery<ProductDoc> | null)[],
    pageLimit: number
  ) =>
    (await Product.find({ $and: [filter, ...conditions.filter(condition => condition !== null)] })
      .sort(sortConfig.mongoSort)
      .limit(pageLimit + 1)
      .populate({ path: 'sellerId', model: 'Seller' })
      .lean()) as unknown as PopulatedProduct[];

  const page: PopulatedProduct[] = [];
  // The page's last product, and the block it came from.
  let last: { product: PopulatedProduct; phase: AvailabilityPhase } | null = null;
  let hasMore = false;

  if (sort === 'default') {
    // T-123: "available first" spans two collections, so it is not a sort key.
    // The listing is walked as two blocks, each newest first, and a page that
    // runs out of the first block is topped up from the second. With one
    // option selected there is only that block.
    const phases = availability === 'all' ? AVAILABILITY_PHASES : [availability];

    // T-211: a search walks those blocks twice, first the products whose own
    // name matches and then those found by their category or store.
    const tiers: (FilterQuery<ProductDoc> | null)[] = search
      ? [search.inName, { $nor: [search.inName] }]
      : [null];
    const blocks = tiers.flatMap(tier => phases.map(phase => ({ tier, phase })));

    const cursorPhase = cursor?.sort === 'default' ? cursor.phase : null;
    let start = cursorPhase ? phases.indexOf(cursorPhase) : 0;
    if (cursor && search) {
      // The cursor does not say which half it stopped in; its product does. If
      // that product is gone, the first half: repeating beats leaving out.
      const previous = await Product.findOne({
        _id: cursor.id,
        sellerId: { $in: eligibleSellerIds },
      })
        .select('name')
        .lean();
      if (previous && !search.isInName(previous.name)) start += phases.length;
    }

    for (let i = start; i < blocks.length && !hasMore; i++) {
      const { tier, phase } = blocks[i];
      const remaining = limit - page.length;
      const after = cursor && i === start ? afterCursor() : null;

      const found = await findPage([tier, phaseFilter(phase), after], remaining);
      hasMore = found.length > remaining;

      const taken = found.slice(0, remaining);
      page.push(...taken);
      if (taken.length > 0) {
        last = { product: taken[taken.length - 1], phase };
      }
    }
  } else {
    // T-70: each sort brings its own Mongo order and its own "next page"
    // filter (see SORT_CONFIGS) - a per-request random order, as this had
    // before, can't be paginated with a stable cursor.
    const found = await findPage(
      [availability === 'all' ? null : phaseFilter(availability), afterCursor()],
      limit
    );
    hasMore = found.length > limit;
    page.push(...found.slice(0, limit));
    if (page.length > 0) {
      last = { product: page[page.length - 1], phase: 'available' };
    }
  }

  const populated = await getPopulatedProducts(page, now);

  const nextCursor =
    hasMore && last
      ? encodeProductCursor(
          sortConfig.encodeCursorPayload(last.product, {
            filter: availability,
            phase: last.phase,
          })
        )
      : null;

  return { products: populated, nextCursor };
}

const getPopulatedProducts = async (approvedProducts: PopulatedProduct[], now: Date) => {
  // A single query for every seller in the listing, instead of one per
  // product.
  const schedulesBySeller = await getSchedulesBySeller(
    approvedProducts.map(product => product.sellerId._id)
  );

  // .lean() already returns plain objects, not Mongoose documents: calling
  // .toObject() here is unnecessary (and wrong).
  // T-123: with the request's own clock, so the badge matches the block.
  return approvedProducts.map(product =>
    toPublicProduct(
      product,
      schedulesBySeller.get(product.sellerId._id.toString()) ?? [],
      now
    )
  );
};

