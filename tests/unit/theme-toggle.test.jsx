// @vitest-environment jsdom
// T-188: the switch against the theme the page really has.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ThemeToggle from '@/components/header/ThemeToggle';
import { useReactSelectStyles } from '@/utils/hooks/useReactSelectTheme';

const page = document.documentElement;
const toggle = (
  <NextIntlClientProvider locale='es' messages={messages}>
    <ThemeToggle />
  </NextIntlClientProvider>
);
const box = () => screen.getByRole('checkbox');

beforeEach(() => {
  window.localStorage.clear();
  page.removeAttribute('data-theme');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each([
  ['dark', true],
  ['light', false],
  [null, false],
])('starts from data-theme=%s', (theme, dark) => {
  if (theme) page.setAttribute('data-theme', theme);
  render(toggle);
  expect(box().checked).toBe(dark);
  expect(box().disabled).toBe(false);
});

it('changes the page, the switch and what is saved', async () => {
  render(toggle);
  for (const [theme, dark] of [['dark', true], ['light', false]]) {
    await act(async () => fireEvent.click(box()));
    expect(page.getAttribute('data-theme')).toBe(theme);
    expect(window.localStorage.getItem('theme')).toBe(theme);
    expect(box().checked).toBe(dark);
  }
});

it('still changes when it cannot be saved', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  render(toggle);
  await act(async () => fireEvent.click(box()));
  expect(page.getAttribute('data-theme')).toBe('dark');
  expect(box().checked).toBe(true);
});

it('is off and disabled in the server HTML, and hydrates without a mismatch', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  page.setAttribute('data-theme', 'dark');
  const container = document.createElement('div');
  document.body.append(container);
  container.innerHTML = renderToString(toggle);
  const input = container.querySelector('input');
  expect([input.checked, input.disabled]).toEqual([false, true]);

  let root;
  await act(async () => (root = hydrateRoot(container, toggle)));
  expect([input.checked, input.disabled]).toEqual([true, false]);
  expect(errors).not.toHaveBeenCalled();
  act(() => root.unmount());
  container.remove();
});

it('the selects take new colours when the theme changes', async () => {
  let styles;
  const Probe = () => {
    styles = useReactSelectStyles();
    return null;
  };
  const { rerender } = render(<Probe />);
  const light = styles;
  rerender(<Probe />);
  expect(styles).toBe(light);
  await act(async () => page.setAttribute('data-theme', 'dark'));
  expect(styles).not.toBe(light);
});
