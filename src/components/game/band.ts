import { FLY_SECONDS } from '@/lib/squirrel-game/engine';
import { pitchOf, stepSeconds, tempo, tune } from '@/lib/squirrel-game/tune';
import type { Note } from '@/lib/squirrel-game/tune';

// T-227: the musicians. Each instrument is made by the browser (Web Audio), so there is
// no music file to download.

const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);
const VOLUME = 0.34;
/** How far ahead notes are handed to the browser, so a slow frame does not leave a gap. */
const AHEAD = 0.3;
const EVERY_MS = 60;

export function createBand(context: BaseAudioContext) {
  const out = context.createGain();
  out.gain.value = VOLUME;
  const ceiling = context.createDynamicsCompressor();
  out.connect(ceiling).connect(context.destination);

  // By night the melody is heard from farther away, and the drums softer.
  const melodic = context.createBiquadFilter();
  melodic.type = 'lowpass';
  melodic.frequency.value = 5200;
  melodic.connect(out);
  const drums = context.createGain();
  drums.connect(out);

  const noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  /** Up in `attack` seconds, held, and gone in `release`. */
  function envelope(at: number, attack: number, held: number, release: number, loud: number) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + attack);
    gain.gain.setValueAtTime(loud, at + Math.max(attack, held));
    gain.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(attack, held) + release);
    return { gain, end: at + Math.max(attack, held) + release + 0.02 };
  }

  function tone(
    type: OscillatorType,
    frequency: number,
    at: number,
    end: number,
    into: AudioNode,
    detune = 0
  ) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    oscillator.connect(into);
    oscillator.start(at);
    oscillator.stop(end);
    return oscillator;
  }

  function accordion(frequency: number, at: number, held: number, loud: number) {
    const { gain, end } = envelope(at, 0.018, held, 0.06, loud * 0.16);
    gain.connect(melodic);
    // Two reeds that are not quite in tune: that is its sound.
    tone('sawtooth', frequency, at, end, gain, -7);
    tone('square', frequency, at, end, gain, 7);
  }

  function flute(frequency: number, at: number, held: number, loud: number) {
    const { gain, end } = envelope(at, 0.05, held, 0.09, loud * 0.42);
    gain.connect(melodic);
    const voice = tone('triangle', frequency, at, end, gain);
    const shake = context.createGain();
    shake.gain.value = frequency * 0.007;
    tone('sine', 5.5, at, end, shake);
    shake.connect(voice.frequency);
  }

  function marimba(frequency: number, at: number, loud: number) {
    const body = envelope(at, 0.004, 0, 0.42, loud * 0.62);
    body.gain.connect(melodic);
    tone('sine', frequency, at, body.end, body.gain);
    const knock = envelope(at, 0.002, 0, 0.07, loud * 0.2);
    knock.gain.connect(melodic);
    tone('sine', frequency * 4, at, knock.end, knock.gain);
  }

  function bass(frequency: number, at: number, held: number, loud: number) {
    const { gain, end } = envelope(at, 0.01, held * 0.8, 0.09, loud * 0.34);
    gain.connect(out);
    tone('triangle', frequency, at, end, gain);
    // An octave up, for the speaker of a phone, which has no bass.
    const high = context.createGain();
    high.gain.value = 0.35;
    high.connect(gain);
    tone('sine', frequency * 2, at, end, high);
  }

  function chord(frequency: number, at: number, held: number, loud: number) {
    const { gain, end } = envelope(at, 0.008, held * 0.6, 0.05, loud * 0.11);
    gain.connect(melodic);
    tone('square', frequency, at, end, gain);
  }

  function scraper(at: number, held: number, loud: number) {
    const { gain, end } = envelope(at, 0.006, held * 0.55, 0.04, loud * 0.75);
    const pitch = context.createBiquadFilter();
    pitch.type = 'bandpass';
    pitch.frequency.value = 5200;
    pitch.Q.value = 1.4;
    // The teeth of the stick.
    const teeth = context.createGain();
    teeth.gain.value = 0.5;
    const comb = context.createGain();
    comb.gain.value = 0.5;
    tone('sawtooth', 62, at, end, comb);
    comb.connect(teeth.gain);
    const source = context.createBufferSource();
    source.buffer = noise;
    source.connect(pitch).connect(teeth).connect(gain).connect(drums);
    source.start(at, Math.random() * 0.2);
    source.stop(end);
  }

  /** The jetpack takes off, and goes on more quietly for as long as it flies. */
  function whoosh(at: number) {
    const end = at + FLY_SECONDS;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.5, at + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.09, at + 1.2);
    gain.gain.setValueAtTime(0.09, end - 0.5);
    gain.gain.linearRampToValueAtTime(0, end);
    const pitch = context.createBiquadFilter();
    pitch.type = 'bandpass';
    pitch.Q.value = 0.8;
    pitch.frequency.setValueAtTime(250, at);
    pitch.frequency.exponentialRampToValueAtTime(1900, at + 0.8);
    pitch.frequency.exponentialRampToValueAtTime(900, at + 1.6);
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(pitch).connect(gain).connect(out);
    source.start(at);
    source.stop(end);
  }

  function skin(from: number, to: number, at: number, release: number, loud: number) {
    const { gain, end } = envelope(at, 0.003, 0, release, loud);
    gain.connect(drums);
    const hit = tone('sine', from, at, end, gain);
    hit.frequency.setValueAtTime(from, at);
    hit.frequency.exponentialRampToValueAtTime(to, at + 0.07);
  }

  return {
    out,

    play({ voice, pitch, length, loud }: Note, at: number, step: number) {
      const frequency = hertz(pitch);
      const held = length * step;
      if (voice === 'accordion') accordion(frequency, at, held * 0.9, loud);
      if (voice === 'second') accordion(frequency, at, held * 0.9, loud * 0.8);
      if (voice === 'flute') flute(frequency, at, held * 0.95, loud);
      if (voice === 'marimba') marimba(frequency, at, loud);
      if (voice === 'bass') bass(frequency, at, held, loud);
      if (voice === 'chord') chord(frequency, at, held, loud);
      if (voice === 'scraper') scraper(at, held, loud);
      if (voice === 'drum') skin(330, 190, at, 0.13, loud * 0.75);
      if (voice === 'low') skin(135, 58, at, 0.24, loud * 1);
    },

    sound(name: Sound, at: number) {
      if (name === 'fly') return whoosh(at);
      SOUNDS[name].forEach((note, i) => marimba(hertz(pitchOf(note)), at + i * 0.07, 1));
    },

    /** From 0, by day, to 1. */
    setNight(night: number) {
      const now = context.currentTime;
      melodic.frequency.setTargetAtTime(5200 - night * 3700, now, 0.5);
      drums.gain.setTargetAtTime(1 - night * 0.55, now, 0.5);
    },
  };
}

/** For what the squirrel picks up. Melodies are in steps of a tenth of a second. */
const SOUNDS = {
  power: ['A5', 'C6', 'E6', 'A6'],
  saved: ['E5', 'C5', 'A4'],
  garment: ['C5', 'E5', 'G5', 'C6', 'G5', 'C6'],
} as const;
export type Sound = keyof typeof SOUNDS | 'fly';

type Scene = {
  /** How fast the squirrel goes, from 0 to 1. */
  rush: number;
  night: number;
  /** With a coffee, or flying. */
  isFast: boolean;
};

/**
 * An iPhone with the silent switch on plays the cookies (`<audio>`) but not this, unless
 * the page says that its sound is meant to be heard. Only Safari has it.
 */
function beHeard(type: 'playback' | 'auto') {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = type;
}

/** Create it when someone presses a button: before that, browsers keep it silent. */
export function createMusic() {
  const context = new AudioContext();
  const band = createBand(context);
  let scene: Scene = { rush: 0, night: 0, isFast: false };
  let timer = 0;
  let rest = 0;
  let next = 0;
  let nextAt = 0;

  function hand() {
    // The tab was asleep: go on from here, not everything at once.
    nextAt = Math.max(nextAt, context.currentTime);
    const step = stepSeconds(tempo(scene.rush, scene.isFast));
    while (nextAt < context.currentTime + AHEAD) {
      const note = tune.notes[next];
      band.play(note, nextAt, step);
      next = (next + 1) % tune.notes.length;
      const until = next === 0 ? tune.steps + tune.notes[0].at : tune.notes[next].at;
      nextAt += (until - note.at) * step;
    }
  }
  // A call, or a browser that wanted another touch: the next one brings it back.
  const wake = () => {
    if (context.state !== 'running') context.resume().catch(() => {});
  };
  const stop = () => {
    window.clearInterval(timer);
    window.removeEventListener('pointerdown', wake);
    timer = 0;
  };
  const fade = (volume: number, seconds: number) => {
    const now = context.currentTime;
    band.out.gain.cancelScheduledValues(now);
    band.out.gain.setTargetAtTime(volume, now, seconds / 3);
  };

  return {
    /** Goes on where it was. */
    play() {
      if (timer) return;
      window.clearTimeout(rest);
      beHeard('playback');
      // A browser may refuse sound; the game goes on without it.
      context.resume().catch(() => {});
      window.addEventListener('pointerdown', wake);
      fade(VOLUME, 0.1);
      nextAt = Math.max(nextAt, context.currentTime + 0.05);
      timer = window.setInterval(hand, EVERY_MS);
      hand();
    },
    pause() {
      stop();
      fade(0, 0.12);
      // Once what was handed over has gone by in silence, let the phone rest.
      rest = window.setTimeout(() => context.suspend().catch(() => {}), AHEAD * 1000 + 100);
    },
    sound(name: Sound) {
      if (timer) band.sound(name, context.currentTime + 0.01);
    },
    /** To the next part: a short run after another should not always sound the same. */
    skip() {
      const from = tune.parts.find(part => part > tune.notes[next].at) ?? 0;
      next = tune.notes.findIndex(({ at }) => at >= from);
    },
    set(now: Scene) {
      if (Math.abs(now.night - scene.night) > 0.02) {
        band.setNight(now.night);
        scene.night = now.night;
      }
      scene = { ...now, night: scene.night };
    },
    dispose() {
      stop();
      window.clearTimeout(rest);
      beHeard('auto');
      context.close().catch(() => {});
    },
  };
}
