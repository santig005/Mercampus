'use client';
import { logger } from '@/lib/logger';
import 'daisyui';
import { daysOfWeekES } from '@/utils/resources/days';
import { getSchedules } from '@/services/scheduleService';
import React, { useEffect, useId, useState } from 'react';
import { useSeller } from '@/context/SellerContext';
import { useCheckSeller } from '@/context/SellerContext';
import Loading from '../general/Loading';
import FormAlert from '@/components/general/FormAlert';
import SubmitButton from '@/components/general/SubmitButton';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';

// T-81 (seller profile/schedule zone): `schedule.day` is stored (and this
// screen's own <select> reads/writes) the Spanish day *name* from
// `daysOfWeekES` - the same shape the seller profile zone's PR flagged as a
// real, deliberately unfixed seam (TableSchema receiving `daysES[day - 1]`
// from the server). Translating that properly means the day picker itself
// storing/reading a locale-agnostic value (see DAY_KEYS in
// src/utils/resources/days.js) and every consumer of Schedule.day - this
// screen, the two API routes, TableSchema, SellerModal, ProductModal -
// agreeing on the new shape. Out of scope here for the same reason it was
// out of scope there: it changes a response/storage shape read by more than
// this screen. The day names in the picker below stay Spanish in both
// locales; everything else on this screen is translated.

// Why this row cannot be saved, or null: the field to blame and the message.
const rowProblem = ({ day, startTime, endTime }) => {
  if (!day) return { field: 'day', key: 'errorSelectDay' };
  if (!startTime || !endTime) {
    return { field: startTime ? 'endTime' : 'startTime', key: 'errorBothTimes' };
  }
  const [startHour, startMinutes] = startTime.split(':').map(Number);
  const [endHour, endMinutes] = endTime.split(':').map(Number);
  if (startHour < 6) return { field: 'startTime', key: 'errorStartTime' };
  if (endHour > 21 || (endHour === 21 && endMinutes > 0)) {
    return { field: 'endTime', key: 'errorEndTime' };
  }
  if (endHour < startHour || (endHour === startHour && endMinutes <= startMinutes)) {
    return { field: 'endTime', key: 'errorEndAfterStart' };
  }
  return null;
};

// The API answers `schedules.2.endTime`. For a day it cannot match, its message
// is the validator's own list of values, so the form's is used instead.
const rowProblemsFrom = fields =>
  (Array.isArray(fields) ? fields : []).flatMap(({ field: path, message }) => {
    const [, index, field] = path.match(/^schedules\.(\d+)\.(day|startTime|endTime)$/) ?? [];
    if (!field) return [];
    return [
      { index: Number(index), field, ...(field === 'day' ? { key: 'errorSelectDay' } : { message }) },
    ];
  });

const Schedule = () => {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('Schedule');
  const [schedules, setSchedules] = useState([
    { day: '', startTime: '', endTime: '' },
  ]);
  const [errorBanner, setErrorBanner] = useState(null);
  const [rowErrors, setRowErrors] = useState([]);
  // The row errors of the last failed save, to take the seller to the first.
  const [failedRows, setFailedRows] = useState(null);
  const id = useId();
  const controlId = (index, field) => `${id}-${index}-${field}`;
  const [saving, setSaving] = useState(false);
  const [isLoadingSchedules, setIsLoadingSchedules] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Get seller data and loading state from the context
  const { seller, loading: sellerLoading } = useSeller();
  const { checkedSeller } = useCheckSeller(
    'sellerApproved',
    '/antojos/sellers/approving'
  );

  // Once the seller context is done loading, check if we have a valid seller
  useEffect(() => {
    if (!sellerLoading) {
      const fetchSchedules = async () => {
        if (!seller) return;
        try {
          const response = await getSchedules(seller._id);
          const mappedSchedules = response.schedules.map(schedule => ({
            day: schedule.day,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
          }));
          setSchedules(mappedSchedules);
        } catch (error) {
          logger.error('Error fetching schedules:', error);
          setLoadFailed(true);
        } finally {
          setIsLoadingSchedules(false);
        }
      };
      fetchSchedules();
    }
  }, [seller, sellerLoading, router, loadAttempt]);

  useEffect(() => {
    if (!failedRows) return;
    const { index, field } = failedRows[0];
    const control = document.getElementById(`${id}-${index}-${field}`);
    control?.focus({ preventScroll: true });
    // The whole row: focus alone leaves the message, below it, off the screen.
    control?.closest('[role=group]').scrollIntoView?.({ block: 'center' });
  }, [failedRows, id]);

  if (!checkedSeller || isLoadingSchedules) return <Loading />;

  // A new object each time: that is what makes FormAlert scroll into view again.
  const showBanner = message => setErrorBanner({ message, fields: [] });
  const showRowErrors = errors => {
    showBanner(t('errorCheckRows'));
    setRowErrors(errors);
    setFailedRows(errors);
  };

  const handleRetryLoad = () => {
    setLoadFailed(false);
    setIsLoadingSchedules(true);
    setLoadAttempt(attempt => attempt + 1);
  };

  const handleAddSchedule = () => {
    setSchedules([
      ...schedules,
      { day: '', startTime: '', endTime: '' },
    ]);
  };

  const handleScheduleChange = (index, field, value) => {
    const updatedSchedules = schedules.map((schedule, i) =>
      i === index ? { ...schedule, [field]: value } : schedule
    );
    setSchedules(updatedSchedules);
    setErrorBanner(null); // Reset error banner on change
    setRowErrors(errors => errors.filter(error => error.index !== index));
  };

  const handleRemoveSchedule = index => {
    const updatedSchedules = schedules.filter((_, i) => i !== index);
    setSchedules(updatedSchedules);
    setErrorBanner(null);
    setRowErrors(errors =>
      errors
        .filter(error => error.index !== index)
        .map(error => (error.index > index ? { ...error, index: error.index - 1 } : error))
    );
  };

  const handlePrintSchedules = async () => {
    if (saving) return;
    const payload = {
      sellerId: seller._id,
      schedules: schedules,
    };
    const problems = schedules.flatMap((schedule, index) => {
      const problem = rowProblem(schedule);
      return problem ? [{ index, ...problem }] : [];
    });
    if (problems.length > 0) {
      showRowErrors(problems);
    } else {
      setErrorBanner(null); // Clear error banner if validation passes
      setRowErrors([]);
      setSaving(true);
      try {
        const response = await fetch('/api/schedules', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        if (response.ok) {
          logger.debug('Schedules printed successfully');
          // T-81: this screen has no [locale] segment of its own, but on an
          // English page a bare push('/antojos') would land on the Spanish
          // URL while the root layout - frozen across client-side
          // navigation - keeps rendering English (see src/i18n/routing.ts).
          router.push(localizedHref('/antojos', locale));
          // Stays busy: the form is still on screen while the next page loads.
          return;
        } else {
          const errorData = await response.json();
          logger.error('Error saving schedules:', errorData.message);
          const rejectedRows = rowProblemsFrom(errorData.fields);
          if (rejectedRows.length > 0) showRowErrors(rejectedRows);
          else showBanner(errorData.fields?.[0]?.message ?? errorData.message);
        }
      } catch (error) {
        logger.error('Error making the request:', error);
        showBanner(t('connectionError'));
      }
      setSaving(false);
    }
  };

  const errorOf = (index, field) =>
    rowErrors.find(error => error.index === index && error.field === field);
  const describe = (index, field) => {
    const wrong = Boolean(errorOf(index, field));
    return {
      id: controlId(index, field),
      'aria-invalid': wrong || undefined,
      'aria-describedby': wrong ? `${controlId(index, field)}-error` : undefined,
    };
  };
  const messageOf = ({ index, field, key, message }) =>
    key
      ? t(key, { index: index + 1 })
      : t('errorRow', { index: index + 1, field: t(`${field}Label`), message });

  return (
    <div className='flex flex-col h-dvh relative'>
      <div
        id='register-bg'
        className={`h-1/4 bg-[#393939] flex flex-col justify-center items-center sticky top-0 left-0 overflow-hidden`}
      >
        {/* <Link href='/' className='btn btn-circle absolute top-4 left-4'>
            <TbChevronLeft className='icon' />
          </Link> */}
        <h2 className='text-2xl font-semibold text-white'>{t('heading')}</h2>
        <p className='text-white text-center'>
          {t('subtitle')}
        </p>
      </div>

      <div className='h-3/4 bg-[#393939]'>
        <div className='bg-base-100 text-base-content rounded-t-3xl min-h-dvh h-max w-full absolute px-6 pt-6 pb-16'>
          <div className='p-6'>
            <h1 className='text-xl font-bold mb-4'>{t('yourSchedulesHeading')}</h1>
            {/* T-196: saving replaces the whole schedule, so an editor that
                could not load it must not offer to save. */}
            {loadFailed ? (
              <div role='alert' className='flex flex-col items-start gap-4'>
                <p>{t('loadError')}</p>
                <button className='btn btn-primary' onClick={handleRetryLoad}>
                  {t('retryButton')}
                </button>
              </div>
            ) : (
              <>
                <h2>{t('intro')}</h2>
                <p className='mt-4 font-semibold'>{t('keepInMind')}</p>
                <ul className='list-decimal mb-4'>
                  <li>
                    {t('tip1Before')}{' '}
                    <span className='text-white bg-gray-800 rounded-md p-1 text-nowrap'>
                      6:00 am
                    </span>{' '}
                    {t('tip1Between')}{' '}
                    <span className='text-white bg-gray-800 rounded-md p-1 text-nowrap'>
                      9:00 pm
                    </span>{' '}
                    {t('tip1After')}
                  </li>
                  <li>{t('tip2')}</li>
                </ul>
                {errorBanner && (
                  <FormAlert message={errorBanner.message} fields={errorBanner.fields} />
                )}
                {schedules.map((schedule, index) => (
                  <div
                    key={index}
                    role='group'
                    aria-label={t('rowLabel', { index: index + 1 })}
                    className='mb-4'
                  >
                    <div className='flex flex-col md:flex-row md:flex-wrap items-center gap-2'>
                      <div className='flex gap-2 w-full md:w-auto'>
                        <select
                          {...describe(index, 'day')}
                          aria-label={t('dayLabel')}
                          className='select select-bordered w-full md:w-40'
                          value=''
                          onChange={e =>
                            handleScheduleChange(index, 'day', e.target.value)
                          }
                        >
                          <option value=''>{schedule.day || ''}</option>
                          {daysOfWeekES.map(day => (
                            <option key={day.id} value={day.name}>
                              {day.name}
                            </option>
                          ))}
                        </select>
                        <button
                          className='btn btn-danger ml-2'
                          onClick={() => handleRemoveSchedule(index)}
                        >
                          {t('removeButton')}
                        </button>
                      </div>
                      <div className='flex flex-col md:flex-row md:items-center gap-2 w-full md:w-auto'>
                        <div className='flex items-center gap-2'>
                          <label
                            className='text-sm font-medium text-gray-600 dark:text-base-content/70'
                            htmlFor={controlId(index, 'startTime')}
                          >
                            {t('startTimeLabel')}
                          </label>
                          <input
                            {...describe(index, 'startTime')}
                            type='time'
                            className='input input-bordered w-full md:w-40'
                            value={schedule.startTime}
                            onChange={e =>
                              handleScheduleChange(index, 'startTime', e.target.value)
                            }
                          />
                        </div>
                        <div className='flex items-center gap-2'>
                          <label
                            className='text-sm font-medium text-gray-600 dark:text-base-content/70'
                            htmlFor={controlId(index, 'endTime')}
                          >
                            {t('endTimeLabel')}
                          </label>
                          <input
                            {...describe(index, 'endTime')}
                            type='time'
                            className='input input-bordered w-full md:w-40'
                            value={schedule.endTime}
                            onChange={e =>
                              handleScheduleChange(index, 'endTime', e.target.value)
                            }
                          />
                        </div>
                      </div>
                    </div>
                    {['day', 'startTime', 'endTime'].map(field => {
                      const error = errorOf(index, field);
                      return (
                        error && (
                          <p
                            key={field}
                            id={`${controlId(index, field)}-error`}
                            className='mt-1 text-sm text-[#9A3B2A] dark:text-[#E8A28F]'
                          >
                            {messageOf(error)}
                          </p>
                        )
                      );
                    })}
                  </div>
                ))}
                <div className='flex flex-wrap gap-4'>
                  <button className='btn btn-secondary' onClick={handleAddSchedule}>
                    {' '}
                    {t('addScheduleButton')}
                  </button>
                  <SubmitButton
                    type='button'
                    className='btn-primary'
                    onClick={handlePrintSchedules}
                    busy={saving}
                  >
                    {t('saveSchedulesButton')}
                  </SubmitButton>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Schedule;
