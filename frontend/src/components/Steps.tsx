const AGENTS = [
  { name: 'Calling agent', steps: ['dial', 'listen', 'menu'] },
  { name: 'Detail agent', steps: ['read_reply', 'answer', 'detail'] },
  { name: 'Decision agent', steps: ['decide', 'hang_up'] },
  { name: 'A person', steps: ['ask_a_person'] },
];
const NAMES: Record<string, string> = {
  dial: 'Dial',
  listen: 'Listen',
  menu: 'Menu',
  read_reply: 'Read reply',
  answer: 'Answer',
  detail: 'Ask details',
  decide: 'Decide',
  hang_up: 'Hang up',
  ask_a_person: 'Settle',
};

/** The LangGraph steps. The ones that the last reply went through are lit, in order. */
export function Steps({ path }: { path: string[] }) {
  return (
    <div className="steps">
      {AGENTS.map((agent) => (
        <div
          key={agent.name}
          className={agent.steps.some((s) => path.includes(s)) ? 'agent on' : 'agent'}
        >
          <h3>{agent.name}</h3>
          <ol>
            {agent.steps.map((s) => (
              <li key={s} className={path.includes(s) ? 'on' : ''}>
                {NAMES[s]}
                {path.includes(s) && <span className="sr"> (used just now)</span>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
