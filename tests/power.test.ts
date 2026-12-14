import { describe, it, expect } from 'vitest';
import { BoostBook, BOOST_KINDS, LIMITS, STATS, sanitizeRules, DEFAULT_RULES, type BoostKind } from '../src/engine/boosts';
import { DEFAULT_POOL, NATIONS, findNation, nationById } from '../src/engine/nations';
import { parseComment } from '../src/engine/commands';
import { pickEight } from '../src/engine/rotation';
import { Match } from '../src/engine/sim';
import { RNG } from '../src/engine/rng';
import { Roster } from '../src/engine/roster';
import { memoryKV } from '../src/engine/leaderboard';
import { Game, REAL_GIFT_EFFECTS_ENABLED } from '../src/game/game';

const who = (u = 'u1') => ({ userId: u, name: u, source: 'sim' as const });

describe('RDC, neuvième nation', () => {
  it('est déclarée avec drapeau, code et surnom', () => {
    const c = nationById('cod');
    expect(c).toMatchObject({ name: 'RD Congo', code: 'COD', flag: '🇨🇩', nick: 'les Léopards' });
    expect(DEFAULT_POOL).toHaveLength(9);
    expect(new Set(DEFAULT_POOL).size).toBe(9);
    expect(DEFAULT_POOL.every((id) => NATIONS.some((n) => n.id === id))).toBe(true);
  });
  it.each(['Congo', 'RDC', 'DRC', 'RD Congo', 'Congo Kinshasa', 'congo-kinshasa', '🇨🇩', 'allez la RDC !!', 'République démocratique du Congo', 'LES LÉOPARDS'])('reconnaît « %s »', (t) => {
    expect(findNation(t)?.id).toBe('cod');
    expect(parseComment(t, DEFAULT_POOL)).toMatchObject({ type: 'join', nation: { id: 'cod' } });
  });
  it('ne confond pas le Congo-Brazzaville avec la RDC', () => {
    expect(findNation('Congo Brazzaville')?.id).not.toBe('cod');
    expect(findNation('congo-brazzaville')?.id).not.toBe('cod');
  });
  it('les anciennes nations restent reconnues', () => {
    for (const [t, id] of [['France', 'fra'], ['Brésil', 'bra'], ['🇸🇳', 'sen'], ['Algérie', 'alg']]) expect(findNation(t)?.id).toBe(id);
  });
});

describe('36 confrontations jouées par le moteur', () => {
  const pairs: [string, string][] = [];
  DEFAULT_POOL.forEach((a, i) => DEFAULT_POOL.slice(i + 1).forEach((b) => pairs.push([a, b])));
  it('couvre 36 paires', () => expect(pairs.length).toBe(36));
  it.each(pairs)('%s – %s : match complet et cohérent', (a, b) => {
    const r = new Roster();
    const m = new Match([r.lineup(a, nationById(a).code), r.lineup(b, nationById(b).code)], new RNG(a.charCodeAt(0) * 977 + b.charCodeAt(2)));
    let n = 0; while (m.phase !== 'end' && n < 60 * 400) { m.step(); n++; }
    expect(m.phase).toBe('end');
    const res = m.result!;
    expect([0, 1]).toContain(res.winner);
    for (const s of res.score) expect(Number.isInteger(s) && s >= 0).toBe(true);
    for (const p of m.p) expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
  });
});

describe('Rotation équitable (9 nations, tournois à 8)', () => {
  it('chaque nation se repose exactement une fois sur 9 tournois et joue les 8 autres', () => {
    const rest = new Map<string, number>();
    for (let k = 0; k < 9; k++) {
      const { nations, resting } = pickEight(DEFAULT_POOL, k);
      expect(nations).toHaveLength(8); expect(resting).toHaveLength(1);
      expect(new Set([...nations, ...resting]).size).toBe(9);
      rest.set(resting[0], (rest.get(resting[0]) ?? 0) + 1);
    }
    expect([...rest.values()]).toEqual(Array(9).fill(1));
  });
  it('8 nations exactement : personne ne se repose ; moins de 8 : refus', () => {
    expect(pickEight(DEFAULT_POOL.slice(0, 8), 5).resting).toEqual([]);
    expect(() => pickEight(DEFAULT_POOL.slice(0, 7), 0)).toThrow();
  });
  it('le compteur de rotation est persistant entre deux sessions', () => {
    const kv = memoryKV(); const seen: string[] = [];
    for (let k = 0; k < 9; k++) { const g = new Game(kv); g.startTournament(); seen.push(g.resting[0]); }
    expect(new Set(seen).size).toBe(9);
  });
});

describe('Bonus : effets, plafonds et anti-cumul', () => {
  it.each(BOOST_KINDS)('%s modifie les bonnes caractéristiques', (k: BoostKind) => {
    const b = new BoostBook(); expect(b.add(0, k, 0.1, 10, who(), 0).ok).toBe(true);
    if (k === 'super') for (const s of STATS) expect(b.mods[0][s]).toBeCloseTo(0.1 * LIMITS.superShare);
    else for (const s of STATS) expect(b.mods[0][s]).toBeCloseTo(s === k ? 0.1 : 0);
    for (const s of STATS) expect(b.mods[1][s]).toBe(0); // l'adversaire n'est jamais touché
  });
  it('bornes 5–15 % et 5–15 s, même avec une configuration hostile', () => {
    const b = new BoostBook(); const r = b.add(0, 'speed', 9, 999, who(), 0);
    expect(r.ok && r.boost.intensity).toBe(0.15); expect(r.ok && r.boost.duration).toBe(15);
    const rules = sanitizeRules([{ gift: 'X', kind: 'super', intensity: 5, duration: -3 }, { gift: 'x', kind: 'speed', intensity: 0.1, duration: 10 }, { gift: 'Y', kind: 'goal', intensity: 1, duration: 1 }, { gift: 'Z', kind: 'shoot', intensity: NaN, duration: NaN }]);
    expect(rules).toEqual([{ gift: 'X', kind: 'super', intensity: 0.15, duration: 5 }, { gift: 'Z', kind: 'shoot', intensity: 0.05, duration: 5 }]);
    expect(sanitizeRules('n’importe quoi')).toEqual(DEFAULT_RULES);
  });
  it('même bonus : prolongation sans cumul, plafond de durée', () => {
    const b = new BoostBook();
    b.add(0, 'shoot', 0.1, 10, who('a'), 0); b.tick(4);
    const r = b.add(0, 'shoot', 0.15, 15, who('b'), 4);
    expect(r.ok && r.renewed).toBe(true);
    expect(b.active).toHaveLength(1); expect(b.mods[0].shoot).toBeCloseTo(0.15); expect(b.active[0].left).toBeLessThanOrEqual(LIMITS.maxDuration);
  });
  it('plafond par caractéristique (15 %) et par équipe (20 points)', () => {
    const b = new BoostBook();
    b.add(0, 'super', 0.15, 15, who('a'), 0); b.add(0, 'speed', 0.15, 15, who('b'), 0); b.add(0, 'shoot', 0.15, 15, who('c'), 0);
    for (const s of STATS) expect(b.mods[0][s]).toBeLessThanOrEqual(LIMITS.statCap + 1e-9);
    expect(STATS.reduce((a, s) => a + b.mods[0][s], 0)).toBeLessThanOrEqual(LIMITS.teamCap + 1e-9);
  });
  it('trois bonus différents au plus par équipe', () => {
    const b = new BoostBook();
    expect(['speed', 'shoot', 'attack'].map((k, i) => b.add(0, k as BoostKind, 0.1, 10, who(`u${i}`), 0).ok)).toEqual([true, true, true]);
    expect(b.add(0, 'defense', 0.1, 10, who('u9'), 0)).toMatchObject({ ok: false });
    expect(b.add(1, 'defense', 0.1, 10, who('u9'), 0).ok).toBe(true);
  });
  it('anti-spam : délai par supporter et fenêtre par équipe', () => {
    const b = new BoostBook();
    expect(b.add(0, 'speed', 0.1, 10, who('spam'), 0).ok).toBe(true);
    expect(b.add(0, 'shoot', 0.1, 10, who('spam'), 5)).toMatchObject({ ok: false, reason: 'délai du supporter' });
    expect(b.add(0, 'shoot', 0.1, 10, who('spam'), 10.1).ok).toBe(true);
    const c = new BoostBook(); let ok = 0;
    for (let i = 0; i < 20; i++) if (c.add(0, 'speed', 0.1, 10, who(`f${i}`), i * 0.1).ok) ok++;
    expect(ok).toBe(LIMITS.teamPerWindow);
  });
  it('expiration : aucun avantage permanent', () => {
    const b = new BoostBook(); b.add(0, 'super', 0.15, 15, who(), 0);
    for (let i = 0; i < 15 * 60; i++) b.tick(1 / 60);
    expect(b.active).toHaveLength(0); for (const s of STATS) expect(b.mods[0][s]).toBe(0);
  });
});

/** Partie complète jusqu'au premier match (RDC qualifiée d'office au tour 0 de la rotation). */
function matchGame() {
  const g = new Game(memoryKV()); const ev: { t: string; d: unknown }[] = [];
  for (const t of ['gift', 'boost', 'boostRejected'] as const) g.bus.on(t, (d) => ev.push({ t, d }));
  g.startTournament(); g.chat('sup', 'Ozance', 'RDC'); g.skipRegistration();
  let n = 0; while ((g.phase !== 'match' || g.match!.phase !== 'play') && n++ < 60 * 20) g.update(1 / 60);
  return { g, ev, nation: g.teams![0] };
}

describe('GIFT POWER SYSTEM dans le jeu', () => {
  it('les effets des cadeaux réels sont bloqués', () => {
    expect(REAL_GIFT_EFFECTS_ENABLED).toBe(false);
    const { g, ev, nation } = matchGame();
    g.realGift('r1', 'Réel', 'Couronne', 1, 'tt-1');
    expect(g.match!.boosts.active).toHaveLength(0);
    expect(ev.find((e) => e.t === 'boostRejected')).toBeTruthy();
    g.simulatedGift('s1', 'Ozance', 'Couronne', 1, { nationId: nation });
    expect(g.match!.boosts.active).toHaveLength(1);
  });
  it('profite à la nation soutenue (inscription) et ignore les doublons d’événement', () => {
    const { g } = matchGame();
    const sup = g.roster.users.get('sup')?.nationId;
    g.simulatedGift('sup', 'Ozance', 'Gants', 1, { eventId: 'e1' }); g.simulatedGift('sup', 'Ozance', 'Gants', 1, { eventId: 'e1' });
    if (sup && g.teams!.includes(sup)) {
      expect(g.match!.boosts.active).toHaveLength(1);
      expect(g.teams![g.match!.boosts.active[0].team]).toBe(sup);
    } else expect(g.match!.boosts.active).toHaveLength(0); // supporter d'une nation absente du match : rien
  });
  it('cadeaux simultanés : 6 par seconde au plus', () => {
    const { g, nation } = matchGame(); const other = g.teams![1];
    let accepted = 0; g.bus.on('boost', () => accepted++);
    for (let i = 0; i < 30; i++) g.simulatedGift(`m${i}`, `m${i}`, DEFAULT_RULES[i % 6].gift, 1, { nationId: i % 2 ? nation : other });
    expect(accepted).toBeLessThanOrEqual(6);
    for (const t of [0, 1] as const) expect(g.match!.boosts.active.filter((b) => b.team === t).length).toBeLessThanOrEqual(LIMITS.maxActive);
  });
  it('coupure immédiate : bonus supprimés, cadeaux suivants sans effet', () => {
    const { g, nation } = matchGame();
    g.simulatedGift('a', 'a', 'Couronne', 1, { nationId: nation });
    expect(g.match!.boosts.active).toHaveLength(1);
    g.setPowerEnabled(false);
    expect(g.match!.boosts.active).toHaveLength(0); expect(g.match!.boosts.mods[0].speed).toBe(0);
    g.simulatedGift('b', 'b', 'Rose', 1, { nationId: nation });
    expect(g.match!.boosts.active).toHaveLength(0);
  });
  it('pas de bonus hors match ni reporté au match suivant', () => {
    const g = new Game(memoryKV()); g.startTournament();
    g.simulatedGift('a', 'a', 'Couronne', 1, { nationId: 'cod' });
    expect(g.match).toBeNull();
    const { g: h, nation } = matchGame();
    h.simulatedGift('a', 'a', 'Couronne', 1, { nationId: nation });
    h.restartMatch();
    expect(h.match!.boosts.active).toHaveLength(0);
  });
  it('cadeaux réels : aucun bonus quel que soit le cadeau, un seul remerciement chacun', () => {
    const { g, ev } = matchGame(); ev.length = 0;
    const gifts = [...DEFAULT_RULES.map((r) => r.gift), 'Licorne'];
    gifts.forEach((gift, i) => g.realGift(`r${i}`, `r${i}`, gift, 1, `tt-${i}`));
    expect(g.match!.boosts.active).toHaveLength(0);
    expect(ev.filter((e) => e.t === 'boost')).toHaveLength(0);
    expect(ev.filter((e) => e.t === 'boostRejected')).toHaveLength(gifts.length);
    g.setPowerEnabled(true); g.realGift('rx', 'rx', 'Couronne', 1, 'tt-x'); // même bonus « activés » : toujours bloqué
    expect(g.match!.boosts.active).toHaveLength(0);
  });
  it('un cadeau inconnu n’a aucun effet sportif', () => {
    const { g, nation } = matchGame();
    g.simulatedGift('a', 'a', 'Licorne', 1, { nationId: nation });
    expect(g.match!.boosts.active).toHaveLength(0);
  });
});
