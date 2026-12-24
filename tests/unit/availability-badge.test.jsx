// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AvailabilityBadge, { TONES } from '@/components/availability/AvailabilityBadge';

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
    'Cerrado hoy · abre mié 14:00',
    'Closed today · opens Wed 14:00',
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

// T-213: small text needs 4.5:1. The tint is painted over the card (white) or the page.
const luminance = rgb =>
  rgb
    .map(value => value / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
const rgbOf = hex => hex.match(/\w\w/g).map(pair => parseInt(pair, 16));

it.each(['available', 'off', 'closed'])('"%s" can be read in light mode', state => {
  const [, tint, alpha = '100'] = TONES[state].match(/(?<![:\w])bg-\[#(\w{6})\](?:\/(\d+))?/);
  const text = rgbOf(TONES[state].match(/(?<![:\w])text-\[#(\w{6})\]/)[1]);
  for (const page of [255, 248]) {
    const painted = rgbOf(tint).map(value => (value * alpha + page * (100 - alpha)) / 100);
    expect((luminance(painted) + 0.05) / (luminance(text) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

it('is 12px', () => {
  const { container } = render(
    <NextIntlClientProvider locale='es' messages={es}>
      <AvailabilityBadge status={{ state: 'available' }} />
    </NextIntlClientProvider>
  );
  expect(container.querySelector('span').className).toContain('text-xs');
});
