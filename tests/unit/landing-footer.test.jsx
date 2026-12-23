import { renderToStaticMarkup } from 'react-dom/server';
import { createTranslator } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import es from '../../messages/es.json';
import LandingLayout from '@/app/[locale]/(landing)/layout.jsx';

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async namespace =>
    createTranslator({ locale: 'es', messages: es, namespace }),
}));
vi.mock('@/components/general/LocaleSwitcher', () => ({ default: () => null }));
vi.mock('@/components/general/StickyTopbar', () => ({ default: () => null }));

afterEach(() => vi.useRealTimers());

describe('landing footer year (T-192)', () => {
  it.each([
    ['2027-06-01T12:00:00Z', '2027'],
    // Still New Year's Eve in Colombia, already January in UTC.
    ['2028-01-01T03:00:00Z', '2027'],
  ])('at %s says %s', async (now, year) => {
    vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
    const html = renderToStaticMarkup(
      await LandingLayout({ children: null, params: Promise.resolve({ locale: 'es' }) })
    );
    expect(html).toContain(`© ${year} Mercampus.`);
  });
});
