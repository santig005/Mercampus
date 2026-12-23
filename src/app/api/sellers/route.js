import { connectDB } from '@/utils/connectDB';
import { NextResponse } from 'next/server';
import { Seller } from '@/utils/models/sellerSchema';
import { Schedule } from '@/utils/models/scheduleSchema';
import { User } from '@/utils/models/userSchema';
import { auth } from '@clerk/nextjs/server';
import { daysES } from '@/utils/resources/days';
import { getSchedulesBySeller, publicSchedules } from '@/utils/lib/schedules';
import { createSellerSchema, sellerQuerySchema } from '@/lib/validators/seller';
import { errorResponse, invalidPayload } from '@/lib/api-response';
import { publicSellerFilter, toPublicSeller } from '@/lib/public-visibility';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';
import { registerSeller } from '@/server/sellers/registerSeller';
import { AppError } from '@/utils/lib/errors';

export async function GET(req) {
  const parsedQuery = sellerQuerySchema.safeParse(
    Object.fromEntries(new URL(req.url).searchParams)
  );
  if (!parsedQuery.success) {
    return invalidPayload(parsedQuery.error);
  }
  const { university, section } = parsedQuery.data;

  try {
    // Connect to the database
    await connectDB();

    // T-106: this is the public, unauthenticated listing, so it returns only
    // sellers the public may see - `approved: true` and not paused - and it
    // decides that in the Mongo query, not in the browser.
    //
    // It used to return unapproved sellers to everybody, on purpose: SellerGrid
    // rendered the approve/reject toggles for an admin and filtered the pending
    // ones out client-side for everyone else. That made a rendering choice into
    // the only thing standing between a visitor and the pending queue - anyone
    // calling this endpoint directly got the whole thing. The approval UI now
    // lives only at /admin/sellers, behind GET /api/sellers/admin, so nothing
    // needs the pending sellers here any more.
    //
    // publicSellerFilter() and not a hand-written copy: T-74 made it the single
    // definition of "visible to the public", shared with GET /api/products and
    // the sitemap, precisely so these three cannot drift apart. This endpoint
    // was the one exception, and this removes it.
    //
    // `paused: { $ne: true }` inside that filter and never `paused: false`:
    // sellers created before T-71 have no `paused` field and an equality filter
    // doesn't match a missing one. `approved` is safe as an equality check -
    // measured read-only against the real base on 2026-09-13, all 55 seller
    // documents carry an explicit boolean, 37 true and 18 false.
    var sellers = await Seller.find(publicSellerFilter());
    if (university) {
      sellers = sellers.filter(
        seller => seller.university.toLowerCase() === university.toLowerCase()
      );
    }

    // If a section is given, keep only sellers with products in it
    if (section) {
      const { Product } = await import('@/utils/models/productSchema');

      // Ids of the sellers that have products in the given section
      const sellersWithProducts = await Product.distinct('sellerId', {
        section: section,
      });

      // If nothing matched the section, look for products with no section
      if (sellersWithProducts.length === 0 && section === 'antojos') {
        const sellersWithoutSection = await Product.distinct('sellerId', {
          section: { $exists: false },
        });
        // Fall back to those ids when no product carries an explicit section
        if (sellersWithoutSection.length > 0) {
          sellersWithProducts.push(...sellersWithoutSection);
        }
      }

      // Keep only the sellers that have products in the section
      sellers = sellers.filter(seller => {
        const sellerIdString = seller._id.toString();
        const isIncluded = sellersWithProducts.some(
          id => id.toString() === sellerIdString
        );
        return isIncluded;
      });
    }
    if (!sellers || sellers.length === 0) {
      return NextResponse.json({ sellers: [] }, { status: 200 });
    }

    // A single query for every seller, instead of one per seller.
    const schedulesBySeller = await getSchedulesBySeller(
      sellers.map(seller => seller._id)
    );

    // T-184: trimmed here and not in the query, because the university filter
    // above reads a field that is not public.
    const transformedSellers = sellers.map(seller => ({
      ...toPublicSeller(seller.toObject()),
      schedules: publicSchedules(
        schedulesBySeller.get(seller._id.toString()) ?? []
      ),
    }));

    return NextResponse.json({ sellers: transformedSellers }, { status: 200 });
  } catch (error) {
    // T-141 (batch 2): used to answer `{ message, error: error.message }`,
    // echoing the driver's/Mongoose's raw text in the second key. No caller
    // reads either key off this response - SellerGrid's getSellers() only
    // logs the thrown Error (see PR's reference search) - so bodyKey matches
    // this file's other bodies (`message`) rather than preserving the old
    // `error` key for its own sake.
    return errorResponse(error, 'GET /api/sellers', { bodyKey: 'message' });
  }
}

// POST method to handle seller registration
export async function POST(req) {
  const limited = await enforceRateLimit(req, 'sellerRegistration', {
    bodyKey: 'message',
  });
  if (limited) return limited;

  try {
    await connectDB();
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ message: 'No autenticado.' }, { status: 401 });
    }

    // By clerkId, not by email: there is no need to ask Clerk's API for the
    // whole user just to translate the id, and email is neither stable nor
    // unique.
    const usuario = await User.findOne({ clerkId });
    if (!usuario) {
      // Clerk's webhook creates this User (T-12b); if it is missing, its
      // event was lost.
      return NextResponse.json(
        { message: 'No se encontró un usuario para esta sesión.' },
        { status: 404 }
      );
    }

    const parsed = createSellerSchema.safeParse(await req.json());
    if (!parsed.success) {
      return invalidPayload(parsed.error);
    }

    const newSeller = await registerSeller(usuario, parsed.data);
    if (!newSeller) {
      throw new AppError('Esta cuenta ya tiene un negocio registrado.', 409);
    }

    return NextResponse.json(
      { message: 'Seller created successfully', seller: newSeller },
      { status: 201 }
    );
  } catch (error) {
    // T-141 (batch 2): used to answer `{ message, error: error.message }`,
    // echoing the driver's/Mongoose's raw text. The register-seller page
    // reads `errorData.message` into `errorCode`, but never renders that
    // state (see this PR's "Noticed, not fixed") - bodyKey: 'message' only
    // to keep this file's bodies consistent, not because anything displays it.
    return errorResponse(error, 'POST /api/sellers', { bodyKey: 'message' });
  }
}
