// T-224: a challenge is a link with a track and the points to beat. The points
// are only a goal to show: anybody can write another number in the address.
const SEED = /^[0-9a-z]{1,7}$/;
const POINTS = /^\d{1,7}$/;

export const newSeed = () => Math.floor(Math.random() * 2 ** 32);

export type Challenge = { seed: number; points: number };

export function readChallenge(params: { reto?: unknown; meta?: unknown }): Challenge | null {
  const { reto, meta } = params;
  if (typeof reto !== 'string' || typeof meta !== 'string') return null;
  if (!SEED.test(reto) || !POINTS.test(meta)) return null;
  const seed = parseInt(reto, 36);
  return seed < 2 ** 32 ? { seed, points: Number(meta) } : null;
}

export const challengeUrl = (origin: string, { seed, points }: Challenge) =>
  `${origin}/antojos/game?reto=${seed.toString(36)}&meta=${points}`;
