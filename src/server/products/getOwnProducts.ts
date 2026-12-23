import { productAvailability } from '@/lib/store-availability';
import { AppError } from '@/utils/lib/errors';
import { getAuthenticatedUser } from '@/utils/lib/auth';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

/**
 * Every product of the seller in the current session, for their own edit
 * screen (/antojos/sellers/products/edit).
 *
 * T-166: that screen used to read the public `GET /api/products/seller/[id]`,
 * which is why the public route could not hide unapproved or paused sellers.
 * Same rules as getProductForEdit (T-97): the seller comes from the session
 * and never from anything the client sent, and there is deliberately no
 * `approved`/`paused` filter - what a seller may edit and what the public may
 * see are different questions.
 *
 * Throws AppError: 401 without a session, 403 without a seller profile.
 */
export async function getOwnProducts() {
  const { sellerId } = await getAuthenticatedUser();
  if (!sellerId) {
    throw new AppError('No eres vendedor registrado.', 403);
  }

  const [products, seller, schedulesBySeller] = await Promise.all([
    Product.find({ sellerId }).lean(),
    Seller.findById(sellerId).select('availabilityOverrideUntil').lean(),
    getSchedulesBySeller([sellerId]),
  ]);

  const schedules = schedulesBySeller.get(sellerId.toString()) ?? [];
  const now = new Date();

  // `availabilityStatus` for the card's badge, the same definition buyers see.
  // Neither the seller nor the schedules are sent: the screen reads the seller
  // from SellerContext and does not show a timetable.
  // `statusWhenOn` is what the badge says while the product's switch is on, so
  // the screen can follow the switch without knowing the schedules (T-192).
  const statusFor = (productOn: unknown) =>
    productAvailability(productOn, schedules, now, seller?.availabilityOverrideUntil);

  return products.map(product => ({
    ...product,
    availabilityStatus: statusFor(product.availability),
    statusWhenOn: statusFor(true),
  }));
}
