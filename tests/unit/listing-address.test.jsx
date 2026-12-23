// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { startTransition, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import CategoryGrid from '@/components/CategoryGrid';
import SearchBox from '@/components/SearchBox';

// T-200: the chips and the search box against the address bar.
const nav = vi.hoisted(() => ({ search: '', listeners: new Set(), push: null, replace: null }));
const go = search => {
  nav.search = search.replace(/^\?/, '');
  nav.listeners.forEach(notify => notify());
};

vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        callback => {
          nav.listeners.add(callback);
          return () => nav.listeners.delete(callback);
        },
        () => nav.search
      )
    ),
}));

const show = (search = '') => {
  nav.search = search;
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <SearchBox />
      <CategoryGrid />
    </NextIntlClientProvider>
  );
};
const lit = () => [...document.querySelectorAll('.category-active')].map(chip => chip.textContent);
const choose = name => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  nav.push = vi.fn(go);
  nav.replace = vi.fn(go);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the lit category (T-200, R15)', () => {
  it('follows the address when it changes from outside', () => {
    show();
    expect(lit()).toEqual(['Todos']);

    choose('Galletas');
    expect(nav.push).toHaveBeenLastCalledWith('?category=Galletas');
    expect(lit()).toEqual(['Galletas']);

    act(() => go(''));
    expect(lit()).toEqual(['Todos']);
  });

  it('lights at once, before the server answers', async () => {
    show();
    // Like Next's: the transition stays open until the new page is ready.
    let answer;
    const answered = new Promise(resolve => (answer = resolve));
    nav.push = href => startTransition(() => answered.then(() => go(href)));

    choose('Galletas');
    expect(nav.search).toBe('');
    expect(lit()).toEqual(['Galletas']);

    await act(async () => answer());
    expect(nav.search).toBe('category=Galletas');
    expect(lit()).toEqual(['Galletas']);
  });

  it('is still remembered between visits', () => {
    show();
    choose('Galletas');
    cleanup();

    show();
    expect(nav.replace).toHaveBeenLastCalledWith('?category=Galletas');
    expect(lit()).toEqual(['Galletas']);
  });
});
