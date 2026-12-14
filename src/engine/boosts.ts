/**
 * 04A-BIS — GIFT POWER SYSTEM : bonus sportifs temporaires, plafonnés et équilibrés, déclenchés par des cadeaux.
 *
 * Règle validée (AGENTS.md) : un cadeau peut améliorer temporairement les joueurs de la nation soutenue et influencer
 * indirectement le résultat, mais ne garantit jamais un but, une victoire ou une récompense. Les bonus ne font que
 * modifier légèrement des probabilités et des vitesses du moteur ; ils ne créent aucun événement.
 *
 * Module pur (sans rendu) : utilisé par le moteur (sim.ts), le jeu (game.ts), la régie et les tests.
 */

export type BoostKind = 'speed' | 'shoot' | 'attack' | 'defense' | 'keeper' | 'super';
export type Stat = Exclude<BoostKind, 'super'>;
export const STATS: Stat[] = ['speed', 'shoot', 'attack', 'defense', 'keeper'];
export const BOOST_KINDS: BoostKind[] = [...STATS, 'super'];

export const BOOST_INFO: Record<BoostKind, { label: string; desc: string; color: string; spoken: string }> = {
  speed: { label: 'SPEED BOOST', desc: 'vitesse', color: '#38d9ff', spoken: 'Speed boost' },
  shoot: { label: 'SHOOT BOOST', desc: 'précision des tirs', color: '#ff8a3d', spoken: 'Shoot boost' },
  attack: { label: 'ATTACK BOOST', desc: 'efficacité offensive', color: '#ff4d6d', spoken: 'Attack boost' },
  defense: { label: 'DEFENSE BOOST', desc: 'interceptions et défense', color: '#4dff9a', spoken: 'Defense boost' },
  keeper: { label: 'KEEPER BOOST', desc: 'efficacité du gardien', color: '#b48cff', spoken: 'Keeper boost' },
  super: { label: 'SUPER BOOST', desc: 'bonus collectif', color: '#ffd24a', spoken: 'Super boost' },
};

/** Bornes expérimentales validées et plafonds globaux (aucun cumul excessif, aucun avantage permanent). */
export const LIMITS = {
  minIntensity: 0.05, maxIntensity: 0.15, // intensité : 5 à 15 %
  minDuration: 5, maxDuration: 15, // durée : 5 à 15 s de jeu
  statCap: 0.15, // une caractéristique ne dépasse jamais +15 %, quel que soit le nombre de cadeaux
  teamCap: 0.2, // somme des cinq caractéristiques d'une équipe plafonnée à 20 points (réglage de l'équilibrage 04A-BIS)
  maxActive: 3, // trois bonus différents au plus par équipe
  superShare: 0.4, // le SUPER BOOST donne 40 % de son intensité à chacune des cinq caractéristiques
  userCooldown: 10, // un même supporter : un bonus toutes les 10 s au plus
  teamWindow: 10, teamPerWindow: 4, // au plus 4 bonus acceptés par équipe toutes les 10 s
};

/**
 * Traduction des modificateurs en effets du moteur (coefficients appliqués à l'intensité).
 * Exemple : keeper à +15 % → portée de plongeon +22,5 %, temps de réaction −30 %.
 */
export const EFFECT = { speed: 1, shootErr: 3, shootPower: 1, attackTackle: 3, defenseTackle: 2, defenseReach: 1, keeperReach: 1.5, keeperReact: 2 };

export interface GiftRule { gift: string; kind: BoostKind; intensity: number; duration: number }
/** Associations par défaut (noms de cadeaux génériques ; à faire correspondre aux vrais cadeaux après validation TikTok). */
export const DEFAULT_RULES: GiftRule[] = [
  { gift: 'Rose', kind: 'speed', intensity: 0.08, duration: 8 },
  { gift: 'Ballon', kind: 'shoot', intensity: 0.1, duration: 10 },
  { gift: 'Flamme', kind: 'attack', intensity: 0.1, duration: 10 },
  { gift: 'Bouclier', kind: 'defense', intensity: 0.1, duration: 10 },
  { gift: 'Gants', kind: 'keeper', intensity: 0.12, duration: 10 },
  { gift: 'Couronne', kind: 'super', intensity: 0.12, duration: 12 },
];

export const clampIntensity = (v: number) => Math.min(LIMITS.maxIntensity, Math.max(LIMITS.minIntensity, Number.isFinite(v) ? v : LIMITS.minIntensity));
export const clampDuration = (v: number) => Math.min(LIMITS.maxDuration, Math.max(LIMITS.minDuration, Number.isFinite(v) ? v : LIMITS.minDuration));
/** Nettoie une configuration reçue de la régie (types, bornes, doublons, 30 règles au plus). */
export function sanitizeRules(rules: unknown): GiftRule[] {
  if (!Array.isArray(rules)) return DEFAULT_RULES.map((r) => ({ ...r }));
  const seen = new Set<string>(); const out: GiftRule[] = [];
  for (const r of rules.slice(0, 30)) {
    const x = r as Partial<GiftRule>;
    const gift = typeof x.gift === 'string' ? x.gift.trim().slice(0, 40) : '';
    if (!gift || seen.has(gift.toLowerCase()) || !BOOST_KINDS.includes(x.kind as BoostKind)) continue;
    seen.add(gift.toLowerCase());
    out.push({ gift, kind: x.kind as BoostKind, intensity: clampIntensity(Number(x.intensity)), duration: clampDuration(Number(x.duration)) });
  }
  return out;
}

export type Mods = Record<Stat, number>;
export const ZERO: Mods = { speed: 0, shoot: 0, attack: 0, defense: 0, keeper: 0 };

export interface ActiveBoost { id: number; team: 0 | 1; kind: BoostKind; intensity: number; left: number; duration: number; userId: string; name: string; source: 'sim' | 'real' }
export type BoostResult = { ok: true; boost: ActiveBoost; renewed: boolean } | { ok: false; reason: string };

/** Bonus actifs d'un match et modificateurs plafonnés qui en découlent. */
export class BoostBook {
  active: ActiveBoost[] = [];
  mods: [Mods, Mods] = [{ ...ZERO }, { ...ZERO }];
  private seq = 0; private accepted: [number[], number[]] = [[], []]; private lastUser = new Map<string, number>();

  /** `clock` : temps de jeu écoulé (s), utilisé pour les délais anti-spam. */
  add(team: 0 | 1, kind: BoostKind, intensity: number, duration: number, who: { userId: string; name: string; source: 'sim' | 'real' }, clock: number): BoostResult {
    if (!BOOST_KINDS.includes(kind)) return { ok: false, reason: 'bonus inconnu' };
    const last = this.lastUser.get(who.userId);
    if (last !== undefined && clock - last < LIMITS.userCooldown) return { ok: false, reason: 'délai du supporter' };
    const win = (this.accepted[team] = this.accepted[team].filter((t) => clock - t < LIMITS.teamWindow));
    if (win.length >= LIMITS.teamPerWindow) return { ok: false, reason: 'plafond de bonus de l’équipe' };
    const i = clampIntensity(intensity), d = clampDuration(duration);
    const same = this.active.find((b) => b.team === team && b.kind === kind);
    let boost: ActiveBoost; let renewed = false;
    if (same) { // même bonus déjà actif : pas de cumul, simple prolongation (jamais au-delà de la durée maximale)
      same.intensity = Math.max(same.intensity, i); same.left = Math.min(LIMITS.maxDuration, Math.max(same.left, d)); same.duration = Math.max(same.duration, same.left);
      same.userId = who.userId; same.name = who.name; same.source = who.source; boost = same; renewed = true;
    } else {
      if (this.active.filter((b) => b.team === team).length >= LIMITS.maxActive) return { ok: false, reason: 'trois bonus déjà actifs' };
      boost = { id: ++this.seq, team, kind, intensity: i, left: d, duration: d, ...who };
      this.active.push(boost);
    }
    win.push(clock); this.lastUser.set(who.userId, clock);
    if (this.lastUser.size > 5000) this.lastUser.clear();
    this.recompute();
    return { ok: true, boost, renewed };
  }

  /** Décompte (appelé seulement pendant le jeu effectif). Renvoie les bonus qui viennent d'expirer. */
  tick(dt: number): ActiveBoost[] {
    if (!this.active.length) return [];
    for (const b of this.active) b.left -= dt;
    const done = this.active.filter((b) => b.left <= 0);
    if (done.length) { this.active = this.active.filter((b) => b.left > 0); this.recompute(); }
    return done;
  }

  clear() { this.active = []; this.recompute(); }

  private recompute() {
    for (const t of [0, 1] as const) {
      const m: Mods = { ...ZERO };
      for (const b of this.active) {
        if (b.team !== t) continue;
        if (b.kind === 'super') for (const s of STATS) m[s] += b.intensity * LIMITS.superShare;
        else m[b.kind] += b.intensity;
      }
      for (const s of STATS) m[s] = Math.min(LIMITS.statCap, m[s]);
      const total = STATS.reduce((a, s) => a + m[s], 0);
      if (total > LIMITS.teamCap) for (const s of STATS) m[s] *= LIMITS.teamCap / total;
      this.mods[t] = m;
    }
  }
}
