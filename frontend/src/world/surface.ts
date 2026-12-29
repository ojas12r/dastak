/**
 * One material for the whole street. `aKind` says what a surface is made of, and the shader paints it: limewash,
 * enamel on wood, brass, stone. The lamps are lit here too, all of them for every surface, because doors move.
 */
import { Color, MeshStandardMaterial, Vector3, type IUniform, type Texture } from 'three';

export const KIND = {
  wall: 0,
  wood: 1,
  brass: 2,
  stone: 3,
  glass: 4,
  clay: 5,
  leaf: 6,
  room: 7,
  plastic: 8,
} as const;
export const LAMPS = 17; // one for each door, two over the name, one at the kerb

export type Shared = {
  uLampAt: IUniform<Vector3[]>; // in view space
  uLamp: IUniform<Color[]>;
  uDawn: IUniform<number>;
};
export const shared = (): Shared => ({
  uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
  uLamp: { value: Array.from({ length: LAMPS }, () => new Color(0, 0, 0)) },
  uDawn: { value: 0 },
});

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise(p) * .5 + noise(p * 2.03) * .25 + noise(p * 4.1) * .125 + noise(p * 8.3) * .0625; }
`;

export type Own = { uGlow: IUniform<Color>; uSeed: IUniform<number> };

export function surface(
  all: Shared,
  own?: Partial<Own>,
  map?: Texture,
): MeshStandardMaterial & { own: Own } {
  const mine: Own = {
    uGlow: own?.uGlow ?? { value: new Color(0, 0, 0) },
    uSeed: own?.uSeed ?? { value: 0 },
  };
  const material = new MeshStandardMaterial({
    vertexColors: !map,
    map: map ?? null,
    roughness: 0.9,
    metalness: 0,
  });
  if (map)
    Object.assign(material, { transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, all, mine);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float aKind;\nvarying float vKind;\nvarying vec3 vAt;\nvarying vec3 vUp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvKind = ${map ? '0.' : 'aKind'};\nvAt = position;\nvUp = normal;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vKind; varying vec3 vAt; varying vec3 vUp;
        uniform vec3 uLampAt[${LAMPS}]; uniform vec3 uLamp[${LAMPS}]; uniform vec3 uGlow; uniform float uSeed; uniform float uDawn;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        int kind = int(vKind + .5);
        vec3 p = vAt + uSeed * 7.3;
        float bump = 0., rough = .9, metal = 0., shade = 1.;
        if (kind == 0) {
          float broad = fbm(p * vec3(.9, .55, .9)), fine = fbm(p * 5.);
          float run = fbm(vec3(p.x * 6., p.y * .45, 3.)); // rain marks run down the wash
          diffuseColor.rgb *= .8 + .34 * broad + .12 * fine;
          diffuseColor.rgb *= 1. - .22 * smoothstep(.5, .72, run);
          float bare = smoothstep(.665, .7, fbm(p * vec3(1.9, 1.6, 1.9) + 9.) + .12 * fine);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.5, .45, .42), diffuseColor.rgb * 1.5, .45) * (.7 + .5 * fine), bare * ${map ? '0.' : '.7'});
          ${map ? 'diffuseColor.a *= 1. - .5 * bare; diffuseColor.a *= .84 + .3 * fine;' : ''}
          bump = fine * .022 + bare * -.02 + broad * .03;
          shade = mix(.45, 1., smoothstep(-.34, -.02, vAt.z)); // dim inside the doorway
        } else if (kind == 1) {
          float grain = fbm(vec3(p.x * 15., p.y * 1.1, p.z * 15.));
          float worn = smoothstep(.62, .67, fbm(p * vec3(6., 2.2, 6.)) + .08 * grain);
          diffuseColor.rgb *= .74 + .5 * grain;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .17, .11) * (.6 + grain), worn * .7);
          bump = grain * .014; rough = mix(.42, .85, worn);
          shade = mix(.62, 1., smoothstep(-.4, .02, vAt.z));
        } else if (kind == 2) { rough = .32 + .25 * noise(p * 9.); metal = 1.; }
        else if (kind == 3) {
          float grit = fbm(p * 4.);
          diffuseColor.rgb *= .68 + .6 * grit; bump = grit * .03; rough = .82;
        } else if (kind == 4) { rough = .2; }
        else if (kind == 5) { diffuseColor.rgb *= .75 + .45 * fbm(p * 6.); }
        else if (kind == 6) { diffuseColor.rgb *= .5 + .9 * noise(p * 11.); rough = .6; }
        else if (kind == 8) { rough = .3; }
        diffuseColor.rgb *= shade;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (bump != 0.) {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          float near = smoothstep(26., 9., length(vViewPosition));
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2) * near * 1.6);
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec3 at = -vViewPosition, eye = normalize(vViewPosition);
        for (int i = 0; i < ${LAMPS}; i++) {
          vec3 to = uLampAt[i] - at; float d2 = dot(to, to);
          if (d2 > 60. || uLamp[i].r + uLamp[i].b < .003) continue;
          vec3 l = to * inversesqrt(d2);
          float fall = (1. - smoothstep(26., 60., d2)) / (.35 + d2);
          float wrap = max(0., dot(normal, l) * .86 + .14);
          reflectedLight.directDiffuse += diffuseColor.rgb * uLamp[i] * wrap * fall * (1. - metal);
          float shine = pow(max(0., dot(normal, normalize(l + eye))), mix(90., 9., rough)) * mix(1.6, .05, rough);
          reflectedLight.directSpecular += mix(vec3(1.), diffuseColor.rgb, metal) * uLamp[i] * shine * fall * (1. + metal * 2.);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `if (kind == 4) totalEmissiveRadiance += uGlow * 3.4 + vec3(.012, .016, .03);
        if (kind == 7) totalEmissiveRadiance += uGlow * (.34 + .3 * noise(vAt * 3.)) * (1. - .6 * uDawn);`,
      );
  };
  material.customProgramCacheKey = () => (map ? 'sign' : 'street');
  return Object.assign(material, { own: mine });
}
