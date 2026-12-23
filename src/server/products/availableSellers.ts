import type { Types } from 'mongoose';

import { bogotaClock } from '@/lib/store-availability';
import { Schedule } from '@/utils/models/scheduleSchema';
import { Seller } from '@/utils/models/sellerSchema';

/**
 * T-123: of these sellers, the ones whose switched-on products count as
 * available right now - open per their schedule, or with no schedule at all
 * (the human's call on 2026-09-14: "Consultar horario" belongs with
 * "Disponibles ahora").
 *
 * This is storeAvailability() (src/lib/store-availability.ts) written as a
 * Mongo query, so the listing can filter and paginate by it instead of
 * labelling a page after the fact. The two must agree: the open-slot filter is
 * isOpenAt()'s predicate (same day, both ends inclusive) and a slot outside
 * days 1-7 does not count as a schedule, as in validSlots(). The integration
 * test checks every product's badge against the block it was listed in.
 *
 * Computed per request rather than read from `Seller.availability`, which is
 * only as fresh as the last cron run.
 *
 * A running `closedUntil` (T-218) takes the seller out, and otherwise a running
 * `availabilityOverrideUntil` (T-83) puts it in. `$gt: now` never matches a
 * seller without the field, so the ones that predate either need nothing.
 */
export async function getAvailableSellerIds(
  sellerIds: Types.ObjectId[],
  now: Date
): Promise<Types.ObjectId[]> {
  if (sellerIds.length === 0) {
    return [];
  }

  const { day, time } = bogotaClock(now);

  const [withSchedule, openNow, overridden, closedBySeller] = await Promise.all([
    Schedule.distinct('sellerId', {
      sellerId: { $in: sellerIds },
      day: { $gte: 1, $lte: 7 },
    }),
    Schedule.distinct('sellerId', {
      sellerId: { $in: sellerIds },
      day,
      startTime: { $lte: time },
      endTime: { $gte: time },
    }),
    Seller.find({
      _id: { $in: sellerIds },
      availabilityOverrideUntil: { $gt: now },
    }).distinct('_id'),
    Seller.find({
      _id: { $in: sellerIds },
      closedUntil: { $gt: now },
    }).distinct('_id'),
  ]);

  const scheduled = new Set(withSchedule.map(String));
  const open = new Set(openNow.map(String));
  const overriddenOpen = new Set(overridden.map(String));
  const closed = new Set(closedBySeller.map(String));

  return sellerIds.filter(id => {
    const key = id.toString();
    if (closed.has(key)) return false;
    return open.has(key) || overriddenOpen.has(key) || !scheduled.has(key);
  });
}
