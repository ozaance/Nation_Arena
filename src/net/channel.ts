/** Canal admin <-> diffusion. En dev : relais websocket du serveur Vite (marche entre navigateurs et OBS). Sinon : BroadcastChannel (même navigateur). */
export type Msg =
  | { t: 'cmd'; action: 'start' | 'pause' | 'resume' | 'restart' | 'skipReg' | 'resetBoard' }
  | { t: 'chat'; userId: string; name: string; text: string }
  | { t: 'gift'; userId: string; name: string; gift: string; count: number }
  | { t: 'config'; nations?: string[]; volume?: number; voice?: boolean; quality?: string; regSeconds?: number; eleven?: { key: string; voice: string } | null }
  | { t: 'status'; s: Record<string, unknown> }
  | { t: 'log'; level: string; msg: string; at: number };

const id = Math.random().toString(36).slice(2);
export function openChannel(onMsg: (m: Msg) => void) {
  const hot = import.meta.hot;
  if (hot) {
    hot.on('na:msg', (d: { from: string; m: Msg }) => { if (d.from !== id) onMsg(d.m); });
    return (m: Msg) => hot.send('na:msg', { from: id, m });
  }
  const bc = new BroadcastChannel('nations-arena'); bc.onmessage = (e) => onMsg(e.data as Msg);
  return (m: Msg) => bc.postMessage(m);
}
