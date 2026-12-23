// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Carousel from '@/components/Carousel';
import messages from '../../messages/es.json';

const scrollTo = vi.fn();
beforeEach(() => {
  scrollTo.mockClear();
  Element.prototype.scrollTo = scrollTo;
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <Carousel images={['/a.png', '/b.png', '/c.png']} _id='p1' />
    </NextIntlClientProvider>
  );
  scrollTo.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete Element.prototype.scrollTo;
});

describe('photo carousel controls (T-201)', () => {
  it.each(['page', 'enlarged'])('%s: a dot goes to its photo', where => {
    const dialog = document.querySelector('dialog');
    if (where === 'enlarged') dialog.showModal();
    const [dot] = screen
      .getAllByRole('button', { name: 'Ver foto 3', hidden: true })
      .filter(button => dialog.contains(button) === (where === 'enlarged'));
    fireEvent.click(dot);
    expect(scrollTo).toHaveBeenCalledWith({ left: 600, behavior: 'smooth' });
    const scroller = scrollTo.mock.contexts[0];
    expect(dialog.contains(scroller)).toBe(where === 'enlarged');
  });

  it('says which photo is showing', () => {
    const dots = screen.getAllByRole('button', { name: /Ver foto/ });
    expect(dots.map(dot => dot.getAttribute('aria-current'))).toEqual(['true', null, null]);
  });

  it('the enlarged view can be closed by name', () => {
    const dialog = document.querySelector('dialog');
    dialog.showModal();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar foto' }));
    expect(dialog.open).toBe(false);
  });

  it('the photo is a named button that opens the enlarged view and gets the focus back', () => {
    const photo = screen.getByRole('button', { name: 'Ampliar foto 1' });
    const dialog = document.querySelector('dialog');
    photo.focus();
    fireEvent.click(photo);
    expect(dialog.open).toBe(true);
    dialog.close();
    expect(document.activeElement).toBe(photo);
  });

  it('only the photo showing takes a Tab stop', () => {
    const photos = screen.getAllByRole('button', { name: /Ampliar foto/ });
    expect(photos.map(photo => photo.tabIndex)).toEqual([0, -1, -1]);
  });
});
