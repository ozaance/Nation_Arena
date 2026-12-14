/**
 * NATIONS ARENA — pilote de la voix locale du commentateur (Piper TTS), utilisé par le serveur Vite (route /__voice).
 *
 * - un seul processus Piper, gardé ouvert (le chargement du modèle prend ~2 s) ;
 * - une phrase synthétisée à la fois ; les phrases du direct passent avant le préchargement ;
 * - phrases identiques demandées en même temps : une seule synthèse ;
 * - cache en mémoire de taille limitée (nombre de phrases et octets) ;
 * - plantage ou blocage : le processus est relancé ; après 3 échecs en 1 min, la voix se coupe 1 min (mode silencieux).
 */

export interface VoiceProc { write(line: string): void; onLine(cb: (l: string) => void): void; onExit(cb: () => void): void; kill(): void }
export interface VoiceEngineOpts { maxEntries: number; maxBytes: number; timeoutMs: number; now: () => number }

type Job = { text: string; pre: boolean; res: (b: Buffer) => void; rej: (e: Error) => void };

export class VoiceEngine {
  status: 'off' | 'starting' | 'ready' | 'failed' = 'off';
  readonly stats = { synth: 0, hits: 0, errors: 0, restarts: 0, synthMs: 0, maxMs: 0 };
  private proc: VoiceProc | null = null;
  private cache = new Map<string, Buffer>(); private bytes = 0;
  private live: Job[] = []; private pre: Job[] = [];
  private inflight = new Map<string, Promise<Buffer>>();
  private current: (Job & { id: number; timer: ReturnType<typeof setTimeout> }) | null = null;
  private nextId = 1; private failures: number[] = []; private failedUntil = 0;
  private opts: VoiceEngineOpts;

  constructor(private spawnProc: () => VoiceProc | null, opts: Partial<VoiceEngineOpts> = {}) {
    this.opts = { maxEntries: 200, maxBytes: 24 * 1024 * 1024, timeoutMs: 10000, now: Date.now, ...opts };
  }

  /** Texte normalisé utilisé comme clé du cache. */
  static key(text: string) { return text.replace(/\s+/g, ' ').trim().slice(0, 280); }

  get cacheSize() { return { entries: this.cache.size, bytes: this.bytes }; }

  synth(text: string, pre = false): Promise<Buffer> {
    const k = VoiceEngine.key(text);
    if (!k) return Promise.reject(new Error('texte vide'));
    const hit = this.cache.get(k);
    if (hit) { this.cache.delete(k); this.cache.set(k, hit); this.stats.hits++; return Promise.resolve(hit); }
    const running = this.inflight.get(k);
    if (running) {
      // une phrase du direct déjà en attente de préchargement passe devant
      if (!pre) { const i = this.pre.findIndex((j) => j.text === k); if (i >= 0) this.live.push(...this.pre.splice(i, 1)); }
      return running;
    }
    if (this.opts.now() < this.failedUntil) return Promise.reject(new Error('voix en pause après des erreurs'));
    const p = new Promise<Buffer>((res, rej) => (pre ? this.pre : this.live).push({ text: k, pre, res, rej }));
    this.inflight.set(k, p);
    const clear = () => this.inflight.delete(k);
    p.then(clear, clear);
    this.ensure(); this.pump();
    return p;
  }

  stop() { this.proc?.kill(); this.proc = null; this.status = 'off'; }

  private ensure() {
    if (this.proc) return;
    const proc = this.spawnProc();
    if (!proc) { this.fail(new Error('voix non installée'), true); return; }
    this.proc = proc; this.status = 'starting';
    proc.onLine((l) => this.onLine(proc, l));
    proc.onExit(() => { if (this.proc !== proc) return; this.proc = null; this.status = 'off'; this.crash(new Error('processus de voix arrêté')); });
  }

  private onLine(proc: VoiceProc, line: string) {
    if (this.proc !== proc) return;
    let m: { ready?: string; id?: number; wav?: string; err?: string; ms?: number };
    try { m = JSON.parse(line); } catch { return; }
    if (m.ready) { this.status = 'ready'; this.pump(); return; }
    const c = this.current; if (!c || m.id !== c.id) return;
    clearTimeout(c.timer); this.current = null;
    if (m.wav) {
      const buf = Buffer.from(m.wav, 'base64'); this.stats.synth++; this.stats.synthMs += m.ms ?? 0; this.stats.maxMs = Math.max(this.stats.maxMs, m.ms ?? 0); this.put(c.text, buf); c.res(buf);
    } else { this.stats.errors++; c.rej(new Error(m.err ?? 'erreur de synthèse')); }
    this.pump();
  }

  private pump() {
    if (this.current || this.status !== 'ready' || !this.proc) return;
    const j = this.live.shift() ?? this.pre.shift(); if (!j) return;
    const id = this.nextId++;
    const timer = setTimeout(() => { if (this.current?.id !== id) return; this.proc?.kill(); this.proc = null; this.status = 'off'; this.crash(new Error('synthèse trop longue')); }, this.opts.timeoutMs);
    this.current = { ...j, id, timer };
    this.proc.write(JSON.stringify({ id, t: j.text }) + '\n');
  }

  /** Processus perdu : la phrase en cours échoue, les autres attendent le redémarrage (sauf pause après échecs répétés). */
  private crash(e: Error) {
    this.stats.errors++; this.stats.restarts++;
    const c = this.current; this.current = null;
    if (c) { clearTimeout(c.timer); c.rej(e); }
    const now = this.opts.now(); this.failures = [...this.failures.filter((t) => now - t < 60000), now];
    if (this.failures.length >= 3) { this.fail(e, false); return; }
    if (this.live.length || this.pre.length) this.ensure();
  }

  private fail(e: Error, missing: boolean) {
    this.status = 'failed'; this.failedUntil = this.opts.now() + (missing ? 0 : 60000); this.failures = [];
    for (const j of [...this.live, ...this.pre]) j.rej(e);
    this.live = []; this.pre = [];
  }

  private put(k: string, buf: Buffer) {
    this.cache.set(k, buf); this.bytes += buf.length;
    for (const [ok, ob] of this.cache) {
      if (this.cache.size <= this.opts.maxEntries && this.bytes <= this.opts.maxBytes) break;
      this.cache.delete(ok); this.bytes -= ob.length;
    }
  }
}
