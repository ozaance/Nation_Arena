import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CharacterInstance, type Motion, type Nation } from './model';
import { KIT_PRESETS, SKIN_PRESETS, SenegalCharacter, loadSenegal, type Look, type SenegalAsset } from './senegal';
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
const params=new URLSearchParams(location.search);
const bench=params.has('bench');
// 03B-bis : le personnage Sénégal est privé (non versionné, non déployé). On le charge s'il est présent localement.
const senegalHD=await loadSenegal('hd');
let useSenegal=!!senegalHD&&params.get('model')!=='footballer';
const app=document.querySelector<HTMLDivElement>('#root')!;
app.innerHTML=`<div class="lab${bench?' bench':''}"><header class="topbar"><a class="brand" href="/">◆ <span>NATIONS <b>ARENA</b></span></a><span class="top-label">03B / CHARACTER LAB</span><span class="build-label">PREVIEW INDÉPENDANTE</span></header><main><section class="intro"><span class="eyebrow">PREMIER PERSONNAGE · ÉTUDE ARTISTIQUE</span><h1>LE VISAGE<br>DE <em>L’ARÈNE.</em></h1><p>Un footballer 3D riggé, habillé aux couleurs de votre nation. Faites-le tourner, déclenchez ses gestes et observez dix joueurs à la fois.</p><div class="source-note">GLB réel · 17 os · 3 animations source + 8 gestes de prévisualisation</div></section><section class="viewer"><div id="viewport"></div><div class="view-chip">GLISSEZ POUR FAIRE TOURNER · MOLETTE POUR ZOOMER</div><div class="scene-bottom"><span id="scene-label">01 / JOUEUR REPRÉSENTATIF</span><span id="live-fps">— FPS</span></div></section><aside class="controls"><div class="panel-title"><span>ATELIER 03B</span><strong>JOUEUR 01</strong><small>Étude avant validation artistique</small></div><div class="control-block"><label for="model">PERSONNAGE</label><select id="model">${senegalHD?'<option value="senegal">Sénégal 03B-bis · privé, local</option>':''}<option value="footballer">Footballer CC BY · public</option></select></div><div class="control-block"><label for="nation">MAILLOT NATIONAL</label><select id="nation"></select></div><div class="control-block" id="custom"><label>PERSONNALISATION <small>prototype</small></label><div class="custom-row"><input id="number" type="text" inputmode="numeric" maxlength="2" value="10" aria-label="Numéro"/><select id="skin">${Object.entries(SKIN_PRESETS).map(([k,v])=>`<option value="${k}">${v.label}</option>`).join('')}</select></div><small class="motion-note">Maillot, liseré, short et chaussettes suivent la nation. Limites acceptées : coiffure non interchangeable, chaussures d’origine, doigts non articulés, bosse dorsale.</small></div><div class="control-block"><label>ANIMATIONS <small>11 gestes</small></label><div class="motion-grid">${MOTIONS.map(m=>`<button data-motion="${m.id}" title="${m.kind}" ${m.id==='idle'?'class="active"':''}>${m.label}</button>`).join('')}</div><small class="motion-note" id="motion-note">Attente · animation intégrée au GLB</small></div><div class="control-block"><label>ANGLE DE VUE</label><div class="segmented" id="views"><button data-view="front" class="active">Face</button><button data-view="threequarter">3/4</button><button data-view="side">Profil</button><button data-view="back">Dos</button></div></div><div class="control-block"><label>ESSAI DE CHARGE</label><div class="segmented" id="counts"><button data-count="1" class="active">1 joueur</button><button data-count="10">10 joueurs</button></div></div><div class="control-block"><label>QUALITÉ</label><div class="segmented" id="qualities"><button data-quality="low">Basse</button><button data-quality="high">Haute</button><button data-quality="adaptive" class="active">Adaptative</button></div></div><div class="metrics" id="metrics">Chargement…</div><p class="licence" id="licence"></p></aside></main></div>`;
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
type LabPlayer=CharacterInstance|SenegalCharacter;
let players:LabPlayer[]=[];
let kitId='orig',skinId='orig',shirtNumber='10';
const SKIN_ROTATION=['orig','brown','medium','deep','light'];
const look=(kit:string,num:string,skin:string):Look=>({kit:KIT_PRESETS[kit]?.kit??null,number:num,skin:SKIN_PRESETS[skin]?.colour??null});
const senegalFor=async():Promise<SenegalAsset>=>(quality==='high'?senegalHD:await loadSenegal('match'))??senegalHD!;
let motion:Motion='idle',nation:Nation='bra',count=1,quality:Quality='adaptive',view:View='front';
let azimuth=0,distance=4.4,renderScale=1,lowFpsSeconds=0;
let senegalAsset:SenegalAsset|null=null;
const createPlayers=()=>{
  for(const p of players){scene.remove(p.group);p.dispose();}
  players=[];
  for(let i=0;i<count;i++){
    const p:LabPlayer=useSenegal&&senegalAsset
      ?new SenegalCharacter(senegalAsset,count===1?look(kitId,shirtNumber,skinId):look(i<5?'sen':'fra',String(i<5?i+6:i-4),SKIN_ROTATION[i%5]))
      :new CharacterInstance(source,gltf.animations,count===1?nation:i<5?'bra':'fra');
    if(p instanceof SenegalCharacter)p.loop=true;p.setMotion(motion);p.group.position.set(count===1?0:(i<5?-.82:.82),0,count===1?0:((i%5)-2)*1.08);
    p.group.scale.setScalar(count===1?1:.8);
    p.group.rotation.y=0;
    scene.add(p.group);players.push(p);
  }
  floor.scale.setScalar(count===1?1:1.85);ring.scale.setScalar(count===1?1:1.85);
  document.querySelector('#scene-label')!.textContent=count===1?'01 / JOUEUR REPRÉSENTATIF':'10 / JOUEURS SIMULTANÉS';
};
const nationSelect=document.querySelector<HTMLSelectElement>('#nation')!;
function refreshPanel(){
  nationSelect.innerHTML=useSenegal
    ?Object.entries(KIT_PRESETS).map(([k,v])=>`<option value="${k}"${k===kitId?' selected':''}>${v.label}</option>`).join('')
    :`<option value="bra">🇧🇷 Brésil · jaune / bleu</option><option value="fra">🇫🇷 France · bleu / blanc</option><option value="sen">🇸🇳 Sénégal · blanc / vert</option>`;
  if(!useSenegal)nationSelect.value=nation;
  document.querySelector<HTMLElement>('#custom')!.style.display=useSenegal?'':'none';
  // Glissade défectueuse : retirée des démonstrations du personnage Sénégal (à refaire dans une mission animations).
  document.querySelector<HTMLElement>('[data-motion="slide"]')!.style.display=useSenegal?'none':'';
  if(useSenegal&&motion==='slide')setMotion('idle');
  document.querySelector<HTMLSelectElement>('#model')!.value=useSenegal?'senegal':'footballer';
  document.querySelector('#licence')!.textContent=useSenegal
    ?'Sénégal · Higgsfield + Meshy 7 · usage commercial confirmé par le propriétaire · modèle PRIVÉ, non publié.'
    :'« Footballer » par vinish.dev · CC BY 4.0 · modèle recoloré et stylisé.';
  document.querySelector('.source-note')!.textContent=useSenegal
    ?'GLB Meshy · 24 os · 15 000 triangles · 10 gestes provisoires (glissade retirée)'
    :'GLB réel · 17 os · 3 animations source + 8 gestes de prévisualisation';
}
async function rebuild(){senegalAsset=useSenegal?await senegalFor():null;createPlayers();refreshPanel();}
await rebuild();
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
function setMotion(value:Motion){if(useSenegal&&value==='slide')value='idle';motion=value;players.forEach(p=>p.setMotion(value));activate('[data-motion]','motion',value);const info=MOTIONS.find(x=>x.id===value)!;document.querySelector('#motion-note')!.textContent=useSenegal?`${info.label} · geste PROVISOIRE (procédural, squelette Meshy), non définitif`:`${info.label} · ${info.kind==='GLB'?'animation intégrée au GLB':info.kind==='Adapté'?'course GLB accélérée':'pose chorégraphiée de prévisualisation'}`;}
function setView(value:View){view=value;azimuth=0;activate('[data-view]','view',value);cameraPose();}
function setCount(value:1|10){count=value;void rebuild();if(quality==='adaptive')applyQuality();activate('[data-count]','count',String(value));cameraPose();}
function setQuality(value:Quality){const variantChanged=useSenegal&&(quality==='high')!==(value==='high');quality=value;applyQuality();if(variantChanged)void rebuild();activate('[data-quality]','quality',value);}
const applyLook=()=>{if(count===1&&players[0] instanceof SenegalCharacter)players[0].setLook(look(kitId,shirtNumber,skinId));};
nationSelect.onchange=()=>{if(useSenegal){kitId=nationSelect.value;applyLook();}else{nation=nationSelect.value as Nation;if(count===1&&players[0] instanceof CharacterInstance)players[0].setNation(nation);}};
document.querySelector<HTMLInputElement>('#number')!.oninput=e=>{shirtNumber=(e.target as HTMLInputElement).value.replace(/\D/g,'').slice(0,2)||'10';applyLook();};
document.querySelector<HTMLSelectElement>('#skin')!.onchange=e=>{skinId=(e.target as HTMLSelectElement).value;applyLook();};
document.querySelector<HTMLSelectElement>('#model')!.onchange=e=>{useSenegal=(e.target as HTMLSelectElement).value==='senegal';void rebuild();};
document.querySelectorAll<HTMLButtonElement>('[data-motion]').forEach(b=>b.onclick=()=>setMotion(b.dataset.motion as Motion));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view as View));
document.querySelectorAll<HTMLButtonElement>('[data-count]').forEach(b=>b.onclick=()=>setCount(Number(b.dataset.count) as 1|10));
document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(b=>b.onclick=()=>setQuality(b.dataset.quality as Quality));
if(bench){setCount(10);setMotion('run');setQuality(({low:'low',high:'high'} as Record<string,Quality>)[params.get('q')??'']??'adaptive');}
if(params.get('kit')&&useSenegal){kitId=params.get('kit')!;nationSelect.value=kitId;}
if(params.get('skin')&&useSenegal)skinId=params.get('skin')!;
if(params.get('num'))shirtNumber=params.get('num')!;
applyLook();
const shot=params.get('shot');
if(shot){setQuality('high');if(shot==='ten'){setCount(10);setMotion('run');setView('front');}else{setCount(1);setMotion('idle');setView(shot as View);distance=3.3;}}
if(params.get('motion'))setMotion(params.get('motion') as Motion);
if(params.get('dist'))distance=Number(params.get('dist'));
const texturePixels=new Set<THREE.Texture>();source.traverse(o=>{if(o instanceof THREE.Mesh){const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m instanceof THREE.MeshStandardMaterial){for(const map of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap])if(map)texturePixels.add(map);}}});
if(senegalHD)senegalHD.scene.traverse(o=>{if(o instanceof THREE.Mesh){const m=o.material as THREE.MeshStandardMaterial;for(const map of [m.map,m.normalMap])if(map)texturePixels.add(map);}});
let textureBytes=0;for(const t of texturePixels){const im=t.image as {width?:number;height?:number};textureBytes+=(im.width||0)*(im.height||0)*4*4/3;}
// ?freeze=<s> fige le geste à cet instant (captures de contrôle des déformations).
const freezeT=params.get('freeze')===null?null:Number(params.get('freeze'));
let last=performance.now(),frames=0,elapsed=0;const frameDurations:number[]=[];
let prev=performance.now();
function frame(now:number){requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;if(freezeT===null)players.forEach(p=>p.update(dt));else players.forEach(p=>{p.setMotion(motion);p.update(freezeT);});cameraPose();renderer.render(scene,camera);frames++;elapsed+=dt;frameDurations.push(dt*1000);
 if(now-last>1500){const fps=frames*1000/(now-last);const fpsRounded=Math.round(fps);const ordered=frameDurations.sort((a,b)=>a-b);const p95Frame=ordered[Math.floor(ordered.length*.95)]||0;frameDurations.length=0;document.querySelector('#live-fps')!.textContent=`${fpsRounded} FPS`;
  if(quality==='adaptive'){lowFpsSeconds=(fps<40||p95Frame>35)?lowFpsSeconds+elapsed:0;if(lowFpsSeconds>4.5&&renderScale>.65){renderScale=renderScale===1?.8:.65;lowFpsSeconds=0;resize();}}
  const canvas=renderer.domElement;
  document.querySelector('#metrics')!.innerHTML=`<b>${fpsRounded} FPS</b><span>p95 image ${p95Frame.toFixed(1)} ms</span><span>${renderer.info.render.triangles.toLocaleString('fr-FR')} triangles / image</span><span>${renderer.info.render.calls} draw calls / image</span><span>${canvas.width} × ${canvas.height} px · rendu ${Math.round(renderScale*100)} %</span><span>${renderer.info.memory.geometries} géométries · ${renderer.info.memory.textures} textures GPU</span><span>Textures source ≈ ${(textureBytes/1048576).toFixed(1)} Mio RGBA+mipmaps</span>`;
  frames=0;elapsed=0;last=now;
 }
}
requestAnimationFrame(frame);
Object.assign(window,{characterLab:{setMotion,setView,setCount,setQuality,metrics:()=>({fps:document.querySelector('#live-fps')?.textContent,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,width:renderer.domElement.width,height:renderer.domElement.height,scale:renderScale,textureBytes})}});
