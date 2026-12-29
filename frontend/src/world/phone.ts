/** The red phone on its stool. The handset lifts as you scroll, and the cord stretches after it. */
import {
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { keyFaces, KEYS } from './letters.ts';
import { Kit } from './parts.ts';

const RED = '#c5262b';
const SLOPE = 0.38;
const STOOL = 1.02;

export class Phone {
  group = new Group();
  keys: Mesh[] = [];
  private set = new Group();
  private handset = new Group();
  private cord: Mesh;
  private stretched = -1;
  private pressed = new Array(12).fill(0);
  private faces = keyFaces();
  private ink = new MeshBasicMaterial({
    map: this.faces,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  constructor(private material: Material) {
    const stool = new Kit();
    stool.add(new CylinderGeometry(0.66, 0.62, 0.09, 40), 'wood', '#6b4229', [0, STOOL - 0.045, 0]);
    stool.add(
      new TorusGeometry(0.4, 0.022, 8, 40),
      'wood',
      '#6b4229',
      [0, 0.4, 0],
      [Math.PI / 2, 0, 0],
    );
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      stool.add(
        new CylinderGeometry(0.042, 0.034, STOOL, 10),
        'wood',
        '#6b4229',
        [Math.cos(a) * 0.42, STOOL / 2 - 0.02, Math.sin(a) * 0.42],
        [Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1],
      );
    }
    const body = new Kit();
    const side = new Shape();
    side.moveTo(-0.5, 0).lineTo(0.42, 0).quadraticCurveTo(0.47, 0, 0.47, 0.05);
    side.lineTo(0.47, 0.31).quadraticCurveTo(0.46, 0.4, 0.36, 0.41).lineTo(0.12, 0.41);
    side
      .quadraticCurveTo(0.03, 0.41, -0.04, 0.37)
      .lineTo(-0.5, 0.15)
      .quadraticCurveTo(-0.56, 0.12, -0.56, 0.06);
    side.quadraticCurveTo(-0.56, 0, -0.5, 0);
    body.add(
      new ExtrudeGeometry(side, {
        depth: 0.98,
        bevelEnabled: true,
        bevelSize: 0.045,
        bevelThickness: 0.06,
        bevelSegments: 5,
        curveSegments: 10,
      }),
      'plastic',
      RED,
      [-0.49, 0.045, 0],
      [0, Math.PI / 2, 0],
    );
    // A dark plate for the keys, and the cradle
    body.add(
      new RoundedBoxGeometry(0.82, 0.03, 0.56, 3, 0.014),
      'plastic',
      '#2a2126',
      [0, 0.292, 0.25],
      [SLOPE + 0.07, 0, 0],
    );
    for (const s of [-1, 1]) {
      body.add(new RoundedBoxGeometry(0.12, 0.17, 0.3, 4, 0.04), 'plastic', RED, [
        s * 0.3,
        0.5,
        -0.24,
      ]);
      body.add(new CylinderGeometry(0.02, 0.02, 0.07, 10), 'plastic', '#efe9da', [
        s * 0.3,
        0.57,
        -0.24,
      ]);
    }
    this.group.add(this.mesh(stool.build()), this.set);
    this.set.position.y = STOOL;
    this.set.add(this.mesh(body.build()));

    const pad = new Group();
    pad.position.set(0, 0.312, 0.25);
    pad.rotation.x = SLOPE + 0.07;
    const key = new Kit()
      .add(new RoundedBoxGeometry(0.2, 0.06, 0.108, 3, 0.02), 'plastic', '#f3eedf')
      .build();
    KEYS.forEach((_, i) => {
      const m = this.mesh(key);
      m.position.set(((i % 3) - 1) * 0.245, 0.02, (Math.floor(i / 3) - 1.5) * 0.13);
      const face = new PlaneGeometry(0.125, 0.125).rotateX(-Math.PI / 2);
      const uv = face.attributes.uv;
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 4);
      const label = new Mesh(face, this.ink);
      label.position.y = 0.032;
      m.add(label);
      m.userData.key = KEYS[i];
      this.keys.push(m);
      pad.add(m);
    });
    this.set.add(pad);

    const grip = new Kit();
    grip.add(
      new CapsuleGeometry(0.082, 0.72, 8, 20),
      'plastic',
      RED,
      [0, 0.11, 0],
      [0, 0, Math.PI / 2],
      [1, 1, 1.12],
    );
    const cup = [
      [0, -0.1],
      [0.11, -0.1],
      [0.155, -0.08],
      [0.168, -0.03],
      [0.155, 0.05],
      [0.11, 0.13],
      [0, 0.16],
    ].map(([r, y]) => new Vector2(r, y));
    for (const s of [-1, 1]) {
      grip.add(
        new LatheGeometry(cup, 28),
        'plastic',
        RED,
        [s * 0.42, 0.03, 0],
        [0, 0, s * 0.12],
        [1.12, 0.86, 1.12],
      );
      grip.add(
        new CylinderGeometry(0.105, 0.105, 0.012, 24),
        'plastic',
        '#3a1216',
        [s * 0.43, -0.083, 0],
        [0, 0, s * 0.12],
      );
    }
    this.handset.add(this.mesh(grip.build()));
    this.set.add(this.handset);
    this.cord = this.mesh(new BoxGeometry(0.01, 0.01, 0.01));
    this.set.add(this.cord);
  }

  private mesh(g: Mesh['geometry']) {
    const m = new Mesh(g, this.material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  press(key: string) {
    this.pressed[KEYS.indexOf(key)] = 1;
  }

  /** `lift` runs from 0, on the hook, to 1, in your hand. `ring` shakes it. Returns true while keys move. */
  update(lift: number, ring: number, clock: number, dt: number): boolean {
    const shake = ring * (1 - Math.min(1, lift * 6));
    this.set.rotation.z = Math.sin(clock * 88) * 0.011 * shake;
    this.set.position.x = Math.sin(clock * 71) * 0.005 * shake;
    this.handset.position.set(
      -0.86 * lift,
      0.63 + 1.02 * lift + Math.abs(Math.sin(clock * 47)) * 0.012 * shake,
      -0.24 + 0.34 * lift,
    );
    this.handset.rotation.set(0.5 * lift, 0.55 * lift, 0.62 * lift);
    if (Math.abs(lift - this.stretched) > 0.002) this.stretch(lift);
    let busy = false;
    this.keys.forEach((k, i) => {
      if (this.pressed[i] <= 0) return;
      this.pressed[i] = Math.max(0, this.pressed[i] - dt * 3.2);
      k.position.y = 0.02 - 0.03 * Math.sin(Math.PI * this.pressed[i]);
      busy = true;
    });
    return busy;
  }

  private stretch(lift: number) {
    this.stretched = lift;
    this.handset.updateMatrix();
    const from = new Vector3(-0.5, 0.0, 0).applyMatrix4(this.handset.matrix);
    const to = new Vector3(-0.55, 0.12, 0.1);
    const low = from
      .clone()
      .lerp(to, 0.5)
      .add(new Vector3(-0.32 + 0.1 * lift, -0.42, 0.18));
    const spine = new CatmullRomCurve3([
      from,
      from
        .clone()
        .lerp(low, 0.55)
        .add(new Vector3(-0.08, 0.02, 0)),
      low,
      to.clone().add(new Vector3(-0.12, -0.05, 0.02)),
      to,
    ]);
    const turns = 26;
    const n = turns * 9;
    const points: Vector3[] = [];
    const { normals, binormals } = spine.computeFrenetFrames(n, false);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * turns * Math.PI * 2;
      const r = 0.042 * Math.min(1, i / 9, (n - i) / 9);
      points.push(
        spine
          .getPointAt(i / n)
          .addScaledVector(normals[i], Math.cos(a) * r)
          .addScaledVector(binormals[i], Math.sin(a) * r),
      );
    }
    this.cord.geometry.dispose();
    this.cord.geometry = new Kit()
      .add(new TubeGeometry(new CatmullRomCurve3(points), n, 0.0135, 5), 'plastic', '#7d151a')
      .build();
  }

  dispose() {
    this.faces.dispose();
    this.ink.dispose();
  }
}
