// @vitest-environment jsdom
// T-218: what the seller is told about their own store, and the button.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import StoreToday, { useStoreToday } from '@/components/seller/StoreToday';
import { SellerProvider } from '@/context/SellerContext';
import { getSchedules } from '@/services/scheduleService';
import { updateSeller } from '@/services/sellerService';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {} }) }));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/services/scheduleService', () => ({ getSchedules: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const WED_10AM = new Date('2024-01-03T15:00:00.000Z');
const WED_END = '2024-01-04T05:00:00.000Z';
const slot = (day, startTime, endTime) => ({ day, startTime, endTime });
const MORNING = [slot('Miércoles', '08:00', '16:00'), slot('Jueves', '08:00', '12:00')];
const AFTERNOON = [slot('Miércoles', '14:00', '18:00')];

const Card = () => <StoreToday store={useStoreToday()} />;
const show = async ({ schedules = MORNING, seller = {}, locale = 'es' } = {}) => {
  if (schedules) getSchedules.mockResolvedValue({ schedules });
  else getSchedules.mockRejectedValue(new Error('offline'));
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
      <SellerProvider initialUser={{}} initialSeller={{ _id: 's1', ...seller }}>
        <Card />
      </SellerProvider>
    </NextIntlClientProvider>
  );
  await act(async () => {});
};
const status = () => screen.queryByRole('status')?.textContent;
const button = name => screen.getByRole('button', { name });
const answers = saved => updateSeller.mockResolvedValue({ seller: saved });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(WED_10AM);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([
  ['open', {}, 'Abierta ahora, hasta las 16:00', 'Open now, until 16:00'],
  ['closed by its timetable', { schedules: AFTERNOON }, 'Cerrada, abre mié 14:00', 'Closed, opens Wed 14:00'],
  ['closed today', { seller: { closedUntil: WED_END } }, 'Cerrada por hoy', 'Closed for today'],
  ['no timetable', { schedules: [] }, 'Sin horario', 'No schedule'],
  [
    'extraordinary opening',
    { schedules: [], seller: { availabilityOverrideUntil: '2024-01-03T17:30:00.000Z' } },
    'Abierta ahora, hasta las 12:30',
    'Open now, until 12:30',
  ],
])('says it is %s', async (_name, options, spanish, english) => {
  await show(options);
  expect(status()).toBe(spanish);
  cleanup();
  await show({ ...options, locale: 'en' });
  expect(status()).toBe(english);
});

it('closes and reopens with the answer of the server', async () => {
  await show();
  answers({ closedUntil: WED_END, availabilityOverrideUntil: null });
  await act(async () => fireEvent.click(button('Cerrar por hoy')));
  expect(updateSeller).toHaveBeenLastCalledWith('s1', { closedForToday: true });
  expect(status()).toBe('Cerrada por hoy');

  answers({ closedUntil: null, availabilityOverrideUntil: null });
  await act(async () => fireEvent.click(button('Volver a abrir')));
  expect(updateSeller).toHaveBeenLastCalledWith('s1', { closedForToday: false });
  expect(status()).toBe('Abierta ahora, hasta las 16:00');
  // Inside the timetable there is nothing else to do.
  expect(screen.queryByRole('link')).toBeNull();
});

it('says that reopening outside the timetable does not open it, before and after', async () => {
  await show({ schedules: AFTERNOON, seller: { closedUntil: WED_END } });
  const link = () => screen.getByRole('link', { name: 'Abrir 1h, 2h o 4h' });
  expect(link().closest('p').textContent).toContain('“Volver a abrir” no basta');
  expect(link().getAttribute('href')).toBe(
    '/antojos/sellers/profile/edit#apertura-extraordinaria'
  );

  answers({ closedUntil: null, availabilityOverrideUntil: null });
  await act(async () => fireEvent.click(button('Volver a abrir')));
  expect(status()).toBe('Cerrada, abre mié 14:00');
  expect(link()).toBeTruthy();
});

it('a failed reopening says so and stays closed', async () => {
  await show({ seller: { closedUntil: WED_END } });
  updateSeller.mockRejectedValue(new Error('500'));
  await act(async () => fireEvent.click(button('Volver a abrir')));
  expect(screen.getByRole('alert').textContent).toBe(es.StoreToday.reopenError);
  expect(status()).toBe('Cerrada por hoy');
  expect(button('Volver a abrir').disabled).toBe(false);
});

it('without the timetable it does not guess, and can still close', async () => {
  await show({ schedules: null });
  expect(status()).toBeUndefined();
  expect(screen.getByRole('alert').textContent).toContain(es.StoreToday.loadError);

  answers({ closedUntil: WED_END, availabilityOverrideUntil: null });
  await act(async () => fireEvent.click(button('Cerrar por hoy')));
  expect(status()).toBe('Cerrada por hoy');

  getSchedules.mockResolvedValue({ schedules: MORNING });
  await act(async () => fireEvent.click(button(es.LoadError.retry)));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('a screen left open notices that the store closed', async () => {
  await show();
  await act(async () => vi.advanceTimersByTime(6 * 60 * 60 * 1000 + 60_000));
  expect(status()).toBe('Cerrada, abre jue 8:00');
});
