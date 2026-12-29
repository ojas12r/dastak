/** The agent's own lines, recorded. A line starts only after a click, and only one plays at a time. */
const NAMES: Record<string, string> = { '*': 'star', '#': 'hash' };
let line: HTMLAudioElement | null = null;

export function hangUp() {
  line?.pause();
  line = null;
}
export function play(name: string) {
  hangUp();
  line = new Audio(`./voice/${NAMES[name] ?? name}.mp3`);
  line.play().catch(() => {}); // The words are on the page, so silence loses nothing
}
