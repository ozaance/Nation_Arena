/**
 * Mission 03C — WORLD CUP ARENA.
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

export type StadiumQuality = 'low' | 'medium' | 'high';

const GOLD = '#e9bb59';
/** Contour intérieur de la cuvette (rectangle arrondi autour des panneaux). */
const BOWL = { ax: F.hl + 4.2, az: F.hw + 3.6, r: 5 };
/** Tribune d'honneur (+x) : trophée au centre du premier anneau, tifos des deux nations de part et d'autre. */
const HONOUR = { trophyD: 3.6, clearZ: 2.9, tifoZ: 5.7, tifoW: 5.4, tifoD0: 0.9, tifoD1: 7.6 };
const lowerY = (d: number) => LOWER.y0 + Math.max(0, (d - LOWER.d0) / LOWER.dStep) * LOWER.yStep;
/** Profil des gradins (d = distance vers l'extérieur, y = hauteur). */
const LOWER = { rows: 9, d0: 0.6, dStep: 0.95, y0: 1.2, yStep: 0.52 };
const BAND = { d: LOWER.d0 + LOWER.rows * LOWER.dStep + 0.3, y0: LOWER.y0 + LOWER.rows * LOWER.yStep, h: 1.5 };
const UPPER = { rows: 11, d0: BAND.d + 1.4, dStep: 0.95, y0: BAND.y0 + BAND.h + 0.4, yStep: 0.66 };
const TOP = { d: UPPER.d0 + UPPER.rows * UPPER.dStep, y: UPPER.y0 + UPPER.rows * UPPER.yStep };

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

/** Drapeau simplifié (bandes du référentiel nations.ts, pas de drapeau officiel reproduit) + code. */
function flagTexture(n: Nation) {
  return canvasTex(512, 320, (c) => {
    const k = n.stripes.length;
    n.stripes.forEach((col, i) => {
      c.fillStyle = col;
      if (n.dir === 'v') c.fillRect((i * 512) / k, 0, 512 / k + 1, 320); else c.fillRect(0, (i * 320) / k, 512, 320 / k + 1);
    });
    c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 12; i++) c.fillRect(0, i * 27, 512, 2);
  });
}

export class Stadium {
  readonly group = new THREE.Group();
  private crowd!: THREE.InstancedMesh; private crowdPhase!: Float32Array; private crowdSide!: Int8Array; private crowdN = 0;
  private flags!: THREE.InstancedMesh; private flagBase!: Float32Array; private flagN = 0;
  private bigFlags: THREE.Mesh[] = [];
  private flagUniforms = { uTime: { value: 0 } };
  private crowdUniforms = { uTime: { value: 0 }, uEx: { value: 0.2 } };
  private frameNo = 0;
  private ledTex: THREE.Texture[] = [];
  private beams: { m: THREE.Mesh; a: number; sp: number; tilt: number }[] = [];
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
    for (let i = 0; i < this.crowdN; i++) this.crowd.setColorAt(i, c.set(pal[Math.floor(Math.random() * pal.length)]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12));
    this.crowd.instanceColor!.needsUpdate = true;
    for (let i = 0; i < this.flagN; i++) this.flags.setColorAt(i, c.set(pal[i % pal.length]));
    this.flags.instanceColor!.needsUpdate = true;
    const banner = canvasTex(512, 320, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, '#3a1786'); gr.addColorStop(1, '#170a3d');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 320); drawEmblem(g, 256, 160, 95);
    });
    for (const f of this.bigFlags) { const m = f.material as THREE.MeshStandardMaterial; m.map = banner; m.emissiveMap = banner; m.needsUpdate = true; }
  }

  /** Statistiques utiles aux mesures. */
  get stats() { return { crowd: this.crowd.count, flags: this.flags.count }; }

  setQuality(q: StadiumQuality) {
    this.quality = q;
    this.crowd.count = Math.floor(this.crowdN * (q === 'low' ? 0.5 : q === 'medium' ? 0.8 : 1));
    this.flags.count = Math.floor(this.flagN * (q === 'low' ? 0.5 : 1));
    this.beams.forEach((b, i) => (b.m.visible = q !== 'low' || i % 2 === 0));
  }

  // ------------------------------------------------------------------ ciel
  private buildSky() {
    const sky = canvasTex(4, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#05040f'); g.addColorStop(0.45, '#120b33'); g.addColorStop(0.75, '#2b1360'); g.addColorStop(1, '#3a1a6e');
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
      c.fillStyle = '#2f8f2c'; c.fillRect(0, 0, W * S, H * S);
      // Bandes de tonte perpendiculaires à l'axe de la caméra (lisibles en 9:16).
      const n = 16;
      for (let i = 0; i < n; i++) {
        c.fillStyle = i % 2 ? '#43a83a' : '#53bb45';
        c.fillRect(X(-F.hl + (i * 2 * F.hl) / n), Z(-F.hw - 2), (2 * F.hl / n) * S + 1, (2 * F.hw + 4) * S);
      }
      // Lumière centrale (pelouse « éclairée par les projecteurs »).
      const glow = c.createRadialGradient(X(0), Z(0), 0, X(0), Z(0), W * S * 0.55);
      glow.addColorStop(0, 'rgba(255,255,200,.10)'); glow.addColorStop(1, 'rgba(0,30,0,.18)');
      c.fillStyle = glow; c.fillRect(0, 0, W * S, H * S);
      for (let i = 0; i < 12000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '10,40,10' : '220,255,170'},${Math.random() * 0.07})`; c.fillRect(Math.random() * W * S, Math.random() * H * S, 1.5, 2 + Math.random() * 4); }
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.13 * S; c.lineCap = 'round';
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
      c.globalAlpha = 0.16; drawEmblem(c, X(0), Z(0), 1.9 * S, false); c.globalAlpha = 1;
    });
    tex.anisotropy = 16;
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, emissive: '#0d2a0a', emissiveIntensity: 0.35 }));
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; this.group.add(pitch);
    // Piste violette entre pelouse et tribunes.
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
    const post = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.15 });
    const netTex = canvasTex(128, 128, (c) => {
      c.clearRect(0, 0, 128, 128); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 0); c.moveTo(0, 0); c.lineTo(0, 128); c.stroke();
    });
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    const netMat = (w: number, h: number) => { const t = netTex.clone(); t.repeat.set(w / 0.22, h / 0.22); t.needsUpdate = true; return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, depthWrite: false, opacity: 0.8 }); };
    const depth = 1.4;
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * F.hl;
      const cyl = (len: number) => new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 12), post);
      for (const z of [-F.ghw, F.ghw]) { const p = cyl(F.gh); p.position.set(0, F.gh / 2, z); p.castShadow = true; g.add(p); const back = cyl(F.gh); back.position.set(s * depth, F.gh / 2, z); back.scale.setScalar(0.5); back.scale.y = 1; g.add(back); }
      const bar = cyl(2 * F.ghw); bar.rotation.x = Math.PI / 2; bar.position.y = F.gh; g.add(bar);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * F.ghw, F.gh), netMat(2 * F.ghw, F.gh)); back.position.set(s * depth, F.gh / 2, 0); back.rotation.y = Math.PI / 2; g.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, 2 * F.ghw), netMat(depth, 2 * F.ghw)); top.rotation.x = Math.PI / 2; top.position.set(s * depth / 2, F.gh, 0); g.add(top);
      for (const z of [-F.ghw, F.ghw]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, F.gh), netMat(depth, F.gh)); side.position.set(s * depth / 2, F.gh / 2, z); g.add(side); }
      this.group.add(g);
    }
  }

  // ------------------------------------------------------------------ cuvette
  private buildBowl() {
    const samples = 160;
    const concrete = new THREE.MeshStandardMaterial({ color: '#241a4f', roughness: 0.85, metalness: 0.05 });
    // Gradins bas et hauts + murs de liaison.
    const lower = sweep([[0, 0], [0, LOWER.y0 - 0.9], ...stepProfile(LOWER).slice(1)], samples);
    const upper = sweep([[BAND.d + 0.2, BAND.y0 + BAND.h + 0.1], [UPPER.d0, UPPER.y0 - 0.7], ...stepProfile(UPPER).slice(1), [TOP.d, TOP.y + 1.2], [TOP.d + 0.6, TOP.y + 1.2], [TOP.d + 0.6, 0]], samples);
    this.group.add(new THREE.Mesh(lower, concrete), new THREE.Mesh(upper, concrete));
    // Muret doré au premier rang + bandeau LED entre les deux anneaux (une texture défilante).
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.3, emissive: '#7a5a1c', emissiveIntensity: 0.6 });
    this.group.add(new THREE.Mesh(sweep([[0.05, 0.95], [0.05, 1.08]], samples), gold));
    const band = this.ledTexture('#3fb6ff');
    const bandMat = new THREE.MeshBasicMaterial({ map: band, side: THREE.DoubleSide });
    this.group.add(new THREE.Mesh(sweep([[BAND.d, BAND.y0], [BAND.d, BAND.y0 + BAND.h]], samples, BAND.h * 10.7), bandMat));
    // Liserés lumineux bleu et violet (émissifs, sans lumière dynamique).
    const neon = (col: string, d: number, y: number) => this.group.add(new THREE.Mesh(sweep([[d, y], [d, y + 0.09]], samples), new THREE.MeshBasicMaterial({ color: col })));
    neon('#8a5cff', BAND.d - 0.02, BAND.y0 - 0.12); neon('#4cc3ff', BAND.d - 0.02, BAND.y0 + BAND.h + 0.03);
    neon('#8a5cff', TOP.d - 0.1, TOP.y + 1.25);
  }

  // ------------------------------------------------------------------ foule
  private buildCrowd() {
    const seats: number[] = [];
    const add = (t: typeof LOWER) => {
      for (let r = 0; r < t.rows; r++) {
        const d = t.d0 + r * t.dStep + t.dStep * 0.45, y = t.y0 + r * t.yStep;
        const { segs } = bowlPath(Math.round((2 * (BOWL.ax + BOWL.az) * 2 + d * 6.3) / 0.6));
        for (const sg of segs) {
          if (Math.random() < 0.05) continue; // quelques sièges vides : rythme naturel
          if (t === LOWER && sg.n.x > 0.9) { // tribune d'honneur : podium du trophée et emplacement des tifos
            const az = Math.abs(sg.p.y);
            if (az < HONOUR.clearZ + 0.4 || (Math.abs(az - HONOUR.tifoZ) < HONOUR.tifoW / 2 + 0.1 && d > HONOUR.tifoD0 - 0.2 && d < HONOUR.tifoD1 + 0.3)) continue;
          }
          seats.push(sg.p.x + sg.n.x * d + (Math.random() - 0.5) * 0.12, y, sg.p.y + sg.n.y * d, Math.atan2(-sg.n.x, -sg.n.y));
        }
      }
    };
    add(LOWER); add(UPPER);
    // Ordre aléatoire : réduire `count` (qualité basse) éclaircit toute la foule au lieu de vider l'anneau haut.
    for (let i = seats.length / 4 - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); for (let k = 0; k < 4; k++) { const tmp = seats[i * 4 + k]; seats[i * 4 + k] = seats[j * 4 + k]; seats[j * 4 + k] = tmp; } }
    this.crowdN = seats.length / 4;
    // Supporter stylisé : buste + tête, 1 géométrie fusionnée, 1 draw call pour toute la foule.
    // 18 triangles par supporter (buste ouvert 5 pans + tête octaèdre) : la foule reste sous 120 k triangles.
    const body = new THREE.CylinderGeometry(0.15, 0.2, 0.52, 5, 1, true); body.translate(0, 0.26, 0);
    const head = new THREE.OctahedronGeometry(0.16, 0); head.translate(0, 0.68, 0);
    const geo = mergeSimple([body, head]);
    this.crowdPhase = new Float32Array(this.crowdN).map(() => Math.random() * 10);
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.crowdPhase, 1));
    // Sautillement calculé dans le shader : aucune mise à jour CPU des 6 000+ matrices par image.
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.crowdUniforms.uTime; sh.uniforms.uEx = this.crowdUniforms.uEx;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;\nuniform float uEx;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += max(0.0, sin(uTime * (5.0 + aPhase * 0.4) + aPhase)) * (0.06 + 0.3 * uEx);');
    };
    this.crowd = new THREE.InstancedMesh(geo, mat, this.crowdN);
    this.crowdSide = new Int8Array(this.crowdN);
    for (let i = 0; i < this.crowdN; i++) {
      const [x, y, z, ry] = seats.slice(i * 4, i * 4 + 4);
      this.dummy.position.set(x, y, z); this.dummy.rotation.set(0, ry, 0); this.dummy.scale.setScalar(0.9 + Math.random() * 0.25); this.dummy.updateMatrix();
      this.crowd.setMatrixAt(i, this.dummy.matrix); this.crowd.setColorAt(i, new THREE.Color('#888'));
      this.crowdSide[i] = z < 0 ? 0 : 1;
    }
    this.group.add(this.crowd);
    // Petits drapeaux agités dans la foule (instanciés).
    const fl: number[] = [];
    for (let i = 0; i < this.crowdN; i += 14) fl.push(seats[i * 4], seats[i * 4 + 1] + 1.05, seats[i * 4 + 2], seats[i * 4 + 3], this.crowdSide[i]);
    this.flagN = fl.length / 5; this.flagBase = new Float32Array(fl);
    const fg = new THREE.PlaneGeometry(0.75, 0.48); fg.translate(0.38, 0, 0);
    this.flags = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), this.flagN);
    for (let i = 0; i < this.flagN; i++) this.flags.setColorAt(i, new THREE.Color('#fff'));
    this.group.add(this.flags);
  }

  /** Couleurs des supporters, drapeaux et bannières selon les deux nations (gauche écran = équipe 0). */
  setTeams(a: Nation, b: Nation) {
    const key = `${a.id}-${b.id}`; if (key === this.teamsKey) return; this.teamsKey = key;
    const c = new THREE.Color(), neutral = ['#f1ece2', '#2d2a3a', '#ffd34d', '#ff4fa3', '#47d1ff'];
    const pal = [[a.kit[0], a.kit[1], a.stripes[0]], [b.kit[0], b.kit[1], b.stripes[0]]];
    for (let i = 0; i < this.crowdN; i++) {
      const side = this.crowdSide[i], r = Math.random();
      c.set(r < 0.7 ? pal[side][Math.floor(Math.random() * 3)] : r < 0.82 ? pal[1 - side][Math.floor(Math.random() * 3)] : neutral[i % neutral.length]);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.14);
      this.crowd.setColorAt(i, c);
    }
    this.crowd.instanceColor!.needsUpdate = true;
    for (let i = 0; i < this.flagN; i++) {
      const n = this.flagBase[i * 5 + 4] ? b : a;
      this.flags.setColorAt(i, c.set(n.stripes[i % n.stripes.length]));
    }
    this.flags.instanceColor!.needsUpdate = true;
    [a, b].forEach((n, i) => { const m = this.bigFlags[i].material as THREE.MeshStandardMaterial; m.map = flagTexture(n); m.emissiveMap = m.map; m.needsUpdate = true; });
  }

  // ------------------------------------------------------------------ toit et projecteurs
  private buildRoof() {
    const samples = 120;
    const roof = sweep([[TOP.d + 0.6, TOP.y + 4.2], [TOP.d - 7.5, TOP.y + 5.2], [TOP.d - 7.5, TOP.y + 4.9], [TOP.d + 0.6, TOP.y + 3.9]], samples);
    this.group.add(new THREE.Mesh(roof, new THREE.MeshStandardMaterial({ color: '#100b26', roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide })));
    this.group.add(new THREE.Mesh(sweep([[TOP.d - 7.5, TOP.y + 4.85], [TOP.d - 7.5, TOP.y + 4.95]], samples), new THREE.MeshBasicMaterial({ color: '#b48cff' })));
    // Rampe de projecteurs : panneaux blancs émissifs instanciés + halos additifs.
    const { segs } = bowlPath(56);
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.5, 0.2), new THREE.MeshBasicMaterial({ color: '#f4f7ff' }), segs.length - 1);
    const glowTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(200,220,255,.55)'); g.addColorStop(1, 'rgba(120,120,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 });
    for (let k = 0; k < segs.length - 1; k++) {
      const sg = segs[k]; const d = TOP.d - 7.2;
      this.dummy.position.set(sg.p.x + sg.n.x * d, TOP.y + 4.6, sg.p.y + sg.n.y * d); this.dummy.rotation.set(0, Math.atan2(-sg.n.x, -sg.n.y), 0); this.dummy.scale.setScalar(1); this.dummy.updateMatrix();
      lamps.setMatrixAt(k, this.dummy.matrix);
      if (k % 4 === 0 && this.quality !== 'low') { const sp = new THREE.Sprite(glowMat); sp.scale.set(7, 7, 1); sp.position.copy(this.dummy.position); this.group.add(sp); }
    }
    this.group.add(lamps);
  }

  // ------------------------------------------------------------------ trophée monumental
  private buildMonument() {
    const g = (this.monument = new THREE.Group());
    const d = HONOUR.trophyD;
    g.position.set(BOWL.ax + d, lowerY(d) - 0.9, 0); g.scale.setScalar(0.85);
    const gold = new THREE.MeshStandardMaterial({ color: '#f2c75c', metalness: 1, roughness: 0.2, emissive: '#6e4a10', emissiveIntensity: 0.55 });
    const pts = [[0, 0], [1.6, 0], [1.6, 0.35], [0.9, 0.6], [0.45, 1.3], [0.32, 2.6], [0.6, 3.0], [1.25, 3.8], [1.6, 4.9], [1.7, 5.9], [1.45, 6.05], [1.3, 5.05], [0, 4.4]].map(([a, b]) => new THREE.Vector2(a, b));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), gold); cup.position.y = 2.2; g.add(cup);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.15, 10, 24, Math.PI * 1.2), gold); h.position.set(s * 1.75, 6.7, 0); h.rotation.set(0, Math.PI / 2, s > 0 ? -Math.PI * 0.6 : Math.PI * 1.6); g.add(h); }
    const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), gold); globe.position.y = 8.9; g.add(globe);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 2.2, 6), new THREE.MeshStandardMaterial({ color: '#170f36', roughness: 0.4, metalness: 0.5 })); plinth.position.y = 1.1; g.add(plinth);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.09, 8, 6), new THREE.MeshBasicMaterial({ color: GOLD })); ring.rotation.x = Math.PI / 2; ring.position.y = 2.15; g.add(ring);
    // Halo et emblèmes « N » de part et d'autre.
    const halo = canvasTex(256, 256, (c) => { const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,214,120,.9)'); gr.addColorStop(0.35, 'rgba(160,90,255,.35)'); gr.addColorStop(1, 'rgba(60,40,200,0)'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); });
    const hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); hs.scale.set(20, 20, 1); hs.position.set(1.5, 5.5, 0); g.add(hs);
    this.group.add(g);
  }

  private buildBigFlags() {
    // Deux tifos posés sur la pente du premier anneau de la tribune d'honneur, de part et d'autre du trophée.
    const { tifoD0: d0, tifoD1: d1, tifoW: w } = HONOUR;
    const y0 = lowerY(d0) + 0.85, y1 = lowerY(d1) + 0.85, len = Math.hypot(d1 - d0, y1 - y0), slope = Math.atan2(y1 - y0, d1 - d0);
    const geo = new THREE.PlaneGeometry(w, len, 20, 12);
    for (const s of [-1, 1]) {
      const m = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.85, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.flagUniforms.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 1.4 - uTime * 2.2) * 0.12 + sin(position.y * 1.1 + uTime * 1.6) * 0.1;');
      };
      const f = new THREE.Mesh(geo, m);
      // Plan XY → face tournée vers -x (vers le terrain), incliné selon la pente des gradins.
      f.rotation.order = 'YXZ'; f.rotation.y = -Math.PI / 2; f.rotation.x = -(Math.PI / 2 - slope);
      f.position.set(BOWL.ax + (d0 + d1) / 2, (y0 + y1) / 2, s * HONOUR.tifoZ);
      this.group.add(f); this.bigFlags[s < 0 ? 0 : 1] = f;
    }
  }

  private buildBeams() {
    // Faisceaux additifs (pas de lumières réelles) : bleus, violets, dorés.
    const tex = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.55)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
    const cols = ['#3f8cff', '#9a5cff', '#ffcf5c', '#3f8cff', '#9a5cff', '#ffcf5c', '#3f8cff', '#9a5cff'];
    cols.forEach((col, i) => {
      const geo = new THREE.ConeGeometry(2.2, 34, 16, 1, true); geo.translate(0, 17, 0); geo.rotateX(Math.PI);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.55 }));
      // Sources réparties derrière le trophée et dans les angles du fond.
      const z = (i - 3.5) * 4.5, x = BOWL.ax + BAND.d + 1;
      m.position.set(x, BAND.y0 + 1, z);
      this.group.add(m); this.beams.push({ m, a: i * 0.8, sp: 0.25 + (i % 3) * 0.08, tilt: 0.35 + (i % 2) * 0.15 });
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
    for (const b of this.beams) { if (!b.m.visible) continue; b.m.rotation.set(Math.sin(t * b.sp + b.a) * 0.25 - b.tilt * 0, 0, Math.sin(t * b.sp * 0.8 + b.a) * 0.45 + 0.15 * Math.sign(b.m.position.z || 1)); }
    this.monument.rotation.y = Math.sin(t * 0.3) * 0.25;
  }

  /** Masque les éléments monumentaux pendant la cérémonie (le trophée de cérémonie prend le relais). */
  setCeremony(on: boolean) { this.monument.visible = !on; }
}

/** Fusion minimale de géométries non indexées (évite d'importer BufferGeometryUtils pour 2 formes). */
function mergeSimple(geos: THREE.BufferGeometry[]) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const pos: number[] = [], nor: number[] = [];
  for (const g of parts) { g.computeVertexNormals(); pos.push(...(g.attributes.position.array as Float32Array)); nor.push(...(g.attributes.normal.array as Float32Array)); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
