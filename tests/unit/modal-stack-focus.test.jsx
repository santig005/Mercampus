// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ModalStackProvider, useModalStack } from '@/components/modals/ModalStack';

// T-200 (R10): going back returns the focus to what opened the dialog, also
// through product -> seller -> product. The dialogs here are plain blocks with
// the real ones' rule: no item, no content.
const listeners = new Set();
vi.mock('next/navigation', () => ({
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        callback => {
          listeners.add(callback);
          return () => listeners.delete(callback);
        },
        () => window.location.search
      )
    ),
}));
vi.mock('@/context/UniversityContext', () => ({ useSuggestedUniversity: () => {} }));
vi.mock('@/components/products/ProductModal', () => ({
  default: ({ product, open, onOpenSeller }) =>
    product && (
      <div data-testid='product' data-open={open}>
        <button onClick={() => onOpenSeller({ _id: 's1' })}>seller of {product._id}</button>
      </div>
    ),
}));
vi.mock('@/components/seller/index/SellerModal', () => ({
  default: ({ seller, open }) =>
    seller && (
      <div data-testid='seller' data-open={open}>
        <Card id='p2' />
      </div>
    ),
}));

function Card({ id }) {
  const { openProduct } = useModalStack();
  return <button onClick={() => openProduct({ _id: id })}>card {id}</button>;
}

const press = name =>
  act(async () => {
    const button = screen.getByText(name);
    button.focus();
    button.click();
    listeners.forEach(notify => notify());
  });
const back = () =>
  act(async () => {
    const popped = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await popped;
    listeners.forEach(notify => notify());
  });

beforeEach(() => window.history.replaceState(null, '', '/antojos'));
afterEach(cleanup);

it('walks the focus back through the whole stack', async () => {
  render(
    <ModalStackProvider>
      <Card id='p1' />
    </ModalStackProvider>
  );

  await press('card p1');
  await press('seller of p1');
  await press('card p2');
  expect(screen.getByTestId('product').dataset.open).toBe('true');
  const inSeller = screen.getByText('card p2');

  await back();
  expect(screen.getByTestId('seller').dataset.open).toBe('true');
  expect(document.activeElement).toBe(inSeller);

  // T-204: the button that opened the seller, not whatever the dialog focuses.
  await back();
  expect(screen.getByTestId('product').dataset.open).toBe('true');
  expect(document.activeElement).toBe(screen.getByText('seller of p1'));

  await back();
  expect(document.activeElement).toBe(screen.getByText('card p1'));
  // Nothing is left behind a closed stack.
  expect(screen.queryByTestId('product')).toBeNull();
  expect(screen.queryByTestId('seller')).toBeNull();
});
