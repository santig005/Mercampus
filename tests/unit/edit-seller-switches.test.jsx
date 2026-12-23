// @vitest-environment jsdom
// T-205: the profile's own switches and the "open now" buttons say when they
// fail, wait for their own request, and have a name.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import EditProductForm from '@/components/products/edit/EditProductForm';
import EditSellerForm from '@/components/seller/EditSellerForm';
import { SellerProvider, useSeller } from '@/context/SellerContext';
import { getSchedules } from '@/services/scheduleService';
import { updateSeller } from '@/services/sellerService';

const { router } = vi.hoisted(() => ({ router: { push: () => {} } }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/services/scheduleService', () => ({ getSchedules: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const MESSAGES = { es, en };
const SELLER = {
  _id: 's1',
  approved: true,
  availability: true,
  businessName: 'Arepas',
  university: 'Universidad EAFIT',
  phoneNumber: 3001234567,
};
const PRODUCT = {
  _id: 'p1',
  name: 'Arepa',
  price: 8000,
  description: 'Rica',
  section: 'antojos',
  category: ['Dulces'],
  images: ['/a.png'],
  availability: true,
};

let shared;
const Shared = () => {
  shared = useSeller().seller;
  return null;
};
const show = (form, { locale = 'es', seller = SELLER } = {}) =>
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
        {form}
        <Shared />
      </SellerProvider>
    </NextIntlClientProvider>
  );
const showProfile = options => show(<EditSellerForm checklist={null} />, options);

let writes;
const settle = action => act(async () => action());
const alerts = () => screen.queryAllByRole('alert').map(alert => alert.textContent);
const toggle = name => screen.getByRole('checkbox', { name });
const button = name => screen.getByRole('button', { name });

beforeEach(() => {
  writes = [];
  getSchedules.mockResolvedValue({ schedules: [] });
  updateSeller.mockImplementation(
    () => new Promise((resolve, reject) => writes.push({ resolve, reject }))
  );
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe.each(['es', 'en'])('%s: every switch has a name', locale => {
  it('profile', () => {
    showProfile({ locale });
    const t = MESSAGES[locale].EditSellerForm;
    expect(toggle(t.visibilityHeading).checked).toBe(true);
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('product', () => {
    show(<EditProductForm product={PRODUCT} />, { locale });
    expect(screen.getAllByRole('checkbox')).toEqual([
      toggle(MESSAGES[locale].EditProductForm.availabilityLabel),
    ]);
  });
});

describe('visibility', () => {
  const name = es.EditSellerForm.visibilityHeading;

  it.each([false, true])('a failed change goes back to paused=%s and says so', async paused => {
    showProfile({ seller: { ...SELLER, paused } });
    fireEvent.click(toggle(name));
    expect(toggle(name).checked).toBe(paused);
    fireEvent.click(toggle(name));
    expect(updateSeller).toHaveBeenCalledTimes(1);
    expect(toggle(name).getAttribute('aria-disabled')).toBe('true');
    // Only its own switch waits.
    expect(button(es.StoreToday.close).disabled).toBe(false);

    await settle(() => writes[0].reject(new Error('500')));
    expect(alerts()).toEqual([es.EditSellerForm.visibilityError]);
    expect(toggle(name).checked).toBe(!paused);
    expect(shared.paused).toBe(paused);

    fireEvent.click(toggle(name));
    expect(alerts()).toEqual([]);
    await settle(() => writes[1].resolve({}));
    expect(shared.paused).toBe(!paused);
    expect(toggle(name).checked).toBe(paused);
  });
});

describe('extraordinary opening', () => {
  it('a failed opening goes back to closed and says so', async () => {
    showProfile();
    fireEvent.click(button('Abrir 1h'));
    await settle(() => writes[0].reject(new Error('500')));
    expect(alerts()).toEqual([es.EditSellerForm.overrideError]);
    expect(button('Abrir 1h').disabled).toBe(false);
    expect(shared.availabilityOverrideUntil).toBeNull();

    fireEvent.click(button('Abrir 1h'));
    expect(alerts()).toEqual([]);
    await settle(() => writes[1].resolve({}));
    expect(button('Cancelar')).toBeTruthy();
  });

  it('a failed cancel stays open and says so', async () => {
    const until = new Date(Date.now() + 3_600_000).toISOString();
    showProfile({ seller: { ...SELLER, availabilityOverrideUntil: until } });
    fireEvent.click(button('Cancelar'));
    await settle(() => writes[0].reject(new Error('500')));
    expect(alerts()).toEqual([es.EditSellerForm.overrideError]);
    expect(button('Cancelar').disabled).toBe(false);
    expect(shared.availabilityOverrideUntil).toBe(until);
  });

  it('opening ends "Cerrar por hoy", and a failed one brings it back (T-218)', async () => {
    const closedUntil = new Date(Date.now() + 3_600_000).toISOString();
    showProfile({ seller: { ...SELLER, closedUntil } });
    expect(button(es.StoreToday.reopen)).toBeTruthy();
    fireEvent.click(button('Abrir 1h'));
    expect(shared.closedUntil).toBeNull();
    // One change to the opening at a time.
    expect(button(es.StoreToday.close).disabled).toBe(true);

    await settle(() => writes[0].reject(new Error('500')));
    expect(shared.closedUntil).toBe(closedUntil);
    expect(button(es.StoreToday.reopen).disabled).toBe(false);

    fireEvent.click(button('Abrir 1h'));
    await settle(() => writes[1].resolve({}));
    expect(shared.closedUntil).toBeNull();
    expect(screen.getByText(/^Abierta ahora/)).toBeTruthy();
  });
});
