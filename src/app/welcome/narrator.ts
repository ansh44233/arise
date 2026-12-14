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

  /** Speak a free line (class voice lines). Resolves when done or stopped. */
  async speak(text: string): Promise<void> {
    this.stop();
    if (this.muted) return;
    await this.speakTts(text, {});
  }

  /**
   * Narrate one story scene line by line and report progress so the text can follow the voice.
   * onLine(i) fires the moment line i starts sounding; onChar(i, n) says n characters of line i have been spoken.
   * Recorded files (/story/vo-<scene>.mp3) are followed by playback time; without sound it runs on a reading pace.
   */
  async narrate(lines: readonly string[], scene: number, onLine: (i: number) => void, onChar: (i: number, n: number) => void): Promise<void> {
    this.stop();
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    if (this.recorded && !this.muted) {
      await this.followFile(`/story/vo-${scene + 1}.mp3`, lines, onLine, onChar);
      return;
    }
    for (let i = 0; i < lines.length && !cancelled; i++) {
      onLine(i);
      const canSpeak = !this.muted && typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.getVoices().length > 0;
      // If the voice cannot start (no voices, blocked, error), the words still follow a reading pace.
      const spoke = canSpeak ? await this.speakTts(lines[i], { onChar: n => onChar(i, n) }) : false;
      if (!spoke && !cancelled) await this.paced(lines[i], n => onChar(i, n));
      onChar(i, lines[i].length);
      if (!cancelled) await this.pause(380);
      this.cancelCurrent = cancel;
    }
  }

  stop(): void {
    this.cancelCurrent?.();
    this.cancelCurrent = null;
  }

  private pause(ms: number): Promise<void> {
    return new Promise(resolve => {
      const t = setTimeout(resolve, ms);
      this.cancelCurrent = () => { clearTimeout(t); resolve(); };
    });
  }

  /** Reading pace used when there is no voice: about 15 characters a second. */
  private paced(text: string, onChar: (n: number) => void): Promise<void> {
    return new Promise(resolve => {
      const t0 = performance.now();
      const total = 400 + text.length * 66;
      let raf = 0;
      const tick = () => {
        const ms = performance.now() - t0;
        onChar(Math.min(text.length, Math.floor(ms / 66)));
        if (ms >= total) { resolve(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      this.cancelCurrent = () => { cancelAnimationFrame(raf); resolve(); };
    });
  }

  private followFile(src: string, lines: readonly string[], onLine: (i: number) => void, onChar: (i: number, n: number) => void): Promise<void> {
    return new Promise(resolve => {
      const audio = new Audio(src);
      this.audio = audio;
      const sizes = lines.map(l => l.length + 12); // a little time for the pause after each line
      const total = sizes.reduce((a, b) => a + b, 0);
      let raf = 0, current = -1;
      const tick = () => {
        if (audio.duration > 0) {
          let pos = (audio.currentTime / audio.duration) * total;
          let i = 0;
          while (i < lines.length - 1 && pos > sizes[i]) { pos -= sizes[i]; i++; }
          if (i !== current) { current = i; onLine(i); }
          onChar(i, Math.min(lines[i].length, Math.floor(pos)));
        }
        raf = requestAnimationFrame(tick);
      };
      const done = () => { cancelAnimationFrame(raf); audio.pause(); lines.forEach((l, i) => onChar(i, l.length)); resolve(); };
      this.cancelCurrent = done;
      audio.onended = done;
      audio.onerror = done;
      audio.play().then(() => { raf = requestAnimationFrame(tick); }).catch(done);
    });
  }

  /** Resolves true once the line was spoken, false if the voice never started. */
  private speakTts(text: string, opts: { onChar?: (n: number) => void }): Promise<boolean> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve(false);
    return new Promise(resolve => {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = 0.9;
      u.pitch = 0.8;
      u.volume = 1;
      let finished = false, raf = 0, startedAt = 0, gotBoundary = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(safety);
        clearTimeout(noStart);
        cancelAnimationFrame(raf);
        resolve(startedAt > 0);
      };
      // Some voices (Google's online ones) never report words, so estimate from time until they do.
      const estimate = () => {
        if (!gotBoundary && startedAt) opts.onChar?.(Math.min(text.length, Math.floor((performance.now() - startedAt) / 72)));
        raf = requestAnimationFrame(estimate);
      };
      u.onstart = () => { startedAt = performance.now(); clearTimeout(noStart); raf = requestAnimationFrame(estimate); };
      // A voice that has not started after 1.5 s is not coming; stop waiting so the text does not stall.
      const noStart = setTimeout(() => { if (!startedAt) { synth.cancel(); finish(); } }, 1500);
      u.onboundary = e => {
        if (e.name && e.name !== 'word') return;
        gotBoundary = true;
        const end = text.indexOf(' ', e.charIndex);
        opts.onChar?.(end === -1 ? text.length : end);
      };
      // Some browsers never fire onend; never let the story hang on that.
      const safety = setTimeout(finish, 2500 + text.length * 110);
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
