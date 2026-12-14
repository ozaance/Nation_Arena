/**
 * Mission 03C-bis — tenues domicile / extérieur et choix automatique du meilleur contraste.
 * Maillots originaux (aucune reproduction de tenue officielle), couleurs inspirées des drapeaux.
 * Module de rendu : le moteur (src/engine/) n'est pas modifié.
 */
import { nationById } from '../engine/nations';

export interface Kit { jersey: string; trim: string; shorts: string; socks: string; stripes?: string }
export interface MatchKits { outfield: [Kit, Kit]; keeper: [Kit, Kit]; away: [boolean, boolean] }

const k = (jersey: string, trim: string, shorts: string, socks: string, stripes?: string): Kit => ({ jersey, trim, shorts, socks, stripes });
/** [domicile, extérieur] pour chaque nation jouable. */
export const KITS: Record<string, [Kit, Kit]> = {
  fra: [k('#1d3fbb', '#ffffff', '#ffffff', '#e02b35'), k('#f4f4f2', '#1d3fbb', '#1d3fbb', '#f4f4f2')],
  bra: [k('#f7d117', '#0f8a3c', '#1d3fbb', '#ffffff'), k('#1d3fbb', '#f7d117', '#ffffff', '#1d3fbb')],
  arg: [k('#7cc4f2', '#ffffff', '#1b2a4a', '#ffffff', '#ffffff'), k('#1b2a4a', '#7cc4f2', '#1b2a4a', '#1b2a4a')],
  mar: [k('#c1272d', '#0f7a3c', '#c1272d', '#c1272d'), k('#ffffff', '#c1272d', '#ffffff', '#0f7a3c')],
  sen: [k('#ffffff', '#0f8a3c', '#ffffff', '#ffffff'), k('#0f8a3c', '#f7d117', '#0f8a3c', '#0f8a3c')],
  esp: [k('#c8102e', '#f6c800', '#0d1b4f', '#0d1b4f'), k('#f6e7b0', '#c8102e', '#f6e7b0', '#f6e7b0')],
  por: [k('#8f1020', '#0f7a3c', '#8f1020', '#8f1020'), k('#ffffff', '#8f1020', '#0f7a3c', '#ffffff')],
  alg: [k('#ffffff', '#0f7a3c', '#ffffff', '#ffffff'), k('#0f7a3c', '#ffffff', '#0f7a3c', '#0f7a3c')],
  ger: [k('#f2f2f2', '#111111', '#111111', '#f2f2f2'), k('#1a1a1a', '#dd0000', '#1a1a1a', '#1a1a1a')],
  ita: [k('#1f5fbf', '#ffffff', '#ffffff', '#1f5fbf'), k('#ffffff', '#1f5fbf', '#1f5fbf', '#ffffff')],
  eng: [k('#ffffff', '#1d2f6f', '#1d2f6f', '#ffffff'), k('#c8102e', '#ffffff', '#c8102e', '#c8102e')],
  civ: [k('#f77f00', '#0f8a3c', '#ffffff', '#f77f00'), k('#ffffff', '#f77f00', '#0f8a3c', '#ffffff')],
  cmr: [k('#0f7a3c', '#e02b35', '#e02b35', '#f7d117'), k('#f7d117', '#0f7a3c', '#0f7a3c', '#f7d117')],
  nga: [k('#0f8a3c', '#ffffff', '#0f8a3c', '#0f8a3c'), k('#ffffff', '#0f8a3c', '#ffffff', '#ffffff')],
  jpn: [k('#1b2f7a', '#ffffff', '#1b2f7a', '#1b2f7a'), k('#ffffff', '#bc002d', '#ffffff', '#ffffff')],
  mex: [k('#0f6b3a', '#ffffff', '#ffffff', '#c8102e'), k('#ffffff', '#0f6b3a', '#0f6b3a', '#ffffff')],
  // 04A-BIS : RD Congo — bleu ciel liseré rouge et jaune (couleurs du drapeau) ; extérieur rouge à bande jaune.
  cod: [k('#1e8fe1', '#f7d618', '#1e8fe1', '#ce1021', '#ce1021'), k('#ce1021', '#f7d618', '#1e8fe1', '#ce1021')],
};
/** Tenues de gardien : couleurs vives absentes des maillots de champ. */
export const KEEPER_COLOURS = ['#c6ff2a', '#ff6a1a', '#00c2c7', '#ff2d95', '#8a4dff', '#ffd400', '#1a1a1a'];

// ---- couleur perceptuelle (CIE Lab, ΔE 1976) ----
function lab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const x = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
export function deltaE(a: string, b: string) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
/** Lisibilité d'une opposition : le maillot compte le plus, le short complète la silhouette. */
export const kitContrast = (a: Kit, b: Kit) => deltaE(a.jersey, b.jersey) + 0.35 * deltaE(a.shorts, b.shorts);

const fallback = (id: string): [Kit, Kit] => { const n = nationById(id); return [k(n.kit[0], n.kit[1], n.kit[2], n.kit[0]), k(n.kit[2], n.kit[0], n.kit[2], n.kit[2])]; };
export const kitsOf = (id: string) => KITS[id] ?? fallback(id);

/** ΔE des maillots au-delà duquel les deux équipes gardent leur tenue domicile. */
const HOME_OK = 60;
/** Choisit domicile/extérieur pour les deux équipes (préférence domicile) et deux gardiens distincts. */
export function chooseKits(a: string, b: string): MatchKits {
  const ka = kitsOf(a), kb = kitsOf(b);
  // Domicile conservé dès que les maillots sont déjà bien distincts ; sinon meilleure combinaison, chaque tenue extérieure coûtant 20.
  let best = { s: -Infinity, i: 0, j: 0 };
  if (deltaE(ka[0].jersey, kb[0].jersey) < HOME_OK) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const s = kitContrast(ka[i], kb[j]) - 20 * (i + j) - (i && !j ? 4 : 0); // à égalité, c'est l'équipe B qui change
    if (s > best.s) best = { s, i, j };
  }
  else best = { s: 0, i: 0, j: 0 };
  const outfield: [Kit, Kit] = [ka[best.i], kb[best.j]];
  const used = [outfield[0].jersey, outfield[1].jersey, outfield[0].shorts, outfield[1].shorts];
  const ranked = [...KEEPER_COLOURS].sort((x, y) => Math.min(...used.map((u) => deltaE(y, u))) - Math.min(...used.map((u) => deltaE(x, u))));
  const g0 = ranked[0], g1 = ranked.find((c) => deltaE(c, g0) > 40) ?? ranked[1];
  const gk = (c: string): Kit => k(c, '#111111', '#141921', c);
  return { outfield, keeper: [gk(g0), gk(g1)], away: [best.i === 1, best.j === 1] };
}
