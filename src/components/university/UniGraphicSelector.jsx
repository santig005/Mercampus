'use client';
import React, { useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { universities } from '@/utils/resources/universities';
import { IoLocationSharp, IoInformationCircle } from 'react-icons/io5';
import { FaChevronDown } from 'react-icons/fa';

const UniGraphicSelector = ({ value, onUniversityChange, ref }) => {
  const t = useTranslations('UniGraphicSelector');
  const [showTooltip, setShowTooltip] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  // The option the keyboard is on; -1 while the mouse is being used.
  const [activeIndex, setActiveIndex] = useState(-1);
  const id = useId();
  const optionId = index => `${id}-option-${index}`;
  const buttonRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (isOpen) listRef.current.focus();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      listRef.current.children[activeIndex].scrollIntoView?.({ block: 'nearest' });
    }
  }, [isOpen, activeIndex]);

  const open = withKeyboard => {
    setActiveIndex(withKeyboard ? Math.max(universities.indexOf(value), 0) : -1);
    setIsOpen(true);
  };

  useImperativeHandle(ref, () => ({ open: () => open(true) }));

  const close = () => {
    buttonRef.current.focus();
    setIsOpen(false);
  };

  const handleSelectUniversity = (university) => {
    onUniversityChange(university);
    close();
  };

  const handleButtonKeyDown = event => {
    if (isOpen || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    open(true);
  };

  const handleListKeyDown = event => {
    const last = universities.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        setActiveIndex(index => Math.min(index + 1, last));
        break;
      case 'ArrowUp':
        setActiveIndex(index => Math.max(index - 1, 0));
        break;
      case 'Home':
        setActiveIndex(0);
        break;
      case 'End':
        setActiveIndex(last);
        break;
      case 'Enter':
      case ' ':
        if (activeIndex >= 0) handleSelectUniversity(universities[activeIndex]);
        else close();
        break;
      case 'Escape':
        close();
        break;
      case 'Tab':
        // Not prevented: Tab goes on from the button, not from a removed list.
        close();
        return;
      default:
        return;
    }
    event.preventDefault();
  };

  const toggleTooltip = () => {
    setShowTooltip((prev) => !prev);
    if (!showTooltip) {
      setTimeout(() => setShowTooltip(false), 5000);
    }
  };

  return (
    <div className='relative flex items-center'>
      {/* T-73: dark:text-*, no bg-* propio - esta fila vive sobre la
          cabecera de Layout.jsx (dark:bg-base-200), no tiene su propia
          superficie. */}
      <span
        id={`${id}-label`}
        className='block text-sm font-medium text-gray-700 dark:text-base-content mr-2'
      >
        <IoLocationSharp className='inline-block w-5 h-5 text-gray-500 dark:text-base-content/70' />
        <span className='sr-only'>{t('label')}</span>
      </span>
      <div className='relative flex-grow'>
        <button
          ref={buttonRef}
          id={`${id}-button`}
          type='button'
          aria-labelledby={`${id}-label ${id}-button`}
          aria-haspopup='listbox'
          aria-expanded={isOpen}
          aria-controls={isOpen ? `${id}-list` : undefined}
          className='flex items-center justify-between w-full min-h-12 pl-3 pr-11 py-2 text-sm border border-base-content/55 rounded-lg bg-base-100 text-base-content shadow-sm'
          // Keeps focus in the open list, so this click closes it instead of
          // closing it on blur and opening it again.
          onMouseDown={event => isOpen && event.preventDefault()}
          // detail is 0 when the click comes from Enter or Space.
          onClick={event => (isOpen ? close() : open(event.detail === 0))}
          onKeyDown={handleButtonKeyDown}
        >
          <span className='truncate mr-2'>{value}</span>

          <FaChevronDown className={`w-3 h-3 transition-transform duration-200 ${isOpen ? 'transform rotate-180' : ''}`} />
        </button>
        {isOpen && (
          <ul
            ref={listRef}
            id={`${id}-list`}
            role='listbox'
            tabIndex={-1}
            aria-labelledby={`${id}-label`}
            aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
            onKeyDown={handleListKeyDown}
            onBlur={() => setIsOpen(false)}
            className='absolute z-10 mt-1 w-full bg-base-100 text-base-content border border-base-300 rounded-md shadow-lg max-h-60 overflow-y-auto'
          >
            {universities.map((uni, index) => (
              <li
                key={uni}
                id={optionId(index)}
                role='option'
                aria-selected={uni === value}
                className={`px-4 py-2 text-sm hover:bg-base-200 cursor-pointer ${
                  index === activeIndex
                    ? 'bg-base-200 outline outline-2 -outline-offset-2 outline-base-content'
                    : ''
                }`}
                onClick={() => handleSelectUniversity(uni)}
              >
                {uni}
              </li>
            ))}
          </ul>
        )}

        <button
          type='button'
          onClick={toggleTooltip}
          className='absolute right-0 top-1/2 transform -translate-y-1/2 size-11 flex items-center justify-center'
          aria-label={t('infoAria')}
        >
          <IoInformationCircle
            className='h-5 w-5 text-yellow-500'
          >
          </IoInformationCircle>

        </button>

        {showTooltip && (

          <div className='absolute top-full right-2 mt-2 w-64 p-2 bg-base-100 text-base-content border border-base-300 rounded-lg shadow-lg text-sm'>
            {t('disclaimer')}
          </div>
        )}
      </div>
    </div>
  );
};

export default UniGraphicSelector;
