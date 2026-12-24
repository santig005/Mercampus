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
const type = value => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const box = () => screen.getByRole('textbox').value;
// Back and Forward: the browser moves the address first, then tells the page.
const travel = async search => {
  await act(async () => {
    window.history.replaceState(null, '', `/antojos${search}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await act(async () => go(search));
};
const wait = () => act(async () => vi.advanceTimersByTime(600));

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/antojos');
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

describe('the saved category (T-188)', () => {
  const saved = () => JSON.parse(window.localStorage.getItem('category_antojos'));

  it('on arrival, the one in the address is saved', () => {
    show('category=Galletas');
    expect(saved()).toBe('Galletas');
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('only applies on arrival: Back to the whole list stays there', () => {
    show();
    choose('Galletas');
    act(() => go(''));
    expect(nav.replace).not.toHaveBeenCalled();
    expect(lit()).toEqual(['Todos']);
    expect(saved()).toBe('Galletas');
  });
});

it('says which category is chosen (T-204)', () => {
  const pressed = () =>
    screen.getAllByRole('button', { pressed: true }).map(chip => chip.textContent);
  show();
  expect(pressed()).toEqual(['Todos']);
  choose('Galletas');
  expect(pressed()).toEqual(['Galletas']);
});

describe('Back and Forward with a search (T-204)', () => {
  it('change the text of the box and push nothing', async () => {
    show();
    type('avena');
    await wait();
    expect(nav.push).toHaveBeenCalledTimes(1);

    await travel('');
    expect(box()).toBe('');
    await wait();
    await travel('?product=avena');
    expect(box()).toBe('avena');
    await wait();
    expect(nav.push).toHaveBeenCalledTimes(1);
  });

  it('push nothing when the category changes too', async () => {
    show('category=Galletas');
    type('avena');
    await wait();
    await travel('?category=Frutas');
    await wait();
    expect(box()).toBe('');
    expect(nav.search).toBe('category=Frutas');
    expect(nav.push).toHaveBeenCalledTimes(1);
  });

  it('do not stop the same search from being typed again', async () => {
    show();
    type('avena');
    await wait();
    await travel('');
    await wait();
    type('avena');
    await wait();
    expect(nav.search).toBe('product=avena');
    expect(nav.push).toHaveBeenCalledTimes(2);
    type('');
    await wait();
    expect(nav.search).toBe('');
  });

  it('keep a text too short to be searched, such as after closing a dialog', async () => {
    show();
    type('a');
    await wait();
    await travel('');
    expect(box()).toBe('a');
  });
});

describe('the search box and the address (T-200)', () => {
  it('a category click pushes once', async () => {
    show('product=arepa');
    choose('Galletas');
    await wait();
    expect(nav.push.mock.calls).toEqual([['?product=arepa&category=Galletas']]);
  });

  it('typing pushes the search and keeps the rest', async () => {
    show('category=Galletas&availability=available');
    type('avena');
    await wait();
    expect(nav.push).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(new URLSearchParams(nav.search))).toEqual({
      product: 'avena',
      category: 'Galletas',
      availability: 'available',
    });

    type('');
    await wait();
    expect(nav.search).not.toContain('product');
    expect(nav.push).toHaveBeenCalledTimes(2);
  });

  it('a single letter searches nothing, so it pushes nothing', async () => {
    show();
    type('a');
    await wait();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('a search lost to a category chosen meanwhile is put back', async () => {
    show();
    type('avena');
    await wait();
    // The click read the address before the search had reached it.
    act(() => go('?category=Galletas'));
    await wait();
    expect(nav.search).toContain('product=avena');
    expect(nav.search).toContain('category=Galletas');
  });
});
