import { PUBLIC_SELLER_FIELDS } from '@/lib/public-visibility';
import { sellerIdSchema } from '@/lib/validators/seller';
import { asJson, PAGE_READ_TIMEOUT_MS, perRequest, withTimeout } from '@/server/pageRead';
import { toPublicStore } from '@/server/sellers/publicStore';
import { connectDB } from '@/utils/connectDB';
import { getSchedulesBySeller } from '@/utils/lib/schedules';
import { Seller } from '@/utils/models/sellerSchema';

/**
 * One seller with its schedules, as GET /api/sellers/[id] answers it, or null.
 * The caller connects and validates the id first.
 *
 * T-170: a pending seller is returned too, because the admin reviews it on its
 * public page. T-136: only PUBLIC_SELLER_FIELDS and what is computed from the
 * two private dates (T-218), never the whole document.
 */
export async function getPublicSeller(id: string) {
  // Not lean: an old document relies on the schema's defaults (T-136).
  const seller = await Seller.findById(id).select([
    ...PUBLIC_SELLER_FIELDS,
    'availabilityOverrideUntil',
    'closedUntil',
  ]);
  if (!seller) return null;

  const schedules = (await getSchedulesBySeller([seller._id])).get(seller._id.toString()) ?? [];

  return toPublicStore(seller.toObject(), schedules, new Date());
}

type PublicSeller = NonNullable<Awaited<ReturnType<typeof getPublicSeller>>>;

/**
 * T-31b: the same answer for the seller page. Null means 404, a malformed id
 * included. Rejects when the read fails or is slow, which shows the error page.
 */
export const getSellerForPage = perRequest<PublicSeller | null>(async id => {
  const parsedId = sellerIdSchema.safeParse(id);
  if (!parsedId.success) return null;

  const read = connectDB().then(() => getPublicSeller(parsedId.data));
  return asJson(await withTimeout(read, PAGE_READ_TIMEOUT_MS, 'seller page'));
});
