import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export type Nation = 'bra' | 'fra' | 'sen';
export type Motion = 'idle' | 'walk' | 'run' | 'sprint' | 'pass' | 'shot' | 'celebrate' | 'slide' | 'save' | 'dive' | 'trophy';

const KITS: Record<Nation, {shirt:string; shorts:string; socks:string; trim:string}> = {
  bra: {shirt:'#f4cc22',shorts:'#1455bf',socks:'#f8f6e8',trim:'#0b8d61'},
  fra: {shirt:'#173eae',shorts:'#f6f7ed',socks:'#d63842',trim:'#d8b456'},
  sen: {shirt:'#f3f3e8',shorts:'#0c9b64',socks:'#eec928',trim:'#d74239'},
};

let hairGeometry: THREE.BufferGeometry | undefined;
let hairMaterial: THREE.MeshStandardMaterial | undefined;
function hairstyle(): THREE.Mesh {
  if (hairGeometry && hairMaterial) { const reuse=new THREE.Mesh(hairGeometry,hairMaterial); reuse.name='SculptedCurlCap'; reuse.position.set(0,.18,-.01); return reuse; }
  // One authored, continuous surface; rippled silhouette suggests compact curls.
  const geometry = new THREE.SphereGeometry(1, 40, 24);
  const p = geometry.attributes.position;
  const colors: number[] = [];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const theta=Math.atan2(z,x);
    const wave=1+0.03*Math.sin(theta*15+y*17)+0.02*Math.sin(theta*27-y*11);
    p.setXYZ(i,x*.12*wave,y*.067*wave,z*.11*wave);
    const tint=.72+.18*Math.sin(theta*17+y*21)+.1*y;
    colors.push(tint*.035,tint*.014,tint*.011);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  hairGeometry=geometry; hairMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0});
  const mesh=new THREE.Mesh(hairGeometry,hairMaterial);
  mesh.name='SculptedCurlCap'; mesh.position.set(0,.18,-.01);
  return mesh;
}

const numberTextures=new Map<Nation,THREE.CanvasTexture>();
const numberMaterials=new Map<Nation,THREE.MeshBasicMaterial>();
const numberGeometry=new THREE.PlaneGeometry(.135,.15);
function numberDecal(nation:Nation){
  let texture=numberTextures.get(nation);
  if(!texture){const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d')!;
    ctx.clearRect(0,0,128,128);ctx.font='bold 80px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=7;ctx.strokeStyle=nation==='bra'?'#08794c':nation==='fra'?'#f2f2e9':'#cf363d';ctx.fillStyle=ctx.strokeStyle;
    ctx.fillText('10',64,67);texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;numberTextures.set(nation,texture);}
  let material=numberMaterials.get(nation);if(!material){material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide});numberMaterials.set(nation,material);}
  const mesh=new THREE.Mesh(numberGeometry,material);
  mesh.name='NationNumber';mesh.position.set(0,.065,.132);return mesh;
}

function trophy(): THREE.Group {
  const group=new THREE.Group(); group.name='TrophyProp';
  const gold=new THREE.MeshStandardMaterial({color:'#e4b54e',metalness:.8,roughness:.22});
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.16,12),gold); stem.position.y=.08;group.add(stem);
  const bowl=new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(.03,.16),new THREE.Vector2(.09,.17),new THREE.Vector2(.13,.21),new THREE.Vector2(.14,.28),new THREE.Vector2(.11,.34),new THREE.Vector2(.04,.37)
  ],16),gold);group.add(bowl);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.1,.11,.045,16),gold);base.position.y=.01;group.add(base);
  return group;
}

export class CharacterInstance {
  readonly group = new THREE.Group();
  readonly model: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  private readonly bones = new Map<string, THREE.Bone>();
  private readonly clips: THREE.AnimationClip[];
  private motion: Motion = 'idle';
  private phase = 0;
  private nation: Nation = 'bra';
  private readonly cup = trophy();
  private readonly ownedMaterials: THREE.Material[] = [];

  constructor(source: THREE.Group, clips: THREE.AnimationClip[], nation: Nation='bra') {
    this.model=clone(source) as THREE.Group;
    this.model.name='NationsStriker01';
    this.group.add(this.model);
    this.model.traverse(node=>{
      if (node instanceof THREE.Bone) this.bones.set(node.name,node);
      if (node instanceof THREE.Mesh || node instanceof THREE.SkinnedMesh) {
        node.castShadow=false; node.receiveShadow=false;
        const cloned=Array.isArray(node.material)?node.material.map(m=>m.clone()):node.material.clone();
        this.ownedMaterials.push(...(Array.isArray(cloned)?cloned:[cloned]));node.material=cloned;
      }
    });
    const head=this.bones.get('Head');
    if(head){head.scale.setScalar(1.52);head.add(hairstyle());}
    this.cup.position.set(0,.10,.08);
    this.bones.get('Hand_R')?.add(this.cup);
    this.cup.visible=false;
    this.clips=clips;
    this.mixer=new THREE.AnimationMixer(this.model);
    this.setNation(nation);this.setMotion('idle');
  }

  setNation(nation:Nation){
    this.nation=nation;
    const kit=KITS[nation];
    const chest=this.bones.get('Chest');if(chest){const old=chest.getObjectByName('NationNumber');if(old)chest.remove(old);chest.add(numberDecal(nation));}
    this.model.traverse(node=>{
      if (!(node instanceof THREE.Mesh || node instanceof THREE.SkinnedMesh)) return;
      const materials=Array.isArray(node.material)?node.material:[node.material];
      for(const mat of materials){
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        if(mat.name==='Kit_Red')mat.color.set(kit.shirt);
        if(mat.name==='Kit_White')mat.color.set(kit.shorts);
        if(mat.name==='Sock_Red')mat.color.set(kit.socks);
        if(mat.name==='Sole_White')mat.color.set(kit.trim);
      }
    });
  }

  setMotion(motion:Motion){
    this.motion=motion;this.phase=0;this.mixer.stopAllAction();
    const clipName=motion==='walk'?'Walk':motion==='run'||motion==='sprint'?'Run':'Idle';
    const clip=this.clips.find(c=>c.name===clipName);
    if(clip){const action=this.mixer.clipAction(clip);action.timeScale=motion==='sprint'?1.55:1;action.play();}
  }

  private rotate(name:string, x:number,y=0,z=0){const bone=this.bones.get(name);if(!bone)return;bone.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));}

  update(dt:number){
    this.phase+=dt;this.mixer.update(dt);
    const t=this.phase;
    this.model.position.set(0,0,0);this.model.rotation.set(0,0,0);
    this.cup.visible=this.motion==='trophy';
    switch(this.motion){
      case 'sprint':this.rotate('Chest',-.12);break;
      case 'pass':case 'shot':{
        const cycle=this.motion==='pass'?1.1:1.55;
        const k=(t%cycle)/cycle;
        const swing=Math.sin(Math.PI*Math.min(1,k*1.35));
        this.rotate('UpperLeg_R',this.motion==='pass'?-1.0*swing:-1.55*swing);
        this.rotate('LowerLeg_R',.55*swing);
        this.rotate('Chest',-.14*swing,0,.1*swing);
        this.rotate('UpperArm_L',0,0,-.45*swing);
        break;
      }
      case 'celebrate':{
        const bounce=.05*Math.abs(Math.sin(t*7));this.model.position.y=bounce;
        this.rotate('UpperArm_L',0,0,-2.05);this.rotate('UpperArm_R',0,0,2.05);
        this.rotate('LowerArm_L',0,0,-.35);this.rotate('LowerArm_R',0,0,.35);
        this.rotate('Chest',0,0,.08*Math.sin(t*4));break;
      }
      case 'slide':{
        const k=(t%2.1)/2.1;
        this.model.position.set(0,-.45*Math.min(1,k*4),-.45*k);
        this.rotate('UpperLeg_L',-1.25);this.rotate('UpperLeg_R',-1.25);
        this.rotate('LowerLeg_L',1.8);this.rotate('LowerLeg_R',1.8);
        this.rotate('Chest',-.3);this.rotate('UpperArm_L',0,0,-1.2);this.rotate('UpperArm_R',0,0,1.2);break;
      }
      case 'save':{
        const k=Math.sin(Math.PI*(t%1.5)/1.5);
        this.rotate('UpperArm_L',-.65*k,0,-1.3*k);
        this.rotate('UpperArm_R',-.65*k,0,1.3*k);
        this.rotate('UpperLeg_L',-.35*k);this.rotate('UpperLeg_R',-.35*k);break;
      }
      case 'dive':{
        const k=Math.sin(Math.PI*(t%2)/2);
        this.model.position.set(.5*k,.15*k,0);this.model.rotation.z=-.8*k;
        this.rotate('UpperArm_L',0,0,-1.7*k);this.rotate('UpperArm_R',0,0,-1.7*k);break;
      }
      case 'trophy':{
        this.rotate('UpperArm_R',0,0,2.3);this.rotate('LowerArm_R',0,0,.25);
        this.rotate('UpperArm_L',0,0,-2.0);this.model.position.y=.03*Math.abs(Math.sin(t*5));break;
      }
    }
  }
  getNation(){return this.nation;}
  dispose(){
    this.mixer.stopAllAction();this.mixer.uncacheRoot(this.model);
    this.ownedMaterials.forEach(m=>m.dispose());
    const skeletons=new Set<THREE.Skeleton>();this.model.traverse(o=>{if(o instanceof THREE.SkinnedMesh)skeletons.add(o.skeleton);});skeletons.forEach(s=>s.dispose());
    this.cup.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});
  }
}
