import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Copy } from '../components/Copy.tsx';
import { Words } from '../components/Words.tsx';
import { TOLD, type Told } from '../data/calls.ts';
import { ANSWERS, GREETING, MENU, wrong } from '../lib/answers.ts';
import { play } from '../lib/recording.ts';
import { tally } from '../world/story.ts';

const CODE = 'https://github.com/ojas12r/dastak';
const DESK = './desk.html';
const RUN = `git clone https://github.com/ojas12r/dastak
cd dastak
cp .env.example .env    # then add your model key
docker compose up --build`;
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

const CASES: [string, string][] = [
  [
    'Presses 7',
    'Saves it, says it isn’t a choice, and repeats the menu. After three misses, a person takes over.',
  ],
  [
    'Does not answer',
    'Rings once more later. Then the slot goes on hold with a standby, and a person decides.',
  ],
  [
    'Presses 1, then says “Actually, I will not be home”',
    'Takes the confirmation back, finds a new time, and offers the freed slot to someone waiting.',
  ],
  [
    'Says “Come sometime after lunch, maybe”',
    'Never guesses. Offers the times after lunch that are really open, and books one only after a yes.',
  ],
  [
    'Asks for a slot that is full',
    'Says so and offers the nearest open times. The old slot stays theirs until the new one is booked.',
  ],
  [
    'Reports a burning smell',
    'A fixed rule catches it before any AI. Gives the safety line, holds the slot, and marks it urgent for a person.',
  ],
  [
    'Asks “How much will the repair cost?”',
    'Says that it doesn’t know, and passes the question on. The visit still goes ahead.',
  ],
  [
    'Says “Do not call me again”',
    'Stops, and never rings that number again. It isn’t a cancellation, so a person settles the visit.',
  ],
];

/** Words that belong to a stretch of the scroll. Times are in chapters, as in World.ts. */
function Beat({
  from,
  to,
  className = '',
  children,
}: {
  from: number;
  to: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`beat ${className}`} data-from={from} data-to={to}>
      {children}
    </div>
  );
}

function Chapter({ tall, still, children }: { tall: number; still?: string; children: ReactNode }) {
  return (
    <section data-chapter className="chapter" style={{ '--tall': tall } as CSSProperties}>
      <div className="stage">
        {still && (
          <img
            src={`./stills/${still}.webp`}
            alt=""
            width="1600"
            height="1000"
            loading={still === 'door' ? 'eager' : 'lazy'}
          />
        )}
        {children}
      </div>
    </section>
  );
}

function Call({ call, n }: { call: Told; n: number }) {
  const from = 3 + n / TOLD.length;
  return (
    <Beat from={from + 0.0001} to={from + 1 / TOLD.length} className="call">
      <p className="who">{call.name}</p>
      <h3 lang={/[\u0900-\u097f]/.test(call.quote ?? '') ? 'hi' : 'en'}>
        {call.quote ? (
          `“${call.quote}”`
        ) : call.key ? (
          <>
            Presses <kbd>{call.key}</kbd>
          </>
        ) : (
          'No answer'
        )}
      </h3>
      <p className="told">{call.told}</p>
    </Beat>
  );
}

type Actions = { press: (key: string) => void; pickUp: () => void };

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const actions = useRef<Actions | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);

  const press = (key: string) => {
    actions.current?.press(key);
    play(key);
    setPressed(key);
  };
  useEffect(() => {
    const page = document.documentElement;
    // The page starts as words and stills. It becomes the street only where that will work.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || page.classList.contains('flat'))
      return;
    let stop = () => {};
    let gone = false;
    page.classList.add('loading');
    import('../lib/walk.ts')
      .then(({ walk }) =>
        walk(root.current!, press, (a) => {
          actions.current = a;
          page.classList.remove('loading');
        }),
      )
      .then((end) => (gone ? end() : (stop = end)))
      .catch((error) => {
        console.warn('Showing the still version:', error);
        page.classList.remove('loading', 'live');
      });
    return () => {
      gone = true;
      stop();
    };
  }, []);

  return (
    <div ref={root} className="walk">
      <canvas className="world" aria-hidden="true" />
      <div className="shade" aria-hidden="true" />
      <div className="veil" aria-hidden="true">
        <span data-load />
      </div>

      <header className="bar">
        <a href="#top" className="brand">
          Dastak
        </a>
        <nav aria-label="Site">
          <a href="#cases">The 8 cases</a>
          <a href={CODE}>GitHub</a>
          <a href={DESK} className="go">
            Open the desk
          </a>
        </nav>
      </header>

      <div className="floors" aria-hidden="true">
        <span data-floor="0">Imran</span>
        <span data-floor="1">Sunita</span>
        <span data-floor="2">Deepak</span>
        <span data-floor="3">Waiting</span>
      </div>

      <main id="top">
        <Chapter tall={170} still="door">
          <h1 className="name">Dastak</h1>
          <Beat from={-1} to={0.62} className="open">
            <p>Calls before the technician knocks.</p>
          </Beat>
          <div className="answer" data-answer>
            <Beat from={-1} to={0.5}>
              <button onClick={() => actions.current?.pickUp()}>Pick up</button>
            </Beat>
          </div>
          <Beat from={-1} to={0.3} className="cue">
            <p>Scroll, or answer the phone</p>
          </Beat>
        </Chapter>

        <Chapter tall={190}>
          <Beat from={1.0} to={1.72} className="phone">
            <p className="line">
              “{pressed ? (ANSWERS[pressed] ?? wrong(pressed)) : `${GREETING} ${MENU}`}”
            </p>
            <div className="keys" role="group" aria-label="Answer Dastak">
              <button onClick={() => press('1')}>
                <b>1</b> Confirm
              </button>
              <button onClick={() => press('2')}>
                <b>2</b> Cancel
              </button>
              <button onClick={() => press('3')}>
                <b>3</b> New time
              </button>
            </div>
          </Beat>
        </Chapter>

        <Chapter tall={300} still="street">
          <Beat from={2.24} to={2.62} className="side">
            <Words as="h2" text="Every door is a home to visit tomorrow." />
            <p className="late">
              Each floor is a technician, and each column is a time. Ten visits are booked, and
              nobody knows yet who will be home.
            </p>
          </Beat>
          <Beat from={2.66} to={2.99} className="side">
            <Words as="h2" text="Four more people wait at street level." />
            <p className="late">
              When a slot opens up, one of them is rung and gets it. So Dastak starts calling.
            </p>
          </Beat>
        </Chapter>

        <Chapter tall={TOLD.length * 72} still="evening">
          {TOLD.map((call, n) => (
            <Call key={n} call={call} n={n} />
          ))}
        </Chapter>

        <Chapter tall={380} still="morning">
          <Beat from={4.16} to={5.7} className="side">
            <Words as="h2" text={`Morning. ${NUMBERS[tally.confirmed]} doors open.`} />
            <p className="late">
              {NUMBERS[tally.held]} are on hold for a person, and{' '}
              {NUMBERS[tally.open].toLowerCase()} slot is still free. Every one of these choices
              came with a one-line reason.
            </p>
          </Beat>
        </Chapter>

        <div className="floor">
          <section id="how">
            <h2>The AI reads. Rules decide.</h2>
            <div className="split">
              <div>
                <p>
                  A language model turns what people say, in Hindi, English or both, into a few
                  plain facts: what is broken, what is near the house, which times would do. That is
                  all it does.
                </p>
                <p>
                  Everything after that is ordinary code. So the same evening always gives the same
                  schedule, and PostgreSQL itself refuses to put two visits in one slot.
                </p>
                <p>
                  Three agents share the work in one LangGraph flow. It pauses for every reply, and
                  it pauses again whenever a person has to decide.
                </p>
              </div>
              <a className="plan" href="./flow.pdf">
                <img
                  src="./flow.webp"
                  alt="Flow diagram: the calling, detail and decision agents, and where the call waits"
                  width="1587"
                  height="1122"
                  loading="lazy"
                />
                <span>Open the flow diagram</span>
              </a>
            </div>
          </section>

          <section id="cases">
            <h2>Eight ways a call goes wrong</h2>
            <dl>
              {CASES.map(([does, then]) => (
                <div key={does}>
                  <dt>{does}</dt>
                  <dd>{then}</dd>
                </div>
              ))}
            </dl>
            <p>
              <a href={`${CODE}/blob/main/docs/test-cases.md`}>
                Read all eight calls, word for word
              </a>
            </p>
          </section>

          <section id="tested">
            <h2>What it gets right, and what it doesn’t</h2>
            <div className="found">
              <p>
                <b>51 of 56</b> replies read fully right, by a small open model (Gemma 4 E2B) on a
                laptop-sized machine. They were never used to write the prompt. The first run got
                47. The misses led to a rule that reads exact hours and days itself.
              </p>
              <p>
                <b>23 of 24</b> questions handled right: 16 of 16 that the price list answers, and 7
                of 8 that it doesn’t. The miss was “Why was my last bill wrong?”, which got an
                answer about how bills are sent.
              </p>
              <p>
                <b>1 of 20</b> people got the slot when all 20 tried to book it at the same moment.
                The other 19 left nothing behind.
              </p>
            </div>
            <p>
              Twice, the model missed that something sounded dangerous. That is why danger is a
              fixed rule that goes first, and why the list of words it knows leans towards false
              alarms. The people here are made up, and the calls are simulated in text and browser
              speech, not over a real phone line.
            </p>
          </section>

          <section id="run">
            <h2>Take a call yourself</h2>
            <div className="split">
              <div>
                <p>
                  Run it on your laptop, open the desk, and play a customer. Press keys, type, or
                  talk to it. You need Docker and a model key; a free Gemini key works.
                </p>
                <p className="links">
                  <a href={DESK} className="go">
                    Open the desk
                  </a>
                  <a href={CODE}>Code on GitHub</a>
                  <a href="./integration.pdf">Integration design</a>
                </p>
              </div>
              <div className="code">
                <pre>{RUN}</pre>
                <Copy text={RUN} />
              </div>
            </div>
          </section>

          <footer>
            <p>
              Dastak (दस्तक) is Hindi for a knock on the door. Built by{' '}
              <a href="https://github.com/ojas12r">Ojas Raghav</a> as a two-day internship
              assignment.
            </p>
            <p>LangGraph, LangChain, PostgreSQL, MongoDB, FastAPI, React, Three.js</p>
          </footer>
        </div>
      </main>
    </div>
  );
}
