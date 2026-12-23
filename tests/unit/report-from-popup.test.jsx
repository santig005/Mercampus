// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ProductModal from '@/components/products/ProductModal';
import SellerModal from '@/components/seller/index/SellerModal';

// T-215: the report opened over a pop-up. The browser's own part (Escape, the
// focus it gives back) is in report-dialog.spec.js.
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const seller = { _id: '64b7f0c2a1b2c3d4e5f60718', businessName: 'El Parche', schedules: [] };
const product = {
  _id: '64b7f0c2a1b2c3d4e5f60799',
  name: 'Arepa',
  price: 1,
  images: [],
  sellerId: seller,
  schedules: [],
};
const onClose = vi.fn();

const POPUPS = [
  [
    'product',
    <ProductModal key='1' theKey='x' product={product} open onClose={onClose} onOpenSeller={() => {}} />,
    product._id,
  ],
  ['seller', <SellerModal key='2' seller={seller} open onClose={onClose} />, seller._id],
];

const fetchMock = vi.fn();
beforeEach(() => {
  onClose.mockClear();
  fetchMock.mockReset().mockResolvedValue(Response.json({ id: 'r1' }, { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each(POPUPS)('reporting from the %s pop-up (T-215)', (type, popup, id) => {
  const openReport = () => {
    render(
      <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
        {popup}
      </NextIntlClientProvider>
    );
    const button = screen.getByRole('button', { name: 'Reportar' });
    fireEvent.click(button);
    return { button, dialog: screen.getByLabelText('Motivo').closest('dialog') };
  };

  it('sends a report about what the pop-up shows', async () => {
    openReport();
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'wrong_price' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' })));

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/reports');
    expect(JSON.parse(options.body)).toEqual({ targetType: type, targetId: id, reason: 'wrong_price' });
    expect(screen.getByRole('heading', { name: '¡Reporte enviado!' })).toBeTruthy();
  });

  it('closing it, by its button or by Escape, does not close the pop-up', () => {
    const { button, dialog } = openReport();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(dialog.open).toBe(false);
    fireEvent.click(button);
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelectorAll('dialog[open]').length).toBeGreaterThanOrEqual(1);
  });
});
