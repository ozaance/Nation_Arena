/**
 * Mission 03B-bis — personnage Sénégal (Higgsfield / Meshy) dans le laboratoire.
 *
 * Le GLB est PRIVÉ : il est lu depuis /private-assets/ (dossier ignoré par Git, servi uniquement
 * par le serveur de développement local). Absent du build et de Vercel tant que les droits
 * d'utilisation ne sont pas confirmés ; dans ce cas le laboratoire garde le footballer CC BY.
 *
 * Squelette Meshy (24 os, noms type Mixamo sans préfixe) livré avec un seul « clip » statique :
 * tous les gestes sont donc écrits ici, en rotations exprimées dans l'espace du modèle
 * (X = latéral, Y = haut, Z = avant), converties dans le repère de repos de chaque os.
 * Cela les rend indépendants des axes locaux propres à l'export Blender/Meshy.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Motion } from './model';
import { DEFAULT_NATIONS, nationById } from '../engine/nations';

export type Variant = 'hd' | 'match';
/** Tenue : couleurs indépendantes maillot / liseré (col, poignets, bandes) / short / chaussettes, rayures verticales optionnelles. */
export interface KitColours { jersey: string; trim: string; shorts: string; socks: string; number: string; stripes?: string }
export interface Look { kit: KitColours | null; number: string; skin: string | null }

const luminance = (hex: string) => { const c = new THREE.Color(hex); return .2126 * c.r + .7152 * c.g + .0722 * c.b; };
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** Couleur du numéro (imprimé sur le short) : le liseré s'il contraste assez, sinon blanc ou bleu nuit. */
const numberColour = (shorts: string, trim: string) => contrast(trim, shorts) >= 2.2 ? trim : contrast('#ffffff', shorts) >= contrast('#0d1b4f', shorts) ? '#ffffff' : '#0d1b4f';

/** Tenues des huit nations du tournoi, dérivées des couleurs déjà utilisées par le jeu (src/engine/nations.ts, lecture seule). */
const kitFor = (id: string, over: Partial<KitColours> = {}): KitColours => {
  const n = nationById(id);
  const [jersey, trim, shorts] = n.kit;
  return { jersey, trim, shorts, socks: jersey, number: numberColour(over.shorts ?? shorts, over.trim ?? trim), ...over };
};
export const KIT_PRESETS: Record<string, { label: string; kit: KitColours | null }> = {
  orig: { label: '🇸🇳 Texture d’origine (référence Meshy)', kit: null },
  ...Object.fromEntries(DEFAULT_NATIONS.map(id => {
    const n = nationById(id);
    const over: Partial<KitColours> = id === 'arg' ? { stripes: '#ffffff' } : id === 'fra' ? { socks: '#e02b35' } : id === 'bra' ? { socks: '#ffffff' } : {};
    return [id, { label: `${n.flag} ${n.name}`, kit: kitFor(id, over) }];
  })),
};
export const TOURNAMENT_IDS = [...DEFAULT_NATIONS];
export const SKIN_PRESETS: Record<string, { label: string; colour: string | null }> = {
  orig: { label: 'Carnation d’origine', colour: null },
  light: { label: 'Claire', colour: '#cf9a76' },
  medium: { label: 'Mate', colour: '#b0744c' },
  brown: { label: 'Brune', colour: '#8d5636' },
  deep: { label: 'Foncée', colour: '#5a3421' },
};

interface Meta { refs: Record<'s', [number, number, number]>; numberRects: [number, number, number, number, number][]; numberColour: string }
export interface SenegalAsset { scene: THREE.Group; garments: THREE.Texture; shading: THREE.Texture; meta: Meta; bytes: number; variant: Variant }

const cache = new Map<Variant, Promise<SenegalAsset | null>>();
const dataTexture = async (url: string) => {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
  return t;
};
/** Charge le GLB privé ; renvoie null si le fichier n'est pas présent (build / Preview Vercel). */
export function loadSenegal(variant: Variant): Promise<SenegalAsset | null> {
  let p = cache.get(variant);
  if (!p) {
    p = (async () => {
      const url = `/private-assets/senegal-${variant}.glb`;
      const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
      if (!head?.ok || !(head.headers.get('content-type') || '').includes('model')) return null;
      const [gltf, garments, shading, meta] = await Promise.all([
        new GLTFLoader().loadAsync(url),
        dataTexture('/private-assets/senegal-garments.png'),
        dataTexture('/private-assets/senegal-shading.png'),
        fetch('/private-assets/senegal-meta.json').then(r => r.json() as Promise<Meta>),
      ]);
      return { scene: gltf.scene, garments, shading, meta, bytes: Number(head.headers.get('content-length') || 0), variant };
    })();
    cache.set(variant, p);
  }
  return p;
}

// ---------------------------------------------------------------- personnalisation (shader)

const numberTextures = new Map<string, THREE.CanvasTexture>();
function numberTexture(text: string, colour: string) {
  const key = `${text}|${colour}`;
  let t = numberTextures.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.font = 'bold 72px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour;
    g.fillText(text.slice(0, 2), 64, 66);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
    numberTextures.set(key, t);
  }
  return t;
}

const lin = (hex: string) => new THREE.Color(hex); // THREE.Color stores linear values (ColorManagement)
const linRef = (srgb: [number, number, number]) => new THREE.Color().setRGB(srgb[0], srgb[1], srgb[2], THREE.SRGBColorSpace);

/** 03C-bis (perf) : en qualités basse et moyenne, matériau Lambert (sans réflexions PBR ni normal map, faces avant seules).
 *  Même recoloration maillot / peau / numéro ; seul le léger reflet spéculaire disparaît. */
let liteMaterials = false;
export function setSenegalLite(v: boolean) { liteMaterials = v; }

function makeMaterial(base: THREE.MeshStandardMaterial, asset: SenegalAsset, look: Look) {
  const m: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial = liteMaterials
    ? new THREE.MeshLambertMaterial({ map: base.map, color: base.color, emissive: base.emissive, emissiveMap: base.emissiveMap, emissiveIntensity: base.emissiveIntensity, side: THREE.FrontSide })
    : base.clone();
  m.name = 'NA_Senegal_Custom';
  const { meta } = asset;
  const kit = look.kit;
  const uniforms = {
    uGarments: { value: asset.garments }, uShading: { value: asset.shading },
    uKitOn: { value: kit ? 1 : 0 }, uSkinOn: { value: look.skin ? 1 : 0 }, uStripesOn: { value: kit?.stripes ? 1 : 0 },
    uJersey: { value: lin(kit?.jersey ?? '#000') }, uTrim: { value: lin(kit?.trim ?? '#000') },
    uShorts: { value: lin(kit?.shorts ?? '#000') }, uSocks: { value: lin(kit?.socks ?? '#000') }, uStripes: { value: lin(kit?.stripes ?? '#000') },
    uSkin: { value: lin(look.skin ?? '#000') }, uRefSkin: { value: linRef(meta.refs.s) },
    uNum: { value: numberTexture(look.number, kit?.number ?? meta.numberColour) },
    uNumRect: { value: meta.numberRects.map(r => new THREE.Vector4(r[0], r[1], r[2], r[3])) },
    uNumAngle: { value: meta.numberRects.map(r => THREE.MathUtils.degToRad(r[4])) },
  };
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNaBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNaBind = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vNaBind;
uniform sampler2D uGarments, uShading, uNum; uniform float uKitOn, uSkinOn, uStripesOn, uNumAngle[2];
uniform vec3 uJersey, uTrim, uShorts, uSocks, uStripes, uSkin, uRefSkin; uniform vec4 uNumRect[2];
float naLum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec4 w = texture2D(uGarments, vMapUv);
  vec4 sh = texture2D(uShading, vMapUv);
  vec3 c = diffuseColor.rgb;
  float kitW = clamp(w.r + w.g + w.b + w.a, 0., 1.);
  if (uKitOn > .5 && kitW > .001) {
    vec3 jersey = uJersey;
    // Rayures verticales (espace du modèle au repos : elles suivent le corps et ignorent les îlots UV).
    if (uStripesOn > .5) jersey = mix(uJersey, uStripes, step(.5, fract(vNaBind.x / .16 + .25)));
    vec3 cloth = (jersey * w.r + uTrim * w.g + uShorts * w.b + uSocks * w.a) / max(kitW, 1e-3);
    float shade = pow(clamp(sh.r * 2., 0., 1.6), 2.2);   // ombrage du tissu normalisé, en linéaire
    c = mix(c, cloth * shade, kitW);
  }
  if (uSkinOn > .5) c = mix(c, uSkin * clamp(naLum(diffuseColor.rgb) / max(naLum(uRefSkin), 1e-3), 0., 1.6), sh.a);
  for (int i = 0; i < 2; i++) {
    vec2 q = (vMapUv - uNumRect[i].xy) / uNumRect[i].zw - .5;
    float cs = cos(uNumAngle[i]), sn = sin(uNumAngle[i]);
    q = mat2(cs, sn, -sn, cs) * q + .5;
    if (all(greaterThanEqual(q, vec2(0.))) && all(lessThanEqual(q, vec2(1.)))) {
      vec4 n = texture2D(uNum, q);
      c = mix(c, n.rgb, n.a);
    }
  }
  diffuseColor.rgb = c;
}`);
  };
  m.customProgramCacheKey = () => 'na-senegal-custom-v2' + (liteMaterials ? '-lite' : '');
  return m;
}

// ---------------------------------------------------------------- animation procédurale

const BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'] as const;
type BoneName = typeof BONES[number];
type Pose = Partial<Record<BoneName, [number, number, number]>>; // rotations espace modèle (rad) X, Y, Z

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _qb = new THREE.Quaternion();
const s = Math.sin, c = Math.cos, PI = Math.PI;
const ease = (k: number) => k * k * (3 - 2 * k);
const seg = (t: number, a: number, b: number) => ease(THREE.MathUtils.clamp((t - a) / (b - a), 0, 1));

/** Bras ramenés le long du corps depuis la pose A de l'export (≈ 45°). */
const ARMS_DOWN = 0.62;

/** Mouvements du héros : ceux du laboratoire + états propres au match (03D). */
export type HeroMotion = Motion | 'sad' | 'dribble' | 'catch';
/** Mouvements cycliques de déplacement : la phase de foulée est continue entre eux (pas de « saut » de pas). */
const GAIT: Partial<Record<HeroMotion, number>> = { walk: .95, run: 1.45, dribble: 1.4, sprint: 1.85 };
/** Laboratoire : période de répétition des gestes ponctuels. */
const LOOP: Partial<Record<HeroMotion, number>> = { shot: 1.4, pass: 1.1, slide: 1.4, dive: 1.8, catch: 1.3 };
/** Fondu (s) vers chaque mouvement : court pour les gestes liés au ballon, plus long pour les attitudes. */
const FADE: Partial<Record<HeroMotion, number>> = { shot: .05, pass: .06, dive: .06, slide: .07, catch: .07, celebrate: .2, sad: .35, trophy: .3, idle: .22 };

interface Root { x: number; y: number; z: number; rootX: number; rootZ: number; cup: boolean }
/** out.y = hauteur au-dessus du sol (saut) ; le contact au sol est calculé ensuite par cinématique.
 *  t = temps depuis le début du mouvement ; ph = phase de foulée continue (tours) ; v = variante (célébrations). */
function pose(motion: HeroMotion, t: number, out: Root, ph = 0, v = 0): Pose {
  out.x = 0; out.y = 0; out.z = 0; out.rootX = 0; out.rootZ = 0; out.cup = false;
  const p: Pose = {};
  const add = (b: BoneName, x = 0, y = 0, z = 0) => { const q = p[b] ?? [0, 0, 0]; p[b] = [q[0] + x, q[1] + y, q[2] + z]; };
  // Convention : x>0 penche/plie vers l'avant pour le tronc et le genou ; pour cuisses/bras, x<0 = vers l'avant.
  const arms = (l: number, r: number) => { add('LeftArm', 0, 0, -l); add('RightArm', 0, 0, r); };
  const legs = (thigh: number, knee: number, bob: number) => {
    const a = ph * 2 * PI;
    add('LeftUpLeg', thigh * s(a)); add('RightUpLeg', -thigh * s(a));
    add('LeftLeg', knee * Math.max(0, -c(a)) + .08); add('RightLeg', knee * Math.max(0, c(a)) + .08);
    add('LeftFoot', -.15 * s(a)); add('RightFoot', .15 * s(a));
    out.y = bob * Math.abs(s(a)) * .5;
    return a;
  };
  const locomotion = (thigh: number, knee: number, arm: number, lean: number, bob: number) => {
    const a = legs(thigh, knee, bob);
    arms(ARMS_DOWN - .08, ARMS_DOWN - .08);
    add('LeftArm', -arm * s(a)); add('RightArm', arm * s(a));
    add('LeftForeArm', -.35 - arm * .5); add('RightForeArm', -.35 - arm * .5);
    add('Spine', lean); add('Spine01', 0, .12 * arm * s(a)); add('Hips', 0, -.08 * arm * s(a));
    add('Head', -lean * .6);
  };
  switch (motion) {
    case 'idle': {
      const b = s(t * 2.2);
      arms(ARMS_DOWN - .05, ARMS_DOWN - .05); add('LeftForeArm', -.18); add('RightForeArm', -.18);
      add('Spine01', .015 * b); add('Head', -.02 * b, .06 * s(t * .7));
      add('LeftUpLeg', -.04, 0, .03); add('RightUpLeg', -.04, 0, -.03); add('LeftLeg', .08); add('RightLeg', .08);
      break;
    }
    case 'walk': locomotion(.38, .55, .32, .04, .02); break;
    case 'run': locomotion(.72, 1.15, .62, .16, .05); break;
    case 'sprint': locomotion(.92, 1.45, .85, .28, .07); break;
    case 'dribble': {
      // Conduite de balle : foulées plus courtes, buste penché sur le ballon, bras écartés pour l'équilibre.
      locomotion(.55, 1.0, .35, .24, .035);
      arms(-.12, -.12); add('Head', .18);
      break;
    }
    case 'pass': case 'shot': {
      // 03D : le moteur frappe le ballon à t = 0 ; le contact visuel arrive en ≈ 0,07 s, suivi d'un accompagnement.
      const shot = motion === 'shot', end = shot ? .62 : .48;
      const back = 1 - seg(t, 0, .07);
      const swing = seg(t, 0, shot ? .14 : .12) * (1 - seg(t, end * .55, end));
      const reach = shot ? 1.5 : .9;
      add('RightUpLeg', .85 * back - reach * swing, shot ? 0 : -.55 * swing);
      add('RightLeg', 1.25 * back + .12 * swing);
      add('RightFoot', shot ? .35 * swing : 0);
      add('LeftLeg', .25 * (back + swing)); add('LeftUpLeg', -.12 * (back + swing));
      arms(ARMS_DOWN - .35 * (back + swing), ARMS_DOWN - .15 - (shot ? .25 * swing : 0));
      add('LeftArm', -.35 * swing); add('RightArm', .3 * back);
      add('Spine', (shot ? .22 : .1) * swing - .1 * back, .15 * swing);
      if (shot) out.y = .06 * swing * (1 - seg(t, .14, .3));
      break;
    }
    case 'celebrate': {
      if (v === 3) {
        // Buteur : glissade à genoux, bras ouverts vers le ciel (les genoux deviennent l'appui au sol).
        const k = seg(t, 0, .35), w = s(t * 2.4);
        add('LeftUpLeg', -.15 * k); add('RightUpLeg', -.15 * k); add('LeftLeg', 1.75 * k); add('RightLeg', 1.75 * k);
        add('LeftFoot', -.6 * k); add('RightFoot', -.6 * k);
        arms(-1.55 * k + ARMS_DOWN * (1 - k), -1.55 * k + ARMS_DOWN * (1 - k)); add('LeftForeArm', 0, 0, -.25); add('RightForeArm', 0, 0, .25);
        add('Spine', -.3 * k); add('Head', -.35 * k, .1 * w);
      } else if (v === 1) {
        // « Avion » : bras à l'horizontale, buste qui bascule d'un côté à l'autre, petits pas.
        const a = legs(.35, .6, .04), w = s(t * 2.6);
        arms(-.72, -.72); add('LeftArm', 0, 0, .15 * w); add('RightArm', 0, 0, .15 * w);
        add('Spine', -.05, 0, .22 * w); add('Head', -.15, 0, -.1 * w); void a;
      } else if (v === 2) {
        // Poing levé rythmé, l'autre bras serré, rebonds sur place.
        const j = Math.abs(s(t * 5)), pump = .5 + .5 * s(t * 10);
        arms(ARMS_DOWN, -2.15 - .3 * pump); add('RightForeArm', 0, 0, .7 - .45 * pump); add('LeftForeArm', -.9);
        add('LeftUpLeg', -.25 * j); add('RightUpLeg', -.25 * j); add('LeftLeg', .45 * j); add('RightLeg', .45 * j);
        add('Spine', -.08); add('Head', -.22);
        out.y = .1 * j;
      } else {
        const j = Math.abs(s(t * 4.2));
        arms(-2.0, -2.0); add('LeftForeArm', 0, 0, -.35); add('RightForeArm', 0, 0, .35);
        add('Spine', -.12); add('Head', -.2);
        add('LeftUpLeg', -.3 * j); add('RightUpLeg', -.3 * j); add('LeftLeg', .55 * j); add('RightLeg', .55 * j);
        out.y = .16 * j;
      }
      break;
    }
    case 'sad': {
      // Déception : tête basse qui se balance, épaules rentrées, bras ballants.
      const k = seg(t, 0, .6);
      arms(ARMS_DOWN + .05, ARMS_DOWN + .05); add('LeftForeArm', -.1); add('RightForeArm', -.1);
      add('Spine', .2 * k); add('Spine01', .08 * k); add('Head', .5 * k, .18 * s(t * 1.3) * k);
      add('LeftUpLeg', -.04); add('RightUpLeg', -.04); add('LeftLeg', .1); add('RightLeg', .1);
      break;
    }
    case 'slide': {
      // 03D : tacle en fente (bref, non cyclique) — la glissade au sol de 03B ne tenait pas avec le recalage au sol.
      // Jambe droite tendue au ras du sol vers le ballon, genou d'appui fléchi, buste penché, bras d'équilibre.
      const k = seg(t, 0, .12) * (1 - seg(t, .42, .62));
      add('RightUpLeg', -1.05 * k, -.2 * k); add('RightLeg', .05 * k); add('RightFoot', .35 * k);
      add('LeftUpLeg', .35 * k); add('LeftLeg', 1.25 * k); add('LeftFoot', -.25 * k);
      add('Spine', .38 * k); add('Spine01', .1 * k, -.15 * k); add('Head', -.25 * k);
      arms(ARMS_DOWN - .55 * k, ARMS_DOWN - .45 * k); add('LeftArm', -.45 * k); add('RightArm', .5 * k);
      break;
    }
    case 'save': {
      const k = .5 + .5 * s(t * 3);
      add('LeftUpLeg', -.55, 0, .25); add('RightUpLeg', -.55, 0, -.25); add('LeftLeg', 1.0); add('RightLeg', 1.0);
      add('LeftFoot', -.4); add('RightFoot', -.4);
      add('Spine', .4); add('Head', -.35);
      arms(-.05, -.05); add('LeftArm', -.9 - .15 * k); add('RightArm', -.9 - .15 * k);
      add('LeftForeArm', -.6); add('RightForeArm', -.6);
      break;
    }
    case 'catch': {
      // Arrêt bloqué : le gardien s'accroupit et ramène le ballon contre la poitrine.
      const k = seg(t, 0, .1) * (1 - seg(t, .6, .85));
      add('LeftUpLeg', -.4 * k, 0, .15 * k); add('RightUpLeg', -.4 * k, 0, -.15 * k); add('LeftLeg', .8 * k); add('RightLeg', .8 * k);
      add('Spine', .35 * k); add('Head', -.1 * k);
      arms(ARMS_DOWN * (1 - k) - .1 * k, ARMS_DOWN * (1 - k) - .1 * k); add('LeftArm', -1.0 * k); add('RightArm', -1.0 * k);
      add('LeftForeArm', -1.1 * k); add('RightForeArm', -1.1 * k);
      break;
    }
    case 'dive': {
      // 03D : extension complète en 0,2 s (au lieu de ≈ 0,9 s), puis le gardien reste au sol tant que le moteur maintient le plongeon.
      const k = seg(t, 0, .2);
      arms(-1.6 * k + ARMS_DOWN * (1 - k), -1.4 * k + ARMS_DOWN * (1 - k));
      add('LeftUpLeg', 0, 0, .25 * k); add('RightLeg', .7 * k); add('Spine', 0, 0, .15 * k);
      out.rootZ = -1.3 * k; out.x = -.85 * k; out.y = .4 * k * (1 - seg(t, .22, .55)); break;
    }
    case 'trophy': {
      const b = Math.abs(s(t * 3)), k = seg(t, 0, .5);
      // Coupe brandie d'une main sur le côté (dégagée de la tête volumineuse), poing gauche levé.
      arms(-1.95 * k + ARMS_DOWN * (1 - k), -1.15 * k + ARMS_DOWN * (1 - k)); add('LeftForeArm', -.5 * k, 0, -.3 * k); add('RightForeArm', 0, 0, -.25 * k); add('RightArm', -.15 * k);
      add('Head', -.25 * k); add('Spine', -.06 * k);
      out.y = .05 * b * k; out.cup = true; break;
    }
  }
  return p;
}

function trophy(): THREE.Group {
  const group = new THREE.Group(); group.name = 'TrophyProp';
  const gold = new THREE.MeshStandardMaterial({ color: '#e4b54e', metalness: .8, roughness: .22 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .16, 12), gold); stem.position.y = .08; group.add(stem);
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(.03, .16), new THREE.Vector2(.09, .17), new THREE.Vector2(.13, .21), new THREE.Vector2(.14, .28), new THREE.Vector2(.11, .34), new THREE.Vector2(.04, .37)], 16), gold);
  group.add(bowl);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.1, .11, .045, 16), gold); base.position.y = .01; group.add(base);
  return group;
}

export class SenegalCharacter {
  readonly group = new THREE.Group();
  readonly model: THREE.Group;
  private readonly bones = new Map<string, THREE.Bone>();
  private readonly rest = new Map<THREE.Bone, { local: THREE.Quaternion; parent: THREE.Quaternion; parentInv: THREE.Quaternion }>();
  private mesh!: THREE.SkinnedMesh;
  private readonly baseMaterial: THREE.MeshStandardMaterial;
  private material?: THREE.Material;
  private motion: HeroMotion = 'idle';
  private variant = 0;
  private t = 0;
  /** Phase de foulée continue (tours) et fréquence lissée entre marche, course, conduite et sprint. */
  private phase = 0; private freq = 0;
  /** Fondu enchaîné (03D) : pose de départ figée au changement de mouvement. */
  private readonly fromQ = new Map<THREE.Bone, THREE.Quaternion>();
  private readonly fromRoot: Root = { x: 0, y: 0, z: 0, rootX: 0, rootZ: 0, cup: false };
  private fade = 0; private fadeT = 1;
  /** Laboratoire : rejoue en boucle les gestes ponctuels (frappe, plongeon…) ; en match ils ne sont joués qu'une fois. */
  loop = false;
  private readonly cup = trophy();
  private readonly out: Root = { x: 0, y: 0, z: 0, rootX: 0, rootZ: 0, cup: false };
  /** Articulations servant au contact avec le sol, avec l'épaisseur de chair autour de chacune (m). */
  private readonly contacts: [THREE.Bone, number][] = [];
  private restGround = 0;

  constructor(private readonly asset: SenegalAsset, look: Look) {
    this.model = clone(asset.scene) as THREE.Group;
    this.model.name = 'NA_Senegal_03Bbis';
    this.group.add(this.model);
    this.model.updateMatrixWorld(true);
    const rootInv = this.model.matrixWorld.clone().invert();
    const tmp = new THREE.Matrix4(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    this.model.traverse(o => {
      if (o instanceof THREE.SkinnedMesh) { this.mesh = o; o.frustumCulled = false; }
      if (o instanceof THREE.Bone) {
        this.bones.set(o.name, o);
        const parentQ = new THREE.Quaternion();
        tmp.multiplyMatrices(rootInv, o.parent!.matrixWorld).decompose(pos, parentQ, scl);
        this.rest.set(o, { local: o.quaternion.clone(), parent: parentQ, parentInv: parentQ.clone().invert() });
      }
    });
    this.baseMaterial = this.mesh.material as THREE.MeshStandardMaterial;
    const radii: Record<string, number> = { LeftToeBase: .025, RightToeBase: .025, LeftFoot: .07, RightFoot: .07, LeftLeg: .07, RightLeg: .07,
      Hips: .12, Spine01: .12, Spine02: .13, Head: .16, LeftHand: .035, RightHand: .035, LeftForeArm: .04, RightForeArm: .04 };
    for (const [n, r] of Object.entries(radii)) { const b = this.bones.get(n); if (b) this.contacts.push([b, r]); }
    this.restGround = this.lowest();
    this.cup.visible = false; this.cup.scale.setScalar(1.15);
    this.group.add(this.cup);
    this.setLook(look);
  }

  setLook(look: Look) {
    this.material?.dispose();
    this.material = makeMaterial(this.baseMaterial, this.asset, look);
    this.mesh.material = this.material;
  }

  setMotion(motion: HeroMotion, variant = 0) {
    if (motion === this.motion && variant === this.variant) return;
    // Fondu : on mémorise la pose actuelle et on s'en éloigne progressivement.
    for (const bone of this.rest.keys()) { let q = this.fromQ.get(bone); if (!q) this.fromQ.set(bone, (q = new THREE.Quaternion())); q.copy(bone.quaternion); }
    Object.assign(this.fromRoot, this.out);
    this.fade = FADE[motion] ?? .2; this.fadeT = 0;
    // Les allures enchaînent la foulée en cours ; les autres mouvements repartent de leur début.
    if (!(GAIT[motion] && GAIT[this.motion])) this.t = 0;
    this.motion = motion; this.variant = variant;
  }

  update(dt: number) {
    this.t += dt;
    const period = LOOP[this.motion]; if (this.loop && period) this.t %= period;
    const g = GAIT[this.motion];
    this.freq = g ? (this.freq ? this.freq + (g - this.freq) * (1 - Math.exp(-8 * dt)) : g) : 0;
    this.phase = (this.phase + this.freq * dt) % 1;
    const p = pose(this.motion, this.t, this.out, this.phase, this.variant);
    for (const [bone, r] of this.rest) bone.quaternion.copy(r.local);
    for (const name of BONES) {
      const rot = p[name]; if (!rot) continue;
      const bone = this.bones.get(name); if (!bone) continue;
      const r = this.rest.get(bone)!;
      // q_local = parentRest⁻¹ · q_model · parentRest · restLocal
      _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ'));
      bone.quaternion.copy(r.parentInv).multiply(_q).multiply(r.parent).multiply(r.local);
    }
    if (this.fadeT < 1) {
      this.fadeT = Math.min(1, this.fadeT + dt / this.fade);
      const w = ease(this.fadeT), o = this.out, f = this.fromRoot;
      for (const bone of this.rest.keys()) { const q = this.fromQ.get(bone); if (q) { _qb.copy(bone.quaternion); bone.quaternion.copy(q).slerp(_qb, w); } }
      o.x = f.x + (o.x - f.x) * w; o.y = f.y + (o.y - f.y) * w; o.z = f.z + (o.z - f.z) * w;
      o.rootX = f.rootX + (o.rootX - f.rootX) * w; o.rootZ = f.rootZ + (o.rootZ - f.rootZ) * w;
    }
    // Contact au sol : on recale l'articulation la plus basse à sa hauteur de repos (pas de flottement ni d'enfoncement).
    this.model.position.set(this.out.x, 0, this.out.z);
    this.model.rotation.set(this.out.rootX, 0, this.out.rootZ);
    this.model.position.y = this.restGround - this.lowest() + this.out.y;
    this.cup.visible = this.out.cup;
    if (this.out.cup) {
      const fore = this.bones.get('RightForeArm'), hand = this.bones.get('RightHand');
      if (fore && hand) {
        this.group.updateMatrixWorld(true);
        const h = hand.getWorldPosition(new THREE.Vector3()), f = fore.getWorldPosition(new THREE.Vector3());
        // Base de la coupe posée au-dessus du poing : poignet + 8 cm dans l'axe de l'avant-bras + 2 cm.
        h.addScaledVector(h.clone().sub(f).normalize(), .08).y += .02;
        this.cup.position.copy(this.group.worldToLocal(h));
      }
    }
  }

  private lowest() {
    // 03C-bis (perf) : une seule mise à jour de la hiérarchie, puis lecture directe des matrices
    // (getWorldPosition recalculait toute la chaîne parente pour chaque articulation de contact).
    this.model.updateMatrixWorld(true);
    _m.copy(this.group.matrixWorld).invert();
    let min = Infinity;
    for (const [b, r] of this.contacts) { const y = _v.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_m).y - r; if (y < min) min = y; }
    return min;
  }

  getStats() {
    const g = this.mesh.geometry;
    return { triangles: (g.index ? g.index.count : g.attributes.position.count) / 3, bones: this.mesh.skeleton.bones.length };
  }

  dispose() {
    this.material?.dispose();
    this.mesh.skeleton.dispose();
    this.cup.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
