/** One doorway: a block of painted wall with a door, a lamp and a few things that people keep outside. */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { PAINT } from '../lib/paint.ts';
import { arch, Kit, type Arch } from './parts.ts';

export const WIDE = 4;
export const TALL = 4.9;
const BACK = -1.9;
const FLOOR = 0.2;

type Style = {
  arch: Arch;
  x: number;
  window: Arch | null;
  hood: 'stone' | 'cloth' | 'tin';
  pot: number;
  extra?: 'cans' | 'cycle' | 'basket' | 'sill';
};
const STYLES: Style[] = [
  { arch: 'cusped', x: 0.62, window: null, hood: 'stone', pot: 0 },
  { arch: 'flat', x: -0.6, window: 'flat', hood: 'tin', pot: 1, extra: 'cans' },
  { arch: 'round', x: 0.55, window: 'round', hood: 'cloth', pot: 1 },
  { arch: 'cusped', x: -0.55, window: 'cusped', hood: 'stone', pot: 2 },
  { arch: 'flat', x: 0.6, window: 'flat', hood: 'cloth', pot: 0, extra: 'basket' },
  { arch: 'round', x: -0.6, window: 'flat', hood: 'stone', pot: 1 },
  { arch: 'cusped', x: 0.55, window: 'round', hood: 'cloth', pot: 1, extra: 'cans' },
  { arch: 'flat', x: -0.55, window: 'round', hood: 'stone', pot: 2 },
  { arch: 'round', x: 0.6, window: 'cusped', hood: 'tin', pot: 1, extra: 'basket' },
  { arch: 'cusped', x: -0.6, window: 'flat', hood: 'stone', pot: 0, extra: 'cans' },
  { arch: 'flat', x: 0.55, window: 'cusped', hood: 'stone', pot: 1 },
  { arch: 'round', x: -0.55, window: 'round', hood: 'cloth', pot: 2 },
  { arch: 'cusped', x: 0.6, window: 'flat', hood: 'tin', pot: 1 },
  { arch: 'flat', x: -0.6, window: 'cusped', hood: 'stone', pot: 1, extra: 'basket' },
];
const TRIM = '#efece2';
const LAP = 0.14; // how far a door reaches behind the wall
const DOOR = { w: 1.5, h: 2.72 };
const WINDOW = { w: 0.86, h: 1.25, y: 1.42 };

export type House = {
  body: BufferGeometry;
  leaves: BufferGeometry[];
  hinge: number[];
  lamp: Vector3;
  sign: Vector3;
};

export function house(i: number): House {
  const style = STYLES[i % STYLES.length];
  const paint = PAINT[i];
  const { x } = style;
  const kit = new Kit();
  const wx = -Math.sign(x) * 1.18;

  // The wall, with holes for the door and the window
  const wall = new Shape();
  wall
    .moveTo(-WIDE / 2, 0)
    .lineTo(WIDE / 2, 0)
    .lineTo(WIDE / 2, TALL)
    .lineTo(-WIDE / 2, TALL)
    .lineTo(-WIDE / 2, 0);
  const hole = new Path();
  arch(hole, style.arch, x, FLOOR, DOOR.w, DOOR.h);
  wall.holes.push(hole);
  if (style.window) {
    const w = new Path();
    arch(w, style.window, wx, WINDOW.y, WINDOW.w, WINDOW.h);
    wall.holes.push(w);
  }
  kit.add(
    new ExtrudeGeometry(wall, { depth: 0.34, bevelEnabled: false, curveSegments: 14 }),
    'wall',
    paint.wall,
    [0, 0, -0.34],
  );
  for (const s of [-1, 1])
    kit.add(new BoxGeometry(0.12, TALL, -BACK - 0.34), 'wall', paint.wall, [
      s * (WIDE / 2 - 0.06),
      TALL / 2,
      (BACK - 0.34) / 2,
    ]);
  for (const y of [0.06, TALL - 0.06])
    kit.add(new BoxGeometry(WIDE, 0.12, -BACK - 0.34), 'wall', paint.wall, [
      0,
      y,
      (BACK - 0.34) / 2,
    ]);
  kit.add(new BoxGeometry(WIDE - 0.2, TALL - 0.2, 0.05), 'room', '#2b2130', [0, TALL / 2, -1.85]);

  // White borders, painted round every opening
  const border = (s: Arch, bx: number, by: number, w: number, h: number, grow: number) => {
    const ring = new Shape();
    arch(ring, s, bx, by, w, h, grow);
    const inner = new Path();
    arch(inner, s, bx, by, w, h);
    ring.holes.push(inner);
    kit.add(
      new ExtrudeGeometry(ring, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }),
      'wall',
      TRIM,
      [0, 0, -0.005],
    );
  };
  border(style.arch, x, FLOOR, DOOR.w, DOOR.h, 0.17);
  if (style.window) border(style.window, wx, WINDOW.y, WINDOW.w, WINDOW.h, 0.1);
  kit.add(new BoxGeometry(WIDE, 0.16, 0.06), 'wall', TRIM, [0, TALL - 0.08, 0.02]);

  // The ledge, and a step
  kit.add(new BoxGeometry(WIDE, FLOOR, 1.25), 'stone', '#8d8a92', [0, FLOOR / 2, 0.28]);
  kit.add(new BoxGeometry(DOOR.w + 0.5, 0.11, 0.42), 'stone', '#a5a0a2', [x, FLOOR + 0.05, 0.2]);

  // The window: bars, a sill, and open shutters
  if (style.window) {
    for (let b = -2; b <= 2; b++)
      kit.add(new CylinderGeometry(0.014, 0.014, WINDOW.h, 6), 'brass', '#4c4a55', [
        wx + b * 0.16,
        WINDOW.y + WINDOW.h / 2,
        -0.12,
      ]);
    kit.add(new BoxGeometry(WINDOW.w, 0.03, 0.03), 'brass', '#4c4a55', [wx, WINDOW.y + 0.5, -0.12]);
    kit.add(new BoxGeometry(WINDOW.w + 0.34, 0.09, 0.26), 'stone', TRIM, [
      wx,
      WINDOW.y - 0.12,
      0.1,
    ]);
    for (const s of [-1, 1]) {
      const at: [number, number, number] = [
        wx + s * (WINDOW.w / 2 + 0.17),
        WINDOW.y + WINDOW.h * 0.44,
        0.17,
      ];
      kit.add(new BoxGeometry(0.4, WINDOW.h * 0.86, 0.05), 'wood', paint.door, at, [
        0,
        -s * 0.95,
        0,
      ]);
      for (const y of [-0.27, 0.27])
        kit.add(
          new BoxGeometry(0.27, 0.42, 0.075),
          'wood',
          paint.door,
          [at[0], at[1] + y, at[2]],
          [0, -s * 0.95, 0],
        );
    }
  }

  // Over the door: a lamp, and something to keep the rain off
  const top = FLOOR + DOOR.h;
  const lamp = new Vector3(x, top + 0.42, 0.42);
  kit.add(
    new CylinderGeometry(0.017, 0.017, 0.44, 8),
    'brass',
    '#3e3a44',
    [x, lamp.y + 0.24, 0.21],
    [Math.PI / 2, 0, 0],
  );
  kit.add(new TorusGeometry(0.07, 0.013, 6, 14), 'brass', '#3e3a44', [x, lamp.y + 0.24, 0.06]);
  kit.add(new ConeGeometry(0.17, 0.13, 12), 'brass', '#b98b3d', [x, lamp.y + 0.19, 0.42]);
  kit.add(new CylinderGeometry(0.105, 0.085, 0.25, 12), 'glass', '#d9d2c0', [x, lamp.y, 0.42]);
  kit.add(new CylinderGeometry(0.1, 0.07, 0.05, 12), 'brass', '#b98b3d', [x, lamp.y - 0.15, 0.42]);
  const hood = lamp.y + 0.55;
  if (style.hood === 'stone') {
    kit.add(new BoxGeometry(DOOR.w + 0.9, 0.1, 0.74), 'stone', TRIM, [x, hood, 0.34], [0.05, 0, 0]);
    for (const s of [-1, 0, 1])
      kit.add(
        new BoxGeometry(0.13, 0.26, 0.4),
        'stone',
        TRIM,
        [x + s * (DOOR.w / 2 + 0.22), hood - 0.16, 0.17],
        [0.42, 0, 0],
      );
  } else {
    const n = style.hood === 'cloth' ? 9 : 15;
    const w = (DOOR.w + 0.95) / n;
    for (let k = 0; k < n; k++) {
      const color = style.hood === 'cloth' ? (k % 2 ? TRIM : paint.door) : '#7f8fa3';
      kit.add(
        new BoxGeometry(w * 0.99, 0.035, 0.98),
        style.hood === 'cloth' ? 'clay' : 'brass',
        color,
        [x + (k - (n - 1) / 2) * w, hood + (style.hood === 'tin' && k % 2 ? 0.02 : 0), 0.4],
        [0.42, 0, 0],
      );
      if (style.hood === 'cloth')
        kit.add(new BoxGeometry(w * 0.99, 0.15, 0.02), 'clay', color, [
          x + (k - (n - 1) / 2) * w,
          hood - 0.27,
          0.845,
        ]);
    }
  }

  // Pots, and what else stands outside
  const free = -Math.sign(x) * 1.55;
  for (let k = 0; k < style.pot; k++)
    pot(kit, k ? x + Math.sign(x) * 1.03 : free, 0.52, 0.85 + 0.3 * ((i * 0.37 + k * 0.6) % 1));
  if (style.extra === 'cans')
    for (const [cx, cz] of [
      [0, 0.5],
      [0.25, 0.62],
    ]) {
      kit.add(new CylinderGeometry(0.11, 0.12, 0.34, 12), 'brass', '#aeb4bb', [
        free + Math.sign(x) * 0.55 + cx,
        FLOOR + 0.17,
        cz,
      ]);
      kit.add(new CylinderGeometry(0.07, 0.11, 0.09, 12), 'brass', '#aeb4bb', [
        free + Math.sign(x) * 0.55 + cx,
        FLOOR + 0.38,
        cz,
      ]);
    }
  if (style.extra === 'basket')
    kit.add(new CylinderGeometry(0.26, 0.19, 0.24, 14, 1, true), 'clay', '#b8864a', [
      free + Math.sign(x) * 0.6,
      FLOOR + 0.12,
      0.6,
    ]);

  // An electricity meter and its wire
  const mx = Math.sign(x) * 1.62;
  kit.add(new BoxGeometry(0.3, 0.4, 0.13), 'plastic', '#c9ccd0', [mx, 3.35, 0.07]);
  kit.add(new BoxGeometry(0.2, 0.1, 0.02), 'plastic', '#39404c', [mx, 3.43, 0.14]);
  kit.add(new CylinderGeometry(0.014, 0.014, 1.3, 6), 'plastic', '#23242c', [mx + 0.06, 4.2, 0.04]);

  return {
    body: kit.build(),
    leaves: [leaf(paint.door, style.arch, 1), leaf(paint.door, style.arch, -1)],
    hinge: [x - DOOR.w / 2 - LAP, x + DOOR.w / 2 + LAP],
    lamp,
    sign: new Vector3(x > 0 ? -1.86 : 0.06, TALL - 0.5, 0.012),
  };
}

/** Half a door, hung from its outer edge. `side` is 1 for the left half. It is a plain board, wider and taller than
 *  the arch in front of it, as the doors of old houses are. */
function leaf(color: string, style: Arch, side: 1 | -1): BufferGeometry {
  const kit = new Kit();
  const w = DOOR.w / 2 + LAP - 0.012;
  const at = (x: number) => side * x;
  const flat = style === 'flat';
  kit.add(new BoxGeometry(w, DOOR.h + 0.5, 0.07), 'wood', color, [
    at(w / 2),
    DOOR.h / 2 + 0.25,
    0.035,
  ]);
  const rows = flat ? [0.36, 1.12, 1.88, 2.42] : [0.36, 1.12, 1.74];
  rows.forEach((y, r) => {
    const h = r === 3 ? 0.3 : r === 2 && !flat ? 0.36 : 0.56;
    kit.add(new BoxGeometry(w - LAP - 0.2, h, 0.05), 'wood', color, [
      at((w + LAP) / 2),
      y + 0.05,
      0.085,
    ]);
    kit.add(new BoxGeometry(w - LAP - 0.34, h - 0.14, 0.05), 'wood', color, [
      at((w + LAP) / 2),
      y + 0.05,
      0.11,
    ]);
    for (const sx of [LAP + 0.07, w - 0.07])
      kit.add(new SphereGeometry(0.026, 8, 6), 'brass', '#caa04b', [at(sx), y - 0.33, 0.08]);
    if (r < 3)
      kit.add(new SphereGeometry(0.026, 8, 6), 'brass', '#caa04b', [
        at((w + LAP) / 2),
        y - 0.33,
        0.08,
      ]);
  });
  // The knocker: a ring on a plate
  kit.add(
    new CylinderGeometry(0.075, 0.085, 0.035, 18),
    'brass',
    '#d6a94e',
    [at(w - 0.15), 1.52, 0.15],
    [Math.PI / 2, 0, 0],
  );
  kit.add(new SphereGeometry(0.035, 10, 8), 'brass', '#d6a94e', [at(w - 0.15), 1.53, 0.18]);
  kit.add(
    new TorusGeometry(0.095, 0.017, 10, 26),
    'brass',
    '#d6a94e',
    [at(w - 0.15), 1.435, 0.185],
    [0.16, 0, 0],
  );
  return kit.build();
}

function pot(kit: Kit, x: number, z: number, size: number) {
  kit.add(
    new CylinderGeometry(0.19, 0.13, 0.3, 14),
    'clay',
    '#b4603f',
    [x, FLOOR + 0.15 * size, z],
    [0, 0, 0],
    [size, size, size],
  );
  kit.add(
    new TorusGeometry(0.19, 0.025, 6, 16),
    'clay',
    '#b4603f',
    [x, FLOOR + 0.3 * size, z],
    [Math.PI / 2, 0, 0],
    [size, size, size],
  );
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const r = 0.13 * Math.sqrt(k / 3);
    kit.add(
      new IcosahedronGeometry(0.13 - k * 0.004, 1),
      'leaf',
      k % 3 ? '#3c7a45' : '#5b9a4c',
      [x + Math.cos(a) * r * size, FLOOR + (0.45 + 0.05 * k) * size, z + Math.sin(a) * r * size],
      [a, a, 0],
      [size, size * 0.8, size],
    );
  }
}
