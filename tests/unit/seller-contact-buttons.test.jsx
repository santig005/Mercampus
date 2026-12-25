// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import SellerModal from '@/components/seller/index/SellerModal';
import SellerPage from '@/components/seller/SellerPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/UniversityContext', () => ({ useSuggestedUniversity: () => {} }));
vi.mock('@next/third-parties/google', () => ({ sendGAEvent: vi.fn() }));
vi.mock('@/components/Carousel', () => ({ default: () => null }));
vi.mock('@/components/products/share/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/reports/ReportDialog', () => ({ default: () => null }));
vi.mock('@/components/seller/SellerProductsBySection', () => ({ default: () => null }));

const seller = {
  _id: '64b7f0c2a1b2c3d4e5f60718',
  businessName: 'Arepas El Parche',
  phoneNumber: 3001234567,
  schedules: [],
};

const SCREENS = {
  SellerPage: data => <SellerPage seller={data} products={[]} />,
  SellerModal: data => <SellerModal seller={data} open onClose={() => {}} />,
};

const show = (name, data) =>
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      {SCREENS[name](data)}
    </NextIntlClientProvider>
  );

// jsdom has no showModal, and SellerPage opens its dialog with a class instead
// of the `open` attribute, so its content counts as hidden here.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function open() {
    this.open = true;
  };
});
afterEach(cleanup);

describe.each(Object.keys(SCREENS))('%s contact buttons (T-192)', name => {
  it.each([undefined, ''])('no Instagram button when the user is %o', async instagramUser => {
    show(name, { ...seller, instagramUser });

    await screen.findByRole('link', { name: 'WhatsApp', hidden: true });
    expect(screen.queryByRole('link', { name: 'Instagram', hidden: true })).toBeNull();
  });

  it('links to the profile when there is one', async () => {
    show(name, { ...seller, instagramUser: 'elparche' });

    const instagram = await screen.findByRole('link', { name: 'Instagram', hidden: true });
    expect(instagram.getAttribute('href')).toBe('https://www.instagram.com/_u/elparche');
    // T-215: only WhatsApp stays in the bar.
    const bar = document.querySelector('[data-contact-bar]');
    expect(bar.contains(instagram)).toBe(false);
    expect(bar.querySelectorAll('a, button')).toHaveLength(1);
  });
});
