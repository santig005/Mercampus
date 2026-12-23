// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import ToggleSwitch from '@/components/availability/ToggleSwitch';

afterEach(cleanup);

it('a disabled switch says so, ignores presses and keeps focus (T-201, R13)', () => {
  const onToggle = vi.fn();
  const { rerender } = render(<ToggleSwitch isOn onToggle={onToggle} label='Aprobación de Jugos' />);
  const input = screen.getByRole('checkbox', { name: 'Aprobación de Jugos' });
  input.focus();

  rerender(<ToggleSwitch isOn onToggle={onToggle} label='Aprobación de Jugos' disabled />);
  fireEvent.click(input);
  expect(input.getAttribute('aria-disabled')).toBe('true');
  expect(input.checked).toBe(true);
  expect(onToggle).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(input);

  rerender(<ToggleSwitch isOn onToggle={onToggle} label='Aprobación de Jugos' />);
  fireEvent.click(input);
  expect(onToggle).toHaveBeenCalledTimes(1);
});
