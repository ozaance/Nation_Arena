export interface KV { get(k: string): string | null; set(k: string, v: string): void }
export const memoryKV = (): KV => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) }; };
export interface NationStat { played: number; wins: number; goals: number; titles: number }
export interface ScorerStat { name: string; nationId: string; goals: number }
interface Data { nations: Record<string, NationStat>; scorers: Record<string, ScorerStat> }
const KEY = 'nations-arena:leaderboard:v1';

export class Leaderboard {
  data: Data;
  constructor(private kv: KV) {
    try { this.data = JSON.parse(kv.get(KEY) ?? '') as Data; } catch { this.data = { nations: {}, scorers: {} }; }
    this.data.nations ??= {}; this.data.scorers ??= {};
  }
  private nat(id: string) { return (this.data.nations[id] ??= { played: 0, wins: 0, goals: 0, titles: 0 }); }
  match(a: string, b: string, score: [number, number], winner: string) {
    this.nat(a).played++; this.nat(b).played++; this.nat(a).goals += score[0]; this.nat(b).goals += score[1]; this.nat(winner).wins++; this.save();
  }
  goal(userId: string, name: string, nationId: string) {
    const s = (this.data.scorers[userId] ??= { name, nationId, goals: 0 }); s.name = name; s.nationId = nationId; s.goals++; this.save();
  }
  title(id: string) { this.nat(id).titles++; this.save(); }
  topNations(n = 5) { return Object.entries(this.data.nations).sort((x, y) => y[1].titles - x[1].titles || y[1].wins - x[1].wins || y[1].goals - x[1].goals).slice(0, n); }
  topScorers(n = 5) { return Object.values(this.data.scorers).sort((a, b) => b.goals - a.goals).slice(0, n); }
  reset() { this.data = { nations: {}, scorers: {} }; this.save(); }
  private save() { this.kv.set(KEY, JSON.stringify(this.data)); }
}
