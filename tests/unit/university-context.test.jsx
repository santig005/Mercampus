// @vitest-environment jsdom
import React, { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UniversityProvider, useUniversity } from '@/context/UniversityContext';

// T-31: the server renders with the cookie, so the first browser render must
// use it too, and a visitor from before the cookie must not lose their campus.
const seen = [];

function Probe() {
  const { university, setUniversity } = useUniversity();
  seen.push(university);
  return <button onClick={() => setUniversity('Universidad Nacional')}>{university}</button>;
}

const tree = cookieValue => (
  <UniversityProvider cookieValue={cookieValue}>
    <Probe />
  </UniversityProvider>
);

let container;
let root;
let errors;

const hydrate = cookieValue => {
  container.innerHTML = renderToString(tree(cookieValue));
  const html = container.textContent;
  seen.length = 0;
  act(() => {
    root = hydrateRoot(container, tree(cookieValue));
  });
  expect(seen[0]).toBe(html);
  expect(errors).not.toHaveBeenCalled();
  return html;
};

const COOKIE = 'selectedUniversity=';
const savedCookie = () =>
  document.cookie
    .split('; ')
    .filter(cookie => cookie.startsWith(COOKIE))
    .map(cookie => decodeURIComponent(cookie.slice(COOKIE.length)))[0];
const saveLocally = value =>
  window.localStorage.setItem('selectedUniversity', JSON.stringify(value));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  document.cookie = `${COOKIE}; path=/; max-age=0`;
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  vi.restoreAllMocks();
});

describe('UniversityProvider (T-31)', () => {
  it('renders the campus of the cookie on both sides, whatever localStorage says', () => {
    saveLocally('Universidad Nacional');

    expect(hydrate('Universidad EIA')).toBe('Universidad EIA');
    expect(new Set(seen)).toEqual(new Set(['Universidad EIA']));
  });

  it('moves a localStorage-only visitor to their campus and writes the cookie', () => {
    saveLocally('Universidad EIA');

    expect(hydrate(undefined)).toBe('Universidad EAFIT');
    expect(container.textContent).toBe('Universidad EIA');
    expect(savedCookie()).toBe('Universidad EIA');
  });

  it('ignores a campus that is not in the list, from either place', () => {
    saveLocally('Universidad Inventada');

    hydrate('.*');
    expect(container.textContent).toBe('Universidad EAFIT');
    expect(savedCookie()).toBeUndefined();
  });

  it('saves a new choice in both places', () => {
    hydrate('Universidad EIA');
    act(() => container.querySelector('button').click());

    expect(container.textContent).toBe('Universidad Nacional');
    expect(savedCookie()).toBe('Universidad Nacional');
    expect(JSON.parse(window.localStorage.getItem('selectedUniversity'))).toBe(
      'Universidad Nacional'
    );
  });
});
