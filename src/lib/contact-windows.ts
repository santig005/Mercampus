import { BOGOTA_OFFSET_HOURS } from '@/lib/store-availability';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * T-144: when each period of the seller's panel starts, in Bogotá time. The week
 * starts on Monday, and `last30Days` includes today.
 */
export function contactWindows(now: Date) {
  // Shifted, the UTC fields read as Bogotá's clock (no daylight saving).
  const bogota = new Date(now.getTime() - BOGOTA_OFFSET_HOURS * HOUR);
  const today =
    Date.UTC(bogota.getUTCFullYear(), bogota.getUTCMonth(), bogota.getUTCDate()) +
    BOGOTA_OFFSET_HOURS * HOUR;
  const monday = today - ((bogota.getUTCDay() + 6) % 7) * DAY;

  return {
    thisWeek: new Date(monday),
    lastWeek: new Date(monday - 7 * DAY),
    last30Days: new Date(today - 29 * DAY),
  };
}
