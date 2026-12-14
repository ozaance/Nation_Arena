import { describe, it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Match, type MatchEvents } from '../src/engine/sim';
import { RNG } from '../src/engine/rng';
import { Roster } from '../src/engine/roster';
import { DEFAULT_POOL, nationById } from '../src/engine/nations';
import { LIMITS, EFFECT, type BoostKind } from '../src/engine/boosts';

/**
 * 04A-BIS : campagne d'équilibrage (opt-in : RUN_BALANCE=1 npx vitest run tests/balance.test.ts).
 * L'équipe A (côté 0) reçoit un programme de bonus ; mêmes graines et mêmes affiches pour tous les scénarios (comparaison appariée).
 * Les 36 confrontations des 9 nations tournent ; le côté A alterne entre les deux nations.
 */
type Prog = { team: 0 | 1; kind: BoostKind; intensity: number; duration: number; every: number; offset?: number }[];
const N = Number(process.env.BALANCE_N ?? 800);
const real = (k: BoostKind, i = 0.1): Prog => [{ team: 0, kind: k, intensity: i, duration: 10, every: 20 }]; // 50 % du temps de jeu
const heavy = (team: 0 | 1): Prog => (['speed', 'shoot', 'attack', 'defense', 'keeper', 'super'] as BoostKind[]).map((kind, j) => ({ team, kind, intensity: 0.12, duration: 10, every: 6, offset: j })); // un cadeau par seconde, plafonné
const SCENARIOS: Record<string, Prog> = {
  base: [],
  speed: real('speed'), shoot: real('shoot'), attack: real('attack'), defense: real('defense'), keeper: real('keeper'), super: real('super', 0.12),
  intensif: heavy(0),
  maximum: (['super', 'speed', 'shoot'] as BoostKind[]).map((kind) => ({ team: 0 as const, kind, intensity: 0.15, duration: 15, every: 1 })), // plafonds atteints en permanence
  symetrique: [...heavy(0), ...heavy(1)],
};
const pairs: [string, string][] = [];
DEFAULT_POOL.forEach((a, i) => DEFAULT_POOL.slice(i + 1).forEach((b) => pairs.push([a, b])));

function play(i: number, prog: Prog) {
  const [x, y] = pairs[i % pairs.length]; const [a, b] = (i / pairs.length) % 2 < 1 ? [x, y] : [y, x];
  const r = new Roster(); const s = { goals: [0, 0], shots: [0, 0], saves: [0, 0], tackles: [0, 0], intercepts: [0, 0], passes: [0, 0], accepted: 0 };
  const m: Match = new Match([r.lineup(a, nationById(a).code), r.lineup(b, nationById(b).code)], new RNG((i + 1) * 7919), ((t: keyof MatchEvents, d: unknown) => {
    const e = d as Record<string, number>;
    if (t === 'goal') s.goals[e.team]++;
    else if (t === 'shot') s.shots[e.team]++;
    else if (t === 'save') s.saves[m.p[e.pid].team]++;
    else if (t === 'tackle') s.tackles[m.p[e.pid].team]++;
    else if (t === 'intercept') s.intercepts[m.p[e.pid].team]++;
    else if (t === 'pass') s.passes[m.p[e.from].team]++;
  }) as never);
  const next = prog.map((p) => p.offset ?? 0); let n = 0, uid = 0;
  while (m.phase !== 'end' && n++ < 60 * 400) {
    if (m.phase === 'play') prog.forEach((p, j) => { if (m.playClock >= next[j]) { next[j] += p.every; if (m.boosts.add(p.team, p.kind, p.intensity, p.duration, { userId: `b${uid++}`, name: 'sim', source: 'sim' }, m.playClock).ok) s.accepted++; } });
    m.step();
  }
  return { ...s, winner: m.result!.winner, pens: !!m.result!.pens };
}

const pct = (v: number) => +(v * 100).toFixed(1);
describe.skipIf(!process.env.RUN_BALANCE)('Équilibrage du GIFT POWER SYSTEM', () => {
  it(`${Object.keys(SCENARIOS).length} scénarios × ${N} matchs`, () => {
    const out: Record<string, unknown> = {};
    const only = process.env.BALANCE_ONLY?.split(',');
    for (const [name, prog] of Object.entries(SCENARIOS).filter(([k]) => !only || only.includes(k))) {
      const t0 = Date.now(); let winA = 0, pens = 0, acc = 0; const sum = { goals: [0, 0], shots: [0, 0], saves: [0, 0], tackles: [0, 0], intercepts: [0, 0], passes: [0, 0] };
      for (let i = 0; i < N; i++) {
        const r = play(i, prog); if (r.winner === 0) winA++; if (r.pens) pens++; acc += r.accepted;
        for (const k of Object.keys(sum) as (keyof typeof sum)[]) { sum[k][0] += r[k][0]; sum[k][1] += r[k][1]; }
      }
      const p = winA / N; const avg = (k: keyof typeof sum) => [+(sum[k][0] / N).toFixed(2), +(sum[k][1] / N).toFixed(2)];
      out[name] = { matches: N, winA: pct(p), ci95: pct(1.96 * Math.sqrt((p * (1 - p)) / N)), pens: pct(pens / N), goals: avg('goals'), shots: avg('shots'), conv: [pct(sum.goals[0] / sum.shots[0]), pct(sum.goals[1] / sum.shots[1])], saves: avg('saves'), tackles: avg('tackles'), intercepts: avg('intercepts'), passes: avg('passes'), boostsPerMatch: +(acc / N).toFixed(1), ms: Date.now() - t0 };
      console.log(name, JSON.stringify(out[name]));
    }
    writeFileSync(process.env.BALANCE_OUT ?? new URL('../docs/04A-BIS/equilibrage.json', import.meta.url), JSON.stringify({ limits: LIMITS, effect: EFFECT, scenarios: out }, null, 1));
    const base = (out.base as { winA: number } | undefined)?.winA ?? 50;
    for (const [k, v] of Object.entries(out)) if (k !== 'base') expect((v as { winA: number }).winA - base).toBeLessThan(30); // jamais de victoire garantie
  }, 3_600_000);
});
