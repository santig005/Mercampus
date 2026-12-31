// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMusic } from '@/components/game/band';

// Not how it sounds: that it keeps playing, for as long as someone keeps playing.
let clock;
let started;
let context;

class FakeContext {
  constructor() {
    context = this;
    this.sampleRate = 100;
    this.destination = {};
    this.state = 'suspended';
    this.resume = vi.fn(async () => {
      this.state = 'running';
    });
    this.suspend = vi.fn(async () => {
      this.state = 'suspended';
    });
    this.close = vi.fn(async () => {});
    const node = () =>
      new Proxy(
        {},
        {
          get: (parts, name) => {
            if (name === 'connect') return next => next;
            if (name === 'start') return at => started.push(at);
            if (name === 'stop') return () => {};
            parts[name] ??= {
              setValueAtTime: vi.fn(),
              linearRampToValueAtTime: vi.fn(),
              exponentialRampToValueAtTime: vi.fn(),
              setTargetAtTime: vi.fn(),
              cancelScheduledValues: vi.fn(),
            };
            return parts[name];
          },
        }
      );
    for (const kind of ['Gain', 'DynamicsCompressor', 'BiquadFilter', 'Oscillator', 'BufferSource'])
      this[`create${kind}`] = node;
    this.createBuffer = () => ({ getChannelData: () => new Float32Array(4) });
  }
  get currentTime() {
    return clock;
  }
}

/** Lets the time go by, for the clock of the sound and for the timers. */
function wait(seconds) {
  for (let i = 0; i < seconds * 10; i++) {
    clock += 0.1;
    vi.advanceTimersByTime(100);
  }
}
/** The longest silence between two notes since `from`. */
function longestGap(from) {
  const times = [from, ...started.filter(at => at >= from), clock].sort((a, b) => a - b);
  return Math.max(...times.slice(1).map((at, i) => at - times[i]));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext', FakeContext);
  clock = 0;
  started = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the music of the squirrel game', () => {
  it('goes on past the end of the tune, with no gap', () => {
    const music = createMusic();
    music.play();
    wait(420);
    expect(longestGap(0)).toBeLessThan(1);
    music.dispose();
  });

  it('is still there after many short runs', () => {
    const music = createMusic();
    for (let run = 0; run < 30; run++) {
      if (run > 0) music.skip();
      music.play();
      const from = clock;
      wait(6);
      expect(longestGap(from), `run ${run}`).toBeLessThan(1);
      music.pause();
      const silent = started.length;
      wait(2);
      expect(started.length).toBe(silent);
      expect(context.state).toBe('suspended');
    }
    music.dispose();
  });

  it('is heard on an iPhone with the silent switch on', () => {
    const audioSession = { type: 'auto' };
    vi.stubGlobal('navigator', { audioSession });
    const music = createMusic();
    expect(audioSession.type).toBe('auto');
    music.play();
    expect(audioSession.type).toBe('playback');
    music.dispose();
    expect(audioSession.type).toBe('auto');
  });

  it('comes back with the next touch if something stopped it', () => {
    const music = createMusic();
    music.play();
    context.state = 'interrupted';
    window.dispatchEvent(new Event('pointerdown'));
    expect(context.state).toBe('running');
    music.pause();
    context.state = 'suspended';
    window.dispatchEvent(new Event('pointerdown'));
    expect(context.state).toBe('suspended');
    music.dispose();
  });
});
