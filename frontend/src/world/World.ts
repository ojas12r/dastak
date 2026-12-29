/**
 * A building made of doors, which is also tomorrow's schedule. Scrolling sets the time, and the time sets
 * everything else, so scrolling back always shows the same picture. Only the ringing, the smoke and the slight
 * drift of the camera run on their own clock.
 */
import {
  AdditiveBlending,
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Light } from '../lib/desk.ts';
import { EVERYONE } from '../lib/paint.ts';
import { house, type House } from './house.ts';
import { doorName, doorNames, fonts, NAME, nameSign, timeBoard } from './letters.ts';
import { Phone } from './phone.ts';
import { COLUMN, place, RIGHT, ROOF, xOf, yOf } from './place.ts';
import { callOf, state, type Moment } from './story.ts';
import { bead, beyond, building, FIXED, road, signLamps, wireY } from './street.ts';
import { LAMPS, shared, surface } from './surface.ts';
import { clamp, step, track, type Keys } from './timeline.ts';

export type Report = { time: number; dawn: number; close: number };
export type Options = {
  canvas: HTMLCanvasElement;
  onFrame: (r: Report) => void;
  onLoad?: (part: number) => void;
  onKey?: (key: string) => void;
  onPickUp?: () => void;
};

/** What to give up, step by step, when frames take too long. */
const LEVELS = [2, 1.5, 1.25, 1, 0.8];
const SMALL =
  /intel|iris|uhd|radeon(\(tm\))? graphics|vega \d|mali|adreno|powervr|swiftshader|llvmpipe/i;

const LAMP: Record<Light, Color> = {
  off: new Color(0, 0, 0),
  on: new Color(8.4, 3.5, 0.82),
  held: new Color(1.7, 2.5, 4.4),
  urgent: new Color(7.5, 0.16, 0.05),
};
const SIGN_LAMP = new Color(9.5, 5.1, 1.9);
const KERB_LAMP = new Color(16, 9, 3.8);

/** x and y to look at, how much height to show there, and where the camera stands beside that point. */
type Shot = readonly [number, number, number, number, number];
const WIDE_SHOTS: Keys<Shot> = [
  [0, [-4.9, 9.55, 8.7, -1.2, -0.9]],
  [0.5, [-4.5, 9.4, 8.3, -0.9, -0.6]],
  [1.0, [-1.95, 7.98, 3.0, -1.5, 1.0]],
  [1.5, [-1.95, 7.98, 2.9, -1.2, 0.9]],
  [2.25, [-1.6, 12.8, 30, -3, -5]],
  [2.8, [-1.6, 13.4, 31, -1, -5]],
  [4.0, [-1.6, 13.4, 31, 1, -5]],
  [5.0, [-1.6, 13.4, 31, 6, -6]],
];
const TALL_SHOTS: Keys<Shot> = [
  [0, [-3.6, 9.6, 8.6, -0.8, -0.6]],
  [0.5, [-3.4, 9.4, 8.2, -0.6, -0.4]],
  [1.0, [-1.3, 7.1, 2.5, -0.9, 1.0]],
  [1.5, [-1.3, 7.1, 2.4, -0.7, 0.9]],
  [2.25, [6.6, 7.5, 21, -2, -4]],
  [4.0, [6.6, 7.5, 21, 1, -4]],
  [5.0, [6.6, 7.5, 21.5, 4, -5]],
];
const DEPTH = 0.45; // the plane that a shot's height is measured on

type Door = {
  house: House;
  group: Group;
  leaves: Mesh[];
  material: ReturnType<typeof surface>;
  light: Color;
  halo: Sprite;
};

export class World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(24, 1, 1, 900);
  private all = shared();
  private lampAt = { value: Array.from({ length: LAMPS }, () => new Vector3()) };
  private doors: Door[] = [];
  private phone!: Phone;
  private fixed: Sprite[] = [];
  private pulse = bead();
  private smoke!: Points<BufferGeometry, ShaderMaterial>;
  private name!: Mesh;
  private brackets!: Mesh<BufferGeometry, ReturnType<typeof surface>>;
  private board!: Mesh;
  private sun = new DirectionalLight('#ffffff', 1);
  private air = new HemisphereLight('#ffffff', '#ffffff', 1);
  private glow: CanvasTexture;
  private time = 0;
  private goal = 0;
  private clock = 0;
  private dial: { light: Light; at: number } | null = null; // what the visitor's own key did to the lamp
  private pointer = new Vector2(9, 9);
  private lean = new Vector2();
  private ray = new Raycaster();
  private frame = 0;
  private last = 0;
  private level: number;
  private sum = 0;
  private frames = 0;
  private settle = 0;
  private lit = -1;
  private tall = false;
  private width = 1;
  private height = 1;
  private drawn = false;
  private look = new Vector3();
  private spot = new Vector3();

  constructor(
    private o: Options,
    private still = false,
  ) {
    const touch = matchMedia('(pointer: coarse)').matches;
    const r = new WebGLRenderer({
      canvas: o.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer = r;
    r.toneMapping = ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    const gl = r.getContext();
    const card = gl.getExtension('WEBGL_debug_renderer_info');
    this.level =
      touch || SMALL.test(card ? String(gl.getParameter(card.UNMASKED_RENDERER_WEBGL)) : '')
        ? 1
        : 0;
    this.glow = halo();
  }

  /** Builds a few things at a time, so the page stays responsive while it loads. */
  async ready() {
    await fonts();
    const rest = () => new Promise((done) => setTimeout(done));
    const { scene, all, o } = this;
    const common = surface(all);
    common.own.uGlow.value.set(0.8, 0.5, 0.25);
    scene.add(
      building(common),
      road(all, this.lampAt),
      beyond(all),
      this.sun,
      this.sun.target,
      this.air,
    );
    o.onLoad?.(0.1);
    await rest();

    const names = doorNames();
    for (let i = 0; i < EVERYONE.length; i++) {
      const h = house(i);
      const material = surface(all, { uSeed: { value: i + 1 } });
      const group = new Group();
      const body = new Mesh(h.body, material);
      const leaves = h.leaves.map((g, k) => {
        const m = new Mesh(g, material);
        m.position.set(h.hinge[k], 0.2, -0.43);
        return m;
      });
      const sign = new Mesh(doorName(i), surface(all, { uSeed: material.own.uSeed }, names));
      sign.position.copy(h.sign);
      group.add(body, ...leaves, sign);
      for (const m of [body, ...leaves]) m.castShadow = m.receiveShadow = true;
      const light = new Sprite(this.halo());
      group.add(light);
      light.position.copy(h.lamp).setZ(h.lamp.z + 0.1);
      this.doors.push({
        house: h,
        group,
        leaves,
        material,
        light: new Color(0, 0, 0),
        halo: light,
      });
      scene.add(group);
      o.onLoad?.(0.1 + 0.7 * ((i + 1) / EVERYONE.length));
      await rest();
    }

    this.phone = new Phone(common);
    this.phone.group.position.set(-1.24, 0.2, 0.42);
    this.phone.group.rotation.y = -0.2;
    this.doors[0].group.add(this.phone.group);
    this.name = new Mesh(
      new PlaneGeometry(NAME.w, NAME.h),
      surface(all, { uSeed: { value: 3 } }, nameSign()),
    );
    this.name.receiveShadow = true;
    this.board = new Mesh(new PlaneGeometry(4 * COLUMN, 0.825), surface(all, {}, timeBoard()));
    this.board.position.set(1.5 * COLUMN, 5.52, 0.572);
    this.brackets = new Mesh(signLamps(), surface(all));
    this.brackets.material.transparent = true;
    scene.add(this.name, this.pulse, this.board, this.brackets);
    for (const at of FIXED) {
      const s = new Sprite(this.halo());
      s.position.copy(at).setZ(at.z + 0.2);
      this.fixed.push(s);
      scene.add(s);
    }
    this.smoke = smoke();
    scene.add(this.smoke);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -24,
      right: 24,
      top: 24,
      bottom: -20,
      near: 1,
      far: 120,
    });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(3, 11, 0);

    // The sky lights the brass
    const maker = new PMREMGenerator(this.renderer);
    const room = new Scene();
    room.add(beyond(all));
    scene.environment = maker.fromScene(room, 0.02, 1, 500).texture;
    scene.environmentIntensity = 0.5;
    maker.dispose();

    this.resize();
    addEventListener('resize', this.resize);
    if (!this.still) {
      addEventListener('pointermove', this.move, { passive: true });
      // The words lie over the canvas, so clicks are caught on the window
      addEventListener('click', this.click);
      document.addEventListener('visibilitychange', this.wake);
    }
    await this.renderer.compileAsync(scene, this.camera);
    o.onLoad?.(1);
    this.draw(0);
    if (!this.still) this.frame = requestAnimationFrame(this.run);
  }

  private halo = () =>
    new SpriteMaterial({
      map: this.glow,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
      color: 0x000000,
      toneMapped: false,
    });

  /** Scroll position, as a time from 0 to 6. */
  seek(time: number) {
    this.goal = time;
  }
  jump(time: number) {
    this.goal = this.time = time;
    this.draw(0);
  }

  /** The visitor pressed a key: the phone and Meera's lamp answer. */
  press(key: string, light: Light) {
    this.phone.press(key);
    this.dial = { light, at: this.clock };
  }

  // The picture at one moment

  private moment(
    i: number,
    c: number,
  ): { x: number; y: number; z: number; light: Color; going: number } {
    const k = Math.min(state.length - 2, Math.floor(c));
    const u = clamp(c - k);
    const from: Moment = state[k][i];
    const to: Moment = state[k + 1][i];
    const light = COLOR.copy(LAMP[from.light]).lerp(LAMP[to.light], step(0.5, 0.62, u));
    const [x0, y0] = place(from.spot);
    const [x1, y1] = place(to.spot);
    if (x0 === x1 && y0 === y1) return { x: x0, y: y0, z: 0, light, going: 0 };
    // Whoever moves into a slot waits until its last owner has left.
    const taken = state[k].some(
      (m, j) => j !== i && m.spot.column === to.spot.column && m.spot.row === to.spot.row,
    );
    const [a, b] = taken ? [0.6, 0.98] : [0.4, 0.78];
    const v = clamp((u - a) / (b - a));
    const z = 3.5 * step(0, 0.26, v) * (1 - step(0.76, 1, v));
    const s = step(0.2, 0.82, v);
    return {
      x: x0 + (x1 - x0) * s,
      y: y0 + (y1 - y0) * s,
      z,
      light,
      going: v > 0 && v < 1 ? 1 : 0,
    };
  }

  private draw(dt: number) {
    const t = this.time;
    const calls = state.length - 1;
    const c = clamp((t - 3) * calls, 0, calls);
    const now = Math.min(calls - 1, Math.floor(c));
    const u = clamp(c - now);
    const dawn = step(4.02, 4.32, t);
    const { all, camera } = this;
    all.uDawn.value = dawn;

    // The camera
    const shot = track(t, this.tall ? TALL_SHOTS : WIDE_SHOTS);
    const focus = t > 3 && t < 4 ? step(0, 0.3, u) * (1 - step(0.86, 1, u)) : 0;
    const active = this.moment(callOf[now], c);
    const urgent = state[now + 1][callOf[now]].light === 'urgent' ? 1 : 0;
    const pull = focus * (urgent ? 0.62 : this.tall ? 0.16 : 0.1);
    const aspect = this.width / this.height;
    const zoom = 1 - (urgent ? 0.6 : 0.12) * focus;
    const span = (this.tall ? shot[2] / aspect : shot[2] * Math.max(1, 1.5 / aspect)) * zoom;
    const away = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const lead = this.tall ? 0 : -0.2 * span * aspect; // room for the words on the left
    const x = shot[0] + (active.x + lead - shot[0]) * pull;
    const y = shot[1] + (active.y + 2.4 + (this.tall ? -0.16 * span : 0) - shot[1]) * pull;
    this.lean.x +=
      ((Math.abs(this.pointer.x) > 1 ? 0 : this.pointer.x) - this.lean.x) * Math.min(1, dt * 2.5);
    this.lean.y +=
      ((Math.abs(this.pointer.y) > 1 ? 0 : this.pointer.y) - this.lean.y) * Math.min(1, dt * 2.5);
    const sway = span * 0.035;
    camera.position.set(
      x + shot[3] + this.lean.x * sway + Math.sin(this.clock * 0.23) * sway * 0.12,
      y + shot[4] + this.lean.y * sway * 0.6 + Math.sin(this.clock * 0.31) * sway * 0.08,
      DEPTH + away,
    );
    camera.lookAt(this.look.set(x, y, DEPTH));
    camera.near = Math.max(0.5, away * 0.3);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // The phone and the visitor's call
    const ringing = 1 - step(0.55, 0.72, t);
    const beat = this.clock % 3;
    const ring = ringing * (beat < 0.42 || (beat > 0.62 && beat < 1.04) ? 1 : 0);
    this.phone.update(step(0.6, 0.95, t) * (1 - step(1.75, 2.05, t)), ring, this.clock, dt);
    if (this.dial && (t < 0.6 || t > 2)) this.dial = null;

    // Doors and lamps
    let going = 0;
    this.doors.forEach((d, i) => {
      const m = this.moment(i, c);
      going += m.going;
      d.group.position.set(m.x, m.y, m.z);
      d.light.copy(m.light);
      if (i === 0 && t < 2.6) {
        if (this.dial) d.light.lerp(LAMP[this.dial.light], step(0, 0.5, this.clock - this.dial.at));
        else d.light.lerp(LAMP.on, 0.3 * ring);
      }
      if (state[now + 1][i].light === 'urgent')
        d.light.multiplyScalar(0.86 + 0.14 * Math.sin(this.clock * 3.1));
      const held = state[now + 1][i].light;
      d.light.multiplyScalar(1 - (held === 'on' ? 0.97 : 0.7) * dawn);
      d.material.own.uGlow.value.copy(d.light);
      this.lampAt.value[i].copy(d.house.lamp).add(d.group.position);
      all.uLamp.value[i].copy(d.light);
      show(d.halo, d.light, 2.3);

      // Tomorrow, each door that was confirmed opens when its technician comes
      const { spot, light } = state[calls][i];
      const hour = 4.42 + spot.column * 0.1;
      const open = light === 'on' && spot.row >= 0 && spot.row < 3 ? step(hour, hour + 0.12, t) : 0;
      d.leaves[0].rotation.y = 1.3 * open; // inwards
      d.leaves[1].rotation.y = -1.22 * open;
    });
    const pulled = step(1.9, 2.25, t); // the name makes room for the words
    this.name.visible = this.brackets.visible = pulled < 1;
    this.brackets.material.opacity = 1 - pulled;
    this.board.visible = t > 1.5;
    (this.name.material as { opacity: number }).opacity = 1 - pulled;
    FIXED.forEach((at, k) => {
      const color = COLOR.copy(k < 2 ? SIGN_LAMP : KERB_LAMP).multiplyScalar(
        (1 - dawn) * (k < 2 ? 1 - pulled : 1),
      );
      this.lampAt.value[14 + k].copy(at);
      all.uLamp.value[14 + k].copy(color);
      show(this.fixed[k], color, k < 2 ? 1.5 : 3.4);
    });
    this.lampAt.value.forEach((at, i) =>
      all.uLampAt.value[i].copy(at).applyMatrix4(camera.matrixWorldInverse),
    );

    // The call runs along the wire to its door
    const from = state[now][callOf[now]].spot;
    const run = t > 3 && t < 4 ? clamp(u / 0.3) : 0;
    this.pulse.visible = run > 0 && run < 1 && !from.gone;
    const y0 = wireY(from.row);
    this.pulse.position.set(RIGHT + 1 + (xOf(from.column) - RIGHT - 1) * run, y0 - 0.05, 0.66);
    this.pulse.scale.setScalar(this.tall ? 2 : 1.7);

    const burning = state[now + 1].findIndex((m) => m.light === 'urgent');
    const on = burning < 0 ? 0 : state[now][burning].light === 'urgent' ? 1 : step(0.3, 0.6, u);
    this.smoke.visible = on > 0 && dawn < 1 && t > 3;
    if (this.smoke.visible) {
      const d = this.doors[burning];
      this.smoke.position
        .copy(d.group.position)
        .add(this.spot.set(d.house.hinge[0] + 0.75, 2.5, 0.2));
      Object.assign(this.smoke.material.uniforms.uTime, { value: this.clock });
      this.smoke.material.uniforms.uOn.value = on * (1 - dawn);
      this.smoke.material.uniforms.uSize.value =
        (this.height * this.renderer.getPixelRatio()) / span;
    }

    // Dusk to morning
    const day = step(4.2, 4.95, t);
    this.sun.color.set('#8a7bd0').lerp(COLOR.set('#ffdcae'), dawn);
    this.sun.intensity = 0.24 + 4.9 * dawn;
    this.sun.position.set(
      3 + (-16 + 46 * (1 - day)) * dawn - 14 * (1 - dawn),
      11 + 15 + 9 * day * dawn,
      32,
    );
    this.air.color.set('#6d7bd2').lerp(COLOR.set('#c3d4f5'), dawn);
    this.air.groundColor.set('#4a3246').lerp(COLOR.set('#c9a88e'), dawn);
    this.air.intensity = 0.3 + 0.95 * dawn;
    this.scene.environmentIntensity = 0.34 + 0.6 * dawn;
    this.renderer.toneMappingExposure = 1.12 - 0.3 * dawn;

    // Shadows only change when something that casts them does
    const mark = t < 2 ? t : going || t > 4 ? t : Math.floor(c) + 10;
    if (mark !== this.lit) {
      this.lit = mark;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, camera);
    this.drawn = true;
    this.o.onFrame({ time: t, dawn, close: urgent * focus });
  }

  /** Where the phone is on the screen, in pixels, for the button that answers it. */
  phoneOnScreen(): { x: number; y: number } {
    this.spot.set(0, 2.1, 0).applyMatrix4(this.phone.group.matrixWorld).project(this.camera);
    return { x: ((this.spot.x + 1) / 2) * this.width, y: ((1 - this.spot.y) / 2) * this.height };
  }

  /** Where a floor's name goes: beside the building, on the right. Row 3 is the street, and -1 is the roof. */
  floorOnScreen(row: number): { x: number; y: number } {
    this.spot.set(RIGHT + 0.45, (row < 0 ? ROOF : yOf(row)) + 2.5, DEPTH).project(this.camera);
    return { x: ((this.spot.x + 1) / 2) * this.width, y: ((1 - this.spot.y) / 2) * this.height };
  }

  // Running

  private run = (now: number) => {
    this.frame = requestAnimationFrame(this.run);
    const gap = this.last ? now - this.last : 16;
    this.last = now;
    if (document.hidden || this.goal > 5.99) return;
    const dt = Math.min(0.05, gap / 1000);
    this.clock += dt;
    this.time += (this.goal - this.time) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.goal - this.time) < 1e-4) this.time = this.goal;
    this.draw(dt);
    this.pace(gap);
  };

  private pace(gap: number) {
    if (this.settle++ < 20 || gap > 250) return;
    this.sum += gap;
    if (++this.frames < 40) return;
    const mean = this.sum / this.frames;
    this.sum = this.frames = 0;
    if (mean > 23 && this.level < LEVELS.length - 1) {
      this.level++;
      this.resize();
    }
  }

  private wake = () => {
    this.last = 0;
    this.settle = 0;
  };
  private move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.pointer.set((e.clientX / this.width) * 2 - 1, 1 - (e.clientY / this.height) * 2);
    const key = this.hit();
    this.o.canvas.parentElement!.style.cursor = key ? 'pointer' : '';
  };
  private click = (e: MouseEvent) => {
    if ((e.target as Element).closest('a, button')) return;
    this.pointer.set((e.clientX / this.width) * 2 - 1, 1 - (e.clientY / this.height) * 2);
    const key = this.hit();
    if (key === 'phone') this.o.onPickUp?.();
    else if (key) this.o.onKey?.(key);
  };
  private hit(): string | null {
    if (!this.drawn || this.time > 1.8) return null;
    this.ray.setFromCamera(this.pointer, this.camera);
    if (this.time < 0.5)
      return this.ray.intersectObject(this.phone.group, true).length ? 'phone' : null;
    if (this.time < 0.8) return null;
    return this.ray.intersectObjects(this.phone.keys, false)[0]?.object.userData.key ?? null;
  }

  private resize = () => {
    const c = this.o.canvas;
    this.width = c.clientWidth || innerWidth;
    this.height = c.clientHeight || innerHeight;
    this.tall = this.width / this.height < 0.86;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, LEVELS[this.level]));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    const k = this.tall ? 0.58 : 0.86;
    this.name.scale.setScalar(k);
    this.name.position.set(this.tall ? -5.1 : -7.8, this.tall ? 9.7 : 9.0, 0.112);
    this.lit = -1;
    if (this.still || document.hidden) this.draw(0);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.move);
    removeEventListener('click', this.click);
    document.removeEventListener('visibilitychange', this.wake);
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh || o instanceof Points || o instanceof Sprite)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) {
        if ('map' in m) (m.map as CanvasTexture | null)?.dispose();
        m.dispose();
      }
    });
    this.phone.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}

const COLOR = new Color();

function show(s: Sprite, light: Color, size: number) {
  const power = Math.max(light.r, light.g, light.b);
  s.visible = power > 0.02;
  s.material.color.copy(light).multiplyScalar(0.05);
  s.scale.setScalar(size * (0.7 + 0.3 * Math.min(1, power / 9)));
}

function halo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 12; i++) {
    const r = i / 12;
    fade.addColorStop(r, `rgba(255,255,255,${((1 - r) ** 2.6 * 0.95).toFixed(3)})`);
  }
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Thin smoke for the one appliance that is burning. */
function smoke() {
  const n = 46;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute(
    'aSeed',
    new BufferAttribute(
      Float32Array.from({ length: n }, (_, i) => (i * 0.61803) % 1),
      1,
    ),
  );
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uSize: { value: 40 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uSize; varying float vLife; varying float vSeed;
    void main() {
      vSeed = aSeed; vLife = fract(uTime * .11 + aSeed * 3.7);
      vec3 p = vec3((fract(aSeed * 7.1) - .5) * .7, vLife * 3.4, .25 + vLife * .5);
      p.x += sin(vLife * 5. + aSeed * 20.) * .28 * vLife + vLife * vLife * .8;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      gl_PointSize = uSize * (.35 + 1.5 * vLife);
    }`,
    fragmentShader: `uniform float uOn; varying float vLife; varying float vSeed;
    void main() {
      vec2 q = gl_PointCoord - .5; float d = length(q);
      float a = smoothstep(.5, .05, d) * .3 * smoothstep(0., .12, vLife) * (1. - vLife) * uOn;
      gl_FragColor = vec4(mix(vec3(.95, .42, .34), vec3(.62, .56, .66), smoothstep(0., .55, vLife)), a);
      #include <colorspace_fragment>
    }`,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  return p;
}
