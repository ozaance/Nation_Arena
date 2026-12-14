import type { Game } from './game';
import { nationById } from '../engine/nations';
import { BOOST_INFO } from '../engine/boosts';

export interface TTSProvider { speak(text: string, urgent: boolean): Promise<void>; cancel(): void; readonly name: string }

/** Voix locale gratuite du navigateur (Web Speech API). */
export class WebSpeechTTS implements TTSProvider {
  name = 'webspeech'; volume = 1; private voice?: SpeechSynthesisVoice;
  constructor() {
    const pick = () => { const v = speechSynthesis.getVoices(); this.voice = v.find((x) => /fr/i.test(x.lang) && /Thomas|Google|Daniel|Am[eé]lie/i.test(x.name)) ?? v.find((x) => /fr/i.test(x.lang)); };
    if (typeof speechSynthesis !== 'undefined') { pick(); speechSynthesis.onvoiceschanged = pick; }
  }
  speak(text: string) {
    return new Promise<void>((res) => {
      if (typeof speechSynthesis === 'undefined' || this.volume <= 0) return res();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; u.rate = 1.12; u.pitch = 1; u.volume = this.volume; if (this.voice) u.voice = this.voice;
      u.onend = u.onerror = () => res(); speechSynthesis.speak(u);
    });
  }
  cancel() { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
}

/** 04A : voix du commentateur en diffusion = Piper TTS local (servi par /__voice, licence CC BY 4.0, voir docs/04A/VOIX.md).
 *  Le son est joué par la page, donc capté par la source navigateur d'OBS. Phrases jouées une à une (file du Commentator). */
export class LocalVoiceTTS implements TTSProvider {
  name = 'piper'; volume = 1; private audio = typeof Audio !== 'undefined' ? new Audio() : undefined; private url = ''; // un seul élément audio réutilisé
  static async available() { try { return (await fetch('/__voice?t=')).status === 204; } catch { return false; } }
  /** Prépare en arrière-plan les phrases fixes (cache du serveur), sans ralentir les phrases du direct. */
  static preload(lines: string[]) { void fetch('/__voice?preload', { method: 'POST', body: JSON.stringify(lines) }).catch(() => undefined); } // une seule requête : ne bloque pas les connexions du navigateur
  private gen = 0;
  /** Délais mesurés entre la demande d'une réplique et le début du son (ms), pour la régie. */
  readonly lat: number[] = [];
  /** Découpe en phrases : la première est jouée pendant que la suivante se calcule. Les fragments fréquents (« BUUUT ! », scores) sortent du cache. */
  async speak(text: string) {
    if (this.volume <= 0) return;
    const gen = ++this.gen; const a = this.audio;
    const get = (t: string) => fetch(`/__voice?t=${encodeURIComponent(t)}`).then((r) => { if (!r.ok) throw new Error(`voix locale ${r.status}`); return r.blob(); });
    const sents = splitSentences(text); let next = get(sents[0]);
    const t0 = performance.now(); let first = true;
    for (let i = 0; i < sents.length; i++) {
      const blob = await next; if (gen !== this.gen || !a) return; // annulée (phrase prioritaire) entre-temps
      if (i + 1 < sents.length) { next = get(sents[i + 1]); next.catch(() => undefined); } // une seule requête à la fois : la suivante se calcule pendant la lecture
      if (first) { first = false; this.lat.push(Math.round(performance.now() - t0)); if (this.lat.length > 500) this.lat.shift(); }
      if (this.url) URL.revokeObjectURL(this.url); // libère aussi la réplique précédente, même interrompue
      this.url = URL.createObjectURL(blob); a.src = this.url; a.volume = this.volume;
      await new Promise<void>((res) => { a.onended = a.onerror = a.onpause = () => res(); void a.play().catch(() => res()); });
      if (gen !== this.gen) return;
    }
  }
  cancel() { this.gen++; this.audio?.pause(); }
}

/** Découpe un commentaire en phrases (après « ! », « ? » ou « . »). */
export function splitSentences(text: string) { return text.split(/(?<=[!?.])\s+/).map((t) => t.trim()).filter(Boolean); }

/** 04A : mode silencieux de secours (diffusion sans voix autorisée disponible). */
export class SilentTTS implements TTSProvider { name = 'silence'; async speak() {} cancel() {} }

/** Option ElevenLabs (non obligatoire, non activée par défaut). La clé est fournie à l'exécution, jamais stockée dans le dépôt. */
export class ElevenLabsTTS implements TTSProvider {
  name = 'elevenlabs'; volume = 1; private audio?: HTMLAudioElement;
  constructor(private apiKey: string, private voiceId: string) {}
  async speak(text: string) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`, {
      method: 'POST', headers: { 'xi-api-key': this.apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}`);
    const url = URL.createObjectURL(await r.blob()); this.audio = new Audio(url); this.audio.volume = this.volume;
    await new Promise<void>((res) => { this.audio!.onended = this.audio!.onerror = () => res(); void this.audio!.play().catch(() => res()); });
    URL.revokeObjectURL(url);
  }
  cancel() { this.audio?.pause(); }
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** Phrases fixes, préchargées par la voix locale au démarrage de la diffusion. */
export const FIXED = {
  post: ['Sur le poteau !', 'Le cadre le sauve !'],
  penalties: 'Égalité ! Place à la séance de tirs au but !',
  registration: 'Nouveau tournoi ! Écrivez le nom de votre pays pour rejoindre une équipe !',
};
const SCORES = Array.from({ length: 36 }, (_, i) => `${Math.floor(i / 6)} à ${i % 6}`);
export const PRELOAD_LINES = ['BUUUT !', 'Coup de sifflet final !', "Coup d'envoi !", 'Champion !', ...FIXED.post, FIXED.penalties, FIXED.registration,
  ...SCORES.map((s) => `${s} !`), ...SCORES.map((s) => `${s}.`)];
export type Line = { text: string; prio: number };

/** Nation avec son article (« la France », « le Brésil ») ; surnom quand il existe (« les Léopards »). */
const ART: Record<string, string> = {
  fra: 'la France', bra: 'le Brésil', arg: "l'Argentine", mar: 'le Maroc', sen: 'le Sénégal', esp: "l'Espagne", por: 'le Portugal', alg: "l'Algérie",
  ger: "l'Allemagne", ita: "l'Italie", eng: "l'Angleterre", civ: "la Côte d'Ivoire", cmr: 'le Cameroun', nga: 'le Nigeria', jpn: 'le Japon', mex: 'le Mexique', cod: 'la RD Congo',
};
export const withArticle = (id: string) => ART[id] ?? nationById(id).name;
/** « pour la France », « pour le Brésil », « pour les Léopards » (jamais « pour le les… »). */
export const forNation = (id: string, preferNick = true) => {
  const n = nationById(id); const x = preferNick && n.nick ? n.nick : withArticle(id);
  return x.startsWith('le ') ? `pour le ${x.slice(3)}` : x.startsWith('les ') ? `pour les ${x.slice(4)}` : `pour ${x}`;
};

/** Transforme les événements réels du moteur en phrases, avec file de priorité (les lignes périmées sont abandonnées). */
export class Commentator {
  onLine: (l: Line) => void = () => {};
  enabled = true; private queue: (Line & { at: number })[] = []; private busy = false; private lastLow = 0; private token = 0;
  constructor(private game: Game, public tts: TTSProvider | null) { this.wire(); }

  private nm(pid: number) { return this.game.match?.p[pid]?.name ?? ''; }
  private nat(team: number) { return nationById(this.game.teams![team]).name; }
  say(text: string, prio = 1) {
    const now = performance.now();
    if (prio < 2 && now - this.lastLow < 2500) return; if (prio < 2) this.lastLow = now;
    this.onLine({ text, prio });
    if (prio >= 3) { this.queue = []; this.tts?.cancel(); this.busy = false; this.token++; }
    this.queue.push({ text, prio, at: now }); this.pump();
  }
  private async pump(): Promise<void> {
    if (this.busy || !this.enabled || !this.tts) { if (!this.enabled || !this.tts) this.queue = []; return; }
    const l = this.queue.shift(); if (!l) return;
    if (performance.now() - l.at > (l.prio >= 3 ? 8000 : 3500)) return this.pump();
    this.busy = true; const tk = this.token;
    try { await this.tts.speak(l.text, l.prio >= 3); } catch (e) { this.game.log('warn', `Voix : ${(e as Error).message}`); }
    if (tk !== this.token) return; // coupée par une phrase prioritaire : c'est elle qui tient la file (jamais deux voix à la fois)
    this.busy = false; this.pump();
  }
  private wire() {
    const b = this.game.bus;
    b.on('matchStart', ({ a, b: c, label }) => this.say(`${label} ! ${nationById(a).name} contre ${nationById(c).name}. Coup d'envoi !`, 3));
    b.on('shot', ({ pid, dist }) => { if (dist < 12) this.say(pick([`${this.nm(pid)} arme sa frappe !`, `Frappe de ${this.nm(pid)} !`, `${this.nm(pid)} tente sa chance !`]), 1); });
    b.on('save', ({ pid, catch: c }) => this.say(c ? pick([`Arrêt solide de ${this.nm(pid)} !`, `${this.nm(pid)} capte le ballon.`]) : pick([`Parade de ${this.nm(pid)} !`, `Quel réflexe de ${this.nm(pid)} !`]), 2));
    b.on('post', () => this.say(pick(FIXED.post), 2));
    b.on('tackle', ({ pid }) => { if (Math.random() < 0.35) this.say(`Beau tacle de ${this.nm(pid)}.`, 0); });
    b.on('dribble', ({ pid }) => this.say(pick([`${this.nm(pid)} efface son adversaire !`, `Crochet de ${this.nm(pid)} !`]), 1));
    b.on('goal', ({ team, pid, own, score }) => {
      const id = this.game.teams![team]; const nick = nationById(id).nick; // 04A-BIS : surnom (« les Léopards ») une fois sur deux
      const who = nick && Math.random() < 0.5 ? nick : this.nat(team);
      this.say(own ? `But contre son camp ! ${who.charAt(0).toUpperCase() + who.slice(1)} en profite. ${score[0]} à ${score[1]}.` : `BUUUT ! ${this.nm(pid)} marque pour ${who} ! ${score[0]} à ${score[1]} !`, 3);
    });
    b.on('penalties', () => this.say(FIXED.penalties, 3));
    b.on('penalty', ({ pid, scored }) => this.say(scored ? `${this.nm(pid)} transforme !` : `${this.nm(pid)} échoue !`, 2));
    b.on('qualified', ({ nationId, stage, result }) => {
      const s = `${result.score[0]} à ${result.score[1]}${result.pens ? `, ${result.pens[0]} à ${result.pens[1]} aux tirs au but` : ''}`;
      this.say(stage === 'Finale' ? `Coup de sifflet final ! ${s}.` : `Coup de sifflet final ! ${s}. ${nationById(nationId).name} se qualifie pour la ${stage === 'Quart de finale' ? 'demi-finale' : 'finale'} !`, 3);
    });
    b.on('champion', ({ nationId }) => setTimeout(() => this.say(`${nationById(nationId).name} remporte le tournoi NATIONS ARENA ! Champion !`, 3), 4500));
    b.on('join', ({ name, nationId, result }) => { if (result !== 'locked') this.say(`Bienvenue ${name}, qui rejoint ${nationById(nationId).name} !`, 0); });
    // 04A-BIS : chaque cadeau est remercié une seule fois : par l'annonce du bonus, ou par « Merci » s'il n'en donne pas. Ton neutre, sans pression ni promesse.
    b.on('boost', ({ boost, nationId, renewed }) => {
      const k = BOOST_INFO[boost.kind].spoken;
      this.say(renewed ? `${k} prolongé ${forNation(nationId)} ! Merci ${boost.name} !` : `${k} ${forNation(nationId)} ! Merci ${boost.name} pour ton soutien !`, 2);
    });
    b.on('boostRejected', ({ name }) => this.say(`Merci ${name} pour le cadeau !`, 1)); // cadeau sans bonus (coupure, cadeau réel, anti-spam…) : simple remerciement
    b.on('phase', ({ phase }) => { if (phase === 'registration') this.say(FIXED.registration, 3); });
  }
}
