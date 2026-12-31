import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { carrying, poseFor, towards } from '@/lib/squirrel-game/pose';

const MOODS = ['run', 'jump', 'hello', 'happy', 'dizzy', 'sad'];
const moments = Array.from({ length: 400 }, (_, i) => i / 60);

describe('the pose of the squirrel', () => {
  it.each(MOODS)('%s: every joint has a value a body can take, at any time', mood => {
    const joints = Object.keys(poseFor('run', 0));
    for (const time of moments) {
      const pose = poseFor(mood, time, time * 36);
      expect(Object.keys(pose)).toEqual(joints);
      for (const value of Object.values(pose)) expect(Math.abs(value)).toBeLessThan(Math.PI);
    }
  });

  it('runs with each arm against the leg on its side, and both sides in turn', () => {
    let left = 0;
    let right = 0;
    for (const metres of moments.map(time => time * 16)) {
      const { armLeft, legLeft, armRight, legRight } = poseFor('run', 0, metres);
      expect(armLeft * legLeft).toBeLessThanOrEqual(0);
      expect(armRight * legRight).toBeLessThanOrEqual(0);
      expect(legLeft * legRight).toBeLessThanOrEqual(0);
      if (legLeft > 0.5) left += 1;
      if (legRight > 0.5) right += 1;
    }
    expect(left).toBeGreaterThan(50);
    expect(right).toBeGreaterThan(50);
  });

  it('takes its steps from the metres and not from the clock: faster game, faster legs', () => {
    expect(poseFor('run', 1, 7)).toEqual(poseFor('run', 99, 7));
    expect(poseFor('run', 1, 7)).not.toEqual(poseFor('run', 1, 8));
  });

  it('goes little by little from one pose to another', () => {
    const run = poseFor('run', 0, 3);
    const jump = poseFor('jump', 0);
    expect(towards(run, jump, 0)).toEqual(run);
    expect(towards(run, jump, 1).legLeft).toBeCloseTo(jump.legLeft);
    expect(towards(run, jump, 0.5).legLeft).toBeCloseTo((run.legLeft + jump.legLeft) / 2);
  });
});

describe('what it has in its hands', () => {
  const run = poseFor('run', 0, 5);

  it('changes nothing with empty hands', () => {
    expect(carrying(run, { magnet: 0, coffee: 0 })).toEqual(run);
  });

  it('holds the magnet over its head, and the coffee still', () => {
    const loaded = [3, 5, 7].map(metres =>
      carrying(poseFor('run', 0, metres), { magnet: 1, coffee: 1 })
    );
    for (const pose of loaded) {
      expect(pose.armLeftOut).toBeGreaterThan(Math.PI / 2);
      expect(Math.abs(pose.armRight)).toBeLessThan(0.2);
    }
    // The legs go on running.
    expect(loaded[0].legLeft).not.toBeCloseTo(loaded[1].legLeft);
  });
});

describe('the weight of Three.js', () => {
  const files = folder =>
    readdirSync(folder).flatMap(name => {
      const path = join(folder, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });

  it('is only loaded with import(), by the game', () => {
    const importers = files('src').filter(path =>
      /^(import (?!type)|} ).*from '(three|@\/components\/game\/(stage|toon|clothes|scenery|\w+Models?))/m.test(
        readFileSync(path, 'utf8')
      )
    );
    expect(importers.map(path => path.replaceAll('\\', '/').split('/').pop()).sort()).toEqual([
      'clothes.ts',
      'scenery.ts',
      'squirrelModel.ts',
      'stage.ts',
      'thingModels.ts',
      'toon.ts',
    ]);
  });
});
