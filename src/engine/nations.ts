export interface Nation {
  id: string; name: string; code: string;
  /** maillot original : couleur principale, secondaire, short */
  kit: [string, string, string];
  /** bandes de couleurs simplifiées (pas de drapeau officiel reproduit) */
  stripes: string[]; dir: 'v' | 'h';
  aliases: string[]; flag: string;
  /** surnom utilisé par le commentateur (« les Léopards ») */
  nick?: string;
  /** mots qui désignent un autre pays malgré un alias commun (ex. « Congo Brazzaville ») */
  not?: string[];
}
const n = (id: string, name: string, code: string, kit: [string, string, string], stripes: string[], dir: 'v' | 'h', flag: string, aliases: string[] = []): Nation =>
  ({ id, name, code, kit, stripes, dir, flag, aliases: [name, code, ...aliases] });

export const NATIONS: Nation[] = [
  n('fra', 'France', 'FRA', ['#1d3fbb', '#ffffff', '#0d1b4f'], ['#1d3fbb', '#ffffff', '#e02b35'], 'v', '🇫🇷', ['les bleus']),
  n('bra', 'Brésil', 'BRA', ['#f7d117', '#0f8a3c', '#1d3fbb'], ['#0f8a3c', '#f7d117', '#1d3fbb'], 'h', '🇧🇷', ['bresil', 'brasil', 'brazil']),
  n('arg', 'Argentine', 'ARG', ['#7cc4f2', '#ffffff', '#1b2a4a'], ['#7cc4f2', '#ffffff', '#7cc4f2'], 'h', '🇦🇷', ['argentina']),
  n('mar', 'Maroc', 'MAR', ['#c1272d', '#0f7a3c', '#ffffff'], ['#c1272d', '#0f7a3c', '#c1272d'], 'h', '🇲🇦', ['morocco', 'maghreb']),
  n('sen', 'Sénégal', 'SEN', ['#ffffff', '#0f8a3c', '#f7d117'], ['#0f8a3c', '#f7d117', '#e02b35'], 'v', '🇸🇳', ['senegal']),
  n('esp', 'Espagne', 'ESP', ['#c8102e', '#f6c800', '#0d1b4f'], ['#c8102e', '#f6c800', '#c8102e'], 'h', '🇪🇸', ['spain', 'espana']),
  n('por', 'Portugal', 'POR', ['#8f1020', '#0f7a3c', '#8f1020'], ['#0f7a3c', '#c8102e', '#c8102e'], 'v', '🇵🇹'),
  n('alg', 'Algérie', 'ALG', ['#ffffff', '#0f7a3c', '#ffffff'], ['#0f7a3c', '#ffffff'], 'v', '🇩🇿', ['algerie', 'algeria', 'dz']),
  n('ger', 'Allemagne', 'GER', ['#f2f2f2', '#111111', '#111111'], ['#111111', '#dd0000', '#ffce00'], 'h', '🇩🇪', ['germany', 'deutschland']),
  n('ita', 'Italie', 'ITA', ['#1f5fbf', '#ffffff', '#ffffff'], ['#0f8a3c', '#ffffff', '#ce2b37'], 'v', '🇮🇹', ['italy', 'italia']),
  n('eng', 'Angleterre', 'ENG', ['#ffffff', '#1d2f6f', '#1d2f6f'], ['#ffffff', '#ce1124', '#ffffff'], 'h', '🏴', ['england']),
  n('civ', "Côte d'Ivoire", 'CIV', ['#f77f00', '#0f8a3c', '#ffffff'], ['#f77f00', '#ffffff', '#0f8a3c'], 'v', '🇨🇮', ["cote d'ivoire", 'cote divoire', 'ivory coast', 'rci']),
  n('cmr', 'Cameroun', 'CMR', ['#0f7a3c', '#e02b35', '#f7d117'], ['#0f7a3c', '#e02b35', '#f7d117'], 'v', '🇨🇲', ['cameroon']),
  n('nga', 'Nigeria', 'NGA', ['#0f8a3c', '#ffffff', '#0f8a3c'], ['#0f8a3c', '#ffffff', '#0f8a3c'], 'v', '🇳🇬', ['naija']),
  n('jpn', 'Japon', 'JPN', ['#1b2f7a', '#ffffff', '#1b2f7a'], ['#ffffff', '#bc002d', '#ffffff'], 'v', '🇯🇵', ['japan']),
  n('mex', 'Mexique', 'MEX', ['#0f6b3a', '#ffffff', '#c8102e'], ['#0f6b3a', '#ffffff', '#c8102e'], 'v', '🇲🇽', ['mexico']),
  // 04A-BIS : République démocratique du Congo (ISO 3166 : CD / COD), surnom « les Léopards ».
  { ...n('cod', 'RD Congo', 'COD', ['#1e8fe1', '#ce1021', '#1e8fe1'], ['#007fff', '#f7d618', '#ce1021'], 'h', '🇨🇩',
    ['rdc', 'drc', 'rd congo', 'congo', 'congo kinshasa', 'congo-kinshasa', 'republique democratique du congo', 'democratic republic of the congo', 'dr congo', 'leopards']),
    nick: 'les Léopards', not: ['brazzaville'] },
];
/** Les huit nations historiques du tournoi. */
export const DEFAULT_NATIONS = ['fra', 'bra', 'arg', 'mar', 'sen', 'esp', 'por', 'alg'];
/** 04A-BIS : réserve par défaut de neuf nations ; chaque tournoi en prend huit, à tour de rôle (voir rotation.ts). */
export const DEFAULT_POOL = [...DEFAULT_NATIONS, 'cod'];
export const nationById = (id: string) => NATIONS.find((x) => x.id === id)!;

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'").trim();

/** Trouve une nation citée dans un commentaire (nom, alias, code ou emoji drapeau). */
export function findNation(text: string, allowed?: string[]): Nation | undefined {
  const t = ` ${norm(text).replace(/[^a-z0-9' ]+/g, ' ')} `;
  for (const nat of NATIONS) {
    if (allowed && !allowed.includes(nat.id)) continue;
    if (text.includes(nat.flag)) return nat;
    if (nat.not?.some((w) => t.includes(` ${norm(w)} `))) continue;
    if (nat.aliases.some((a) => t.includes(` ${norm(a).replace(/-/g, ' ')} `))) return nat;
  }
  return undefined;
}
