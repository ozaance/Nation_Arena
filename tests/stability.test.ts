import { describe, expect, it } from 'vitest';
import { Match, MATCH_SECONDS, type MatchEvents } from '../src/engine/sim';
import { RNG } from '../src/engine/rng';
import { Roster } from '../src/engine/roster';

const lineups = () => {
  const roster = new Roster();
  return [roster.lineup('fra', 'FRA'), roster.lineup('bra', 'BRA')] as [ReturnType<Roster['lineup']>, ReturnType<Roster['lineup']>];
};

/** Campagne longue opt-in : npm test reste rapide, RUN_STABILITY=1 lance les 5 000 matchs. */
describe('Stabilité longue du moteur', () => {
  it.skipIf(!process.env.RUN_STABILITY)('termine 5 000 matchs sans anomalie numérique', () => {
    const matches = 5_000;
    let goals = 0;
    let wins = [0, 0];
    let draws = 0;
    let penalties = 0;
    let maxTicks = 0;
    let minGoals = Infinity;
    let maxGoals = 0;
    let shutouts = 0;
    let invalid = 0;
    const events: Record<string, number> = {};
    const goalHistogram: Record<number, number> = {};

    for (let i = 1; i <= matches; i++) {
      const match = new Match(lineups(), new RNG(i * 7919), (event: keyof MatchEvents) => {
        events[event] = (events[event] ?? 0) + 1;
      });
      let ticks = 0;
      while (match.phase !== 'end' && ticks < 60 * 400) {
        match.step();
        ticks++;
        if (!Number.isFinite(match.ball.x) || !Number.isFinite(match.ball.y) || !Number.isFinite(match.ball.z)) invalid++;
        for (const p of match.p) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) invalid++;
      }
      expect(match.phase).toBe('end');
      expect(match.time).toBeGreaterThanOrEqual(MATCH_SECONDS);
      const result = match.result!;
      const total = result.score[0] + result.score[1];
      goals += total;
      minGoals = Math.min(minGoals, total);
      maxGoals = Math.max(maxGoals, total);
      goalHistogram[total] = (goalHistogram[total] ?? 0) + 1;
      if (result.score[0] === 0 || result.score[1] === 0) shutouts++;
      if (result.pens) penalties++;
      if (result.winner === -1) draws++;
      else wins[result.winner]++;
      maxTicks = Math.max(maxTicks, ticks);
    }

    const balance = Math.abs(wins[0] - wins[1]) / matches;
    const summary = { matches, totalGoals: goals, goalsPerMatch: goals / matches, minGoals, maxGoals,
      shutouts, goalHistogram, wins, balance, draws, penalties, penaltyRate: penalties / matches,
      maxTicks, maxDurationSeconds: maxTicks / 60, invalid, events };
    console.log(JSON.stringify(summary));
    expect(summary.goalsPerMatch).toBeGreaterThan(1.5);
    expect(summary.goalsPerMatch).toBeLessThan(9);
    expect(summary.balance).toBeLessThan(0.08);
    expect(summary.draws).toBe(0);
    expect(summary.penalties).toBeGreaterThan(0);
    expect(summary.maxTicks).toBeLessThan(60 * 400);
    expect(invalid).toBe(0);
  }, 900_000);
});
