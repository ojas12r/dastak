/** Small helpers for building things out of simple shapes, all merged into one mesh. */
import {
  Color,
  Euler,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  Vector3,
  type BufferGeometry,
  BufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND } from './surface.ts';

type V3 = [number, number, number];
export class Kit {
  private parts: BufferGeometry[] = [];

  add(
    g: BufferGeometry,
    kind: keyof typeof KIND,
    color: string | Color,
    at: V3 = [0, 0, 0],
    turn: V3 = [0, 0, 0],
    size: V3 = [1, 1, 1],
  ) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(...size),
      ),
    );
    const n = flat.attributes.position.count;
    const c = new Color(color as string);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new BufferAttribute(colors, 3));
    flat.setAttribute('aKind', new BufferAttribute(new Float32Array(n).fill(KIND[kind]), 1));
    flat.deleteAttribute('uv');
    this.parts.push(flat);
    return this;
  }

  build(): BufferGeometry {
    const all = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return all;
  }
}

export type Arch = 'flat' | 'round' | 'cusped';

/** The outline of a doorway or window, from the floor up. `grow` widens it all round. */
export function arch(
  into: Shape | Path,
  style: Arch,
  x: number,
  y: number,
  w: number,
  h: number,
  grow = 0,
) {
  const r = w / 2 + grow;
  const foot = y - (y > 0.4 ? grow : 0);
  if (style === 'flat') {
    into
      .moveTo(x - r, foot)
      .lineTo(x + r, foot)
      .lineTo(x + r, y + h + grow)
      .lineTo(x - r, y + h + grow)
      .lineTo(x - r, foot);
    return;
  }
  const spring = y + h - w / 2;
  into
    .moveTo(x - r, foot)
    .lineTo(x + r, foot)
    .lineTo(x + r, spring);
  if (style === 'round') into.absarc(x, spring, r, 0, Math.PI, false);
  else {
    // Seven small curves around a pointed arch, as over old haveli doors.
    const n = 7;
    const rim = (k: number) => {
      const a = k * Math.PI;
      return [
        x + Math.cos(a) * r,
        spring + Math.sin(a) * r * (1.06 + 0.16 * Math.sin(a) ** 6),
      ] as const;
    };
    for (let i = 0; i < n; i++) {
      const [bx, by] = rim((i + 1) / n);
      const a = ((i + 0.5) / n) * Math.PI;
      const [mx, my] = rim((i + 0.5) / n);
      into.quadraticCurveTo(mx + Math.cos(a) * r * 0.2, my + Math.sin(a) * r * 0.2, bx, by);
    }
  }
  into.lineTo(x - r, foot);
}
