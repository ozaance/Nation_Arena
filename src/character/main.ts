import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CharacterInstance, type Motion, type Nation } from './model';
import './studio.css';

const MOTIONS: {id:Motion; label:string; kind:string}[] = [
  {id:'idle',label:'Attente',kind:'GLB'}, {id:'walk',label:'Marche',kind:'GLB'}, {id:'run',label:'Course',kind:'GLB'},
  {id:'sprint',label:'Sprint',kind:'Adapté'}, {id:'pass',label:'Passe',kind:'Prévisualisation'},
  {id:'shot',label:'Frappe',kind:'Prévisualisation'}, {id:'celebrate',label:'Célébration',kind:'Prévisualisation'},
  {id:'slide',label:'Glissade',kind:'Prévisualisation'}, {id:'save',label:'Arrêt gardien',kind:'Prévisualisation'},
  {id:'dive',label:'Plongeon gardien',kind:'Prévisualisation'}, {id:'trophy',label:'Soulèvement coupe',kind:'Prévisualisation'},
];
type View = 'front'|'threequarter'|'side'|'back';
type Quality = 'low'|'high'|'adaptive';
const bench=new URLSearchParams(location.search).has('bench');
const app=document.querySelector<HTMLDivElement>('#root')!;
app.innerHTML=`<div class="lab${bench?' bench':''}"><header class="topbar"><a class="brand" href="/">◆ <span>NATIONS <b>ARENA</b></span></a><span class="top-label">03B / CHARACTER LAB</span><span class="build-label">PREVIEW INDÉPENDANTE</span></header><main><section class="intro"><span class="eyebrow">PREMIER PERSONNAGE · ÉTUDE ARTISTIQUE</span><h1>LE VISAGE<br>DE <em>L’ARÈNE.</em></h1><p>Un footballer 3D riggé, habillé aux couleurs de votre nation. Faites-le tourner, déclenchez ses gestes et observez dix joueurs à la fois.</p><div class="source-note">GLB réel · 17 os · 3 animations source + 8 gestes de prévisualisation</div></section><section class="viewer"><div id="viewport"></div><div class="view-chip">GLISSEZ POUR FAIRE TOURNER · MOLETTE POUR ZOOMER</div><div class="scene-bottom"><span id="scene-label">01 / JOUEUR REPRÉSENTATIF</span><span id="live-fps">— FPS</span></div></section><aside class="controls"><div class="panel-title"><span>ATELIER 03B</span><strong>JOUEUR 01</strong><small>Étude avant validation artistique</small></div><div class="control-block"><label for="nation">MAILLOT NATIONAL</label><select id="nation"><option value="bra">🇧🇷 Brésil · jaune / bleu</option><option value="fra">🇫🇷 France · bleu / blanc</option><option value="sen">🇸🇳 Sénégal · blanc / vert</option></select></div><div class="control-block"><label>ANIMATIONS <small>11 gestes</small></label><div class="motion-grid">${MOTIONS.map(m=>`<button data-motion="${m.id}" title="${m.kind}" ${m.id==='idle'?'class="active"':''}>${m.label}</button>`).join('')}</div><small class="motion-note" id="motion-note">Attente · animation intégrée au GLB</small></div><div class="control-block"><label>ANGLE DE VUE</label><div class="segmented" id="views"><button data-view="front" class="active">Face</button><button data-view="threequarter">3/4</button><button data-view="side">Profil</button><button data-view="back">Dos</button></div></div><div class="control-block"><label>ESSAI DE CHARGE</label><div class="segmented" id="counts"><button data-count="1" class="active">1 joueur</button><button data-count="10">10 joueurs</button></div></div><div class="control-block"><label>QUALITÉ</label><div class="segmented" id="qualities"><button data-quality="low">Basse</button><button data-quality="high">Haute</button><button data-quality="adaptive" class="active">Adaptative</button></div></div><div class="metrics" id="metrics">Chargement…</div><p class="licence">« Footballer » par vinish.dev · CC BY 4.0 · modèle recoloré et stylisé.</p></aside></main></div>`;
const viewport=document.querySelector<HTMLDivElement>('#viewport')!;
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.5;
viewport.append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#10172e');
scene.fog=new THREE.Fog('#10172e',8,20);
const camera=new THREE.PerspectiveCamera(36,1,.1,80);
scene.add(new THREE.HemisphereLight('#d5e8ff','#493b52',2.4));
const key=new THREE.DirectionalLight('#fff0d6',3.3);key.position.set(-3,6,5);scene.add(key);
const rim=new THREE.DirectionalLight('#af5dff',2.2);rim.position.set(3,3,-4);scene.add(rim);
const fill=new THREE.DirectionalLight('#57c8ff',1.2);fill.position.set(5,2,4);scene.add(fill);
const floorMat=new THREE.MeshStandardMaterial({color:'#162851',roughness:1});
const floor=new THREE.Mesh(new THREE.CircleGeometry(2.35,64),floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.025;scene.add(floor);
const ring=new THREE.Mesh(new THREE.RingGeometry(2.28,2.31,80),new THREE.MeshBasicMaterial({color:'#bf9b53',side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.018;scene.add(ring);
const backlights=new THREE.Group(); scene.add(backlights);
for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const beam=new THREE.Mesh(new THREE.BoxGeometry(.035,.65,.035),new THREE.MeshBasicMaterial({color:i%2?'#965aff':'#3ea9ff',transparent:true,opacity:.35}));beam.position.set(Math.sin(a)*3.2,.3,Math.cos(a)*3.2);backlights.add(beam);}

const loader=new GLTFLoader();
const gltf=await loader.loadAsync('/assets/characters/nations-striker-01.glb');
const source=gltf.scene;
let players:CharacterInstance[]=[];
let motion:Motion='idle',nation:Nation='bra',count=1,quality:Quality='adaptive',view:View='front';
let azimuth=0,distance=4.4,renderScale=1,lowFpsSeconds=0;
const createPlayers=()=>{
  for(const p of players){scene.remove(p.group);p.dispose();}
  players=[];
  for(let i=0;i<count;i++){
    const p=new CharacterInstance(source,gltf.animations,count===1?nation:i<5?'bra':'fra');
    p.setMotion(motion);p.group.position.set(count===1?0:(i<5?-.82:.82),0,count===1?0:((i%5)-2)*1.08);
    p.group.scale.setScalar(count===1?1:.8);
    p.group.rotation.y=0;
    scene.add(p.group);players.push(p);
  }
  floor.scale.setScalar(count===1?1:1.85);ring.scale.setScalar(count===1?1:1.85);
  document.querySelector('#scene-label')!.textContent=count===1?'01 / JOUEUR REPRÉSENTATIF':'10 / JOUEURS SIMULTANÉS';
};
createPlayers();
const applyQuality=()=>{renderScale=quality==='low'?.7:quality==='adaptive'&&count===10?.75:1;lowFpsSeconds=0;resize();};
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(window.devicePixelRatio,1)*renderScale);renderer.setSize(w,h,false);}
window.addEventListener('resize',resize);applyQuality();
function cameraPose(){
 const targetY=count===1?1.05:.95;
 const dist=count===1?distance:Math.max(distance,9.5);
 const angle=azimuth+(view==='front'?0:view==='threequarter'?Math.PI/4:view==='side'?Math.PI/2:Math.PI);
 camera.position.set(Math.sin(angle)*dist*.8,count===1?1.5:5.8,Math.cos(angle)*dist);
 camera.lookAt(0,targetY,0);
}
cameraPose();
let dragX:number|null=null;
viewport.addEventListener('pointerdown',e=>{dragX=e.clientX;viewport.setPointerCapture(e.pointerId);});
viewport.addEventListener('pointermove',e=>{if(dragX===null)return;azimuth+=(e.clientX-dragX)*.009;dragX=e.clientX;});
viewport.addEventListener('pointerup',()=>{dragX=null;});
viewport.addEventListener('wheel',e=>{e.preventDefault();distance=THREE.MathUtils.clamp(distance+Math.sign(e.deltaY)*.35,2.6,9);},{passive:false});
const activate=(selector:string,attribute:string,value:string)=>document.querySelectorAll<HTMLButtonElement>(selector).forEach(b=>b.classList.toggle('active',b.dataset[attribute]===value));
function setMotion(value:Motion){motion=value;players.forEach(p=>p.setMotion(value));activate('[data-motion]','motion',value);const info=MOTIONS.find(x=>x.id===value)!;document.querySelector('#motion-note')!.textContent=`${info.label} · ${info.kind==='GLB'?'animation intégrée au GLB':info.kind==='Adapté'?'course GLB accélérée':'pose chorégraphiée de prévisualisation'}`;}
function setView(value:View){view=value;azimuth=0;activate('[data-view]','view',value);cameraPose();}
function setCount(value:1|10){count=value;createPlayers();if(quality==='adaptive')applyQuality();activate('[data-count]','count',String(value));cameraPose();}
function setQuality(value:Quality){quality=value;applyQuality();activate('[data-quality]','quality',value);}
document.querySelector<HTMLSelectElement>('#nation')!.onchange=e=>{nation=(e.target as HTMLSelectElement).value as Nation;if(count===1)players[0].setNation(nation);};
document.querySelectorAll<HTMLButtonElement>('[data-motion]').forEach(b=>b.onclick=()=>setMotion(b.dataset.motion as Motion));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view as View));
document.querySelectorAll<HTMLButtonElement>('[data-count]').forEach(b=>b.onclick=()=>setCount(Number(b.dataset.count) as 1|10));
document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(b=>b.onclick=()=>setQuality(b.dataset.quality as Quality));
if(bench){setCount(10);setMotion('run');setQuality(new URLSearchParams(location.search).get('q')==='low'?'low':'adaptive');}
const shot=new URLSearchParams(location.search).get('shot');
if(shot){setQuality('high');if(shot==='ten'){setCount(10);setMotion('run');setView('front');}else{setCount(1);setMotion('idle');setView(shot as View);distance=3.3;}}
const texturePixels=new Set<THREE.Texture>();source.traverse(o=>{if(o instanceof THREE.Mesh){const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m instanceof THREE.MeshStandardMaterial){for(const map of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap])if(map)texturePixels.add(map);}}});
let textureBytes=0;for(const t of texturePixels){const im=t.image as {width?:number;height?:number};textureBytes+=(im.width||0)*(im.height||0)*4*4/3;}
let last=performance.now(),frames=0,elapsed=0;const frameDurations:number[]=[];
let prev=performance.now();
function frame(now:number){requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;players.forEach(p=>p.update(dt));cameraPose();renderer.render(scene,camera);frames++;elapsed+=dt;frameDurations.push(dt*1000);
 if(now-last>1500){const fps=frames*1000/(now-last);const fpsRounded=Math.round(fps);const ordered=frameDurations.sort((a,b)=>a-b);const p95Frame=ordered[Math.floor(ordered.length*.95)]||0;frameDurations.length=0;document.querySelector('#live-fps')!.textContent=`${fpsRounded} FPS`;
  if(quality==='adaptive'){lowFpsSeconds=(fps<40||p95Frame>35)?lowFpsSeconds+elapsed:0;if(lowFpsSeconds>4.5&&renderScale>.65){renderScale=renderScale===1?.8:.65;lowFpsSeconds=0;resize();}}
  const canvas=renderer.domElement;
  document.querySelector('#metrics')!.innerHTML=`<b>${fpsRounded} FPS</b><span>p95 image ${p95Frame.toFixed(1)} ms</span><span>${renderer.info.render.triangles.toLocaleString('fr-FR')} triangles / image</span><span>${renderer.info.render.calls} draw calls / image</span><span>${canvas.width} × ${canvas.height} px · rendu ${Math.round(renderScale*100)} %</span><span>${renderer.info.memory.geometries} géométries · ${renderer.info.memory.textures} textures GPU</span><span>Textures source ≈ ${(textureBytes/1048576).toFixed(1)} Mio RGBA+mipmaps</span>`;
  frames=0;elapsed=0;last=now;
 }
}
requestAnimationFrame(frame);
Object.assign(window,{characterLab:{setMotion,setView,setCount,setQuality,metrics:()=>({fps:document.querySelector('#live-fps')?.textContent,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,width:renderer.domElement.width,height:renderer.domElement.height,scale:renderScale,textureBytes})}});
