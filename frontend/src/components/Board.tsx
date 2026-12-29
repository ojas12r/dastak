import type { CSSProperties } from 'react';
import { lamp, longDate, plain, SLOT_NAMES, SLOTS, type Desk, type Visit } from '../lib/desk.ts';
import { EVERYONE, paintOf } from '../lib/paint.ts';

function Door({
  visit,
  desk,
  chosen,
  onChoose,
}: {
  visit: Visit;
  desk: Desk;
  chosen: boolean;
  onChoose: () => void;
}) {
  const { light, label } = lamp(visit, desk.cases);
  const { wall, door } = paintOf(visit.name, EVERYONE);
  return (
    <button
      className={`door ${light}`}
      aria-pressed={chosen}
      onClick={onChoose}
      style={{ '--wall': wall, '--door': door } as CSSProperties}
    >
      <span className="leaf" aria-hidden="true">
        <i className="bulb" />
        <i className="wood" />
      </span>
      <span className="who">
        <b>{visit.name}</b>
        <span>{plain(visit.appliance)}</span>
        <span className="state">{label}</span>
      </span>
      {visit.status !== 'booked' && (
        <span className="why">
          {visit.reason}
          {visit.standby && ` Standby: ${visit.standby}.`}
        </span>
      )}
    </button>
  );
}

/** Tomorrow: a floor for each technician, a column for each time. */
export function Board({
  desk,
  chosen,
  choose,
}: {
  desk: Desk;
  chosen: number | null;
  choose: (visit: Visit) => void;
}) {
  const placed = (technician: number, slot: string) =>
    desk.visits.find(
      (v) => v.technician_id === technician && v.slot === slot && v.day === desk.tomorrow,
    );
  const elsewhere = desk.visits.filter((v) => v.day && v.day !== desk.tomorrow);
  const cancelled = desk.visits.filter(
    (v) => v.status === 'cancelled' && !desk.waiting.some((w) => w.name === v.name),
  );
  const waiting = desk.waiting.filter((w) => !w.visit_id);
  return (
    <>
      <table className="board">
        <caption className="sr">
          Schedule for {longDate(desk.tomorrow)}, by technician and time
        </caption>
        <thead>
          <tr>
            <td />
            {SLOTS.map((s) => (
              <th key={s} scope="col">
                {SLOT_NAMES[s]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {desk.technicians.map((t) => (
            <tr key={t.id}>
              <th scope="row">
                <b>{t.name}</b>
                <span>{t.skills.map(plain).join(', ')}</span>
              </th>
              {SLOTS.map((s) => {
                const visit = placed(t.id, s);
                return (
                  <td key={s}>
                    {visit ? (
                      <Door
                        visit={visit}
                        desk={desk}
                        chosen={chosen === visit.id}
                        onChoose={() => choose(visit)}
                      />
                    ) : (
                      <span className="empty">Open</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="others">
        <div>
          <dt>Waiting list</dt>
          <dd>
            {waiting.length
              ? waiting.map((w) => (
                  <span key={w.id}>
                    <b>{w.name}</b> {plain(w.appliance)}
                    {w.slots.length === 4
                      ? ', any time'
                      : `, ${w.slots.map((s) => SLOT_NAMES[s]).join(' or ')}`}
                  </span>
                ))
              : 'Nobody is waiting.'}
          </dd>
        </div>
        {elsewhere.length > 0 && (
          <div>
            <dt>Moved to another day</dt>
            <dd>
              {elsewhere.map((v) => (
                <button key={v.id} className="link" onClick={() => choose(v)}>
                  <b>{v.name}</b> {longDate(v.day!)}, {SLOT_NAMES[v.slot!]}
                </button>
              ))}
            </dd>
          </div>
        )}
        {cancelled.length > 0 && (
          <div>
            <dt>Cancelled</dt>
            <dd>
              {cancelled.map((v) => (
                <button key={v.id} className="link" onClick={() => choose(v)}>
                  <b>{v.name}</b> {plain(v.appliance)}
                </button>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}
