import { describe, expect, it } from 'vitest';

import { BAR, pitchOf, stepSeconds, tempo, tune } from '@/lib/squirrel-game/tune';

const MELODY = ['accordion', 'second', 'flute', 'marimba'];
const named = names => new Set(names.map(name => pitchOf(`${name}4`) % 12));

describe('the tune of the squirrel game', () => {
  it('lasts about three minutes', () => {
    const seconds = tune.steps * stepSeconds(tempo(0));
    expect(seconds).toBeGreaterThan(170);
    expect(seconds).toBeLessThan(230);
    expect(tune.steps % BAR).toBe(0);
  });

  it('is in A minor from start to end', () => {
    const scale = named(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'G#']);
    const wrong = tune.notes.filter(note => note.pitch && !scale.has(note.pitch % 12));
    expect(wrong).toEqual([]);
  });

  it('keeps every note in the range of its instrument, and inside the tune', () => {
    for (const { voice, pitch, at, length } of tune.notes) {
      expect(at + length).toBeLessThanOrEqual(tune.steps);
      if (voice === 'bass') expect(pitch).toBeLessThan(pitchOf('E3'));
      if (MELODY.includes(voice)) {
        expect(pitch).toBeGreaterThanOrEqual(pitchOf('G3'));
        expect(pitch).toBeLessThanOrEqual(pitchOf('E6'));
      }
    }
  });

  it('has the notes in order, and never the same one twice at once', () => {
    const seen = new Set();
    tune.notes.forEach(({ at, voice, pitch }, i) => {
      if (i > 0) expect(at).toBeGreaterThanOrEqual(tune.notes[i - 1].at);
      const key = `${at} ${voice} ${pitch}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    });
  });

  it('can start from any of its parts, on a beat', () => {
    expect(tune.parts[0]).toBe(0);
    for (const part of tune.parts) {
      expect(part % BAR).toBe(0);
      expect(tune.notes.some(({ at }) => at === part)).toBe(true);
    }
  });

  it('speeds up with the squirrel, and with a coffee', () => {
    expect(tempo(1)).toBeGreaterThan(tempo(0.5));
    expect(tempo(0.5)).toBeGreaterThan(tempo(0));
    expect(tempo(9)).toBe(tempo(1));
    expect(tempo(0, true)).toBeGreaterThan(tempo(0));
  });
});
