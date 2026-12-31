import { describe, expect, it } from 'vitest';

import {
  autopilot,
  createGame,
  FLY_HEIGHT,
  FLY_SECONDS,
  isObstacle,
  multiplier,
  POWER_SECONDS,
  POWERS,
  score,
  STEP,
  step,
} from '@/lib/squirrel-game/engine';
import { GARMENTS } from '@/lib/squirrel-game/wardrobe';

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const seconds = n => Math.round(n / STEP);

/** A game with an empty track, to place one thing at a time. */
const emptyTrack = () => ({ ...createGame(1), things: [], nextRow: Infinity });
const put = (game, kind, { x = 0, y = 0, z = 1 } = {}) =>
  game.things.push({ id: game.nextId++, kind, x, y, z });
const run = (game, ticks, actions = {}) => {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(game, actions[i]));
  return events;
};

describe('the track', () => {
  it('can always be passed: the autopilot runs two minutes on every seed', () => {
    for (const seed of SEEDS) {
      const game = createGame(seed);
      for (let i = 0; i < seconds(120) && !game.isOver; i++) {
        // Without the card, so that a bad row cannot hide behind it.
        game.hasCard = false;
        step(game, autopilot(game));
      }
      expect(game.isOver, `seed ${seed} at ${Math.floor(game.distance)} m`).toBe(false);
    }
  });

  it('ends the game of whoever does not move', () => {
    const still = SEEDS.filter(seed => {
      const game = createGame(seed);
      run(game, seconds(60));
      return game.isOver;
    });
    expect(still).toEqual(SEEDS);
  });

  it('is the same for the same seed and moves, and another for another seed', () => {
    const play = seed => {
      const game = createGame(seed);
      for (let i = 0; i < seconds(30); i++) step(game, autopilot(game));
      return game;
    };
    expect(play(42)).toEqual(play(42));
    expect(score(play(42))).not.toBe(score(play(43)));
  });

  it('forgets what was left behind', () => {
    const game = createGame(5);
    for (let i = 0; i < seconds(60); i++) step(game, autopilot(game));
    // A flight has close to fifty cookies of its own.
    expect(game.things.length).toBeLessThan(120);
  });
});

describe('moving', () => {
  it('stays inside the three lanes', () => {
    const game = emptyTrack();
    run(game, 30, { 0: ['left', 'left', 'left'] });
    expect(game.x).toBe(-1);
    run(game, 40, { 0: ['right', 'right', 'right', 'right'] });
    expect(game.x).toBe(1);
  });

  it('jumps, lands, and keeps a jump asked for just before landing', () => {
    const game = emptyTrack();
    expect(run(game, 1, { 0: ['jump'] })).toEqual(['jump']);
    while (game.y > 0.5 || game.rise > 0) step(game);
    expect(run(game, 10, { 0: ['jump'] })).toEqual(['jump']);
    run(game, seconds(1));
    expect(game.y).toBe(0);
  });
});

describe('hitting something', () => {
  it.each(['cone', 'bin', 'dog'])('ends the game: %s', kind => {
    const game = emptyTrack();
    put(game, kind);
    expect(run(game, 10)).toEqual(['crash']);
    const points = score(game);
    run(game, 60);
    expect(score(game)).toBe(points);
  });

  it('a jump clears a cone, but not a bin or a dog', () => {
    for (const kind of ['cone', 'bin', 'dog']) {
      const game = emptyTrack();
      put(game, kind, { z: 4 });
      run(game, seconds(1), { 0: ['jump'] });
      expect(game.isOver, kind).toBe(kind !== 'cone');
    }
  });

  it('does not count in another lane', () => {
    const game = emptyTrack();
    put(game, 'dog', { x: 1 });
    run(game, 30);
    expect(game.isOver).toBe(false);
  });

  it('the student card saves one hit, and only one', () => {
    const game = { ...emptyTrack(), hasCard: true, streak: 20 };
    put(game, 'dog');
    expect(run(game, 10)).toEqual(['saved']);
    expect(game).toMatchObject({ isOver: false, hasCard: false, streak: 0 });
    run(game, seconds(1.1));
    put(game, 'dog');
    expect(run(game, 10)).toEqual(['crash']);
  });
});

describe('the jetpack', () => {
  const takeOff = () => {
    const game = emptyTrack();
    put(game, 'jetpack');
    expect(run(game, 10)).toEqual(['power']);
    return game;
  };

  it('flies over everything, and lands on its feet', () => {
    const game = takeOff();
    for (let z = 5; z < 320; z += 5) put(game, 'dog', { z });
    run(game, seconds(FLY_SECONDS / 2));
    expect(game.y).toBeCloseTo(FLY_HEIGHT, 1);
    // There is a dog every five metres, also where it comes down.
    run(game, seconds(FLY_SECONDS / 2 + 0.8));
    expect(game).toMatchObject({ isOver: false, y: 0, jetpack: 0 });
    run(game, seconds(1));
    expect(game.isOver).toBe(true);
  });

  it('finds cookies up there, all within reach', () => {
    const game = takeOff();
    const inTheSky = game.things.filter(({ kind }) => kind === 'cookie').length;
    expect(inTheSky).toBeGreaterThan(20);
    while (game.jetpack > 0) step(game, autopilot(game));
    expect(game.cookies / inTheSky).toBeGreaterThan(0.9);
    // And none is left for the ground.
    expect(game.things.filter(({ z }) => z > 0).length).toBeLessThanOrEqual(3);
  });

  it('does not change the track for whoever takes it', () => {
    const luckAfter = hasIt => {
      const game = { ...createGame(9), nextPower: Infinity };
      if (hasIt) put(game, 'jetpack');
      for (let i = 0; i < seconds(FLY_SECONDS); i++) step(game, autopilot(game));
      expect(game.isOver).toBe(false);
      return game.random;
    };
    expect(luckAfter(true)).toBe(luckAfter(false));
  });

  it('comes in the first minute on every track, and no power is forgotten', () => {
    for (const seed of SEEDS) {
      const game = createGame(seed);
      const seen = new Map();
      for (let i = 0; i < seconds(100); i++) {
        step(game, autopilot(game));
        for (const { kind } of game.things) {
          if (POWERS.includes(kind) && !seen.has(kind)) seen.set(kind, i * STEP);
        }
      }
      expect([...seen.keys()].sort(), `seed ${seed}`).toEqual([...POWERS].sort());
      expect(seen.get('jetpack'), `seed ${seed}`).toBeLessThan(40);
    }
  });
});

describe('clothes', () => {
  it('are found on the way, for some points', () => {
    const game = emptyTrack();
    put(game, 'cap');
    const without = emptyTrack();
    expect(run(game, 10)).toEqual(['garment']);
    run(without, 10);
    expect(game.found).toEqual(['cap']);
    expect(Math.round(game.points - without.points)).toBe(100);
  });

  it('come early, each once, and the crown is the last', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const game = createGame(seed);
      const seen = new Map();
      while (seen.size < GARMENTS.length && game.tick < seconds(240)) {
        game.hasCard = true;
        step(game, autopilot(game));
        for (const { id, kind } of game.things) if (GARMENTS.includes(kind)) seen.set(id, kind);
        if (seen.size === 0) expect(game.distance, `seed ${seed}`).toBeLessThan(420);
      }
      const kinds = [...seen.values()];
      expect(kinds.toSorted(), `seed ${seed}`).toEqual(GARMENTS.toSorted());
      expect(kinds.at(-1)).toBe('crown');
    }
  });
});

describe('points', () => {
  const pointsFromCookie = game => {
    const [withCookie, without] = [game, structuredClone(game)];
    put(withCookie, 'cookie');
    run(withCookie, 5);
    run(without, 5);
    return Math.round(withCookie.points - without.points);
  };

  it('a cookie is worth more every ten in a row, up to five times', () => {
    expect(pointsFromCookie(emptyTrack())).toBe(10);
    expect(pointsFromCookie({ ...emptyTrack(), streak: 9 })).toBe(20);
    expect(pointsFromCookie({ ...emptyTrack(), streak: 500 })).toBe(50);
    expect(multiplier({ ...emptyTrack(), streak: 500 })).toBe(5);
  });

  it('coffee doubles them while it lasts', () => {
    const game = emptyTrack();
    put(game, 'coffee');
    expect(run(game, 5)).toEqual(['power']);
    expect(pointsFromCookie(game)).toBe(20);
    run(game, seconds(POWER_SECONDS));
    expect(pointsFromCookie(game)).toBe(10);
  });

  it('the magnet brings cookies from the other lanes', () => {
    const cookies = magnet => {
      const game = { ...emptyTrack(), magnet };
      put(game, 'cookie', { x: 1, z: 12 });
      put(game, 'cookie', { x: -1, z: 12 });
      run(game, seconds(2));
      return game.cookies;
    };
    expect(cookies(0)).toBe(0);
    expect(cookies(POWER_SECONDS)).toBe(2);
  });

  it('only obstacles are obstacles', () => {
    expect(
      ['cone', 'bin', 'dog', 'cookie', 'magnet', 'coffee', 'card', 'jetpack'].filter(isObstacle)
    ).toEqual(['cone', 'bin', 'dog']);
  });
});
