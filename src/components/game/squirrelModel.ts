import {
  BackSide,
  Bone,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  PerspectiveCamera,
  RedFormat,
  Scene,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  SplineCurve,
  SRGBColorSpace,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Material } from 'three';

import { poseFor, towards } from '@/lib/squirrel-game/pose';
import type { Mood, Pose } from '@/lib/squirrel-game/pose';

// T-225: the squirrel of Mercampus in 3D, made of simple shapes in code: there is
// no model file to download. It is drawn on its own small canvas and copied to the
// game's, so everything else in the scene stays as it was. This file brings
// Three.js with it: only load it with `import()`.

const INK = '#2b1a10';
const FUR = '#9a5f33';
const FUR_LIGHT = '#c08a55';
const CREAM = '#f0d3a8';
const SHIRT = '#ff6a1a';

/** The side of its canvas, and how many squirrels fit in it. */
const PIXELS = 512;
const VIEW_SIZE = 2;
const EYE_LEVEL = 0.6;
const DISTANCE = 5;
const OUTLINE = 0.013;

export type Look = {
  mood: Mood;
  time: number;
  metres?: number;
  /** 0 faces us, PI shows its back. */
  turn: number;
  /** To the side it is moving to. */
  lean?: number;
  /** 0 by day, 1 at night. */
  night?: number;
  /** Seconds since the last drawing; 0 takes the pose at once. */
  seconds: number;
};

const ball = (x: number, y: number, z: number, detail = 24) =>
  new SphereGeometry(1, detail, Math.round(detail * 0.7)).scale(x, y, z);

/** The same shape, a little bigger: seen from inside, it is the ink around the drawing. */
function inflated(geometry: BufferGeometry): BufferGeometry {
  const bigger = geometry.clone();
  const position = bigger.getAttribute('position');
  const normal = bigger.getAttribute('normal');
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) + normal.getX(i) * OUTLINE,
      position.getY(i) + normal.getY(i) * OUTLINE,
      position.getZ(i) + normal.getZ(i) * OUTLINE
    );
  }
  return bigger;
}

function writtenOnShirt(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.font = '900 84px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERCAMPUS', 256, 68, 490);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const TAIL_LENGTH = 0.86;
const TAIL_BONES = 7;

/** A long drop along Y, thin where it starts and fat near the end, that bends with its bones. */
function tailGeometry(): BufferGeometry {
  const profile = [0.04, 0.066, 0.1, 0.13, 0.148, 0.154, 0.145, 0.113, 0.001];
  const curve = new SplineCurve(
    profile.map((radius, i) => new Vector2(radius, (i / (profile.length - 1)) * TAIL_LENGTH))
  );
  const geometry = new LatheGeometry([new Vector2(0, 0), ...curve.getPoints(36)], 24);
  const position = geometry.getAttribute('position');
  const bones: number[] = [];
  const weights: number[] = [];
  const colours: number[] = [];
  const dark = new Color(FUR);
  const light = new Color(FUR_LIGHT);
  for (let i = 0; i < position.count; i++) {
    const along = Math.min(0.9999, Math.max(0, position.getY(i) / TAIL_LENGTH));
    const at = along * (TAIL_BONES - 1);
    bones.push(Math.floor(at), Math.floor(at) + 1, 0, 0);
    weights.push(1 - (at % 1), at % 1, 0, 0);
    const colour = dark.clone().lerp(light, along > 0.8 ? 1 : along * 0.45);
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** Everything that can turn, by name. */
function build() {
  // Three tones and no more, as in a cartoon.
  const tones = new DataTexture(new Uint8Array([150, 215, 255]), 3, 1, RedFormat);
  tones.minFilter = NearestFilter;
  tones.magFilter = NearestFilter;
  tones.needsUpdate = true;
  const paint = (color: string) => new MeshToonMaterial({ color, gradientMap: tones });
  const ink = new MeshBasicMaterial({ color: INK, side: BackSide });
  const flatInk = new MeshBasicMaterial({ color: '#1a0f0a' });
  const white = new MeshBasicMaterial({ color: '#ffffff' });
  const fur = paint(FUR);
  const cream = paint(CREAM);
  const shirt = paint(SHIRT);

  const put = (
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    [x, y, z]: number[] = [0, 0, 0],
    hasInk = true
  ) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    if (hasInk) mesh.add(new Mesh(inflated(geometry), ink));
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: Object3D, x: number, y: number, z: number) => {
    const group = new Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };

  const root = new Group();
  // It leans and rolls from the hips.
  const body = joint(root, 0, 0.2, 0);

  put(body, ball(0.215, 0.2, 0.19), fur, [0, 0.09, 0]);
  put(body, ball(0.165, 0.165, 0.15), cream, [0, 0.075, 0.058], false);

  const cloth = [
    [0.226, 0.1],
    [0.229, 0.115],
    [0.222, 0.17],
    [0.205, 0.24],
    [0.178, 0.3],
    [0.13, 0.345],
    [0.07, 0.365],
  ].map(([r, y]) => new Vector2(r, y));
  const shirtMesh = put(body, new LatheGeometry(cloth, 32), shirt);
  shirtMesh.scale.z = 0.9;
  // The name, on the chest: a slice of the same shape, just over the cloth.
  const slice = new LatheGeometry(
    [new Vector2(0.226, 0.17), new Vector2(0.209, 0.24)],
    16,
    -0.78,
    1.56
  );
  const name = put(
    body,
    slice,
    new MeshBasicMaterial({ map: writtenOnShirt(), transparent: true }),
    [0, 0, 0],
    false
  );
  name.scale.set(1.012, 1, 0.915);

  const head = joint(body, 0, 0.37, 0.01);
  put(head, ball(0.2, 0.178, 0.185, 32), fur, [0, 0.14, 0.02]);
  put(head, ball(0.1, 0.07, 0.075), cream, [0, 0.085, 0.165]);
  put(head, ball(0.028, 0.02, 0.018, 12), flatInk, [0, 0.125, 0.236], false);
  const tooth = put(head, ball(0.021, 0.026, 0.012, 12), white, [0, 0.03, 0.218], false);
  tooth.rotation.x = 0.35;

  const eyes = [-1, 1].map(side => {
    const eye = joint(head, side * 0.092, 0.175, 0.168);
    eye.rotation.set(-0.12, side * 0.42, 0);
    put(eye, ball(0.041, 0.05, 0.02, 20), flatInk, [0, 0, 0], false);
    put(eye, ball(0.013, 0.015, 0.008, 10), white, [0.012, 0.018, 0.016], false);
    return eye;
  });
  for (const side of [-1, 1]) {
    const ear = joint(head, side * 0.125, 0.275, -0.005);
    ear.rotation.z = -side * 0.3;
    put(ear, ball(0.052, 0.085, 0.032), fur, [0, 0.03, 0]);
    put(ear, ball(0.028, 0.055, 0.014), cream, [0, 0.028, 0.024], false);
    for (const n of [-1, 0, 1]) {
      const whisker = put(
        head,
        new CylinderGeometry(0.0028, 0.0028, 0.15, 5),
        flatInk,
        [side * 0.165, 0.085 + n * 0.022, 0.165],
        false
      );
      whisker.rotation.z = Math.PI / 2 + side * n * 0.22;
      whisker.rotation.y = side * 0.35;
    }
  }

  const arms = [1, -1].map(side => {
    // The left of the squirrel is on our right when it faces us.
    const shoulder = joint(body, side * 0.15, 0.28, 0.01);
    put(shoulder, ball(0.072, 0.09, 0.075), shirt, [side * 0.012, -0.045, 0]);
    const elbow = joint(shoulder, side * 0.014, -0.115, 0);
    put(elbow, ball(0.047, 0.085, 0.049), fur, [0, -0.045, 0]);
    put(elbow, ball(0.05, 0.046, 0.05, 16), fur, [0, -0.125, 0.008]);
    return { shoulder, elbow, side };
  });
  const legs = [1, -1].map(side => {
    const hip = joint(root, side * 0.115, 0.2, 0);
    put(hip, ball(0.09, 0.115, 0.1), fur, [0, -0.055, 0]);
    put(hip, ball(0.066, 0.042, 0.115), fur, [side * 0.012, -0.158, 0.045]);
    return hip;
  });

  const tailRoot = joint(body, 0, 0.03, -0.15);
  const bones: Bone[] = [];
  for (let i = 0; i < TAIL_BONES; i++) {
    const bone = new Bone();
    bone.position.y = i === 0 ? 0 : TAIL_LENGTH / (TAIL_BONES - 1);
    bones[i - 1]?.add(bone);
    bones.push(bone);
  }
  const tail = tailGeometry();
  const skin = new SkinnedMesh(
    tail,
    new MeshToonMaterial({ vertexColors: true, gradientMap: tones })
  );
  const skinInk = new SkinnedMesh(inflated(tail), ink);
  tailRoot.add(bones[0], skin, skinInk);
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  for (const mesh of [skin, skinInk]) {
    mesh.bind(skeleton, mesh.matrixWorld);
    // Its box is that of the straight tail; it is always in view anyway.
    mesh.frustumCulled = false;
  }

  return { root, body, head, eyes, arms, legs, bones };
}

type Model = ReturnType<typeof build>;

function hold(model: Model, pose: Pose) {
  const { root, body, head, eyes, arms, legs, bones } = model;
  root.position.y = pose.lift;
  root.scale.set(1 - pose.squash / 2, 1 + pose.squash, 1 - pose.squash / 2);
  body.rotation.set(pose.pitch, 0, pose.roll);
  head.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll);
  for (const eye of eyes) eye.scale.y = pose.eyes;
  for (const { shoulder, elbow, side } of arms) {
    const isLeft = side === 1;
    shoulder.rotation.set(
      -(isLeft ? pose.armLeft : pose.armRight),
      0,
      side * (isLeft ? pose.armLeftOut : pose.armRightOut)
    );
    const bend = isLeft ? pose.elbowLeft : pose.elbowRight;
    // An arm down bends forwards; one that is up bends to the side, to wave.
    const up = Math.min(1, Math.max(0, (isLeft ? pose.armLeftOut : pose.armRightOut) - 1));
    elbow.rotation.set(-bend * (1 - up), 0, side * bend * up);
  }
  legs[0].rotation.x = -pose.legLeft;
  legs[1].rotation.x = -pose.legRight;
  bones.forEach((bone, i) => {
    // Out behind the back, up, and the end falls backwards: the S of a squirrel.
    const bend = i === 0 ? -0.75 : i < 4 ? pose.curl : -pose.curl * 1.5;
    bone.rotation.set(bend, 0, pose.sway * (0.35 + i * 0.12));
  });
}

/** Throws if the browser has no WebGL: whoever calls it keeps the flat drawing. */
export function createSquirrel() {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(PIXELS, PIXELS, false);

  const model = build();
  const facing = new Group();
  facing.add(model.root);
  const scene = new Scene();
  const sky = new HemisphereLight('#ffffff', '#b58a68', 1.5);
  const sun = new DirectionalLight('#fff3df', 2.1);
  scene.add(facing, sky, sun, sun.target);
  const camera = new PerspectiveCamera(
    (Math.atan(VIEW_SIZE / 2 / DISTANCE) * 360) / Math.PI,
    1,
    0.1,
    20
  );
  const feet = new Vector3();
  // One for each canvas it is on: they may be doing different things.
  const poses = new WeakMap<CanvasRenderingContext2D, Pose>();

  return {
    /** The browser can take WebGL away at any time, such as on a phone short of memory. */
    isLost: () => renderer.getContext().isContextLost(),
    /** Draws it with its feet on (x, y), and `tall` pixels of the target for each squirrel. */
    draw(ctx: CanvasRenderingContext2D, x: number, y: number, tall: number, look: Look) {
      const target = poseFor(look.mood, look.time, look.metres);
      const before = poses.get(ctx);
      const pose =
        before && look.seconds > 0
          ? towards(before, target, 1 - Math.exp(-look.seconds * 22))
          : target;
      poses.set(ctx, pose);
      hold(model, pose);
      const lean = look.lean ?? 0;
      // It looks a little to where it goes, and leans into it.
      facing.rotation.set(0, look.turn - lean * 0.55, 0);
      model.root.rotation.z = lean * 0.3;

      // From behind, the game looks from above; to say hello, we are at its height.
      const above = 0.06 + 0.12 * (1 - Math.cos(look.turn));
      camera.position.set(0, EYE_LEVEL + Math.sin(above) * DISTANCE, Math.cos(above) * DISTANCE);
      camera.lookAt(0, EYE_LEVEL, 0);
      camera.updateMatrixWorld();
      sun.position.set(-2, 3.5, 3);
      const night = look.night ?? 0;
      sky.intensity = 1.5 - night * 0.45;
      sun.intensity = 2.1 - night * 0.8;
      renderer.render(scene, camera);

      feet.set(0, 0, 0).project(camera);
      const side = tall * VIEW_SIZE;
      ctx.drawImage(canvas, x - side / 2, y - ((1 - feet.y) / 2) * side, side, side);
    },
    dispose() {
      scene.traverse(thing => {
        if (!(thing instanceof Mesh)) return;
        thing.geometry.dispose();
        const { map, gradientMap } = thing.material;
        map?.dispose();
        gradientMap?.dispose();
        thing.material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Squirrel = ReturnType<typeof createSquirrel>;
