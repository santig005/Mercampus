import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// T-187: a newline at the end of the id in Vercel broke the inline script on
// every page of the live site.
vi.mock('@next/third-parties/google', () => ({
  GoogleAnalytics: ({ gaId }) => <i id={`ga[${gaId}]`} />,
  GoogleTagManager: ({ gtmId }) => <i id={`gtm[${gtmId}]`} />,
}));

const renderWith = async (ga, gtm) => {
  vi.stubEnv('NEXT_PUBLIC_GA_ID', ga);
  vi.stubEnv('NEXT_PUBLIC_GTM_ID', gtm);
  const { default: Analytics } = await import('@/utils/analytics');
  return renderToStaticMarkup(<Analytics />);
};

describe('T-187 · analytics ids', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  it('drops whitespace around the ids', async () => {
    expect(await renderWith('G-TEST\n', ' GTM-TEST ')).toBe(
      '<i id="ga[G-TEST]"></i><i id="gtm[GTM-TEST]"></i>'
    );
  });

  it('renders no script for an id that is missing or blank', async () => {
    expect(await renderWith('', '\n')).toBe('');
  });
});
