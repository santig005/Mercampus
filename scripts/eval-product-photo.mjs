#!/usr/bin/env node
// T-160. Scores ways of filling in a product from its photo, against what the
// sellers wrote. On demand only: it needs the network, so it is not in `verify`.
//
//   npm run eval:photo                       score every method, write the report
//   npm run eval:photo -- --freeze <origin>  take the snapshot again from the public
//                                            catalogue. Old and new reports can no
//                                            longer be compared after that.

import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import sharp from 'sharp';

import {
  categoryLearntFromNames,
  categoryNamedIn,
  colours,
  mostCommonCategory,
  mostSimilar,
  otherPhotos,
  otherSellers,
  scoreAnswers,
} from './lib/photo-eval.mjs';

const FOLDER = new URL('../evals/product-photo/', import.meta.url);
const SNAPSHOT = new URL('dataset.json', FOLDER);
const REPORT = new URL('baselines.json', FOLDER);
const AT_ONCE = 8;

async function freeze(origin) {
  const products = [];
  let cursor = null;
  do {
    const query = new URLSearchParams({ section: 'antojos', limit: '50', ...(cursor && { cursor }) });
    const response = await fetch(new URL(`/api/products?${query}`, origin));
    if (!response.ok) throw new Error(`The catalogue answered ${response.status}`);
    const page = await response.json();
    products.push(...page.products);
    cursor = page.nextCursor;
  } while (cursor);

  // Three old products keep one category as text and not as a list.
  const listOf = category => [category ?? []].flat().filter(Boolean);
  const usable = products
    .filter(({ category, images }) => listOf(category).length > 0 && images?.length > 0)
    .sort((a, b) => a._id.localeCompare(b._id));
  // Which photos share a seller matters; who it is does not.
  const sellers = [...new Set(usable.map(({ sellerId }) => sellerId._id))];
  const items = usable.map(product => ({
    id: product._id,
    seller: `s${String(sellers.indexOf(product.sellerId._id) + 1).padStart(2, '0')}`,
    name: product.name.trim(),
    categories: listOf(product.category),
    image: product.images[0],
  }));
  const taken = new Date().toISOString().slice(0, 10);
  writeFileSync(SNAPSHOT, `${JSON.stringify({ taken, items }, null, 2)}\n`);
  console.log(`${items.length} products of ${sellers.length} sellers; ${products.length - items.length} left out.`);
}

async function withColours(items) {
  const queue = [...items];
  const ready = new Map();
  const missing = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const response = await fetch(`${item.image}?tr=w-256,h-256,c-at_max`);
        if (!response.ok) {
          missing.push(item.id);
          continue;
        }
        const pixels = await sharp(Buffer.from(await response.arrayBuffer()))
          .rotate()
          .resize(64, 64, { fit: 'cover' })
          .removeAlpha()
          .toColourspace('srgb')
          .raw()
          .toBuffer();
        ready.set(item.id, { ...item, colours: colours(pixels) });
      }
    })
  );
  // In the snapshot's order, not in the order they arrived: ties must not move.
  return { items: items.map(({ id }) => ready.get(id)).filter(Boolean), missing };
}

// `known` is what each may learn from. Only the second one sees photos of the
// same seller: it is there to show how much that would flatter a method.
const METHODS = [
  {
    id: 'most-common',
    from: 'nothing',
    known: otherSellers,
    answer: (item, known) => {
      const category = mostCommonCategory(known);
      return { category, name: category };
    },
  },
  {
    id: 'similar-colours-same-seller-allowed',
    from: 'photo',
    known: otherPhotos,
    answer: (item, known) => {
      const { categories, name } = mostSimilar(item, known);
      return { category: categories[0], name };
    },
  },
  {
    id: 'similar-colours',
    from: 'photo',
    known: otherSellers,
    answer: (item, known) => {
      const { categories, name } = mostSimilar(item, known);
      return { category: categories[0], name };
    },
  },
  {
    id: 'category-word-in-name',
    from: 'name',
    known: otherSellers,
    answer: (item, known) => ({ category: categoryNamedIn(item.name, known) }),
  },
  {
    id: 'learnt-from-names',
    from: 'name',
    known: otherSellers,
    answer: (item, known) => ({ category: categoryLearntFromNames(item.name, known) }),
  },
];

const rounded = value =>
  JSON.parse(JSON.stringify(value, (key, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));

async function run() {
  const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
  const { items, missing } = await withColours(snapshot.items);
  if (missing.length > 0) console.warn(`${missing.length} photos no longer exist:`, missing.join(', '));

  const results = METHODS.map(({ id, from, known, answer }) => {
    const start = performance.now();
    const rows = items.map(item => ({ item, ...answer(item, known(items, item)) }));
    const milliseconds = (performance.now() - start) / items.length;
    return { id, from, milliseconds, scores: scoreAnswers(rows) };
  });

  const percent = value => (value === null ? '-' : `${Math.round(value * 100)}%`);
  console.table(
    Object.fromEntries(
      results.map(({ id, from, scores }) => [
        id,
        {
          from,
          category: percent(scores.category),
          '95%': scores.categoryInterval.map(percent).join(' to '),
          'by category': percent(scores.categoryByCategory),
          'by seller': percent(scores.categoryBySeller),
          name: percent(scores.name),
        },
      ])
    )
  );
  // Without the times: they change on each run and would hide a real change.
  const report = {
    snapshot: snapshot.taken,
    missing,
    results: results.map(({ id, from, scores }) => ({ id, from, scores })),
  };
  writeFileSync(REPORT, `${JSON.stringify(rounded(report), null, 2)}\n`);
}

const [flag, origin] = process.argv.slice(2);
await (flag === '--freeze' ? freeze(origin) : run());
