/** Canal admin <-> diffusion. En dev : relais websocket du serveur Vite (marche entre navigateurs et OBS). Build local (04A) : relais /__relay du serveur de live. Sinon : BroadcastChannel (même navigateur). */
export type Msg =
  | { t: 'cmd'; action: 'start' | 'pause' | 'resume' | 'restart' | 'skipReg' | 'resetBoard' }
  | { t: 'chat'; userId: string; name: string; text: string }
  // Cadeau SIMULÉ uniquement (régie) : aucun message du canal ne peut produire un cadeau réel.
  | { t: 'gift'; userId: string; name: string; gift: string; count: number; nationId?: string; eventId?: string }
  // 04A-BIS : GIFT POWER SYSTEM (activation / coupure immédiate, associations cadeau → bonus)
  | { t: 'power'; enabled?: boolean; rules?: unknown }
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
  // 04A : serveur local du live (build) : relais /__relay entre navigateurs et OBS ; sinon BroadcastChannel (même navigateur).
  let relay = false;
  void fetch('/__relay?probe').then((r) => {
    if (r.status !== 204) return;
    relay = true; bc.close();
    const es = new EventSource('/__relay');
    es.onmessage = (e) => { try { const d = JSON.parse(e.data) as { from: string; m: Msg }; if (d.from !== id) onMsg(d.m); } catch { /* message illisible ignoré */ } };
  }).catch(() => undefined);
  return (m: Msg) => { if (relay) void fetch('/__relay', { method: 'POST', body: JSON.stringify({ from: id, m }) }).catch(() => undefined); else bc.postMessage(m); };
}
