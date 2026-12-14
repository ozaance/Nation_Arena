/**
 * 04A-BIS — rotation équitable des nations : la réserve peut compter plus de huit nations (neuf avec la RDC),
 * mais un tournoi se joue toujours à huit. À chaque tournoi, les nations « au repos » changent à tour de rôle :
 * sur une réserve de 9, chaque nation est au repos exactement une fois tous les 9 tournois.
 */
export function pickEight(pool: string[], round: number): { nations: string[]; resting: string[] } {
  const ids = [...new Set(pool)];
  if (ids.length < 8) throw new Error('Il faut au moins 8 nations');
  const out = ids.length - 8; if (!out) return { nations: ids, resting: [] };
  const n = ids.length; const start = (((round * out) % n) + n) % n;
  const resting = Array.from({ length: out }, (_, k) => ids[(start + k) % n]);
  return { nations: ids.filter((id) => !resting.includes(id)), resting };
}
