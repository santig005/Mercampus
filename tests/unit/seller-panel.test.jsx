// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import SellerPanel from '@/components/seller/SellerPanel';
import { buildSellerPanelStats } from '@/lib/seller-panel-stats';

const SELLER_ID = '64b7f0c2a1b2c3d4e5f60718';
const NONE = { thisWeek: 0, lastWeek: 0, last30Days: 0, topProducts: [] };
const SOME = {
  thisWeek: 12,
  lastWeek: 8,
  last30Days: 31,
  topProducts: [
    { id: 'a', name: 'Arepa de queso', contacts: 14 },
    { id: 'b', name: 'Buñuelo', contacts: 1 },
  ],
};

const show = (props, { locale = 'es', messages = es } = {}) =>
  render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <SellerPanel sellerId={SELLER_ID} contacts={NONE} orders={null} {...props} />
    </NextIntlClientProvider>
  );
const text = () => document.body.textContent;

afterEach(cleanup);

describe('SellerPanel (T-144)', () => {
  it('shows the taps of this week and the last one, and the products', () => {
    show({ contacts: SOME });

    expect(text()).toContain('12 toques en WhatsApp esta semana');
    expect(text()).toContain('La semana pasada: 8 toques');
    expect(text()).toContain('Arepa de queso');
    expect(text()).toContain('14 toques');
    expect(text()).toContain('1 toque');
    expect(text()).not.toContain('1 toques');
  });

  it('says that a tap is not a person or a sale', () => {
    show({ contacts: SOME });

    expect(text()).toContain('no personas ni ventas');
  });

  it('with no taps, explains what will appear and points at something to share', () => {
    show();

    expect(text()).toContain('Sin toques en WhatsApp en los últimos 30 días');
    expect(screen.getByRole('link').getAttribute('href')).toBe(`/antojos/sellers/${SELLER_ID}`);
    expect(text()).not.toContain('esta semana');
  });

  it('with taps on the store only, says so instead of an empty list', () => {
    show({ contacts: { ...SOME, topProducts: [] } });

    expect(text()).toContain('Nadie ha tocado WhatsApp desde uno de tus productos actuales');
  });

  it('shows no sales while there are no orders, and shows them when there are', () => {
    show({ contacts: SOME });
    expect(text()).not.toMatch(/ventas por día|pedidos/i);
    cleanup();

    const order = {
      status: 'completed',
      createdAt: new Date(),
      lineItems: [{ name: 'Arepa de queso', price: 6000, quantity: 1 }],
      history: [{ status: 'completed', at: new Date() }],
    };
    show({ contacts: SOME, orders: buildSellerPanelStats([order]) });
    expect(text()).toContain('Pedidos totales');
  });

  it('has its text in English too', () => {
    show({ contacts: SOME }, { locale: 'en', messages: en });

    expect(text()).toContain('12 WhatsApp taps this week');
  });
});
