import {
  Bone,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  MeshBasicMaterial,
  MeshToonMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SplineCurve,
  TorusGeometry,
  Uint16BufferAttribute,
  Vector2,
} from 'three';

import {
  cardShape,
  cupShape,
  fireShape,
  jetpackShape,
  magnetShape,
} from '@/components/game/thingModels';
import { CLOTHES, strapShape } from '@/components/game/clothes';
import {
  ball,
  flat,
  fuse,
  INK,
  inflated,
  joint,
  paint,
  painted,
  put,
  TONES,
} from '@/components/game/toon';
import type { Pose } from '@/lib/squirrel-game/pose';
import type { Power } from '@/lib/squirrel-game/engine';
import { GARMENTS } from '@/lib/squirrel-game/wardrobe';
import type { Garment } from '@/lib/squirrel-game/wardrobe';

export type Wearable = Power | Garment;

// T-225: the squirrel of Mercampus in 3D, made of simple shapes in code: there is
// no model file to download. Facing us, its left is on our right.

const FUR = '#9a5f33';
const FUR_LIGHT = '#c08a55';
const CREAM = '#f0d3a8';
const SHIRT = '#ff6a1a';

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
export function buildSquirrel() {
  const flatInk = flat('#1a0f0a');
  const white = flat('#ffffff');
  const fur = paint(FUR);
  const cream = paint(CREAM);
  const shirt = paint(SHIRT);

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
  const name = painted(512, 128, ctx => {
    ctx.fillStyle = '#fff';
    ctx.font = '900 84px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MERCAMPUS', 256, 68, 490);
  });
  const chest = put(
    body,
    slice,
    new MeshBasicMaterial({ map: name, transparent: true }),
    [0, 0, 0],
    false
  );
  chest.scale.set(1.012, 1, 0.915);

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
  const ears = [-1, 1].map(side => {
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
    return ear;
  });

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
    new MeshToonMaterial({ vertexColors: true, gradientMap: TONES })
  );
  const skinInk = new SkinnedMesh(inflated(tail), INK);
  tailRoot.add(bones[0], skin, skinInk);
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  for (const mesh of [skin, skinInk]) {
    mesh.bind(skeleton, mesh.matrixWorld);
    // Its box is that of the straight tail; it is always in view anyway.
    mesh.frustumCulled = false;
  }

  // What it wears while a power lasts: the magnet up in its left hand, the coffee in
  // the right one, and the student card round its neck, on the back.
  const magnet = joint(arms[0].elbow, 0, -0.2, 0);
  magnet.add(magnetShape());
  magnet.children[0].scale.setScalar(0.85);
  magnet.children[0].position.y = 0.07;
  const coffee = joint(arms[1].elbow, 0, -0.17, 0.01);
  coffee.add(cupShape());
  coffee.children[0].scale.setScalar(0.74);
  const card = joint(body, 0, 0.36, 0);
  const ribbon = put(card, new TorusGeometry(0.145, 0.016, 8, 32), paint('#2a7de1'));
  ribbon.rotation.x = Math.PI / 2 - 0.25;
  const hanging = joint(card, 0, -0.03, -0.19);
  hanging.rotation.x = 0.12;
  const plate = cardShape();
  plate.position.y = -0.11;
  plate.scale.setScalar(0.8);
  hanging.add(plate);
  const jetpack = joint(body, 0, 0.2, -0.235);
  jetpack.add(jetpackShape());
  const fires = [-1, 1].map(side => {
    const fire = fireShape();
    fire.position.set(side * 0.092, -0.19, 0);
    jetpack.add(fire);
    return fire;
  });

  const clothes = Object.fromEntries(
    GARMENTS.map(kind => {
      const { shape, on, at, tilt = 0 } = CLOTHES[kind];
      const garment = joint(on === 'head' ? head : body, ...at);
      garment.rotation.x = tilt;
      garment.add(shape());
      return [kind, garment];
    })
  ) as Record<Garment, Group>;
  // From the right shoulder to the left hip.
  const strap = strapShape();
  strap.position.set(-0.2, 0.16, 0.05);
  strap.rotation.set(Math.PI / 2, 0.72, 0);
  clothes.mochila.add(strap);
  const worn: Record<Wearable, Group> = { magnet, coffee, card, jetpack, ...clothes };
  for (const thing of Object.values(worn)) thing.visible = false;

  fuse(root);
  return { root, body, head, eyes, arms, legs, bones, ears, worn, fires };
}

export type SquirrelModel = ReturnType<typeof buildSquirrel>;

export function hold(model: SquirrelModel, pose: Pose) {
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

const parentTurn = new Quaternion();
const upright = new Quaternion();

/** How much of each thing it wears, from 0 to 1. What is in its hands stays upright. */
export function wear(
  { root, ears, worn, fires }: SquirrelModel,
  amounts: Record<Wearable, number>,
  time: number
) {
  fires.forEach((fire, i) => {
    fire.scale.set(1, 1 + Math.sin(time * 41 + i * 2) * 0.22 + Math.sin(time * 67) * 0.1, 1);
  });
  for (const [kind, thing] of Object.entries(worn) as [Wearable, Group][]) {
    const amount = amounts[kind];
    thing.visible = amount > 0.02;
    // A little too big for a moment: it pops into its hand.
    thing.scale.setScalar(Math.max(0.01, amount + Math.sin(amount * Math.PI) * 0.4));
  }
  // Under a hat, its ears bend.
  for (const ear of ears) ear.scale.y = 1 - Math.max(amounts.graduation, amounts.vueltiao) * 0.45;
  root.updateWorldMatrix(true, true);
  for (const thing of [worn.magnet, worn.coffee]) {
    root.parent!.getWorldQuaternion(upright);
    thing.parent!.getWorldQuaternion(parentTurn).invert();
    thing.quaternion.copy(parentTurn.multiply(upright));
  }
}
