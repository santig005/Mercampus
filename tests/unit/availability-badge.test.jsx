// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';

afterEach(cleanup);

const wednesday = { day: 3, startTime: '14:00' };

it.each([
  [{ state: 'available' }, 'Disponible', 'Available'],
  [{ state: 'no-schedule' }, 'Consultar horario', 'Check schedule'],
  [{ state: 'off' }, 'No disponible', 'Unavailable'],
  [{ state: 'closed', nextOpening: wednesday }, 'Cerrado ahora · abre mié 14:00', 'Closed now · opens Wed 14:00'],
  // T-218
  [
    { state: 'closed', closedToday: true, nextOpening: wednesday },
    'Cerrado por hoy · abre mié 14:00',
    'Closed for today · opens Wed 14:00',
  ],
  [{ state: 'closed', closedToday: true, nextOpening: null }, 'Cerrado por hoy', 'Closed for today'],
])('%j', (status, spanish, english) => {
  for (const [locale, messages, text] of [['es', es, spanish], ['en', en, english]]) {
    const { container, unmount } = render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <AvailabilityBadge status={status} />
      </NextIntlClientProvider>
    );
    expect(container.textContent).toBe(text);
    unmount();
  }
});
