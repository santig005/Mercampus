// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readLocalStorage, useLocalStorage } from '@/utils/hooks/useLocalStorage';

// T-163: this hook runs on the server now.
const seen = [];
let save;

function Probe({ storageKey }) {
  const [value, setValue] = useLocalStorage(storageKey, 'default');
  seen.push(value);
  save = setValue;
  return <p>{value}</p>;
}

let container;
let root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  seen.length = 0;
  container = document.createElement('div');
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  vi.restoreAllMocks();
});

const mount = storageKey => {
  root = createRoot(container);
  act(() => root.render(<Probe storageKey={storageKey} />));
};

describe('useLocalStorage', () => {
  it('hydrates with the default, then shows what was saved', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    window.localStorage.setItem('hydrate', JSON.stringify('saved'));

    container.innerHTML = renderToString(<Probe storageKey='hydrate' />);
    expect(container.textContent).toBe('default');

    seen.length = 0;
    act(() => {
      root = hydrateRoot(container, <Probe storageKey='hydrate' />);
    });

    expect(seen[0]).toBe('default');
    expect(container.textContent).toBe('saved');
    expect(errors).not.toHaveBeenCalled();
  });

  it('starts with the saved value when there is no server HTML to match', () => {
    window.localStorage.setItem('client', JSON.stringify('saved'));
    mount('client');
    expect(seen[0]).toBe('saved');
  });

  it('saves a new value and shows it', () => {
    mount('write');
    act(() => save('new'));
    expect(container.textContent).toBe('new');
    expect(window.localStorage.getItem('write')).toBe('"new"');
    expect(readLocalStorage('write', 'default')).toBe('new');
  });

  it('keeps the choice for this visit when it cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    mount('blocked');
    act(() => save('new'));
    expect(container.textContent).toBe('new');
  });

  it('falls back to the default when what is saved is not JSON', () => {
    window.localStorage.setItem('broken', '{');
    mount('broken');
    expect(container.textContent).toBe('default');
  });
});
