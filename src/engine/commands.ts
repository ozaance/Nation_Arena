import { findNation, type Nation } from './nations';

export type Cmd = { type: 'join'; nation: Nation } | { type: 'shot' | 'pass' | 'sprint' };
const WORDS: [RegExp, 'shot' | 'pass' | 'sprint'][] = [
  [/^(tir|tire|tirer|shoot|frappe)\b/, 'shot'],
  [/^(passe|pass|passer)\b/, 'pass'],
  [/^(sprint|sprinte|run|cours)\b/, 'sprint'],
];

export function parseComment(text: string, allowed?: string[]): Cmd | null {
  const t = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/^[^a-z]+/, '');
  for (const [re, type] of WORDS) if (re.test(t)) return { type };
  const nation = findNation(text, allowed);
  return nation ? { type: 'join', nation } : null;
}

/** Anti-spam : délai par utilisateur et par type + plafond global par seconde. */
export class AntiSpam {
  private last = new Map<string, number>();
  private windowStart = 0; private windowCount = 0;
  constructor(public perUserMs = 1500, public joinMs = 8000, public globalPerSec = 40) {}
  allow(userId: string, kind: string, now: number): boolean {
    if (now - this.windowStart >= 1000) { this.windowStart = now; this.windowCount = 0; }
    if (this.windowCount >= this.globalPerSec) return false;
    const key = `${userId}|${kind === 'join' ? 'join' : 'cmd'}`;
    const prev = this.last.get(key) ?? -Infinity;
    if (now - prev < (kind === 'join' ? this.joinMs : this.perUserMs)) return false;
    this.last.set(key, now); this.windowCount++;
    if (this.last.size > 20000) this.last.clear();
    return true;
  }
}
