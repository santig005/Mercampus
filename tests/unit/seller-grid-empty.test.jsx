// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import SellerGrid from '@/components/seller/index/SellerGrid';

vi.mock('@/services/sellerService', () => ({ getSellers: async () => ({ sellers: [] }) }));
vi.mock('@/context/UniversityContext', () => ({ useUniversity: () => ({ university: 'x' }) }));
vi.mock('@/components/modals/ModalStack', () => ({ useModalStack: () => ({}) }));

afterEach(cleanup);

describe('empty seller list copy (T-192)', () => {
  it.each([
    ['es', es, 'antojos', 'No hay vendedores disponibles', /registrados en antojos/],
    ['es', es, 'marketplace', 'No hay vendedores disponibles', /en el marketplace/],
    ['en', en, 'antojos', 'No sellers available', /registered in antojos/],
    ['en', en, 'marketplace', 'No sellers available', /in the marketplace/],
  ])('%s, case %#', async (locale, messages, section, heading, text) => {
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <SellerGrid section={section} />
      </NextIntlClientProvider>
    );
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
  });
});
