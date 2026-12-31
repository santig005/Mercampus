import { describe, expect, it } from 'vitest';

import { challengeUrl, newSeed, readChallenge } from '@/lib/squirrel-game/challenge';

const read = url => readChallenge(Object.fromEntries(new URL(url).searchParams));

describe('a challenge link', () => {
  it('brings back the same track and points, for any seed', () => {
    for (const seed of [0, 1, 777, 2 ** 32 - 1, newSeed()]) {
      const challenge = { seed, points: 1234 };
      expect(read(challengeUrl('https://example.test', challenge))).toEqual(challenge);
    }
  });

  it.each([
    [{}],
    [{ reto: 'abc' }],
    [{ meta: '10' }],
    [{ reto: 'zzzzzzz', meta: '10' }],
    [{ reto: 'abc', meta: '-5' }],
    [{ reto: 'abc', meta: '12345678' }],
    [{ reto: '<b>', meta: '10' }],
    [{ reto: ['abc', 'abd'], meta: '10' }],
  ])('without a valid track and points it is a normal game: %j', params => {
    expect(readChallenge(params)).toBeNull();
  });
});
