export interface Participant { userId: string; name: string; nationId: string; joinedAt: number; played: number }
export interface Slot { name: string; userId?: string; bot: boolean }
export type JoinResult = 'joined' | 'switched' | 'same' | 'locked';

const BOT_NAMES = ['Leo', 'Sami', 'Kofi', 'Rafa', 'Yuki', 'Ilan', 'Noa', 'Teo', 'Malik', 'Enzo', 'Ayo', 'Luca', 'Nilo', 'Omar', 'Zack', 'Ivo', 'Adi', 'Bako'];
/** Ordre d'attribution des postes aux spectateurs : attaquant d'abord, gardien en dernier. Index = rôle (0 GK,1 DEF,2 MG,3 MD,4 ATT) */
const HUMAN_ROLE_ORDER = [4, 2, 3, 1, 0];

export class Roster {
  readonly users = new Map<string, Participant>();
  private seq = 0;
  register(userId: string, name: string, nationId: string, canSwitch: boolean): JoinResult {
    const p = this.users.get(userId);
    if (p) {
      p.name = name;
      if (p.nationId === nationId) return 'same';
      if (!canSwitch) return 'locked';
      p.nationId = nationId; p.played = 0; p.joinedAt = this.seq++;
      return 'switched';
    }
    this.users.set(userId, { userId, name, nationId, joinedAt: this.seq++, played: 0 });
    return 'joined';
  }
  members(nationId: string) { return [...this.users.values()].filter((p) => p.nationId === nationId); }
  /** Rotation équitable : les moins utilisés d'abord, puis ordre d'inscription. Complète avec des joueurs virtuels. */
  lineup(nationId: string, code: string, seed = 0): Slot[] {
    const chosen = this.members(nationId).sort((a, b) => a.played - b.played || a.joinedAt - b.joinedAt).slice(0, 5);
    chosen.forEach((p) => p.played++);
    const slots: Slot[] = new Array(5);
    chosen.forEach((p, i) => { slots[HUMAN_ROLE_ORDER[i]] = { name: p.name, userId: p.userId, bot: false }; });
    let b = seed;
    for (let r = 0; r < 5; r++) if (!slots[r]) slots[r] = { name: `${BOT_NAMES[(b++ * 7 + code.charCodeAt(0)) % BOT_NAMES.length]} ${code}`, bot: true };
    return slots;
  }
  clear() { this.users.clear(); }
}
