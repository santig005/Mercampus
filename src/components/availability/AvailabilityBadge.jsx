'use client';
import React from 'react';
import { useTranslations } from 'next-intl';
import { formatOpeningTime } from '@/lib/store-availability';
import { DAY_KEYS } from '@/utils/resources/days';

// T-122: the product routes send `availabilityStatus` (see
// src/lib/store-availability.ts) and product badges pass it as `status`. Since
// T-218 so do a store's; only /admin/sellers still passes the plain
// `availability` boolean, which keeps its two states.
//
// T-192: green and red are the pairs of the availability filter (T-128, see
// main.css). The old ones measured 1.9:1 (green, light) and 2.7:1 (red, dark).
export const TONES = {
  available: 'bg-[#DCEEDF] text-[#1F6B3A] dark:bg-[#23372A] dark:text-[#8FD8A6]',
  off: 'bg-[#F7DFDB] text-[#9A3B2A] dark:bg-[#3A2620] dark:text-[#E8A28F]',
  closed: 'bg-[#ff950b]/15 text-[#c96f00] dark:text-[#ffa733]',
  'no-schedule': 'bg-base-content/10 text-base-content/70',
};

// T-212: `size='md'` is the product card's. Its "closed" text is darker, because
// the one above measures 3.2:1 in light mode.
const SIZES = {
  sm: { text: 'text-[10px]', tones: TONES },
  md: {
    text: 'text-xs',
    tones: { ...TONES, closed: 'bg-[#ff950b]/15 text-[#9A5300] dark:text-[#ffa733]' },
  },
};

// T-81 (seller profile zone): the four labels used to come from
// `availabilityLabel()` in src/lib/store-availability.ts, hardcoded to
// Spanish - flagged as a gap by the product detail zone's own PR (rule 9),
// since this badge renders on both the (already migrated) product page and
// this (now migrated) seller profile. The wording itself is unchanged, just
// moved into messages/{es,en}.json under this component's own namespace, so
// /en/antojos/sellers/<id> and /en/antojos/<id> both read English here.
const AvailabilityBadge = ({ availability, status, size = 'sm' }) => {
  const { text, tones } = SIZES[size];
  const t = useTranslations('AvailabilityBadge');
  const resolved = status ?? { state: availability ? 'available' : 'off' };

  const label = () => {
    switch (resolved.state) {
      case 'available':
        return t('available');
      case 'off':
        return t('off');
      case 'no-schedule':
        return t('noSchedule');
      case 'closed': {
        // T-218: "por hoy", because the next opening can be a week away on this
        // same weekday, and "ahora · abre mié" would read as today.
        if (!resolved.nextOpening) return t('closedToday');
        const { day, startTime } = resolved.nextOpening;
        const { hour, minute } = formatOpeningTime(startTime);
        return t(resolved.closedToday ? 'closedTodayOpens' : 'closed', { day: t(`days.${DAY_KEYS[day - 1]}`), hour, minute });
      }
    }
  };

  return (
    <div className='flex items-center space-x-2'>
      <span
        className={`inline-flex items-center justify-center min-w-20 h-[20px] px-2 rounded-md ${text} font-semibold whitespace-nowrap transition-colors ${
          tones[resolved.state]
        }`}
      >
        {label()}
      </span>
    </div>
  );
};

export default AvailabilityBadge;
