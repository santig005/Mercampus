import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  RedFormat,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// T-225, T-226: the way everything in 3D in the game is drawn, as a cartoon: flat
// tones and a line of ink around each shape. It brings Three.js with it, so it is
// only for the files behind the `import()` of the game.

// Three tones and no more.
export const TONES = new DataTexture(new Uint8Array([150, 215, 255]), 3, 1, RedFormat);
TONES.minFilter = NearestFilter;
TONES.magFilter = NearestFilter;
TONES.needsUpdate = true;

export const INK = new MeshBasicMaterial({ color: '#2b1a10', side: BackSide });
const OUTLINE = 0.013;

export const paint = (color: string) => new MeshToonMaterial({ color, gradientMap: TONES });
/** No light on it: eyes, letters. */
export const flat = (color: string) => new MeshBasicMaterial({ color });

export const ball = (x: number, y: number, z: number, detail = 24) =>
  new SphereGeometry(1, detail, Math.round(detail * 0.7)).scale(x, y, z);

/** A shape turned on a wheel: pairs of [radius, height], from the bottom up. */
export const turned = (profile: number[][], from = 0, angle = Math.PI * 2) =>
  new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    Math.max(6, Math.round((angle / Math.PI) * 18)),
    from,
    angle
  );

/** The same shape, a little bigger: seen from inside, it is the ink around the drawing. */
export function inflated(geometry: BufferGeometry): BufferGeometry {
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

export function put(
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  [x, y, z]: number[] = [0, 0, 0],
  hasInk = true
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (hasInk) mesh.add(new Mesh(inflated(geometry), INK));
  parent.add(mesh);
  return mesh;
}

/** A point that other shapes hang from, and turn around. */
export function joint(parent: Object3D, x: number, y: number, z: number) {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

/** A picture painted by code, to put on a shape. */
export function painted(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const LIT = new MeshToonMaterial({ vertexColors: true, gradientMap: TONES });
const UNLIT = new MeshBasicMaterial({ vertexColors: true });

/**
 * Makes one shape of all those that hang from the same joint, since they always move
 * together. It looks the same and is far less work: the squirrel is close to a hundred
 * shapes, and a phone draws it 60 times a second.
 */
export function fuse(root: Object3D) {
  const joints: Object3D[] = [];
  root.traverse(thing => {
    if (thing instanceof Group) joints.push(thing);
  });
  for (const parent of joints) {
    const parts = new Map<Material, BufferGeometry[]>();
    const add = (geometry: BufferGeometry, mesh: Mesh, material: Material, colour?: Color) => {
      const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      part.applyMatrix4(mesh.matrix);
      part.deleteAttribute('uv');
      if (colour) {
        const { count } = part.getAttribute('position');
        const colours = Array.from({ length: count }, () => [colour.r, colour.g, colour.b]).flat();
        part.setAttribute('color', new Float32BufferAttribute(colours, 3));
      }
      parts.set(material, [...(parts.get(material) ?? []), part]);
    };
    for (const mesh of [...parent.children]) {
      // What bends, or has a picture on it, stays apart.
      if (!(mesh instanceof Mesh) || mesh instanceof SkinnedMesh || mesh.material.map) continue;
      mesh.updateMatrix();
      const isLit = mesh.material instanceof MeshToonMaterial;
      add(mesh.geometry, mesh, isLit ? LIT : UNLIT, mesh.material.color);
      for (const line of mesh.children as Mesh[]) add(line.geometry, mesh, INK);
      parent.remove(mesh);
    }
    for (const [material, geometries] of parts) {
      parent.add(new Mesh(mergeGeometries(geometries), material));
    }
  }
}
