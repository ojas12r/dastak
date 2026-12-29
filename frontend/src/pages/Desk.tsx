import { useCallback, useEffect, useRef, useState } from 'react';
import { Board } from '../components/Board.tsx';
import { Cases } from '../components/Cases.tsx';
import { Handset, Transcript } from '../components/Phone.tsx';
import { Steps } from '../components/Steps.tsx';
import {
  longDate,
  plain,
  server,
  SLOT_NAMES,
  type Call,
  type Desk as DeskState,
  type Reading,
  type Recording,
  type Turn,
  type Visit,
} from '../lib/desk.ts';
import { hush, speak } from '../lib/voice.ts';

const CODE = 'https://github.com/ojas12r/dastak';

/** Live when the server answers. On the public site there is no server, so a recorded evening plays instead. */
export function Desk() {
  const [live, setLive] = useState<DeskState | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  useEffect(() => {
    server
      .desk()
      .then(setLive)
      .catch(() =>
        import('../data/evening.json').then((m) => setRecording(m.default as unknown as Recording)),
      );
  }, []);
  if (live) return <Live first={live} />;
  if (recording) return <Recorded recording={recording} />;
  return <p className="opening">Opening the desk…</p>;
}

function Bar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="top">
      <a href="./" className="brand">
        Dastak
      </a>
      {children}
      <a href={CODE}>GitHub</a>
    </header>
  );
}

// Live

function Live({ first }: { first: DeskState }) {
  const [desk, setDesk] = useState(first);
  const [call, setCall] = useState<Call | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [said, setSaid] = useState<Turn | null>(null); // shown at once, while the server works
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [aloud, setAloud] = useState(false);

  const run = async (work: () => Promise<{ call?: Call; desk: DeskState }>) => {
    setBusy(true);
    setProblem('');
    try {
      const now = await work();
      setDesk(now.desk);
      if (now.call) {
        setCall(now.call);
        const line =
          now.call.say.join(' ') || now.call.turns.findLast((t) => t.who === 'agent')?.text;
        if (aloud && line) speak(line, now.call.language);
      }
    } catch (error) {
      setProblem(
        error instanceof TypeError
          ? 'The server isn’t answering. Check that it’s still running, then try again.'
          : (error as Error).message,
      );
    } finally {
      setBusy(false);
      setSaid(null);
    }
  };

  const canRing = (v: Visit) => ['booked', 'offered'].includes(v.status) && !v.do_not_call;
  const choose = (v: Visit) => {
    if (busy) return;
    hush();
    setVisit(v);
    setCall(null);
    if (v.call_id) run(() => server.call(v.call_id!));
  };
  const ring = (id: number) => {
    setVisit(desk.visits.find((v) => v.id === id)!);
    setCall(null);
    run(() => server.ring(id));
  };
  const talking = call?.waiting_for === 'customer';
  const shown = visit && desk.visits.find((v) => v.id === visit.id);
  const next = desk.visits.find((v) => v.id === desk.next);
  const turns: Turn[] = call
    ? [
        ...call.turns,
        ...(call.say.length ? [{ who: 'agent' as const, text: call.say.join(' ') }] : []),
        ...(said ? [said] : []),
      ]
    : [];

  return (
    <div className="desk">
      <Bar>
        <p className="mode">
          Live, reading with <code>{first.model}</code>
        </p>
        <button aria-pressed={aloud} onClick={() => (aloud ? hush() : undefined, setAloud(!aloud))}>
          {aloud ? 'Voice is on' : 'Voice is off'}
        </button>
        <button
          disabled={busy}
          onClick={() => {
            setVisit(null);
            setCall(null);
            run(server.reset);
          }}
        >
          Start the evening again
        </button>
      </Bar>
      <main>
        <section className="left" aria-labelledby="tomorrow">
          <h1 id="tomorrow">{longDate(desk.tomorrow)}</h1>
          <Board desk={desk} chosen={shown?.id ?? null} choose={choose} />
        </section>
        <section className="right" aria-labelledby="call">
          <CallHead visit={shown ?? null} />
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          {turns.length > 0 && <Transcript turns={turns} name={shown?.name ?? ''} busy={busy} />}
          {call && talking && (
            <Handset
              key={call.call_id}
              call={call}
              busy={busy}
              reply={(r) => {
                hush();
                setSaid({ who: 'customer', kind: r.kind, text: r.value ?? '' });
                run(() => server.reply(call.call_id, r));
              }}
            />
          )}
          {!talking && (
            <div className="ring">
              {shown && canRing(shown) && !busy ? (
                <button className="primary" onClick={() => ring(shown.id)}>
                  Ring {shown.name.split(' ')[0]}
                </button>
              ) : next ? (
                <button className="primary" disabled={busy} onClick={() => ring(next.id)}>
                  Ring {next.name.split(' ')[0]} next
                </button>
              ) : (
                <p>Everyone has been rung.</p>
              )}
              {!shown && (
                <p>You play the customer. Press keys, type or speak, in Hindi or English.</p>
              )}
            </div>
          )}
          {call && <Behind path={call.path ?? []} reading={call.readings.at(-1)} />}
        </section>
        <section className="people" aria-labelledby="people">
          <h2 id="people">For a person</h2>
          <Cases
            desk={desk}
            live
            busy={busy || talking}
            settle={(c, order) => run(() => server.settle(c.call_id!, order))}
            answered={(c) => run(() => server.answered(c.id))}
          />
        </section>
      </main>
    </div>
  );
}

// Recorded

function Recorded({ recording }: { recording: Recording }) {
  const { calls } = recording;
  const [at, setAt] = useState(-1); // which call is on screen
  const [turn, setTurn] = useState(0); // how much of it has been said
  const [playing, setPlaying] = useState(false);
  const timer = useRef(0);
  const call = calls[at];
  const over = !call || turn >= call.turns.length;
  const desk = over && call ? call.desk : (calls[at - 1]?.desk ?? recording.before);
  const visit = call ? (call.desk.visits.find((v) => v.id === call.visit_id) ?? null) : null;

  const open = useCallback((i: number, whole = false) => {
    setAt(i);
    setTurn(whole ? Infinity : 0);
  }, []);
  useEffect(() => {
    if (!call) return;
    if (!over) {
      const words = call.turns[turn - 1]?.text.split(' ').length ?? 0;
      timer.current = window.setTimeout(
        () => setTurn((t) => t + 1),
        500 + Math.min(2600, words * 95),
      );
    } else if (playing) {
      timer.current = window.setTimeout(
        () => (at + 1 < calls.length ? open(at + 1) : setPlaying(false)),
        2200,
      );
    }
    return () => clearTimeout(timer.current);
  }, [at, turn, over, playing, call, calls.length, open]);

  const replies = call ? call.turns.slice(0, turn).filter((t) => t.who === 'customer').length : 0;
  return (
    <div className="desk">
      <Bar>
        <p className="mode">
          A recording from {longDate(recording.recorded)}. To take a call yourself,{' '}
          <a href={`${CODE}#run-it`}>run it on your laptop</a>.
        </p>
      </Bar>
      <main>
        <section className="left" aria-labelledby="tomorrow">
          <h1 id="tomorrow">{longDate(desk.tomorrow)}</h1>
          <Board
            desk={desk}
            chosen={call?.visit_id ?? null}
            choose={(v) => {
              setPlaying(false);
              open(calls.findLastIndex((c) => c.visit_id === v.id));
            }}
          />
        </section>
        <section className="right" aria-labelledby="call">
          <CallHead visit={visit} />
          {call && <Transcript turns={call.turns.slice(0, turn)} name={call.name} busy={!over} />}
          <div className="ring">
            {!over ? (
              <button onClick={() => setTurn(Infinity)}>Show the whole call</button>
            ) : at + 1 < calls.length ? (
              <button className="primary" onClick={() => open(at + 1)}>
                {at < 0 ? 'Play the first call' : `Next: ${calls[at + 1].name}`}
              </button>
            ) : (
              <button className="primary" onClick={() => open(0)}>
                Play the evening again
              </button>
            )}
            <button
              aria-pressed={playing}
              onClick={() => {
                if (!playing && over && at + 1 < calls.length) open(at + 1);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Pause' : 'Play all'}
            </button>
            {!call && (
              <p>
                {calls.length} calls, made by the real system. Choose a door to jump to its call.
              </p>
            )}
          </div>
          {call && (
            <Behind
              path={call.paths[Math.min(replies, call.paths.length - 1)]}
              reading={call.readings
                .filter((r) => r.turn <= Math.min(turn, call.turns.length))
                .at(-1)}
            />
          )}
        </section>
        <section className="people" aria-labelledby="people">
          <h2 id="people">For a person</h2>
          <Cases desk={desk} live={false} busy settle={() => {}} answered={() => {}} />
        </section>
      </main>
    </div>
  );
}

// Both

function CallHead({ visit }: { visit: Visit | null }) {
  if (!visit) return <h2 id="call">No call yet</h2>;
  return (
    <div className="head">
      <h2 id="call">{visit.name}</h2>
      <p>
        {plain(visit.appliance)}
        {visit.slot && `, ${SLOT_NAMES[visit.slot]}`}
        {visit.do_not_call && '. Asked not to be called again'}
      </p>
    </div>
  );
}

/** The JSON without its empty fields, one field to a line. */
function compact(json: Record<string, unknown>): string {
  const said = Object.entries(json).filter(
    ([k, v]) =>
      v !== null && v !== false && !(Array.isArray(v) && !v.length) && !(k === 'sure' && v),
  );
  if (json.sure === false) said.push(['sure', false]);
  return `{ ${said.map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n  ')} }`;
}

/** What happened behind the last reply: the steps in the graph, and the JSON it became. */
function Behind({ path, reading }: { path: string[]; reading?: Reading }) {
  return (
    <div className="behind">
      <Steps path={path} />
      {reading && (
        <figure>
          <figcaption>
            “{reading.said}”,{' '}
            {reading.read_by === 'rule'
              ? 'caught by a fixed rule'
              : reading.read_by === 'model'
                ? 'read by the model'
                : 'not read, because the model was down'}
          </figcaption>
          <pre>{compact(reading.json)}</pre>
        </figure>
      )}
    </div>
  );
}
