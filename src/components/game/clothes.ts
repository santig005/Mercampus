import { CylinderGeometry, Group, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { ball, flat, joint, paint, put, turned } from '@/components/game/toon';
import type { Garment } from '@/lib/squirrel-game/wardrobe';

// T-230: what the squirrel can wear, made to its size. Each one has its own middle at
// the origin, and says where it goes on the head or the body.

const { sin, cos, PI } = Math;
const ORANGE = '#ff6a1a';

/** Of the campus, with an orange visor. */
function cap() {
  const root = new Group();
  const white = paint('#fff7ea');
  const orange = paint(ORANGE);
  const dome = [
    [0.19, -0.05],
    [0.194, -0.02],
    [0.18, 0.045],
    [0.13, 0.1],
    [0.06, 0.122],
    [0, 0.125],
  ];
  put(root, turned(dome), white);
  put(
    root,
    turned([
      [0.193, -0.052],
      [0.198, -0.035],
      [0.196, -0.015],
    ]),
    orange,
    [0, 0, 0],
    false
  );
  const visor = put(root, ball(0.145, 0.016, 0.13), orange, [0, -0.035, 0.18]);
  visor.rotation.x = 0.16;
  put(root, ball(0.022, 0.014, 0.022, 12), orange, [0, 0.127, 0]);
  // The front, orange, with nothing written: it is too small to read.
  put(root, ball(0.07, 0.05, 0.02), orange, [0, 0.03, 0.17], false).rotation.x = -0.35;
  return root;
}

/** The sombrero vueltiao: cream cane with black rings. */
function vueltiao() {
  const root = new Group();
  const cream = paint('#f4e3bd');
  const black = paint('#2a211c');
  put(
    root,
    turned([
      [0.1, -0.075],
      [0.27, -0.085],
      [0.345, -0.055],
      [0.35, -0.043],
      [0.27, -0.068],
      [0.15, -0.055],
    ]),
    cream
  );
  put(
    root,
    turned([
      [0.176, -0.07],
      [0.17, 0.0],
      [0.15, 0.07],
      [0.12, 0.1],
      [0.05, 0.088],
      [0, 0.082],
    ]),
    cream
  );
  const ring = (from: number[], to: number[]) =>
    put(root, turned([from, to]), black, [0, 0, 0], false);
  ring([0.179, -0.058], [0.175, -0.025]);
  ring([0.168, 0.022], [0.16, 0.045]);
  ring([0.235, -0.0555], [0.2, -0.0525]);
  ring([0.315, -0.0505], [0.285, -0.0605]);
  return root;
}

function graduation() {
  const root = new Group();
  const navy = paint('#26304f');
  const gold = paint('#ffc83d');
  put(
    root,
    turned([
      [0.182, -0.09],
      [0.184, -0.07],
      [0.165, 0.01],
      [0, 0.02],
    ]),
    navy
  );
  const board = put(root, new RoundedBoxGeometry(0.4, 0.026, 0.4, 2, 0.01), navy, [0, 0.03, 0]);
  board.rotation.y = PI / 4;
  put(root, ball(0.022, 0.014, 0.022, 12), gold, [0, 0.05, 0]);
  // The tassel, to the side and a little back, so that it is seen from behind.
  const cord = put(
    root,
    new RoundedBoxGeometry(0.24, 0.012, 0.014, 1, 0.005),
    gold,
    [0.115, 0.05, -0.05],
    false
  );
  cord.rotation.y = 0.42;
  put(root, new CylinderGeometry(0.007, 0.007, 0.09, 6), gold, [0.224, 0.005, -0.1], false);
  put(root, new CylinderGeometry(0.014, 0.024, 0.06, 10), gold, [0.224, -0.06, -0.1]);
  return root;
}

function crown() {
  const root = new Group();
  const gold = paint('#ffc83d');
  put(
    root,
    turned([
      [0.118, -0.05],
      [0.128, -0.05],
      [0.14, 0.03],
      [0.13, 0.03],
      [0.118, -0.05],
    ]),
    gold
  );
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * PI * 2;
    const spike = joint(root, sin(angle) * 0.134, 0.025, cos(angle) * 0.134);
    spike.rotation.y = angle;
    const point = put(
      spike,
      turned([
        [0.05, 0],
        [0.012, 0.075],
        [0, 0.08],
      ]),
      gold
    );
    point.scale.z = 0.35;
    put(spike, ball(0.018, 0.018, 0.018, 10), paint(i % 2 ? '#e5283c' : '#2a7de1'), [0, 0.085, 0]);
  }
  return root;
}

function headphones() {
  const root = new Group();
  const teal = paint('#19b5a5');
  const arch = put(root, new TorusGeometry(0.208, 0.019, 10, 28, PI), paint('#f7f7fb'));
  arch.scale.y = 0.98;
  for (const side of [-1, 1]) {
    put(root, ball(0.042, 0.078, 0.074), teal, [side * 0.21, -0.01, 0]);
    put(root, ball(0.018, 0.045, 0.043), paint('#f7f7fb'), [side * 0.243, -0.01, 0], false);
  }
  return root;
}

function glasses() {
  const root = new Group();
  const frame = paint(ORANGE);
  for (const side of [-1, 1]) {
    const lens = joint(root, side * 0.092, 0, 0);
    lens.rotation.set(-0.12, side * 0.42, 0);
    put(lens, new RoundedBoxGeometry(0.14, 0.098, 0.022, 4, 0.01), frame);
    put(
      lens,
      new RoundedBoxGeometry(0.112, 0.07, 0.03, 4, 0.01),
      flat('#1b2130'),
      [0, 0, 0],
      false
    );
    const shine = put(
      lens,
      new RoundedBoxGeometry(0.014, 0.05, 0.034, 2, 0.005),
      flat('#8fb6e8'),
      [-0.025, 0, 0],
      false
    );
    shine.rotation.z = -0.5;
    const arm = put(root, new RoundedBoxGeometry(0.014, 0.022, 0.2, 2, 0.006), frame, [
      side * 0.183,
      0.01,
      -0.115,
    ]);
    arm.rotation.y = side * 0.2;
  }
  put(root, new RoundedBoxGeometry(0.05, 0.016, 0.018, 2, 0.006), frame, [0, 0.01, 0.022]);
  return root;
}

/** A bag of the Sierra Nevada, woven in cream and brown. */
function mochila() {
  const root = new Group();
  const cream = paint('#f3e6cd');
  const brown = paint('#6b4226');
  const radius = (y: number) => 0.1 + sin(((y + 0.12) / 0.2) * PI) * 0.018;
  const wall = (from: number, to: number, out = 0) =>
    [0, 0.25, 0.5, 0.75, 1].map(t => {
      const y = from + (to - from) * t;
      return [radius(y) + out, y];
    });
  const bag = joint(root, 0, 0, 0);
  bag.scale.z = 0.72;
  put(bag, turned([[0, -0.135], [0.07, -0.133], ...wall(-0.12, 0.08), [0.085, 0.085]]), cream);
  for (const y of [-0.095, 0.035]) {
    put(bag, turned(wall(y, y + 0.022, 0.003)), brown, [0, 0, 0], false);
  }
  const handle = put(root, new TorusGeometry(0.085, 0.011, 8, 24, PI), brown, [0, 0.075, 0]);
  handle.scale.y = 1.25;
  // Its zigzag.
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * PI * 2;
    const line = joint(bag, sin(angle) * 0.119, -0.02, cos(angle) * 0.119);
    line.rotation.y = angle;
    const stitch = new RoundedBoxGeometry(0.012, 0.07, 0.006, 1, 0.002);
    put(line, stitch, brown, [0, 0, 0], false).rotation.z = i % 2 ? 0.65 : -0.65;
  }
  return root;
}

type Fit = {
  shape: () => Group;
  on: 'head' | 'body';
  at: [number, number, number];
  tilt?: number;
  /** How big it is on the road. */
  size: number;
};

export const CLOTHES: Record<Garment, Fit> = {
  cap: { shape: cap, on: 'head', at: [0, 0.27, 0.01], tilt: -0.2, size: 1.25 },
  vueltiao: { shape: vueltiao, on: 'head', at: [0, 0.315, 0], tilt: -0.1, size: 0.95 },
  graduation: { shape: graduation, on: 'head', at: [0, 0.32, 0], tilt: -0.08, size: 1.05 },
  headphones: { shape: headphones, on: 'head', at: [0, 0.135, 0.035], size: 1.15 },
  crown: { shape: crown, on: 'head', at: [0, 0.335, 0.005], tilt: -0.08, size: 1.5 },
  glasses: { shape: glasses, on: 'head', at: [0, 0.186, 0.19], size: 1.35 },
  mochila: { shape: mochila, on: 'body', at: [0.225, 0.045, -0.05], size: 1.6 },
};

/** What the bag hangs from: across the body, from the other shoulder. */
export function strapShape() {
  const strap = new Group();
  const loop = put(strap, new TorusGeometry(0.215, 0.013, 8, 40), paint('#6b4226'));
  loop.scale.set(1.08, 0.94, 1);
  return strap;
}
