'use client';

import { formatPhone, formatValue, parseIfJSON } from '@/utils/utilFn';
import { toNationalPhone } from '@/lib/phone';
import RequiredMark from '@/components/general/RequiredMark';
import Flag from '@public/images/Flag_of_Colombia.svg';
import React, { useEffect, useId, useRef, useState } from 'react';

export default function InputFields({
  title,
  type,
  placeholder,
  secureText = false,
  className,
  value,
  onChange,
  name,
  id,
  markRequired = false,
  ...props
}) {
  // T-93 (audit finding F8): the title used to render as a <p>, so every form
  // built on this component - login, register, PQRS, seller registration,
  // product add and edit - showed label text that was associated with nothing.
  // The field leaned on `placeholder` for its accessible name, and a
  // placeholder disappears the moment you type. useId() because the same
  // component renders many times on one page; an explicit `id` prop still
  // wins, so a caller that needs a known id keeps working.
  // T-96 (audit findings F19/F45): every input and textarea used to hardcode
  // `bg-[#f0f5fa]`, a light panel colour, while the typed value kept the
  // theme's text colour. In dark mode that put light text on a light box -
  // 1.13:1 on the seller forms - so a signed-in seller couldn't read their
  // own business name or phone number. `bg-base-200`/`text-base-content`
  // flip with the theme like every other surface in the app.
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const textAreaRef = useRef(null);
  // T-198: what this field is comes from `type` and `name`. It used to be read
  // off the label, so the English forms lost their phone and price formatting.
  const isPrice = name === 'price';
  const [phoneTouched, setPhoneTouched] = useState(false);
  const validNumber = !phoneTouched || toNationalPhone(value).length === 10;
  // A stored description may be JSON-encoded, one being typed never is:
  // decoding "12 " would eat its space.
  const [typedValue, setTypedValue] = useState(null);
  const textValue = value === typedValue ? value : parseIfJSON(value);

  const handlePriceChange = e => {
    const rawValue = e.target.value.replace(/\D/g, ''); // Strip non-numeric characters
    const numericValue = rawValue ? parseInt(rawValue, 10) : 0;

    onChange({ target: { name, value: numericValue.toString() } });
  };

  const handleChange = e => {
    resize(e.target);
    setTypedValue(e.target.value);
    if (onChange) {
      onChange(e); // If the parent component owns the state, hand it over.
    }
  };

  const resize = element => {
    requestAnimationFrame(() => {
      element.style.height = 'auto';
      element.style.height = `${element.scrollHeight}px`;
    });
  };

  const handlePhoneChange = e => {
    setPhoneTouched(true);
    if (!onChange) return;
    // With no digits left, avoid leaving stray characters behind. The name is
    // passed by hand: it is a getter, so spreading e.target drops it.
    const isEmpty = !/\d/.test(e.target.value);
    onChange(isEmpty ? { target: { name, value: '' } } : e);
  };

  useEffect(() => {
    if (textAreaRef.current) resize(textAreaRef.current);
  }, [value]);

  const label = (
    <label className='text' htmlFor={fieldId}>
      {title}
    </label>
  );

  return (
    <div className='flex flex-col gap-1'>
      {markRequired ? (
        <div className='flex gap-1'>
          {label}
          <RequiredMark />
        </div>
      ) : (
        label
      )}
      <div className='flex justify-center items-center gap-2'>
        {name === 'instagramUser' && <p>@</p>}
        {type === 'textarea' ? (
          <textarea
            ref={textAreaRef}
            id={fieldId}
            className={`bg-base-200 text-base-content min-h-10 px-4 py-3 rounded-lg input resize-none w-full overflow-hidden ${className}`}
            placeholder={placeholder}
            value={textValue ?? ''}
            onChange={handleChange}
            autoComplete='off'
            autoSave='off'
            name={name}
            {...props}
          />
        ) : type === 'tel' ? (
          <div className='flex items-center flex-grow'>
            <div className='rounded-l-md overflow-hidden h-12 w-16 pointer-events-none'>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={Flag.src} alt='' className='h-full w-full' />
            </div>
            <input
              id={fieldId}
              type={type}
              className={`bg-base-200 text-base-content min-h-10 px-4 rounded-none rounded-r-md input w-full ${
                validNumber
                  ? 'focus-within:border-green-500 border-green-500'
                  : 'focus-within:border-red-500 border-red-500'
              } ${className} ${secureText ? 'tracking-wide' : ''}`}
              placeholder={placeholder}
              value={formatPhone(value)}
              onChange={handlePhoneChange}
              name={name}
              autoComplete='off'
              autoSave='off'
              pattern='\(\d{3}\) \d{3}-\d{4}'
              {...props}
            />
          </div>
        ) : (
          <input
            id={fieldId}
            name={name}
            type={type}
            className={`bg-base-200 text-base-content min-h-10 px-4 rounded-lg input w-full ${className} ${
              secureText ? 'tracking-wide' : ''
            }`}
            placeholder={placeholder}
            value={isPrice ? formatValue(value) : value ?? ''}
            onChange={isPrice ? handlePriceChange : handleChange}
            inputMode={isPrice ? 'numeric' : undefined}
            {...props}
          />
        )}
      </div>
    </div>
  );
}
