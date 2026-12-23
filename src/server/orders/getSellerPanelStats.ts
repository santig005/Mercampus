import { auth } from '@clerk/nextjs/server';

import { buildSellerPanelStats, type SellerPanelStats } from '@/lib/seller-panel-stats';
import { getContactStats, type ContactStats } from '@/server/contacts/getContactStats';
import { connectDB } from '@/utils/connectDB';
import { Order } from '@/utils/models/orderSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { User } from '@/utils/models/userSchema';

export type SellerPanelAccess =
  | {
      status: 'ok';
      sellerId: string;
      contacts: ContactStats;
      /** Null until the store has an order: nothing creates one today. */
      orders: SellerPanelStats | null;
    }
  | { status: 'no-session' }
  | { status: 'no-seller' }
  | { status: 'not-approved' };

// T-44, T-144. Reads the store's WhatsApp contacts and its orders straight from
// Mongo - no fetch to our own API, per CLAUDE.md - and writes nothing. The store
// is always the session's own, never a parameter.
//
// The three non-'ok' statuses mirror useCheckSeller('sellerApproved', ...)'s
// targets (SellerContext.js) so the page can redirect to the same places
// every other approved-seller-only screen does, without needing a client
// component just to run that check.
export async function getSellerPanelStats(): Promise<SellerPanelAccess> {
  const { userId: clerkId } = await auth();
  if (!clerkId) return { status: 'no-session' };

  await connectDB();
  const user = await User.findOne({ clerkId }).select('sellerId').lean();
  if (!user?.sellerId) return { status: 'no-seller' };

  const seller = await Seller.findById(user.sellerId).select('approved').lean();
  if (!seller) return { status: 'no-seller' };
  if (!seller.approved) return { status: 'not-approved' };

  const [contacts, orders] = await Promise.all([
    getContactStats(user.sellerId),
    Order.find({ sellerId: user.sellerId })
      .select('status createdAt lineItems history')
      .lean(),
  ]);

  return {
    status: 'ok',
    sellerId: user.sellerId.toString(),
    contacts,
    orders: orders.length > 0 ? buildSellerPanelStats(orders) : null,
  };
}
