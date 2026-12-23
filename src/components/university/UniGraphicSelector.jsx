'use client';
import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { universities } from '@/utils/resources/universities';
import { IoLocationSharp, IoInformationCircle } from 'react-icons/io5';
import { FaChevronDown } from 'react-icons/fa';

const UniGraphicSelector = ({ value, onUniversityChange }) => {
  const t = useTranslations('UniGraphicSelector');
  const [showTooltip, setShowTooltip] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleSelectUniversity = (university) => {
    onUniversityChange(university);
    setIsOpen(false);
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
      <label
        htmlFor='university'
        className='block text-sm font-medium text-gray-700 dark:text-base-content mr-2'
      >
        <IoLocationSharp className='inline-block w-5 h-5 text-gray-500 dark:text-base-content/70' />
      </label>
      <div className='relative flex-grow'>
        <button
          type='button'
          className={`flex items-center justify-between w-full min-h-12 pl-3 pr-11 py-2 text-sm border rounded-lg bg-base-100 text-base-content shadow-sm ${value !== 'Seleccionar Universidad' ? 'border-orange-500' : 'border-base-300'}`}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className='truncate mr-2'>{value}</span>

          <FaChevronDown className={`w-3 h-3 transition-transform duration-200 ${isOpen ? 'transform rotate-180' : ''}`} />
        </button>
        {isOpen && (
          <ul className='absolute z-10 mt-1 w-full bg-base-100 text-base-content border border-base-300 rounded-md shadow-lg max-h-60 overflow-y-auto'>
            {universities.map((uni) => (
              <li
                key={uni}
                className='px-4 py-2 text-sm hover:bg-base-200 cursor-pointer'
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
