import { GARMENTS, isGarment } from '@/lib/squirrel-game/wardrobe';
import type { Garment } from '@/lib/squirrel-game/wardrobe';

/**
 * T-224: the rules of the squirrel game, with no canvas, clock or React.
 *
 * It is deterministic: one seed and the same moves on the same ticks always give
 * the same run. That is what lets a challenge link repeat a track, and the tests
 * play whole games. To keep it so, use only + - * / and Math.floor/min/max/abs
 * here (Math.sin and friends may differ between browsers), and never the clock.
 *
 * Units: metres and seconds. x is the lane (-1, 0, 1), z the distance ahead.
 */
export const STEP = 1 / 60;
/** How far ahead things appear. */
export const VIEW = 90;
export const POWER_SECONDS = 8;
/** With the jetpack: how long, and how high over the road. */
export const FLY_SECONDS = 7;
export const FLY_HEIGHT = 4;
const GARMENT_POINTS = 100;
export const MAX_MULTIPLIER = 5;
const COOKIES_PER_LEVEL = 10;

const START_SPEED = 16;
const TOP_SPEED = 36;
const ACCELERATION = 0.35;
const LANE_SPEED = 1 / 0.13;
const GRAVITY = 46;
const JUMP_SPEED = 14.2;
/** Above this, the squirrel clears a cone. */
const CONE_HEIGHT = 0.9;
const BEHIND = -4;
/** Where the first row is: far enough to look around, near enough not to wait. */
const FIRST_ROW = 38;

export type Obstacle = 'cone' | 'bin' | 'dog';
export const POWERS = ['magnet', 'coffee', 'card', 'jetpack'] as const;
export type Power = (typeof POWERS)[number];
export type Kind = Obstacle | Power | Garment | 'cookie';
export type Action = 'left' | 'right' | 'jump';
export type Thing = { id: number; kind: Kind; x: number; y: number; z: number };
export type GameEvent = 'jump' | 'cookie' | 'power' | 'garment' | 'saved' | 'crash';

export type Game = {
  random: number;
  nextId: number;
  tick: number;
  distance: number;
  speed: number;
  points: number;
  cookies: number;
  /** Cookies since the last hit; every ten raise the multiplier. */
  streak: number;
  lane: number;
  x: number;
  y: number;
  rise: number;
  /** A jump asked for just before landing still counts. */
  jumpWanted: number;
  magnet: number;
  coffee: number;
  jetpack: number;
  hasCard: boolean;
  /** Seconds left without collisions, after the card saved a hit and after a flight. */
  safe: number;
  isOver: boolean;
  /** Metres left until the next row appears, and until the next power. */
  nextRow: number;
  nextPower: number;
  /** The powers to come, so that none takes too long to appear. */
  bag: Power[];
  /** The same for the clothes, and those it found in this run. */
  nextGarment: number;
  chest: Garment[];
  found: Garment[];
  things: Thing[];
};

export const isObstacle = (kind: Kind): kind is Obstacle =>
  kind === 'cone' || kind === 'bin' || kind === 'dog';

export const multiplier = (game: Game) =>
  Math.min(MAX_MULTIPLIER, 1 + Math.floor(game.streak / COOKIES_PER_LEVEL));

/** How fast it goes, from 0 at the start to 1 at the top. */
export const rush = (game: Game) => (game.speed - START_SPEED) / (TOP_SPEED - START_SPEED);

export const score = (game: Game) => Math.floor(game.points);

export function createGame(seed: number): Game {
  const game: Game = {
    random: seed >>> 0,
    nextId: 1,
    tick: 0,
    distance: 0,
    speed: START_SPEED,
    points: 0,
    cookies: 0,
    streak: 0,
    lane: 0,
    x: 0,
    y: 0,
    rise: 0,
    jumpWanted: 0,
    magnet: 0,
    coffee: 0,
    jetpack: 0,
    hasCard: false,
    safe: 0,
    isOver: false,
    nextRow: 0,
    nextPower: 160,
    bag: [],
    nextGarment: 260,
    chest: [],
    found: [],
    things: [],
  };
  let z = FIRST_ROW;
  for (; z < VIEW; z += rowGap(game)) addRow(game, z);
  game.nextRow = z - VIEW;
  return game;
}

/** About one second between rows, a little less as it speeds up. */
const rowGap = (game: Game) => game.speed * 0.62 + 8;

/** mulberry32: whole numbers only, so every browser gets the same track. */
function random(game: Pick<Game, 'random'>): number {
  game.random = (game.random + 0x6d2b79f5) >>> 0;
  let t = game.random;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const pick = <T>(game: Pick<Game, 'random'>, options: readonly T[]): T =>
  options[Math.floor(random(game) * options.length)];

const add = (game: Game, kind: Kind, x: number, z: number, y = 0) =>
  game.things.push({ id: game.nextId++, kind, x, y, z });

function shuffle<T>(game: Game, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random(game) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** One of each before any comes again; the first time, the jetpack is the second. */
function nextPower(game: Game): Power {
  if (game.bag.length === 0) {
    game.bag = shuffle(game, [...POWERS]);
    if (game.distance < 1000) {
      game.bag = game.bag.filter(kind => kind !== 'jetpack');
      game.bag.splice(1, 0, 'jetpack');
    }
  }
  return game.bag.shift()!;
}

/** All of them in some order, and the crown always the last. */
function nextGarment(game: Game): Garment {
  if (game.chest.length === 0) {
    game.chest = [
      ...shuffle(
        game,
        GARMENTS.filter(kind => kind !== 'crown')
      ),
      'crown',
    ];
  }
  return game.chest.shift()!;
}

/**
 * One row across the three lanes. It can always be passed: a lane is free, or
 * it has a cone, which can be jumped.
 */
function addRow(game: Game, far = VIEW) {
  const difficulty = Math.min(1, game.distance / 1500);
  // The first ones get the obstacles, the last one is the way through.
  const lanes = shuffle(game, [-1, 0, 1]);

  const roll = random(game);
  const isWall = roll < 0.05 + 0.13 * difficulty;
  let blocked = 1;
  if (roll > 0.9) blocked = 0;
  else if (isWall || roll < 0.35 + 0.35 * difficulty) blocked = 2;

  for (let i = 0; i < blocked; i++) {
    add(game, pick(game, ['cone', 'bin', 'dog'] as const), lanes[i], far);
  }
  const way = lanes[2];
  if (isWall) add(game, 'cone', way, far);

  if (!isWall && game.nextPower <= 0) {
    game.nextPower = 240 + random(game) * 160;
    add(game, nextPower(game), way, far);
  } else if (!isWall && game.nextGarment <= 0) {
    game.nextGarment = 420 + random(game) * 260;
    add(game, nextGarment(game), way, far);
  } else if (random(game) < 0.65) {
    // Over a cone they draw the jump that clears it.
    const heights = isWall ? [0.9, 1.8, 2.2, 1.8, 0.9] : [0, 0, 0, 0, 0];
    heights.forEach((y, i) => add(game, 'cookie', way, far + (i - 2) * 2.2, y));
  }
}

/** Cookies up in the air for the whole flight, that go from lane to lane. */
function addSkyTrail(game: Game) {
  // With a copy of the luck: whoever does not take the jetpack has the same track ahead.
  const luck = { random: game.random };
  let lane = game.lane;
  let z = game.speed * 0.9;
  while (z < game.speed * (FLY_SECONDS - 0.7)) {
    for (let i = 0; i < 5; i++, z += 3) add(game, 'cookie', lane, z, FLY_HEIGHT);
    lane = lane === 0 ? pick(luck, [-1, 1]) : 0;
    z += game.speed * 0.12;
  }
}

function collect(game: Game, thing: Thing, events: GameEvent[]) {
  if (thing.kind === 'cookie') {
    game.cookies += 1;
    game.streak += 1;
    game.points += 10 * multiplier(game) * (game.coffee > 0 ? 2 : 1);
    events.push('cookie');
    return;
  }
  if (isGarment(thing.kind)) {
    game.found.push(thing.kind);
    game.points += GARMENT_POINTS;
    events.push('garment');
    return;
  }
  if (thing.kind === 'card') game.hasCard = true;
  else if (thing.kind === 'magnet') game.magnet = POWER_SECONDS;
  else if (thing.kind === 'jetpack') {
    game.jetpack = FLY_SECONDS;
    addSkyTrail(game);
  } else game.coffee = POWER_SECONDS;
  events.push('power');
}

/** Moves the game one tick. Changes `game` and says what happened. */
export function step(game: Game, actions: readonly Action[] = []): GameEvent[] {
  const events: GameEvent[] = [];
  if (game.isOver) return events;

  for (const action of actions) {
    if (action === 'left') game.lane = Math.max(-1, game.lane - 1);
    else if (action === 'right') game.lane = Math.min(1, game.lane + 1);
    else game.jumpWanted = 0.12;
  }

  game.tick += 1;
  game.speed = Math.min(TOP_SPEED, game.speed + ACCELERATION * STEP);
  const advance = game.speed * STEP;
  game.distance += advance;
  game.points += advance * (game.coffee > 0 ? 2 : 1);
  game.magnet = Math.max(0, game.magnet - STEP);
  game.coffee = Math.max(0, game.coffee - STEP);
  game.safe = Math.max(0, game.safe - STEP);
  if (game.jetpack > 0) {
    game.jetpack = Math.max(0, game.jetpack - STEP);
    // Whatever is under it when it comes down does not count.
    if (game.jetpack === 0) game.safe = 1.3;
  }

  const side = game.lane - game.x;
  game.x += Math.max(-LANE_SPEED * STEP, Math.min(LANE_SPEED * STEP, side));

  if (game.y === 0 && game.jumpWanted > 0) {
    game.rise = JUMP_SPEED;
    game.jumpWanted = 0;
    events.push('jump');
  }
  game.jumpWanted = Math.max(0, game.jumpWanted - STEP);
  if (game.jetpack > 0) {
    game.rise = 0;
    game.y += (FLY_HEIGHT - game.y) * 0.08;
  } else if (game.rise !== 0 || game.y > 0) {
    game.y = Math.max(0, game.y + game.rise * STEP);
    game.rise = game.y === 0 ? 0 : game.rise - GRAVITY * STEP;
  }

  const gone = new Set<number>();
  // A copy: the jetpack adds things in the middle of it.
  for (const thing of [...game.things]) {
    thing.z -= advance;
    if (thing.z < BEHIND) {
      gone.add(thing.id);
      continue;
    }
    if (game.magnet > 0 && thing.kind === 'cookie' && thing.z < 14) {
      thing.x += (game.x - thing.x) * 0.2;
      thing.y += (game.y - thing.y) * 0.2;
    }
    if (Math.abs(thing.z) > 0.8 || Math.abs(thing.x - game.x) > 0.55) continue;

    if (!isObstacle(thing.kind)) {
      if (Math.abs(thing.y - game.y) < 1.2) {
        collect(game, thing, events);
        gone.add(thing.id);
      }
    } else if (
      game.jetpack === 0 &&
      game.safe === 0 &&
      !(thing.kind === 'cone' && game.y > CONE_HEIGHT)
    ) {
      game.streak = 0;
      if (game.hasCard) {
        game.hasCard = false;
        game.safe = 1;
        gone.add(thing.id);
        events.push('saved');
      } else {
        game.isOver = true;
        events.push('crash');
        break;
      }
    }
  }
  if (gone.size > 0) game.things = game.things.filter(({ id }) => !gone.has(id));

  game.nextPower -= advance;
  game.nextGarment -= advance;
  game.nextRow -= advance;
  if (game.nextRow <= 0) {
    addRow(game);
    game.nextRow += rowGap(game);
  }
  return events;
}

/**
 * Plays by itself: it is behind the start screen, and it is how the tests know
 * that no track is impossible.
 */
export function autopilot(game: Game): Action[] {
  if (game.jetpack > 1) {
    const cookie = game.things.find(({ y, z }) => y > 2.5 && z > 0);
    if (!cookie || cookie.x === game.lane) return [];
    return [cookie.x < game.lane ? 'left' : 'right'];
  }
  const ahead = game.things.filter(({ kind, z }) => isObstacle(kind) && z > -0.8);
  if (ahead.length === 0) return [];

  const nearest = Math.min(...ahead.map(({ z }) => z));
  const row = ahead.filter(({ z }) => z - nearest < 1);
  const inLane = (lane: number) => row.find(({ x }) => x === lane);
  const lanes = [-1, 0, 1].sort((a, b) => Math.abs(a - game.lane) - Math.abs(b - game.lane));
  const target =
    lanes.find(lane => !inLane(lane)) ?? lanes.find(lane => inLane(lane)?.kind === 'cone');

  if (target !== undefined && target !== game.lane) return [target < game.lane ? 'left' : 'right'];
  if (inLane(game.lane) && nearest < game.speed * 0.25 && game.y === 0) return ['jump'];
  return [];
}
