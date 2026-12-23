// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import UniGraphicSelector from '@/components/university/UniGraphicSelector';
import { universities } from '@/utils/resources/universities';
import messages from '../../messages/es.json';

const onChange = vi.fn();

function Harness({ initial }) {
  const [value, setValue] = useState(initial);
  return (
    <NextIntlClientProvider locale='es' messages={messages}>
      <UniGraphicSelector
        value={value}
        onUniversityChange={next => {
          onChange(next);
          setValue(next);
        }}
      />
      <button>after</button>
    </NextIntlClientProvider>
  );
}

const control = () => screen.getByRole('button', { name: /^Universidad:/ });
const list = () => screen.queryByRole('listbox');
const activeOption = () =>
  document.getElementById(list().getAttribute('aria-activedescendant'))?.textContent;
// detail 0 is how the browser reports a click made with Enter or Space.
const openWithKeyboard = () => {
  control().focus();
  fireEvent.click(control(), { detail: 0 });
};
const press = key => fireEvent.keyDown(document.activeElement, { key });

beforeEach(() => onChange.mockClear());
afterEach(cleanup);

describe('university control (T-201, R9)', () => {
  it('has a name that includes the chosen university, and announces the list', () => {
    render(<Harness initial='Universidad EIA' />);

    expect(control().textContent).toContain('Universidad EIA');
    expect(screen.getByRole('button', { name: 'Universidad: Universidad EIA' })).toBe(control());
    expect(control().getAttribute('aria-haspopup')).toBe('listbox');
    expect(control().getAttribute('aria-expanded')).toBe('false');
    openWithKeyboard();
    expect(control().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(universities);
  });

  it('opens on the current one, moves with the arrows and picks with Enter', () => {
    render(<Harness initial='Universidad EIA' />);
    openWithKeyboard();

    expect(document.activeElement).toBe(list());
    expect(activeOption()).toBe('Universidad EIA');
    expect(screen.getByRole('option', { selected: true }).textContent).toBe('Universidad EIA');

    press('ArrowDown');
    expect(activeOption()).toBe('Universidad Nacional');
    press('End');
    press('ArrowDown');
    expect(activeOption()).toBe(universities.at(-1));
    press('Home');
    press('ArrowUp');
    expect(activeOption()).toBe('Universidad EAFIT');

    press('Enter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Universidad EAFIT');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(control());
  });

  it('closes with Escape without choosing, and gives focus back', () => {
    render(<Harness initial='Universidad EIA' />);
    openWithKeyboard();
    press('ArrowDown');
    press('Escape');

    expect(list()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(control());
  });

  it('opens with the down arrow, and closes when focus leaves', () => {
    render(<Harness initial='Universidad EIA' />);
    control().focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(list());

    fireEvent.blur(list(), { relatedTarget: screen.getByText('after') });
    expect(list()).toBeNull();
  });

  it('starts at the first one when nothing valid is chosen yet', () => {
    render(<Harness initial='Seleccionar Universidad' />);
    openWithKeyboard();
    expect(activeOption()).toBe('Universidad EAFIT');
  });

  it('still works with the mouse, with nothing highlighted', () => {
    render(<Harness initial='Universidad EIA' />);
    fireEvent.click(control(), { detail: 1 });
    expect(list().hasAttribute('aria-activedescendant')).toBe(false);

    fireEvent.click(screen.getByRole('option', { name: 'Universidad Nacional' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Universidad Nacional');
    expect(list()).toBeNull();
  });
});
