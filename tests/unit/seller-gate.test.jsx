// @vitest-environment jsdom
// T-188: when useCheckSeller lets a screen through, and what the profile form
// keeps when the shared seller changes.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import EditSellerForm from '@/components/seller/EditSellerForm';
import { SellerProvider, useCheckSeller, useSeller } from '@/context/SellerContext';

const { router } = vi.hoisted(() => ({ router: { push: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/services/scheduleService', () => ({
  getSchedules: vi.fn(async () => ({ schedules: [] })),
}));

let shared;
const Shared = () => {
  shared = useSeller();
  return null;
};
const Gate = ({ allowed }) => (useCheckSeller(allowed, '/x').checkedSeller ? 'in' : 'waiting');
const tree = (seller, children) => (
  <NextIntlClientProvider locale='es' messages={messages}>
    <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
      {children}
      <Shared />
    </SellerProvider>
  </NextIntlClientProvider>
);
const SELLER = { _id: 's1', approved: true, businessName: 'Arepas', phoneNumber: 3001234567 };

beforeEach(() => router.push.mockClear());
afterEach(cleanup);

describe('useCheckSeller', () => {
  it.each([
    ['sellerApproved', { approved: true }, 'in'],
    ['sellerApproved', { approved: false }, 'waiting'],
    ['sellerNotApproved', { approved: false }, 'in'],
    ['sellerNotApproved', { approved: true }, 'waiting'],
    ['userNotSeller', 'None', 'in'],
    ['userNotSeller', { approved: true }, 'waiting'],
  ])('%s with %o: %s', (allowed, seller, expected) => {
    const { container } = render(tree(seller, <Gate allowed={allowed} />));
    expect(container.textContent).toBe(expected);
    expect(router.push).toHaveBeenCalledTimes(expected === 'in' ? 0 : 1);
  });

  it('the server HTML never lets anyone through', () => {
    expect(renderToString(tree({ approved: true }, <Gate allowed='sellerApproved' />))).toContain('waiting');
  });

  it('keeps the screen while it leaves, as after registering', () => {
    const { container } = render(tree('None', <Gate allowed='userNotSeller' />));
    act(() => shared.setSeller({ _id: 's1', approved: false }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('in');
  });
});

describe('the profile form when the shared seller changes', () => {
  const name = () => screen.getByDisplayValue(/Arepas|Jugos|Nuevo/).value;
  const visible = () => screen.getByRole('checkbox').checked;

  it('same seller: the switches follow, the typing stays', async () => {
    await act(async () => render(tree(SELLER, <EditSellerForm checklist={null} />)));
    fireEvent.change(screen.getByDisplayValue('Arepas'), { target: { value: 'Nuevo' } });
    act(() => shared.setSeller(prev => ({ ...prev, businessName: 'Jugos', paused: true })));
    expect([name(), visible()]).toEqual(['Nuevo', false]);
  });

  it('another seller: everything is theirs', async () => {
    await act(async () => render(tree(SELLER, <EditSellerForm checklist={null} />)));
    fireEvent.change(screen.getByDisplayValue('Arepas'), { target: { value: 'Nuevo' } });
    act(() => shared.setSeller({ ...SELLER, _id: 's2', businessName: 'Jugos', paused: true }));
    expect([name(), visible()]).toEqual(['Jugos', false]);
  });

  it('signed out: the form stays as it was while the page leaves', async () => {
    await act(async () => render(tree({ ...SELLER, paused: true }, <EditSellerForm checklist={null} />)));
    act(() => shared.setSeller(false));
    expect([name(), visible()]).toEqual(['Arepas', false]);
  });
});
