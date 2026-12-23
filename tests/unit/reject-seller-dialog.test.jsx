// @vitest-environment jsdom
// T-188: a reason typed for one seller is never offered for another.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import RejectSellerDialog from '@/components/admin/RejectSellerDialog';

const AREPAS = { _id: '1', businessName: 'Arepas' };
const JUGOS = { _id: '2', businessName: 'Jugos' };
const reason = () => screen.getByLabelText('Motivo del rechazo');
const type = value => fireEvent.change(reason(), { target: { value } });

afterEach(cleanup);

it('starts empty for each seller and each time it opens', () => {
  const props = { onConfirm: vi.fn(), onCancel: vi.fn(), submitting: false };
  const { rerender } = render(<RejectSellerDialog {...props} seller={AREPAS} />);
  type('Datos falsos');

  // The same seller again, as a new object: what was typed stays.
  rerender(<RejectSellerDialog {...props} seller={{ ...AREPAS }} submitting />);
  expect(reason().value).toBe('Datos falsos');
  expect(screen.getByText('12/500')).toBeTruthy();

  rerender(<RejectSellerDialog {...props} seller={JUGOS} />);
  expect(reason().value).toBe('');
  type('Otro');

  rerender(<RejectSellerDialog {...props} seller={null} />);
  rerender(<RejectSellerDialog {...props} seller={JUGOS} />);
  expect(reason().value).toBe('');
  expect(document.activeElement).toBe(reason());
});

it('confirms with the trimmed reason only', () => {
  const onConfirm = vi.fn();
  render(<RejectSellerDialog seller={AREPAS} submitting={false} onConfirm={onConfirm} onCancel={vi.fn()} />);
  type('   ');
  fireEvent.submit(reason().form);
  expect(onConfirm).not.toHaveBeenCalled();
  type('  Datos falsos ');
  fireEvent.submit(reason().form);
  expect(onConfirm.mock.calls).toEqual([['Datos falsos']]);
});
