// @vitest-environment jsdom
import React, { act, useRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import UniversityQuestion from '@/components/university/UniversityQuestion';
import { UniversityProvider, useUniversity } from '@/context/UniversityContext';
import { markSavedUniversityScript } from '@/lib/university';
import { universities } from '@/utils/resources/universities';

// T-219: a visitor with no saved university is asked once.
const env = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(env.search) }));

function List() {
  const { university } = useUniversity();
  const heading = useRef(null);
  return (
    <>
      <UniversityQuestion listRef={heading} />
      <h2 ref={heading} tabIndex={-1}>
        {university}
      </h2>
    </>
  );
}

const tree = ({ cookie, locale = 'es' } = {}) => (
  <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
    <UniversityProvider cookieValue={cookie}>
      <List />
    </UniversityProvider>
  </NextIntlClientProvider>
);

let container;
let root;
let errors;

const unmount = () => {
  act(() => root?.unmount());
  root = undefined;
};
const open = async options => {
  unmount();
  container.innerHTML = renderToString(tree(options));
  const html = container.innerHTML;
  await act(async () => {
    root = hydrateRoot(container, tree(options));
  });
  expect(errors).not.toHaveBeenCalled();
  return html;
};

const question = () => container.querySelector('[role="group"]');
const labelOf = group => document.getElementById(group.getAttribute('aria-labelledby')).textContent;
const press = name =>
  act(async () =>
    [...question().querySelectorAll('button')].find(button => button.textContent === name).click()
  );
const savedCookie = () => document.cookie.match(/selectedUniversity=([^;]*)/)?.[1];
const saveLocally = value =>
  window.localStorage.setItem('selectedUniversity', JSON.stringify(value));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  env.search = '';
  window.localStorage.clear();
  document.cookie = 'selectedUniversity=; path=/; max-age=0';
  document.documentElement.removeAttribute('data-university-saved');
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  unmount();
  container.remove();
  vi.restoreAllMocks();
});

describe('UniversityQuestion (T-219)', () => {
  it.each([
    ['es', '¿En qué universidad estudias?', 'Ahora no'],
    ['en', 'Which university do you study at?', 'Not now'],
  ])('%s: asks a new visitor from the server, as a named group of buttons', async (locale, text, skip) => {
    expect(await open({ locale })).toContain(text);

    expect(labelOf(question())).toBe(text);
    expect([...question().querySelectorAll('button')].map(button => button.textContent)).toEqual([
      ...universities,
      skip,
    ]);
  });

  it('saves the answer, goes away, moves the focus to the list and announces it', async () => {
    await open();
    const status = container.querySelector('[role="status"]');
    expect(status.textContent).toBe('');

    await press('Universidad EIA');

    expect(question()).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('h2'));
    expect(document.activeElement.textContent).toBe('Universidad EIA');
    // The same element: a live region only announces what changes inside it.
    expect(container.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toContain('Universidad EIA');
    expect(decodeURIComponent(savedCookie())).toBe('Universidad EIA');

    await open({ cookie: 'Universidad EIA' });
    expect(question()).toBeNull();
  });

  it('"Ahora no" keeps the default and is an answer too', async () => {
    await open();
    await press('Ahora no');

    expect(question()).toBeNull();
    expect(document.activeElement.textContent).toBe('Universidad EAFIT');
    expect(decodeURIComponent(savedCookie())).toBe('Universidad EAFIT');

    // Even if the cookie is lost.
    await open();
    expect(question()).toBeNull();
  });

  it('is not in the HTML of a visitor with the cookie', async () => {
    expect(await open({ cookie: 'Universidad Nacional' })).toBe('<h2 tabindex="-1">Universidad Nacional</h2>');
  });

  it.each(['producto=64b000000000000000000001', 'vendedor=64b000000000000000000002'])(
    'a list opened with ?%s never asks, not even once it is closed',
    async search => {
      env.search = search;
      expect(await open()).not.toContain('universidad estudias');

      env.search = '';
      await act(async () => root.render(tree()));
      expect(question()).toBeNull();
    }
  );

  it('opening a product from the list does not take the question away', async () => {
    await open();
    env.search = 'producto=64b000000000000000000001';
    await act(async () => root.render(tree()));
    expect(question()).not.toBeNull();
  });

  it('a list link with a filter still asks', async () => {
    env.search = 'category=Dulces';
    await open();
    expect(question()).not.toBeNull();
  });
});

describe('a visitor from before the cookie (T-219)', () => {
  const runScript = () => window.eval(markSavedUniversityScript);
  const isMarked = () => document.documentElement.hasAttribute('data-university-saved');

  it('is not asked, and the question is hidden before React starts', async () => {
    saveLocally('Universidad EIA');
    runScript();

    expect(isMarked()).toBe(true);
    // What that attribute hides.
    expect(await open()).toContain('[[data-university-saved]_&amp;]:hidden');
    expect(question()).toBeNull();
  });

  it('is asked when nothing useful was saved', async () => {
    runScript();
    expect(isMarked()).toBe(false);

    saveLocally('Universidad Inventada');
    runScript();
    expect(isMarked()).toBe(false);
    await open();
    expect(question()).not.toBeNull();
  });

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(runScript).not.toThrow();
    expect(isMarked()).toBe(false);
  });
});
