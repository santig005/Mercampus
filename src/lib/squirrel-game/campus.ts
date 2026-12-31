// T-231: the campus at the sides of the road: which places there are, and their sizes in
// lanes. Their shapes are in `components/game/scenery.ts`, which brings Three.js.
export const SCENERY = ['library', 'arepas', 'faculty', 'jugos', 'billboard'] as const;
export type Scenery = (typeof SCENERY)[number];

/** `view` is how much fits in its picture, and `half`, how far it reaches to a side. */
export const PLACES: Record<Scenery, { view: number; half: number }> = {
  library: { view: 5.4, half: 2.2 },
  arepas: { view: 2.6, half: 0.95 },
  faculty: { view: 5, half: 1.75 },
  jugos: { view: 2.6, half: 0.95 },
  billboard: { view: 3.2, half: 1.15 },
};
