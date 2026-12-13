'use client';

/**
 * Arise sound effects, made live with Web Audio: no files to download, no licences.
 * Bell and marimba tones (FM synthesis) through a small generated reverb, tuned to D major
 * so every sound fits with the others. Volume and per-sound switches live in localStorage.
 */

export type SoundName =
  | 'message' | 'mention' | 'dm' | 'friendRequest' | 'friendAccepted' | 'notification'
  | 'callIncoming' | 'callOutgoing' | 'callConnect' | 'callEnd'
  | 'voiceJoin' | 'voiceLeave' | 'userJoin' | 'userLeave'
  | 'mute' | 'unmute' | 'deafen' | 'undeafen' | 'streamStart' | 'streamStop' | 'error' | 'levelUp';

export const SOUND_GROUPS: { label: string; sounds: { id: SoundName; label: string }[] }[] = [
  { label: 'Messages', sounds: [
    { id: 'message', label: 'New message' },
    { id: 'dm', label: 'Direct message' },
    { id: 'mention', label: 'Someone mentions you' },
  ] },
  { label: 'Friends', sounds: [
    { id: 'friendRequest', label: 'Friend request' },
    { id: 'friendAccepted', label: 'Request accepted' },
    { id: 'notification', label: 'Other notifications' },
  ] },
  { label: 'Calls', sounds: [
    { id: 'callIncoming', label: 'Incoming call' },
    { id: 'callOutgoing', label: 'Calling someone' },
    { id: 'callConnect', label: 'Call connected' },
    { id: 'callEnd', label: 'Call ended' },
  ] },
  { label: 'Voice', sounds: [
    { id: 'voiceJoin', label: 'You join voice' },
    { id: 'voiceLeave', label: 'You leave voice' },
    { id: 'userJoin', label: 'Someone joins' },
    { id: 'userLeave', label: 'Someone leaves' },
    { id: 'mute', label: 'Mute and unmute' },
    { id: 'deafen', label: 'Deafen and undeafen' },
    { id: 'streamStart', label: 'Go Live' },
  ] },
  { label: 'Veyra', sounds: [{ id: 'levelUp', label: 'Level up' }] },
];

// unmute/undeafen/streamStop/error follow their partner switch.
const SWITCH_OF: Partial<Record<SoundName, SoundName>> = { unmute: 'mute', undeafen: 'deafen', streamStop: 'streamStart' };

interface Prefs { volume: number; off: Partial<Record<SoundName, boolean>> }
const KEY = 'arise.sounds';

export function readSoundPrefs(): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { volume: typeof v.volume === 'number' ? Math.min(1, Math.max(0, v.volume)) : 0.7, off: v.off && typeof v.off === 'object' ? v.off : {} };
  } catch {
    return { volume: 0.7, off: {} };
  }
}
export function saveSoundPrefs(p: Prefs) {
  localStorage.setItem(KEY, JSON.stringify(p));
  if (master && ctx) master.gain.setTargetAtTime(p.volume, ctx.currentTime, 0.02);
}

// ── Engine ─────────────────────────────────────────────
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let dry: GainNode | null = null;
let wet: GainNode | null = null;

function engine(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = readSoundPrefs().volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp).connect(ctx.destination);
    dry = ctx.createGain(); dry.gain.value = 0.9; dry.connect(master);
    // Small hall: two seconds of decaying stereo noise.
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200;
    wet = ctx.createGain(); wet.gain.value = 0.22;
    wet.connect(tone).connect(conv).connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Call once from any click so browsers allow sound later. */
export function unlockSounds() { engine(); }

const NOTE: Record<string, number> = {};
(() => {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let o = 2; o <= 8; o++) names.forEach((n, i) => { NOTE[`${n}${o}`] = 440 * Math.pow(2, (o * 12 + i - 57) / 12); });
})();

interface Tone {
  note: string | number;
  at?: number;          // seconds from now
  dur?: number;         // seconds
  gain?: number;
  ratio?: number;       // FM modulator ratio: 1 warm, 3.5 bell, 7 glassy
  index?: number;       // FM depth
  type?: OscillatorType;
  glide?: string | number; // pitch to slide to
  pan?: number;
  reverb?: number;      // 0..1 send
  attack?: number;
}

function tone(t: Tone) {
  const c = engine(); if (!c || !dry || !wet) return;
  const start = c.currentTime + 0.01 + (t.at || 0);
  const dur = t.dur ?? 0.5;
  const f = typeof t.note === 'number' ? t.note : NOTE[t.note];
  const peak = (t.gain ?? 0.25);
  const attack = t.attack ?? 0.006;

  const car = c.createOscillator(); car.type = t.type || 'sine'; car.frequency.setValueAtTime(f, start);
  if (t.glide !== undefined) {
    const g = typeof t.glide === 'number' ? t.glide : NOTE[t.glide];
    car.frequency.exponentialRampToValueAtTime(g, start + dur * 0.6);
  }
  const amp = c.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(peak, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  if (t.ratio) {
    const mod = c.createOscillator(); mod.frequency.setValueAtTime(f * t.ratio, start);
    const depth = c.createGain();
    depth.gain.setValueAtTime(f * (t.index ?? 2), start);
    depth.gain.exponentialRampToValueAtTime(f * 0.01, start + dur * 0.7);
    mod.connect(depth).connect(car.frequency);
    mod.start(start); mod.stop(start + dur + 0.05);
  }

  const pan = c.createStereoPanner(); pan.pan.value = t.pan ?? 0;
  car.connect(amp).connect(pan);
  pan.connect(dry);
  const send = c.createGain(); send.gain.value = t.reverb ?? 0.5; pan.connect(send).connect(wet);
  car.start(start); car.stop(start + dur + 0.05);
}

/** Soft filtered noise puff, for whooshes. */
function air(at: number, dur: number, from: number, to: number, gain = 0.08) {
  const c = engine(); if (!c || !dry || !wet) return;
  const start = c.currentTime + 0.01 + at;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(from, start); bp.frequency.exponentialRampToValueAtTime(to, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(gain, start + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(bp).connect(g); g.connect(dry); g.connect(wet);
  src.start(start); src.stop(start + dur);
}

const marimba = (note: string, at = 0, gain = 0.22, pan = 0) => tone({ note, at, dur: 0.45, gain, ratio: 1, index: 1.2, pan, reverb: 0.35 });
const bell = (note: string, at = 0, gain = 0.16, dur = 1.1, pan = 0) => tone({ note, at, dur, gain, ratio: 3.5, index: 1.6, pan, reverb: 0.7 });
const glass = (note: string, at = 0, gain = 0.07, pan = 0) => tone({ note, at, dur: 0.9, gain, ratio: 7, index: 0.8, pan, reverb: 0.9 });

const SOUNDS: Record<SoundName, () => void> = {
  message: () => { marimba('A5', 0, 0.18, -0.1); marimba('D6', 0.075, 0.16, 0.1); },
  dm: () => { marimba('F#5', 0, 0.18); marimba('A5', 0.07, 0.16); marimba('D6', 0.14, 0.15); },
  mention: () => { bell('D6', 0, 0.15, 0.9, -0.2); bell('F#6', 0.08, 0.13, 0.9, 0.2); bell('A6', 0.16, 0.13, 1.2); glass('D7', 0.2, 0.05); },
  notification: () => { bell('A5', 0, 0.14, 1.0); glass('E7', 0.03, 0.04); },
  friendRequest: () => {
    ['D5', 'F#5', 'A5', 'D6'].forEach((n, i) => marimba(n, i * 0.07, 0.17, -0.3 + i * 0.2));
    glass('A6', 0.3, 0.06); glass('D7', 0.36, 0.05);
  },
  friendAccepted: () => {
    ['D5', 'A5', 'D6', 'F#6'].forEach((n, i) => bell(n, i * 0.035, 0.11, 1.5, -0.3 + i * 0.2));
    air(0, 0.5, 800, 5000, 0.03);
  },
  callIncoming: () => {
    // A short melody; the loop repeats it every 2.6 s.
    bell('D6', 0, 0.16, 0.7, -0.2); bell('A5', 0.18, 0.14, 0.7, 0.2);
    bell('F#6', 0.36, 0.15, 0.7, -0.1); bell('A6', 0.54, 0.15, 1.3, 0.1);
    glass('D7', 0.6, 0.05);
  },
  callOutgoing: () => { tone({ note: 'A4', dur: 0.9, gain: 0.08, ratio: 1, index: 0.4, reverb: 0.4 }); tone({ note: 'D5', at: 0, dur: 0.9, gain: 0.06, ratio: 1, index: 0.3, reverb: 0.4 }); },
  callConnect: () => { air(0, 0.35, 600, 4000, 0.05); marimba('A5', 0.05, 0.16); marimba('D6', 0.13, 0.17); bell('A6', 0.2, 0.08, 0.8); },
  callEnd: () => { marimba('D6', 0, 0.16); marimba('A5', 0.09, 0.15); marimba('D5', 0.18, 0.16); },
  voiceJoin: () => { tone({ note: 'D5', glide: 'A5', dur: 0.32, gain: 0.16, ratio: 1, index: 0.6, reverb: 0.4 }); marimba('D6', 0.12, 0.12); },
  voiceLeave: () => { tone({ note: 'A5', glide: 'D5', dur: 0.32, gain: 0.15, ratio: 1, index: 0.6, reverb: 0.4 }); marimba('D5', 0.12, 0.1); },
  userJoin: () => { tone({ note: 'F#5', glide: 'A5', dur: 0.22, gain: 0.11, ratio: 1, index: 0.5, reverb: 0.3 }); },
  userLeave: () => { tone({ note: 'A5', glide: 'E5', dur: 0.22, gain: 0.1, ratio: 1, index: 0.5, reverb: 0.3 }); },
  mute: () => { tone({ note: 'A4', dur: 0.12, gain: 0.14, ratio: 2, index: 0.6, reverb: 0.15 }); tone({ note: 'D4', at: 0.06, dur: 0.14, gain: 0.12, ratio: 2, index: 0.6, reverb: 0.15 }); },
  unmute: () => { tone({ note: 'D5', dur: 0.12, gain: 0.13, ratio: 2, index: 0.6, reverb: 0.15 }); tone({ note: 'A5', at: 0.06, dur: 0.14, gain: 0.12, ratio: 2, index: 0.6, reverb: 0.15 }); },
  deafen: () => { tone({ note: 'F#4', dur: 0.16, gain: 0.14, ratio: 1, index: 1, reverb: 0.2 }); tone({ note: 'D4', at: 0.08, dur: 0.2, gain: 0.13, ratio: 1, index: 1, reverb: 0.2 }); },
  undeafen: () => { tone({ note: 'D5', dur: 0.16, gain: 0.13, ratio: 1, index: 1, reverb: 0.2 }); tone({ note: 'F#5', at: 0.08, dur: 0.2, gain: 0.12, ratio: 1, index: 1, reverb: 0.2 }); },
  streamStart: () => { air(0, 0.6, 400, 7000, 0.06); ['D5', 'A5', 'D6'].forEach((n, i) => bell(n, 0.1 + i * 0.06, 0.1, 1.0)); },
  streamStop: () => { air(0, 0.45, 5000, 500, 0.05); marimba('A5', 0.05, 0.12); marimba('D5', 0.14, 0.12); },
  error: () => { tone({ note: 'D#4', dur: 0.14, gain: 0.12, type: 'triangle', reverb: 0.1 }); tone({ note: 'D4', at: 0.13, dur: 0.2, gain: 0.12, type: 'triangle', reverb: 0.1 }); },
  levelUp: () => {
    ['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'].forEach((n, i) => bell(n, i * 0.06, 0.1, 1.4, -0.4 + i * 0.16));
    air(0, 0.9, 500, 8000, 0.05); glass('D7', 0.4, 0.06); glass('A7', 0.5, 0.04);
  },
};

const lastPlayed = new Map<SoundName, number>();

/** Plays a sound unless it is switched off. Repeats within 120 ms are dropped so bursts do not stack. */
export function playSound(name: SoundName, opts: { force?: boolean } = {}) {
  if (typeof window === 'undefined') return;
  const prefs = readSoundPrefs();
  if (!opts.force && (prefs.volume <= 0 || prefs.off[SWITCH_OF[name] || name])) return;
  const now = performance.now();
  if (!opts.force && now - (lastPlayed.get(name) || 0) < 120) return;
  lastPlayed.set(name, now);
  try { SOUNDS[name](); } catch { /* audio not available */ }
}

const loops = new Map<SoundName, ReturnType<typeof setInterval>>();

/** Repeats a sound (ringing) until stopLoop. */
export function startLoop(name: 'callIncoming' | 'callOutgoing') {
  stopLoop(name);
  playSound(name);
  loops.set(name, setInterval(() => playSound(name), name === 'callIncoming' ? 2600 : 3000));
}
export function stopLoop(name?: 'callIncoming' | 'callOutgoing') {
  for (const [k, id] of loops) {
    if (!name || k === name) { clearInterval(id); loops.delete(k); }
  }
}
