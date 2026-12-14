import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { existsSync, readFile, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { VoiceEngine, type VoiceProc } from './tools/voice/engine';
import type { IncomingMessage, ServerResponse } from 'node:http';

// Relais local admin <-> diffusion via le websocket du serveur Vite (fonctionne aussi avec une source navigateur OBS).
const relay = (): Plugin => ({
  name: 'na-relay',
  configureServer(server) {
    server.ws.on('na:msg', (data) => server.ws.send('na:msg', data));
  },
});

// 04A : requête acceptée seulement si elle vient de cette machine (adresse de bouclage), vise 127.0.0.1/localhost
// (protège du « DNS rebinding ») et n'est pas émise par un autre site ouvert dans le navigateur (en-tête Origin).
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
const isLocal = (req: IncomingMessage) => {
  if (!/^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '')) return false;
  const host = req.headers.host ?? ''; if (!LOCAL_HOST.test(host)) return false;
  const origin = req.headers.origin; return !origin || origin === `http://${host}`;
};

// 04A : voix du commentateur = Piper TTS local (gratuit, hors ligne, modèle sous licence CC BY 4.0, voir docs/04A/VOIX.md).
// Le son est joué par la page : la source navigateur d'OBS le capte directement. Les voix Apple ne sont plus utilisées ici
// (licence macOS : usage personnel non commercial seulement). Sans voix installée, /__voice répond 503 et la diffusion reste muette.
const ROOT = import.meta.dirname;
const piperFiles = () => {
  try {
    const cfg = JSON.parse(readFileSync(resolve(ROOT, 'tools/voice/voix.json'), 'utf8')) as { actif: string; voix: Record<string, { modele: string }> };
    const choix = cfg.voix[process.env.NA_VOIX ?? ''] ? process.env.NA_VOIX! : cfg.actif;
    const py = resolve(ROOT, '.voice/venv/bin/python');
    return existsSync(py) && existsSync(resolve(ROOT, '.voice/models', `${cfg.voix[choix].modele}.onnx`)) ? { py, choix } : null;
  } catch { return null; }
};
const spawnPiper = (): VoiceProc | null => {
  const f = piperFiles(); if (!f) return null;
  const cp = spawn(f.py, ['-I', '-W', 'ignore', resolve(ROOT, 'tools/voice/piper_server.py'), f.choix], { stdio: ['pipe', 'pipe', 'ignore'] });
  const rl = createInterface({ input: cp.stdout! });
  cp.stdin!.on('error', () => undefined);
  return { write: (l) => { cp.stdin!.write(l); }, onLine: (cb) => { rl.on('line', cb); }, onExit: (cb) => { cp.on('exit', cb); cp.on('error', cb); }, kill: () => { cp.kill(); } };
};
const voice = (): Plugin => {
  let engine: VoiceEngine | null = null;
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/__voice')) return next();
    if (!isLocal(req)) { res.statusCode = 404; return res.end(); }
    if (!engine) { engine = new VoiceEngine(spawnPiper); process.once('exit', () => engine?.stop()); }
    const q = new URL(req.url, 'http://x').searchParams; const text = VoiceEngine.key(q.get('t') ?? '');
    if (q.has('preload') && req.method === 'POST') { // liste de phrases fixes à préparer en arrière-plan (priorité basse)
      let body = ''; req.on('data', (c: Buffer) => { body += c; if (body.length > 65536) req.destroy(); });
      req.on('end', () => { try { for (const t of (JSON.parse(body) as unknown[]).slice(0, 200)) if (typeof t === 'string') engine!.synth(t, true).catch(() => undefined); } catch { /* liste illisible ignorée */ } res.statusCode = 204; res.end(); });
      return;
    }
    if (q.has('credit')) { // crédit de la voix active (licence CC), affiché aux spectateurs
      let credit = '';
      try { const cfg = JSON.parse(readFileSync(resolve(ROOT, 'tools/voice/voix.json'), 'utf8')) as { actif: string; voix: Record<string, { credit?: string }> }; credit = (cfg.voix[process.env.NA_VOIX ?? ''] ?? cfg.voix[cfg.actif]).credit ?? ''; } catch { /* sans crédit */ }
      res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ credit }));
    }
    if (q.has('stats')) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ status: engine.status, ...engine.stats, cache: engine.cacheSize })); }
    if (!text) { res.statusCode = piperFiles() ? 204 : 503; return res.end(); } // sonde : voix installée ?
    engine.synth(text).then((buf) => {
      res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Cache-Control', 'no-store'); res.end(buf);
    }, () => { res.statusCode = 503; res.end(); });
  };
  return {
    name: 'na-voice',
    configureServer: (s) => { s.middlewares.use(handler); s.httpServer?.on('close', () => engine?.stop()); },
    configurePreviewServer: (s) => { s.middlewares.use(handler); s.httpServer?.on('close', () => engine?.stop()); },
  };
};

// 04A : fichiers privés. Seuls les personnages senegal-* sont servis, et seulement à cette machine ;
// tout le reste de private-assets/ (captures, sources, échantillons) et .voice/ renvoie 404, en développement comme en live.
const PRIVATE_OK = /^\/private-assets\/(senegal-[a-z0-9-]+\.(?:glb|png|json))$/;
const privateFiles = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
  let path = (req.url ?? '').split('?')[0];
  try { path = decodeURIComponent(path); } catch { res.statusCode = 400; return res.end(); }
  path = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  // bloque aussi les accès détournés (/@fs/…/private-assets/…, encodages) : seul le chemin exact autorisé passe
  if (!/(^|\/)(private-assets|\.voice)(\/|$)/i.test(path)) return next();
  const m = PRIVATE_OK.exec(path);
  if (!m || !isLocal(req)) { res.statusCode = 404; return res.end(); }
  readFile(resolve(ROOT, 'private-assets', m[1]), (e, buf) => {
    if (e) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', m[1].endsWith('.json') ? 'application/json' : m[1].endsWith('.png') ? 'image/png' : 'model/gltf-binary'); res.end(buf);
  });
};
const guard = (): Plugin => ({ name: 'na-private', configureServer: (s) => { s.middlewares.use(privateFiles); }, configurePreviewServer: (s) => { s.middlewares.use(privateFiles); } });

// 04A : serveur local du live (build + `vite preview`, plus fluide que le serveur de développement).
// - /__relay : relais régie <-> diffusion (flux SSE + POST), remplace le websocket du mode dev ;
// Réservé aux connexions locales (127.0.0.1 / ::1).
const live = (): Plugin => {
  const clients = new Set<ServerResponse>();
  const local = isLocal;
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    if (url.startsWith('/__relay')) {
      if (!local(req)) { res.statusCode = 404; return res.end(); }
      if (url.includes('probe')) { res.statusCode = 204; return res.end(); }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (c: Buffer) => { body += c; if (body.length > 65536) req.destroy(); });
        req.on('end', () => { const line = `data: ${body.replace(/\n/g, ' ')}\n\n`; for (const c of clients) c.write(line); res.statusCode = 204; res.end(); });
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' }); res.write(': ok\n\n');
      clients.add(res); const ping = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => { clients.delete(res); clearInterval(ping); });
      return;
    }
    next();
  };
  return { name: 'na-live', configurePreviewServer: (s) => { s.middlewares.use(handler); } };
};

export default defineConfig({
  plugins: [react(), relay(), guard(), voice(), live()],
  // 04A : serveurs limités à cette machine par défaut (plus d'exposition au Wi-Fi).
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), admin: resolve(import.meta.dirname, 'admin.html'), character: resolve(import.meta.dirname, 'character.html') } } },
  test: { environment: 'node', testTimeout: 120000 },
});
