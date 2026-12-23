// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import Schedule from '@/components/seller/Schedule';
import { getSchedules } from '@/services/scheduleService';
import messages from '../../messages/es.json';

const { seller, router } = vi.hoisted(() => ({
  seller: { _id: '64b7f0c2a1b2c3d4e5f60718' },
  router: { push: () => {} },
}));

vi.mock('daisyui', () => ({}));
vi.mock('@/services/scheduleService', () => ({ getSchedules: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/context/SellerContext', () => ({
  useSeller: () => ({ seller, loading: false }),
  useCheckSeller: () => ({ checkedSeller: true }),
}));

const save = () => screen.queryByRole('button', { name: 'Guardar horarios' });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// T-196: saving replaces the whole schedule, so saving from an editor that
// failed to load would erase it.
it('offers a retry and no save when the schedule could not be loaded', async () => {
  getSchedules.mockRejectedValueOnce(new Error('offline'));
  getSchedules.mockResolvedValueOnce({
    schedules: [{ day: 'Lunes', startTime: '08:00', endTime: '12:00' }],
  });

  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <Schedule />
    </NextIntlClientProvider>
  );

  expect((await screen.findByRole('alert')).textContent).toContain('Siguen guardados');
  expect(save()).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));

  expect(await screen.findByDisplayValue('08:00')).toBeTruthy();
  expect(save()).not.toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});
