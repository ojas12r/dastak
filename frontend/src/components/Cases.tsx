import { useState } from 'react';
import { openSlots, SLOT_NAMES, type Case, type Desk, type Order, type Slot } from '../lib/desk.ts';

/** What the agents passed on. Settling a visit resumes the paused graph. */
export function Cases({
  desk,
  live,
  busy,
  settle,
  answered,
}: {
  desk: Desk;
  live: boolean;
  busy: boolean;
  settle: (c: Case, order: Order) => void;
  answered: (c: Case) => void;
}) {
  const open = desk.cases.filter((c) => !c.settled);
  if (!open.length) return <p className="none">Nothing yet. Unclear and urgent calls land here.</p>;
  return (
    <ul className="cases">
      {open.map((c) => (
        <li key={c.id} className={c.urgent ? 'urgent' : ''}>
          <p>
            <b>
              {c.customer}
              {c.urgent && ', urgent'}
            </b>{' '}
            {c.reason}
          </p>
          {live &&
            (c.question ? (
              <div className="acts">
                <button disabled={busy} onClick={() => answered(c)}>
                  Called back
                </button>
              </div>
            ) : (
              <Settle c={c} desk={desk} busy={busy} settle={settle} />
            ))}
        </li>
      ))}
    </ul>
  );
}

function Settle({
  c,
  desk,
  busy,
  settle,
}: {
  c: Case;
  desk: Desk;
  busy: boolean;
  settle: (c: Case, order: Order) => void;
}) {
  const visit = desk.visits.find((v) => v.id === c.visit_id)!;
  const slots = openSlots(desk, visit);
  const [to, setTo] = useState<Slot | ''>('');
  const order = (o: Pick<Order, 'do'> & Partial<Order>) => settle(c, { by: 'The desk', ...o });
  return (
    <div className="acts">
      <button disabled={busy} onClick={() => order({ do: 'keep' })}>
        Keep the visit
      </button>
      <button disabled={busy} onClick={() => order({ do: 'release' })}>
        Give up the slot{visit.standby && ` to ${visit.standby.split(' ')[0]}`}
      </button>
      {slots.length > 0 && (
        <label>
          <span className="sr">Move to</span>
          <select
            value={to}
            disabled={busy}
            onChange={(e) => {
              setTo('');
              order({ do: 'move', day: desk.tomorrow, slot: e.target.value as Slot });
            }}
          >
            <option value="">Move to…</option>
            {slots.map((s) => (
              <option key={s} value={s}>
                {SLOT_NAMES[s]}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
