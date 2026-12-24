import { useRef } from 'react';

import { pastedCode } from '@/lib/auth-forms';

const BOXES = [0, 1, 2, 3, 4, 5];

/**
 * The six boxes of an emailed code. `label` gives a box its name from its
 * number, and `onChange` gets the whole code.
 */
export default function CodeBoxes({ code, onChange, label, disabled, autoFocus = false }) {
  const boxes = useRef([]);

  const fill = digits => {
    onChange(digits);
    boxes.current[digits.length - 1].focus();
  };

  const handleInput = (event, index) => {
    // T-217: a phone's keyboard puts the whole code it offers in one box. `data`
    // is what was inserted, but not every browser fills it in; two digits in the
    // value are then somebody typing in a full box.
    const inserted = pastedCode(event.nativeEvent.data ?? '');
    const whole = pastedCode(event.target.value);
    if (inserted.length > 1) return fill(inserted);
    if (!inserted && whole.length > 2) return fill(whole);

    const digit = event.target.value.slice(0, 1);
    if (!/^\d*$/.test(digit)) return;
    const digits = code.split('');
    digits[index] = digit;
    onChange(digits.join(''));
    if (digit) boxes.current[index + 1]?.focus();
  };

  // Pasting the code in any box fills them all.
  const handlePaste = event => {
    event.preventDefault();
    const digits = pastedCode(event.clipboardData.getData('text'));
    if (digits) fill(digits);
  };

  const handleKeyDown = (event, index) => {
    if (event.key === 'Backspace' && !code[index]) boxes.current[index - 1]?.focus();
  };

  return (
    <div className='flex gap-2 justify-center mt-4'>
      {BOXES.map(index => (
        <input
          key={index}
          ref={element => {
            boxes.current[index] = element;
          }}
          // Not type=number, where one-time-code is not allowed, and no
          // maxLength, which would cut an offered code to its first digit.
          type='text'
          inputMode='numeric'
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={label(index + 1)}
          className='text-2xl size-12 p-2 rounded-lg border border-base-content/55 focus-within:shadow-md focus-within:border-primary text-center'
          value={code[index] || ''}
          onChange={event => handleInput(event, index)}
          onKeyDown={event => handleKeyDown(event, index)}
          onPaste={handlePaste}
          autoFocus={autoFocus && index === 0}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
