import type { Game } from './game';
import { nationById } from '../engine/nations';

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
export type Line = { text: string; prio: number };

/** Transforme les événements réels du moteur en phrases, avec file de priorité (les lignes périmées sont abandonnées). */
export class Commentator {
  onLine: (l: Line) => void = () => {};
  enabled = true; private queue: (Line & { at: number })[] = []; private busy = false; private lastLow = 0;
  constructor(private game: Game, public tts: TTSProvider | null) { this.wire(); }

  private nm(pid: number) { return this.game.match?.p[pid]?.name ?? ''; }
  private nat(team: number) { return nationById(this.game.teams![team]).name; }
  say(text: string, prio = 1) {
    const now = performance.now();
    if (prio < 2 && now - this.lastLow < 2500) return; if (prio < 2) this.lastLow = now;
    this.onLine({ text, prio });
    if (prio >= 3) { this.queue = []; this.tts?.cancel(); this.busy = false; }
    this.queue.push({ text, prio, at: now }); this.pump();
  }
  private async pump(): Promise<void> {
    if (this.busy || !this.enabled || !this.tts) { if (!this.enabled || !this.tts) this.queue = []; return; }
    const l = this.queue.shift(); if (!l) return;
    if (performance.now() - l.at > (l.prio >= 3 ? 8000 : 3500)) return this.pump();
    this.busy = true;
    try { await this.tts.speak(l.text, l.prio >= 3); } catch (e) { this.game.log('warn', `Voix : ${(e as Error).message}`); }
    this.busy = false; this.pump();
  }
  private wire() {
    const b = this.game.bus;
    b.on('matchStart', ({ a, b: c, label }) => this.say(`${label} ! ${nationById(a).name} contre ${nationById(c).name}. Coup d'envoi !`, 3));
    b.on('shot', ({ pid, dist }) => { if (dist < 12) this.say(pick([`${this.nm(pid)} arme sa frappe !`, `Frappe de ${this.nm(pid)} !`, `${this.nm(pid)} tente sa chance !`]), 1); });
    b.on('save', ({ pid, catch: c }) => this.say(c ? pick([`Arrêt solide de ${this.nm(pid)} !`, `${this.nm(pid)} capte le ballon.`]) : pick([`Parade de ${this.nm(pid)} !`, `Quel réflexe de ${this.nm(pid)} !`]), 2));
    b.on('post', () => this.say(pick(['Sur le poteau !', 'Le cadre le sauve !']), 2));
    b.on('tackle', ({ pid }) => { if (Math.random() < 0.35) this.say(`Beau tacle de ${this.nm(pid)}.`, 0); });
    b.on('dribble', ({ pid }) => this.say(pick([`${this.nm(pid)} efface son adversaire !`, `Crochet de ${this.nm(pid)} !`]), 1));
    b.on('goal', ({ team, pid, own, score }) => this.say(own ? `But contre son camp ! ${this.nat(team)} en profite. ${score[0]} à ${score[1]}.` : `BUUUT ! ${this.nm(pid)} marque pour ${this.nat(team)} ! ${score[0]} à ${score[1]} !`, 3));
    b.on('penalties', () => this.say('Égalité ! Place à la séance de tirs au but !', 3));
    b.on('penalty', ({ pid, scored }) => this.say(scored ? `${this.nm(pid)} transforme !` : `${this.nm(pid)} échoue !`, 2));
    b.on('qualified', ({ nationId, stage, result }) => {
      const s = `${result.score[0]} à ${result.score[1]}${result.pens ? `, ${result.pens[0]} à ${result.pens[1]} aux tirs au but` : ''}`;
      this.say(stage === 'Finale' ? `Coup de sifflet final ! ${s}.` : `Coup de sifflet final ! ${s}. ${nationById(nationId).name} se qualifie pour la ${stage === 'Quart de finale' ? 'demi-finale' : 'finale'} !`, 3);
    });
    b.on('champion', ({ nationId }) => setTimeout(() => this.say(`${nationById(nationId).name} remporte le tournoi NATIONS ARENA ! Champion !`, 3), 4500));
    b.on('join', ({ name, nationId, result }) => { if (result !== 'locked') this.say(`Bienvenue ${name}, qui rejoint ${nationById(nationId).name} !`, 0); });
    b.on('gift', ({ name }) => this.say(`Merci ${name} pour le cadeau !`, 1));
    b.on('phase', ({ phase }) => { if (phase === 'registration') this.say('Nouveau tournoi ! Écrivez le nom de votre pays pour rejoindre une équipe !', 3); });
  }
}
