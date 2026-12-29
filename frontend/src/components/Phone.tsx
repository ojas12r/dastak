import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Call, Reply, Turn } from '../lib/desk.ts';
import { canListen, listen } from '../lib/voice.ts';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const QUIET: Partial<Record<NonNullable<Turn['kind']>, string>> = {
  silence: 'Says nothing',
  no_answer: 'Does not pick up',
};

export function Transcript({ turns, name, busy }: { turns: Turn[]; name: string; busy?: boolean }) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [turns.length, busy]);
  return (
    <ol className="talk" aria-live="polite">
      {turns.map((t, i) => (
        <li key={i} className={`${t.who} ${t.kind ?? ''}`}>
          <span className="sr">{t.who === 'agent' ? 'Dastak' : name}: </span>
          {t.kind === 'key' ? (
            <kbd>
              <span className="sr">pressed </span>
              {t.text}
            </kbd>
          ) : (
            (t.kind && QUIET[t.kind]) || (
              <span lang={/[\u0900-\u097f]/.test(t.text) ? 'hi' : 'en'}>{t.text}</span>
            )
          )}
        </li>
      ))}
      {busy && (
        <li className="agent thinking">
          <span className="sr">Dastak is thinking</span>
          <i />
          <i />
          <i />
        </li>
      )}
      <li ref={end} aria-hidden="true" />
    </ol>
  );
}

/** Where you play the customer: keys, typing, or your voice. */
export function Handset({
  call,
  busy,
  reply,
}: {
  call: Call;
  busy: boolean;
  reply: (r: Reply) => void;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [hearing, setHearing] = useState(false);
  const [language, setLanguage] = useState(call.language);
  const stop = useRef(() => {});
  const box = useRef<HTMLInputElement>(null);
  const first = call.turns.length === 0;
  const menu = call.topic === 'menu';

  useEffect(() => {
    if (!busy) box.current?.focus();
  }, [busy, call.topic]);
  useEffect(() => () => stop.current(), []);

  const say = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    stop.current();
    reply({ kind: 'speech', value: text.trim() });
    setText('');
  };
  const microphone = () => {
    if (hearing) return stop.current();
    setNote('');
    setHearing(true);
    stop.current = listen(language, setText, (problem) => {
      setHearing(false);
      if (problem) setNote(problem);
    });
  };
  return (
    <div className="handset">
      {menu && (
        <div className="keys" role="group" aria-label="Phone keys">
          {KEYS.map((k) => (
            <button key={k} disabled={busy} onClick={() => reply({ kind: 'key', value: k })}>
              {k}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={say}>
        <label className="sr" htmlFor="reply">
          What the customer says
        </label>
        <input
          id="reply"
          ref={box}
          value={text}
          maxLength={500}
          autoComplete="off"
          disabled={busy}
          placeholder={menu ? 'Press a key, or say something' : 'Reply in Hindi or English'}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="primary" disabled={busy || !text.trim()}>
          Say it
        </button>
      </form>
      <div className="more">
        {canListen() && (
          <>
            <button aria-pressed={hearing} disabled={busy} onClick={microphone}>
              {hearing ? 'Stop listening' : 'Use microphone'}
            </button>
            <label>
              <span className="sr">Microphone language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}>
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </label>
          </>
        )}
        <button disabled={busy} onClick={() => reply({ kind: 'silence' })}>
          Say nothing
        </button>
        {first && (
          <button disabled={busy} onClick={() => reply({ kind: 'no_answer' })}>
            Don’t pick up
          </button>
        )}
      </div>
      {note && <p role="status">{note}</p>}
    </div>
  );
}
