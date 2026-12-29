/** Where things are. One unit is about 80 centimetres. */
import type { Spot } from './story.ts';

export const COLUMN = 4.4;
export const STOREY = 5.3;
export const FIRST = 6.1; // the floor of the lowest technician's row
export const EDGE = -COLUMN / 2; // where the building meets the plain wall
export const RIGHT = EDGE + 4 * COLUMN;
export const ROOF = FIRST + 3 * STOREY;

export const xOf = (column: number) => column * COLUMN;
export const yOf = (row: number) => (row === 3 ? 0.22 : FIRST + (2 - row) * STOREY);
export const place = (s: Spot): [number, number] => [
  xOf(s.column),
  yOf(s.row) - (s.gone ? 7.5 : 0),
];
