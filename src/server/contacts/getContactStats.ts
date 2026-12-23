import type { Types } from 'mongoose';

import { contactWindows } from '@/lib/contact-windows';
import { ContactIntent } from '@/utils/models/contactIntentSchema';
import { Product } from '@/utils/models/productSchema';

const TOP_PRODUCTS = 5;

export type ContactStats = {
  thisWeek: number;
  lastWeek: number;
  last30Days: number;
  topProducts: { id: string; name: string; contacts: number }[];
};

/**
 * T-144: how many times "contact by WhatsApp" was tapped for one store. The
 * caller connects, and resolves `sellerId` from the session.
 */
export async function getContactStats(
  sellerId: Types.ObjectId,
  now = new Date()
): Promise<ContactStats> {
  const from = contactWindows(now);

  const [thisWeek, lastWeek, last30Days, topProducts] = await Promise.all([
    ContactIntent.countDocuments({ sellerId, createdAt: { $gte: from.thisWeek } }),
    ContactIntent.countDocuments({
      sellerId,
      createdAt: { $gte: from.lastWeek, $lt: from.thisWeek },
    }),
    ContactIntent.countDocuments({ sellerId, createdAt: { $gte: from.last30Days } }),
    ContactIntent.aggregate<ContactStats['topProducts'][number]>([
      {
        $match: {
          sellerId,
          createdAt: { $gte: from.last30Days },
          productId: { $exists: true },
        },
      },
      { $group: { _id: '$productId', contacts: { $sum: 1 } } },
      {
        $lookup: {
          from: Product.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'product',
        },
      },
      // Drops a product deleted since: it has no name left to show.
      { $unwind: '$product' },
      { $sort: { contacts: -1, 'product.name': 1 } },
      { $limit: TOP_PRODUCTS },
      { $project: { _id: 0, id: { $toString: '$_id' }, name: '$product.name', contacts: 1 } },
    ]),
  ]);

  return { thisWeek, lastWeek, last30Days, topProducts };
}
