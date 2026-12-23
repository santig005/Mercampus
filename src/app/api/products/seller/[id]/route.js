import { NextResponse } from 'next/server';
import { z } from 'zod';

import { errorResponse, invalidPayload } from '@/lib/api-response';
import { publicSellerFilter } from '@/lib/public-visibility';
import { sellerIdSchema } from '@/lib/validators/seller';
import { toPublicProduct } from '@/server/products/publicProduct';
import { connectDB } from '@/utils/connectDB';
import { isSellerOwnerOrAdmin } from '@/utils/lib/auth';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

const querySchema = z.object({
  section: z.enum(['antojos', 'marketplace']).optional(),
});

// T-165: every product of one seller - the "all products of this seller" list
// in SellerModal and SellerPage.
//
// Each product now comes in the same shape as the listing (GET /api/products)
// and the product detail (GET /api/products/[id]): `sellerId` populated, the
// seller's `schedules` with day names, and `availabilityStatus`. This used to
// be a bare Product.find(): `sellerId` was just an id and there were no
// schedules, so a product opened from a seller's list (product -> seller ->
// product) showed no seller name, logo or schedule, and its WhatsApp button
// pointed at `wa.me/+57?text=...` - no number, on the product's only
// conversion button. ProductModal reads `product.sellerId` and
// `product.schedules` and could not tell the two shapes apart.
//
// T-166: a seller the public may not see (unapproved or paused) answers with an
// empty list, except to its owner and to an admin. The seller's edit screen no
// longer reads this (GET /api/products/mine), but their public page does, and
// so does the admin who reviews a pending seller there (T-170) and has to see
// what the store sells before approving it.
//
// An empty list and not a 404: it is what an unknown id already answers here,
// what an approved seller with no products answers, and what GET
// /api/products?sellerId= answers for this same seller. The three stay
// indistinguishable, and the page shows its "no products" text either way.
export async function GET(req, { params }) {
  const parsedId = sellerIdSchema.safeParse((await params).id);
  if (!parsedId.success) {
    return invalidPayload(parsedId.error);
  }

  const url = new URL(req.url);
  const parsedQuery = querySchema.safeParse({
    section: url.searchParams.get('section') || undefined,
  });
  if (!parsedQuery.success) {
    return invalidPayload(parsedQuery.error);
  }

  try {
    await connectDB();

    // Lowercase: getSchedulesBySeller keys its map by ObjectId.toString(),
    // which is always lowercase hex, and the regex accepts either case.
    const sellerId = parsedId.data.toLowerCase();

    const isPublic = await Seller.exists({ _id: sellerId, ...publicSellerFilter() });
    if (!isPublic && !(await isSellerOwnerOrAdmin(sellerId))) {
      return NextResponse.json({ products: [] }, { status: 200 });
    }

    const filter = { sellerId };
    if (parsedQuery.data.section) {
      filter.section = parsedQuery.data.section;
    }

    const [products, schedulesBySeller] = await Promise.all([
      Product.find(filter).populate({ path: 'sellerId', model: 'Seller' }).lean(),
      getSchedulesBySeller([sellerId]),
    ]);

    // One seller, so one set of schedules for every product.
    const schedules = schedulesBySeller.get(sellerId) ?? [];
    const now = new Date();

    return NextResponse.json(
      {
        // An admin can ask for an id whose seller no longer exists: its
        // leftover products have no owner to show.
        products: products
          .filter(product => product.sellerId)
          .map(product => toPublicProduct(product, schedules, now)),
      },
      { status: 200 }
    );
  } catch (error) {
    return errorResponse(error, '[GET /api/products/seller/[id]]', { bodyKey: 'message' });
  }
}
