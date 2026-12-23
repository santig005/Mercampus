// @vitest-environment jsdom
// T-218: the modal's badge, from a store and from one of its products.
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import SellerModal from '@/components/seller/index/SellerModal';
import { toPublicProduct } from '@/server/products/publicProduct';
import { toPublicStore } from '@/server/sellers/publicStore';

vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/products/share/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const WED_10AM = new Date('2024-01-03T15:00:00.000Z');
const slots = [
  { day: 3, startTime: '14:00', endTime: '18:00' },
  { day: 4, startTime: '08:00', endTime: '12:00' },
];
// `availability`: what the scheduled job saved last, which must not matter.
const stored = {
  _id: 's1',
  businessName: 'La Tardecita',
  phoneNumber: 3001234567,
  availability: true,
  userId: 'u1',
};

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function open() {
    this.open = true;
  };
});
afterEach(cleanup);

it.each([
  ['by its timetable', {}, slots, 'Cerrado ahora · abre mié 14:00'],
  ['by the seller', { closedUntil: new Date('2024-01-04T05:00:00.000Z') }, slots, 'Cerrado por hoy · abre jue 8:00'],
  ['no timetable', {}, [], 'Consultar horario'],
])('%s', (_name, dates, schedules, text) => {
  const seller = { ...stored, ...dates };
  const store = toPublicStore(seller, schedules, WED_10AM);
  const product = toPublicProduct({ _id: 'p1', availability: true, sellerId: seller }, schedules, WED_10AM);

  expect(product.availabilityStatus).toEqual(store.availabilityStatus);
  for (const answer of [store, product]) {
    expect(JSON.stringify(answer)).not.toMatch(/closedUntil|availabilityOverrideUntil|userId/);
  }

  for (const shown of [store, { ...product.sellerId, schedules: product.schedules }]) {
    render(
      <NextIntlClientProvider locale='es' messages={messages}>
        <SellerModal seller={shown} open onClose={() => {}} />
      </NextIntlClientProvider>
    );
    expect(screen.getByText(text)).toBeTruthy();
    cleanup();
  }
});
