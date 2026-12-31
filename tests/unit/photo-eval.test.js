import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { antojosCategories } from '@/utils/resources/categories';
import {
  categoryLearntFromNames,
  categoryNamedIn,
  colours,
  intervalBySeller,
  mostCommonCategory,
  mostSimilar,
  nameScore,
  otherPhotos,
  otherSellers,
  scoreAnswers,
  words,
} from '../../scripts/lib/photo-eval.mjs';

const product = (id, seller, name, categories, extra) => ({ id, seller, name, categories, ...extra });
const COOKIE = product('1', 's1', 'Galleta de Oreo', ['Galletas']);
const COOKIES = product('2', 's1', 'Galletas de avena 🍪', ['Galletas', 'Repostería']);
const BROWNIE = product('3', 's2', 'Brownie de Milo', ['Repostería']);
const MANGO = product('4', 's3', 'Mango biche', ['Frutas']);
const ALL = [COOKIE, COOKIES, BROWNIE, MANGO];

describe('comparing names', () => {
  it('ignores accents, case, emoji, small words and plurals', () => {
    expect(words('Galletas de Limón 🍋 con Azúcar')).toEqual(['galleta', 'limon', 'azucar']);
    expect(words('Postres y limones')).toEqual(['postre', 'limon']);
  });

  it('goes from nothing shared to the same words, and punishes extra ones', () => {
    expect(nameScore('Brownie', 'Galleta de Oreo')).toBe(0);
    expect(nameScore('GALLETAS DE OREO', 'Galleta de Oreo')).toBe(1);
    expect(nameScore('Galleta', 'Galleta de Oreo')).toBeCloseTo(2 / 3);
    expect(nameScore('Galleta de Oreo con chocolate blanco', 'Galleta de Oreo')).toBeCloseTo(4 / 6);
    expect(nameScore('', 'Galleta')).toBe(0);
  });
});

describe('scoring answers', () => {
  const answer = (item, category, name) => ({ item, category, name });

  it('any category of the seller is right', () => {
    const { category } = scoreAnswers([
      answer(COOKIES, 'Repostería', 'x'),
      answer(COOKIES, 'Galletas', 'x'),
      answer(COOKIES, 'Frutas', 'x'),
    ]);
    expect(category).toBeCloseTo(2 / 3);
  });

  it('always saying the common one looks good only in the plain average', () => {
    const many = Array.from({ length: 8 }, (_, i) => product(`c${i}`, 's1', 'Galleta', ['Galletas']));
    const scores = scoreAnswers([...many, BROWNIE, MANGO].map(item => answer(item, 'Galletas', 'x')));

    expect(scores.category).toBeCloseTo(0.8);
    expect(scores.categoryByCategory).toBeCloseTo(1 / 3);
    expect(scores.categoryBySeller).toBeCloseTo(1 / 3);
    expect(scores.byCategory.Frutas).toEqual({ photos: 1, right: 0 });
  });

  it('has no name score if the method gives no names', () => {
    expect(scoreAnswers([answer(MANGO, 'Frutas')]).name).toBeNull();
  });

  it('the interval is wider when the same photos come from fewer sellers', () => {
    const rows = sellers =>
      Array.from({ length: 40 }, (_, i) => ({
        item: product(`${i}`, `s${i % sellers}`, 'x', ['Galletas']),
        // Half of the sellers are always right: photos of one seller go together.
        right: i % sellers < sellers / 2 ? 1 : 0,
      }));
    const width = sellers => {
      const [low, high] = intervalBySeller(rows(sellers), row => row.right);
      return high - low;
    };
    expect(width(4)).toBeGreaterThan(width(40) * 1.5);
    expect(intervalBySeller(rows(8), row => row.right)).toEqual(
      intervalBySeller(rows(8), row => row.right)
    );
  });
});

describe('what a method may learn from', () => {
  it('never the seller it answers for', () => {
    expect(otherSellers(ALL, COOKIE)).toEqual([BROWNIE, MANGO]);
    expect(otherPhotos(ALL, COOKIE)).toEqual([COOKIES, BROWNIE, MANGO]);
  });
});

describe('the methods with no model', () => {
  it('the most common category', () => {
    expect(mostCommonCategory([COOKIE, COOKIES, MANGO])).toBe('Galletas');
  });

  it('the category named in the name, or the most common', () => {
    expect(categoryNamedIn('Galleta de Nutella', ALL)).toBe('Galletas');
    expect(categoryNamedIn('Empanada', [COOKIE, COOKIES, MANGO])).toBe('Galletas');
  });

  it('the category learnt from the words of other names', () => {
    expect(categoryLearntFromNames('Brownie de Nutella', ALL)).toBe('Repostería');
    expect(categoryLearntFromNames('Mango maduro', ALL)).toBe('Frutas');
  });

  it('the photo with the most similar colours', () => {
    const flat = (...rgb) => colours(Array.from({ length: 30 }, (_, i) => rgb[i % 3]));
    const red = { ...COOKIE, colours: flat(250, 10, 10) };
    const green = { ...MANGO, colours: flat(10, 250, 10) };
    const almostRed = { ...BROWNIE, colours: flat(230, 20, 5) };

    expect(red.colours.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1);
    expect(mostSimilar(almostRed, [green, red])).toBe(red);
  });
});

describe('the snapshot', () => {
  const { items } = JSON.parse(readFileSync('evals/product-photo/dataset.json', 'utf8'));

  it('has only what the evaluation needs, and nothing that says who sells', () => {
    for (const item of items) {
      expect(Object.keys(item)).toEqual(['id', 'seller', 'name', 'categories', 'image']);
      expect(item.seller).toMatch(/^s\d\d$/);
      expect(`${item.name}`).not.toMatch(/\d{7,}|@|https?:/);
    }
  });

  it('has each product once, with categories that the app still has', () => {
    expect(new Set(items.map(({ id }) => id)).size).toBe(items.length);
    for (const { categories } of items) {
      expect(categories.length).toBeGreaterThan(0);
      expect(antojosCategories).toEqual(expect.arrayContaining(categories));
    }
  });
});
