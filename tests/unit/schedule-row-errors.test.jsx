// @vitest-environment jsdom
// T-205: the schedule editor says which row is wrong, whether the form or the
// API found it. The API's answers here come from its real validator.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import Schedule from '@/components/seller/Schedule';
import { invalidPayload } from '@/lib/api-response';
import { replaceSchedulesSchema } from '@/lib/validators/schedule';
import { getSchedules } from '@/services/scheduleService';

const { seller, router } = vi.hoisted(() => ({
  seller: { _id: '64b7f0c2a1b2c3d4e5f60718' },
  router: { push: vi.fn() },
}));
vi.mock('daisyui', () => ({}));
vi.mock('@/services/scheduleService', () => ({ getSchedules: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/context/SellerContext', () => ({
  useSeller: () => ({ seller, loading: false }),
  useCheckSeller: () => ({ checkedSeller: true }),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), debug: vi.fn() } }));

const MESSAGES = { es, en };
const GOOD = { day: 'Lunes', startTime: '08:00', endTime: '12:00' };

const show = async (schedules, locale = 'es') => {
  getSchedules.mockResolvedValue({ schedules });
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      <Schedule />
    </NextIntlClientProvider>
  );
  await screen.findByRole('button', { name: MESSAGES[locale].Schedule.saveSchedulesButton });
};
const row = (number, locale = 'es') =>
  within(
    screen.getByRole('group', {
      name: MESSAGES[locale].Schedule.rowLabel.replace('{index}', number),
    })
  );
const save = (locale = 'es') =>
  fireEvent.click(
    screen.getByRole('button', { name: MESSAGES[locale].Schedule.saveSchedulesButton })
  );
const text = (key, index, locale = 'es') =>
  MESSAGES[locale].Schedule[key].replace('{index}', index);
const explained = input =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map(id => document.getElementById(id)?.textContent)
    .join(' ');

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_, { body }) => {
      const parsed = replaceSchedulesSchema.safeParse(JSON.parse(body));
      return parsed.success
        ? new Response('{}', { status: 200 })
        : invalidPayload(parsed.error);
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.push.mockReset();
});

describe.each(['es', 'en'])('%s', locale => {
  const t = MESSAGES[locale].Schedule;

  it('names every control of a row', async () => {
    await show([GOOD, GOOD], locale);
    for (const number of [1, 2]) {
      expect(row(number, locale).getByRole('combobox', { name: t.dayLabel })).toBeTruthy();
      expect(row(number, locale).getByLabelText(t.startTimeLabel).value).toBe('08:00');
      expect(row(number, locale).getByLabelText(t.endTimeLabel).value).toBe('12:00');
    }
  });

  it('says every wrong row beside it, and sends nothing', async () => {
    await show(
      [
        GOOD,
        { ...GOOD, day: '' },
        { ...GOOD, startTime: '' },
        { ...GOOD, startTime: '05:00' },
        { ...GOOD, endTime: '22:00' },
        { ...GOOD, endTime: '08:00' },
      ],
      locale
    );
    save(locale);

    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(t.errorCheckRows);
    expect(row(1, locale).queryByText(/Error/)).toBeNull();
    const wrong = [
      [2, 'errorSelectDay', t.dayLabel],
      [3, 'errorBothTimes', t.startTimeLabel],
      [4, 'errorStartTime', t.startTimeLabel],
      [5, 'errorEndTime', t.endTimeLabel],
      [6, 'errorEndAfterStart', t.endTimeLabel],
    ];
    for (const [number, key, label] of wrong) {
      const message = text(key, number, locale);
      expect(row(number, locale).getByText(message)).toBeTruthy();
      const input = row(number, locale).getByLabelText(label);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(explained(input)).toBe(message);
    }
    expect(document.activeElement).toBe(row(2, locale).getByLabelText(t.dayLabel));
  });

  it("puts the API's errors beside the rows it names", async () => {
    // Stored before the validator existed: the form lets both through.
    await show([GOOD, { ...GOOD, day: 'lunes' }, { ...GOOD, startTime: '8:00' }], locale);
    save(locale);

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(t.errorCheckRows));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(row(1, locale).queryByText(/Error/)).toBeNull();
    expect(row(2, locale).getByText(text('errorSelectDay', 2, locale))).toBeTruthy();
    const start = row(3, locale).getByLabelText(t.startTimeLabel);
    expect(start.getAttribute('aria-invalid')).toBe('true');
    expect(explained(start)).toContain('La hora debe tener formato HH:MM');
    expect(explained(start)).toContain('3');
    expect(
      screen.getByRole('button', { name: t.saveSchedulesButton }).disabled
    ).toBe(false);
  });
});

it("changing a row clears its own error and keeps the other's", async () => {
  await show([{ ...GOOD, day: '' }, { ...GOOD, day: '' }]);
  save();
  fireEvent.change(row(1).getByLabelText(es.Schedule.dayLabel), { target: { value: 'Martes' } });
  expect(row(1).queryByText(/Error/)).toBeNull();
  expect(row(2).getByText(text('errorSelectDay', 2))).toBeTruthy();
});

it('removing a row takes its error with it and renumbers the rest', async () => {
  await show([{ ...GOOD, day: '' }, GOOD, { ...GOOD, endTime: '08:00' }]);
  save();
  fireEvent.click(row(1).getByRole('button', { name: es.Schedule.removeButton }));
  expect(row(1).queryByText(/Error/)).toBeNull();
  expect(row(2).getByText(text('errorEndAfterStart', 2))).toBeTruthy();
});

it('an error that is about no row stays general', async () => {
  fetch.mockImplementation(async () =>
    Response.json(
      {
        message: 'Datos inválidos',
        fields: [{ field: 'schedules', message: 'El horario no puede tener más de 168 franjas' }],
      },
      { status: 400 }
    )
  );
  await show([GOOD]);
  save();
  expect((await screen.findByRole('alert')).textContent).toContain(
    'El horario no puede tener más de 168 franjas'
  );
  expect(row(1).queryByText(/Error/)).toBeNull();
});

it('a schedule outside 6:00 to 21:00 is still what the API accepts', () => {
  expect(
    replaceSchedulesSchema.safeParse({
      sellerId: seller._id,
      schedules: [{ day: 'Lunes', startTime: '05:00', endTime: '23:00' }],
    }).success
  ).toBe(true);
});
