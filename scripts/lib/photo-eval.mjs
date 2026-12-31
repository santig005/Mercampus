// T-160: how the "product from a photo" evaluation scores an answer, and the
// answers of the methods with no model. Nothing here reads a file or the network.

const STOP_WORDS = new Set(['de', 'del', 'con', 'la', 'el', 'los', 'las', 'y', 'e', 'en', 'un', 'una', 'x']);

/** Words to compare: no accents, emoji, small words or plurals. */
export const words = text =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word && !STOP_WORDS.has(word))
    .map(word => (word.length > 4 ? word.replace(/(?<=[aeiou][nlrd])es$|s$/, '') : word));

/** 1 when both names have the same words, 0 when they share none (F1 of the words). */
export function nameScore(given, expected) {
  const [a, b] = [new Set(words(given)), new Set(words(expected))];
  const shared = [...a].filter(word => b.has(word)).length;
  return shared === 0 ? 0 : (2 * shared) / (a.size + b.size);
}

export const isRight = (category, item) => item.categories.includes(category);

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

const groupBy = (items, key) => {
  const groups = new Map();
  for (const item of items) {
    const name = key(item);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  return groups;
};

/** mulberry32: the same interval every time the same results are scored. */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The 95% interval of the mean, drawing whole sellers and not photos: the photos
 * of one seller look alike, so they are not independent evidence.
 */
export function intervalBySeller(rows, value, { draws = 4000, seed = 160 } = {}) {
  const sellers = [...groupBy(rows, row => row.item.seller).values()].map(group => ({
    total: group.reduce((sum, row) => sum + value(row), 0),
    count: group.length,
  }));
  const random = randomFrom(seed);
  const means = Array.from({ length: draws }, () => {
    let total = 0;
    let count = 0;
    for (let i = 0; i < sellers.length; i++) {
      const seller = sellers[Math.floor(random() * sellers.length)];
      total += seller.total;
      count += seller.count;
    }
    return total / count;
  }).sort((a, b) => a - b);
  return [means[Math.floor(draws * 0.025)], means[Math.floor(draws * 0.975)]];
}

/** `rows`: `{ item, category, name }`, what a method answered for each photo. */
export function scoreAnswers(rows) {
  const right = row => (isRight(row.category, row.item) ? 1 : 0);
  const categories = [...new Set(rows.flatMap(row => row.item.categories))].sort();
  const byCategory = Object.fromEntries(
    categories.map(category => {
      const own = rows.filter(row => row.item.categories.includes(category));
      return [category, { photos: own.length, right: mean(own.map(right)) }];
    })
  );
  const named = rows.filter(row => typeof row.name === 'string');
  return {
    photos: rows.length,
    category: mean(rows.map(right)),
    categoryInterval: intervalBySeller(rows, right),
    // Each category, and each seller, counts the same however many photos it has.
    categoryByCategory: mean(Object.values(byCategory).map(entry => entry.right)),
    categoryBySeller: mean(
      [...groupBy(rows, row => row.item.seller).values()].map(group => mean(group.map(right)))
    ),
    name: named.length === rows.length ? mean(rows.map(row => nameScore(row.name, row.item.name))) : null,
    byCategory,
  };
}

/** Everything a method may learn from when it answers for `item`. */
export const otherSellers = (items, item) => items.filter(other => other.seller !== item.seller);
export const otherPhotos = (items, item) => items.filter(other => other.id !== item.id);

export function mostCommonCategory(known) {
  const counts = new Map();
  for (const category of known.flatMap(item => item.categories)) {
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/** The category whose own word is in the name: "Galleta de Oreo" is Galletas. */
export function categoryNamedIn(name, known) {
  const inName = new Set(words(name));
  const categories = [...new Set(known.flatMap(item => item.categories))].sort();
  return (
    categories.find(category => words(category).some(word => inName.has(word))) ??
    mostCommonCategory(known)
  );
}

/** Naive Bayes over the words of the names of `known`. */
export function categoryLearntFromNames(name, known) {
  const seen = new Set(known.flatMap(item => words(item.name)));
  const asked = words(name).filter(word => seen.has(word));
  const categories = [...new Set(known.flatMap(item => item.categories))].sort();
  const scored = categories.map(category => {
    const own = known.filter(item => item.categories.includes(category));
    const all = own.flatMap(item => words(item.name));
    const score = asked.reduce(
      (sum, word) =>
        sum + Math.log((all.filter(other => other === word).length + 1) / (all.length + seen.size)),
      Math.log(own.length / known.length)
    );
    return { category, score };
  });
  return scored.sort((a, b) => b.score - a.score)[0].category;
}

const STEPS = 4;

/** How much of the photo is of each colour; `pixels` are RGB bytes in a row. */
export function colours(pixels) {
  const bins = new Array(STEPS ** 3).fill(0);
  const level = value => Math.min(STEPS - 1, Math.floor((value * STEPS) / 256));
  const count = pixels.length / 3;
  for (let i = 0; i < pixels.length; i += 3) {
    bins[level(pixels[i]) * STEPS * STEPS + level(pixels[i + 1]) * STEPS + level(pixels[i + 2])] +=
      1 / count;
  }
  return bins;
}

/** The known photo with the most similar colours. */
export function mostSimilar(item, known) {
  const shared = other =>
    item.colours.reduce((sum, value, i) => sum + Math.min(value, other.colours[i]), 0);
  return known.reduce((best, other) => (shared(other) > shared(best) ? other : best));
}
