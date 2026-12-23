import { connectDB } from '@/utils/connectDB';
import { Schedule } from '@/utils/models/scheduleSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/api-response';
import { isStoreOpen } from '@/lib/store-availability';

// T-14: this used to be protected by IP (allowedIPs.js, deleted in T-34).
// Vercel Cron doesn't send Clerk cookies, so the guard is a shared secret in
// the Authorization header rather than a session.
//
// GET, not PATCH: Vercel Cron always calls the route with GET. The original
// code (commented out) exported it as PATCH, which would have left the cron
// hitting a route with no handler for that verb - a silent 405, and nothing
// would ever have been updated.
export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ message: 'No autorizado.' }, { status: 401 });
  }

  try {
    await connectDB();

    const sellers = await Seller.find();
    if (!sellers.length) {
      return NextResponse.json(
        { message: 'No sellers found.' },
        { status: 404 }
      );
    }

    // T-122: the same definition of "open" the product badges use.
    const now = new Date();

    for (const seller of sellers) {
      const schedules = await Schedule.find({ sellerId: seller._id }).lean();

      // The seller's own dates (T-83, T-218) are part of the recomputed value,
      // so the cron never undoes what the seller asked for.
      await Seller.findByIdAndUpdate(seller._id, {
        availability: isStoreOpen(schedules, now, seller),
      });
    }

    return NextResponse.json(
      { message: 'Availability updated successfully for all sellers.' },
      { status: 200 }
    );
  } catch (error) {
    // T-141 (batch 2): used to answer `{ message, error: error.message }`,
    // echoing the driver's/Mongoose's raw text. No frontend code calls this
    // route (confirmed by grep) - only Vercel Cron, with the shared-secret
    // header above - but the leak is the same regardless of who reads it.
    return errorResponse(error, 'GET /api/sellers/availability', { bodyKey: 'message' });
  }
}
