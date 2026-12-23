'use client';

import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(handler);
  }, [value, delay]);

  return [debouncedValue, setDebouncedValue];
}

// What a text asks for: a single letter searches nothing.
const searchFor = text => (text.length >= 2 ? text : '');

// T-88 (audit finding F21): the placeholder used to be hardcoded to the
// antojos copy, so /marketplace asked for "tu antojo mas deseado" too. The
// `section` prop is the same one CategoryGrid and ProductGrid already take,
// so the three components on these pages are configured the same way.
// T-81: the copy itself moved into messages/{es,en}.json (namespace
// SearchBox) - this only picks which key goes with which section.
const PLACEHOLDER_KEYS = {
  antojos: 'placeholderAntojos',
  marketplace: 'placeholderMarketplace',
};

export default function SearchBox({ section = 'antojos', ref }) {
  const t = useTranslations('SearchBox');
  const router = useRouter();
  const searchParams = useSearchParams();

  // T-92 (audit finding F3): seeded from the URL, not from an empty string.
  // ProductGrid reads `product` off the query string one line later, so a
  // shared or reloaded /antojos?product=arepa has to arrive with the box
  // already holding "arepa" - otherwise the box and the listing disagree
  // about what is being searched.
  const [search, setSearch] = useState(() => searchParams.get('product') ?? '');
  const category = searchParams.get('category') || '';
  const sellerId = searchParams.get('sellerId') || '';
  // T-123: ProductGrid's availability filter lives in the URL too, and the
  // effect below rebuilds the whole query string - without this, typing a
  // search would silently switch the filter back to "both".
  const availability = searchParams.get('availability') || '';

  const [debouncedSearchValue, setDebouncedSearchValue] = useDebounce(search, 500);
  const placeholder = t(PLACEHOLDER_KEYS[section] ?? PLACEHOLDER_KEYS.antojos);

  // The other half of F3. This effect rebuilds the query string from the
  // component's own state, and on mount that state has not been typed by
  // anyone - so it used to push a URL with no `product` at all, wiping the
  // param it had just been handed. The search box wrote a URL the app could
  // not read back: shared links and reloads both came back unfiltered.
  const hasMounted = useRef(false);

  // T-204: Back and Forward bring their own search. The box takes its text, and
  // keeps the value so the effect below does not push it again before
  // `searchParams` has caught up. `null` once someone types.
  const fromHistory = useRef(null);

  const followSearch = useCallback(
    product => {
      const follow = text => (searchFor(text) === product ? text : product);
      fromHistory.current = product;
      setSearch(follow);
      setDebouncedSearchValue(follow);
    },
    [setDebouncedSearchValue]
  );

  useEffect(() => {
    const followAddress = () =>
      followSearch(new URLSearchParams(window.location.search).get('product') ?? '');
    window.addEventListener('popstate', followAddress);
    return () => window.removeEventListener('popstate', followAddress);
  }, [followSearch]);

  // T-219: for ProductGrid's "clear", which changes the address by itself.
  useImperativeHandle(
    ref,
    () => ({
      clear: () => {
        followSearch('');
        // A single letter searches nothing, so it would stay.
        setSearch('');
      },
    }),
    [followSearch]
  );

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }

    // T-200: the address already says this. Pushing it again after every
    // category click repeated the navigation, and the listing query with it.
    const product = searchFor(debouncedSearchValue);
    if (product === fromHistory.current) return;
    if (product === (searchParams.get('product') ?? '')) return;

    const params = new URLSearchParams();

    if (product) {
      params.set('product', product);
    }

    if (category) {
      params.set('category', category);
    }

    if (sellerId) {
      params.set('sellerId', sellerId);
    }

    if (availability) {
      params.set('availability', availability);
    }

    router.push(`?${params.toString()}`);
    // Not `searchParams`: going back from a search changes only `product`, and
    // reacting to that would push the search again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchValue, category, sellerId, availability, router]);

  return (
    <label className='input input-bordered flex items-center gap-2'>
      {/* T-93: the placeholder was the only thing naming this field, and a
          placeholder is not an accessible name - it also vanishes as soon as
          you type. Same string, so the label and the hint cannot drift. */}
      <input
        type='text'
        aria-label={placeholder}
        className='grow'
        value={search}
        onChange={e => {
          fromHistory.current = null;
          setSearch(e.target.value);
        }}
        placeholder={placeholder}
      />
      <svg
        xmlns='http://www.w3.org/2000/svg'
        viewBox='0 0 16 16'
        fill='currentColor'
        className='h-4 w-4 opacity-70'
      >
        <path
          fillRule='evenodd'
          d='M9.965 11.026a5 5 0 1 1 1.06-1.06l2.755 2.754a.75.75 0 1 1-1.06 1.06l-2.755-2.754ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z'
          clipRule='evenodd'
        />
      </svg>
    </label>
  );
}
