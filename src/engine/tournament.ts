import type { RNG } from './rng';
export interface Result { score: [number, number]; pens?: [number, number]; winner: string }
export interface Fixture { a: string; b: string; result?: Result }
export const STAGES = ['Quart de finale', 'Demi-finale', 'Finale'];

export class Tournament {
  rounds: Fixture[][] = [];
  round = 0; idx = 0; champion?: string;
  constructor(nations: string[], rng: RNG) {
    if (nations.length !== 8) throw new Error('Le tournoi requiert 8 nations');
    const s = rng.shuffle([...nations]);
    this.rounds.push([0, 2, 4, 6].map((i) => ({ a: s[i], b: s[i + 1] })));
  }
  current(): Fixture | undefined { return this.champion ? undefined : this.rounds[this.round][this.idx]; }
  stage() { return STAGES[this.round]; }
  label() { const n = this.rounds[this.round].length; return n > 1 ? `${STAGES[this.round]} ${this.idx + 1}/${n}` : STAGES[this.round]; }
  isAlive(nationId: string) { return !this.champion && this.rounds[this.round].some((f, i) => i >= this.idx ? f.a === nationId || f.b === nationId : f.result!.winner === nationId); }
  record(r: Result) {
    const f = this.current(); if (!f) throw new Error('Aucun match en cours');
    f.result = r; this.idx++;
    const cur = this.rounds[this.round];
    if (this.idx < cur.length) return;
    const winners = cur.map((x) => x.result!.winner);
    if (winners.length === 1) { this.champion = winners[0]; return; }
    const next: Fixture[] = [];
    for (let i = 0; i < winners.length; i += 2) next.push({ a: winners[i], b: winners[i + 1] });
    this.rounds.push(next); this.round++; this.idx = 0;
  }
}
