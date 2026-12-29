/** Everything that stays put: the frame of the building, the plain wall, the road, the wires, the town and the sky. */
import {
  BackSide,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { Kit } from './parts.ts';
import { COLUMN, EDGE, FIRST, RIGHT, ROOF, STOREY, yOf } from './place.ts';
import { LAMPS, type Shared } from './surface.ts';

const WALL = '#5f78c4';
const FRAME = '#8fa3dc';
export const WALL_TOP = ROOF - 2.4;
/** Two lamps over the painted name, and one at the kerb. They burn all night. */
export const FIXED = [
  new Vector3(-9.5, 11.25, 1.1),
  new Vector3(-5.4, 11.25, 1.1),
  new Vector3(RIGHT + 2.6, 7.4, 3.4),
];

export function building(material: Material): Mesh {
  const kit = new Kit();
  const deep = 2.6;
  const z = -deep / 2 + 0.28;
  for (let k = 0; k <= 4; k++)
    kit.add(new BoxGeometry(0.36, ROOF, deep), 'wall', FRAME, [EDGE + k * COLUMN, ROOF / 2, z]);
  for (const y of [0, 1, 2, 3])
    kit.add(new BoxGeometry(RIGHT - EDGE + 0.36, 0.38, deep + 0.1), 'wall', FRAME, [
      (EDGE + RIGHT) / 2,
      FIRST + y * STOREY - 0.2,
      z + 0.05,
    ]);
  // Between the street and the first floor: a deep sign board on brackets
  kit.add(new BoxGeometry(RIGHT - EDGE + 0.5, 0.62, 0.2), 'wood', '#27337f', [
    (EDGE + RIGHT) / 2,
    5.5,
    0.46,
  ]);
  kit.add(new BoxGeometry(RIGHT - EDGE + 0.36, 0.2, deep), 'wall', FRAME, [
    (EDGE + RIGHT) / 2,
    0.1,
    z,
  ]);
  kit.add(new BoxGeometry(RIGHT - EDGE, ROOF, 0.2), 'stone', '#4b4763', [
    (EDGE + RIGHT) / 2,
    ROOF / 2,
    -2.4,
  ]);
  // The roof: a parapet, two water tanks, a line of washing
  kit.add(new BoxGeometry(RIGHT - EDGE + 0.5, 0.16, deep + 0.3), 'wall', '#efece2', [
    (EDGE + RIGHT) / 2,
    ROOF + 0.02,
    z,
  ]);
  for (const [x, s] of [
    [EDGE + 1.6, 1],
    [RIGHT - 1.7, 0.85],
  ] as const) {
    kit.add(new CylinderGeometry(1.0 * s, 1.0 * s, 1.7 * s, 24), 'plastic', '#23252f', [
      x,
      ROOF + 1.2 * s,
      -1.2,
    ]);
    for (let r = 0; r < 4; r++)
      kit.add(
        new TorusGeometry(1.0 * s, 0.04, 6, 28),
        'plastic',
        '#23252f',
        [x, ROOF + (0.6 + r * 0.42) * s, -1.2],
        [Math.PI / 2, 0, 0],
      );
    kit.add(new CylinderGeometry(0.42 * s, 0.95 * s, 0.3 * s, 24), 'plastic', '#23252f', [
      x,
      ROOF + 2.2 * s,
      -1.2,
    ]);
  }

  // The plain wall next door, where the words go
  const left = -34;
  kit.add(new BoxGeometry(EDGE - 0.18 - left, WALL_TOP, 2.6), 'wall', WALL, [
    (EDGE - 0.18 + left) / 2,
    WALL_TOP / 2,
    -1.2,
  ]);
  kit.add(new BoxGeometry(EDGE - left, 0.3, 2.9), 'wall', '#efece2', [
    (EDGE - 0.1 + left) / 2,
    WALL_TOP + 0.1,
    -1.15,
  ]);
  kit.add(new BoxGeometry(EDGE - 0.2 - left, 1.5, 0.12), 'wall', '#36458f', [
    (EDGE - 0.2 + left) / 2,
    0.75,
    0.13,
  ]);
  kit.add(new BoxGeometry(EDGE - 0.2 - left, 0.16, 0.2), 'wall', FRAME, [
    (EDGE - 0.2 + left) / 2,
    FIRST - 0.2,
    0.16,
  ]);
  // A drain pipe
  kit.add(new CylinderGeometry(0.09, 0.09, WALL_TOP, 12), 'plastic', '#7b88b8', [
    -12.6,
    WALL_TOP / 2,
    0.24,
  ]);
  for (let y = 1.4; y < WALL_TOP; y += 2.6)
    kit.add(new CylinderGeometry(0.125, 0.125, 0.14, 12), 'plastic', '#7b88b8', [-12.6, y, 0.24]);
  // The kerb lamp and the pole that carries the wires
  const px = RIGHT + 2.9;
  kit.add(new CylinderGeometry(0.13, 0.19, 21, 12), 'stone', '#8b8a93', [px, 10.5, 2.2]);
  for (const y of [18.6, 19.6])
    kit.add(new BoxGeometry(2.2, 0.1, 0.12), 'brass', '#4d5262', [px, y, 2.2]);
  kit.add(new BoxGeometry(0.9, 1.2, 0.7), 'plastic', '#6c7488', [px + 0.55, 15.6, 2.3]);
  kit.add(new BoxGeometry(0.1, 0.1, 1.4), 'brass', '#4d5262', [px - 0.1, 7.8, 2.8]);
  kit.add(new CylinderGeometry(0.1, 0.34, 0.24, 20), 'brass', '#2c2f3e', [FIXED[2].x, 7.65, 3.4]);

  // Wires: one along each floor, and some that leave for the next street
  const wire = (points: [number, number, number][], r = 0.016) =>
    kit.add(
      new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 60, r, 5),
      'plastic',
      '#16182a',
    );
  for (let row = 0; row < 4; row++) {
    const y = wireY(row);
    wire([
      [px, Math.min(18.4, y + 2.4 - row * 0.2), 2.2],
      [RIGHT + 0.9, y + 0.5, 0.9],
      [RIGHT, y, 0.62],
      [(EDGE + RIGHT) / 2, y - 0.07, 0.62],
      [EDGE, y, 0.62],
      [EDGE - 12, y - 0.16, 0.42],
      [-36, y + 0.3, 0.42],
    ]);
  }
  for (let k = 0; k < 4; k++)
    wire(
      [
        [px + 0.7 - k * 0.45, 18.7 + (k % 2), 2.2],
        [4 + k, 21.3 - k * 0.5, 7],
        [-34, 26.5 - k * 0.8, 12],
      ],
      0.02,
    );
  for (let k = 0; k < 3; k++)
    wire(
      [
        [px + 0.6 - k * 0.6, 19.6 - (k % 2), 2.2],
        [px + 12, 18.2 - k * 0.5, 0],
        [px + 26, 20 - k, -4],
      ],
      0.02,
    );
  const mesh = new Mesh(kit.build(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** The two lamps over the painted name. They fade away with it. */
export function signLamps(): BufferGeometry {
  const kit = new Kit();
  for (const at of FIXED.slice(0, 2)) {
    const curve = new CatmullRomCurve3([
      new Vector3(0, 0.1, -1.0),
      new Vector3(0, 0.62, -0.75),
      new Vector3(0, 0.7, -0.25),
      new Vector3(0, 0.3, 0),
    ]);
    kit.add(new TubeGeometry(curve, 24, 0.026, 8), 'brass', '#2c2f3e', at.toArray());
    kit.add(new CylinderGeometry(0.07, 0.36, 0.26, 24, 1, true), 'brass', '#2c2f3e', [
      at.x,
      at.y + 0.2,
      at.z,
    ]);
  }
  return kit.build();
}

/** The wire along a floor, where a call can be seen travelling. */
export const wireY = (row: number) => (row === 3 ? 5.08 : yOf(row) + STOREY - 0.42);

const VERT =
  'varying vec3 vAt; varying vec2 vUv; void main() { vUv = uv; vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }';
const HASH = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';

/** The road, wet from the evening's washing, so that each lamp leaves a long streak on it. */
export function road(all: Shared, at: { value: Vector3[] }): Mesh {
  const m = new ShaderMaterial({
    uniforms: { uLamp: all.uLamp, uDawn: all.uDawn, uAt: at },
    vertexShader: VERT,
    fragmentShader: `varying vec3 vAt; varying vec2 vUv; uniform vec3 uLamp[${LAMPS}]; uniform vec3 uAt[${LAMPS}]; uniform float uDawn; ${HASH}
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    void main() {
      float grit = n2(vAt.xz * vec2(9., 5.)) * .5 + n2(vAt.xz * 2.3) * .5;
      vec3 c = mix(vec3(.030, .032, .066), vec3(.40, .36, .34), uDawn) * (.6 + .7 * grit);
      float wet = smoothstep(.35, .7, n2(vAt.xz * vec2(.5, .9) + 4.));
      for (int i = 0; i < ${LAMPS}; i++) {
        vec3 to = uAt[i] - vAt; float dx = to.x + (grit - .5) * .7;
        c += uLamp[i] * (.05 + .6 * wet) * exp(-dx * dx * 1.8) * exp(-vAt.z * .1) * .07 * (1. - .85 * uDawn) / (1. + to.y * .16);
        c += uLamp[i] * .016 / (1. + dot(to, to) * .06);
      }
      c = mix(c, mix(vec3(.10, .10, .22), vec3(.86, .80, .78), uDawn), smoothstep(20., 90., abs(vAt.x - 6.)) * .7);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new Mesh(new PlaneGeometry(240, 60).rotateX(-Math.PI / 2), m);
  mesh.position.z = 27;
  return mesh;
}

/** The sky, and a town of flat roofs that sinks into the haze. */
export function beyond(all: Shared): Group {
  const group = new Group();
  const sky = new Mesh(
    new SphereGeometry(400, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { uDawn: all.uDawn },
      vertexShader:
        'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vDir; uniform float uDawn; ${HASH}
      void main() {
        vec3 d = normalize(vDir); float h = d.y;
        vec3 dusk = mix(vec3(.95, .30, .16), vec3(.34, .13, .30), smoothstep(-.03, .1, h));
        dusk = mix(dusk, vec3(.035, .045, .17), smoothstep(.06, .3, h));
        vec3 day = mix(vec3(1.0, .66, .38), vec3(.56, .70, .92), smoothstep(-.02, .2, h));
        day = mix(day, vec3(.17, .38, .80), smoothstep(.12, .6, h));
        day += vec3(1.1, .62, .25) * exp(-7. * length(vec2(d.x - .55, h - .06)));
        vec2 star = vec2(atan(d.x, -d.z), h) * 170.; vec2 cell = floor(star);
        float point = smoothstep(.09, .0, length(fract(star) - .3 - .4 * vec2(hash(cell + 3.), hash(cell + 5.))));
        dusk += point * step(.93, hash(cell)) * smoothstep(.12, .4, h) * (.3 + hash(cell + 7.));
        gl_FragColor = vec4(mix(dusk, day, uDawn), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  group.add(sky);
  const town = new Kit();
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 190; k++) {
    const far = 16 + rand() ** 1.3 * 120;
    const h = 3.5 + rand() ** 1.6 * 13 + far * 0.05;
    const x = (rand() - 0.42) * (90 + far * 1.8);
    town.add(
      new BoxGeometry(2.4 + rand() * 4.6, h, 5),
      'stone',
      new Color(rand(), rand(), rand()),
      [x, h / 2 - 1, -far],
    );
    if (rand() > 0.5)
      town.add(new CylinderGeometry(0.8, 0.8, 1.6, 10), 'stone', new Color(0, 0, 0), [
        x + rand() * 2,
        h - 0.2,
        -far + 1,
      ]);
  }
  group.add(
    new Mesh(
      town.build(),
      new ShaderMaterial({
        uniforms: { uDawn: all.uDawn },
        vertexShader: `attribute vec3 color; attribute float aKind; varying vec3 vAt; varying vec3 vN; varying vec3 vC; varying float vK; void main() { vK = aKind; vC = color; vN = normal; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec3 vAt; varying vec3 vN; varying vec3 vC; varying float vK; uniform float uDawn; ${HASH}
        void main() {
          float haze = smoothstep(10., 130., -vAt.z);
          vec3 paint = mix(vec3(.55, .62, .85), vec3(.95, .72, .62), vC.r) * (.75 + .5 * vC.g);
          vec3 dusk = paint * vec3(.030, .032, .085) * (.7 + .5 * vN.z);
          vec2 w = vec2(vAt.x * (1. + vC.g * .7) + vC.b * 9., vAt.y * .74); vec2 f = fract(w);
          float win = step(.3, f.x) * step(f.x, .66) * step(.32, f.y) * step(f.y, .74) * step(.5, vN.z);
          float lit = step(.72, hash(floor(w) + floor(vC.b * 90.))) * win * step(.001, vC.r);
          dusk += lit * vec3(1., .5, .17) * (.3 + .6 * vC.g) * (1. - .6 * haze);
          dusk = mix(dusk, vec3(.36, .13, .20), haze * .8);
          vec3 day = paint * (.55 + .3 * max(0., vN.x) + .18 * vN.z) * mix(1., .72, win);
          day = mix(day, vec3(.98, .70, .50), .12 + haze * .7);
          gl_FragColor = vec4(mix(dusk, day, uDawn), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    ),
  );
  return group;
}

/** A bead of light that runs along a wire while a call is being placed. */
export const bead = () =>
  new Mesh(
    new SphereGeometry(0.07, 12, 8),
    new MeshBasicMaterial({ color: new Color(6, 4.4, 2), toneMapped: false }),
  );
