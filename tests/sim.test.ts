import { describe, it, expect } from 'vitest';
import { Match, MATCH_SECONDS, type MatchEvents } from '../src/engine/sim';
import { RNG } from '../src/engine/rng';
import { Roster } from '../src/engine/roster';

const lineups = (r: Roster) => [r.lineup('fra', 'FRA'), r.lineup('bra', 'BRA')] as [ReturnType<Roster['lineup']>, ReturnType<Roster['lineup']>];

function run(seed: number, knockout = true) {
  const ev: Record<string, number> = {}; let nan = false; let maxStill = 0, still = 0, lastX = 0, lastZ = 0;
  const m = new Match(lineups(new Roster()), new RNG(seed), (t) => { ev[t] = (ev[t] ?? 0) + 1; }, knockout);
  let ticks = 0;
  while (m.phase !== 'end' && ticks < 60 * 400) {
    m.step(); ticks++;
    const b = m.ball;
    if (![b.x, b.y, b.z, ...m.p.flatMap((q) => [q.x, q.z])].every(Number.isFinite)) nan = true;
    if (m.phase === 'play') { still = Math.hypot(b.x - lastX, b.z - lastZ) < 0.002 ? still + 1 : 0; maxStill = Math.max(maxStill, still); }
    lastX = b.x; lastZ = b.z;
  }
  return { m, ev, nan, maxStill: maxStill / 60, ticks };
}

describe('Moteur de match', () => {
  it('produit des matchs complets, cohérents et équilibrés', () => {
    const N = 120; let goals = 0, w = [0, 0], pens = 0, shots = 0, saves = 0, passes = 0, tackles = 0, maxStill = 0;
    for (let i = 1; i <= N; i++) {
      const r = run(i * 7919);
      expect(r.nan).toBe(false);
      expect(r.m.phase).toBe('end');
      expect(r.m.time).toBeGreaterThanOrEqual(MATCH_SECONDS);
      const res = r.m.result!; goals += res.score[0] + res.score[1]; w[res.winner as 0 | 1]++; if (res.pens) pens++;
      shots += r.ev.shot ?? 0; saves += r.ev.save ?? 0; passes += r.ev.pass ?? 0; tackles += r.ev.tackle ?? 0; maxStill = Math.max(maxStill, r.maxStill);
    }
    const s = { goalsPerMatch: goals / N, wins: w, pensRate: pens / N, shots: shots / N, saves: saves / N, passes: passes / N, tackles: tackles / N, maxStill };
    console.log(s);
    expect(s.goalsPerMatch).toBeGreaterThan(1.5);
    expect(s.goalsPerMatch).toBeLessThan(9);
    expect(Math.abs(w[0] - w[1]) / N).toBeLessThan(0.25);
    expect(s.saves).toBeGreaterThan(0.5);
    expect(s.passes).toBeGreaterThan(10);
    expect(maxStill).toBeLessThan(8);
  });

  it('les commandes spectateurs respectent le contexte', () => {
    const r = new Roster(); r.register('u1', 'Alice', 'fra', true);
    const evs: MatchEvents['cmd'][] = [];
    const m = new Match(lineups(r), new RNG(3), (t, d) => { if (t === 'cmd') evs.push(d as MatchEvents['cmd']); });
    expect(m.request('u1', 'shot')).toBe(false); // pas pendant le coup d'envoi
    while (m.phase !== 'play') m.step();
    expect(m.request('nobody', 'shot')).toBe(false);
    expect(m.request('u1', 'sprint')).toBe(true);
    expect(m.request('u1', 'sprint')).toBe(false); // recharge
    expect(m.playerOf('u1')!.role).toBe(4);
    expect(evs.length).toBe(2);
  });

  it('applique TIR, PASSE et SPRINT au joueur inscrit', () => {
    const r = new Roster(); r.register('u1', 'Alice', 'fra', true);
    const evs: MatchEvents['cmd'][] = [];
    const m = new Match(lineups(r), new RNG(11), (t, d) => { if (t === 'cmd') evs.push(d as MatchEvents['cmd']); });
    while (m.phase !== 'play') m.step();
    const p = m.playerOf('u1')!;

    expect(m.request('u1', 'sprint')).toBe(true);
    expect(p.sprintT).toBeGreaterThan(0);
    expect(m.request('u1', 'shot')).toBe(true);
    expect(p.wantShot).toBeGreaterThan(0);
    expect(m.request('u1', 'pass')).toBe(true);
    expect(p.wantPass).toBeGreaterThan(0);
    expect(evs.map((e) => e.cmd)).toEqual(['sprint', 'shot', 'pass']);
    expect(evs.every((e) => e.ok && e.userId === 'u1' && e.pid === p.i)).toBe(true);
  });

  it('les tirs au but désignent toujours un vainqueur', () => {
    let n = 0;
    for (let i = 1; i <= 400 && n < 5; i++) { const r = run(i * 31); if (r.m.result!.pens) { n++; const [a, b] = r.m.result!.pens; expect(a).not.toBe(b); expect(r.m.result!.winner).toBe(a > b ? 0 : 1); } }
    expect(n).toBeGreaterThan(0);
  });
});
