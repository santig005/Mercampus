// T-230: what the squirrel finds on its way and keeps. It lasts from one run to the
// next, so it is saved in the browser of whoever plays.

export type Place = 'head' | 'face' | 'side';
const PLACES = {
  cap: 'head',
  vueltiao: 'head',
  graduation: 'head',
  headphones: 'head',
  crown: 'head',
  glasses: 'face',
  mochila: 'side',
} as const satisfies Record<string, Place>;

export type Garment = keyof typeof PLACES;
export const GARMENTS = Object.keys(PLACES) as Garment[];
export const isGarment = (kind: string): kind is Garment => Object.hasOwn(PLACES, kind);

export type Wardrobe = {
  owned: Garment[];
  /** One for each place at most. */
  on: Garment[];
};
export const EMPTY: Wardrobe = { owned: [], on: [] };

const garmentsIn = (list: unknown) =>
  Array.isArray(list) ? GARMENTS.filter(garment => list.includes(garment)) : [];

/** What was saved, which anybody can edit: only what exists, and only what it has. */
export function readWardrobe(saved: unknown): Wardrobe {
  const { owned, on } = (saved ?? {}) as { owned?: unknown; on?: unknown };
  const has = garmentsIn(owned);
  const worn = garmentsIn(on).filter(garment => has.includes(garment));
  return {
    owned: has,
    on: worn.filter((garment, i) => worn.findIndex(o => PLACES[o] === PLACES[garment]) === i),
  };
}

const wear = ({ owned, on }: Wardrobe, garment: Garment): Wardrobe => ({
  owned,
  on: [...on.filter(other => PLACES[other] !== PLACES[garment]), garment],
});

/** It finds one, and puts it on. */
export const find = (wardrobe: Wardrobe, garment: Garment): Wardrobe =>
  wear({ ...wardrobe, owned: [...new Set([...wardrobe.owned, garment])] }, garment);

/** Puts on one of its own, or takes it off. */
export function change(wardrobe: Wardrobe, garment: Garment): Wardrobe {
  if (!wardrobe.owned.includes(garment)) return wardrobe;
  if (!wardrobe.on.includes(garment)) return wear(wardrobe, garment);
  return { ...wardrobe, on: wardrobe.on.filter(other => other !== garment) };
}
