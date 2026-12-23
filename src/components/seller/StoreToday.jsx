'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { TONES } from '@/components/availability/AvailabilityBadge';
import SwitchError from '@/components/availability/SwitchError';
import LoadError from '@/components/general/LoadError';
import SubmitButton from '@/components/general/SubmitButton';
import { useSeller } from '@/context/SellerContext';
import { localizedHref } from '@/i18n/routing';
import { logger } from '@/lib/logger';
import {
  bogotaClock,
  formatOpeningTime,
  isStoreOpen,
  openUntil,
  storeAvailability,
} from '@/lib/store-availability';
import { getSchedules } from '@/services/scheduleService';
import { updateSeller } from '@/services/sellerService';
import { DAY_KEYS, daysES } from '@/utils/resources/days';

/** The section of EditSellerForm with "Abrir 1h / 2h / 4h". */
export const OPENING_SECTION_ID = 'apertura-extraordinaria';

/**
 * T-218: what buyers see of the seller's store right now, computed here with the
 * same rule as their badges, and the request that closes it for today or
 * reopens it. A hook, so the screen around StoreToday can follow it.
 */
export function useStoreToday() {
  const { seller, setSeller } = useSeller();
  const sellerId = seller?._id;
  const [slots, setSlots] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  // A screen left open has to notice that the store opened or closed.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!sellerId) return;
    let stale = false;
    getSchedules(sellerId)
      .then(({ schedules }) => {
        if (stale) return;
        // The API answers Spanish day names; the rule reads numbers.
        setSlots(schedules.map(slot => ({ ...slot, day: daysES.indexOf(slot.day) + 1 })));
      })
      .catch(error => {
        if (stale) return;
        logger.error('Error loading the schedule:', error);
        setLoadFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [sellerId, attempt]);

  const status = storeAvailability(slots ?? [], now, seller || {});
  // Without the schedule, only what the seller's own dates say is certain.
  const known = Boolean(slots) || status.closedToday || status.state === 'available';

  const setClosedForToday = async closedForToday => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const { seller: saved } = await updateSeller(sellerId, { closedForToday });
      setNow(new Date());
      setSeller(prev => ({
        ...prev,
        closedUntil: saved.closedUntil,
        availabilityOverrideUntil: saved.availabilityOverrideUntil,
      }));
    } catch (error) {
      logger.error('Error closing or reopening the store:', error);
      setFailed(true);
    }
    setSaving(false);
  };

  return {
    status: known ? status : null,
    until: slots ? openUntil(slots, now, seller || {}) : null,
    // Reopening would leave it closed: the schedule has no slot now.
    outsideHours: Boolean(slots?.length) && !isStoreOpen(slots, now),
    loadFailed,
    retry: () => {
      setLoadFailed(false);
      setAttempt(current => current + 1);
    },
    saving,
    failed,
    setClosedForToday,
  };
}

/** `store` is useStoreToday()'s; `disabled` while the screen saves another opening. */
export default function StoreToday({ store, disabled = false }) {
  const t = useTranslations('StoreToday');
  const tDays = useTranslations('AvailabilityBadge.days');
  const locale = useLocale();
  const { status, until, outsideHours } = store;
  const closedToday = Boolean(status?.closedToday);

  const label = () => {
    if (!status) return t('loading');
    if (closedToday) return t('closedToday');
    if (status.state === 'no-schedule') return t('noSchedule');
    if (status.state === 'closed') {
      const { day, startTime } = status.nextOpening;
      return t('closed', { day: tDays(DAY_KEYS[day - 1]), ...formatOpeningTime(startTime) });
    }
    return until ? t('openUntil', formatOpeningTime(bogotaClock(until).time)) : t('open');
  };

  const openingLink = chunks => (
    <Link
      href={`${localizedHref('/antojos/sellers/profile/edit', locale)}#${OPENING_SECTION_ID}`}
      className='link'
    >
      {chunks}
    </Link>
  );

  return (
    <div className='flex flex-col gap-2'>
      <div className='flex justify-between items-center gap-4'>
        <div className='flex flex-col items-start gap-1'>
          <h3 className='font-semibold'>{t('heading')}</h3>
          {(status || !store.loadFailed) && (
            <p
              role='status'
              className={`rounded-md px-2 py-0.5 text-sm font-semibold ${
                TONES[status?.state ?? 'no-schedule']
              }`}
            >
              {label()}
            </p>
          )}
        </div>
        <SubmitButton
          type='button'
          className='btn-secondary btn-sm shrink-0'
          onClick={() => store.setClosedForToday(!closedToday)}
          busy={store.saving}
          disabled={disabled}
        >
          {t(closedToday ? 'reopen' : 'close')}
        </SubmitButton>
      </div>
      <p className='text-xs text-gray-500 dark:text-base-content/70'>
        {t(closedToday ? 'closedTodayHint' : 'closeHint')}
      </p>
      {outsideHours && status?.state === 'closed' && (
        <p className='text-xs'>
          {t.rich(closedToday ? 'reopenOutsideHours' : 'openOutsideHours', {
            opening: openingLink,
          })}
        </p>
      )}
      {store.failed && <SwitchError>{t(closedToday ? 'reopenError' : 'closeError')}</SwitchError>}
      {store.loadFailed && <LoadError message={t('loadError')} onRetry={store.retry} />}
    </div>
  );
}
