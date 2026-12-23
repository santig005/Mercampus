// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ShareButton from '@/components/products/share/ShareButton';
import ProductModal from '@/components/products/ProductModal';
import ReportDialog from '@/components/reports/ReportDialog';
import SellerModal from '@/components/seller/index/SellerModal';
import messages from '../../messages/es.json';

// T-204: a closed daisyUI dialog is only transparent, so its buttons still took
// Tab stops. Which rule wins in the real stylesheet, and the focus order, are
// checked in keyboard-nav.spec.js; these are the same rules, for jsdom.
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/services/productService', () => ({ getSellerProducts: async () => ({ products: [] }) }));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({}) }));

const seller = { _id: 's1', businessName: 'El Parche', logo: '/logo.svg', schedules: [] };
const product = { _id: 'p1', name: 'Arepa', price: 1, images: ['/a.png'], sellerId: seller, schedules: [] };

let style;
beforeEach(() => {
  Element.prototype.scrollTo = () => {};
  style = document.createElement('style');
  style.textContent =
    '.modal{display:grid!important}.invisible{visibility:hidden}.modal[open]{visibility:visible}';
  document.head.append(style);
});
afterEach(() => {
  cleanup();
  style.remove();
  delete Element.prototype.scrollTo;
});

const show = dialog =>
  render(
    <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
      {dialog}
    </NextIntlClientProvider>
  );
const names = () => screen.queryAllByRole('button').map(button => button.textContent.trim());

describe('a closed dialog has nothing to press (T-204)', () => {
  it.each([
    ['ShareButton', ref => <ShareButton ref={ref} data={product} type='product' />, 'Copiar enlace'],
    ['ReportDialog', ref => <ReportDialog ref={ref} targetType='product' targetId='p1' />, 'Cancelar'],
  ])('%s', (_, dialog, button) => {
    const ref = createRef();
    show(dialog(ref));
    expect(names()).toEqual([]);
    act(() => ref.current.open());
    expect(names()).toContain(button);
  });

  it.each([
    ['ProductModal', open => <ProductModal theKey='t' product={product} open={open} onClose={() => {}} />],
    ['SellerModal', open => <SellerModal seller={seller} open={open} onClose={() => {}} />],
  ])('%s, and open it does not offer its closed share sheet', (_, dialog) => {
    show(dialog(false));
    expect(names()).toEqual([]);
    cleanup();
    show(dialog(true));
    expect(names()).toContain('Recomendar a un amigo');
    expect(names()).not.toContain('Copiar enlace');
  });
});
