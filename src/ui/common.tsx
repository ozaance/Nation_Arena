import type { Nation } from '../engine/nations';
export const Flag = ({ n, className = 'flag' }: { n: Nation; className?: string }) => (
  <span className={className} style={{ flexDirection: n.dir === 'v' ? 'row' : 'column' }}>{n.stripes.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
);
export const Logo = ({ small = false }: { small?: boolean }) => (
  <div className={`logo ${small ? 'small' : ''}`}>
    <svg viewBox="0 0 64 64" aria-hidden><path d="M32 3 57 17v30L32 61 7 47V17Z" fill="#0b0b0d" stroke="#d4af37" strokeWidth="3" /><path d="M20 44V20l24 24V20" fill="none" stroke="#f3d27a" strokeWidth="5" strokeLinejoin="round" /><circle cx="32" cy="10" r="2.5" fill="#d4af37" /></svg>
    <div><b>NATIONS <em>ARENA</em></b><small>CHOOSE. PLAY. CONQUER.</small></div>
  </div>
);
export const fmtClock = (t: number) => { const s = Math.max(0, Math.floor(t)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
