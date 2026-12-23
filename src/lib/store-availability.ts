// T-122: what a buyer is told about whether they can get a product right now.
//
// There are two availabilities and the card used to show only one of them:
// `Product.availability` is the seller's manual per-product switch, and "is the
// store open" comes from the seller's Schedule. Measured on 2026-09-14, 75 of
// 95 visible products said "Disponible" while their store was closed.
//
// This is the single definition of "open". The T-14 cron (api/sellers/
// availability) writes isStoreOpen() to `Seller.availability`; products and
// stores are labelled with storeAvailability(). T-123's filter is the same rule
// as a Mongo query, in src/server/products/availableSellers.ts: change one and
// the other has to follow, or the filter and the badge disagree
// (tests/store-hours-cases.js runs both).
//
// Computed from the schedules at read time rather than read from
// `Seller.availability`: that field is only as fresh as the last cron run (a
// GitHub Actions schedule, every 10-20 minutes as measured on 2026-09-14), and
// "abre mar 6:38" needs the schedules anyway.
//
// Two private dates on the seller change what the schedule says while they are
// in the future, and mean nothing once past or missing:
// - `closedUntil` (T-218): closed, whatever else is true.
// - `availabilityOverrideUntil` (T-83): open outside the schedule.
// Writing one clears the other (openingChange()), so the seller's last action
// wins.

export type ScheduleSlot = {
  day: number; // 1 = Monday ... 7 = Sunday, as stored
  startTime: string; // 'HH:MM', 24h, Bogotá time
  endTime: string;
};

export type BogotaClock = { day: number; time: string };

/** The seller's two dates. Both private: see src/lib/public-visibility.ts. */
export type StoreDates = {
  availabilityOverrideUntil?: Date | string | null;
  closedUntil?: Date | string | null;
};

export type NextOpening = { day: number; startTime: string };

export type AvailabilityStatus =
  | { state: 'available' }
  // `closedToday`: the seller closed it (T-218), so `nextOpening` can be a week
  // away on this same weekday, or unknown without a schedule.
  | { state: 'closed'; nextOpening: NextOpening | null; closedToday?: true }
  // The seller has no schedule at all, so "closed" would be a guess. 9 of 36
  // visible sellers on 2026-09-14. The human's call: a neutral label, not
  // "Cerrado".
  | { state: 'no-schedule' }
  | { state: 'off' };

// Colombia has no daylight saving, so a fixed offset is enough. "Now" in the
// runtime's timezone (UTC on Vercel) would not match the local time the seller
// typed into their schedule. Exported so other read-only aggregations that
// need to bucket a UTC timestamp into Bogotá local time (T-44's seller panel)
// reuse the same constant instead of re-typing the magic number.
export const BOGOTA_OFFSET_HOURS = 5;

export function bogotaClock(now: Date): BogotaClock {
  const bogota = new Date(now.getTime() - BOGOTA_OFFSET_HOURS * 60 * 60 * 1000);
  const utcDay = bogota.getUTCDay();
  return {
    day: utcDay === 0 ? 7 : utcDay,
    time: bogota.toISOString().slice(11, 16),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BOGOTA_OFFSET_MS = BOGOTA_OFFSET_HOURS * 60 * 60 * 1000;

const startOfBogotaDay = (now: Date): number =>
  Math.floor((now.getTime() - BOGOTA_OFFSET_MS) / DAY_MS) * DAY_MS + BOGOTA_OFFSET_MS;

/** The midnight that ends `now`'s day in Bogotá: how long "Cerrar por hoy" lasts. */
export const endOfBogotaDay = (now: Date): Date => new Date(startOfBogotaDay(now) + DAY_MS);

// Schedules saved before the Zod validator could carry day: 0 (see
// api/schedules/route.js). They can never match, so they don't count as a
// schedule either.
const validSlots = (schedules: ScheduleSlot[]) =>
  schedules.filter(slot => Number.isInteger(slot.day) && slot.day >= 1 && slot.day <= 7);

// Both ends inclusive, exactly what the cron has always done. A slot that
// crosses midnight (endTime < startTime) never matches, as before.
//
// T-83: `overrideActive` short-circuits the schedule check entirely - a
// seller with an active override is open no matter what Schedule says.
// Defaults to `false` so every pre-T-83 caller (and every existing test)
// keeps behaving exactly as before without passing a third argument.
export function isOpenAt(
  schedules: ScheduleSlot[],
  clock: BogotaClock,
  overrideActive = false
): boolean {
  return (
    overrideActive ||
    validSlots(schedules).some(
      slot =>
        slot.day === clock.day &&
        slot.startTime <= clock.time &&
        slot.endTime >= clock.time
    )
  );
}

// T-83: turns `Seller.availabilityOverrideUntil` into the boolean isOpenAt()
// wants. A missing/null value (every seller before this field existed, and
// every seller who never used it) is "no override" - not an error - so this
// is a plain falsy check, not a `$ne`-style Mongo filter: there is no query
// here, just a value already read off a document.
export function isOverrideActive(
  overrideUntil: Date | string | null | undefined,
  now: Date
): boolean {
  if (!overrideUntil) {
    return false;
  }
  return new Date(overrideUntil).getTime() > now.getTime();
}

// The next slot that starts after `clock`, looking a full week ahead: the same
// day next week counts, so a seller open only on Mondays, asked on a Monday
// after closing, opens "lun" again.
export function nextOpening(
  schedules: ScheduleSlot[],
  clock: BogotaClock
): NextOpening | null {
  const slots = validSlots(schedules);

  for (let offset = 0; offset <= 7; offset++) {
    const day = ((clock.day - 1 + offset) % 7) + 1;
    const starts = slots
      .filter(slot => slot.day === day)
      .map(slot => slot.startTime)
      .filter(start => (offset === 0 ? start > clock.time : true))
      .filter(start => (offset === 7 ? start <= clock.time : true))
      .sort();

    if (starts.length > 0) {
      return { day, startTime: starts[0] };
    }
  }

  return null;
}

// Same reading of a date as the override's: missing or past means nothing.
const isClosedBySeller = (store: StoreDates, now: Date) =>
  isOverrideActive(store.closedUntil, now);

export function isStoreOpen(
  schedules: ScheduleSlot[],
  now: Date,
  store: StoreDates = {}
): boolean {
  return (
    !isClosedBySeller(store, now) &&
    isOpenAt(
      schedules,
      bogotaClock(now),
      isOverrideActive(store.availabilityOverrideUntil, now)
    )
  );
}

/** What a buyer is told about a store: its badge, and that of its products. */
export function storeAvailability(
  schedules: ScheduleSlot[],
  now: Date = new Date(),
  store: StoreDates = {}
): AvailabilityStatus {
  if (store.closedUntil && isClosedBySeller(store, now)) {
    // Counted from the moment the closing ends, which can be inside a slot.
    const reopens = bogotaClock(new Date(store.closedUntil));
    return {
      state: 'closed',
      closedToday: true,
      nextOpening: isOpenAt(schedules, reopens)
        ? { day: reopens.day, startTime: reopens.time }
        : nextOpening(schedules, reopens),
    };
  }

  if (isStoreOpen(schedules, now, store)) {
    return { state: 'available' };
  }

  const next = nextOpening(schedules, bogotaClock(now));
  return next ? { state: 'closed', nextOpening: next } : { state: 'no-schedule' };
}

export function productAvailability(
  productOn: unknown,
  schedules: ScheduleSlot[],
  now: Date = new Date(),
  store: StoreDates = {}
): AvailabilityStatus {
  // The seller's switch wins: a product they turned off is not coming back
  // when the store opens, override or not.
  return productOn ? storeAvailability(schedules, now, store) : { state: 'off' };
}

/** When an open store stops being open, or null if it is not open. */
export function openUntil(
  schedules: ScheduleSlot[],
  now: Date,
  store: StoreDates = {}
): Date | null {
  if (!isStoreOpen(schedules, now, store)) return null;

  // Today's and tomorrow's slots as instants: an opening can cross midnight.
  const today = startOfBogotaDay(now);
  const instant = (dayStart: number, time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return dayStart + (hours * 60 + minutes) * 60 * 1000;
  };
  const slots = [today, today + DAY_MS]
    .flatMap(dayStart =>
      validSlots(schedules)
        .filter(slot => slot.day === bogotaClock(new Date(dayStart)).day)
        .map(slot => ({
          start: instant(dayStart, slot.startTime),
          end: instant(dayStart, slot.endTime),
        }))
    )
    .sort((a, b) => a.start - b.start);

  let end = now.getTime();
  if (store.availabilityOverrideUntil) {
    end = Math.max(end, new Date(store.availabilityOverrideUntil).getTime());
  }
  for (const slot of slots) {
    if (slot.start <= end) end = Math.max(end, slot.end);
  }
  return new Date(end);
}

/**
 * T-218: what to save when a seller closes for today, reopens, or opens outside
 * the schedule. A null or past opening is not one, so it does not reopen a store
 * closed for today.
 */
export function openingChange(
  asked: { closedForToday?: boolean; availabilityOverrideUntil?: string | null },
  now: Date
): StoreDates {
  if (asked.closedForToday) {
    return { closedUntil: endOfBogotaDay(now), availabilityOverrideUntil: null };
  }
  const opens = isOverrideActive(asked.availabilityOverrideUntil, now);
  return {
    ...(asked.availabilityOverrideUntil !== undefined && {
      availabilityOverrideUntil: asked.availabilityOverrideUntil,
    }),
    ...((opens || asked.closedForToday === false) && { closedUntil: null }),
  };
}

// T-81 (seller profile zone): this used to be `availabilityLabel(status)`,
// returning a hardcoded Spanish string ("Disponible", "Cerrado ahora · abre
// mar 6:38", ...) - the human's wording from T-122/2026-09-14, but fixed to
// one language with no next-intl involved, because AvailabilityBadge (its
// only caller) predates this zone's migration. Now that AvailabilityBadge
// renders through next-intl, the language-specific strings moved into
// messages/{es,en}.json under the `AvailabilityBadge` namespace, and this
// file keeps only the pure, locale-agnostic part: turning `nextOpening`'s
// 24h `startTime` into the `{ hour, minute }` pair the component interpolates
// into its translated template. `hour` drops the leading zero (Number()),
// `minute` keeps it (stays a string) - same behaviour as the deleted
// function's template literal, still covered by
// tests/unit/store-availability.test.js.
export function formatOpeningTime(startTime: string): { hour: number; minute: string } {
  const [hours, minutes] = startTime.split(':');
  return { hour: Number(hours), minute: minutes };
}
