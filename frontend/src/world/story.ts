/** Where every door stands, and how its lamp burns, after each call. All of it comes from the recording. */
import recording from '../data/evening.json';
import { lamp, SLOTS, type Desk, type Light, type Recording } from '../lib/desk.ts';
import { EVERYONE } from '../lib/paint.ts';

export const evening = recording as unknown as Recording;

/** Column 0 to 3 is the time of day. Row 0 to 2 is the technician, 3 is the street, -1 is the roof. */
export type Spot = { column: number; row: number; gone?: boolean };
export type Moment = { spot: Spot; light: Light };

function moments(desk: Desk): Moment[] {
  return EVERYONE.map((name) => {
    const visits = desk.visits.filter((v) => v.name === name);
    const visit = visits.find((v) => v.day) ?? visits.at(-1);
    const queue = desk.waiting.findIndex((w) => w.name === name);
    if (visit?.day && visit.slot) {
      const row =
        visit.day === desk.tomorrow
          ? desk.technicians.findIndex((t) => t.id === visit.technician_id)
          : -1;
      return {
        spot: { column: SLOTS.indexOf(visit.slot), row },
        light: lamp(visit, desk.cases).light,
      };
    }
    if (queue >= 0) return { spot: { column: queue, row: 3 }, light: 'off' };
    return { spot: { column: 2, row: 3, gone: true }, light: 'off' };
  });
}

/** state[0] is before the first call, state[n] is after call n. */
export const state: Moment[][] = [evening.before, ...evening.calls.map((c) => c.desk)].map(moments);
export const callOf = evening.calls.map((c) => EVERYONE.indexOf(c.name));
export const last = evening.calls.at(-1)!.desk;
export const tally = {
  confirmed: last.visits.filter((v) => v.status === 'confirmed' && v.day === last.tomorrow).length,
  held: last.visits.filter((v) => v.status === 'on_hold').length,
  open:
    last.technicians.length * SLOTS.length -
    last.visits.filter((v) => v.day === last.tomorrow).length,
};
