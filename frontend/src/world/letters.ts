/** Painted words: the name on the wall, the names over the doors, the numbers on the keys. */
import { CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three';
import { SLOT_NAMES, SLOTS } from '../lib/desk.ts';
import { EVERYONE } from '../lib/paint.ts';

const LATIN = '"Anek Latin Variable"';
const HINDI = '"Anek Devanagari Variable"';
export const fonts = () =>
  Promise.all([
    document.fonts.load(`800 40px ${LATIN}`, 'Dastak'),
    document.fonts.load(`700 40px ${HINDI}`, 'दस्तक'),
  ]);

function sheet(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Sign painter's lettering: a flat face, a solid block shade and a thin outline. */
function lettering(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  depth: number,
  face: string,
  side: string,
) {
  g.lineJoin = 'round';
  g.fillStyle = side;
  for (let d = depth; d > 0; d--) g.fillText(text, x + d * 0.8, y + d);
  g.fillStyle = face;
  g.fillText(text, x, y);
}

export const NAME = { w: 8.6, h: 3.9 };
export const nameSign = () =>
  sheet(2048, 929, (g) => {
    g.font = `800 660px ${LATIN}`;
    g.letterSpacing = '-14px';
    const w = g.measureText('Dastak').width;
    const k = 1960 / (w + 40);
    g.scale(k, k);
    lettering(g, 'Dastak', 10, 560, 30, '#ffc63f', '#9c2f3a');
    g.letterSpacing = '0px';
    g.font = `700 150px ${HINDI}`;
    lettering(g, 'दस्तक', 26, 800, 9, '#f4f0e4', '#24307a');
  });

/** The times, painted on the board under the technicians' floors. */
export const timeBoard = () =>
  sheet(2048, 96, (g) => {
    g.font = `720 78px ${LATIN}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    SLOTS.forEach((s, i) =>
      lettering(g, SLOT_NAMES[s], 256 + i * 512, 48, 4, '#ffd98a', '#0c1236'),
    );
  });

const ROWS = EVERYONE.length;
export const doorNames = () =>
  sheet(1024, ROWS * 128, (g) => {
    g.font = `740 100px ${LATIN}`;
    g.textBaseline = 'middle';
    g.letterSpacing = '-1px';
    EVERYONE.forEach((name, i) =>
      lettering(g, name.split(' ')[0], 10, i * 128 + 62, 6, '#fbf8ee', '#1d2550'),
    );
  });
export function doorName(i: number): PlaneGeometry {
  const plane = new PlaneGeometry(4.4, 0.55);
  const uv = plane.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / ROWS);
  return plane.translate(2.2, 0, 0);
}

export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
export const keyFaces = () =>
  sheet(512, 512, (g) => {
    g.font = `680 104px ${LATIN}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#20263f';
    KEYS.forEach((k, i) => g.fillText(k, 64 + (i % 4) * 128, 70 + Math.floor(i / 4) * 128));
  });
