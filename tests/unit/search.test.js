import { describe, expect, it } from 'vitest';

import { buildProductSearch } from '@/server/products/productSearch';
import { escapeRegex, searchWords, wordRegex } from '@/utils/lib/search';

import { PRODUCTS, SEARCHES, STORES } from '../search-cases.js';

// Only the word rules: which stores and sections may be seen is the query's.
const visible = PRODUCTS.filter(
  ({ store, section }) => ['parche', 'ines'].includes(store) && section === 'antojos'
);

const find = text => {
  const patterns = searchWords(text).map(wordRegex);
  return visible
    .filter(({ name, category, store }) =>
      patterns.every(pattern =>
        [name, category, STORES[store].businessName].some(stored => pattern.test(stored))
      )
    )
    .map(({ name }) => name);
};

describe('search words (T-211)', () => {
  it.each(SEARCHES.filter(([text]) => searchWords(text).length > 0))(
    '%j finds %j (%s)',
    (text, expected) => {
      expect(find(text)).toEqual(expected);
    }
  );

  it('a plural and its singular find each other, typed or stored', () => {
    for (const [singular, plural] of [
      ['brownie', 'brownies'],
      ['empanada', 'empanadas'],
      ['alfajor', 'alfajores'],
      ['limón', 'limones'],
      ['pan', 'panes'],
      ['nuez', 'nueces'],
    ]) {
      expect(wordRegex(searchWords(plural)[0]).test(singular)).toBe(true);
      expect(wordRegex(searchWords(singular)[0]).test(plural)).toBe(true);
    }
  });

  it('text with no letter or digit has no words', () => {
    for (const text of ['', '   ', '¿?', '.*', '$', '🍕']) {
      expect(searchWords(text)).toEqual([]);
      expect(buildProductSearch(text, [])).toBeNull();
    }
  });

  it('limits the length and the number of words', () => {
    expect(searchWords('a'.repeat(5000))[0]).toHaveLength(100);
    expect(searchWords('a b c d e f g h i j k')).toHaveLength(8);
  });

  it('connecting words do not use up the limit', () => {
    expect(searchWords('de del la el los las con en para jugo')).toEqual(['jugo']);
  });

  it('writes no \\u escape in the pattern, which MongoDB rejects', () => {
    expect(wordRegex('limones').source).not.toContain('\\u');
  });

  it('escapes every special character', () => {
    const special = '.*+?^${}()|[]\\';
    expect(new RegExp(`^${escapeRegex(special)}$`).test(special)).toBe(true);
  });
});
