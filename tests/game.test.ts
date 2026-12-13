import { describe, it, expect } from 'vitest';
import { parseComment, AntiSpam } from '../src/engine/commands';
import { Roster } from '../src/engine/roster';
import { Tournament } from '../src/engine/tournament';
import { RNG } from '../src/engine/rng';
import { Leaderboard, memoryKV } from '../src/engine/leaderboard';
import { Game } from '../src/game/game';

describe('Commentaires', () => {
  it('reconnaît pays, emojis et commandes', () => {
    expect(parseComment('BRESIL !!!')).toMatchObject({ type: 'join', nation: { id: 'bra' } });
    expect(parseComment('allez le Sénégal')).toMatchObject({ type: 'join', nation: { id: 'sen' } });
    expect(parseComment('🇲🇦🇲🇦')).toMatchObject({ type: 'join', nation: { id: 'mar' } });
    expect(parseComment('Côte d’Ivoire')).toMatchObject({ type: 'join', nation: { id: 'civ' } });
    expect(parseComment('tir')).toEqual({ type: 'shot' });
    expect(parseComment('PASSE')).toEqual({ type: 'pass' });
    expect(parseComment('Sprint!')).toEqual({ type: 'sprint' });
    expect(parseComment('bonjour')).toBeNull();
    expect(parseComment('Japon', ['fra', 'bra'])).toBeNull();
  });
  it('anti-spam par utilisateur et global', () => {
    const a = new AntiSpam(1500, 8000, 3);
    expect(a.allow('u', 'shot', 0)).toBe(true);
    expect(a.allow('u', 'pass', 500)).toBe(false);
    expect(a.allow('u', 'pass', 1600)).toBe(true);
    expect(a.allow('v', 'shot', 1700)).toBe(true);
    expect(a.allow('w', 'shot', 1800)).toBe(true);
    expect(a.allow('x', 'shot', 1900)).toBe(false); // plafond global
  });
});

describe('Rotation des équipes', () => {
  it('complète avec des joueurs virtuels et fait tourner équitablement', () => {
    const r = new Roster();
    for (let i = 0; i < 7; i++) r.register(`u${i}`, `P${i}`, 'fra', true);
    const l1 = r.lineup('fra', 'FRA'); const l2 = r.lineup('fra', 'FRA');
    expect(l1.filter((s) => !s.bot)).toHaveLength(5);
    const ids2 = l2.filter((s) => !s.bot).map((s) => s.userId);
    expect(ids2).toContain('u5'); expect(ids2).toContain('u6');
    expect(r.lineup('bra', 'BRA').every((s) => s.bot)).toBe(true);
    expect(r.register('u0', 'P0', 'bra', false)).toBe('locked');
  });
});

describe('Tournoi', () => {
  it('quarts, demis, finale puis champion', () => {
    const t = new Tournament(['fra', 'bra', 'arg', 'mar', 'sen', 'esp', 'por', 'alg'], new RNG(1));
    let n = 0;
    while (!t.champion) { const f = t.current()!; t.record({ score: [1, 0], winner: f.a }); n++; }
    expect(n).toBe(7); expect(t.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
  });
  it('un tournoi complet tourne de bout en bout avec classement persistant', () => {
    const kv = memoryKV(); const g = new Game(kv); g.cfg.regSeconds = 1;
    g.startTournament(); g.chat('u1', 'Alice', g.cfg.nations[0]);
    let champion = ''; g.bus.on('champion', (d) => (champion = d.nationId));
    for (let i = 0; i < 60 * 60 * 20 && !champion; i++) { g.update(1 / 60); if (g.phase === 'match' && i % 30 === 0) g.chat('u1', 'Alice', 'TIR'); }
    expect(champion).not.toBe('');
    const lb = new Leaderboard(kv);
    expect(lb.topNations(1)[0][1].titles).toBe(1);
    expect(Object.values(lb.data.nations).reduce((s, n) => s + n.played, 0)).toBe(14);
  });
});
