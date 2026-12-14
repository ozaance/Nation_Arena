import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { F } from '../engine/sim';
import { nationById, type Nation } from '../engine/nations';
import { BOOST_INFO } from '../engine/boosts';
import type { Game } from '../game/game';
import { Stadium } from './stadium';
import { chooseKits, deltaE, type Kit, type MatchKits } from './kits';
import { loadSenegal, setSenegalLite, SenegalCharacter, SKIN_PRESETS, type HeroMotion, type SenegalAsset, type KitColours } from '../character/senegal';

export type Quality = 'low' | 'medium' | 'high';
/** Caméra de match 9:16 (03C) : derrière l'action, regard vers la tribune d'honneur (+x) et le trophée. */
const CAM = { lead: 0.35, latFollow: 0.55, latMax: 5, speed: 2.4, fov: 50, back: 13.5, h: 9.2, side: 1.6, latK: 0.8, ahead: 7.5, lookY: 2.4, fovGoal: 44, backGoal: 10.5, hGoal: 9.5, aheadGoal: 3.5 };
{ const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('cam'); if (q) for (const kv of q.split(',')) { const [k, v] = kv.split(':'); if (k in CAM) (CAM as Record<string, number>)[k] = Number(v); } }
/** Plans fixes pour captures et futurs plans cinématiques (?shot=…) : position, cible, fov. */
const SHOTS: Record<string, number[]> = {
  general: [-38, 26, 0, 6, 2, 0, 58], stands: [-4, 5, -5, 30, 6.5, 0, 52], pitch: [-12.5, 1.5, -5.5, -17, 0.2, -10.5, 50], goal: [9, 3.2, 6, 17, 1.2, 0, 48],
};
const SHOT = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('shot') ?? '';
const HERO_SCALE = 1.25; // personnage 1,70 m → gabarit des joueurs procéduraux
const NF = 9; // x z dir run speed celebrate sad dive kickT
interface Snap { p: Float32Array; b: [number, number, number, number]; owner: number }
const SKINS = ['#f1c7a5', '#d9a47c', '#b07a52', '#8a5a3a', '#5e3b26', '#e8b890'];
const HAIRS = ['#1b1410', '#3a2516', '#0d0d0d', '#6b4a2b', '#c9a15a', '#222'];

/** 04A-BIS : anneau des bonus (géométrie partagée, un matériau par équipe : coût négligeable). */
const AURA_GEO = new THREE.RingGeometry(0.62, 0.86, 40);
const AURA_MAT = [0, 1].map(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));

/** 04A : ombre de contact partagée par tous les joueurs (créée une fois au lieu de 10 par match). */
const BLOB_GEO = new THREE.PlaneGeometry(1.25, 1.25);

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

interface PlayerRig { g: THREE.Group; body: THREE.Group; head: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; mouth: THREE.Mesh; details: THREE.Group; label: CSS2DObject; tag: HTMLDivElement; hero?: SenegalCharacter; motion?: HeroMotion;
  /** 03D : geste ponctuel imposé par un événement (passe, frappe, tacle, arrêt) et sa durée restante ; vitesse lissée. */
  act?: HeroMotion; actT?: number; spd?: number;
  /** 04A-BIS : anneau lumineux sous le joueur quand son équipe a un bonus actif. */
  aura?: THREE.Mesh }

export class Arena {
  renderer: THREE.WebGLRenderer; labels = new CSS2DRenderer(); scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 400);
  private camPos = new THREE.Vector3(-30, 30, 0); private camLook = new THREE.Vector3();
  private rigs: PlayerRig[] = []; private ball!: THREE.Mesh; private ballShadow!: THREE.Mesh; private ownerRing!: THREE.Mesh;
  stadium!: Stadium; private heroAsset: SenegalAsset | null = null;
  /** Tenues retenues pour le match en cours (domicile/extérieur au meilleur contraste). */
  kits: MatchKits | null = null;
  private confetti!: THREE.InstancedMesh; private conf: Float32Array = new Float32Array(0); private confOn = 0;
  private trophy!: THREE.Group; private sun!: THREE.DirectionalLight;
  private hist: Snap[] = []; private replay: Snap[] | null = null; private replayT = 0; private goalAt = -1;
  private teamsKey = ''; private t = 0; excitement = 0.2; replaying = false;
  private matGeo = new Map<string, THREE.MeshStandardMaterial>();
  private numberMats = new Map<number, THREE.MeshBasicMaterial>();
  private dummy = new THREE.Object3D();
  private basePixelRatio = 1;
  private perfStart = 0; private perfFrames = 0; private adaptiveStep = 0;
  renderScale = 1;
  get shadowsActive() { return this.renderer.shadowMap.enabled; }
  get drawCalls() { return this.renderer.info.render.calls; }
  get triangles() { return this.renderer.info.render.triangles; }
  /** Mesures de diagnostic (03C) : résolution interne, appels, triangles, mémoire GPU suivie par three.js. */
  metrics() {
    const i = this.renderer.info, c = this.renderer.domElement;
    return { width: c.width, height: c.height, pixelRatio: +this.renderer.getPixelRatio().toFixed(2), renderScale: this.renderScale, shadows: this.shadowsActive,
      calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, heroes: this.rigs.filter((r) => r.hero).length,
      crowd: this.stadium.stats.crowd, phase: this.game.phase, programs: this.renderer.info.programs?.length ?? 0, simPhase: this.game.match?.phase ?? '', replay: this.replaying };
  }

  constructor(private host: HTMLElement, private game: Game, public quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.labels.domElement.className = 'labels'; host.appendChild(this.labels.domElement);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.background = canvasTex(4, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#020308'); g.addColorStop(0.6, '#0b1224'); g.addColorStop(1, '#1a1a28'); c.fillStyle = g; c.fillRect(0, 0, 4, 256); });
    this.scene.fog = new THREE.Fog('#1b1240', 95, 230);
    this.buildLights(); this.stadium = new Stadium(quality); this.scene.add(this.stadium.group);
    this.buildBall(); this.buildConfetti(); this.buildTrophy();
    // Personnage Sénégal privé (essais locaux uniquement) : absent du build, repli automatique sur les joueurs procéduraux.
    if (new URLSearchParams(location.search).get('chars') !== 'proc') loadSenegal('match').then((a) => { if (a) { this.heroAsset = a; this.teamsKey = ''; } }).catch(() => undefined);
    this.setQuality(quality); this.resize();
    game.bus.on('goal', () => { this.goalAt = this.t; this.excitement = 1; this.burst(260, game.match!.ball.x, 3, game.match!.ball.z); });
    game.bus.on('save', (e) => { this.excitement = Math.max(this.excitement, 0.7); if (e.catch) this.act(e.pid, 'catch', 0.85); });
    game.bus.on('shot', (e) => { this.excitement = Math.max(this.excitement, 0.55); this.act(e.pid, 'shot', 0.62); });
    // 03D : gestes synchronisés sur les événements du moteur (rendu seul, aucune influence sur la simulation).
    game.bus.on('pass', (e) => this.act(e.from, 'pass', 0.48));
    game.bus.on('tackle', (e) => this.act(e.pid, 'slide', 0.62));
    game.bus.on('goal', (e) => { if (!e.own && game.match?.phase !== 'penalties') { this.scorer = e.pid; this.goalsBy.set(e.pid, (this.goalsBy.get(e.pid) ?? 0) + 1); } else this.scorer = -1; });
    game.bus.on('matchStart', () => { this.goalsBy.clear(); this.scorer = -1; });
    game.bus.on('champion', () => setTimeout(() => this.burst(600, 0, 9, 0), 1200));
    game.bus.on('gift', () => this.burst(120, 0, 8, 0));
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.basePixelRatio = Math.min(devicePixelRatio, q === 'low' ? 0.8 : q === 'medium' ? 1.25 : 2);
    this.renderScale = 1; this.adaptiveStep = 0; this.perfStart = 0; this.perfFrames = 0;
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = q === 'high'; this.sun.castShadow = q === 'high';
    this.stadium.setQuality(q);
    this.setHeroLite(q !== 'high'); // visuellement quasi identique à distance de match
    for (const rig of this.rigs) rig.details.visible = q !== 'low';
    this.resize();
  }
  /** 03C-bis (perf) : matériau allégé des héros (le matériau PBR complet est le principal coût GPU sur Intel HD 6000). */
  private heroLite = false;
  private setHeroLite(v: boolean) {
    if (v === this.heroLite) return;
    this.heroLite = v; setSenegalLite(v);
    if (this.rigs.some((r) => r.hero)) this.teamsKey = ''; // reconstruit les héros au prochain frame
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.labels.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  private mat(color: string, rough = 0.6, metal = 0, emissive?: string) {
    const k = `${color}|${rough}|${metal}|${emissive}`; let m = this.matGeo.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive: emissive ?? '#000', emissiveIntensity: emissive ? 1 : 0 }); this.matGeo.set(k, m); }
    return m;
  }

  // ---------- construction du stade ----------
  private buildLights() {
    this.scene.add(new THREE.HemisphereLight('#c4c8ff', '#2a3a1a', 0.95));
    const s = (this.sun = new THREE.DirectionalLight('#fff4e0', 2.4)); s.position.set(-12, 34, 14);
    s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, near: 1, far: 80 }); s.shadow.bias = -0.0005;
    this.scene.add(s);
    const fill = new THREE.DirectionalLight('#b59cff', 0.9); fill.position.set(15, 20, -12); this.scene.add(fill);
  }

  private buildBall() {
    const tex = canvasTex(256, 128, (c) => {
      c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#111' : '#d4af37'; c.beginPath(); const x = (i * 51) % 256, y = 20 + (i % 3) * 44; c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.fill(); }
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.18 })); this.ball.scale.setScalar(1.3); this.ball.castShadow = true; this.scene.add(this.ball); // 03C-bis : ballon plus lisible (rendu seul)
    const blob = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.7)'); g.addColorStop(0.55, 'rgba(0,0,0,.32)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.blobMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });
    this.ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), this.blobMat); this.ballShadow.rotation.x = -Math.PI / 2; this.scene.add(this.ballShadow);
    this.ownerRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32), new THREE.MeshBasicMaterial({ color: '#f5c84c', transparent: true, opacity: 0.85, depthWrite: false }));
    this.ownerRing.rotation.x = -Math.PI / 2; this.ownerRing.position.y = 0.02; this.scene.add(this.ownerRing);
  }
  private blobMat!: THREE.MeshBasicMaterial;

  private buildConfetti() {
    const N = 700; this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
    this.conf = new Float32Array(N * 8); this.confetti.count = 0; this.confetti.frustumCulled = false;
    const c = new THREE.Color(); for (let i = 0; i < N; i++) this.confetti.setColorAt(i, c.set(['#d4af37', '#ffffff', '#f5c84c', '#111111'][i % 4]));
    this.scene.add(this.confetti);
  }
  private burst(n: number, x: number, y: number, z: number) {
    const N = this.conf.length / 8; n = Math.min(n, N);
    for (let i = 0; i < n; i++) { const k = ((this.confOn + i) % N) * 8; this.conf.set([x + (Math.random() - 0.5) * 4, y + Math.random() * 3, z + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 8, Math.random() * 7, (Math.random() - 0.5) * 8, Math.random() * 6, 3.5 + Math.random() * 2], k); }
    this.confOn = (this.confOn + n) % N; this.confetti.count = N;
  }

  private buildTrophy() {
    const gold = new THREE.MeshStandardMaterial({ color: '#e8c25a', metalness: 1, roughness: 0.18 });
    const g = (this.trophy = new THREE.Group());
    const pts = [[0, 0], [0.55, 0], [0.55, 0.12], [0.3, 0.2], [0.14, 0.45], [0.1, 0.9], [0.2, 1.05], [0.42, 1.3], [0.55, 1.7], [0.58, 2.05], [0.5, 2.1], [0.45, 1.75], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), gold); cup.position.y = 0.9; g.add(cup);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 10, 24, Math.PI * 1.2), gold); h.position.set(s * 0.6, 2.5, 0); h.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 1.6; g.add(h); }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), gold); star.position.y = 3.25; g.add(star);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.9, 6), this.mat('#0b0b0d', 0.3, 0.5)); base.position.y = 0.45; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 6), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 0.75; g.add(ring);
    const spot = new THREE.PointLight('#fff1c4', 40, 12); spot.position.set(0, 6, 2); g.add(spot);
    g.visible = false; this.scene.add(g);
  }

  // ---------- joueurs ----------
  private buildPlayer(kit: [string, string, string], gk: boolean, i: number, nation: Nation): PlayerRig {
    // Personnages originaux fabriqués en géométrie légère : aucune dépendance à un modèle tiers.
    const seed = i * 7 + nation.code.charCodeAt(1);
    const skin = SKINS[seed % SKINS.length], hair = HAIRS[(i * 3 + nation.code.charCodeAt(2)) % HAIRS.length];
    const primary = kit[0];
    const jersey = this.mat(primary, 0.53), trim = this.mat(gk ? '#111' : kit[1], 0.55);
    const shorts = this.mat(gk ? '#141921' : kit[2], 0.72), skinMat = this.mat(skin, 0.76);
    const black = this.mat('#10151d', 0.5), white = this.mat('#fff4e8', 0.38);
    const hairMat = this.mat(hair, 0.9), iris = this.mat('#253b46', 0.35), lip = this.mat('#743c36', 0.8);
    const gold = this.mat('#e9bb59', 0.3, 0.28);
    const g = new THREE.Group(), body = new THREE.Group(), details = new THREE.Group();
    g.add(body); body.add(details); body.scale.setScalar(1.13);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
    };
    // Épaules larges, taille resserrée et jambes dynamiques : lisibles en portrait, même de loin.
    const torso = add(body, G.torso, jersey, 0, 1.03, 0); torso.scale.set(1.15, 1, 0.84); torso.castShadow = true;
    add(body, G.chest, jersey, 0, 1.13, 0.04).castShadow = true;
    add(body, G.waist, shorts, 0, 0.76, 0);
    add(body, G.collar, trim, 0, 1.39, 0.02).rotation.x = Math.PI / 2;
    add(details, G.chevron, trim, 0, 1.14, 0.265).rotation.z = Math.PI;
    const number = i % 5 + 1;
    let numberMat = this.numberMats.get(number);
    if (!numberMat) {
      const tex = canvasTex(64, 64, (c) => {
        c.clearRect(0, 0, 64, 64); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#fff9e8'; c.font = '900 51px Oswald, Impact, sans-serif'; c.fillText(String(number), 32, 34);
      });
      numberMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      this.numberMats.set(number, numberMat);
    }
    add(details, G.number, numberMat, 0, 1.11, -0.305).rotation.y = Math.PI;
    add(details, G.crest, gold, -0.115, 1.22, 0.27);
    add(details, G.crest, trim, -0.115, 1.22, 0.295).scale.setScalar(0.52);
    for (const side of [-1, 1]) {
      add(body, G.shoulder, trim, side * 0.34, 1.28, 0).scale.set(1, 0.5, 1.1);
      add(details, G.hipStripe, trim, side * 0.26, 0.75, 0);
    }
    const limb = (x: number, y: number, arm: boolean) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, 0); body.add(pivot);
      if (arm) {
        add(pivot, G.sleeve, jersey, 0, -0.12, 0);
        add(pivot, G.arm, skinMat, 0, -0.30, 0);
        add(pivot, G.cuff, trim, 0, -0.22, 0);
        add(pivot, G.hand, gk ? white : skinMat, 0, -0.49, 0).scale.setScalar(gk ? 1.45 : 1);
      } else {
        add(pivot, G.leg, skinMat, 0, -0.17, 0).castShadow = true;
        add(pivot, G.sock, trim, 0, -0.40, 0);
        add(pivot, G.sockBand, white, 0, -0.32, 0);
        add(pivot, G.boot, black, 0, -0.56, 0.09).castShadow = true;
        add(pivot, G.bootStripe, gold, 0, -0.49, 0.235);
      }
      return pivot;
    };
    const legL = limb(-0.15, 0.65, false), legR = limb(0.15, 0.65, false);
    const armL = limb(-0.39, 1.27, true), armR = limb(0.39, 1.27, true);
    const head = new THREE.Group(); head.position.y = 1.66; body.add(head);
    const face = add(head, G.head, skinMat, 0, 0, 0); face.scale.set(0.97, 1.03, 0.88); face.castShadow = true;
    for (const side of [-1, 1]) {
      add(head, G.ear, skinMat, side * 0.29, -0.035, 0);
      add(head, G.eyeWhite, white, side * 0.115, 0.025, 0.245);
      add(head, G.iris, iris, side * 0.115, 0.018, 0.293);
      add(details, G.cheek, skinMat, side * 0.13, 1.54, 0.24);
      const brow = add(head, G.brow, hairMat, side * 0.115, 0.145, 0.258);
      brow.rotation.z = side * (i % 3 === 0 ? 0.2 : -0.08);
    }
    add(head, G.nose, skinMat, 0, -0.045, 0.285);
    const mouth = add(head, G.mouth, lip, 0, -0.155, 0.252);
    const style = seed % 4;
    if (style === 0) {
      add(head, G.hair, hairMat, 0, 0.09, -0.025).scale.set(1.05, 0.85, 1.04);
      for (let j = 0; j < 3; j++) add(head, G.curl, hairMat, (j - 1) * 0.18, 0.265 + (j % 2) * 0.045, 0.10);
    } else if (style === 1) {
      add(head, G.hair, hairMat, 0, 0.07, -0.025).scale.set(1.07, 0.65, 1.04);
      add(head, G.quiff, hairMat, -0.09, 0.27, 0.10).rotation.z = 0.24;
      add(head, G.quiff, hairMat, 0.08, 0.31, 0.07).rotation.z = -0.18;
    } else if (style === 2) {
      add(head, G.hair, hairMat, 0, 0.05, -0.03).scale.set(1.03, 0.48, 1.04);
      add(head, G.fade, hairMat, 0, 0.22, 0).scale.set(0.91, 0.7, 0.91);
    } else {
      add(head, G.hair, hairMat, 0, 0.07, -0.025).scale.set(1.03, 0.70, 1.04);
      add(head, G.ponytail, hairMat, 0, 0.08, -0.29);
      add(head, G.hairTie, gold, 0, 0.04, -0.41);
    }
    if (gk) add(details, G.gkMark, gold, 0.12, 1.22, 0.27);
    details.visible = this.quality !== 'low';
    const tag = document.createElement('div'); tag.className = 'tag';
    const label = new CSS2DObject(tag); label.position.y = 2.62; g.add(label);
    const shadow = new THREE.Mesh(BLOB_GEO, this.blobMat); // 04A : géométrie partagée (évite une fuite à chaque match)
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; g.add(shadow);
    const aura = this.makeAura(i); g.add(aura);
    this.scene.add(g);
    return { g, body, head, legL, legR, armL, armR, mouth, details, label, tag, aura };
  }

  /** Joueur basé sur le personnage Sénégal privé (03B-bis) avec la tenue de sa nation. */
  private buildHero(k: Kit, i: number, role: number, nation: Nation): PlayerRig {
    // Numéro (imprimé sur le short) : liseré s'il contraste, sinon blanc ou bleu nuit.
    const num = deltaE(k.trim, k.shorts) > 45 ? k.trim : deltaE('#ffffff', k.shorts) > deltaE('#0d1b4f', k.shorts) ? '#ffffff' : '#0d1b4f';
    const kit: KitColours = { jersey: k.jersey, trim: k.trim, shorts: k.shorts, socks: k.socks, number: num, stripes: k.stripes };
    const skins = ['orig', 'brown', 'medium', 'deep', 'light'];
    const skin = SKIN_PRESETS[skins[(i * 3 + nation.code.charCodeAt(1)) % skins.length]].colour;
    const hero = new SenegalCharacter(this.heroAsset!, { kit, number: String([1, 4, 8, 10, 9][role] ?? role + 2), skin });
    hero.group.scale.setScalar(HERO_SCALE);
    hero.group.traverse((o) => { o.castShadow = true; }); // ombres portées réelles en qualité haute
    const g = new THREE.Group(); g.add(hero.group);
    const tag = document.createElement('div'); tag.className = 'tag';
    const label = new CSS2DObject(tag); label.position.y = 2.5; g.add(label);
    const shadow = new THREE.Mesh(BLOB_GEO, this.blobMat); // 04A : géométrie partagée (évite une fuite à chaque match)
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; g.add(shadow);
    const aura = this.makeAura(i); g.add(aura);
    this.scene.add(g);
    const e = () => new THREE.Group();
    return { g, body: e(), head: e(), legL: e(), legR: e(), armL: e(), armR: e(), mouth: new THREE.Mesh(), details: e(), label, tag, hero, aura };
  }

  private makeAura(i: number) {
    const m = new THREE.Mesh(AURA_GEO, AURA_MAT[i < 5 ? 0 : 1]); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.visible = false; m.renderOrder = 1; return m;
  }
  /** 04A-BIS : effet léger des bonus actifs (anneau pulsant de la couleur du dernier bonus de l'équipe). */
  private updateAuras() {
    const act = this.game.phase === 'match' ? this.game.match?.boosts.active ?? [] : [];
    for (const t of [0, 1] as const) {
      const last = act.filter((b) => b.team === t).at(-1);
      AURA_MAT[t].opacity = last ? 0.45 + 0.25 * Math.sin(this.t * 6 + t) : 0;
      if (last) AURA_MAT[t].color.set(BOOST_INFO[last.kind].color);
    }
    for (let i = 0; i < this.rigs.length; i++) { const a = this.rigs[i].aura; if (a) a.visible = AURA_MAT[i < 5 ? 0 : 1].opacity > 0; }
  }

  private syncTeams() {
    const m = this.game.match, teams = this.game.teams;
    const key = m && teams ? `${teams.join('-')}-${m.p.map((p) => p.name).join(',')}` : '';
    if (key === this.teamsKey) return; this.teamsKey = key;
    for (const r of this.rigs) { this.scene.remove(r.g); r.label.element.remove(); r.hero?.dispose(); }
    this.rigs = []; if (!m || !teams) { this.stadium.setNeutral(); return; }
    const nat = teams.map(nationById);
    this.stadium.setTeams(nat[0], nat[1]);
    const mk = (this.kits = chooseKits(teams[0], teams[1]));
    for (const p of m.p) {
      const k = p.role === 0 ? mk.keeper[p.team] : mk.outfield[p.team];
      const r = this.heroAsset ? this.buildHero(k, p.i, p.role, nat[p.team]) : this.buildPlayer([k.jersey, k.trim, k.shorts], p.role === 0, p.i, nat[p.team]);
      r.tag.innerHTML = `<span class="sw" style="background:${mk.outfield[p.team].jersey}"></span>${escapeHtml(p.name)}`;
      r.tag.classList.toggle('human', !p.bot); this.rigs.push(r);
    }
  }

  private snap(): Snap | null {
    const m = this.game.match; if (!m) return null;
    const p = new Float32Array(m.p.length * NF);
    m.p.forEach((q, i) => p.set([q.x, q.z, q.dir, q.run, Math.hypot(q.vx, q.vz), q.celebrate, q.sad, q.dive, q.kickT], i * NF));
    return { p, b: [m.ball.x, m.ball.y, m.ball.z, m.ball.spin], owner: m.ball.owner };
  }

  // ---------- boucle ----------
  frame(dt: number) {
    this.t += dt; const g = this.game, m = g.match;
    this.syncTeams();
    const showPlayers = !!m && (g.phase === 'match' || g.phase === 'postmatch' || g.phase === 'ceremony');
    for (const r of this.rigs) r.g.visible = showPlayers;
    this.ball.visible = this.ballShadow.visible = showPlayers && g.phase !== 'ceremony';
    let s: Snap | null = null;
    if (m && g.phase === 'match') {
      const live = this.snap()!;
      if (!g.paused) { this.hist.push(live); if (this.hist.length > 140) this.hist.shift(); }
      if (m.phase === 'goal' && this.goalAt >= 0) {
        const since = this.t - this.goalAt;
        if (since > 0.9 && !this.replay && since < 1.2) { this.replay = this.hist.slice(-100); this.replayT = 0; }
        if (this.replay) { this.replayT += dt * 0.5; const k = Math.floor(this.replayT * 60); if (k < this.replay.length) s = this.replay[k]; else { this.replay = null; this.goalAt = -1; } }
      } else { this.replay = null; if (m.phase !== 'goal') this.goalAt = -1; }
      s ??= live;
    } else if (m && showPlayers) s = this.snap();
    this.replaying = !!this.replay;
    if (s) this.apply(s, dt);
    this.updateAuras();
    this.trophy.visible = g.phase === 'ceremony';
    if (this.trophy.visible) { this.trophy.rotation.y += dt * 0.6; this.trophy.position.set(0, 0, 0); this.ceremonyPose(dt); }
    this.stadium.setCeremony(g.phase === 'ceremony'); this.stadium.update(this.t, this.excitement);
    this.animateConfetti(dt); this.cameraUpdate(dt, s);
    this.excitement = Math.max(0.15, this.excitement - dt * 0.12);
    this.renderer.render(this.scene, this.camera); this.declutterLabels(dt); this.labels.render(this.scene, this.camera);
    this.governPerformance();
  }

  private governPerformance() {
    // Mesure en temps réel (pas le dt plafonné du moteur). Repli monotone : aucun va-et-vient visuel.
    if (document.hidden || this.game.phase !== 'match') { this.perfStart = 0; this.perfFrames = 0; return; }
    const now = performance.now();
    if (!this.perfStart) this.perfStart = now;
    this.perfFrames++;
    const elapsed = now - this.perfStart;
    if (elapsed < 4500) return;
    const fps = this.perfFrames * 1000 / elapsed;
    this.perfStart = now; this.perfFrames = 0;
    // 03C : vise une cadence régulière (≥ 42 i/s mesurés ⇒ images ≤ 33 ms) plutôt que le seuil limite de 30.
    if (fps >= (this.quality === 'low' ? 28 : 42)) return;
    if (this.quality === 'high' && this.adaptiveStep === 0) {
      // Les ombres de contact peintes sont déjà présentes sous chaque joueur.
      this.renderer.shadowMap.enabled = false; this.sun.castShadow = false;
      this.adaptiveStep = 1;
    } else if (this.renderScale > 0.64) {
      this.renderScale = this.renderScale === 1 ? 0.8 : 0.64;
      this.renderer.setPixelRatio(this.basePixelRatio * this.renderScale);
      this.resize();
      this.adaptiveStep++;
    } else if (this.adaptiveStep < 9) {
      // Dernier palier : foule et faisceaux allégés (réglages « basse » du stade).
      this.stadium.setQuality('low'); this.adaptiveStep = 9; // pas de changement de matériau en plein match (recompilation ≈ 3 s)
    }
  }

  private apply(s: Snap, dt: number) {
    this.rigs.forEach((r, i) => {
      const o = i * NF; const [x, z, dir, run, sp, cel, sad, dive, kick] = s.p.subarray(o, o + NF);
      r.g.position.set(x, 0, z); r.g.rotation.y = dir;
      if (r.hero) {
        if (this.game.phase === 'ceremony') return; // 03D : ceremonyPose pilote seul les héros (sinon deux mouvements se disputent chaque image)
        const adt = this.replaying ? dt * 0.5 : dt;
        // 03D : vitesse lissée + hystérésis entre allures (plus de clignotement marche/course au voisinage d'un seuil).
        const v = (r.spd = (r.spd ?? sp) + (sp - (r.spd ?? sp)) * (1 - Math.exp(-10 * adt)));
        const cur = r.motion, h = 0.35;
        const gait: HeroMotion = v < (cur === 'idle' ? 0.45 + h : 0.45) ? 'idle' : v < (cur === 'walk' || cur === 'idle' ? 2.6 + h : 2.6 - h) ? 'walk'
          : v < (cur === 'sprint' ? 5.6 - h : 5.6 + h) ? (s.owner === i ? 'dribble' : 'run') : 'sprint';
        // Gestes ponctuels : déclenchés par les événements, sinon par kickT (tirs au but, ralentis).
        if (r.actT && r.actT > 0) r.actT -= adt; else if (kick > 0.2) { r.act = 'shot'; r.actT = 0.5; }
        const busy = r.actT !== undefined && r.actT > 0;
        const mo: HeroMotion = dive ? 'dive' : cel ? 'celebrate' : busy ? r.act! : sad ? 'sad' : gait;
        r.hero.setMotion(mo, mo === 'celebrate' ? (i === this.scorer ? 3 : i % 3) : 0); r.motion = mo;
        r.hero.group.scale.x = dive < 0 ? -HERO_SCALE : HERO_SCALE; // plongeon miroir côté gauche
        r.hero.update(adt); return;
      }
      const k = Math.min(1, sp / 6), sw = Math.sin(run * 2.2) * k;
      r.legL.rotation.x = sw * 0.9; r.legR.rotation.x = kick > 0 ? -1.3 * (kick / 0.3) : -sw * 0.9;
      r.armL.rotation.x = -sw * 0.7; r.armR.rotation.x = sw * 0.7;
      r.body.position.y = Math.abs(Math.sin(run * 2.2)) * 0.07 * k; r.body.rotation.x = k * 0.12; r.body.rotation.z = 0; r.head.rotation.x = 0;
      r.armL.rotation.z = r.armR.rotation.z = 0; r.mouth.scale.set(1, 1, 1);
      if (cel) { const j = Math.abs(Math.sin(this.t * 7 + i)); r.body.position.y += j * 0.35; r.armL.rotation.z = -2.6; r.armR.rotation.z = 2.6; r.armL.rotation.x = r.armR.rotation.x = 0; r.mouth.scale.set(1.3, 2.4, 1); }
      if (sad) { r.head.rotation.x = 0.45; r.body.rotation.x = 0.2; r.mouth.scale.set(1, 0.5, 1); }
      if (dive) { r.body.rotation.z = THREE.MathUtils.lerp(r.body.rotation.z, -dive * 1.25, 1); r.body.position.y += 0.35; r.armL.rotation.z = -2.8; r.armR.rotation.z = 2.8; }
    });
    const [bx, by, bz, spin] = s.b;
    this.ball.position.set(bx, by + 0.15, bz); this.ball.rotation.x += spin * dt * 3; this.ball.rotation.z += spin * dt * 1.3;
    this.ballShadow.position.set(bx, 0.016, bz); this.ballShadow.scale.setScalar(1 + by * 0.3);
    this.ownerRing.visible = s.owner >= 0 && this.ball.visible;
    if (s.owner >= 0) { const o = s.owner * NF; this.ownerRing.position.set(s.p[o], 0.02, s.p[o + 1]); }
    void dt;
  }

  private ceremonyPose(dt: number) {
    const m = this.game.match; if (!m?.result) return; const w = m.result.winner;
    let captain = -1, best = 0;
    m.p.forEach((p, i) => { const n = (this.goalsBy.get(i) ?? 0) + (p.role === 0 ? 0 : 0.1); if (p.team === w && n > best) { best = n; captain = i; } }); // à égalité : un joueur de champ
    const ca = Math.atan2(this.camera.position.z, this.camera.position.x); // angle réel (lissé) de la caméra de cérémonie
    this.rigs.forEach((r, i) => {
      const p = m.p[i]; if (p.team !== w) { r.g.visible = false; return; }
      const a = ((p.role + 0.5) / 5) * Math.PI * 2 + ca; r.g.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6); r.g.lookAt(0, 0, 0); // 03D : décalé d'un demi-cran, personne entre la caméra et la coupe
      if (r.hero) {
        // 03D : le capitaine (meilleur buteur du match hors tirs au but, sinon un joueur de champ) soulève la coupe face à la caméra ; les autres célèbrent.
        if (i === captain) { const c = ca; r.g.position.set(Math.cos(c) * 3.5, 0, Math.sin(c) * 3.5); r.g.lookAt(Math.cos(c) * 9, 0, Math.sin(c) * 9); } // au premier plan, face caméra, la grande coupe visible au-dessus
        const mo: HeroMotion = i === captain ? 'trophy' : 'celebrate'; r.hero.setMotion(mo, i % 3); r.motion = mo;
        r.hero.group.scale.x = HERO_SCALE; r.hero.update(dt); return;
      }
      r.body.position.y = Math.abs(Math.sin(this.t * 6 + i)) * 0.4; r.armL.rotation.set(0, 0, -2.6); r.armR.rotation.set(0, 0, 2.6); r.head.rotation.x = 0; r.body.rotation.set(0, 0, 0);
    });
    this.ownerRing.visible = false;
  }

  private animateConfetti(dt: number) {
    if (!this.confetti.count) return; const N = this.conf.length / 8; let alive = 0;
    for (let i = 0; i < N; i++) {
      const k = i * 8, c = this.conf; if (c[k + 7] <= 0) { this.dummy.position.set(0, -50, 0); this.dummy.updateMatrix(); this.confetti.setMatrixAt(i, this.dummy.matrix); continue; }
      alive++; c[k + 7] -= dt; c[k + 4] -= 3.5 * dt; c[k + 3] *= 0.985; c[k + 5] *= 0.985; c[k + 4] = Math.max(c[k + 4], -1.6);
      c[k] += c[k + 3] * dt + Math.sin(this.t * 3 + i) * dt * 0.6; c[k + 1] += c[k + 4] * dt; c[k + 2] += c[k + 5] * dt; c[k + 6] += dt * 6;
      this.dummy.position.set(c[k], Math.max(0.02, c[k + 1]), c[k + 2]); this.dummy.rotation.set(c[k + 6], c[k + 6] * 0.7, 0); this.dummy.updateMatrix(); this.confetti.setMatrixAt(i, this.dummy.matrix);
    }
    this.confetti.instanceMatrix.needsUpdate = true; if (!alive) this.confetti.count = 0;
  }

  private cameraUpdate(dt: number, s: Snap | null) {
    const g = this.game, m = g.match;
    const P = new THREE.Vector3(), L = new THREE.Vector3();
    let speed = 2.7, mode = 'play', fov = 52;
    if (g.phase === 'ceremony') {
      mode = 'cer'; fov = 45; const a = this.t * 0.25;
      P.set(Math.cos(a) * 8.5, 4.4, Math.sin(a) * 8.5); L.set(0, 1.8, 0);
    } else if (!m || !s || g.phase === 'registration' || g.phase === 'prematch' || g.phase === 'idle') {
      mode = 'orbit'; fov = 57; const a = this.t * 0.075;
      P.set(Math.cos(a) * 31, 23, Math.sin(a) * 27); L.set(0, 0, 0); speed = 1;
    } else if (m.phase === 'penalties') {
      mode = 'pen'; fov = 43; P.set(F.hl - F.spot - 8, 4.2, 0); L.set(F.hl, 0.8, 0);
    } else if (this.replay) {
      mode = 'replay'; fov = 45; const [bx, by, bz] = s.b;
      P.set(bx - Math.sign(bx || 1) * 6, 3.2 + by * 0.3, bz + (bz > 0 ? -7 : 7));
      L.set(bx, by * 0.5 + 0.7, bz); speed = 4;
    } else {
      let [bx, , bz] = s.b;
      if (m.phase === 'goal' && m.lastGoal) {
        const scorer = Math.max(0, m.lastGoal.pid); bx = s.p[scorer * NF]; bz = s.p[scorer * NF + 1];
      }
      // 03C-bis : caméra dynamique intermédiaire — anticipation (vitesse du ballon lissée), cadrage selon
      // l'étalement des joueurs proches de l'action, ressort amorti pour des transitions douces.
      const vdt = Math.max(dt, 1 / 120);
      if (this.camBall) { this.camVel.x = THREE.MathUtils.lerp(this.camVel.x, (bx - this.camBall.x) / vdt, 1 - Math.exp(-4 * dt)); this.camVel.y = THREE.MathUtils.lerp(this.camVel.y, (bz - this.camBall.y) / vdt, 1 - Math.exp(-4 * dt)); }
      (this.camBall ??= new THREE.Vector2()).set(bx, bz);
      if (this.camVel.length() > 40) this.camVel.set(0, 0); // téléportation (remise en jeu, ralenti)
      const ax = bx + THREE.MathUtils.clamp(this.camVel.x * CAM.lead, -5, 5), az = bz + THREE.MathUtils.clamp(this.camVel.y * CAM.lead, -3, 3);
      let spread = 0;
      for (let i = 0; i < s.p.length / NF; i++) { const dx = s.p[i * NF] - ax, dz = s.p[i * NF + 1] - az; const d = Math.hypot(dx, dz); if (d < 11) spread = Math.max(spread, Math.abs(dz) * 0.9, Math.abs(dx) * 0.45); }
      const wide = THREE.MathUtils.clamp((spread - 3) / 6, 0, 1);
      this.camWide = THREE.MathUtils.lerp(this.camWide, wide, 1 - Math.exp(-1.2 * dt));
      const focus = THREE.MathUtils.clamp(ax, -F.hl + 5, F.hl - 6.5);
      const lateral = THREE.MathUtils.clamp(az * CAM.latFollow, -CAM.latMax, CAM.latMax);
      const close = m.phase === 'goal', w = close ? 0 : this.camWide;
      fov = close ? CAM.fovGoal : CAM.fov + w * 4;
      P.set(focus - (close ? CAM.backGoal : CAM.back + w * 2.5), close ? CAM.hGoal : CAM.h + w * 2, lateral * CAM.latK + CAM.side);
      L.set(focus + (close ? CAM.aheadGoal : CAM.ahead), CAM.lookY, lateral);
      speed = CAM.speed;
    }
    const shot = SHOTS[SHOT];
    if (shot && g.phase !== 'ceremony') { mode = 'shot:' + SHOT; fov = shot[6]; P.set(shot[0], shot[1], shot[2]); L.set(shot[3], shot[4], shot[5]); }
    const alpha = mode !== this.camMode ? 1 : 1 - Math.exp(-speed * dt);
    this.camMode = mode;
    this.camPos.lerp(P, alpha); this.camLook.lerp(L, alpha);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, alpha);
      this.camera.updateProjectionMatrix();
    }
  }

  /** 03C-bis : évite la superposition des étiquettes — les plus lointaines montent au-dessus des plus proches.
   *  Décalage appliqué en coordonnées monde (aucune écriture de style DOM, donc aucun recalcul de mise en page). */
  private declutterLabels(dt: number) {
    const H = this.renderer.domElement.clientHeight, W = this.renderer.domElement.clientWidth; if (!H) return;
    const v = this.tmpV, items = this.lblItems; items.length = 0;
    const pxToWorld = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / H;
    for (const r of this.rigs) {
      if (!r.g.visible) continue;
      const base = r.hero ? 2.5 : 2.62;
      v.set(r.g.position.x, base, r.g.position.z).project(this.camera);
      const el = r.tag; if (el.dataset.n !== el.textContent) { el.dataset.w = String(el.offsetWidth || 60); el.dataset.h = String(el.offsetHeight || 18); el.dataset.n = el.textContent ?? ''; }
      const dist = this.camera.position.distanceTo(r.g.position);
      items.push({ r, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, w: +el.dataset.w!, h: +el.dataset.h!, z: v.z, k: pxToWorld * dist, base });
    }
    items.sort((a, b) => a.z - b.z);
    const placed = this.lblPlaced; placed.length = 0;
    for (const it of items) {
      let off = 0;
      for (let guard = 0; guard < 6; guard++) {
        const y = it.y - off; let hit = -1;
        for (let q = 0; q < placed.length; q += 4) if (Math.abs(placed[q] - it.x) < (placed[q + 2] + it.w) / 2 + 2 && Math.abs(placed[q + 1] - y) < (placed[q + 3] + it.h) / 2 + 1) { hit = q; break; }
        if (hit < 0) break; off = it.y - (placed[hit + 1] - (placed[hit + 3] + it.h) / 2 - 2);
      }
      placed.push(it.x, it.y - off, it.w, it.h);
      const target = it.base + off * it.k, cur = it.r.label.position.y;
      it.r.label.position.y = cur + (target - cur) * (1 - Math.exp(-10 * dt));
    }
  }
  private tmpV = new THREE.Vector3();
  private lblItems: { r: PlayerRig; x: number; y: number; w: number; h: number; z: number; k: number; base: number }[] = [];
  private lblPlaced: number[] = [];

  /** 03D : impose un geste ponctuel au joueur pid (index du joueur dans le match). */
  private act(pid: number, motion: HeroMotion, dur: number) { const r = this.rigs[pid]; if (r) { r.act = motion; r.actT = dur; } }
  private scorer = -1; private goalsBy = new Map<number, number>();

  private camMode = ''; private camBall: THREE.Vector2 | null = null; private camVel = new THREE.Vector2(); private camWide = 0.5;
  dispose() { this.renderer.dispose(); this.renderer.domElement.remove(); this.labels.domElement.remove(); }
}

const G = {
  torso: new THREE.CapsuleGeometry(0.27, 0.34, 4, 12),
  chest: new THREE.SphereGeometry(0.31, 12, 8), waist: new THREE.CylinderGeometry(0.26, 0.30, 0.27, 12),
  collar: new THREE.TorusGeometry(0.15, 0.034, 6, 14), shoulder: new THREE.SphereGeometry(0.145, 10, 8),
  chevron: new THREE.ConeGeometry(0.13, 0.18, 3), crest: new THREE.OctahedronGeometry(0.073),
  hipStripe: new THREE.BoxGeometry(0.035, 0.14, 0.27), number: new THREE.PlaneGeometry(0.25, 0.28),
  sleeve: new THREE.CapsuleGeometry(0.105, 0.14, 3, 8), cuff: new THREE.CylinderGeometry(0.09, 0.09, 0.04, 8),
  arm: new THREE.CapsuleGeometry(0.073, 0.17, 3, 8), hand: new THREE.SphereGeometry(0.082, 8, 6),
  leg: new THREE.CapsuleGeometry(0.093, 0.29, 3, 8), sock: new THREE.CylinderGeometry(0.087, 0.073, 0.22, 8),
  sockBand: new THREE.CylinderGeometry(0.091, 0.091, 0.035, 8), boot: new THREE.BoxGeometry(0.16, 0.11, 0.31),
  bootStripe: new THREE.BoxGeometry(0.11, 0.012, 0.065),
  head: new THREE.SphereGeometry(0.30, 16, 12), ear: new THREE.SphereGeometry(0.078, 8, 6),
  eyeWhite: new THREE.SphereGeometry(0.075, 10, 8), iris: new THREE.SphereGeometry(0.036, 8, 6),
  nose: new THREE.SphereGeometry(0.048, 8, 6), cheek: new THREE.SphereGeometry(0.045, 6, 5),
  brow: new THREE.BoxGeometry(0.14, 0.025, 0.034), mouth: new THREE.SphereGeometry(0.05, 8, 6),
  hair: new THREE.SphereGeometry(0.30, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  curl: new THREE.SphereGeometry(0.12, 8, 6), quiff: new THREE.ConeGeometry(0.14, 0.23, 8),
  fade: new THREE.SphereGeometry(0.29, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
  ponytail: new THREE.SphereGeometry(0.10, 8, 6), hairTie: new THREE.TorusGeometry(0.07, 0.014, 5, 8),
  gkMark: new THREE.BoxGeometry(0.12, 0.12, 0.025),
};

G.mouth.scale(1.6, 0.5, 0.6);

export function escapeHtml(s: string) { return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); }
