import lines from '../data/lines.json';

/** What Dastak answers to each key. These are the agent's own lines, exported by the backend. */
export const ANSWERS: Record<string, string> = {
  '1': `${lines.pressed_1} ${lines.ask_problem}`,
  '2': lines.cancelled,
  '3': `${lines.pressed_3} ${lines.ask_when}`,
};
export const wrong = (key: string) => `${lines.wrong_key.replace('7', key)} ${lines.menu}`;
export const GREETING = lines.hello;
export const MENU = lines.menu;
