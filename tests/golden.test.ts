import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Match, type MatchEvents } from '../src/engine/sim';
import { RNG } from '../src/engine/rng';
import { Roster } from '../src/engine/roster';

/** 04A-BIS : non-régression stricte. Sans bonus actif, le moteur doit produire exactement les mêmes matchs
 *  qu'avant l'ajout du GIFT POWER SYSTEM (référence enregistrée sur le moteur du commit de68ad7). */
const FILE = new URL('./fixtures/sim-golden.json', import.meta.url);
function play(seed: number) {
  const r = new Roster(); const ev: Record<string, number> = {};
  const m = new Match([r.lineup('fra', 'FRA'), r.lineup('bra', 'BRA')], new RNG(seed), (t: keyof MatchEvents) => { ev[t] = (ev[t] ?? 0) + 1; });
  let n = 0; while (m.phase !== 'end' && n < 60 * 400) { m.step(); n++; }
  return { seed, score: m.result!.score, pens: m.result!.pens ?? null, winner: m.result!.winner, ticks: n, ev, end: [+m.ball.x.toFixed(6), +m.ball.z.toFixed(6)] };
}
describe('Non-régression du moteur sans bonus', () => {
  it('reproduit à l’identique 60 matchs de référence', () => {
    const got = Array.from({ length: 60 }, (_, i) => play((i + 1) * 104729));
    if (process.env.GEN_GOLDEN || !existsSync(FILE)) { writeFileSync(FILE, JSON.stringify(got)); return; }
    expect(got).toEqual(JSON.parse(readFileSync(FILE, 'utf8')));
  });
});
