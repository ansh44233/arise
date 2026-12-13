/** Generated background music and effects; no audio files needed. */
export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private nodes: AudioScheduledSourceNode[] = [];

  start(): void {
    if (this.ctx) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.7;
    filter.connect(master);
    master.connect(ctx.destination);
    this.master = master;

    // A slow minor pad: A2, E3, A3, C4 with gentle detune.
    for (const [freq, gain] of [[110, 0.5], [164.81, 0.32], [220, 0.26], [261.63, 0.16]] as const) {
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = gain * 0.25;
        osc.connect(g).connect(filter);
        osc.start();
        this.nodes.push(osc);
      }
    }
    // Filter breathing.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    this.nodes.push(lfo);
  }

  setMuted(muted: boolean): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.16, t + 0.6);
  }

  /** Bright noise burst + low boom, for the Signal shattering. */
  shatter(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const len = ctx.sampleRate * 1.6;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const ng = ctx.createGain();
    ng.gain.value = 1.4;
    noise.connect(hp).connect(ng).connect(this.master);
    noise.start(t);

    const boom = ctx.createOscillator();
    boom.frequency.setValueAtTime(90, t);
    boom.frequency.exponentialRampToValueAtTime(30, t + 1.5);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(2.2, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    boom.connect(bg).connect(this.master);
    boom.start(t);
    boom.stop(t + 2);
  }

  /** Soft bell, for picking a class. */
  chime(freq = 880): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    for (const mult of [1, 2.01, 3.02]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9 / mult, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 2.3);
    }
  }

  stop(): void {
    for (const n of this.nodes) { try { n.stop(); } catch { /* already stopped */ } }
    this.nodes = [];
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.master = null;
  }
}
