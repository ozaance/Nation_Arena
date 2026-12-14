import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { F } from '../engine/sim';
import { nationById, type Nation } from '../engine/nations';
import type { Game } from '../game/game';

export type Quality = 'low' | 'medium' | 'high';
const NF = 9; // x z dir run speed celebrate sad dive kickT
interface Snap { p: Float32Array; b: [number, number, number, number]; owner: number }
const SKINS = ['#f1c7a5', '#d9a47c', '#b07a52', '#8a5a3a', '#5e3b26', '#e8b890'];
const HAIRS = ['#1b1410', '#3a2516', '#0d0d0d', '#6b4a2b', '#c9a15a', '#222'];

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

interface PlayerRig { g: THREE.Group; body: THREE.Group; head: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; mouth: THREE.Mesh; details: THREE.Group; label: CSS2DObject; tag: HTMLDivElement }

export class Arena {
  renderer: THREE.WebGLRenderer; labels = new CSS2DRenderer(); scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 400);
  private camPos = new THREE.Vector3(-30, 30, 0); private camLook = new THREE.Vector3();
  private rigs: PlayerRig[] = []; private ball!: THREE.Mesh; private ballShadow!: THREE.Mesh; private ownerRing!: THREE.Mesh;
  private crowd!: THREE.InstancedMesh; private crowdBase!: Float32Array; private crowdPhase!: Float32Array; private crowdN = 0;
  private boardTex!: THREE.Texture; private confetti!: THREE.InstancedMesh; private conf: Float32Array = new Float32Array(0); private confOn = 0;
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

  constructor(private host: HTMLElement, private game: Game, public quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.labels.domElement.className = 'labels'; host.appendChild(this.labels.domElement);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.background = canvasTex(4, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#020308'); g.addColorStop(0.6, '#0b1224'); g.addColorStop(1, '#1a1a28'); c.fillStyle = g; c.fillRect(0, 0, 4, 256); });
    this.scene.fog = new THREE.Fog('#0a0e1a', 60, 140);
    this.buildLights(); this.buildPitch(); this.buildGoals(); this.buildStands(); this.buildArchitecture(); this.buildBall(); this.buildConfetti(); this.buildTrophy();
    this.setQuality(quality); this.resize();
    game.bus.on('goal', () => { this.goalAt = this.t; this.excitement = 1; this.burst(260, game.match!.ball.x, 3, game.match!.ball.z); });
    game.bus.on('save', () => (this.excitement = Math.max(this.excitement, 0.7)));
    game.bus.on('shot', () => (this.excitement = Math.max(this.excitement, 0.55)));
    game.bus.on('champion', () => setTimeout(() => this.burst(600, 0, 9, 0), 1200));
    game.bus.on('gift', () => this.burst(120, 0, 8, 0));
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.basePixelRatio = Math.min(devicePixelRatio, q === 'low' ? 0.8 : q === 'medium' ? 1.25 : 2);
    this.renderScale = 1; this.adaptiveStep = 0; this.perfStart = 0; this.perfFrames = 0;
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = q === 'high'; this.sun.castShadow = q === 'high';
    this.crowd.count = Math.floor(this.crowdN * (q === 'low' ? 0.4 : q === 'medium' ? 0.75 : 1));
    for (const rig of this.rigs) rig.details.visible = q !== 'low';
    this.resize();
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
    this.scene.add(new THREE.HemisphereLight('#a8b8ff', '#20301a', 0.7));
    const s = (this.sun = new THREE.DirectionalLight('#fff4e0', 2.4)); s.position.set(-12, 34, 14);
    s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, near: 1, far: 80 }); s.shadow.bias = -0.0005;
    this.scene.add(s);
    const fill = new THREE.DirectionalLight('#9fc0ff', 0.8); fill.position.set(15, 20, -12); this.scene.add(fill);
    const glow = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,240,200,.5)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const tower = new THREE.Group(); tower.position.set(x * (F.hl + 12), 0, z * (F.hw + 12));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 26, 8), this.mat('#2a2d35', 0.5, 0.6)); pole.position.y = 13; tower.add(pole);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 0.4), this.mat('#ffffff', 0.3, 0, '#fff8e8')); panel.position.y = 26.5; panel.lookAt(-x * 30, 0, -z * 30); tower.add(panel);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.set(16, 16, 1); sp.position.y = 26.5; tower.add(sp);
      this.scene.add(tower);
    }
  }

  private buildPitch() {
    const W = F.hl * 2 + 8, H = F.hw * 2 + 8, S = this.quality === 'low' ? 24 : 40;
    const tex = canvasTex(W * S, H * S, (c) => {
      const X = (x: number) => (x + W / 2) * S, Z = (z: number) => (z + H / 2) * S;
      c.fillStyle = '#123d32'; c.fillRect(0, 0, W * S, H * S);
      for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#17553b' : '#1c6442'; c.fillRect(X(-F.hl + (i * 2 * F.hl) / 14), Z(-F.hw), (2 * F.hl / 14) * S + 1, 2 * F.hw * S); }
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,200'},${Math.random() * 0.06})`; c.fillRect(Math.random() * W * S, Math.random() * H * S, 2, 2 + Math.random() * 3); }
      c.strokeStyle = 'rgba(246,250,238,.96)'; c.lineWidth = 0.12 * S;
      c.strokeRect(X(-F.hl), Z(-F.hw), 2 * F.hl * S, 2 * F.hw * S);
      c.beginPath(); c.moveTo(X(0), Z(-F.hw)); c.lineTo(X(0), Z(F.hw)); c.stroke();
      c.beginPath(); c.arc(X(0), Z(0), 3 * S, 0, 7); c.stroke();
      for (const s of [-1, 1]) {
        const gx = s * F.hl;
        c.strokeRect(Math.min(X(gx), X(gx - s * F.boxD)), Z(-F.boxHW), F.boxD * S, 2 * F.boxHW * S);
        c.strokeRect(Math.min(X(gx), X(gx - s * 2)), Z(-F.ghw - 1), 2 * S, (2 * F.ghw + 2) * S);
        c.beginPath(); c.arc(X(gx - s * F.spot), Z(0), 0.15 * S, 0, 7); c.fillStyle = '#fff'; c.fill();
        c.beginPath(); c.arc(X(gx - s * F.boxD), Z(0), 2 * S, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke();
      }
      c.beginPath(); c.arc(X(0), Z(0), 0.15 * S, 0, 7); c.fill();
      c.globalAlpha = 0.12; c.fillStyle = '#e9bb59'; c.font = `900 ${2.2 * S}px Oswald, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.save(); c.translate(X(0), Z(0)); c.rotate(Math.PI / 2); c.fillText('NATIONS ARENA', 0, 0); c.restore(); c.globalAlpha = 1;
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.91 }));
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; this.scene.add(pitch);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), this.mat('#0b0d10', 0.9)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; this.scene.add(ground);
    // panneaux LED animés
    this.boardTex = canvasTex(1024, 64, (c) => {
      c.fillStyle = '#050505'; c.fillRect(0, 0, 1024, 64); c.font = '700 40px Oswald, Impact, sans-serif'; c.textBaseline = 'middle';
      for (let i = 0; i < 2; i++) { c.fillStyle = '#d4af37'; c.fillText('NATIONS ARENA', 20 + i * 512, 34); c.fillStyle = '#ffffff'; c.fillText('CHOOSE. PLAY. CONQUER.', 270 + i * 512, 34); }
    });
    this.boardTex.wrapS = THREE.RepeatWrapping;
    const bm = new THREE.MeshStandardMaterial({ map: this.boardTex, emissiveMap: this.boardTex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.4 });
    const add = (w: number, x: number, z: number, ry: number) => { const t = this.boardTex.clone(); t.repeat.set(w / 12, 1); t.needsUpdate = true; const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, 0.12), bm.clone()); (m.material as THREE.MeshStandardMaterial).map = t; (m.material as THREE.MeshStandardMaterial).emissiveMap = t; m.position.set(x, 0.35, z); m.rotation.y = ry; this.scene.add(m); boards.push(t); };
    const boards: THREE.Texture[] = []; this.boardsTex = boards;
    add(2 * F.hl + 2, 0, -F.hw - 1, 0); add(2 * F.hl + 2, 0, F.hw + 1, Math.PI);
    for (const s of [-1, 1]) { add(F.hw - F.ghw - 1, s * (F.hl + 1.6), -(F.hw + F.ghw + 1) / 2, s * Math.PI / 2); add(F.hw - F.ghw - 1, s * (F.hl + 1.6), (F.hw + F.ghw + 1) / 2, s * Math.PI / 2); }
  }
  private boardsTex: THREE.Texture[] = [];

  private buildGoals() {
    const post = this.mat('#ffffff', 0.25, 0.3); const netM = new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.35 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * F.hl;
      const cyl = (len: number) => new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 10), post);
      for (const z of [-F.ghw, F.ghw]) { const p = cyl(F.gh); p.position.set(0, F.gh / 2, z); p.castShadow = true; g.add(p); }
      const bar = cyl(2 * F.ghw); bar.rotation.x = Math.PI / 2; bar.position.y = F.gh; g.add(bar);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * F.ghw, F.gh, 16, 8), netM); back.position.set(s * 1.2, F.gh / 2, 0); back.rotation.y = Math.PI / 2; g.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2 * F.ghw, 6, 16), netM); top.rotation.x = Math.PI / 2; top.position.set(s * 0.6, F.gh, 0); g.add(top);
      for (const z of [-F.ghw, F.ghw]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(1.2, F.gh, 6, 8), netM); side.position.set(s * 0.6, F.gh / 2, z); g.add(side); }
      this.scene.add(g);
    }
  }

  private buildStands() {
    const concrete = this.mat('#1c1f27', 0.85), roof = this.mat('#0e1016', 0.6, 0.4), strip = this.mat('#ffffff', 0.3, 0, '#d4af37');
    const seats: number[] = [];
    const ROWS = 11;
    const side = (len: number, cx: number, cz: number, ry: number) => {
      const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry;
      for (let r = 0; r < ROWS; r++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(len, 0.5 + r * 0.55, 0.9), concrete); step.position.set(0, (0.5 + r * 0.55) / 2, r * 0.9); g.add(step);
        for (let x = -len / 2 + 0.4; x < len / 2 - 0.3; x += 0.6) { const v = new THREE.Vector3(x + (Math.random() - 0.5) * 0.12, 0.5 + r * 0.55 + 0.3, r * 0.9 - 0.1).applyEuler(g.rotation).add(g.position); seats.push(v.x, v.y, v.z, ry); }
      }
      const rf = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.5, ROWS * 0.9 + 3), roof); rf.position.set(0, 0.5 + ROWS * 0.55 + 4, ROWS * 0.45); g.add(rf);
      const ls = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.12, 0.2), strip); ls.position.set(0, 0.5 + ROWS * 0.55 + 3.7, -1); g.add(ls);
      this.scene.add(g);
    };
    side(2 * F.hl + 6, 0, -(F.hw + 2.6), Math.PI); side(2 * F.hl + 6, 0, F.hw + 2.6, 0);
    side(2 * F.hw + 6, -(F.hl + 3.2), 0, -Math.PI / 2); side(2 * F.hw + 6, F.hl + 3.2, 0, Math.PI / 2);
    this.crowdN = seats.length / 4;
    const geo = new THREE.CapsuleGeometry(0.17, 0.32, 2, 6);
    this.crowd = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), this.crowdN);
    this.crowdBase = new Float32Array(seats); this.crowdPhase = new Float32Array(this.crowdN).map(() => Math.random() * 10);
    for (let i = 0; i < this.crowdN; i++) { this.dummy.position.set(seats[i * 4], seats[i * 4 + 1], seats[i * 4 + 2]); this.dummy.updateMatrix(); this.crowd.setMatrixAt(i, this.dummy.matrix); this.crowd.setColorAt(i, new THREE.Color('#888')); }
    this.scene.add(this.crowd); this.paintCrowd(['#555', '#777']);
  }
  private buildArchitecture() {
    // Habillage de stade original, géométrie partagée et éclairage émissif sans lumières coûteuses.
    const steel = this.mat('#101923', 0.48, 0.58);
    const dark = this.mat('#070d16', 0.58, 0.25);
    const gold = this.mat('#e6bb62', 0.35, 0.28, '#99742b');
    const ice = this.mat('#d5f7f5', 0.4, 0.1, '#3c9b9d');
    const beam = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z); this.scene.add(mesh); return mesh;
    };
    const long = 2 * F.hl + 8, short = 2 * F.hw + 10;
    for (const side of [-1, 1]) {
      const z = side * (F.hw + 11.6), x = side * (F.hl + 12.2);
      beam(long, 0.65, 1.25, 0, 11.7, z, steel);
      beam(long, 0.10, 0.22, 0, 11.23, z - side * 0.65, gold);
      beam(long, 0.07, 0.14, 0, 11.05, z - side * 0.71, ice);
      beam(1.25, 0.65, short, x, 11.7, 0, steel);
      beam(0.20, 0.1, short, x - side * 0.68, 11.23, 0, gold);
      for (let j = -3; j <= 3; j++) {
        beam(0.17, 7.6, 0.22, j * 6.1, 7.7, z - side * 0.1, steel);
      }
      for (let j = -2; j <= 2; j++) beam(0.24, 7.6, 0.18, x, 7.7, j * 5, steel);
      // Bande de séparation lumineuse au-dessus des panneaux de bord de terrain.
      beam(2 * F.hl + 2, 0.085, 0.12, 0, 0.83, side * (F.hw + 1), gold);
      beam(long, 0.8, 0.12, 0, 6.6, z - side * 1.0, dark);
      beam(long, 0.06, 0.18, 0, 7.06, z - side * 1.1, ice);
    }
    const screenTex = canvasTex(512, 256, (c) => {
      c.fillStyle = '#07121b'; c.fillRect(0, 0, 512, 256);
      c.strokeStyle = '#e9bb59'; c.lineWidth = 9; c.strokeRect(12, 12, 488, 232);
      c.fillStyle = '#e9bb59'; c.font = '900 55px Oswald, Impact, sans-serif'; c.textAlign = 'center';
      c.fillText('NATIONS', 256, 111); c.fillStyle = '#f4f6ed'; c.fillText('ARENA', 256, 172);
      c.fillStyle = '#83bdbc'; c.font = '700 19px Oswald, Impact, sans-serif';
      c.fillText('CHOOSE  •  PLAY  •  CONQUER', 256, 215);
    });
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      beam(0.38, 6.2, 11.2, side * (F.hl + 12.1), 9.5, 0, steel);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(10.3, 5.3), screenMat);
      screen.rotation.y = Math.PI / 2; screen.position.set(side * (F.hl + 11.85), 9.5, 0);
      this.scene.add(screen);
    }
  }

  private paintCrowd(colors: string[]) {
    const c = new THREE.Color(); const neutral = ['#2a2a30', '#ece8de', '#3b3f4a', '#c9c3b5'];
    for (let i = 0; i < this.crowdN; i++) {
      const side = this.crowdBase[i * 4 + 2] < 0 ? 0 : 1; const r = Math.random();
      c.set(r < 0.62 ? colors[side % colors.length] : r < 0.8 ? colors[(side + 1) % colors.length] : neutral[i % 4]); c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      this.crowd.setColorAt(i, c);
    }
    this.crowd.instanceColor!.needsUpdate = true;
  }

  private buildBall() {
    const tex = canvasTex(256, 128, (c) => {
      c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#111' : '#d4af37'; c.beginPath(); const x = (i * 51) % 256, y = 20 + (i % 3) * 44; c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.fill(); }
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })); this.ball.castShadow = true; this.scene.add(this.ball);
    const blob = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.blobMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });
    this.ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), this.blobMat); this.ballShadow.rotation.x = -Math.PI / 2; this.scene.add(this.ballShadow);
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
    const primary = gk ? (kit[0] === '#f7d117' ? '#ff6a1a' : '#c6ff2a') : kit[0];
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
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), this.blobMat);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; g.add(shadow);
    this.scene.add(g);
    return { g, body, head, legL, legR, armL, armR, mouth, details, label, tag };
  }

  private syncTeams() {
    const m = this.game.match, teams = this.game.teams;
    const key = m && teams ? `${teams.join('-')}-${m.p.map((p) => p.name).join(',')}` : '';
    if (key === this.teamsKey) return; this.teamsKey = key;
    for (const r of this.rigs) { this.scene.remove(r.g); r.label.element.remove(); }
    this.rigs = []; if (!m || !teams) return;
    const nat = teams.map(nationById);
    this.paintCrowd([nat[0].kit[0], nat[1].kit[0]]);
    for (const p of m.p) {
      const r = this.buildPlayer(nat[p.team].kit, p.role === 0, p.i, nat[p.team]);
      r.tag.innerHTML = `<span class="sw" style="background:${nat[p.team].kit[0]}"></span>${escapeHtml(p.name)}`;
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
    this.trophy.visible = g.phase === 'ceremony';
    if (this.trophy.visible) { this.trophy.rotation.y += dt * 0.6; this.trophy.position.set(0, 0, 0); this.ceremonyPose(); }
    this.animateCrowd(dt); this.animateConfetti(dt); this.cameraUpdate(dt, s);
    for (const t of this.boardsTex) t.offset.x = (this.t * 0.05) % 1;
    this.excitement = Math.max(0.15, this.excitement - dt * 0.12);
    this.renderer.render(this.scene, this.camera); this.labels.render(this.scene, this.camera);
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
    if (fps >= (this.quality === 'high' ? 29 : 28)) return;
    if (this.quality === 'high' && this.adaptiveStep === 0) {
      // Les ombres de contact peintes sont déjà présentes sous chaque joueur.
      this.renderer.shadowMap.enabled = false; this.sun.castShadow = false;
      this.adaptiveStep = 1;
    } else if (this.renderScale > 0.64) {
      this.renderScale = this.renderScale === 1 ? 0.8 : 0.64;
      this.renderer.setPixelRatio(this.basePixelRatio * this.renderScale);
      this.resize();
      this.adaptiveStep++;
    }
  }

  private apply(s: Snap, dt: number) {
    this.rigs.forEach((r, i) => {
      const o = i * NF; const [x, z, dir, run, sp, cel, sad, dive, kick] = s.p.subarray(o, o + NF);
      r.g.position.set(x, 0, z); r.g.rotation.y = dir;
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
    this.ball.position.set(bx, by + 0.09, bz); this.ball.rotation.x += spin * dt * 3; this.ball.rotation.z += spin * dt * 1.3;
    this.ballShadow.position.set(bx, 0.016, bz); this.ballShadow.scale.setScalar(1 + by * 0.3);
    this.ownerRing.visible = s.owner >= 0 && this.ball.visible;
    if (s.owner >= 0) { const o = s.owner * NF; this.ownerRing.position.set(s.p[o], 0.02, s.p[o + 1]); }
    void dt;
  }

  private ceremonyPose() {
    const m = this.game.match; if (!m?.result) return; const w = m.result.winner;
    this.rigs.forEach((r, i) => {
      const p = m.p[i]; if (p.team !== w) { r.g.visible = false; return; }
      const a = (p.role / 5) * Math.PI * 2 + this.t * 0.25; r.g.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6); r.g.lookAt(0, 0, 0);
      r.body.position.y = Math.abs(Math.sin(this.t * 6 + i)) * 0.4; r.armL.rotation.set(0, 0, -2.6); r.armR.rotation.set(0, 0, 2.6); r.head.rotation.x = 0; r.body.rotation.set(0, 0, 0);
    });
    this.ownerRing.visible = false;
  }

  private animateCrowd(_dt: number) {
    const arr = this.crowd.instanceMatrix.array as Float32Array; const ex = this.excitement; const n = this.crowd.count;
    const stride = this.quality === 'low' ? 2 : 1; const start = Math.floor(this.t * 60) % stride;
    for (let i = start; i < n; i += stride) { const ph = this.crowdPhase[i]; arr[i * 16 + 13] = this.crowdBase[i * 4 + 1] + Math.max(0, Math.sin(this.t * (5 + ph * 0.4) + ph)) * 0.32 * ex; }
    this.crowd.instanceMatrix.needsUpdate = true;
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
      const focus = THREE.MathUtils.clamp(bx, -F.hl + 5.5, F.hl - 6.5);
      const lateral = THREE.MathUtils.clamp(bz * 0.36, -3.2, 3.2);
      const close = m.phase === 'goal';
      fov = close ? 46 : 52;
      P.set(focus - (close ? 10 : 13.2), close ? 15.7 : 20.5, lateral + 5.2);
      L.set(focus + (close ? 1.7 : 2.4), 0.55, lateral);
    }
    const alpha = mode !== this.camMode ? 1 : 1 - Math.exp(-speed * dt);
    this.camMode = mode;
    this.camPos.lerp(P, alpha); this.camLook.lerp(L, alpha);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, alpha);
      this.camera.updateProjectionMatrix();
    }
  }

  private camMode = '';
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
