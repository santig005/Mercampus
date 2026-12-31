import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';

import { buildSquirrel, hold, wear } from '@/components/game/squirrelModel';
import { BUILDERS } from '@/components/game/scenery';
import type { Lit } from '@/components/game/scenery';
import { PLACES, SCENERY } from '@/lib/squirrel-game/campus';
import type { Scenery } from '@/lib/squirrel-game/campus';
import type { Wearable } from '@/components/game/squirrelModel';
import { THINGS } from '@/components/game/thingModels';
import { fuse } from '@/components/game/toon';
import type { Model } from '@/components/game/thingModels';
import { POWERS } from '@/lib/squirrel-game/engine';
import type { Kind } from '@/lib/squirrel-game/engine';
import { GARMENTS } from '@/lib/squirrel-game/wardrobe';
import { carrying, poseFor, towards } from '@/lib/squirrel-game/pose';
import type { Mood, Pose } from '@/lib/squirrel-game/pose';

// T-225, T-226: where the 3D of the game is drawn. It has one small canvas of its
// own, out of sight, and copies each thing from there to the game's: the road and
// the sky stay as they were. This file brings Three.js with it: only load it with
// `import()`.

const PIXELS = 512;
const DISTANCE = 5;
/** How much fits in the picture of the squirrel, in squirrels, and in that of a thing, in lanes. */
const SQUIRREL_VIEW = 2;
const THING_VIEW = 1.3;
/** The middle of the picture of a thing that stands on the ground, and how far down the ground is. */
const THING_EYES = 0.5;
const THING_ABOVE = 0.3;
const THING_GROUND = 0.5 + (THING_EYES * Math.cos(THING_ABOVE)) / THING_VIEW;
/** The same for the campus, which we see more from the ground. */
const PLACE_ABOVE = 0.1;
const PLACE_EYES = 0.42;
const PLACE_GROUND = 0.5 + PLACE_EYES * Math.cos(PLACE_ABOVE);
const PLACE_PIXELS = 400;
/** They turn a little to the road. */
const PLACE_TURN = 0.5;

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
  /** The powers it has now, and its clothes. */
  wears?: readonly Wearable[];
  /** Seconds since the last drawing; 0 takes the pose at once. */
  seconds: number;
};
type Context = CanvasRenderingContext2D;
type Body = { pose: Pose; worn: Record<Wearable, number> };

const WEARABLES: Wearable[] = [...POWERS, ...GARMENTS];

/** Throws if the browser has no WebGL: whoever calls it keeps the flat drawings. */
export function createStage() {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(PIXELS, PIXELS, false);

  const scene = new Scene();
  const sky = new HemisphereLight('#ffffff', '#b58a68', 1.5);
  const sun = new DirectionalLight('#fff3df', 2.1);
  sun.position.set(-2, 3.5, 3);
  const camera = new PerspectiveCamera(1, 1, 0.1, 60);
  scene.add(sky, sun, sun.target);
  const feet = new Vector3();

  const squirrel = buildSquirrel();
  const facing = new Group();
  facing.add(squirrel.root);
  scene.add(facing);
  // One for each canvas it is on: they may be doing different things.
  const bodies = new WeakMap<Context, Body>();

  const models = new Map<Kind, Model>();
  const pictures = new Map<string, HTMLCanvasElement>();
  const places = new Map<Scenery, Lit>();
  const toTake = (Object.keys(THINGS) as Kind[]).flatMap(kind =>
    Array.from({ length: THINGS[kind].frames }, (_, frame) => ({ kind, frame }))
  );

  const placesToTake = SCENERY.flatMap(kind =>
    [-1, 1].flatMap(side => [true, false].map(isNight => ({ kind, side, isNight })))
  );

  /** Draws what is in the scene, and says how far down the picture the ground is, from 0 to 1. */
  function shoot(view: number, eyes: number, above: number, night: number, pixels: number) {
    // Something big is seen from farther away.
    const distance = DISTANCE * Math.max(1, view / SQUIRREL_VIEW);
    camera.fov = (Math.atan(view / 2 / distance) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.position.set(0, eyes + Math.sin(above) * distance, Math.cos(above) * distance);
    camera.lookAt(0, eyes, 0);
    camera.updateMatrixWorld();
    sky.intensity = 1.5 - night * 0.45;
    sun.intensity = 2.1 - night * 0.8;
    renderer.setViewport(0, 0, pixels, pixels);
    renderer.render(scene, camera);
    return (1 - feet.set(0, 0, 0).project(camera).y) / 2;
  }

  /** Each picture is taken once, when it is first needed, and used again after that. */
  function pictureOf(kind: Kind, frame: number) {
    const key = `${kind} ${frame}`;
    const known = pictures.get(key);
    if (known) return known;

    const { build, frames, pixels, floats } = THINGS[kind];
    let model = models.get(kind);
    if (!model) {
      model = build();
      fuse(model.root);
      models.set(kind, model);
    }
    model.move(frame / frames);
    return keep(key, model.root, pixels, () =>
      shoot(THING_VIEW, floats ? 0 : THING_EYES, floats ? 0.12 : THING_ABOVE, 0, pixels)
    );
  }

  /** The campus from one side of the road, by day or by night. */
  function pictureOfPlace(kind: Scenery, side: number, isNight: boolean) {
    const key = `${kind} ${side} ${isNight}`;
    const known = pictures.get(key);
    if (known) return known;

    const { view } = PLACES[kind];
    let place = places.get(kind);
    if (!place) {
      // Not fused: its windows change colour, and it is only drawn four times.
      place = BUILDERS[kind]();
      places.set(kind, place);
    }
    place.setNight(isNight);
    place.root.rotation.y = -side * PLACE_TURN;
    return keep(key, place.root, PLACE_PIXELS, () =>
      shoot(view, view * PLACE_EYES, PLACE_ABOVE, isNight ? 1.6 : 0, PLACE_PIXELS)
    );
  }

  /** Takes a picture of this alone. */
  function keep(key: string, root: Group, pixels: number, take: () => void) {
    facing.visible = false;
    scene.add(root);
    take();
    scene.remove(root);
    facing.visible = true;

    const picture = document.createElement('canvas');
    picture.width = pixels;
    picture.height = pixels;
    picture
      .getContext('2d')!
      .drawImage(canvas, 0, PIXELS - pixels, pixels, pixels, 0, 0, pixels, pixels);
    pictures.set(key, picture);
    return picture;
  }

  return {
    /** Takes a few more of the pictures. Call it while nobody is playing: each one takes a moment. */
    prepare() {
      const start = performance.now();
      while (performance.now() - start < 5) {
        const thing = toTake.pop();
        const place = thing ? undefined : placesToTake.pop();
        if (thing) pictureOf(thing.kind, thing.frame);
        else if (place) pictureOfPlace(place.kind, place.side, place.isNight);
        else return;
      }
    },

    /** The browser can take WebGL away at any time, such as on a phone short of memory. */
    isLost: () => renderer.getContext().isContextLost(),

    /** Draws it with its feet on (x, y), and `tall` pixels of the target for each squirrel. */
    drawSquirrel(ctx: Context, x: number, y: number, tall: number, look: Look) {
      const before = look.seconds > 0 ? bodies.get(ctx) : undefined;
      const worn = {} as Body['worn'];
      for (const kind of WEARABLES) {
        const target = look.wears?.includes(kind) ? 1 : 0;
        const from = before?.worn[kind] ?? target;
        worn[kind] = from + (target - from) * (1 - Math.exp(-look.seconds * 14));
      }
      const target = carrying(poseFor(look.mood, look.time, look.metres), worn);
      const pose = before ? towards(before.pose, target, 1 - Math.exp(-look.seconds * 22)) : target;
      bodies.set(ctx, { pose, worn });

      hold(squirrel, pose);
      const lean = look.lean ?? 0;
      // It looks a little to where it goes, and leans into it.
      facing.rotation.set(0, look.turn - lean * 0.55, 0);
      squirrel.root.rotation.z = lean * 0.3;
      wear(squirrel, worn, look.time);
      // From behind, the game looks from above; to say hello, we are at its height.
      const above = 0.06 + 0.12 * (1 - Math.cos(look.turn));
      const ground = shoot(SQUIRREL_VIEW, 0.6, above, look.night ?? 0, PIXELS);

      const side = tall * SQUIRREL_VIEW;
      ctx.drawImage(canvas, x - side / 2, y - ground * side, side, side);
    },

    /**
     * Draws a thing in a lane `unit` pixels wide: standing on (x, y), or with its middle
     * there if it is one that floats. `turn` goes round from 0 to 1.
     */
    drawThing(ctx: Context, kind: Kind, x: number, y: number, unit: number, turn: number) {
      const { frames, floats } = THINGS[kind];
      const picture = pictureOf(kind, Math.floor((turn - Math.floor(turn)) * frames));
      const side = unit * THING_VIEW;
      const base = floats ? 0.5 : THING_GROUND;
      ctx.drawImage(picture, x - side / 2, y - base * side, side, side);
    },

    /** A place of the campus with its foot on (x, y), at the left (-1) or right (1) of the road. */
    drawPlace(
      ctx: Context,
      kind: Scenery,
      x: number,
      y: number,
      unit: number,
      side: number,
      night: number
    ) {
      const wide = unit * PLACES[kind].view;
      const alpha = ctx.globalAlpha;
      const draw = (isNight: boolean) =>
        ctx.drawImage(
          pictureOfPlace(kind, side, isNight),
          x - wide / 2,
          y - PLACE_GROUND * wide,
          wide,
          wide
        );
      if (night < 1) draw(false);
      if (night > 0) {
        ctx.globalAlpha = alpha * night;
        draw(true);
        ctx.globalAlpha = alpha;
      }
    },

    dispose() {
      const roots = [...models.values(), ...places.values()].map(({ root }) => root);
      for (const root of [scene, ...roots]) {
        root.traverse(thing => {
          if (!(thing instanceof Mesh)) return;
          thing.geometry.dispose();
          thing.material.map?.dispose();
          thing.material.dispose();
        });
      }
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;
