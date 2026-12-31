// T-227: the music of the game, written for it: a cumbia in A minor of about three
// minutes. Only the notes are here; who plays them is `components/game/band.ts`.
//
// A bar has two beats and is written as 8 steps: a note, `-` to hold it, `.` for silence.

export type Voice =
  'accordion' | 'second' | 'flute' | 'marimba' | 'chord' | 'bass' | 'scraper' | 'drum' | 'low';

export type Note = {
  /** In steps, from the start of the tune. */
  at: number;
  /** In steps. */
  length: number;
  voice: Voice;
  /** A MIDI number. Drums have none. */
  pitch: number;
  /** From 0 to 1. */
  loud: number;
};

export const BAR = 8;

type Chord = 'Am' | 'C' | 'Dm' | 'E7' | 'F' | 'G';
const CHORDS: Record<Chord, { bass: string[]; notes: string[] }> = {
  Am: { bass: ['A2', 'E2'], notes: ['A3', 'C4', 'E4'] },
  C: { bass: ['C3', 'G2'], notes: ['G3', 'C4', 'E4'] },
  Dm: { bass: ['D3', 'A2'], notes: ['A3', 'D4', 'F4'] },
  E7: { bass: ['E2', 'B2'], notes: ['G#3', 'D4', 'E4'] },
  F: { bass: ['F2', 'C3'], notes: ['A3', 'C4', 'F4'] },
  G: { bass: ['G2', 'D3'], notes: ['G3', 'B3', 'D4'] },
};

type Part = {
  /** One for each two bars. */
  chords: Chord[];
  melody?: string;
  voice?: Voice;
  /** What answers the melody in its silences. */
  answer?: string;
  /** A second accordion, below the first. */
  hasSecond?: boolean;
  /** Who is playing under the melody. */
  band: ('bass' | 'chord' | 'scraper' | 'drums')[];
};

const EVERYONE: Part['band'] = ['bass', 'chord', 'scraper', 'drums'];

const VERSE: Part = {
  chords: ['Am', 'E7', 'E7', 'Am', 'Am', 'Dm', 'E7', 'Am'],
  voice: 'accordion',
  melody: `
    A4 - C5 E5 - E5 D5 C5 | E5 - - - . . E5 F5 | E5 - D5 B4 - B4 C5 D5 | B4 - - - . . E4 G#4
    B4 - D5 E5 - D5 C5 B4 | D5 - - C5 B4 - A4 G#4 | A4 - C5 B4 - G#4 A4 - | A4 - - - . . . .
    A4 - C5 E5 - E5 D5 C5 | A5 - - G5 E5 - . . | F5 - F5 E5 - D5 E5 F5 | D5 - - - . . D5 C5
    B4 - D5 E5 - G#5 F5 E5 | D5 - C5 B4 - G#4 B4 - | A4 - E5 C5 - B4 A4 - | A4 - - - . . . .`,
  band: EVERYONE,
};

const CHORUS: Part = {
  chords: ['F', 'G', 'C', 'Am', 'Dm', 'Am', 'E7', 'Am'],
  voice: 'accordion',
  hasSecond: true,
  melody: `
    . . A4 C5 F5 - E5 F5 | A5 - - F5 C5 - . . | . . B4 D5 G5 - F5 G5 | B5 - - G5 D5 - . .
    C6 - B5 G5 - E5 G5 - | E5 - - - . . G5 F5 | E5 - C5 A4 - C5 E5 - | A5 - - - . . . .
    . . D5 F5 A5 - G5 F5 | A5 - F5 D5 - . . . | . . C5 E5 A5 - G5 E5 | A5 - E5 C5 - . . .
    B4 - C5 D5 - E5 F5 G#5 | B5 - G#5 F5 - E5 D5 B4 | C5 - B4 A4 - G#4 A4 - | A4 - - - . . . .`,
  band: EVERYONE,
};

/** The accordion rests: a marimba asks and a flute answers. */
const BRIDGE: Part = {
  chords: ['Am', 'G', 'F', 'E7', 'Am', 'G', 'F', 'E7'],
  voice: 'marimba',
  melody: `
    A4 . . E4 A4 . C5 . | B4 . A4 . . . . . | G4 . . D4 G4 . B4 . | A4 . G4 . . . . .
    F4 . . C4 F4 . A4 . | G4 . F4 . . . . . | E4 . G#4 . B4 . D5 . | E5 . . . . . . .
    A4 . C5 E5 A4 . C5 . | B4 . A4 . . . . . | G4 . B4 D5 G4 . B4 . | A4 . G4 . . . . .
    F4 . A4 C5 F4 . A4 . | G4 . F4 . . . . . | E4 . G#4 . B4 . D5 . | E5 . D5 . B4 . G#4 .`,
  answer: `
    . . . . . . . . | . . . . E5 D5 C5 B4 | . . . . . . . . | . . . . D5 C5 B4 A4
    . . . . . . . . | . . . . C5 B4 A4 G4 | . . . . . . . . | . . B5 - G#5 - E5 -
    . . . . . . . . | . . . . E5 - A5 - | . . . . . . . . | . . . . D5 - G5 -
    . . . . . . . . | . . . . C5 - F5 - | . . . . . . . . | . . . . . . . .`,
  band: ['bass', 'scraper'],
};

const SOLO: Part = {
  chords: ['Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am', 'E7'],
  voice: 'flute',
  melody: `
    D5 - - - - - E5 F5 | A5 - - - G5 - F5 - | G5 - - - - - D5 G5 | B5 - - - A5 - G5 -
    E5 - - - - - G5 C6 | B5 - - - G5 - E5 - | F5 - - - - - A5 C6 | A5 - - - F5 - C5 -
    D5 - F5 - A5 - D6 - | C6 - A5 - F5 - D5 - | E5 - G#5 - B5 - D6 - | B5 - G#5 - F5 - E5 -
    A5 - - - - - E5 - | C5 - - - - - E5 - | G#5 - - - B5 - D6 - | E6 - - - . . . .`,
  band: EVERYONE,
};

/** They come in one by one. */
const START: Part = { chords: ['Am'], band: ['scraper', 'drums'] };
const START_BASS: Part = { chords: ['E7'], band: ['bass', 'scraper', 'drums'] };
const END: Part = {
  chords: ['Am', 'E7', 'Am', 'E7'],
  voice: 'marimba',
  melody: `
    A4 . C5 . E5 . C5 . | A4 . . . . . . . | G#4 . B4 . E5 . B4 . | G#4 . . . . . . .
    A4 . C5 . E5 . C5 . | A4 . . . . . . . | G#4 . B4 . D5 . B4 . | E4 . . . . . . .`,
  band: ['bass', 'scraper', 'drums'],
};

const TUNE: Part[] = [
  START,
  START_BASS,
  VERSE,
  CHORUS,
  VERSE,
  BRIDGE,
  SOLO,
  CHORUS,
  BRIDGE,
  { ...VERSE, hasSecond: true },
  CHORUS,
  END,
];

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const pitchOf = (name: string) =>
  NAMES.indexOf(name.slice(0, -1)) + 12 * (Number(name.slice(-1)) + 1);

/** The closest note of the chord that is a third or more below. */
function below(pitch: number, chord: Chord) {
  const tones = CHORDS[chord].notes.map(name => pitchOf(name) % 12);
  let under = pitch - 3;
  while (!tones.includes(under % 12)) under--;
  return under;
}

function read(melody: string) {
  const notes: { at: number; length: number; pitch: number }[] = [];
  const steps = melody.replaceAll('|', ' ').trim().split(/\s+/);
  steps.forEach((step, at) => {
    if (step === '-') notes[notes.length - 1].length++;
    else if (step !== '.') notes.push({ at, length: 1, pitch: pitchOf(step) });
  });
  return { notes, steps: steps.length };
}

function write(parts: Part[]) {
  const notes: Note[] = [];
  const starts: number[] = [];
  let start = 0;
  for (const part of parts) {
    starts.push(start);
    const { chords, melody, answer, voice = 'accordion', band } = part;
    const steps = chords.length * 2 * BAR;
    const add = (at: number, length: number, who: Voice, pitch: number, loud: number) =>
      notes.push({ at: start + at, length, voice: who, pitch, loud });

    for (const [line, who] of [
      [melody, voice],
      [answer, 'flute'],
    ] as const) {
      if (!line) continue;
      const { notes: sung, steps: written } = read(line);
      if (written !== steps) throw new Error(`A melody of ${written} steps over ${steps}`);
      for (const { at, length, pitch } of sung) {
        add(at, length, who, pitch, at % 4 === 0 ? 1 : 0.85);
        if (part.hasSecond && who === 'accordion') {
          add(at, length, 'second', below(pitch, chords[Math.floor(at / (2 * BAR))]), 0.6);
        }
      }
    }

    for (let bar = 0; bar < chords.length * 2; bar++) {
      const at = bar * BAR;
      const { bass, notes: tones } = CHORDS[chords[bar >> 1]];
      const isLast = bar === chords.length * 2 - 1;
      if (band.includes('bass')) {
        // One long, two short: what makes it a cumbia.
        add(at, 3, 'bass', pitchOf(bass[0]), 1);
        add(at + 4, 2, 'bass', pitchOf(bass[1]), 0.8);
        add(at + 6, 2, 'bass', pitchOf(bass[bar % 2]), 0.85);
      }
      if (band.includes('chord')) {
        for (const beat of [2, 6]) {
          for (const tone of tones) add(at + beat, 1, 'chord', pitchOf(tone), 0.8);
        }
      }
      if (band.includes('scraper')) {
        for (const beat of [0, 4]) {
          add(at + beat, 2, 'scraper', 0, 1);
          add(at + beat + 2, 1, 'scraper', 0, 0.7);
          add(at + beat + 3, 1, 'scraper', 0, 0.55);
        }
      }
      if (band.includes('drums')) {
        add(at + 2, 1, 'drum', 0, 0.8);
        add(at + 6, 1, 'drum', 0, 0.9);
        add(at, 1, 'low', 0, 0.8);
        if (bar % 2) add(at + 5, 1, 'low', 0, 0.6);
        // The drums announce what comes next.
        if (isLast) [4, 5, 7].forEach((beat, i) => add(at + beat, 1, 'drum', 0, 0.6 + i * 0.2));
      }
    }
    start += steps;
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, steps: start, parts: starts };
}

/** All of it, in order. After the last step it starts again. */
export const tune = write(TUNE);

const SLOWEST = 98;
const FASTEST = 122;
/** Beats a minute: faster as the squirrel runs faster (from 0 to 1), and after a coffee. */
export const tempo = (rush: number, hasCoffee = false) =>
  (SLOWEST + (FASTEST - SLOWEST) * Math.min(1, Math.max(0, rush))) * (hasCoffee ? 1.08 : 1);

/** A beat has 4 steps. */
export const stepSeconds = (beats: number) => 60 / beats / 4;
