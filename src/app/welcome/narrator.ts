/**
 * Voice narration. Uses recorded files at /story/vo-<n>.mp3 when present
 * (drop them into public/story/), otherwise the browser's built-in speech voice.
 */
export class Narrator {
  private audio: HTMLAudioElement | null = null;
  private muted = false;
  private recorded: boolean | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private cancelCurrent: (() => void) | null = null;

  async init(): Promise<void> {
    try {
      const res = await fetch('/story/vo-1.mp3', { method: 'HEAD' });
      this.recorded = res.ok && (res.headers.get('content-type') || '').startsWith('audio');
    } catch {
      this.recorded = false;
    }
    if (!this.recorded) this.voice = await pickVoice();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }

  /** Speak scene `index` (0-based) or a free line. Resolves when done, stopped, or after a safety timeout. */
  speak(text: string, index?: number): Promise<void> {
    this.stop();
    if (this.muted) return Promise.resolve();
    if (this.recorded && index !== undefined) return this.playFile(`/story/vo-${index + 1}.mp3`);
    return this.speakTts(text);
  }

  stop(): void {
    this.cancelCurrent?.();
    this.cancelCurrent = null;
  }

  private playFile(src: string): Promise<void> {
    return new Promise(resolve => {
      const audio = new Audio(src);
      this.audio = audio;
      const done = () => { audio.pause(); resolve(); };
      this.cancelCurrent = done;
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
  }

  private speakTts(text: string): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve();
    return new Promise(resolve => {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = 0.88;
      u.pitch = 0.78;
      u.volume = 1;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(safety);
        resolve();
      };
      // Some browsers never fire onend; never let the story hang on that.
      const safety = setTimeout(finish, 3000 + text.length * 90);
      u.onend = finish;
      u.onerror = finish;
      this.cancelCurrent = () => { synth.cancel(); finish(); };
      synth.cancel();
      synth.speak(u);
    });
  }
}

const PREFERRED = [
  'Google UK English Male',
  'Microsoft Ryan Online (Natural) - English (United Kingdom)',
  'Microsoft Guy Online (Natural) - English (United States)',
  'Daniel',
  'Arthur',
  'Microsoft George - English (United Kingdom)',
  'Google US English',
];

function pickVoice(): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve(null);
  const choose = () => {
    const voices = window.speechSynthesis.getVoices();
    for (const name of PREFERRED) {
      const v = voices.find(x => x.name === name);
      if (v) return v;
    }
    return voices.find(v => v.lang === 'en-GB') || voices.find(v => v.lang.startsWith('en')) || null;
  };
  const now = choose();
  if (now || window.speechSynthesis.getVoices().length > 0) return Promise.resolve(now);
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(choose()), 1500);
    window.speechSynthesis.onvoiceschanged = () => { clearTimeout(t); resolve(choose()); };
  });
}
