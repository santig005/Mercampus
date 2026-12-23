'use client';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { components } from 'react-select';

// T-217: react-select talks to screen readers in English unless told otherwise.
// Spread the result on every <Select>.

function MultiValueRemove(props) {
  const t = useTranslations('Select');
  const label = props.selectProps.getOptionLabel(props.data);
  return (
    <components.MultiValueRemove
      {...props}
      innerProps={{ ...props.innerProps, 'aria-label': t('remove', { label }) }}
    />
  );
}

// Outside the hook: a new object each render would remount the button.
const translatedComponents = { MultiValueRemove };

const joined = (...sentences) => sentences.filter(Boolean).join(' ');
const position = (list, item) => ({ index: list.indexOf(item) + 1, total: list.length });

export function useReactSelectA11y() {
  const t = useTranslations('Select');

  return useMemo(
    () => ({
      components: translatedComponents,
      screenReaderStatus: ({ count }) => t('results', { count }),
      ariaLiveMessages: {
        guidance: ({ context, isInitialFocus, isMulti, isSearchable, tabSelectsValue }) => {
          if (context === 'menu') {
            return joined(t('guideMenu'), tabSelectsValue && t('guideMenuTab'));
          }
          if (context === 'value') return t('guideValue');
          if (!isInitialFocus) return '';
          return joined(
            isSearchable && t('guideSearch'),
            t('guideOpen'),
            isMulti && t('guideChosen')
          );
        },
        onChange: ({ action, label = '', labels, isDisabled }) => {
          switch (action) {
            case 'deselect-option':
            case 'pop-value':
            case 'remove-value':
              return label && t('removed', { label });
            case 'clear':
              return t('cleared');
            case 'initial-input-focus':
              return labels.length > 0
                ? t('chosen', { count: labels.length, labels: labels.join(', ') })
                : '';
            case 'select-option':
              return t(isDisabled ? 'disabled' : 'selected', { label });
            default:
              return '';
          }
        },
        onFocus: ({ context, focused, label = '', options, selectValue, isDisabled, isSelected, isAppleDevice }) => {
          if (context === 'value') {
            return t('onValue', { label, ...position(selectValue, focused) });
          }
          // Elsewhere the option itself is read, through aria-activedescendant.
          if (!isAppleDevice) return '';
          return t('onOption', {
            label,
            ...position(options, focused),
            state: isDisabled ? 'disabled' : isSelected ? 'selected' : 'other',
          });
        },
        onFilter: ({ inputValue, resultsMessage }) =>
          inputValue ? t('filtered', { results: resultsMessage, search: inputValue }) : `${resultsMessage}.`,
      },
    }),
    [t]
  );
}
