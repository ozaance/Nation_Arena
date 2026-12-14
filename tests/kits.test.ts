import { describe, it, expect } from 'vitest';
import { DEFAULT_NATIONS } from '../src/engine/nations';
import { chooseKits, deltaE } from '../src/render/kits';

// 03C-bis : les 28 confrontations des huit nations du tournoi doivent être lisibles, gardiens compris.
const pairs: [string, string][] = [];
DEFAULT_NATIONS.forEach((a, i) => DEFAULT_NATIONS.slice(i + 1).forEach((b) => pairs.push([a, b])));

describe('tenues contrastées', () => {
  it('couvre 28 confrontations', () => expect(pairs.length).toBe(28));
  it.each(pairs)('%s / %s : maillots et gardiens distincts', (a, b) => {
    for (const [x, y] of [[a, b], [b, a]]) {
      const m = chooseKits(x, y);
      const [p, q] = m.outfield;
      expect(deltaE(p.jersey, q.jersey)).toBeGreaterThan(30);
      const kits = [p.jersey, q.jersey];
      for (const g of m.keeper) for (const c of kits) expect(deltaE(g.jersey, c)).toBeGreaterThan(25);
      expect(deltaE(m.keeper[0].jersey, m.keeper[1].jersey)).toBeGreaterThan(25);
    }
  });
});
