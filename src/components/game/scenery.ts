import { CylinderGeometry, Group, MeshBasicMaterial, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { ball, flat, paint, painted, put, turned } from '@/components/game/toon';
import type { Scenery } from '@/lib/squirrel-game/campus';

// T-231: the campus at the sides of the road. One lane is 1 wide, and the ground is at
// y = 0. Each one is drawn from both sides of the road, by day and by night.

const { PI } = Math;
const box = (width: number, height: number, depth: number, round = 0.015) =>
  new RoundedBoxGeometry(width, height, depth, 2, round);

function sign(
  root: Group,
  [width, height]: number[],
  at: number[],
  background: string,
  colour: string,
  text: string
) {
  const picture = painted(512, Math.round((512 * height) / width), ctx => {
    const { width: w, height: h } = ctx.canvas;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = colour;
    ctx.font = `900 ${h * 0.66}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h * 0.54, w * 0.88);
  });
  const material = new MeshBasicMaterial({ map: picture });
  put(root, new PlaneGeometry(width, height), material, at, false);
}

export type Lit = { root: Group; setNight: (isNight: boolean) => void };

/** Windows are blue by day and lit by night. */
function windows() {
  const glass = [paint('#8fc4e8'), flat('#ffdf8a'), paint('#48566f')];
  const all: { mesh: ReturnType<typeof put>; isLit: boolean }[] = [];
  return {
    add(root: Group, width: number, height: number, at: number[]) {
      // Someone is always studying late, but not in every room.
      const isLit = (all.length * 7) % 5 < 3;
      // In a group of its own, since its colour changes.
      const pane = new Group();
      root.add(pane);
      all.push({ mesh: put(pane, box(width, height, 0.04), glass[0], at), isLit });
    },
    setNight(isNight: boolean) {
      for (const { mesh, isLit } of all) mesh.material = glass[isNight ? (isLit ? 1 : 2) : 0];
    },
  };
}

function stand(name: string, colour: string, goods: (root: Group) => void): Lit {
  const root = new Group();
  const wood = paint('#b9793f');
  const white = paint('#fff7ea');
  const stripe = paint(colour);
  put(root, box(1.7, 0.62, 0.7), wood, [0, 0.31, 0]);
  put(root, box(1.84, 0.07, 0.84), white, [0, 0.65, 0]);
  for (const side of [-1, 1]) {
    put(root, new CylinderGeometry(0.03, 0.03, 1.5, 10), white, [side * 0.82, 0.75, 0.32]);
    put(root, new CylinderGeometry(0.03, 0.03, 1.6, 10), white, [side * 0.82, 0.8, -0.32]);
  }
  for (let i = 0; i < 8; i++) {
    const awning = put(root, box(0.25, 0.05, 1.06), i % 2 ? white : stripe, [
      (i - 3.5) * 0.248,
      1.56,
      0.06,
    ]);
    awning.rotation.x = 0.26;
    const edge = put(root, ball(0.124, 0.09, 0.03, 14), i % 2 ? white : stripe, [
      (i - 3.5) * 0.248,
      1.41,
      0.57,
    ]);
    edge.rotation.x = 0.05;
  }
  put(root, box(1.36, 0.36, 0.05), stripe, [0, 1.93, 0]);
  sign(root, [1.28, 0.29], [0, 1.93, 0.03], colour, '#ffffff', name);
  sign(root, [1.2, 0.2], [0, 0.33, 0.356], '#b9793f', '#fff1d6', 'MERCAMPUS');
  goods(root);
  return { root, setNight: () => {} };
}

const arepas = () =>
  stand('AREPAS', '#ff6a1a', root => {
    const corn = paint('#ffd98a');
    const grill = paint('#3a3f4b');
    put(root, box(0.8, 0.07, 0.44), grill, [-0.35, 0.72, 0.08]);
    for (const [x, z] of [
      [-0.6, 0],
      [-0.36, 0.05],
      [-0.12, 0],
      [-0.48, 0.2],
      [-0.24, 0.2],
    ]) {
      put(root, new CylinderGeometry(0.105, 0.105, 0.045, 18), corn, [x, 0.78, z]);
    }
    for (const n of [0, 1, 2]) {
      put(root, new CylinderGeometry(0.13, 0.13, 0.05, 18), corn, [0.45, 0.71 + n * 0.055, 0.1]);
    }
  });

const jugos = () =>
  stand('JUGOS', '#1f9d6b', root => {
    const jars = ['#ffb020', '#e8455d', '#8bc53f'];
    jars.forEach((colour, i) => {
      const x = -0.55 + i * 0.34;
      put(root, new CylinderGeometry(0.115, 0.095, 0.3, 18), paint(colour), [x, 0.84, 0.05]);
      put(root, new CylinderGeometry(0.12, 0.12, 0.045, 18), paint('#fff7ea'), [x, 1.01, 0.05]);
    });
    const fruit = paint('#ff9a1f');
    for (const [x, y] of [
      [0.42, 0.76],
      [0.6, 0.76],
      [0.51, 0.9],
    ]) {
      put(root, ball(0.09, 0.085, 0.09, 16), fruit, [x, y, 0.1]);
    }
  });

function library(): Lit {
  const root = new Group();
  const stone = paint('#f1e4cc');
  const trim = paint('#d9c39c');
  const roof = paint('#c4623a');
  const glass = windows();
  put(root, box(4.2, 2.1, 1.2), stone, [0, 1.2, -0.3]);
  [0, 1, 2].forEach(n =>
    put(root, box(2.5 - n * 0.2, 0.07, 0.8), trim, [0, 0.035 + n * 0.07, 0.62 - n * 0.1])
  );
  put(root, box(4.4, 0.16, 1.4), trim, [0, 2.3, -0.3]);
  for (const x of [-1.72, -1.2, 1.2, 1.72]) {
    for (const y of [0.75, 1.6]) glass.add(root, 0.32, 0.5, [x, y, 0.3]);
  }
  // The porch: columns and a roof with its point.
  for (const x of [-0.8, -0.27, 0.27, 0.8]) {
    put(root, new CylinderGeometry(0.085, 0.1, 1.45, 14), stone, [x, 0.94, 0.62]);
    put(root, box(0.26, 0.08, 0.26), trim, [x, 1.68, 0.62]);
  }
  put(root, box(0.42, 0.95, 0.05), paint('#7b4a2a'), [0, 0.68, 0.31]);
  put(root, box(2.1, 0.36, 0.5), trim, [0, 1.9, 0.52]);
  sign(root, [1.8, 0.24], [0, 1.9, 0.78], '#d9c39c', '#5a3a22', 'BIBLIOTECA');
  const point = put(root, new CylinderGeometry(0.62, 0.62, 0.52, 3), roof, [0, 2.36, 0.5]);
  point.rotation.set(PI / 2, PI, 0);
  point.scale.set(1.98, 1, 0.75);
  return { root, setNight: glass.setNight };
}

function faculty(): Lit {
  const root = new Group();
  const brick = paint('#c26a45');
  const concrete = paint('#e7e2da');
  const glass = windows();
  put(root, box(3.3, 3, 1.3), brick, [0, 1.5, -0.3]);
  for (const y of [0.06, 1.06, 2.03, 3]) put(root, box(3.46, 0.12, 1.46), concrete, [0, y, -0.3]);
  for (const y of [1.55, 2.52]) {
    for (let i = 0; i < 5; i++) glass.add(root, 0.44, 0.52, [(i - 2) * 0.61, y, 0.36]);
  }
  for (const x of [-1.15, 1.15]) glass.add(root, 0.72, 0.55, [x, 0.55, 0.36]);
  put(root, box(0.82, 0.78, 0.06), paint('#3f5873'), [0, 0.5, 0.36]);
  put(root, box(1.2, 0.08, 0.5), concrete, [0, 0.97, 0.6]);
  sign(root, [1.7, 0.27], [0, 3.27, 0.3], '#2a3350', '#ffffff', 'FACULTAD');
  put(root, box(1.78, 0.35, 0.06), paint('#2a3350'), [0, 3.27, 0.26]);
  return { root, setNight: glass.setNight };
}

function billboard(): Lit {
  const root = new Group();
  const metal = paint('#4a5060');
  for (const x of [-0.7, 0.7]) {
    put(root, new CylinderGeometry(0.05, 0.05, 1.3, 10), metal, [x, 0.65, 0]);
  }
  put(root, box(2.3, 1.15, 0.1), metal, [0, 1.75, 0]);
  const picture = painted(512, 248, ctx => {
    ctx.fillStyle = '#ff7622';
    ctx.fillRect(0, 0, 512, 248);
    ctx.fillStyle = '#ffe3c4';
    ctx.beginPath();
    ctx.arc(420, 230, 120, 0, PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#24140a';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.fillText('¿Hambre?', 200, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 62px Arial, sans-serif';
    ctx.fillText('MERCAMPUS', 236, 186, 420);
  });
  put(
    root,
    new PlaneGeometry(2.14, 1.02),
    new MeshBasicMaterial({ map: picture }),
    [0, 1.75, 0.055],
    false
  );
  for (const x of [-0.6, 0, 0.6]) {
    put(
      root,
      turned([
        [0, 0],
        [0.07, 0],
        [0.04, 0.08],
        [0, 0.09],
      ]),
      metal,
      [x, 2.33, 0.08]
    );
  }
  return { root, setNight: () => {} };
}

export const BUILDERS: Record<Scenery, () => Lit> = { library, arepas, faculty, jugos, billboard };
