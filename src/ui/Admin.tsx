import { useEffect, useMemo, useRef, useState } from 'react';
import { openChannel, type Msg } from '../net/channel';
import { NATIONS, DEFAULT_POOL, nationById } from '../engine/nations';
import { BOOST_INFO, BOOST_KINDS, DEFAULT_RULES, LIMITS, type ActiveBoost, type BoostKind, type GiftRule } from '../engine/boosts';
import { SimulatedLive, type LiveHandlers } from '../adapters/live';
import { Flag, Logo } from './common';

type Status = { phase: string; paused: boolean; fps: number; frameMs: number; label: string; teams?: [string, string]; score?: [number, number]; time: number; users: number; onPitch: string[]; quality: string; renderScale?: number; shadows?: boolean; drawCalls?: number; triangles?: number; cfg: { nations: string[]; pool?: string[]; regSeconds: number }; power?: { enabled: boolean; rules: GiftRule[]; active: ActiveBoost[] }; resting?: string[] };

export function Admin() {
  const [st, setSt] = useState<Status | null>(null); const [seen, setSeen] = useState(0); const [, tick] = useState(0);
  const [logs, setLogs] = useState<{ level: string; msg: string; at: number }[]>([]);
  const [sel, setSel] = useState<string[]>(DEFAULT_POOL); const [vol, setVol] = useState(0.8); const [voice, setVoice] = useState(true);
  const [user, setUser] = useState('spectateur_1'); const [text, setText] = useState('France'); const [gift, setGift] = useState('Rose');
  const [auto, setAuto] = useState(false); const [rate, setRate] = useState(3); const [reg, setReg] = useState(30);
  const [rules, setRules] = useState<GiftRule[]>(DEFAULT_RULES.map((r) => ({ ...r }))); const [pGift, setPGift] = useState('Couronne'); const [pNation, setPNation] = useState(''); const [pUser, setPUser] = useState('Ozance');
  const [elKey, setElKey] = useState(''); const [elVoice, setElVoice] = useState('');
  const sendRef = useRef<(m: Msg) => void>(() => {});
  const stRef = useRef<Status | null>(null);
  const sim = useMemo(() => new SimulatedLive(() => stRef.current?.cfg.nations.map((id) => nationById(id).name) ?? []), []);
  const h: LiveHandlers = useMemo(() => ({ onComment: (userId, name, t) => sendRef.current({ t: 'chat', userId, name, text: t }), onGift: (userId, name, g, count) => sendRef.current({ t: 'gift', userId, name, gift: g, count }) }), []);

  useEffect(() => {
    sendRef.current = openChannel((m) => {
      if (m.t === 'status') { const s = m.s as unknown as Status; stRef.current = s; setSt(s); setSeen(Date.now()); }
      if (m.t === 'log') setLogs((l) => [{ level: m.level, msg: m.msg, at: m.at }, ...l].slice(0, 200));
    });
    const i = setInterval(() => tick((x) => x + 1), 1000);
    return () => { clearInterval(i); sim.stop(); };
  }, [sim]);
  useEffect(() => { if (auto) { sim.ratePerSec = rate; sim.start(h); } else sim.stop(); }, [auto, rate, sim, h]);

  const send = (m: Msg) => sendRef.current(m);
  const cmd = (action: Extract<Msg, { t: 'cmd' }>['action']) => send({ t: 'cmd', action });
  const online = Date.now() - seen < 2000;
  const quick = (c: string) => {
    const ids = st?.onPitch ?? []; const u = sim.users.find((x) => ids.includes(x.id));
    if (u) send({ t: 'chat', userId: u.id, name: u.name, text: c }); else send({ t: 'chat', userId: user, name: user, text: c });
  };

  return (
    <div className="admin-wrap">
      <header><Logo small /><span className={`dot ${online ? 'on' : ''}`}>{online ? 'Diffusion connectée' : 'Diffusion non détectée : ouvrez / dans un autre onglet'}</span></header>
      <div className="cols">
        <section><h2>État</h2>
          {st ? <dl>
            <dt>Phase</dt><dd>{st.phase}{st.paused ? ' (pause)' : ''}</dd>
            <dt>Match</dt><dd>{st.teams ? `${st.label} · ${nationById(st.teams[0]).code} ${st.score?.[0] ?? 0} – ${st.score?.[1] ?? 0} ${nationById(st.teams[1]).code} · ${st.time}s` : '—'}</dd>
            <dt>Participants</dt><dd>{st.users} inscrits · {st.onPitch.length} sur le terrain</dd>
            <dt>Performance</dt><dd className={st.fps < 45 ? 'warn' : ''}>{st.fps} FPS · {st.frameMs} ms/frame · qualité {st.quality} · rendu {Math.round((st.renderScale ?? 1) * 100)} % · ombres {st.shadows ? 'oui' : 'non'} · {st.drawCalls ?? 0} appels GPU</dd>
          </dl> : <p>En attente…</p>}
        </section>
        <section><h2>Tournoi</h2>
          <div className="btns">
            <button className="gold" onClick={() => cmd('start')}>Nouveau tournoi</button>
            <button onClick={() => cmd('skipReg')}>Clore les inscriptions</button>
            {st?.paused ? <button onClick={() => cmd('resume')}>Reprendre</button> : <button onClick={() => cmd('pause')}>Pause</button>}
            <button onClick={() => cmd('restart')}>Relancer le match</button>
            <button className="danger" onClick={() => confirm('Effacer le classement ?') && cmd('resetBoard')}>Réinitialiser le classement</button>
          </div>
          <label>Durée des inscriptions (s) <input type="number" min={5} max={300} value={reg} onChange={(e) => setReg(+e.target.value)} /></label>
          <button onClick={() => send({ t: 'config', regSeconds: reg })}>Appliquer</button>
        </section>
        <section className="wide"><h2>Nations ({sel.length}) <small>8 par tournoi · au-delà, rotation équitable · appliqué au prochain tournoi{st?.resting?.length ? ` · au repos : ${st.resting.map((id) => nationById(id).name).join(', ')}` : ''}</small></h2>
          <div className="nats">{NATIONS.map((n) => <label key={n.id} className={sel.includes(n.id) ? 'on' : ''}><input type="checkbox" checked={sel.includes(n.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, n.id] : s.filter((x) => x !== n.id)))} /><Flag n={n} />{n.name}</label>)}</div>
          <button disabled={sel.length < 8} onClick={() => send({ t: 'config', nations: sel })}>Enregistrer la sélection (8 minimum)</button>
        </section>
        <section><h2>Son & image</h2>
          <label>Volume <input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => { setVol(+e.target.value); send({ t: 'config', volume: +e.target.value }); }} /></label>
          <label><input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); send({ t: 'config', voice: e.target.checked }); }} /> Commentateur vocal</label>
          <label>Qualité <select value={st?.quality ?? 'medium'} onChange={(e) => send({ t: 'config', quality: e.target.value })}><option value="low">Basse</option><option value="medium">Moyenne</option><option value="high">Haute</option></select></label>
          <details><summary>Voix ElevenLabs (optionnel, payant)</summary>
            <input placeholder="Clé API" type="password" value={elKey} onChange={(e) => setElKey(e.target.value)} />
            <input placeholder="Voice ID" value={elVoice} onChange={(e) => setElVoice(e.target.value)} />
            <div className="btns"><button onClick={() => send({ t: 'config', eleven: { key: elKey, voice: elVoice } })} disabled={!elKey || !elVoice}>Activer</button><button onClick={() => send({ t: 'config', eleven: null })}>Revenir à la voix locale</button></div>
          </details>
        </section>
        <section><h2>Simulation de spectateurs</h2>
          <div className="btns"><button onClick={() => sim.addUsers(5, h)}>+5 spectateurs</button><button onClick={() => sim.addUsers(25, h)}>+25 spectateurs</button></div>
          <p>{sim.users.length} spectateurs simulés</p>
          <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Commentaires automatiques</label>
          <label>Débit {rate}/s <input type="range" min={1} max={20} value={rate} onChange={(e) => setRate(+e.target.value)} /></label>
          <div className="btns"><button onClick={() => quick('TIR')}>TIR</button><button onClick={() => quick('PASSE')}>PASSE</button><button onClick={() => quick('SPRINT')}>SPRINT</button></div>
        </section>
        <section><h2>Commentaire / cadeau manuel</h2>
          <label>Pseudo <input value={user} onChange={(e) => setUser(e.target.value)} /></label>
          <label>Texte <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send({ t: 'chat', userId: user, name: user, text })} /></label>
          <button onClick={() => send({ t: 'chat', userId: user, name: user, text })}>Envoyer le commentaire</button>
          <label>Cadeau <input value={gift} onChange={(e) => setGift(e.target.value)} /></label>
          <button onClick={() => send({ t: 'gift', userId: user, name: user, gift, count: 1 })}>Simuler le cadeau</button>
        </section>
        <section className="wide power"><h2>GIFT POWER SYSTEM <small>cadeaux simulés uniquement · cadeaux réels bloqués (conformité TikTok non validée)</small></h2>
          <div className="btns">
            {st?.power?.enabled !== false
              ? <button className="danger" onClick={() => send({ t: 'power', enabled: false })}>COUPURE : désactiver tous les effets sportifs</button>
              : <button className="gold" onClick={() => send({ t: 'power', enabled: true })}>Réactiver les bonus</button>}
            <span className={`dot ${st?.power?.enabled ? 'on' : ''}`}>{st?.power ? (st.power.enabled ? 'Bonus actifs' : 'Bonus coupés (remerciements seulement)') : '—'}</span>
          </div>
          <h3>Associations cadeau → bonus <small>intensité {LIMITS.minIntensity * 100}–{LIMITS.maxIntensity * 100} %, durée {LIMITS.minDuration}–{LIMITS.maxDuration} s</small></h3>
          <table className="rules"><tbody>{rules.map((r, i) => {
            const up = (p: Partial<GiftRule>) => setRules((rs) => rs.map((x, j) => (j === i ? { ...x, ...p } : x)));
            return <tr key={i}>
              <td><input value={r.gift} onChange={(e) => up({ gift: e.target.value })} /></td>
              <td><select value={r.kind} onChange={(e) => up({ kind: e.target.value as BoostKind })}>{BOOST_KINDS.map((k) => <option key={k} value={k}>{BOOST_INFO[k].label}</option>)}</select></td>
              <td><input type="range" min={LIMITS.minIntensity * 100} max={LIMITS.maxIntensity * 100} value={Math.round(r.intensity * 100)} onChange={(e) => up({ intensity: +e.target.value / 100 })} /> {Math.round(r.intensity * 100)} %</td>
              <td><input type="range" min={LIMITS.minDuration} max={LIMITS.maxDuration} value={r.duration} onChange={(e) => up({ duration: +e.target.value })} /> {r.duration} s</td>
              <td><button onClick={() => setRules((rs) => rs.filter((_, j) => j !== i))}>×</button></td>
            </tr>; })}</tbody></table>
          <div className="btns">
            <button onClick={() => setRules((rs) => [...rs, { gift: `Cadeau ${rs.length + 1}`, kind: 'speed', intensity: 0.1, duration: 10 }])}>+ Association</button>
            <button onClick={() => setRules(DEFAULT_RULES.map((r) => ({ ...r })))}>Valeurs par défaut</button>
            <button className="gold" onClick={() => send({ t: 'power', rules })}>Appliquer les associations</button>
          </div>
          <h3>Simuler un cadeau</h3>
          <div className="btns">
            <label>Pseudo <input value={pUser} onChange={(e) => setPUser(e.target.value)} /></label>
            <label>Cadeau <select value={pGift} onChange={(e) => setPGift(e.target.value)}>{rules.map((r) => <option key={r.gift} value={r.gift}>{r.gift} → {BOOST_INFO[r.kind].label}</option>)}</select></label>
            <label>Nation soutenue <select value={pNation} onChange={(e) => setPNation(e.target.value)}>
              <option value="">celle du supporter (inscription)</option>
              {(st?.teams ?? []).map((id) => <option key={id} value={id}>{nationById(id).name} (sur le terrain)</option>)}
            </select></label>
            <button onClick={() => send({ t: 'gift', userId: `sim:${pUser}`, name: pUser, gift: pGift, count: 1, nationId: pNation || undefined, eventId: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` })}>Envoyer le cadeau simulé</button>
          </div>
          <h3>Bonus actifs ({st?.power?.active.length ?? 0})</h3>
          <div className="logs short">{st?.power?.active.length ? st.power.active.map((b) => <div key={b.id}><b style={{ color: BOOST_INFO[b.kind].color }}>{BOOST_INFO[b.kind].label}</b> {st.teams ? nationById(st.teams[b.team]).name : ''} · {Math.round(b.intensity * 100)} % · {Math.ceil(b.left)} s · {b.name} ({b.source === 'sim' ? 'simulé' : 'réel'})</div>) : <div>Aucun</div>}</div>
        </section>
        <section className="wide"><h2>Journal ({logs.filter((l) => l.level === 'error').length} erreurs)</h2>
          <div className="logs">{logs.map((l, i) => <div key={i} className={l.level}><time>{new Date(l.at).toLocaleTimeString()}</time> {l.msg}</div>)}</div>
        </section>
      </div>
    </div>
  );
}
