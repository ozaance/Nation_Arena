/**
 * Adaptateur de source LIVE. Le jeu ne dépend que de cette interface.
 * - SimulatedLive : spectateurs fictifs (prototype / tests).
 * - Une future implémentation TikTok LIVE (connecteur côté serveur Node, ex. bibliothèque communautaire non officielle)
 *   devra simplement appeler onComment / onGift. Non implémentée dans ce prototype.
 */
export interface LiveHandlers { onComment(userId: string, name: string, text: string): void; onGift(userId: string, name: string, gift: string, count: number): void }
export interface LiveSource { start(h: LiveHandlers): void; stop(): void }

const PSEUDOS = ['kylian_fan', 'zizou10', 'mamadou.k', 'lea_goal', 'rayan93', 'samba_ft', 'ines.dz', 'yassine_09', 'lucas_br', 'sofia.mx', 'karim_ninja', 'tom_le_boss', 'awa.sn', 'pedro_neymar', 'nour.ma', 'jules_7', 'fatou_dkr', 'diego.arg', 'hugo.pt', 'aya_lions', 'leo_tiki', 'moussa_pro', 'emma_fc', 'adam.ultra'];

export class SimulatedLive implements LiveSource {
  private timer?: ReturnType<typeof setInterval>; users: { id: string; name: string; nation: string }[] = [];
  constructor(private nations: () => string[], public ratePerSec = 3) {}
  addUsers(n: number, h: LiveHandlers) {
    const names = this.nations();
    for (let i = 0; i < n; i++) {
      const name = `${PSEUDOS[Math.floor(Math.random() * PSEUDOS.length)]}${Math.floor(Math.random() * 99)}`;
      const u = { id: `sim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name, nation: names[Math.floor(Math.random() * names.length)] };
      this.users.push(u); h.onComment(u.id, u.name, u.nation);
    }
  }
  start(h: LiveHandlers) {
    this.stop();
    this.timer = setInterval(() => {
      if (!this.users.length) return;
      const u = this.users[Math.floor(Math.random() * this.users.length)]; const r = Math.random();
      h.onComment(u.id, u.name, r < 0.45 ? 'TIR' : r < 0.8 ? 'PASSE' : r < 0.97 ? 'SPRINT' : u.nation);
    }, 1000 / this.ratePerSec);
  }
  stop() { if (this.timer) clearInterval(this.timer); }
}
