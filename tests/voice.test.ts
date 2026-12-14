import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VoiceEngine, type VoiceProc } from '../tools/voice/engine';

/** Faux processus Piper : on contrôle quand il est prêt et quand il répond. */
class FakeProc implements VoiceProc {
  sent: { id: number; t: string }[] = []; killed = false;
  private line?: (l: string) => void; private exit?: () => void;
  write(l: string) { this.sent.push(JSON.parse(l)); }
  onLine(cb: (l: string) => void) { this.line = cb; }
  onExit(cb: () => void) { this.exit = cb; }
  kill() { this.killed = true; }
  ready() { this.line!(JSON.stringify({ ready: 'A' })); }
  reply(i = this.sent.length - 1, bytes = 10) { const r = this.sent[i]; this.line!(JSON.stringify({ id: r.id, wav: Buffer.alloc(bytes, r.t.length).toString('base64') })); }
  fail(i = this.sent.length - 1) { this.line!(JSON.stringify({ id: this.sent[i].id, err: 'boom' })); }
  die() { this.exit!(); }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('VoiceEngine (voix Piper du commentateur)', () => {
  let procs: FakeProc[]; let t: number;
  const make = (o = {}) => new VoiceEngine(() => { const p = new FakeProc(); procs.push(p); return p; }, { now: () => t, ...o });
  beforeEach(() => { procs = []; t = 0; });
  afterEach(() => { vi.useRealTimers(); });

  it('attend que le modèle soit chargé, puis synthétise une phrase à la fois', async () => {
    const e = make(); const a = e.synth('But !'); const b = e.synth('Arrêt !');
    expect(procs[0].sent).toHaveLength(0);
    procs[0].ready(); expect(procs[0].sent.map((s) => s.t)).toEqual(['But !']);
    procs[0].reply(0); await expect(a).resolves.toBeInstanceOf(Buffer);
    expect(procs[0].sent.map((s) => s.t)).toEqual(['But !', 'Arrêt !']);
    procs[0].reply(1); await b;
  });

  it('dédoublonne les phrases identiques et sert le cache ensuite', async () => {
    const e = make(); procs.length = 0; const a = e.synth('But  pour le Sénégal !'); const b = e.synth('But pour le Sénégal !');
    procs[0].ready(); procs[0].reply();
    expect(await a).toBe(await b); expect(procs[0].sent).toHaveLength(1);
    await e.synth('But pour le Sénégal !'); expect(procs[0].sent).toHaveLength(1); expect(e.stats.hits).toBe(1);
  });

  it('les phrases du direct passent avant le préchargement', async () => {
    const e = make(); e.synth('p1', true).catch(() => 0); e.synth('p2', true).catch(() => 0); const live = e.synth('BUUUT !');
    procs[0].ready(); expect(procs[0].sent[0].t).toBe('BUUUT !'); procs[0].reply(0); await live;
    expect(procs[0].sent[1].t).toBe('p1');
  });

  it('une phrase du direct déjà en préchargement passe devant', async () => {
    const e = make(); e.synth('p1', true).catch(() => 0); const p2 = e.synth('p2', true); procs[0].ready(); // p1 envoyée
    e.synth('p2'); procs[0].reply(0); await flush(); expect(procs[0].sent[1].t).toBe('p2'); procs[0].reply(1); await p2;
  });

  it('cache limité en nombre de phrases et en octets', async () => {
    const e = make({ maxEntries: 3, maxBytes: 25 }); const go = async (s: string) => { const p = e.synth(s); if (!procs[0].sent.length) procs[0].ready(); procs[0].reply(undefined, 10); await p; };
    await go('a'); await go('b'); expect(e.cacheSize).toEqual({ entries: 2, bytes: 20 });
    await go('c'); expect(e.cacheSize).toEqual({ entries: 2, bytes: 20 }); // 30 octets > 25 : la plus ancienne sort
    await e.synth('c'); expect(e.stats.hits).toBe(1);
  });

  it('une erreur de synthèse n’arrête pas la voix', async () => {
    const e = make(); const a = e.synth('x'); procs[0].ready(); procs[0].fail(); await expect(a).rejects.toThrow('boom');
    const b = e.synth('y'); procs[0].reply(); await expect(b).resolves.toBeInstanceOf(Buffer);
  });

  it('relance le processus après un plantage, puis passe en silence après 3 échecs en 1 min', async () => {
    const e = make(); const a = e.synth('x'); procs[0].ready(); procs[0].die();
    await expect(a).rejects.toThrow('arrêté');
    const b = e.synth('y'); expect(procs).toHaveLength(2); procs[1].ready(); procs[1].reply(); await b;
    e.synth('z').catch(() => 0); procs[1].die(); e.synth('w').catch(() => 0); procs[2].ready(); procs[2].die();
    expect(e.status).toBe('failed'); await expect(e.synth('v')).rejects.toThrow('pause');
    t += 61000; e.synth('v').catch(() => 0); expect(procs).toHaveLength(4); // reprise après la pause
  });

  it('coupe une synthèse bloquée (délai dépassé)', async () => {
    vi.useFakeTimers(); const e = make({ timeoutMs: 1000 }); const a = e.synth('x'); procs[0].ready();
    vi.advanceTimersByTime(1001); await expect(a).rejects.toThrow('trop longue'); expect(procs[0].killed).toBe(true);
  });

  it('voix non installée : refus immédiat (la diffusion reste muette)', async () => {
    const e = new VoiceEngine(() => null); await expect(e.synth('x')).rejects.toThrow('non installée');
  });
});

import { Commentator, splitSentences, PRELOAD_LINES, type TTSProvider } from '../src/game/commentator';
import { Game } from '../src/game/game';
import { memoryKV } from '../src/engine/leaderboard';

/** Fausse voix : chaque phrase reste « en cours » jusqu'à end() ; cancel() coupe la phrase en cours. */
class FakeTTS implements TTSProvider {
  name = 'fake'; playing = 0; maxPlaying = 0; spoken: string[] = []; private ends: (() => void)[] = [];
  speak(text: string) { this.spoken.push(text); this.playing++; this.maxPlaying = Math.max(this.maxPlaying, this.playing); return new Promise<void>((r) => this.ends.push(() => { this.playing--; r(); })); }
  end() { this.ends.shift()?.(); return flush(); }
  cancel() { const e = this.ends; this.ends = []; e.forEach((f) => f()); }
}

describe('Commentateur : file audio', () => {
  it('une seule voix à la fois, la phrase prioritaire coupe la précédente sans chevauchement', async () => {
    const tts = new FakeTTS(); const c = new Commentator(new Game(memoryKV()), tts);
    c.say('Frappe de Kofi !', 2); c.say('Arrêt de Mendes !', 2);
    expect(tts.spoken).toEqual(['Frappe de Kofi !']);
    c.say('BUUUT ! Kofi marque pour le Ghana ! 1 à 0 !', 3); await flush();
    expect(tts.spoken).toEqual(['Frappe de Kofi !', 'BUUUT ! Kofi marque pour le Ghana ! 1 à 0 !']); // l'arrêt, périmé, est abandonné
    c.say('Parade de Okafor !', 2); await flush(); expect(tts.spoken).toHaveLength(2); // attend la fin du but
    await tts.end(); expect(tts.spoken.at(-1)).toBe('Parade de Okafor !');
    await tts.end(); expect(tts.maxPlaying).toBe(1);
  });
  it('découpe les phrases et précharge les fragments du but et des scores', () => {
    expect(splitSentences('BUUUT ! Kofi marque pour le Ghana ! 2 à 1 !')).toEqual(['BUUUT !', 'Kofi marque pour le Ghana !', '2 à 1 !']);
    expect(PRELOAD_LINES).toEqual(expect.arrayContaining(['BUUUT !', '2 à 1 !', '3 à 2.', 'Sur le poteau !']));
  });
});

import { readFileSync } from 'node:fs';
describe('Diffusion : aucune voix Apple', () => {
  it('le serveur n’appelle plus `say` et la diffusion ne retombe jamais sur la voix du navigateur', () => {
    const cfg = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
    expect(cfg).not.toMatch(/['"]say['"]/);
    const viewer = readFileSync(new URL('../src/ui/Viewer.tsx', import.meta.url), 'utf8');
    const branch = viewer.slice(viewer.indexOf('if (broadcast) {'), viewer.indexOf("if (broadcast) document.body"));
    expect(branch).toContain('com.tts = voiceOut = local');
    expect(branch).not.toMatch(/=\s*web\b/); // en diffusion : Piper ou silence
    expect(viewer).not.toContain("params.get('voix')");
  });
});
