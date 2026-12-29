/** The browser's own voice and ears. Both are optional: typing always works. */

export function speak(text: string, language: 'en' | 'hi') {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const line = new SpeechSynthesisUtterance(text);
  line.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
  line.voice =
    speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === line.lang) ?? null;
  speechSynthesis.speak(line);
}

export const hush = () => 'speechSynthesis' in window && speechSynthesis.cancel();

type Ear = {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start: () => void;
  stop: () => void;
};
const Ear = (): (new () => Ear) | undefined => {
  const w = window as unknown as Record<string, new () => Ear>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canListen = () => typeof window !== 'undefined' && Boolean(Ear());

/** Writes what it hears into the text box, so it can be corrected before it is sent. */
export function listen(
  language: 'en' | 'hi',
  heard: (text: string) => void,
  done: (problem?: string) => void,
): () => void {
  const ear = new (Ear()!)();
  ear.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
  ear.interimResults = true;
  ear.onresult = (e) => heard(Array.from(e.results, (r) => r[0].transcript).join(' '));
  ear.onerror = (e) =>
    done(
      e.error === 'not-allowed'
        ? 'The browser blocked the microphone. Allow it for this page, or type instead.'
        : e.error === 'no-speech'
          ? 'Nothing was heard. Try again, or type instead.'
          : 'The microphone stopped working. Type instead.',
    );
  ear.onend = () => done();
  ear.start();
  return () => ear.stop();
}
