import { useEffect, useRef, useState } from 'react';
import { Game, type GPhase } from '../game/game';
import { Arena, type Quality } from '../render/arena';
import { StadiumAudio } from '../render/audio';
import { Commentator, WebSpeechTTS, ElevenLabsTTS, LocalVoiceTTS, SilentTTS, PRELOAD_LINES, type TTSProvider } from '../game/commentator';
import { openChannel, type Msg } from '../net/channel';
import { nationById, type Nation } from '../engine/nations';
import { MATCH_SECONDS } from '../engine/sim';
import type { Fixture } from '../engine/tournament';
import { BOOST_INFO, LIMITS, STATS, type BoostKind } from '../engine/boosts';
import { Flag, Logo, fmtClock } from './common';

interface Hud {
  phase: GPhase; left: number; teams?: [Nation, Nation]; score: [number, number]; clock: number; label: string; mphase?: string;
  pens?: [boolean[], boolean[]]; counts: Record<string, number>; rounds: Fixture[][]; champion?: Nation; replay: boolean; paused: boolean;
  scorers: { name: string; nationId: string; goals: number }[]; result?: { a: Nation; b: Nation; score: [number, number]; pens?: [number, number]; winner: Nation; stage: string };
  nations: Nation[]; audioLocked: boolean;
  /** 04A-BIS : bonus actifs (transparence : qui, quelle nation, quel bonus, quelle puissance, combien de temps) et nations au repos. */
  boosts: { id: number; kind: BoostKind; nation: Nation; name: string; power: number; left: number; duration: number }[]; resting: Nation[];
}
type Feed = { id: number; text: string; kind: string };
/** Mode diffusion (OBS / TikTok LIVE Studio) : `?diffusion=1` masque le bouton d'activation du son. */
const broadcast = typeof location !== 'undefined' && new URLSearchParams(location.search).has('diffusion');
let audioClicked = false;
let currentArena: { kits: { outfield: { jersey: string }[] } | null } | null = null;
const arenaKits = () => currentArena?.kits?.outfield.map((k) => k.jersey);
let fid = 0;

/** 04A : résumé des délais de la voix (ms) envoyé à la régie. */
const latStats = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return { n: s.length, moy: s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0, p95: s[Math.floor(s.length * 0.95)] ?? 0, max: s.at(-1) ?? 0 }; };

export function Viewer() {
  const host = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [banner, setBanner] = useState<{ id: number; title: string; sub: string; color: string; sm?: boolean } | null>(null);
  const [line, setLine] = useState('');
  const [voiceCredit, setVoiceCredit] = useState(''); // 04A : crédit CC de la voix, visible des spectateurs

  useEffect(() => {
    const kv = { get: (k: string) => localStorage.getItem(k), set: (k: string, v: string) => localStorage.setItem(k, v) };
    const game = new Game(kv); const params = new URLSearchParams(location.search);
    const arena = new Arena(host.current!, game, (params.get('q') as Quality) || 'medium');
    const audio = new StadiumAudio(game); audio.start();
    const web = new WebSpeechTTS(); const com = new Commentator(game, web);
    // 04A : en diffusion, seule la voix Piper locale (licence CC BY 4.0) est utilisée, sinon silence. Jamais la voix du navigateur :
    // sur Mac elle utilise les voix Apple, réservées à un usage personnel non commercial (tests privés hors diffusion uniquement).
    const local = new LocalVoiceTTS(); let voiceOut: TTSProvider = web;
    if (broadcast) {
      com.tts = voiceOut = local;
      void LocalVoiceTTS.available().then((ok) => {
        if (ok) { LocalVoiceTTS.preload(PRELOAD_LINES); void fetch('/__voice?credit').then((r) => r.json()).then((j: { credit?: string }) => setVoiceCredit(j.credit ?? '')).catch(() => undefined); }
        else { const silent = new SilentTTS(); if (com.tts === local) com.tts = silent; voiceOut = silent; game.log('warn', 'Voix du commentateur indisponible : diffusion sans voix.'); }
        Object.assign(window, { __naVoice: com.tts?.name });
      });
    }
    if (broadcast) document.body.classList.add('diffusion');
    let lastResult: Hud['result']; const logs: { level: string; msg: string; at: number }[] = [];
    const push = (text: string, kind: string) => { const id = ++fid; setFeed((f) => [...f.slice(-4), { id, text, kind }]); setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 4500); };
    const flash = (title: string, sub: string, color: string, ms = 3800, sm = false) => { const id = ++fid; setBanner({ id, title, sub, color, sm }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); };
    const name = (pid: number) => game.match?.p[pid]?.name ?? '';
    const b = game.bus;
    com.onLine = (l) => setLine(l.text);
    b.on('goal', ({ team, pid, own }) => { const n = nationById(game.teams![team]); flash('BUT !', own ? `Contre son camp · ${n.name}` : `${name(pid)} · ${n.name}`, n.kit[0], 4200); });
    b.on('cmd', ({ userId, cmd, ok }) => { const p = game.match?.playerOf(userId); if (p) push(`${p.name} → ${cmd === 'shot' ? 'TIR' : cmd === 'pass' ? 'PASSE' : 'SPRINT'}${ok ? '' : ' (indispo)'}`, ok ? 'cmd' : 'off'); });
    b.on('join', ({ name: n, nationId, result }) => push(result === 'locked' ? `${n} reste avec son équipe` : `${n} rejoint ${nationById(nationId).name}`, 'join'));
    b.on('boost', ({ boost, nationId, renewed }) => { const i = BOOST_INFO[boost.kind]; const n = nationById(nationId); flash(i.label, `${n.nick ? n.nick.replace(/^les /, 'Les ') : n.name}${renewed ? ' · prolongé' : ''} · merci ${boost.name}`, i.color, 2600, true); });
    b.on('boostRejected', (r) => flash('MERCI !', `${r.name} · ${r.gift}`, '#d4af37', 3000)); // cadeau sans bonus : remerciement seul (un par cadeau)
    b.on('boostRejected', (r) => logs.push({ level: 'info', msg: `Cadeau ${r.source === 'sim' ? 'simulé' : 'réel'} de ${r.name} (${r.gift}) sans bonus : ${r.reason}`, at: Date.now() }));
    b.on('penalties', () => flash('TIRS AU BUT', 'Égalité à la fin du temps réglementaire', '#ffffff', 2500));
    b.on('qualified', ({ result, stage, a, b: c }) => { lastResult = { a: nationById(a), b: nationById(c), score: result.score, pens: result.pens, winner: nationById(result.winner), stage }; });
    b.on('log', (l) => logs.push({ ...l, at: Date.now() }));
    window.addEventListener('error', (e) => logs.push({ level: 'error', msg: e.message, at: Date.now() }));

    const send = openChannel((m: Msg) => {
      try {
        if (m.t === 'chat') game.chat(m.userId, m.name, m.text);
        else if (m.t === 'gift') game.simulatedGift(m.userId, m.name, m.gift, m.count, { nationId: m.nationId, eventId: m.eventId });
        else if (m.t === 'power') { if (m.rules !== undefined) game.setPowerRules(m.rules); if (m.enabled !== undefined) game.setPowerEnabled(m.enabled); }
        else if (m.t === 'cmd') {
          if (m.action === 'start') game.startTournament(); else if (m.action === 'pause') game.paused = true; else if (m.action === 'resume') game.paused = false;
          else if (m.action === 'restart') game.restartMatch(); else if (m.action === 'skipReg') game.skipRegistration(); else if (m.action === 'resetBoard') game.board.reset();
          game.log('info', `Régie : ${m.action}`);
        } else if (m.t === 'config') {
          if (m.nations && m.nations.length >= 8) game.cfg.pool = [...new Set(m.nations)]; // réserve (8 nations ou plus, rotation équitable)
          if (m.regSeconds) game.cfg.regSeconds = m.regSeconds;
          if (m.volume !== undefined) { audio.setVolume(m.volume); web.volume = local.volume = m.volume; }
          if (m.voice !== undefined) com.enabled = m.voice;
          if (m.quality) arena.setQuality(m.quality as Quality);
          if (m.eleven !== undefined) com.tts = m.eleven ? new ElevenLabsTTS(m.eleven.key, m.eleven.voice) : voiceOut;
        }
      } catch (e) { logs.push({ level: 'error', msg: (e as Error).message, at: Date.now() }); }
    });

    let raf = 0, last = performance.now(), frames = 0, fps = 0, fpsT = 0, frameMs = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const t0 = performance.now();
      try { game.update(dt); arena.frame(dt); audio.update(dt); } catch (e) { logs.push({ level: 'error', msg: (e as Error).stack ?? String(e), at: Date.now() }); }
      frameMs = frameMs * 0.9 + (performance.now() - t0) * 0.1; frames++; fpsT += dt; if (fpsT >= 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    };
    raf = requestAnimationFrame(loop);
    const onResize = () => arena.resize(); window.addEventListener('resize', onResize);
    const unlock = () => { audioClicked = true; audio.start(); }; window.addEventListener('pointerdown', unlock);

    const hudT = setInterval(() => {
      const m = game.match, t = game.tournament, counts: Record<string, number> = {};
      for (const id of game.cfg.nations) counts[id] = game.roster.members(id).length;
      setHud({
        phase: game.phase, left: game.cfg.regSeconds - game.phaseT, teams: game.teams ? [nationById(game.teams[0]), nationById(game.teams[1])] : undefined,
        score: m ? m.score : [0, 0], clock: m ? Math.min(m.time, MATCH_SECONDS) : 0, label: t?.current() ? t.label() : t?.champion ? 'Finale' : '', mphase: m?.phase,
        pens: m?.pen?.kicks, counts, rounds: t?.rounds ?? [], champion: t?.champion ? nationById(t.champion) : undefined, replay: arena.replaying, paused: game.paused,
        scorers: game.board.topScorers(3), result: lastResult, nations: game.cfg.nations.map(nationById), audioLocked: !audioClicked && audio.ctx?.state !== 'running',
        boosts: game.phase === 'match' && m && game.teams ? m.boosts.active.map((x) => ({ id: x.id, kind: x.kind, nation: nationById(game.teams![x.team]), name: x.name, power: Math.round(x.intensity * 100), left: x.left, duration: x.duration })) : [],
        resting: game.resting.map(nationById),
      });
    }, 100);
    const stT = setInterval(() => {
      const m = game.match;
      send({ t: 'status', s: { phase: game.phase, paused: game.paused, fps: Math.round(fps), frameMs: +frameMs.toFixed(2), label: game.tournament?.current() ? game.tournament.label() : '', teams: game.teams, score: m?.score, time: m ? Math.round(m.time) : 0, users: game.roster.users.size, onPitch: m ? m.p.filter((p) => !p.bot).map((p) => p.userId) : [], quality: arena.quality, renderScale: arena.renderScale, shadows: arena.shadowsActive, drawCalls: arena.drawCalls, triangles: arena.triangles, gpuMem: (({ geometries, textures }) => ({ geometries, textures }))(arena.metrics()), voice: { name: com.tts?.name, ...latStats(local.lat) }, power: { enabled: game.power.enabled, rules: game.power.rules, active: m?.boosts.active ?? [], mods: m?.boosts.mods ?? null }, resting: game.resting, cfg: game.cfg } });
      while (logs.length) { const l = logs.shift()!; send({ t: 'log', ...l }); }
    }, 500);
    if (params.get('reg')) game.cfg.regSeconds = +params.get('reg')!;
    Object.assign(window, { naMetrics: () => arena.metrics() }); currentArena = arena; // diagnostic perf (lecture seule)
    if (params.get('autostart') !== '0') game.startTournament();
    // 04A-BIS : démonstration (cadeaux SIMULÉS uniquement) — ?demoGifts=12 : un cadeau toutes les 12 s de match ;
    // ?demoKind=super limite à un bonus, ?demoNation=cod favorise une nation quand elle joue.
    const demoEvery = +(params.get('demoGifts') ?? 0); let demoT = 0, demoN = 0;
    const demoT0 = demoEvery > 0 ? setInterval(() => {
      if (game.phase !== 'match' || !game.teams || game.match?.phase !== 'play') return;
      demoT += 1; if (demoT < demoEvery) return; demoT = 0;
      const kind = params.get('demoKind'); const rules = game.power.rules.filter((r) => !kind || r.kind === kind); if (!rules.length) return;
      const pref = params.get('demoNation'); const team = pref && game.teams.includes(pref) ? pref : game.teams[demoN % 2];
      const pseudos = ['Ozance', 'awa.sn', 'leo_tiki', 'nour.ma', 'diego.arg', 'fatou_dkr', 'kylian_fan', 'moussa_pro'];
      demoN++; game.simulatedGift(`demo-${demoN % 8}`, pseudos[demoN % pseudos.length], rules[demoN % rules.length].gift, 1, { nationId: team, eventId: `demo-${demoN}` });
    }, 1000) : 0;
    for (let i = 0; i < +(params.get('sim') ?? 0) * 60; i++) game.update(1 / 60); // outil de debug : avance rapide
    return () => { cancelAnimationFrame(raf); clearInterval(hudT); clearInterval(stT); if (demoT0) clearInterval(demoT0); window.removeEventListener('resize', onResize); window.removeEventListener('pointerdown', unlock); arena.dispose(); };
  }, []);

  const h = hud;
  return (
    <div className="stage-wrap">
      <div className="stage">
        <div className="gl" ref={host} />
        <div className="vignette" />
        {h && (
          <div className="hud">
            <div className="top"><Logo small /></div>
            {h.phase === 'match' && h.teams && (
              <div className="scoreboard">
                <div className="team"><Flag n={h.teams[0]} /><span>{h.teams[0].code}</span></div>
                <div className="score"><b>{h.score[0]}</b><div className="clock">{h.mphase === 'penalties' ? 'T.A.B.' : fmtClock(h.clock)}<small>{h.label}</small></div><b>{h.score[1]}</b></div>
                <div className="team r"><span>{h.teams[1].code}</span><Flag n={h.teams[1]} /></div>
                <div className="bar" style={{ background: `linear-gradient(90deg, ${arenaKits()?.[0] ?? h.teams[0].kit[0]} 0 50%, ${arenaKits()?.[1] ?? h.teams[1].kit[0]} 50%)` }} />
              </div>
            )}
            {h.boosts.length > 0 && (
              <div className="boosts">{h.boosts.slice(-4).map((x) => (
                <div key={x.id} className="bst" style={{ ['--c' as string]: BOOST_INFO[x.kind].color }}>
                  <Flag n={x.nation} /><b>{BOOST_INFO[x.kind].label}</b><span>+{x.kind === 'super' ? `${Math.round(x.power * LIMITS.superShare)} % ×${STATS.length}` : `${x.power} %`} {BOOST_INFO[x.kind].desc} · {x.name}</span>
                  <small>{Math.ceil(Math.max(0, x.left))} s</small><i style={{ width: `${Math.max(0, Math.min(1, x.left / x.duration)) * 100}%` }} />
                </div>))}
              </div>
            )}
            {h.pens && h.mphase === 'penalties' && (
              <div className="pens">{[0, 1].map((t) => <div key={t}><span>{h.teams![t].code}</span>{Array.from({ length: Math.max(5, h.pens![t].length) }, (_, i) => <i key={i} className={h.pens![t][i] === undefined ? '' : h.pens![t][i] ? 'ok' : 'ko'} />)}</div>)}</div>
            )}
            <div className="howto"><span>Écris <b>ton pays</b> pour jouer</span><span className="cmds"><b>TIR</b><b>PASSE</b><b>SPRINT</b></span></div>
            {h.replay && <div className="replay">RALENTI</div>}
            {h.paused && <div className="replay">PAUSE</div>}
            {banner && <div key={banner.id} className={`banner${banner.sm ? ' sm' : ''}`} style={{ ['--c' as string]: banner.color }}><b>{banner.title}</b><span>{banner.sub}</span></div>}

            {h.phase === 'registration' && (
              <div className="panel reg">
                <h2>INSCRIPTIONS <em>{Math.max(0, Math.ceil(h.left))}s</em></h2>
                <p>Commente le nom de ta nation pour entrer sur le terrain</p>
                <div className="grid">{h.nations.map((n) => <div key={n.id} className="nat"><Flag n={n} /><b>{n.name}</b><span>{h.counts[n.id] ?? 0}</span></div>)}</div>
                {h.resting.length > 0 && <p className="resting">Au repos ce tournoi : {h.resting.map((n) => n.name).join(', ')} · rotation équitable</p>}
                {voiceCredit && <p className="credit">{voiceCredit}</p>}
                {h.scorers.length > 0 && <div className="mini"><h3>Meilleurs buteurs</h3>{h.scorers.map((s, i) => <div key={i}><span>{i + 1}. {s.name}</span><b>{s.goals}</b></div>)}</div>}
              </div>
            )}
            {h.phase === 'prematch' && h.rounds.length > 0 && <Prematch h={h} />}
            {h.phase === 'postmatch' && h.result && (
              <div className="panel res">
                <h3>{h.result.stage} · Score final</h3>
                <div className="vs"><Flag n={h.result.a} /><b>{h.result.score[0]} – {h.result.score[1]}</b><Flag n={h.result.b} /></div>
                {h.result.pens && <p>T.A.B. {h.result.pens[0]} – {h.result.pens[1]}</p>}
                <h2>{h.result.winner.name} <em>{h.result.stage === 'Finale' ? 'CHAMPION' : 'QUALIFIÉ'}</em></h2>
              </div>
            )}
            {h.phase === 'ceremony' && h.champion && (
              <div className="champ"><small>VAINQUEUR DU TOURNOI</small><Flag n={h.champion} className="flag big" /><b>{h.champion.name}</b><em>CHOOSE. PLAY. CONQUER.</em></div>
            )}
            <div className="feed">{feed.map((f) => <div key={f.id} className={`fi ${f.kind}`}>{f.text}</div>)}</div>
            {line && <div className="subtitle" key={line}>{line}</div>}
            {h.audioLocked && !broadcast && <div className="unlock">Cliquer pour activer le son</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function Prematch({ h }: { h: Hud }) {
  const cur = h.rounds[h.rounds.length - 1].find((f) => !f.result) ?? h.rounds[h.rounds.length - 1][0];
  const a = nationById(cur.a), b = nationById(cur.b);
  return (
    <div className="panel pre">
      <h3>{h.label}</h3>
      <div className="vs big"><div><Flag n={a} /><b>{a.name}</b></div><em>VS</em><div><Flag n={b} /><b>{b.name}</b></div></div>
      <div className="bracket">{h.rounds.map((r, i) => <div key={i} className="col">{r.map((f, j) => <div key={j} className={`fx ${f === cur ? 'cur' : ''}`}><span className={f.result?.winner === f.a ? 'w' : ''}>{nationById(f.a).code}</span><span className={f.result?.winner === f.b ? 'w' : ''}>{nationById(f.b).code}</span></div>)}</div>)}</div>
    </div>
  );
}
