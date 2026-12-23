import { NextResponse } from 'next/server';

import { errorResponse, invalidPayload } from '@/lib/api-response';
import { publicSellerFilter } from '@/lib/public-visibility';
import { sellerIdSchema } from '@/lib/validators/seller';
import { connectDB } from '@/utils/connectDB';
import { isSellerOwnerOrAdmin } from '@/utils/lib/auth';
import { getSchedulesBySeller, publicSchedules } from '@/utils/lib/schedules';
import { Seller } from '@/utils/models/sellerSchema';

// One seller's schedules. `[id]` is the seller's id.
//
// T-191: same rule as GET /api/products/seller/[id] - a seller the public may
// not see answers with an empty list, except to its owner and to an admin. The
// owner's exception is essential: the only caller is the schedule editor
// (Schedule.jsx), which saves by replacing everything, so an empty answer to a
// paused seller would make their next save erase the schedule.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsedId = sellerIdSchema.safeParse((await params).id);
  if (!parsedId.success) {
    return invalidPayload(parsedId.error);
  }

  try {
    await connectDB();

    // Lowercase: getSchedulesBySeller keys its map by ObjectId.toString().
    const sellerId = parsedId.data.toLowerCase();

    const isPublic = await Seller.exists({ _id: sellerId, ...publicSellerFilter() });
    if (!isPublic && !(await isSellerOwnerOrAdmin(sellerId))) {
      return NextResponse.json({ schedules: [] }, { status: 200 });
    }

    const schedules = (await getSchedulesBySeller([sellerId])).get(sellerId) ?? [];

    return NextResponse.json({ schedules: publicSchedules(schedules) }, { status: 200 });
  } catch (error) {
    return errorResponse(error, '[GET /api/schedules/:id]', { bodyKey: 'message' });
  }
}
