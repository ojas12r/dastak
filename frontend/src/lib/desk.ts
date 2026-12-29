/** What the desk shows. It comes from the server, or from a recorded evening when there is no server. */

export const SLOTS = ['09-11', '11-13', '14-16', '16-18'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_NAMES: Record<Slot, string> = {
  '09-11': '9 to 11',
  '11-13': '11 to 1',
  '14-16': '2 to 4',
  '16-18': '4 to 6',
};

export type Status = 'booked' | 'offered' | 'confirmed' | 'on_hold' | 'cancelled';
export type Technician = { id: number; name: string; skills: string[] };
export type Visit = {
  id: number;
  name: string;
  language: 'en' | 'hi';
  appliance: string;
  problem: string | null;
  landmark: string | null;
  status: Status;
  day: string | null;
  slot: Slot | null;
  technician_id: number | null;
  reason: string | null;
  do_not_call: boolean;
  standby: string | null;
  call_id: string | null;
  on_the_phone?: boolean;
};
export type Waiting = {
  id: number;
  name: string;
  appliance: string;
  slots: Slot[];
  visit_id: number | null;
};
export type Case = {
  id: string;
  call_id: string | null;
  visit_id: number;
  customer: string;
  reason: string;
  question: string | null;
  urgent: boolean;
  settled: boolean;
};
export type Desk = {
  tomorrow: string;
  technicians: Technician[];
  visits: Visit[];
  waiting: Waiting[];
  cases: Case[];
  next: number | null;
  model?: string;
};

export type Turn = {
  who: 'agent' | 'customer';
  kind?: 'key' | 'speech' | 'silence' | 'no_answer';
  text: string;
};
export type Reading = {
  turn: number;
  said: string;
  read_by: 'rule' | 'model' | 'nobody';
  json: Record<string, unknown>;
};
export type Call = {
  call_id: string;
  language: 'en' | 'hi';
  turns: Turn[];
  say: string[];
  topic: 'menu' | 'problem' | 'landmark' | 'time' | null;
  waiting_for: 'customer' | 'person' | null;
  path?: string[];
  readings: Reading[];
};
export type Reply = { kind: NonNullable<Turn['kind']>; value?: string };
export type Order = {
  do: 'keep' | 'move' | 'release';
  day?: string;
  slot?: Slot;
  by: string;
  note?: string;
};
type Answer = { call: Call; desk: Desk };

export type RecordedCall = {
  visit_id: number;
  name: string;
  turns: Turn[];
  paths: string[][];
  readings: Reading[];
  waiting_for: Call['waiting_for'];
  desk: Desk;
};
export type Recording = { model: string; recorded: string; before: Desk; calls: RecordedCall[] };

async function send<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`./api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({ detail: null }));
    throw new Error(
      typeof detail === 'string'
        ? detail
        : 'The server could not do that. Look at its log for the reason.',
    );
  }
  return response.json();
}

export const server = {
  desk: () => send<Desk>('desk'),
  ring: (visit_id: number) => send<Answer>('calls', { visit_id }),
  reply: (id: string, reply: Reply) => send<Answer>(`calls/${id}/reply`, reply),
  settle: (id: string, order: Order) => send<Answer>(`calls/${id}/settle`, order),
  answered: (id: string) => send<{ desk: Desk }>(`questions/${id}/answered`, {}),
  call: (id: string) => send<Answer>(`calls/${id}`),
  reset: () => send<{ desk: Desk }>('reset', {}),
};

/** Slots that a held visit could move to tomorrow: someone who can do the repair is free. */
export function openSlots(desk: Desk, visit: Visit): Slot[] {
  return SLOTS.filter((slot) =>
    desk.technicians.some(
      (t) =>
        t.skills.includes(visit.appliance) &&
        !desk.visits.some(
          (v) => v.technician_id === t.id && v.slot === slot && v.day === desk.tomorrow,
        ),
    ),
  );
}

export const plain = (name: string) => name.replaceAll('_', ' ');

export function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** How a visit's lamp looks, and what to call that. The landing page uses the same four lamps. */
export function lamp(visit: Visit, cases: Case[]): { light: Light; label: string } {
  if (visit.status === 'confirmed') return { light: 'on', label: 'Confirmed' };
  if (visit.status === 'on_hold')
    return cases.some((c) => c.visit_id === visit.id && c.urgent)
      ? { light: 'urgent', label: 'Urgent' }
      : { light: 'held', label: 'On hold' };
  const label = visit.on_the_phone
    ? 'On the phone'
    : visit.call_id
      ? 'No answer yet'
      : visit.status === 'offered'
        ? 'Offered, not rung'
        : 'Not rung yet';
  return { light: 'off', label };
}
export type Light = 'off' | 'on' | 'held' | 'urgent';
