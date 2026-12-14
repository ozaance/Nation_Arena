import { Emitter } from '../engine/events';
import { Match, DT, type MatchEvents } from '../engine/sim';
import { Roster, type Slot } from '../engine/roster';
import { Tournament, type Result } from '../engine/tournament';
import { Leaderboard, type KV } from '../engine/leaderboard';
import { parseComment, AntiSpam } from '../engine/commands';
import { DEFAULT_POOL, NATIONS, nationById } from '../engine/nations';
import { pickEight } from '../engine/rotation';
import { DEFAULT_RULES, sanitizeRules, type ActiveBoost, type GiftRule } from '../engine/boosts';
import { RNG } from '../engine/rng';

export type GPhase = 'idle' | 'registration' | 'prematch' | 'match' | 'postmatch' | 'ceremony';
export type GameEvents = MatchEvents & {
  phase: { phase: GPhase }; matchStart: { a: string; b: string; label: string };
  join: { userId: string; name: string; nationId: string; result: string };
  qualified: { nationId: string; stage: string; result: Result; a: string; b: string };
  champion: { nationId: string }; gift: { userId: string; name: string; gift: string; count: number; source: 'sim' | 'real' };
  boost: { boost: ActiveBoost; nationId: string; renewed: boolean };
  boostRejected: { userId: string; name: string; gift: string; reason: string; source: 'sim' | 'real' };
  log: { level: 'info' | 'warn' | 'error'; msg: string };
};
export interface GameConfig { nations: string[]; pool: string[]; regSeconds: number; autoLoop: boolean }

/** 04A-BIS : configuration du GIFT POWER SYSTEM (modifiable depuis la régie, effets coupables à tout moment). */
export interface PowerConfig { enabled: boolean; rules: GiftRule[] }

/**
 * Cadeaux réels (TikTok) : effets sportifs BLOQUÉS dans le code tant que la conformité TikTok et l'intégration
 * officielle ne sont pas validées. Aucun réglage de la régie ne peut changer cette constante.
 */
export const REAL_GIFT_EFFECTS_ENABLED = false as const;
const ROTATION_KEY = 'nations-arena:rotation:v1';

/** Orchestration : tournoi, inscriptions, matchs, chat. Indépendant du rendu (utilisable sans navigateur). */
export class Game {
  bus = new Emitter<GameEvents>();
  roster = new Roster(); spam = new AntiSpam(); board: Leaderboard; rng = new RNG();
  cfg: GameConfig = { nations: pickEight(DEFAULT_POOL, 0).nations, pool: [...DEFAULT_POOL], regSeconds: 30, autoLoop: true };
  power: PowerConfig = { enabled: true, rules: DEFAULT_RULES.map((r) => ({ ...r })) };
  resting: string[] = []; private seenGifts = new Set<string>(); private giftWindow: number[] = [];
  phase: GPhase = 'idle'; phaseT = 0; paused = false;
  tournament: Tournament | null = null; match: Match | null = null; lineups: [Slot[], Slot[]] | null = null;
  teams: [string, string] | null = null; private acc = 0; private now = 0; private matchSeq = 0;

  constructor(private kv: KV) { this.board = new Leaderboard(kv); }

  setPhase(p: GPhase) { this.phase = p; this.phaseT = 0; this.bus.emit('phase', { phase: p }); }
  log(level: 'info' | 'warn' | 'error', msg: string) { this.bus.emit('log', { level, msg }); }

  startTournament() {
    // Rotation équitable : avec 9 nations en réserve, une nation différente se repose à chaque tournoi (compteur persistant).
    const round = Number(this.kv.get(ROTATION_KEY) ?? 0) || 0;
    const pick = pickEight(this.cfg.pool.filter((id) => NATIONS.some((n) => n.id === id)), round);
    this.kv.set(ROTATION_KEY, String(round + 1));
    this.cfg.nations = pick.nations; this.resting = pick.resting;
    this.tournament = new Tournament(this.cfg.nations, this.rng); this.match = null; this.teams = null;
    this.roster.clear(); this.setPhase('registration'); this.log('info', 'Nouveau tournoi : inscriptions ouvertes');
  }
  restartMatch() { if (this.teams && this.tournament?.current()) this.beginMatch(); }
  skipRegistration() { if (this.phase === 'registration') this.setPhase('prematch'); }

  update(realDt: number) {
    this.now += realDt * 1000;
    if (this.paused) return;
    this.phaseT += realDt;
    switch (this.phase) {
      case 'registration': if (this.phaseT >= this.cfg.regSeconds) this.setPhase('prematch'); break;
      case 'prematch': if (this.phaseT >= 4) this.beginMatch(); break;
      case 'match': {
        const m = this.match!; this.acc = Math.min(this.acc + realDt, 0.25);
        while (this.acc >= DT) { m.step(); this.acc -= DT; if (m.phase === 'end') break; }
        if (m.phase === 'end' && m.phaseT > 3) this.afterMatch();
        break;
      }
      case 'postmatch': if (this.phaseT >= 5) this.setPhase(this.tournament?.champion ? 'ceremony' : 'prematch'); break;
      case 'ceremony': if (this.phaseT >= 14 && this.cfg.autoLoop) this.startTournament(); break;
    }
  }

  private beginMatch() {
    const f = this.tournament!.current()!; this.teams = [f.a, f.b];
    const na = nationById(f.a), nb = nationById(f.b); this.matchSeq++;
    this.lineups = [this.roster.lineup(f.a, na.code, this.matchSeq), this.roster.lineup(f.b, nb.code, this.matchSeq + 3)];
    this.match = new Match(this.lineups, new RNG(this.rng.next() * 2 ** 32), (t, d) => this.onMatchEvent(t, d));
    this.acc = 0; this.setPhase('match');
    this.bus.emit('matchStart', { a: f.a, b: f.b, label: this.tournament!.label() });
  }

  private onMatchEvent<K extends keyof MatchEvents>(t: K, d: MatchEvents[K]) {
    if (t === 'goal') {
      const g = d as MatchEvents['goal']; const p = g.pid >= 0 ? this.match!.p[g.pid] : null;
      if (p && !p.bot && p.userId) this.board.goal(p.userId, p.name, this.teams![p.team]);
    }
    this.bus.emit(t, d as GameEvents[K]);
  }

  private afterMatch() {
    const m = this.match!, t = this.tournament!, [a, b] = this.teams!; const r = m.result!;
    const winner = r.winner === 0 ? a : b; const stage = t.stage();
    const res: Result = { score: r.score, pens: r.pens, winner };
    t.record(res); this.board.match(a, b, r.score, winner);
    this.bus.emit('qualified', { nationId: winner, stage, result: res, a, b });
    if (t.champion) { this.board.title(t.champion); this.bus.emit('champion', { nationId: t.champion }); }
    this.setPhase('postmatch');
  }

  /** Point d'entrée unique des commentaires (simulés, admin ou TikTok). */
  chat(userId: string, name: string, text: string) {
    const cmd = parseComment(text, this.cfg.nations); if (!cmd) return;
    if (!this.spam.allow(userId, cmd.type, this.now)) return;
    if (cmd.type === 'join') {
      const cur = this.roster.users.get(userId);
      const canSwitch = this.phase === 'registration' || this.phase === 'idle' || !cur || !this.tournament?.isAlive(cur.nationId);
      if (this.tournament && !this.tournament.isAlive(cmd.nation.id) && this.phase !== 'registration') return;
      const result = this.roster.register(userId, name.slice(0, 18), cmd.nation.id, canSwitch);
      if (result !== 'same') this.bus.emit('join', { userId, name, nationId: cmd.nation.id, result });
      return;
    }
    if (this.phase === 'match' && this.match) this.match.request(userId, cmd.type);
  }

  /**
   * Cadeau SIMULÉ (régie, démonstrations, tests) : remerciement + éventuel bonus sportif.
   * `nationId` permet à la régie de choisir la nation bénéficiaire ; sinon, celle du supporter inscrit.
   */
  simulatedGift(userId: string, name: string, gift: string, count = 1, opts: { nationId?: string; eventId?: string } = {}) {
    this.handleGift('sim', userId, name, gift, count, opts);
  }

  /**
   * Cadeau RÉEL (futur adaptateur TikTok uniquement — aucun message de la régie n'y mène).
   * Remerciement et animation seulement : effets sportifs bloqués par REAL_GIFT_EFFECTS_ENABLED.
   */
  realGift(userId: string, name: string, gift: string, count = 1, eventId?: string) {
    this.handleGift('real', userId, name, gift, count, { eventId });
  }

  /** Coupe immédiatement tous les effets sportifs des cadeaux (bonus en cours compris). */
  setPowerEnabled(on: boolean) {
    this.power.enabled = on;
    if (!on) { this.match?.boosts.clear(); this.log('warn', 'GIFT POWER SYSTEM : effets sportifs désactivés'); }
  }
  setPowerRules(rules: unknown) { this.power.rules = sanitizeRules(rules); }

  private handleGift(source: 'sim' | 'real', userId: string, name: string, gift: string, count: number, opts: { nationId?: string; eventId?: string }) {
    if (opts.eventId) { // événement dupliqué (renvoi réseau, double clic) : ignoré
      const key = `${source}:${opts.eventId}`; if (this.seenGifts.has(key)) return;
      this.seenGifts.add(key); if (this.seenGifts.size > 2000) this.seenGifts = new Set([...this.seenGifts].slice(-1000));
    }
    const safeName = String(name).slice(0, 18);
    this.bus.emit('gift', { userId, name: safeName, gift, count, source });
    const reject = (reason: string) => this.bus.emit('boostRejected', { userId, name: safeName, gift, reason, source });
    if (source === 'real' && !REAL_GIFT_EFFECTS_ENABLED) return reject('cadeaux réels : effets sportifs bloqués');
    if (!this.power.enabled) return reject('effets sportifs désactivés');
    const rule = this.power.rules.find((r) => r.gift.toLowerCase() === String(gift).toLowerCase()); if (!rule) return reject('cadeau sans bonus associé');
    // Débit global : 6 bonus par seconde au plus, toutes équipes et tous supporters confondus (anti-spam).
    this.giftWindow = this.giftWindow.filter((t) => this.now - t < 1000);
    if (this.giftWindow.length >= 6) return reject('trop de cadeaux simultanés');
    const nationId = (source === 'sim' ? opts.nationId : undefined) ?? this.roster.users.get(userId)?.nationId;
    if (!nationId) return reject('supporter sans nation');
    const m = this.match;
    if (this.phase !== 'match' || !m || m.phase === 'end' || !this.teams) return reject('bonus actifs pendant les matchs uniquement');
    const team = this.teams.indexOf(nationId); if (team < 0) return reject('nation pas sur le terrain');
    const r = m.boosts.add(team as 0 | 1, rule.kind, rule.intensity, rule.duration, { userId, name: safeName, source }, m.playClock);
    if (!r.ok) return reject(r.reason);
    this.giftWindow.push(this.now);
    this.bus.emit('boost', { boost: r.boost, nationId, renewed: r.renewed });
  }
}
