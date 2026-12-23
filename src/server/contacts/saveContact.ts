import { auth } from '@clerk/nextjs/server';

import { publicSellerFilter } from '@/lib/public-visibility';
import type { Contact } from '@/lib/validators/contact';
import { connectDB } from '@/utils/connectDB';
import { ContactIntent } from '@/utils/models/contactIntentSchema';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { User } from '@/utils/models/userSchema';

/** Whether the session, if there is one, belongs to this store's owner. */
async function isOwnStore(sellerId: string): Promise<boolean> {
  const { userId: clerkId } = await auth();
  if (!clerkId) return false;

  const user = await User.findOne({ clerkId }).select('sellerId').lean();
  return user?.sellerId?.toString() === sellerId;
}

/**
 * T-144: saves one tap, or nothing when the product or the store is not one the
 * public can see, or when the owner tapped their own link. The session is read
 * for that comparison only and never reaches the document.
 */
export async function saveContact(contact: Contact): Promise<void> {
  await connectDB();

  const productId = 'productId' in contact ? contact.productId : undefined;
  const sellerId =
    'productId' in contact
      ? (await Product.findById(contact.productId).select('sellerId').lean())?.sellerId
      : contact.sellerId;
  if (!sellerId) return;

  const seller = await Seller.exists({ _id: sellerId, ...publicSellerFilter() });
  if (!seller || (await isOwnStore(seller._id.toString()))) return;

  await ContactIntent.create({ sellerId: seller._id, productId, place: contact.place });
}
