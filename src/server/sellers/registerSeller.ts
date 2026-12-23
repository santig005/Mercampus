import type { HydratedDocument } from 'mongoose';
import type { z } from 'zod';

import type { createSellerSchema } from '@/lib/validators/seller';
import { Seller } from '@/utils/models/sellerSchema';
import { User, type UserDoc } from '@/utils/models/userSchema';

/**
 * T-197: creates the account's store, or returns null if it already has one.
 *
 * A second store used to replace the first in `User.sellerId`, leaving the
 * first one and its products with nobody able to edit them.
 */
export async function registerSeller(
  user: HydratedDocument<UserDoc>,
  data: z.output<typeof createSellerSchema>
) {
  const current = user.sellerId ?? null;
  // A link to a deleted store does not count: the app already shows that
  // account as having none.
  if (current && (await Seller.exists({ _id: current }))) return null;

  // Only moves the link if it still is what was read above, or already points
  // to this store: of two registrations at once, one wins.
  const linkTo = async (sellerId: UserDoc['sellerId']) => {
    const { matchedCount } = await User.updateOne(
      { _id: user._id, sellerId: { $in: [current, sellerId] } },
      { $set: { sellerId, role: 'seller' } }
    );
    return matchedCount === 1;
  };

  // A store whose link was lost. Without linking it again the account could
  // neither register nor reach it.
  const unlinked = await Seller.findOne({ userId: user._id }).sort({ _id: -1 }).select('_id');
  if (unlinked) {
    await linkTo(unlinked._id);
    return null;
  }

  // userId comes from the session, never from the body.
  const seller = new Seller({ ...data, userId: user._id });
  await seller.save();
  let linked = false;
  try {
    linked = await linkTo(seller._id);
  } finally {
    if (!linked) await Seller.deleteOne({ _id: seller._id });
  }
  return linked ? seller : null;
}
