import { toPublicSeller } from '@/lib/public-visibility';
import { storeAvailability } from '@/lib/store-availability';
import { publicSchedules, type LeanSchedule } from '@/utils/lib/schedules';
import type { SellerDoc } from '@/utils/models/sellerSchema';

/**
 * T-218: a seller as the public routes answer it, with the badge its products
 * have. Computed before trimming, because it reads two private dates.
 */
export function toPublicStore(seller: SellerDoc, schedules: LeanSchedule[], now: Date) {
  return {
    ...toPublicSeller(seller),
    schedules: publicSchedules(schedules),
    availabilityStatus: storeAvailability(schedules, now, seller),
  };
}
