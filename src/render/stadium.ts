/**
 * Mission 03C / 03C-bis — WORLD CUP ARENA.
 *
 * Stade unique, entièrement procédural et original (aucun asset tiers), fidèle aux maquettes
 * validées (02_WORLD_CUP_ARENA, 03_MATCH proposition 2) :
 *  - cuvette continue à angles arrondis, deux anneaux de gradins séparés par un bandeau LED violet ;
 *  - foule instanciée (1 draw call) colorée selon les deux nations, petits drapeaux agités ;
 *  - tribune du fond (+x, toujours face à la caméra de match) : trophée monumental, halo, faisceaux,
 *    grands drapeaux des deux nations, emblèmes N ;
 *  - panneaux LED « N » dorés, pelouse vert lumineux, marquages nets, filets texturés ;
 *  - projecteurs bleus / violets / dorés.
 * Coût maîtrisé : géométries fusionnées, instancing, textures canvas, pas de lumières dynamiques
 * supplémentaires (tout l'habillage lumineux est émissif / additif).
 */
import * as THREE from 'three';
import { F } from '../engine/sim';
import type { Nation } from '../engine/nations';
import { flagImage, flagRatio } from './flags';

export type StadiumQuality = 'low' | 'medium' | 'high';

const GOLD = '#e9bb59';
/** Contour intérieur de la cuvette (rectangle arrondi autour des panneaux). */
const BOWL = { ax: F.hl + 4.2, az: F.hw + 3.6, r: 5 };
/** Tribune d'honneur (+x) : trophée au centre du premier anneau, bannières des deux nations de part et d'autre. */
const HONOUR = { trophyD: 3.6, trophyClear: 3.0, halfZ: 12, bannerH: 3.7, bannerD: 1.3 };
/** Escaliers tous les AISLE m (largeur AISLE_W) ; vomitoires du premier anneau à la profondeur VOM.d. */
const AISLE = 9, AISLE_W = 1.0, VOM = { d: 4.4 };
const lowerY = (d: number) => LOWER.y0 + Math.max(0, (d - LOWER.d0) / LOWER.dStep) * LOWER.yStep;
/** Profil des gradins (d = distance vers l'extérieur, y = hauteur). */
const LOWER = { rows: 9, d0: 0.6, dStep: 0.95, y0: 1.2, yStep: 0.52 };
const BAND = { d: LOWER.d0 + LOWER.rows * LOWER.dStep + 0.3, y0: LOWER.y0 + LOWER.rows * LOWER.yStep, h: 1.5 };
const UPPER = { rows: 11, d0: BAND.d + 1.4, dStep: 0.95, y0: BAND.y0 + BAND.h + 0.4, yStep: 0.66 };
const TOP = { d: UPPER.d0 + UPPER.rows * UPPER.dStep, y: UPPER.y0 + UPPER.rows * UPPER.yStep };
const ROOF = { y0: TOP.y + 4.4, y1: TOP.y + 5.6, over: 8.5 };

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Emblème original NATIONS ARENA : hexagone doré et N. */
function drawEmblem(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, glow = true) {
  c.save(); c.translate(cx, cy);
  if (glow) { c.shadowColor = '#ffcf6b'; c.shadowBlur = r * 0.5; }
  c.lineWidth = r * 0.16; c.strokeStyle = GOLD; c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  c.closePath(); c.stroke();
  c.shadowBlur = 0; c.fillStyle = GOLD; c.font = `900 ${r * 1.15}px Oswald, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('N', 0, r * 0.06);
  c.restore();
}

/** Point du contour arrondi à l'abscisse curviligne s, et normale sortante. */
function bowlPath(samples: number) {
  const { ax, az, r } = BOWL;
  const segs: { p: THREE.Vector2; n: THREE.Vector2; s: number }[] = [];
  // Parcours : 4 côtés droits + 4 quarts de cercle.
  const pts: { p: THREE.Vector2; n: THREE.Vector2 }[] = [];
  const corner = (cx: number, cz: number, a0: number) => {
    for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * Math.PI / 2; const n = new THREE.Vector2(Math.cos(a), Math.sin(a)); pts.push({ p: new THREE.Vector2(cx + n.x * r, cz + n.y * r), n }); }
  };
  corner(ax - r, az - r, 0); corner(-(ax - r), az - r, Math.PI / 2); corner(-(ax - r), -(az - r), Math.PI); corner(ax - r, -(az - r), Math.PI * 1.5);
  pts.push(pts[0]);
  // Rééchantillonnage régulier (pour UV et sièges).
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].p.distanceTo(pts[i - 1].p));
  const total = cum[cum.length - 1];
  for (let k = 0; k <= samples; k++) {
    const s = (k / samples) * total; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    segs.push({ p: pts[i - 1].p.clone().lerp(pts[i].p, f), n: pts[i - 1].n.clone().lerp(pts[i].n, f).normalize(), s });
  }
  return { segs, total };
}

/** Balaye un profil (d, y) le long du contour : un seul maillage pour toute la cuvette. */
function sweep(profile: [number, number][], samples: number, uScale = 0) {
  const { segs } = bowlPath(samples);
  const pos: number[] = [], uv: number[] = [];
  for (let k = 0; k < segs.length - 1; k++) {
    const a = segs[k], b = segs[k + 1];
    for (let j = 0; j < profile.length - 1; j++) {
      const q = [[a, profile[j]], [b, profile[j]], [b, profile[j + 1]], [a, profile[j + 1]]] as const;
      const v = q.map(([sg, [d, y]]) => [sg.p.x + sg.n.x * d, y, sg.p.y + sg.n.y * d]);
      const u = q.map(([sg], i) => [uScale ? sg.s / uScale : 0, i < 2 ? 0 : 1]);
      for (const i of [0, 2, 1, 0, 3, 2]) { pos.push(...v[i]); uv.push(...u[i]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function stepProfile(t: { rows: number; d0: number; dStep: number; y0: number; yStep: number }): [number, number][] {
  const p: [number, number][] = [[t.d0, t.y0 - 0.9]];
  for (let r = 0; r < t.rows; r++) { const d = t.d0 + r * t.dStep, y = t.y0 + r * t.yStep; p.push([d, y], [d + t.dStep, y]); }
  return p;
}

/** Dessine un vrai drapeau (SVG) dans un canvas aux proportions officielles. */
async function flagCanvasTexture(n: Nation, h = 256) {
  const img = await flagImage(n.id), r = flagRatio(n.id), w = Math.round(h * r);
  return canvasTex(w, h, (c) => {
    if (img) c.drawImage(img, 0, 0, w, h);
    else n.stripes.forEach((col, i) => { c.fillStyle = col; const k = n.stripes.length; if (n.dir === 'v') c.fillRect((i * w) / k, 0, w / k + 1, h); else c.fillRect(0, (i * h) / k, w, h / k + 1); });
    // Légers plis de tissu.
    const g = c.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, i % 2 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.06)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

/** Silhouette de supporter (tête, torse, bras) en 3 postures ; attribut aPart : 0 = vêtement, 1 = peau. */
function supporterGeometry(pose: 0 | 1 | 2) {
  const parts: THREE.BufferGeometry[] = [], skin: boolean[] = [];
  const add = (g: THREE.BufferGeometry, isSkin = false) => { parts.push(g); skin.push(isSkin); };
  const torso = new THREE.CylinderGeometry(0.15, 0.12, 0.44, 5, 1, true); torso.translate(0, 0.3, 0); add(torso);
  const shoulders = new THREE.CylinderGeometry(0.02, 0.15, 0.06, 5, 1, true); shoulders.translate(0, 0.55, 0); add(shoulders);
  const head = new THREE.IcosahedronGeometry(0.12, 0); head.scale(0.95, 1.1, 0.95); head.translate(0, 0.72, 0); add(head, true);
  const arm = (side: number, up: boolean, wave = false) => {
    const a = new THREE.CylinderGeometry(0.045, 0.04, up ? 0.44 : 0.38, 4, 1, true);
    if (up) { a.translate(0, 0.22, 0); a.rotateZ(side * (wave ? -0.15 : -0.35)); a.translate(side * 0.15, 0.55, 0.02); }
    else { a.translate(0, -0.19, 0); a.rotateZ(side * 0.18); a.rotateX(-0.35); a.translate(side * 0.17, 0.53, 0.02); }
    add(a);
    if (up) { const h = new THREE.OctahedronGeometry(0.055, 0); h.translate(side * (wave ? 0.2 : 0.32), up ? 0.98 : 0.2, 0.02); add(h, true); }
  };
  if (pose === 0) { arm(-1, false); arm(1, false); }
  else if (pose === 1) { arm(-1, true); arm(1, true); }
  else { arm(-1, false); arm(1, true, true); }
  const pos: number[] = [], nor: number[] = [], part: number[] = [];
  parts.forEach((g0, i) => {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals();
    pos.push(...(g.attributes.position.array as Float32Array)); nor.push(...(g.attributes.normal.array as Float32Array));
    for (let v = 0; v < g.attributes.position.count; v++) part.push(skin[i] ? 1 : 0);
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  return out;
}
const SKIN_TONES = ['#f1c7a5', '#d9a47c', '#b07a52', '#8a5a3a', '#5e3b26'];

export class Stadium {
  readonly group = new THREE.Group();
  /** Trois postures (bras le long du corps, bras levés, un bras agité) : 3 appels de dessin pour toute la foule. */
  private crowds: { mesh: THREE.InstancedMesh; n: number; side: Int8Array }[] = [];
  private flags!: THREE.InstancedMesh; private flagBase!: Float32Array; private flagN = 0;
  private flagAtlas: THREE.CanvasTexture | null = null;
  private bigFlags: THREE.Mesh[] = [];
  private teamFlags: THREE.Texture[] = [];
  private flagUniforms = { uTime: { value: 0 } };
  private crowdUniforms = { uTime: { value: 0 }, uEx: { value: 0.2 } };
  private frameNo = 0;
  private ledTex: THREE.Texture[] = [];
  private beams: { m: THREE.Mesh; a: number; sp: number }[] = [];
  private monument!: THREE.Group;
  private dummy = new THREE.Object3D();
  private teamsKey = '';

  constructor(private quality: StadiumQuality) {
    this.buildSky(); this.buildPitch(); this.buildBoards(); this.buildGoals(); this.buildBowl(); this.buildCrowd();
    this.buildRoof(); this.buildMonument(); this.buildBigFlags(); this.buildBeams();
    this.setNeutral();
  }

  /** Hors match (inscriptions, entracte) : foule festive multicolore et bannières NATIONS ARENA. */
  setNeutral() {
    if (this.teamsKey === 'neutral') return; this.teamsKey = 'neutral';
    const c = new THREE.Color(), pal = ['#e02b35', '#1f4fd1', '#f7d117', '#0b8a3e', '#ffffff', '#75aadb', '#ff7a1a', '#9a5cff', '#e9bb59', '#ff4fa3'];
    for (const cr of this.crowds) { for (let i = 0; i < cr.n; i++) cr.mesh.setColorAt(i, c.set(pal[Math.floor(Math.random() * pal.length)]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12)); cr.mesh.instanceColor!.needsUpdate = true; }
    const banner = canvasTex(384, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#3a1786'); gr.addColorStop(1, '#170a3d');
      g.fillStyle = gr; g.fillRect(0, 0, 384, 256); drawEmblem(g, 192, 128, 80);
    });
    this.bigFlags.forEach((f) => { f.scale.set(1.5, 1, 1); this.setFlagMap(f, banner); });
    this.setAtlas(banner, banner);
  }

  private setFlagMap(f: THREE.Mesh, t: THREE.Texture) { const m = f.material as THREE.MeshStandardMaterial; m.map = t; m.emissiveMap = t; m.needsUpdate = true; }
  private setAtlas(a: THREE.Texture, b: THREE.Texture) {
    // Atlas 2 cases (équipe 0 | équipe 1) pour les petits drapeaux instanciés.
    const ia = a.image as HTMLCanvasElement, ib = b.image as HTMLCanvasElement;
    const tex = canvasTex(256, 128, (c) => { c.drawImage(ia, 0, 0, 128, 128); c.drawImage(ib, 128, 0, 128, 128); });
    this.flagAtlas?.dispose(); this.flagAtlas = tex;
    const m = this.flags.material as THREE.MeshBasicMaterial; m.map = tex; m.needsUpdate = true;
  }

  /** Statistiques utiles aux mesures. */
  get stats() { return { crowd: this.crowds.reduce((s, c) => s + c.mesh.count, 0), flags: this.flags.count }; }

  setQuality(q: StadiumQuality) {
    this.quality = q;
    for (const c of this.crowds) c.mesh.count = Math.floor(c.n * (q === 'low' ? 0.5 : q === 'medium' ? 0.8 : 1));
    this.flags.count = Math.floor(this.flagN * (q === 'low' ? 0.5 : 1));
    this.beams.forEach((b, i) => (b.m.visible = q !== 'low' || i % 2 === 0));
  }

  // ------------------------------------------------------------------ ciel
  private buildSky() {
    const sky = canvasTex(4, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#070616'); g.addColorStop(0.4, '#171045'); g.addColorStop(0.7, '#36207a'); g.addColorStop(0.86, '#5a3aa8'); g.addColorStop(1, '#2a1a5c');
      c.fillStyle = g; c.fillRect(0, 0, 4, 512);
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(160, 24, 12), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -1; this.group.add(dome);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: '#140f2a', roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.03; this.group.add(floor);
  }

  // ------------------------------------------------------------------ pelouse
  private buildPitch() {
    const W = F.hl * 2 + 6.4, H = F.hw * 2 + 5.6, S = this.quality === 'low' ? 26 : 44;
    const tex = canvasTex(Math.round(W * S), Math.round(H * S), (c) => {
      const X = (x: number) => (x + W / 2) * S, Z = (z: number) => (z + H / 2) * S;
      c.fillStyle = '#23701f'; c.fillRect(0, 0, W * S, H * S);
      // Bandes de tonte larges et élégantes + léger quadrillage croisé.
      const n = 12;
      for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#2b7e27' : '#358f2f'; c.fillRect(X(-F.hl + (i * 2 * F.hl) / n), 0, (2 * F.hl / n) * S + 1, H * S); }
      for (let j = 0; j < 8; j++) if (j % 2) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(0, Z(-F.hw + (j * 2 * F.hw) / 8), W * S, (2 * F.hw / 8) * S); }
      // Brins d'herbe : texture fine, sombre et claire.
      for (let i = 0; i < 26000; i++) {
        const x = Math.random() * W * S, y = Math.random() * H * S, l = 2 + Math.random() * 5;
        c.strokeStyle = Math.random() < 0.55 ? `rgba(8,40,8,${0.05 + Math.random() * 0.08})` : `rgba(190,240,140,${0.03 + Math.random() * 0.06})`;
        c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 2, y - l); c.stroke();
      }
      const glow = c.createRadialGradient(X(0), Z(0), 0, X(0), Z(0), W * S * 0.6);
      glow.addColorStop(0, 'rgba(255,255,210,.07)'); glow.addColorStop(1, 'rgba(0,20,0,.25)');
      c.fillStyle = glow; c.fillRect(0, 0, W * S, H * S);
      c.strokeStyle = 'rgba(250,252,245,.94)'; c.lineWidth = 0.12 * S; c.lineCap = 'round';
      c.strokeRect(X(-F.hl), Z(-F.hw), 2 * F.hl * S, 2 * F.hw * S);
      c.beginPath(); c.moveTo(X(0), Z(-F.hw)); c.lineTo(X(0), Z(F.hw)); c.stroke();
      c.beginPath(); c.arc(X(0), Z(0), 3 * S, 0, 7); c.stroke();
      c.fillStyle = '#fff';
      for (const s of [-1, 1]) {
        const gx = s * F.hl;
        c.strokeRect(Math.min(X(gx), X(gx - s * F.boxD)), Z(-F.boxHW), F.boxD * S, 2 * F.boxHW * S);
        c.strokeRect(Math.min(X(gx), X(gx - s * 2)), Z(-F.ghw - 1), 2 * S, (2 * F.ghw + 2) * S);
        c.beginPath(); c.arc(X(gx - s * F.spot), Z(0), 0.16 * S, 0, 7); c.fill();
        c.beginPath(); c.arc(X(gx - s * F.boxD), Z(0), 2 * S, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke();
        for (const z of [-1, 1]) { c.beginPath(); c.arc(X(gx), Z(z * F.hw), 0.8 * S, 0, 7); c.stroke(); }
      }
      c.beginPath(); c.arc(X(0), Z(0), 0.16 * S, 0, 7); c.fill();
      c.globalAlpha = 0.12; drawEmblem(c, X(0), Z(0), 1.9 * S, false); c.globalAlpha = 1;
    });
    tex.anisotropy = 16;
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, emissive: '#0a2208', emissiveIntensity: 0.3 }));
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; this.group.add(pitch);
    const track = new THREE.Mesh(new THREE.PlaneGeometry(2 * BOWL.ax + 4, 2 * BOWL.az + 4), new THREE.MeshStandardMaterial({ color: '#1d1440', roughness: 0.75 }));
    track.rotation.x = -Math.PI / 2; track.position.y = -0.01; this.group.add(track);
  }

  // ------------------------------------------------------------------ panneaux LED
  private ledTexture(accent: string) {
    const t = canvasTex(1024, 96, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 96); g.addColorStop(0, '#2a0f5c'); g.addColorStop(1, '#14082f');
      c.fillStyle = g; c.fillRect(0, 0, 1024, 96);
      c.fillStyle = accent; c.fillRect(0, 0, 1024, 4); c.fillRect(0, 92, 1024, 4);
      for (let i = 0; i < 2; i++) {
        const o = i * 512;
        drawEmblem(c, o + 60, 48, 30);
        c.font = '800 44px Oswald, Impact, sans-serif'; c.textBaseline = 'middle';
        c.fillStyle = '#ffffff'; c.fillText('NATIONS', o + 110, 50); c.fillStyle = GOLD; c.fillText('ARENA', o + 270, 50);
        drawEmblem(c, o + 440, 48, 30);
      }
    });
    t.wrapS = THREE.RepeatWrapping; this.ledTex.push(t); return t;
  }
  private buildBoards() {
    const base = this.ledTexture('#7b4dff');
    const add = (w: number, x: number, z: number, ry: number) => {
      const t = base.clone(); t.repeat.set(w / 11, 1); t.needsUpdate = true; this.ledTex.push(t);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, 0.14), new THREE.MeshBasicMaterial({ map: t }));
      m.position.set(x, 0.4, z); m.rotation.y = ry; this.group.add(m);
    };
    add(2 * F.hl + 2, 0, -F.hw - 1.1, 0); add(2 * F.hl + 2, 0, F.hw + 1.1, Math.PI);
    for (const s of [-1, 1]) {
      const w = F.hw - F.ghw - 1.2;
      add(w, s * (F.hl + 2.2), -(F.hw + F.ghw + 1.2) / 2, s * Math.PI / 2); add(w, s * (F.hl + 2.2), (F.hw + F.ghw + 1.2) / 2, s * Math.PI / 2);
    }
  }

  // ------------------------------------------------------------------ buts
  private buildGoals() {
    const post = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.25 });
    // Mailles hexagonales serrées, blanches et opaques : le filet se lit nettement depuis la caméra de match.
    const netTex = canvasTex(128, 128, (c) => {
      c.clearRect(0, 0, 128, 128); c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 0); c.moveTo(0, 0); c.lineTo(0, 128); c.moveTo(0, 0); c.lineTo(128, 128); c.stroke();
    });
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    const netMat = (w: number, h: number) => { const t = netTex.clone(); t.repeat.set(w / 0.24, h / 0.24); t.needsUpdate = true; return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: false, opacity: 0.95, color: '#f4f6ff' }); };
    const depth = 1.5;
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * F.hl;
      const cyl = (len: number, r = 0.08) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), post);
      for (const z of [-F.ghw, F.ghw]) {
        const p = cyl(F.gh); p.position.set(0, F.gh / 2, z); p.castShadow = true; g.add(p);
        const back = cyl(F.gh, 0.035); back.position.set(s * depth, F.gh / 2, z); g.add(back);
        const ground = cyl(depth, 0.035); ground.rotation.z = Math.PI / 2; ground.position.set(s * depth / 2, 0.03, z); g.add(ground);
      }
      const bar = cyl(2 * F.ghw); bar.rotation.x = Math.PI / 2; bar.position.y = F.gh; g.add(bar);
      const backBar = cyl(2 * F.ghw, 0.035); backBar.rotation.x = Math.PI / 2; backBar.position.set(s * depth, 0.03, 0); g.add(backBar);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * F.ghw, F.gh), netMat(2 * F.ghw, F.gh)); back.position.set(s * depth, F.gh / 2, 0); back.rotation.y = Math.PI / 2; g.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, 2 * F.ghw), netMat(depth, 2 * F.ghw)); top.rotation.x = Math.PI / 2; top.position.set(s * depth / 2, F.gh, 0); g.add(top);
      for (const z of [-F.ghw, F.ghw]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, F.gh), netMat(depth, F.gh)); side.position.set(s * depth / 2, F.gh / 2, z); g.add(side); }
      this.group.add(g);
    }
  }

  // ------------------------------------------------------------------ cuvette
  /** Texture des gradins : sièges, et escalier clair tous les AISLE mètres (u = abscisse / AISLE). */
  private seatTexture(tint: string) {
    const t = canvasTex(512, 32, (c) => {
      c.fillStyle = tint; c.fillRect(0, 0, 512, 32);
      const seatW = 512 / (AISLE / 0.55);
      for (let x = (AISLE_W / AISLE) * 512; x < 512; x += seatW) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x, 0, 2, 32); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x + 3, 2, seatW - 6, 6); }
      const aw = (AISLE_W / AISLE) * 512;
      c.fillStyle = '#8f8aa8'; c.fillRect(0, 0, aw, 32);
      c.fillStyle = '#e9bb59'; c.fillRect(0, 0, aw, 3);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(aw - 3, 0, 3, 32); c.fillRect(0, 0, 3, 32);
    });
    t.wrapS = THREE.RepeatWrapping; return t;
  }
  private buildBowl() {
    const samples = 200;
    const lowerMat = new THREE.MeshStandardMaterial({ map: this.seatTexture('#2c1f66'), roughness: 0.8 });
    const upperMat = new THREE.MeshStandardMaterial({ map: this.seatTexture('#23195a'), roughness: 0.8 });
    const wall = new THREE.MeshStandardMaterial({ color: '#1b1442', roughness: 0.85 });
    this.group.add(new THREE.Mesh(sweep(stepProfile(LOWER), samples, AISLE), lowerMat));
    this.group.add(new THREE.Mesh(sweep(stepProfile(UPPER), samples, AISLE), upperMat));
    this.group.add(new THREE.Mesh(sweep([[0, 0], [0, LOWER.y0 - 0.9]], samples), wall));
    // Coursive entre les anneaux, nez du balcon, mur arrière et façade (pas de vide noir).
    this.group.add(new THREE.Mesh(sweep([[BAND.d - 0.6, BAND.y0], [BAND.d, BAND.y0], [BAND.d + 0.2, BAND.y0 + BAND.h + 0.1], [UPPER.d0, UPPER.y0 - 0.7]], samples), wall));
    this.group.add(new THREE.Mesh(sweep([[TOP.d, TOP.y], [TOP.d, TOP.y + 1.2], [TOP.d + 0.6, TOP.y + 1.2], [TOP.d + 0.6, 0]], samples), wall));
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.3, emissive: '#7a5a1c', emissiveIntensity: 0.6 });
    this.group.add(new THREE.Mesh(sweep([[0.05, 0.95], [0.05, 1.08]], samples), gold));
    const band = this.ledTexture('#3fb6ff');
    this.group.add(new THREE.Mesh(sweep([[BAND.d, BAND.y0], [BAND.d, BAND.y0 + BAND.h]], samples, BAND.h * 10.7), new THREE.MeshBasicMaterial({ map: band, side: THREE.DoubleSide })));
    const neon = (col: string, d: number, y: number) => this.group.add(new THREE.Mesh(sweep([[d, y], [d, y + 0.09]], samples), new THREE.MeshBasicMaterial({ color: col })));
    neon('#8a5cff', BAND.d - 0.02, BAND.y0 - 0.12); neon('#4cc3ff', BAND.d - 0.02, BAND.y0 + BAND.h + 0.03);
    neon('#8a5cff', TOP.d - 0.1, TOP.y + 1.25);
    // Accès (vomitoires) du premier anneau : ouvertures sombres cerclées d'or, une sur deux travées.
    const { segs } = bowlPath(Math.round(this.perimeter() / 0.5));
    const vomMat = new THREE.MeshBasicMaterial({ color: '#07050f' }), frameMat = new THREE.MeshBasicMaterial({ color: GOLD });
    const vomGeo = new THREE.BoxGeometry(1.8, 1.5, 0.2), frameGeo = new THREE.BoxGeometry(2.05, 0.1, 0.22);
    for (const sg of segs) {
      const m = sg.s % (AISLE * 2); if (m < 2.1 || m > 2.6 || this.inHonour(sg)) continue;
      const d = VOM.d, y = lowerY(d) + 0.1, ry = Math.atan2(-sg.n.x, -sg.n.y);
      const v = new THREE.Mesh(vomGeo, vomMat); v.position.set(sg.p.x + sg.n.x * d, y + 0.75, sg.p.y + sg.n.y * d); v.rotation.y = ry; this.group.add(v);
      const f = new THREE.Mesh(frameGeo, frameMat); f.position.copy(v.position); f.position.y += 0.8; f.rotation.y = ry; this.group.add(f);
    }
  }
  private perimeter() { return bowlPath(8).total; }
  /** Tribune d'honneur (+x) : zone réservée au trophée et aux bannières. */
  private inHonour(sg: { p: THREE.Vector2; n: THREE.Vector2 }) { return sg.n.x > 0.9 && Math.abs(sg.p.y) < HONOUR.halfZ; }

  // ------------------------------------------------------------------ foule
  private buildCrowd() {
    const seats: number[][] = [[], [], []];
    const sides: number[][] = [[], [], []];
    const add = (t: typeof LOWER, lower: boolean) => {
      for (let r = 0; r < t.rows; r++) {
        const d = t.d0 + r * t.dStep + t.dStep * 0.45, y = t.y0 + r * t.yStep;
        const { segs } = bowlPath(Math.round((this.perimeter() + d * 6.3) / 0.62));
        for (const sg of segs) {
          if (sg.s % AISLE < AISLE_W + 0.15) continue; // escaliers
          if (Math.random() < 0.04) continue; // rythme naturel
          { const m2 = sg.s % (AISLE * 2); if (lower && m2 > 1.2 && m2 < 3.5 && Math.abs(d - VOM.d) < 1.2 && !(sg.n.x > 0.9 && Math.abs(sg.p.y) < HONOUR.halfZ)) continue; } // vomitoires
          if (lower && sg.n.x > 0.9 && Math.abs(sg.p.y) < HONOUR.trophyClear) continue; // podium du trophée
          const r0 = Math.random(), pose = r0 < 0.62 ? 0 : r0 < 0.84 ? 1 : 2;
          seats[pose].push(sg.p.x + sg.n.x * d + (Math.random() - 0.5) * 0.1, y, sg.p.y + sg.n.y * d, Math.atan2(-sg.n.x, -sg.n.y) + (Math.random() - 0.5) * 0.4);
          sides[pose].push(sg.p.y < 0 ? 0 : 1);
        }
      }
    };
    add(LOWER, true); add(UPPER, false);
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.crowdUniforms.uTime; sh.uniforms.uEx = this.crowdUniforms.uEx;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nattribute float aPart;\nattribute vec3 aSkin;\nuniform float uTime;\nuniform float uEx;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += max(0.0, sin(uTime * (5.0 + aPhase * 0.4) + aPhase)) * (0.05 + 0.28 * uEx);')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.xyz = mix(vColor.xyz, aSkin, aPart);');
    };
    const skins = SKIN_TONES.map((h) => new THREE.Color(h));
    for (const pose of [0, 1, 2] as const) {
      // Ordre aléatoire : réduire `count` (qualité basse) éclaircit toute la foule uniformément.
      const list = seats[pose].map((_, i) => i).filter((i) => i % 4 === 0).map((i) => i / 4);
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      const n = list.length, geo = supporterGeometry(pose);
      const phase = new Float32Array(n).map(() => Math.random() * 10), skin = new Float32Array(n * 3);
      const mesh = new THREE.InstancedMesh(geo, mat, n), side = new Int8Array(n);
      list.forEach((src, i) => {
        const [x, y, z, ry] = seats[pose].slice(src * 4, src * 4 + 4);
        this.dummy.position.set(x, y, z); this.dummy.rotation.set(0, ry, 0); const sc = 0.88 + Math.random() * 0.28; this.dummy.scale.set(sc, sc * (0.92 + Math.random() * 0.16), sc); this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix); mesh.setColorAt(i, new THREE.Color('#888'));
        skins[Math.floor(Math.random() * skins.length)].toArray(skin, i * 3);
        side[i] = sides[pose][src];
      });
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
      geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
      this.group.add(mesh); this.crowds.push({ mesh, n, side });
    }
    // Petits drapeaux agités (instanciés, atlas des deux drapeaux).
    const fl: number[] = [];
    for (const pose of [1, 2]) for (let i = 0; i < seats[pose].length / 4; i += 3) fl.push(seats[pose][i * 4], seats[pose][i * 4 + 1] + 1.0, seats[pose][i * 4 + 2], seats[pose][i * 4 + 3], sides[pose][i]);
    this.flagN = fl.length / 5; this.flagBase = new Float32Array(fl);
    const fg = new THREE.PlaneGeometry(0.66, 0.44); fg.translate(0.36, 0, 0);
    const sideAttr = new Float32Array(this.flagN); for (let i = 0; i < this.flagN; i++) sideAttr[i] = this.flagBase[i * 5 + 4];
    fg.setAttribute('aSide', new THREE.InstancedBufferAttribute(sideAttr, 1));
    const fm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    fm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x = vMapUv.x * 0.5 + aSide * 0.5;\n#endif');
    };
    this.flags = new THREE.InstancedMesh(fg, fm, this.flagN);
    this.group.add(this.flags);
  }

  /** Couleurs des supporters, drapeaux et bannières selon les deux nations (équipe 0 côté z < 0). */
  setTeams(a: Nation, b: Nation) {
    const key = `${a.id}-${b.id}`; if (key === this.teamsKey) return; this.teamsKey = key;
    const c = new THREE.Color(), neutral = ['#f1ece2', '#2d2a3a', '#ffd34d', '#ff4fa3', '#47d1ff'];
    const pal = [[a.kit[0], a.kit[1], a.stripes[0]], [b.kit[0], b.kit[1], b.stripes[0]]];
    for (const cr of this.crowds) {
      for (let i = 0; i < cr.n; i++) {
        const side = cr.side[i], r = Math.random();
        c.set(r < 0.7 ? pal[side][Math.floor(Math.random() * 3)] : r < 0.82 ? pal[1 - side][Math.floor(Math.random() * 3)] : neutral[i % neutral.length]);
        cr.mesh.setColorAt(i, c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.14));
      }
      cr.mesh.instanceColor!.needsUpdate = true;
    }
    Promise.all([flagCanvasTexture(a), flagCanvasTexture(b)]).then(([ta, tb]) => {
      if (this.teamsKey !== key) { ta.dispose(); tb.dispose(); return; }
      [ta, tb].forEach((t, i) => { const r = flagRatio([a, b][i].id); this.bigFlags[i].scale.set(r, 1, 1); this.setFlagMap(this.bigFlags[i], t); });
      this.teamFlags.forEach((t) => t.dispose()); this.teamFlags = [ta, tb]; // 04A : libère les drapeaux du match précédent
      this.setAtlas(ta, tb);
    });
  }

  // ------------------------------------------------------------------ toit et projecteurs
  private buildRoof() {
    const samples = 140, R = ROOF;
    // Toit en porte-à-faux : dessus sombre, sous-face éclairée (lumière renvoyée par la pelouse).
    this.group.add(new THREE.Mesh(sweep([[TOP.d + 0.6, R.y0], [TOP.d - R.over, R.y1], [TOP.d - R.over, R.y1 - 0.35], [TOP.d + 0.6, R.y0 - 0.5]], samples),
      new THREE.MeshStandardMaterial({ color: '#2a2160', roughness: 0.55, metalness: 0.35, emissive: '#1a1240', emissiveIntensity: 0.6, side: THREE.DoubleSide })));
    this.group.add(new THREE.Mesh(sweep([[TOP.d - R.over, R.y1 - 0.4], [TOP.d - R.over, R.y1 - 0.28]], samples), new THREE.MeshBasicMaterial({ color: '#b48cff' })));
    // Fermes radiales sous le toit (instanciées).
    const { segs } = bowlPath(Math.round(this.perimeter() / 3));
    const ribGeo = new THREE.BoxGeometry(0.18, 0.5, R.over + 0.8); ribGeo.translate(0, 0, -(R.over + 0.8) / 2);
    const ribs = new THREE.InstancedMesh(ribGeo, new THREE.MeshStandardMaterial({ color: '#3a3170', roughness: 0.5, metalness: 0.5 }), segs.length - 1);
    // Rampes de projecteurs : groupes de 3 panneaux, plus halos additifs.
    const lampGeo = new THREE.BoxGeometry(2.6, 0.9, 0.25), lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: '#f8faff' }), segs.length - 1);
    const glowTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(210,225,255,.6)'); g.addColorStop(1, 'rgba(120,120,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 });
    for (let k = 0; k < segs.length - 1; k++) {
      const sg = segs[k], ry = Math.atan2(sg.n.x, sg.n.y);
      this.dummy.position.set(sg.p.x + sg.n.x * (TOP.d + 0.4), R.y0 - 0.3, sg.p.y + sg.n.y * (TOP.d + 0.4)); this.dummy.rotation.set(-0.12, ry, 0); this.dummy.scale.setScalar(1); this.dummy.updateMatrix(); ribs.setMatrixAt(k, this.dummy.matrix);
      const d = TOP.d - R.over + 0.6;
      this.dummy.position.set(sg.p.x + sg.n.x * d, R.y1 - 0.75, sg.p.y + sg.n.y * d); this.dummy.rotation.set(0.5, ry + Math.PI, 0); this.dummy.updateMatrix(); lamps.setMatrixAt(k, this.dummy.matrix);
      if (k % 2 === 0 && this.quality !== 'low') { const sp = new THREE.Sprite(glowMat); sp.scale.set(8, 8, 1); sp.position.copy(this.dummy.position); this.group.add(sp); }
    }
    this.group.add(ribs, lamps);
  }

  // ------------------------------------------------------------------ trophée monumental (design exclusif NATIONS ARENA)
  private buildMonument() {
    const g = (this.monument = new THREE.Group());
    const d = HONOUR.trophyD;
    g.position.set(BOWL.ax + d, lowerY(d) - 0.9, 0); g.scale.setScalar(0.66);
    const gold = new THREE.MeshStandardMaterial({ color: '#f4cd68', metalness: 1, roughness: 0.18, emissive: '#6e4a10', emissiveIntensity: 0.55 });
    const darkGold = new THREE.MeshStandardMaterial({ color: '#b8872a', metalness: 1, roughness: 0.3, emissive: '#3a2606', emissiveIntensity: 0.5 });
    const ink = new THREE.MeshStandardMaterial({ color: '#0e0b1c', roughness: 0.25, metalness: 0.6 });
    // Socle hexagonal à deux étages, liserés dorés et médaillon N en façade.
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 1.2, 6), ink); base1.position.y = 0.6; base1.rotation.y = Math.PI / 6; g.add(base1);
    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 1.1, 6), ink); base2.position.y = 1.75; base2.rotation.y = Math.PI / 6; g.add(base2);
    for (const [r, y] of [[3.15, 1.2], [2.35, 2.3]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 6), gold); ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 6; ring.position.y = y; g.add(ring); }
    const medal = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); drawEmblem(c, 128, 128, 92, false); });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: medal, transparent: true }));
    plate.position.set(-2.16, 1.75, 0); plate.rotation.y = -Math.PI / 2; g.add(plate);
    // Coupe : trois rubans dorés en hélice qui s'élèvent et portent un ballon d'or à facettes hexagonales.
    const stem = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.7, 0], [0.55, 0.3], [0.3, 0.9], [0.24, 2.6], [0.4, 3.4], [0, 3.6]].map(([x, y]) => new THREE.Vector2(x, y)), 24), darkGold);
    stem.position.y = 2.3; g.add(stem);
    for (let i = 0; i < 3; i++) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24, a = i * (Math.PI * 2 / 3) + t * Math.PI * 1.25, r = 0.55 + Math.sin(t * Math.PI) * 1.15;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 2.4 + t * 4.6, Math.sin(a) * r));
      }
      const ribbon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.17, 8, false), gold);
      ribbon.scale.set(1, 1, 1); g.add(ribbon);
    }
    const hexTex = canvasTex(512, 256, (c) => {
      c.fillStyle = '#f4cd68'; c.fillRect(0, 0, 512, 256); c.strokeStyle = '#8a5f14'; c.lineWidth = 5;
      const R = 26, h = R * Math.sqrt(3);
      for (let y = 0, row = 0; y < 300; y += h / 2, row++) for (let x = (row % 2) * R * 1.5; x < 560; x += R * 3) {
        c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; c.lineTo(x + R * Math.cos(a), y + R * Math.sin(a)); } c.closePath(); c.stroke();
      }
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.25, 32, 20), new THREE.MeshStandardMaterial({ map: hexTex, metalness: 1, roughness: 0.22, emissive: '#5a3c0c', emissiveIntensity: 0.5 }));
    ball.position.y = 7.9; g.add(ball);
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), gold); crown.position.y = 9.45; crown.scale.set(1, 1.5, 1); g.add(crown);
    // Halo doré/violet derrière la coupe.
    const halo = canvasTex(256, 256, (c) => { const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,214,120,.85)'); gr.addColorStop(0.35, 'rgba(160,90,255,.32)'); gr.addColorStop(1, 'rgba(60,40,200,0)'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); });
    const hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); hs.scale.set(17, 17, 1); hs.position.set(1.5, 6.5, 0); g.add(hs);
    this.group.add(g);
  }

  private buildBigFlags() {
    // Deux bannières suspendues au balcon de la tribune d'honneur, de part et d'autre du trophée (vrais drapeaux, proportions officielles).
    const h = HONOUR.bannerH, geo = new THREE.PlaneGeometry(h, h, 20, 10);
    for (const s of [-1, 1]) {
      const m = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.32, roughness: 0.85, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.flagUniforms.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 1.2 - uTime * 2.0) * 0.1 + sin(position.y * 1.4 + uTime * 1.5) * 0.08;');
      };
      const pivot = new THREE.Group();
      const f = new THREE.Mesh(geo, m); f.position.x = s * h / 2; // pivot au bord intérieur : l'élargissement selon le ratio part du trophée
      pivot.add(f);
      // Accroché sous la coursive, légèrement incliné selon la pente du premier anneau.
      pivot.position.set(BOWL.ax + HONOUR.bannerD, BAND.y0 - h / 2 - 0.15, s * HONOUR.trophyClear);
      pivot.rotation.set(0, -Math.PI / 2, 0); pivot.rotateX(-0.42);
      this.group.add(pivot); this.bigFlags[s < 0 ? 0 : 1] = pivot as unknown as THREE.Mesh;
      (pivot as unknown as { material: THREE.Material }).material = m;
    }
  }

  private buildBeams() {
    const tex = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.5)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
    const cols = ['#3f8cff', '#9a5cff', '#ffcf5c', '#3f8cff', '#9a5cff', '#ffcf5c'];
    cols.forEach((col, i) => {
      const geo = new THREE.ConeGeometry(2, 34, 16, 1, true); geo.translate(0, 17, 0); geo.rotateX(Math.PI);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.5 }));
      m.position.set(BOWL.ax + TOP.d + 0.3, ROOF.y0 - 0.5, (i - 2.5) * 6.5);
      this.group.add(m); this.beams.push({ m, a: i * 0.8, sp: 0.25 + (i % 3) * 0.08 });
    });
  }

  // ------------------------------------------------------------------ animation
  update(t: number, excitement: number) {
    this.crowdUniforms.uTime.value = t; this.crowdUniforms.uEx.value = excitement;
    const fn = this.flags.count, d = this.dummy, stride = this.quality === 'high' ? 1 : 2;
    if (++this.frameNo % stride === 0) {
      for (let i = 0; i < fn; i++) {
        const k = i * 5; d.position.set(this.flagBase[k], this.flagBase[k + 1] + Math.sin(t * 6 + i) * 0.08 * (0.5 + excitement), this.flagBase[k + 2]);
        d.rotation.set(0, this.flagBase[k + 3] + Math.sin(t * 3 + i * 1.7) * 0.9, Math.sin(t * 4 + i) * 0.25); d.scale.setScalar(1); d.updateMatrix(); this.flags.setMatrixAt(i, d.matrix);
      }
      this.flags.instanceMatrix.needsUpdate = true;
    }
    this.flagUniforms.uTime.value = t;
    for (const tx of this.ledTex) tx.offset.x = (t * 0.04) % 1;
    for (const b of this.beams) { if (!b.m.visible) continue; b.m.rotation.set(Math.sin(t * b.sp + b.a) * 0.3 - 0.35, 0, Math.sin(t * b.sp * 0.8 + b.a) * 0.4); }
    this.monument.rotation.y = Math.sin(t * 0.3) * 0.2;
  }

  /** Masque les éléments monumentaux pendant la cérémonie (le trophée de cérémonie prend le relais). */
  setCeremony(on: boolean) { this.monument.visible = !on; }
}
