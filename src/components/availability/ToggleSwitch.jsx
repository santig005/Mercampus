import React from 'react';

// T-98 (audit finding F32): `label` is the accessible name for the checkbox -
// callers with more than one toggle on a page (a product list, one per row)
// need it to say which row's switch this is, since the visible "Disponibilidad"
// text next to it is a <p>, not a <label for>.
export default function ToggleSwitch({ isOn, onToggle, label, disabled = false }) {
  return (
    <label className={`flex items-center ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
      <input
        type='checkbox'
        aria-label={label}
        // Not the native `disabled`, which would drop the keyboard's focus every
        // time a switch waits for its own request.
        aria-disabled={disabled || undefined}
        className={`toggle border-red-600 bg-red-500 checked:bg-green-400 checked:text-green-800 checked:border-green-500 hover:bg-red-400 hover:border-red-600 checked:hover:bg-green-500 checked:hover:border-green-600 transition-all duration-200 ease-in-out ${
          disabled ? 'cursor-not-allowed opacity-50' : ''
        }`}
        checked={isOn}
        onChange={disabled ? () => {} : onToggle}
      />
    </label>
  );
}
