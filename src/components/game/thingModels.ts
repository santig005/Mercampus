import {
  CapsuleGeometry,
  CatmullRomCurve3,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { CLOTHES } from '@/components/game/clothes';
import type { Kind } from '@/lib/squirrel-game/engine';
import { GARMENTS } from '@/lib/squirrel-game/wardrobe';
import type { Garment } from '@/lib/squirrel-game/wardrobe';
import { ball, flat, joint, paint, painted, put, turned } from '@/components/game/toon';

// T-226: what the squirrel finds on its way. One lane is 1 wide. What stands on the
// ground has it at y = 0; what floats has its middle there.

export type Model = {
  root: Group;
  /** `t` goes from 0 to 1 and round again. */
  move: (t: number) => void;
};

const { sin, PI } = Math;
const TURN = PI * 2;

const spin = (root: Group) => (t: number) => {
  root.rotation.y = t * TURN;
};

function cone(): Model {
  const root = new Group();
  const orange = paint('#ff5a1f');
  put(root, new RoundedBoxGeometry(0.62, 0.08, 0.62, 3, 0.035), orange, [0, 0.04, 0]);
  const radius = (y: number) => 0.225 - (y - 0.07) * 0.28;
  put(
    root,
    turned([
      [radius(0.07), 0.07],
      [radius(0.68), 0.68],
      [0.03, 0.71],
      [0, 0.712],
    ]),
    orange
  );
  for (const y of [0.22, 0.45]) {
    const band = [
      [radius(y) + 0.004, y],
      [radius(y + 0.11) + 0.004, y + 0.11],
    ];
    put(root, turned(band), paint('#ffffff'), [0, 0, 0], false);
  }
  return { root, move: () => {} };
}

function bin(): Model {
  const root = new Group();
  const wall = (y: number) => 0.235 + y * 0.1;
  put(
    root,
    turned([
      [0, 0],
      [0.22, 0],
      [wall(0.03), 0.03],
      [wall(0.7), 0.7],
    ]),
    paint('#2fa866')
  );
  // Three arrows would be a smudge at this size: three bars say "bin" too.
  for (const angle of [-0.55, 0, 0.55]) {
    const bar = [
      [wall(0.16) + 0.006, 0.16],
      [wall(0.56) + 0.006, 0.56],
    ];
    put(root, turned(bar, angle - 0.1, 0.2), flat('#eafff2'), [0, 0, 0], false);
  }
  const lid = joint(root, 0, 0.7, 0);
  put(
    lid,
    turned([
      [0.34, 0],
      [0.35, 0.02],
      [0.345, 0.07],
      [0.22, 0.125],
      [0, 0.145],
    ]),
    paint('#218a50')
  );
  put(lid, new RoundedBoxGeometry(0.18, 0.05, 0.05, 3, 0.02), paint('#218a50'), [0, 0.155, 0]);
  return {
    root,
    // The lid does not close well.
    move: t => {
      lid.rotation.z = sin(t * TURN) * 0.05;
      lid.position.y = 0.7 + Math.max(0, sin(t * TURN * 2)) * 0.02;
    },
  };
}

function dog(): Model {
  const root = new Group();
  const tan = paint('#eda24e');
  const light = paint('#f9cf8b');
  const brown = paint('#b9692c');
  const dark = flat('#24120c');
  const white = flat('#ffffff');

  put(root, ball(0.23, 0.29, 0.21), tan, [0, 0.3, -0.03]);
  put(root, ball(0.15, 0.19, 0.12), light, [0, 0.32, 0.09], false);
  const tail = joint(root, 0.16, 0.14, -0.16);
  const curve = new CatmullRomCurve3([
    new Vector3(0, 0, 0),
    new Vector3(0.18, 0.02, 0),
    new Vector3(0.28, 0.16, 0),
    new Vector3(0.25, 0.32, 0),
  ]);
  put(tail, new TubeGeometry(curve, 16, 0.048, 12), tan);
  put(tail, ball(0.05, 0.06, 0.05, 16), brown, [0.25, 0.33, 0]);
  for (const side of [-1, 1]) {
    put(root, ball(0.125, 0.15, 0.17), tan, [side * 0.21, 0.15, 0.0]);
    put(root, ball(0.08, 0.05, 0.1), light, [side * 0.25, 0.045, 0.16]);
    put(root, new CapsuleGeometry(0.066, 0.2, 6, 16), tan, [side * 0.105, 0.18, 0.16]);
    put(root, ball(0.08, 0.052, 0.1), light, [side * 0.105, 0.048, 0.2]);
  }

  const head = joint(root, 0, 0.53, 0.06);
  put(head, ball(0.275, 0.235, 0.22, 32), tan, [0, 0.18, 0]);
  const jaw = joint(head, 0, 0.09, 0.1);
  put(jaw, ball(0.11, 0.055, 0.1), light, [0, -0.045, 0.09]);
  put(jaw, ball(0.092, 0.04, 0.09), flat('#8c1f2b'), [0, -0.012, 0.095], false);
  put(jaw, ball(0.05, 0.02, 0.07), flat('#ff8a94'), [0, 0.006, 0.105], false);
  put(head, ball(0.14, 0.085, 0.115), light, [0, 0.13, 0.18]);
  put(head, ball(0.048, 0.034, 0.028, 14), dark, [0, 0.175, 0.29], false);
  for (const side of [-1, 1]) {
    const fang = put(
      head,
      turned([
        [0, -0.055],
        [0.016, 0],
        [0, 0.01],
      ]),
      white,
      [side * 0.065, 0.075, 0.262],
      false
    );
    fang.scale.x = 1.1;
    put(
      jaw,
      turned([
        [0.014, 0],
        [0, 0.045],
      ]),
      white,
      [side * 0.05, -0.005, 0.165],
      false
    );
    const eye = joint(head, side * 0.115, 0.245, 0.182);
    eye.rotation.set(-0.15, side * 0.4, 0);
    put(eye, ball(0.062, 0.058, 0.022, 20), white);
    put(eye, ball(0.026, 0.03, 0.01, 14), dark, [-side * 0.018, -0.008, 0.02], false);
    // Down to the nose: angry.
    const brow = put(
      eye,
      new RoundedBoxGeometry(0.17, 0.045, 0.04, 3, 0.018),
      dark,
      [0, 0.056, 0.02],
      false
    );
    brow.rotation.z = side * 0.48;
    const ear = joint(head, side * 0.215, 0.34, 0);
    ear.rotation.z = side * 0.75;
    put(ear, ball(0.075, 0.145, 0.045), brown, [0, -0.09, 0.01]);
  }
  return {
    root,
    // It barks twice, and stops to breathe.
    move: t => {
      const bark = t < 0.6 ? Math.max(0, sin((t / 0.6) * TURN * 2 - 0.4)) : 0;
      jaw.rotation.x = 0.08 + bark * 0.55;
      head.rotation.x = -bark * 0.2;
      head.position.y = 0.53 + bark * 0.03;
      tail.rotation.y = sin(t * TURN * 3) * 0.35;
      root.scale.set(1 - bark * 0.02, 1 + bark * 0.035, 1);
    },
  };
}

function cookie(): Model {
  const root = new Group();
  const disc = joint(root, 0, 0, 0);
  disc.rotation.x = PI / 2;
  put(
    disc,
    turned([
      [0, -0.05],
      [0.17, -0.048],
      [0.215, -0.025],
      [0.222, 0],
      [0.215, 0.025],
      [0.17, 0.048],
      [0, 0.05],
    ]),
    paint('#d9964a')
  );
  const chip = paint('#5a2d16');
  const places = [
    [0.02, 0.03],
    [0.13, 0.04],
    [-0.1, 0.09],
    [-0.12, -0.05],
    [0.03, -0.13],
    [0.06, 0.14],
    [0.13, -0.08],
  ];
  for (const face of [-1, 1]) {
    for (const [x, z] of places) {
      put(disc, ball(0.03, 0.02, 0.03, 10), chip, [x * face, face * 0.048, z], false);
    }
  }
  return { root, move: spin(root) };
}

/** Its poles look up. */
export function magnetShape(): Group {
  const root = new Group();
  const red = paint('#e5283c');
  const bow = put(root, new TorusGeometry(0.145, 0.062, 14, 24, PI), red, [0, -0.04, 0]);
  bow.rotation.z = PI;
  for (const side of [-1, 1]) {
    const leg = (from: number, to: number) => [
      [0, from],
      [0.06, from],
      [0.062, from + 0.004],
      [0.062, to - 0.004],
      [0.06, to],
      [0, to],
    ];
    put(root, turned(leg(-0.045, 0.07)), red, [side * 0.145, 0, 0]);
    put(root, turned(leg(0.07, 0.17)), paint('#dfe6ee'), [side * 0.145, 0, 0]);
  }
  return root;
}

export function cupShape(): Group {
  const root = new Group();
  const wall = (y: number) => 0.105 + (y + 0.2) * 0.13;
  put(
    root,
    turned([
      [0, -0.2],
      [0.1, -0.2],
      [wall(-0.19), -0.19],
      [wall(0.13), 0.13],
    ]),
    paint('#fff6e6')
  );
  put(
    root,
    turned([
      [wall(-0.1) + 0.007, -0.1],
      [wall(0.05) + 0.007, 0.05],
    ]),
    paint('#a8672f'),
    [0, 0, 0],
    false
  );
  put(
    root,
    turned([
      [0.162, 0.125],
      [0.165, 0.14],
      [0.155, 0.17],
      [0.135, 0.175],
      [0.13, 0.2],
      [0, 0.205],
    ]),
    paint('#4a2a18')
  );
  return root;
}

export function cardShape(): Group {
  const root = new Group();
  put(root, new RoundedBoxGeometry(0.42, 0.3, 0.035, 3, 0.016), paint('#2a7de1'));
  const picture = painted(256, 176, ctx => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 48, 256, 128);
    ctx.fillStyle = '#2a7de1';
    ctx.fillRect(0, 0, 256, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CARNÉ', 128, 36);
    ctx.fillStyle = '#ffb27d';
    ctx.fillRect(20, 66, 76, 90);
    ctx.fillStyle = '#7a4524';
    ctx.beginPath();
    ctx.arc(58, 104, 22, 0, TURN);
    ctx.ellipse(58, 160, 34, 28, 0, PI, TURN);
    ctx.fill();
    ctx.fillStyle = '#8fa3bd';
    ctx.fillRect(116, 74, 118, 16);
    ctx.fillRect(116, 104, 90, 16);
    ctx.fillRect(116, 134, 104, 16);
  });
  for (const face of [0, PI]) {
    const side = put(
      root,
      new PlaneGeometry(0.385, 0.265),
      new MeshBasicMaterial({ map: picture }),
      [0, 0, face ? -0.019 : 0.019],
      false
    );
    side.rotation.y = face;
  }
  return root;
}

/** Two tanks and their straps. The fire is apart, since it moves. */
export function jetpackShape(): Group {
  const root = new Group();
  const metal = paint('#e9eef4');
  const purple = paint('#7b3fe4');
  const dark = paint('#39404d');
  put(root, new RoundedBoxGeometry(0.12, 0.2, 0.08, 3, 0.02), dark, [0, 0, 0.01]);
  for (const side of [-1, 1]) {
    const x = side * 0.092;
    put(
      root,
      turned([
        [0, -0.15],
        [0.078, -0.15],
        [0.082, -0.13],
        [0.082, 0.09],
      ]),
      metal,
      [x, 0, 0]
    );
    put(
      root,
      turned([
        [0.083, 0.085],
        [0.07, 0.14],
        [0.036, 0.19],
        [0, 0.205],
      ]),
      purple,
      [x, 0, 0]
    );
    put(
      root,
      turned([
        [0.0835, -0.07],
        [0.0835, -0.02],
      ]),
      purple,
      [x, 0, 0],
      false
    );
    put(
      root,
      turned([
        [0.066, -0.2],
        [0.042, -0.15],
      ]),
      dark,
      [x, 0, 0]
    );
  }
  return root;
}

/** Its top is where it comes out. */
export function fireShape(): Group {
  const root = new Group();
  const flame = (radius: number, length: number) => [
    [0, -length],
    [radius * 0.55, -length * 0.55],
    [radius, -length * 0.2],
    [radius * 0.7, 0],
    [0, 0.005],
  ];
  put(root, turned(flame(0.06, 0.3)), flat('#ff7a1a'), [0, 0, 0], false);
  for (const z of [-0.03, 0.03]) {
    put(root, turned(flame(0.036, 0.19)), flat('#ffe066'), [0, 0, z], false);
  }
  return root;
}

function jetpack(): Model {
  const root = new Group();
  root.add(jetpackShape());
  const fires = [-1, 1].map(side => {
    const fire = fireShape();
    fire.position.set(side * 0.092, -0.19, 0);
    root.add(fire);
    return fire;
  });
  root.scale.setScalar(1.15);
  const turn = spin(root);
  return {
    root,
    move: t => {
      turn(t);
      for (const fire of fires) fire.scale.y = 0.6 + sin(t * TURN * 6) * 0.12;
    },
  };
}

const floating = (shape: () => Group, size: number) => (): Model => {
  const root = new Group();
  root.add(shape());
  root.scale.setScalar(size);
  return { root, move: spin(root) };
};

type Drawing = { build: () => Model; frames: number; pixels: number; floats: boolean };

const clothes = Object.fromEntries(
  GARMENTS.map(kind => {
    const { shape, size } = CLOTHES[kind];
    return [kind, { build: floating(shape, size), frames: 12, pixels: 192, floats: true }];
  })
) as Record<Garment, Drawing>;

/** How each one is drawn: how many different pictures it needs, and how sharp. */
export const THINGS: Record<Kind, Drawing> = {
  ...clothes,
  cone: { build: cone, frames: 1, pixels: 256, floats: false },
  bin: { build: bin, frames: 12, pixels: 256, floats: false },
  dog: { build: dog, frames: 20, pixels: 320, floats: false },
  cookie: { build: cookie, frames: 24, pixels: 192, floats: true },
  magnet: { build: floating(magnetShape, 1.25), frames: 24, pixels: 224, floats: true },
  coffee: { build: floating(cupShape, 1.2), frames: 24, pixels: 224, floats: true },
  jetpack: { build: jetpack, frames: 24, pixels: 256, floats: true },
  card: { build: floating(cardShape, 1.15), frames: 24, pixels: 224, floats: true },
};
