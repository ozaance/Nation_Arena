import type { Game } from '../game/game';

/** Ambiance sonore 100 % synthétisée (aucun fichier audio sous licence). */
export class StadiumAudio {
  ctx?: AudioContext; private master?: GainNode; private crowd?: GainNode; private chant?: GainNode; volume = 0.8; private excite = 0.2;
  constructor(private game: Game) {
    const b = game.bus;
    b.on('whistle', ({ kind }) => this.whistle(kind === 'end' ? 3 : 1));
    b.on('goal', () => { this.excite = 1; this.horn(); });
    b.on('shot', () => { this.kick(); this.excite = Math.max(this.excite, 0.6); });
    b.on('pass', () => this.kick(0.35)); b.on('save', () => { this.kick(0.8); this.excite = Math.max(this.excite, 0.7); });
    b.on('penalty', ({ scored }) => { if (scored) this.excite = 0.9; });
    b.on('champion', () => { this.excite = 1; this.horn(); });
  }
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext()); this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = last * 6 + (Math.random() * 2 - 1) * 0.15; }
    const mk = (freq: number, q: number, gain: number) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(this.master!); src.start(); return g;
    };
    this.crowd = mk(600, 0.5, 0.35); this.chant = mk(320, 2, 0.0);
  }
  setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = v; }
  update(dt: number) {
    if (!this.ctx || !this.crowd) return; this.excite = Math.max(0.2, this.excite - dt * 0.15);
    const t = this.ctx.currentTime; this.crowd.gain.setTargetAtTime(0.25 + this.excite * 0.9, t, 0.3);
    this.chant!.gain.setTargetAtTime((0.5 + 0.5 * Math.sin(t * 2.4)) * 0.25 * (this.game.phase === 'match' ? 1 : 0.4), t, 0.2);
  }
  private whistle(n: number) {
    const ctx = this.ctx; if (!ctx) return;
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + i * 0.45, len = i === n - 1 && n > 1 ? 0.9 : 0.35;
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
      o.frequency.value = 2900; lfo.frequency.value = 38; lg.gain.value = 120; lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.setValueAtTime(0.18, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.05);
      o.connect(g).connect(this.master!); o.start(t); lfo.start(t); o.stop(t + len + 0.1); lfo.stop(t + len + 0.1);
    }
  }
  private kick(v = 1) {
    const ctx = this.ctx; if (!ctx) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.2);
  }
  private horn() {
    const ctx = this.ctx; if (!ctx) return; const t = ctx.currentTime;
    for (const f of [233, 294, 349]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 1.4); o.connect(g).connect(this.master!); o.start(t); o.stop(t + 1.5); }
  }
}
