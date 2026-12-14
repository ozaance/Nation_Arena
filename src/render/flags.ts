/**
 * Mission 03C-bis — vrais drapeaux nationaux (symboles et proportions officiels).
 * Source : Wikimedia Commons, fichiers « Flag of … .svg » (domaine public), copiés dans src/assets/flags/.
 * Les données du moteur (src/engine/nations.ts) ne sont pas modifiées : ce module les complète côté rendu.
 */
const urls = import.meta.glob('../assets/flags/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Rapport largeur / hauteur officiel de chaque drapeau. */
export const FLAG_RATIO: Record<string, number> = {
  fra: 3 / 2, bra: 10 / 7, arg: 8 / 5, mar: 3 / 2, sen: 3 / 2, esp: 3 / 2, por: 3 / 2, alg: 3 / 2,
  ger: 5 / 3, ita: 3 / 2, eng: 5 / 3, civ: 3 / 2, cmr: 3 / 2, nga: 2, jpn: 3 / 2, mex: 7 / 4,
  cod: 4 / 3, // 04A-BIS : RD Congo
};
export const flagRatio = (id: string) => FLAG_RATIO[id] ?? 3 / 2;
export const flagUrl = (id: string): string | undefined => urls[`../assets/flags/${id}.svg`];

const images = new Map<string, Promise<HTMLImageElement | null>>();
/** Image du drapeau, prête à être dessinée dans un canvas (null si absente). */
export function flagImage(id: string): Promise<HTMLImageElement | null> {
  let p = images.get(id);
  if (!p) {
    const url = flagUrl(id);
    p = !url ? Promise.resolve(null) : new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    images.set(id, p);
  }
  return p;
}
