/** Joins the page to the scene: scroll in, words and labels out. */
import Lenis from 'lenis';
import { hangUp, play } from './recording.ts';
import { World } from '../world/World.ts';
import { chapterTime, clamp, step } from '../world/timeline.ts';

export type Pressed = (key: string) => void;

export async function walk(
  root: HTMLElement,
  onKey: Pressed,
  onReady: (actions: { press: Pressed; pickUp: () => void }) => void,
): Promise<() => void> {
  const page = document.documentElement;
  const one = (name: string) => root.querySelector<HTMLElement>(name)!;
  const chapters = [...root.querySelectorAll<HTMLElement>('[data-chapter]')];
  const beats = [...root.querySelectorAll<HTMLElement>('[data-from]')].map((el) => ({
    el,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    shown: false,
  }));
  const load = one('[data-load]');
  const shade = one('.shade');
  const answer = one('[data-answer]');
  const floors = [...root.querySelectorAll<HTMLElement>('[data-floor]')];

  const world = new World({
    canvas: root.querySelector('canvas')!,
    onLoad: (part) => load.style.setProperty('--part', part.toFixed(3)),
    onKey,
    onPickUp: () => pickUp(),
    onFrame({ time, dawn, close }) {
      shade.style.opacity = close.toFixed(3);
      page.classList.toggle('day', dawn > 0.5);
      page.classList.toggle('named', time > 0.8);
      page.classList.toggle('landed', time > 5.5);
      if (time > 1.8) hangUp();
      const wide = time > 2.2 && time < 6;
      page.classList.toggle('wide', wide);
      for (const b of beats) {
        const now = time > b.from && time <= b.to;
        if (now !== b.shown) {
          b.shown = now;
          b.el.classList.toggle('on', now);
          b.el.inert = !now;
        }
        if (!now) continue;
        const k = clamp((time - b.from) / (b.to - b.from));
        b.el.style.setProperty('--in', b.from < 0 ? '1' : step(0, 0.24, k).toFixed(3));
        b.el.style.setProperty('--out', step(0.9, 1, k).toFixed(3));
      }
      if (time < 0.7) {
        const { x, y } = world.phoneOnScreen();
        answer.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      }
      if (wide)
        floors.forEach((f) => {
          const { x, y } = world.floorOnScreen(Number(f.dataset.floor));
          f.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        });
    },
  });
  await world.ready();
  if (import.meta.env.DEV) Object.assign(window, { world });
  page.classList.add('live');
  beats.forEach((b) => (b.el.inert = !b.shown));

  const lenis = new Lenis({ lerp: 0.1, anchors: true });
  let tops: number[] = [];
  const scroll = () => world.seek(chapterTime(tops, scrollY));
  const measure = () => {
    tops = chapters.map((c) => c.offsetTop);
    const end = one('.floor');
    tops.push(end.offsetTop - innerHeight, end.offsetTop); // the last chapter is the plain page sliding over
    scroll();
  };
  let frame = requestAnimationFrame(function run(now) {
    lenis.raf(now);
    frame = requestAnimationFrame(run);
  });
  const watch = new ResizeObserver(measure);
  watch.observe(document.body);
  addEventListener('scroll', scroll, { passive: true });
  measure();
  const pickUp = () => {
    play('hello');
    lenis.scrollTo(tops[1] + (tops[2] - tops[1]) * 0.12, { duration: 2.2 });
  };
  onReady({
    press: (key) => world.press(key, key === '1' ? 'on' : 'off'),
    pickUp,
  });

  return () => {
    hangUp();
    cancelAnimationFrame(frame);
    watch.disconnect();
    removeEventListener('scroll', scroll);
    lenis.destroy();
    world.dispose();
    page.classList.remove('live', 'day', 'named', 'landed', 'wide');
  };
}
