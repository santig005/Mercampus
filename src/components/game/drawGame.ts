import {
  FLY_HEIGHT,
  FLY_SECONDS,
  isObstacle,
  multiplier,
  POWER_SECONDS,
  score,
  VIEW,
} from '@/lib/squirrel-game/engine';
import type { Game, Power, Thing } from '@/lib/squirrel-game/engine';
import { isGarment } from '@/lib/squirrel-game/wardrobe';
import type { Garment } from '@/lib/squirrel-game/wardrobe';
import { PLACES, SCENERY } from '@/lib/squirrel-game/campus';
import type { Scenery } from '@/lib/squirrel-game/campus';
import type { Stage } from '@/components/game/stage';

// T-224: everything the squirrel game paints. It only reads the game; what is
// pure decoration (crumbs, floating points, the shake) lives in `Effects`.

export type Sprites = Record<'squirrel' | 'cookie' | 'dog' | 'cone', HTMLImageElement>;
type Crumb = { x: number; y: number; vx: number; vy: number; life: number };
type Label = { text: string; x: number; y: number; life: number };
export type Effects = { crumbs: Crumb[]; labels: Label[]; shake: number; time: number };
type Size = {
  width: number;
  height: number;
  /** How far up our eyes have gone, in the same unit as the height of the squirrel. */
  up?: number;
};
type Point = { x: number; y: number; scale: number };
type Context = CanvasRenderingContext2D;

export const createEffects = (): Effects => ({ crumbs: [], labels: [], shake: 0, time: 0 });

const INK = '#2b1a10';
const ORANGE = '#ff7622';
const POWER_COLORS: Record<Power, string> = {
  magnet: '#e5383b',
  coffee: '#8b5a2b',
  jetpack: '#7b3fe4',
  card: '#2a7de1',
};

const GARMENT_COLOR = '#ffc83d';
/** Where the browser cannot draw them in 3D. */
const EMOJI: Record<Garment, string> = {
  cap: '🧢',
  vueltiao: '👒',
  graduation: '🎓',
  headphones: '🎧',
  crown: '👑',
  glasses: '🕶️',
  mochila: '🎒',
};

// The hours of the campus: the run goes from one to the next, and round again.
const HOURS = [
  { sky: [92, 184, 240], low: [214, 240, 252], grass: [112, 188, 92], far: [92, 160, 116], road: [104, 108, 120], light: 0 },
  { sky: [246, 128, 88], low: [255, 214, 150], grass: [142, 156, 74], far: [146, 96, 104], road: [102, 92, 104], light: 0.35 },
  { sky: [20, 24, 58], low: [66, 62, 112], grass: [38, 78, 66], far: [32, 38, 72], road: [54, 56, 76], light: 1 },
];
export const NIGHT = 2;
const HOUR_METRES = 700;

type Colour = number[];
const mix = (a: Colour, b: Colour, t: number) =>
  `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * t)).join()})`;

function paletteAt(distance: number, firstHour: number) {
  const hour = firstHour + distance / HOUR_METRES;
  const from = HOURS[Math.floor(hour) % HOURS.length];
  const to = HOURS[(Math.floor(hour) + 1) % HOURS.length];
  // It stays most of the way in one hour and changes in the last third.
  const t = Math.max(0, (hour % 1) * 3 - 2);
  const colour = (name: 'sky' | 'low' | 'grass' | 'far' | 'road') => mix(from[name], to[name], t);
  return {
    sky: colour('sky'),
    low: colour('low'),
    grass: colour('grass'),
    far: colour('far'),
    road: colour('road'),
    light: from.light + (to.light - from.light) * t,
  };
}

/** From 0, by day, to 1. */
export const nightAt = (distance: number, firstHour: number) => paletteAt(distance, firstHour).light;

const laneWidth = ({ width, height }: Size) => Math.min(width * 0.29, height * 0.24);

/** A jump does not move the camera. */
const HIGHEST_JUMP = 2.3;

/** In a flight we go up with the squirrel, so that it stays in the picture. */
const eyesUp = ({ y }: Game) =>
  Math.min(1, Math.max(0, (y - HIGHEST_JUMP) / (FLY_HEIGHT - HIGHEST_JUMP))) * 1.7;

/** From metres on the track to pixels: the farther, the closer to the horizon. */
function project({ width, height, up = 0 }: Size, x: number, y: number, z: number): Point {
  const scale = 8 / (8 + z);
  const lane = laneWidth({ width, height });
  const horizon = height * 0.36;
  return {
    x: width / 2 + x * lane * scale,
    y: horizon + (height * 0.84 - horizon) * scale - (y - up) * lane * 0.5 * scale,
    scale,
  };
}

const steady = (n: number) => {
  // The same "random" number for the same tree, window or star.
  const value = Math.sin(n * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

function quad(ctx: Context, a: Point, b: Point, halfA: number, halfB: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(a.x - halfA, a.y);
  ctx.lineTo(a.x + halfA, a.y);
  ctx.lineTo(b.x + halfB, b.y);
  ctx.lineTo(b.x - halfB, b.y);
  ctx.fill();
}

function drawBackground(ctx: Context, size: Size, colours: ReturnType<typeof paletteAt>, x: number) {
  const { width, height } = size;
  const horizon = height * 0.36;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, colours.sky);
  sky.addColorStop(1, colours.low);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 1);

  if (colours.light > 0.4) {
    ctx.fillStyle = `rgba(255,255,255,${(colours.light - 0.4) * 1.3})`;
    for (let i = 0; i < 40; i++) {
      const dot = 0.6 + steady(i + 90) * 1.3;
      ctx.fillRect(steady(i) * width, steady(i + 40) * horizon * 0.8, dot, dot);
    }
  }
  // The sun, which is the moon by night.
  ctx.fillStyle = mix([255, 236, 150], [236, 240, 255], colours.light);
  ctx.beginPath();
  ctx.arc(width * 0.76 - x * 4, horizon * 0.42, height * 0.034, 0, Math.PI * 2);
  ctx.fill();

  // The campus on the horizon. It leans a little against the squirrel.
  const block = Math.max(width / 9, 46);
  for (let i = -1; i * block < width + block; i++) {
    const tall = horizon * (0.12 + steady(i + 7) * 0.24);
    const left = i * block - x * 10;
    ctx.fillStyle = colours.far;
    ctx.fillRect(left, horizon - tall, block * 0.86, tall + 2);
    ctx.fillStyle = `rgba(255,226,140,${0.14 + colours.light * 0.7})`;
    for (let row = 0; (row + 1) * 11 < tall - 3; row++) {
      for (let column = 0; column < 4; column++) {
        if (steady(i * 31 + row * 7 + column) < 0.55) continue;
        ctx.fillRect(left + block * (0.12 + column * 0.18), horizon - tall + 6 + row * 11, block * 0.09, 5);
      }
    }
  }
}

function drawRoad(ctx: Context, size: Size, colours: ReturnType<typeof paletteAt>, distance: number) {
  const { width, height } = size;
  const lane = laneWidth(size);
  const horizon = height * 0.36;
  ctx.fillStyle = colours.grass;
  ctx.fillRect(0, horizon, width, height - horizon);

  const near = -3.4;
  const strip = 6;
  const far = project(size, 0, 0, VIEW);
  const close = project(size, 0, 0, near);
  // Strips from the back to the front, so that the ground visibly moves.
  const first = Math.floor((distance + VIEW) / strip);
  for (let n = first; (n + 1) * strip > distance + near; n--) {
    if (n % 2 !== 0) continue;
    const a = project(size, 0, 0, Math.min(VIEW, (n + 1) * strip - distance));
    const b = project(size, 0, 0, Math.max(near, n * strip - distance));
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, a.y, width, b.y - a.y);
  }
  quad(ctx, far, close, lane * 1.72 * far.scale, lane * 1.72 * close.scale, '#f3e7d6');
  for (let n = first; (n + 1) * strip > distance + near; n--) {
    if (n % 2 !== 0) continue;
    const a = project(size, 0, 0, Math.min(VIEW, (n + 1) * strip - distance));
    const b = project(size, 0, 0, Math.max(near, n * strip - distance));
    quad(ctx, a, b, lane * 1.72 * a.scale, lane * 1.72 * b.scale, ORANGE);
  }
  quad(ctx, far, close, lane * 1.58 * far.scale, lane * 1.58 * close.scale, colours.road);
  for (let n = first; (n + 1) * strip > distance + near; n--) {
    const a = project(size, 0, 0, Math.min(VIEW, n * strip + 3 - distance));
    const b = project(size, 0, 0, Math.max(near, n * strip - distance));
    if (b.y <= a.y) continue;
    for (const side of [-0.5, 0.5]) {
      quad(
        ctx,
        { ...a, x: width / 2 + side * lane * a.scale },
        { ...b, x: width / 2 + side * lane * b.scale },
        lane * 0.022 * a.scale,
        lane * 0.022 * b.scale,
        'rgba(255,255,255,0.75)'
      );
    }
  }
}

function drawTree(ctx: Context, at: Point, unit: number, n: number, light: number) {
  const tall = unit * (1.5 + steady(n) * 0.7);
  ctx.fillStyle = '#6b4630';
  ctx.fillRect(at.x - unit * 0.07, at.y - tall * 0.5, unit * 0.14, tall * 0.5);
  const green = mix(steady(n + 3) > 0.5 ? [62, 142, 74] : [88, 158, 66], [22, 54, 58], light);
  ctx.fillStyle = green;
  for (const [dx, dy, r] of [[-0.26, 0.55, 0.34], [0.26, 0.58, 0.34], [0, 0.82, 0.42]]) {
    ctx.beginPath();
    ctx.arc(at.x + dx * unit, at.y - tall * dy, r * unit, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One every six trees at each side, in turns, and all of them before any comes again. */
function placeAt(n: number, side: number): Scenery | null {
  const turn = n + (side > 0 ? 3 : 0);
  if (turn % 6 !== 0) return null;
  const count = Math.floor(n / 3);
  return SCENERY[(count * 2) % SCENERY.length];
}

function drawLamp(ctx: Context, at: Point, unit: number, side: number, light: number) {
  ctx.fillStyle = '#3c3f4c';
  ctx.fillRect(at.x - unit * 0.03, at.y - unit * 1.7, unit * 0.06, unit * 1.7);
  ctx.fillRect(at.x - (side > 0 ? unit * 0.36 : 0), at.y - unit * 1.7, unit * 0.36, unit * 0.06);
  const x = at.x - side * unit * 0.32;
  const y = at.y - unit * 1.6;
  if (light > 0.3) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, unit * 0.6);
    glow.addColorStop(0, `rgba(255,228,150,${light * 0.75})`);
    glow.addColorStop(1, 'rgba(255,228,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - unit * 0.6, y - unit * 0.6, unit * 1.2, unit * 1.2);
  }
  ctx.fillStyle = '#ffeeb8';
  ctx.beginPath();
  ctx.arc(x, y, unit * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function shadow(ctx: Context, x: number, y: number, radius: number) {
  ctx.fillStyle = 'rgba(20,14,10,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBin(ctx: Context, at: Point, unit: number) {
  const w = unit * 0.62;
  const h = unit * 0.78;
  ctx.lineWidth = Math.max(1, unit * 0.035);
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#2f9e62';
  ctx.beginPath();
  ctx.moveTo(at.x - w / 2, at.y - h);
  ctx.lineTo(at.x + w / 2, at.y - h);
  ctx.lineTo(at.x + w * 0.4, at.y);
  ctx.lineTo(at.x - w * 0.4, at.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#25824f';
  ctx.beginPath();
  ctx.roundRect(at.x - w * 0.58, at.y - h * 1.16, w * 1.16, h * 0.2, h * 0.06);
  ctx.fill();
  ctx.stroke();
  // Three arrows would be a smudge at this size: three bars say "bin" too.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const dx of [-0.22, 0, 0.22]) {
    ctx.fillRect(at.x + dx * w - w * 0.035, at.y - h * 0.76, w * 0.07, h * 0.5);
  }
}

/** A power's picture, centred on (x, y). The start screen uses it as well. */
export function drawPower(
  ctx: Context,
  stage: Stage | null,
  kind: Power,
  x: number,
  y: number,
  radius: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fffaf2';
  ctx.strokeStyle = POWER_COLORS[kind];
  ctx.lineWidth = radius * 0.16;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const r = radius * 0.5;
  if (stage) {
    stage.drawThing(ctx, kind, 0, 0, radius * 2.1, 0.06);
  } else if (kind === 'magnet') {
    ctx.lineWidth = r * 0.52;
    ctx.beginPath();
    ctx.arc(0, r * 0.1, r * 0.68, 0, Math.PI);
    ctx.moveTo(-r * 0.68, r * 0.14);
    ctx.lineTo(-r * 0.68, -r * 0.6);
    ctx.moveTo(r * 0.68, r * 0.14);
    ctx.lineTo(r * 0.68, -r * 0.6);
    ctx.stroke();
    ctx.fillStyle = '#8d99ae';
    ctx.fillRect(-r * 0.94, -r * 0.98, r * 0.52, r * 0.42);
    ctx.fillRect(r * 0.42, -r * 0.98, r * 0.52, r * 0.42);
  } else if (kind === 'coffee') {
    ctx.fillStyle = POWER_COLORS.coffee;
    ctx.beginPath();
    ctx.roundRect(-r * 0.8, -r * 0.35, r * 1.3, r * 1.15, r * 0.3);
    ctx.fill();
    ctx.lineWidth = r * 0.2;
    ctx.beginPath();
    ctx.arc(r * 0.55, r * 0.16, r * 0.32, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.lineWidth = r * 0.14;
    for (const dx of [-0.45, -0.1]) {
      ctx.beginPath();
      ctx.moveTo(dx * r, -r * 0.55);
      ctx.quadraticCurveTo(dx * r + r * 0.24, -r * 0.8, dx * r, -r * 1.05);
      ctx.stroke();
    }
  } else if (kind === 'jetpack') {
    ctx.fillStyle = POWER_COLORS.jetpack;
    for (const dx of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.roundRect(dx * r - r * 0.36, -r, r * 0.72, r * 1.4, r * 0.36);
      ctx.fill();
    }
    ctx.fillStyle = '#ff7a1a';
    for (const dx of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(dx * r - r * 0.24, r * 0.48);
      ctx.lineTo(dx * r + r * 0.24, r * 0.48);
      ctx.lineTo(dx * r, r * 1.1);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = POWER_COLORS.card;
    ctx.beginPath();
    ctx.roundRect(-r, -r * 0.7, r * 2, r * 1.4, r * 0.2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-r * 0.45, -r * 0.14, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-r * 0.76, r * 0.16, r * 0.62, r * 0.26);
    ctx.fillRect(r * 0.1, -r * 0.3, r * 0.64, r * 0.16);
    ctx.fillRect(r * 0.1, r * 0.06, r * 0.46, r * 0.16);
  }
  ctx.restore();
}

/** Something to wear, centred on (x, y). The cards use it as well. */
export function drawGarment(
  ctx: Context,
  stage: Stage | null,
  kind: Garment,
  x: number,
  y: number,
  side: number
) {
  if (stage) return stage.drawThing(ctx, kind, x, y, side * 1.5, 0.04);
  ctx.font = `${side * 0.62}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(EMOJI[kind], x, y + side * 0.05);
  ctx.textBaseline = 'alphabetic';
}

/** The light around a power: from far away it says "take me", and which one it is. */
function drawGlow(ctx: Context, colour: string, x: number, y: number, radius: number) {
  const glow = ctx.createRadialGradient(x, y, radius * 0.2, x, y, radius);
  glow.addColorStop(0, '#fffbe8');
  glow.addColorStop(0.55, `${colour}88`);
  glow.addColorStop(1, `${colour}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawThing(
  ctx: Context,
  { sprites, stage, effects: { time } }: Frame,
  { id, kind }: Thing,
  at: Point,
  ground: Point,
  unit: number
) {
  if (isObstacle(kind)) {
    shadow(ctx, ground.x, ground.y, unit * 0.4);
    // Each dog barks in its own time.
    if (stage) return stage.drawThing(ctx, kind, at.x, at.y, unit, time * 0.9 + id * 0.37);
    if (kind === 'bin') return drawBin(ctx, at, unit);
    const image = sprites[kind];
    const tall = unit * (kind === 'dog' ? 0.98 : 0.72);
    const wide = (tall * image.width) / image.height;
    // The dog grumbles.
    const bounce = kind === 'dog' ? Math.abs(Math.sin(time * 9)) * unit * 0.05 : 0;
    ctx.drawImage(image, at.x - wide / 2, at.y - tall - bounce, wide, tall);
    return;
  }
  const float = unit * (0.42 + Math.sin(time * 4 + at.x) * 0.03);
  shadow(ctx, ground.x, ground.y, unit * 0.17);
  if (stage) {
    if (kind !== 'cookie') {
      const colour = isGarment(kind) ? GARMENT_COLOR : POWER_COLORS[kind];
      drawGlow(ctx, colour, at.x, at.y - float, unit * 0.5);
    }
    stage.drawThing(ctx, kind, at.x, at.y - float, unit, time * 0.55 + id * 0.05);
  } else if (kind === 'cookie') {
    const side = unit * 0.44;
    ctx.save();
    ctx.translate(at.x, at.y - float);
    // It turns like a coin.
    ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(time * 3)), 1);
    ctx.drawImage(sprites.cookie, -side / 2, -side / 2, side, side);
    ctx.restore();
  } else if (isGarment(kind)) {
    drawGlow(ctx, GARMENT_COLOR, at.x, at.y - float, unit * 0.45);
    drawGarment(ctx, null, kind, at.x, at.y - float, unit * 0.6);
  } else {
    drawPower(ctx, null, kind, at.x, at.y - float, unit * 0.36);
  }
}

/** What the jetpack leaves behind. */
function drawSmoke(ctx: Context, at: Point, unit: number, time: number) {
  for (let i = 0; i < 8; i++) {
    const t = (time * 1.6 + i / 8) % 1;
    const side = i % 2 ? 1 : -1;
    ctx.fillStyle = `rgba(255,255,255,${(1 - t) * 0.5})`;
    ctx.beginPath();
    ctx.arc(
      at.x + side * unit * (0.1 + t * 0.12) + Math.sin(i * 5 + time * 3) * unit * 0.04,
      at.y + unit * (t * 0.75 - 0.1),
      unit * (0.05 + t * 0.13),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

/** Until the 3D one is here, and where the browser cannot draw it. */
function drawFlatSquirrel(
  ctx: Context,
  image: HTMLImageElement,
  at: Point,
  unit: number,
  tall: number,
  game: Game,
  time: number
) {
  const isRunning = game.y === 0 && !game.isOver;
  const beat = Math.sin(time * 18);
  const squash = isRunning ? beat * 0.05 : Math.min(0.1, game.y * 0.05);
  const wide = (tall * image.width) / image.height;
  ctx.save();
  ctx.translate(at.x, at.y - (isRunning ? Math.abs(beat) * unit * 0.06 : 0));
  ctx.rotate(game.isOver ? -1.25 : (game.lane - game.x) * 0.3 + (isRunning ? Math.sin(time * 9) * 0.04 : 0));
  ctx.scale(1 - squash, 1 + squash);
  ctx.drawImage(image, -wide / 2, -tall, wide, tall);
  ctx.restore();
}

function drawSquirrel(ctx: Context, frame: Frame, distance: number, night: number) {
  const { sprites, size, game, stage, turn, seconds } = frame;
  const { time } = frame.effects;
  const unit = laneWidth(size);
  const ground = project(size, game.x, 0, 0);
  const at = project(size, game.x, game.y, 0);
  shadow(ctx, ground.x, ground.y, unit * 0.36 * (1 - Math.min(0.5, game.y * 0.2)));

  // For a moment nothing can hurt it.
  if (game.safe > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.4;
  const tall = unit * (stage ? 1.12 : 0.98);
  const isFlying = game.jetpack > 0;
  if (isFlying) drawSmoke(ctx, at, unit, time);
  if (stage) {
    // The last second and a half of a power, it comes and goes.
    const has = (left: number) => left > 1.5 || (left > 0 && Math.floor(left * 8) % 2 === 0);
    stage.drawSquirrel(ctx, at.x, at.y, tall, {
      mood: game.isOver ? 'dizzy' : isFlying ? 'fly' : game.y > 0 ? 'jump' : 'run',
      time,
      metres: distance,
      turn,
      lean: game.isOver ? 0 : game.lane - game.x,
      night,
      wears: [
        ...(['magnet', 'coffee', 'jetpack'] as const).filter(
          kind => !game.isOver && has(game[kind])
        ),
        // On its back there is room for one thing.
        ...(game.hasCard && !isFlying ? (['card'] as const) : []),
        ...frame.outfit,
      ],
      seconds,
    });
  } else {
    drawFlatSquirrel(ctx, sprites.squirrel, at, unit, tall, game, time);
  }
  ctx.globalAlpha = 1;

  const middle = at.y - tall * 0.5;
  if (game.hasCard) {
    ctx.strokeStyle = 'rgba(80,160,255,0.9)';
    ctx.fillStyle = `rgba(80,160,255,${stage ? 0.07 : 0.16})`;
    ctx.lineWidth = unit * 0.03;
    ctx.beginPath();
    ctx.arc(at.x, middle, unit * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (game.magnet > 0) {
    ctx.lineWidth = unit * 0.025;
    for (const offset of [0, 0.5]) {
      const t = (time * 1.4 + offset) % 1;
      ctx.strokeStyle = `rgba(229,56,59,${t * 0.8})`;
      ctx.beginPath();
      ctx.arc(at.x, middle, unit * (1.25 - t * 0.7), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (game.isOver) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `${unit * 0.24}px sans-serif`;
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const angle = time * 3 + (i * Math.PI * 2) / 3;
      ctx.fillText('★', at.x + Math.cos(angle) * unit * 0.45, at.y - unit * (stage ? 0.98 : 0.72) + Math.sin(angle) * unit * 0.12);
    }
  }
}

function pill(ctx: Context, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = 'rgba(30,20,14,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
}

function drawNumbers(ctx: Context, { sprites, stage, size, game, font }: Frame) {
  const { width } = size;
  ctx.textBaseline = 'middle';
  pill(ctx, 12, 12, 128, 44);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.font = `800 24px ${font}`;
  ctx.fillText(String(score(game)).padStart(5, '0'), 28, 35);

  pill(ctx, 12, 62, 86, 34);
  if (stage) stage.drawThing(ctx, 'cookie', 31, 79, 50, 0.04);
  else ctx.drawImage(sprites.cookie, 20, 68, 22, 22);
  ctx.fillStyle = '#fff';
  ctx.font = `700 17px ${font}`;
  ctx.fillText(String(game.cookies), 50, 80);

  const times = multiplier(game);
  if (times > 1) {
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(122, 79, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.font = `800 16px ${font}`;
    ctx.fillText(`×${times}`, 122, 80);
  }

  let x = width / 2;
  const powers = (['jetpack', 'magnet', 'coffee'] as const).filter(kind => game[kind] > 0);
  x -= ((powers.length - 1) * 56) / 2;
  for (const kind of powers) {
    drawPower(ctx, stage, kind, x, 130, 20);
    ctx.strokeStyle = POWER_COLORS[kind];
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, 130, 25, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * game[kind]) / (kind === 'jetpack' ? FLY_SECONDS : POWER_SECONDS));
    ctx.stroke();
    x += 56;
  }
  ctx.textBaseline = 'alphabetic';
}

/** Decoration for what just happened. */
export function addEffects(effects: Effects, screen: Size, game: Game, text: string, life = 0.7) {
  const size = { ...screen, up: eyesUp(game) };
  const at = project(size, game.x, game.y, 0);
  const unit = laneWidth(size);
  for (let i = 0; i < 9; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = unit * (0.8 + Math.random() * 1.8);
    effects.crumbs.push({
      x: at.x,
      y: at.y - unit * 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - unit,
      life: 0.5,
    });
  }
  effects.labels.push({ text, x: at.x + unit * 0.4, y: at.y - unit, life });
}

export function moveEffects(effects: Effects, seconds: number) {
  effects.time += seconds;
  effects.shake = Math.max(0, effects.shake - seconds);
  for (const crumb of effects.crumbs) {
    crumb.x += crumb.vx * seconds;
    crumb.y += crumb.vy * seconds;
    crumb.vy += 900 * seconds;
    crumb.life -= seconds;
  }
  for (const label of effects.labels) {
    label.y -= 70 * seconds;
    label.life -= seconds;
  }
  effects.crumbs = effects.crumbs.filter(({ life }) => life > 0);
  effects.labels = effects.labels.filter(({ life }) => life > 0);
}

type Frame = {
  game: Game;
  effects: Effects;
  sprites: Sprites;
  size: Size;
  firstHour: number;
  /** Seconds since the last tick: screens faster than 60 Hz still look smooth. */
  lead: number;
  font: string;
  hasNumbers: boolean;
  /** The 3D, once it has loaded. */
  stage: Stage | null;
  hasSquirrel: boolean;
  /** The clothes it has on. */
  outfit: readonly Garment[];
  /** Where it looks: 0 at us, PI to the track. */
  turn: number;
  seconds: number;
};

export function drawGame(ctx: Context, { size: screen, ...rest }: Frame) {
  const frame = { ...rest, size: { ...screen, up: eyesUp(rest.game) } };
  const { game, effects, size, firstHour, lead, font, hasNumbers, hasSquirrel } = frame;
  const ahead = game.isOver ? 0 : game.speed * lead;
  const distance = game.distance + ahead;
  const colours = paletteAt(distance, firstHour);
  const unit = laneWidth(size);
  const { time } = effects;

  ctx.save();
  if (effects.shake > 0) {
    const force = effects.shake * 24;
    ctx.translate(Math.sin(time * 80) * force, Math.cos(time * 95) * force);
  }
  drawBackground(ctx, size, colours, game.x);
  drawRoad(ctx, size, colours, distance);

  // From the back to the front: whatever is nearer covers the rest.
  const drawings: { z: number; draw: () => void }[] = [];
  const gap = 11;
  for (let n = Math.ceil((distance - 3) / gap); n * gap < distance + VIEW; n++) {
    const z = n * gap - distance;
    for (const side of [-1, 1]) {
      const place = frame.stage && placeAt(n, side);
      if (place) {
        // As close to the road as it fits.
        const foot = project(size, side * (1.95 + PLACES[place].half), 0, z);
        drawings.push({
          z,
          draw: () => {
            ctx.globalAlpha = Math.min(1, (VIEW - z) / 14);
            const { x, y, scale } = foot;
            frame.stage!.drawPlace(ctx, place, x, y, unit * scale, side, colours.light);
            ctx.globalAlpha = 1;
          },
        });
        continue;
      }
      // No tree in front of it.
      if (frame.stage && placeAt(n + 1, side)) continue;
      const at = project(size, side * (2.15 + steady(n * 2 + side) * 0.5), 0, z);
      drawings.push({
        z,
        draw: () =>
          (n + side) % 4 === 0
            ? drawLamp(ctx, project(size, side * 1.95, 0, z), unit * at.scale, side, colours.light)
            : drawTree(ctx, at, unit * at.scale, n * 2 + side, colours.light),
      });
    }
  }
  for (const thing of game.things) {
    const z = thing.z - ahead;
    if (z < -3.5 || z > VIEW) continue;
    const at = project(size, thing.x, thing.y, z);
    const ground = project(size, thing.x, 0, z);
    drawings.push({
      z,
      draw: () => {
        // Out of the distance, not out of nowhere.
        ctx.globalAlpha = Math.min(1, (VIEW - z) / 14);
        drawThing(ctx, frame, thing, at, ground, unit * at.scale);
        ctx.globalAlpha = 1;
      },
    });
  }
  if (hasSquirrel) {
    drawings.push({ z: -0.01, draw: () => drawSquirrel(ctx, frame, distance, colours.light) });
  }
  drawings.sort((a, b) => b.z - a.z).forEach(({ draw }) => draw());

  ctx.fillStyle = '#c98a45';
  for (const crumb of effects.crumbs) {
    ctx.globalAlpha = Math.min(1, crumb.life * 3);
    ctx.fillRect(crumb.x - 3, crumb.y - 3, 6, 6);
  }
  ctx.textAlign = 'center';
  ctx.font = `800 20px ${font}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  for (const label of effects.labels) {
    ctx.globalAlpha = Math.min(1, label.life * 3);
    // A long name, whole also in the lane of the edge.
    const half = ctx.measureText(label.text).width / 2 + 8;
    const x = Math.max(half, Math.min(size.width - half, label.x));
    ctx.strokeText(label.text, x, label.y);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(label.text, x, label.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (hasNumbers) drawNumbers(ctx, frame);
}
