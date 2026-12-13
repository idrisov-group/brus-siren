import { GLTFExporter } from "./gltf-exporter.js";
import { createSceneDetails } from "./scene-detail.mjs";
import { symbols } from "./icons.js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CATALOG, DOOR_H, FLOOR_RISE, HALF_D, HALF_W, LOT_D, LOT_W,
  WALL_H, WALL_T, WIN_SILL, WIN_TOP,
  glazing, windowSpec, adjoining, blankState, copyContour, findRooms, localToWorld, openingAt, roomKey,
  runSelfCheck, presetState, sanitize, snapFurniture, snapWallEnd, wallConflict,
  wardrobeCut, yawForLocalXAlong,
} from "./constructor-core.mjs";
// Библиотеки мебели. Импорт и вызов ниже нужны, чтобы каталог пережил чужую правку конструктора.
import { retainModels, attachLibraryModel, mountInteriorLibraries, registerInteriorCatalog } from "./packs/interior-libraries.mjs";

import { archiveLayouts, makeArchiveLayout } from "./archive-layouts.mjs";

import { workshop, construct } from './workshop.mjs';
import { palette as finishPalette, surface } from './finishes.mjs';
registerInteriorCatalog(CATALOG);
workshop(CATALOG);

const models = {fog:"Туман",peony:"Пион",ink:"Чернила"};
const model = new URLSearchParams(location.search).get("model");
const key = Object.hasOwn(models,model) ? model : "peony";
const linkedArchive = new URLSearchParams(location.search).get("archive");
const directLayout = makeArchiveLayout(linkedArchive);
const suffix = directLayout ? "-archive-" + directLayout.archive : key==="peony" ? "" : "-"+key;
const SAVE_KEY = "siren-house-v1" + suffix;
const resetButton = document.querySelector('[data-act="sample"]');
resetButton.title = "Вернуть эскиз «"+models[key]+"»";
resetButton.querySelector("span").textContent = models[key];
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = document.getElementById("view");
const plan = document.getElementById("plan");
const planCtx = plan.getContext("2d");
const statusEl = document.getElementById("status");
const inspector = document.getElementById("inspector");
const floorLabel = document.getElementById("floor-label");

const saved = readSave();
let state = saved || directLayout || presetState(key);
let undo = [];
let redo = [];
const paneList=document.createElement("select");
paneList.id="paneList";paneList.setAttribute("aria-label","Форма окна");
for(const [key,[label,w]] of Object.entries(glazing))paneList.add(new Option(label+' · '+w+' м',key));
document.querySelector(".stage").append(paneList);
let tool = "wall";
let armed = "wardrobe";
let selected = null;
let chain = null;
let life, sweeping=false;
const hingeState=new Map();
import {createLife} from "./life.mjs";
let measure = [];
let pointer = null;
let itemDrag = null;
// Viewing a project never changes its geometry or consumes an undo step.
const views=[
  ["Контур стен","M2 14l10-5 10 5-10 5zM2 14v2l10 5 10-5v-2M12 19v2"],
  ["Ближние стены срезаны","M2 15V8l10-5 10 5v7l-10 5zM12 3v7M2 15l10-5 10 5"],
  ["Все стены","M2 8l10-5 10 5v8l-10 5-10-5zM2 8l10 5 10-5M12 13v8"],
  ["Дом с крышей","M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7"]
];
const VIEW_KEY="siren-wall-view-v1";
let view=state.floors.some(f=>f.walls.length)?3:2;
try {
  const savedView=localStorage.getItem(VIEW_KEY);
  if (/^[0-3]$/.test(savedView)) view=Number(savedView);
} catch { /* Browsers with storage disabled retain the selection in memory. */ }
let showExterior=view===3;
if(showExterior)tool="camera";
let lightMode = "day";

let renderer, flat = false, flatPreview;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch {
  flat = true;
  document.body.classList.add("flat");
  const display=document.createElement("canvas");
  display.setAttribute("aria-hidden","true");
  canvas.parentElement.prepend(display);
  const ctx=display.getContext("2d");
  renderer = {
    shadowMap:{}, setPixelRatio(){}, setClearColor(){},
    setSize(w,h){ display.width=w; display.height=h; },
    render(){
      const {left,top,scale}=planBox();
      ctx.clearRect(0,0,display.width,display.height);
      ctx.drawImage(plan,left,top,plan.width*scale,plan.height*scale);
      if(draft){
        const point=planPoint(draft.x,draft.z),w=scale*draft.w*(plan.width-36)/LOT_W,d=scale*draft.d*(plan.height-36)/LOT_D;
        ctx.save();ctx.translate(left+scale*point.x,top+scale*point.y);ctx.rotate(-draft.yaw);
        ctx.fillStyle="rgba(205,45,130,.43)";ctx.fillRect(-w/2,-d/2,w,d);
        ctx.fillStyle="#882157";ctx.fillRect(-w*.2,-d/2,w*.4,3);ctx.restore();
      }
      if(flatPreview){
        const [a,b]=flatPreview.map(p=>planPoint(p.x,p.z));
        ctx.strokeStyle="#da307a"; ctx.lineWidth=4;
        ctx.beginPath();ctx.moveTo(left+a.x*scale,top+a.y*scale);
        ctx.lineTo(left+b.x*scale,top+b.y*scale);ctx.stroke();
      }
    }
  };
}
function planBox(){
  const scale=Math.min(canvas.clientWidth/plan.width,Math.max(1,canvas.clientHeight-108)/plan.height);
  return {scale,left:(canvas.clientWidth-plan.width*scale)/2,top:50+(canvas.clientHeight-108-plan.height*scale)/2};
}
function planHit(point){
  if(tool==="furniture" || tool==="delete"){
    for(const item of floor().furniture.slice().reverse()){
      const p=localToWorld(-item.yaw,point.x-item.x,point.z-item.z);
      if(Math.abs(p.x)<=item.w/2 && Math.abs(p.z)<=item.d/2)
        return {point,pick:{type:"furniture",id:item.id}};
    }
  }
  for(const wall of floor().walls){
    const dx=wall.x2-wall.x1, dz=wall.z2-wall.z1, len=Math.hypot(dx,dz);
    const t=Math.max(0,Math.min(1,((point.x-wall.x1)*dx+(point.z-wall.z1)*dz)/(len*len)));
    if(Math.hypot(point.x-wall.x1-t*dx,point.z-wall.z1-t*dz)>.28) continue;
    const gap=wall.openings.find(o=>Math.abs(o.t-t)*len<=o.width/2);
    return {point,pick:gap?{type:"opening",wallId:wall.id,id:gap.id}:{type:"wall",id:wall.id}};
  }
  return null;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0xf6e7ff, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb2d5e8, 39, 106);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !reduced;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 4;
controls.maxDistance = 36;
controls.mouseButtons.LEFT = -1;
controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
controls.target.set(0, state.floorIndex * FLOOR_RISE + 1.5, 0);
function frameHouse() {
  const distance = Math.min(36, Math.max(key==="fog"?26:21, (key==="fog"?23:19) / Math.max(0.52, canvas.clientWidth / canvas.clientHeight)));
  camera.position.set(0.38, state.archive ? 0.44 : 0.71, 0.59).normalize().multiplyScalar(distance).add(controls.target);
  controls.update();
}
frameHouse();
controls.update();

const ambient = new THREE.HemisphereLight();
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffeed7, 1.55);
sun.position.set(-7, 12, 8);
scene.add(sun);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
sun.castShadow = true;
const shadowSize = Math.min(renderer.capabilities?.maxTextureSize||3072,innerWidth < 800 ? 1536 : 3072);
sun.shadow.mapSize.set(shadowSize,shadowSize);
Object.assign(sun.shadow.camera, {left:-14,right:14,top:14,bottom:-14});
sun.shadow.normalBias = 0.012;
sun.shadow.camera.far = 55;
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0004;

const details = flat ? null : createSceneDetails(scene, renderer, sun, ambient);
let palette = details?.apply(lightMode);

const world = new THREE.Group();
scene.add(world);
const preview = new THREE.Mesh(
  new THREE.BoxGeometry(1, WALL_H, WALL_T),
  new THREE.MeshStandardMaterial({ color: 0xe23e8c, transparent: true, opacity: 0.42, roughness: 0.6 })
);
preview.visible = false;
scene.add(preview);
const measureLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0xe23e8c })
);
measureLine.visible = false;
scene.add(measureLine);

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
if(flat){view=2;showExterior=false;tool="wall"}
const wallMeshes = [];
let pickRoot = new THREE.Group();
let paintCode=null, paintGhost=null;
const finishes=finishPalette(code=>{
 paintCode=code;
 setTool("paint");
});
function resetPaint(){
 if(!paintGhost)return;
 for(const [part,original] of paintGhost.parts)part.material=original;
 paintGhost.mat.dispose();paintGhost=null;
}
function showPaint(hit){
 if(!hit?.side){resetPaint();return}
 const {side,pick:{id}}=hit;
 if(paintGhost?.id===id && paintGhost.side===side)return;
 resetPaint();
 const coating=paintCode?surface(paintCode):mat(archiveLayouts.find(a=>a.id===state.archive)?.siding||0xeec49a,{map:details?.timber||null});
 coating.emissive.copy(coating.color).multiplyScalar(.11);
 paintGhost={id,side,mat:coating,parts:[]};
 for(const part of wallMeshes){
  if(!part.userData.cutaway||part.userData.pick?.id!==id||part.parent.parent.userData.level!==state.floorIndex)continue;
  paintGhost.parts.push([part,part.material]);
  const faces=Array.isArray(part.material)?part.material.slice():Array(6).fill(part.material);
  faces[side==='front'?4:5]=coating;part.material=faces;
 }
}
function paintWall(hit){
 const wall=hit?.side&&floor().walls.find(w=>w.id===hit.pick.id);
 if(!wall){setStatus("Нажмите на лицевую сторону стены в открытой комнате.");return}
 if((wall[hit.side]||null)===paintCode)return;
 remember();
 if(paintCode)wall[hit.side]=paintCode;
 else delete wall[hit.side];
 publish();setStatus(paintCode?"Отделка нанесена · выберите следующую стену":"Отделка снята");
}

function readSave() {
  try { return sanitize(localStorage.getItem(SAVE_KEY)); } catch { return null; }
}

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

function remember() {
  undo.push(JSON.parse(JSON.stringify(state)));
  if (undo.length > 40) undo.shift();
  redo = [];
}

function uid() {
  state.nextId += 1;
  return "n" + state.nextId;
}

function floor() {
  return state.floors[state.floorIndex];
}

function setStatus(text) {
  if(tool==="furniture"&&text.endsWith("для установки"))text=text.split(" · ")[0]+" · Z / X — поворот · клик — поставить";
  statusEl.textContent = (flat?"План 2D · ":"")+text;
}

function roofName() {
  if (state.roof === "shed") return "односкатная";
  if (state.roof === "hip") return "четырёхскатная";
  if (state.roof === "flat") return "плоская";
  if (state.roof === "none") return showExterior ? "эскиз двускатной" : "не выбрана";
  return "двускатная";
}

function refreshChrome() {
  floorLabel.textContent = "Этаж " + (state.floorIndex + 1) + " из 3";
  const area = usableRooms(floor()).reduce((sum,room) => sum + room.area, 0);
  document.getElementById("area").textContent = area.toLocaleString("ru-RU",{maximumFractionDigits:1})+" м²";
  document.querySelector("[data-act='undo']").disabled = !undo.length;
  document.querySelector("[data-act='redo']").disabled = !redo.length;
  document.querySelector("[data-act='floor-down']").disabled = !state.floorIndex;
  document.querySelector("[data-act='floor-up']").disabled = state.floorIndex === 2;
  finishes.chip.hidden=tool!=="paint";
  paneList.hidden=tool!=="window";
  document.querySelector(".panel").classList.toggle("show-items",tool === "furniture");
  const toggle=document.querySelector("[data-act='cutaway']");
  toggle.title=views[view][0]+" → "+views[(view+1)%4][0];
  toggle.setAttribute("aria-label",toggle.title);
  toggle.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${views[view][1]}"/></svg>`;
  document.querySelector("[data-act='roof'] span").textContent = "Крыша: " + roofName();
  for (const button of document.querySelectorAll("[data-tool]")) {
    button.setAttribute("aria-pressed", button.dataset.tool === tool ? "true" : "false");
  }
  for (const button of document.querySelectorAll("#catalog [data-category]")) {
    button.setAttribute("aria-pressed", tool === "furniture" && button.dataset.category === library?.category(armed) ? "true" : "false");
  }
  controls.touches.ONE = tool === "camera" ? THREE.TOUCH.ROTATE : -1;
  controls.mouseButtons.LEFT = tool === "camera" ? THREE.MOUSE.ROTATE : -1;
}

function publish() {
  const total=state.floors.flatMap(level=>usableRooms(level));
  const params=new URLSearchParams({model:key,rooms:total.length,area:total.reduce((sum,r)=>sum+r.area,0).toFixed(1)});
  if (state.archive) {
    const archiveModel = archiveLayouts.find(item => item.id === state.archive);
    if (archiveModel) params.set("archive", archiveModel.name);
  }
  document.querySelector(".request").href="index.html?"+params+"#pismo";
  persist();
  rebuild();
  drawPlan();
  renderInspector();
  refreshChrome();
}

function disposeObject(object) {
  object.traverse((child) => {
    if (child.userData.libraryShared) return;
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of list) material.dispose();
    }
  });
}

function mat(color, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.72, metalness: 0.02 }, extra));
}

function tag(object, pick) {
  object.userData.pick = pick;
  object.traverse((child) => {
    if (child !== object && !child.userData.pick) child.userData.pick = pick;
  });
  return object;
}

function addBox(parent, w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cushion(parent,w,h,d,x,y,z,material,radius=.085){
  const r=Math.min(radius,w*.46,h*.46,d*.46);
  const geo=new THREE.BoxGeometry(w,h,d,7,7,7);
  const {position,normal}=geo.attributes;
  const limit=new THREE.Vector3(w/2-r,h/2-r,d/2-r);
  const low=limit.clone().negate(),p=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    for(const axis of ["x","y","z"]){
      const a=p[axis],t=Math.round(Math.abs(a)/(limit[axis]+r)*7);
      p[axis]=Math.sign(a)*(limit[axis]+r*(t-1)/6);
    }
    c.copy(p).clamp(low,limit);
    p.sub(c).normalize();
    normal.setXYZ(i,p.x,p.y,p.z);
    c.addScaledVector(p,r);
    position.setXYZ(i,c.x,c.y,c.z);
  }
  const mesh=new THREE.Mesh(geo,material);
  mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  return mesh;
}
function turned(group,top,bottom,h,y,material){
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,h,32),material);
  mesh.position.y=y;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  return mesh;
}

function furnitureGroup(item, base, exporting = false) {
  const group = new THREE.Group();
  group.position.set(item.x, base, item.z);
  group.rotation.y = item.yaw;
  group.userData.itemId = item.id;
  const librarySpec = CATALOG[item.kind];
  if (librarySpec?.series || librarySpec?.pack) {
    if(librarySpec.series)construct(librarySpec,group,item,{addBox,cushion,mat,timber:details?.timber});
    else
    attachLibraryModel(group, item, librarySpec, THREE, rebuild, setStatus);
    if (exporting) return group;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(item.w * 0.35, 0.03, 0.03), mat(0xe23e8c));
    mark.position.set(0, Math.min(item.h, 0.9), -item.d / 2 - 0.02);
    group.add(mark);
    if (!exporting && selected && selected.type === "furniture" && selected.id === item.id) {
      const lines = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(item.w, item.h, item.d)),
        new THREE.LineBasicMaterial({ color: 0xe23e8c })
      );
      lines.position.y = item.h / 2;
      group.add(lines);
    }
    return tag(group, { type: "furniture", id: item.id });
  }

  const honey = mat(0xeec49a);
  const plum = mat(0x563f36,{map:details?.timber||null});
  const cream = mat(0xfff8fd);
  const blush = mat(0xffc2e4);
  const violet = mat(0xcb82a4);
  if (item.kind === "tv") {
    const stand=new THREE.Group();
    group.add(stand);
    stand.scale.set(item.w/1.68,item.h/1.3,item.d/.42);
    const black=mat(0x191d24,{metalness:.28,roughness:.39});
    const oak=mat(0xa96943), door=mat(0xd1996a);
    for(const x of [-.72,.72])for(const z of [-.14,.14])addBox(stand,.048,.13,.048,x,.065,z,black);
    addBox(stand,1.68,.34,.4,0,.30,0,oak);
    for(const x of [-.555,0,.555])addBox(stand,.539,.293,.02,x,.30,-.2,door);
    for(const x of [-.44,.44]){
      addBox(stand,.042,.11,.038,x,.515,.04,black);
      addBox(stand,.065,.018,.28,x,.48,.01,black);
    }
    cushion(stand,1.30,.75,.054,0,.925,.04,black,.016);
    addBox(stand,1.272,.709,.008,0,.931,.012,mat(0x192c46,{metalness:.24,roughness:.14,emissive:0x081526})).userData.screen=item.id;
    addBox(stand,.016,.005,.006,.57,.559,.01,mat(0xff7442,{emissive:0xff4400}));
  } else if (item.kind === "stairs") {
    const steps = 16;
    const tread = item.d / steps;
    for (let i = 0; i < steps; i++) {
      const height = item.h * (i + 1) / steps;
      const z = item.d / 2 - tread * (i + .5);
      addBox(group, item.w, height, tread, 0, height / 2, z, honey);
      if (i % 3 === 0) addBox(group, .045, .78, .045, -item.w / 2, height + .35, z, plum);
    }
    const rail = addBox(group, .06, .06, Math.hypot(item.d,item.h), -item.w / 2, item.h / 2 + .78, 0, plum);
    rail.rotation.x = Math.atan2(item.h,item.d);
  } else if (item.kind === "terrace") {
    addBox(group, item.w, item.h*.65, item.d, 0, item.h*.32, 0, honey);
    for (let x = -.5; x < .49; x += .10) {
      addBox(group, item.w*.097, .04, item.d, item.w*(x+.05), item.h*.65, 0, cream);
    }
  } else if (item.kind === "cabinet") {
    addBox(group, item.w, item.h*.94, item.d, 0, item.h*.47, 0, plum);
    addBox(group, item.w+.04, .045, item.d+.035, 0, item.h-.021, 0, cream);
    for (const offset of [-.33,0,.33]) {
      addBox(group, item.w*.31, item.h*.79, .025, item.w*offset, item.h*.48, -item.d/2, honey);
      addBox(group, .12, .022, .035, item.w*offset, item.h*.74, -item.d/2-.025, plum);
    }
  } else if (item.kind === "bath") {
    const rim = .095;
    addBox(group, item.w, item.h*.42, item.d, 0, item.h*.21, 0, cream);
    for (const side of [-1,1]) {
      addBox(group, rim, item.h, item.d, side*(item.w-rim)/2, item.h/2, 0, cream);
      addBox(group, item.w-rim*2, item.h, rim, 0, item.h/2, side*(item.d-rim)/2, cream);
    }
    addBox(group,.05,.19,.05,0,item.h+.075,item.d/2-.04,mat(0xa2a9ae,{metalness:.76,roughness:.22}));
  } else if (item.kind === "table") {
    cushion(group, item.w, 0.06, item.d, 0, item.h, 0, honey);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) addBox(group, 0.06, item.h, 0.06, sx * (item.w / 2 - 0.08), item.h / 2, sz * (item.d / 2 - 0.08), plum);
    }
  } else if (item.kind === "chair") {
    cushion(group, item.w, 0.05, item.d, 0, 0.46, 0, blush);
    cushion(group, item.w, 0.4, 0.05, 0, 0.7, item.d / 2 - 0.03, plum);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) addBox(group, 0.04, 0.46, 0.04, sx * (item.w / 2 - 0.05), 0.23, sz * (item.d / 2 - 0.05), plum);
    }
  } else if (item.kind === "bed" || item.kind === "sofa") {
    const {w,d,h}=item, bed=item.kind==="bed";
    const fabric=mat(bed?0xa78880:0xb66d83,{roughness:.95});
    for(const x of [-.4,.4])for(const z of [-.39,.39])
      addBox(group,.055,h*.23,.055,x*w,h*.115,z*d,plum);
    cushion(group,w,h*.32,d,0,h*.34,0,fabric);
    cushion(group,w,h*.83,.13,0,h*.6,d*.5-.065,fabric);
    if(bed){
      cushion(group,w*.98,h*.26,d*.91,0,h*.615,-d*.045,cream);
      cushion(group,w*1.01,h*.18,d*.60,0,h*.74,-d*.205,mat(0xd4a9a5));
      cushion(group,w*1.02,h*.09,d*.2,0,h*.85,-d*.30,plum);
      for(const x of [-.235,.235])cushion(group,w*.43,h*.25,d*.21,w*x,h*.84,d*.268,cream).rotation.x=-.12;
    }else{
      for(const side of [-1,1]){
        cushion(group,w*.421,h*.21,d*.74,w*.214*side,h*.55,-d*.124,blush);
        cushion(group,w*.42,h*.5,d*.23,w*.214*side,h*.77,d*.27,violet).rotation.x=.16;
        cushion(group,w*.085,h*.52,d,side*w*.456,h*.55,0,fabric);
        cushion(group,w*.16,h*.4,d*.15,w*.31*side,h*.81,.02,cream).rotation.z=-.27*side;
      }
    }
  } else if (item.kind === "lamp") {
    const brass=mat(0xc49766,{roughness:.32,metalness:.56});
    turned(group,item.w*.38,item.w*.46,.05,.025,brass);
    turned(group,.018,.018,item.h*.9,item.h*.45,brass);
    turned(group,item.w*.33,item.w*.5,item.h*.2,item.h*.9,mat(0xffe5c3,{emissive:0xffbd77,emissiveIntensity:lightMode==="day"?.15:.85}));
  } else if (item.kind === "plant") {
    const r=Math.min(item.w,item.d)*.39;
    turned(group,r,r*.72,item.h*.36,item.h*.18,mat(0xca8369));
    turned(group,r*.96,r*.96,.015,item.h*.36,mat(0x49362e));
    for(let i=0;i<11;i++){
      const a=i*2.4,b=.3+(i%4)*.24;
      const leaf=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),mat([0x437855,0x648f57,0x89aa69][i%3]));
      leaf.scale.set(r*.39,item.h*.295,r*.14);
      leaf.rotation.set(b,a,0,"YXZ");
      leaf.position.set(0,item.h*.34,0);leaf.translateY(item.h*.29);
      leaf.castShadow=true;group.add(leaf);
    }
  } else {
    addBox(group, item.w, item.h, item.d, 0, item.h / 2, 0, honey);
    const leaf = Math.max(1, item.doors || 1);
    for (let i = 0; i < leaf; i++) {
      addBox(group, item.w / leaf - 0.04, item.h - 0.12, 0.03, -item.w / 2 + (i + 0.5) * (item.w / leaf), item.h / 2, -item.d / 2 - 0.01, plum);
    }
  }
  if (!exporting && selected && selected.type === "furniture" && selected.id === item.id) {
    const lines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(item.w, item.h, item.d)),
      new THREE.LineBasicMaterial({ color: 0xe23e8c })
    );
    lines.position.y = item.h / 2;
    group.add(lines);
  }
  return tag(group, { type: "furniture", id: item.id });
}

function windowFinish(){
  const night=lightMode==='night';
  return mat(night?0xd69354:0x447189,{
    envMap:details?.reflections||null,envMapIntensity:night?.42:1.35,
    emissive:night?0xffa549:0,emissiveIntensity:1.35,metalness:.66,
    transparent:true,opacity:night?.8:showExterior?.74:.37,roughness:.078,depthWrite:false
  })
}
function wallGroup(wall, base, exporting = false) {
  const group = new THREE.Group();
  group.position.set(wall.x1, 0, wall.z1);
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const len = Math.hypot(dx, dz) || 1;
  group.rotation.y = yawForLocalXAlong(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const spans = [];
  const holes = [];
  const openings = (wall.openings || []).slice().sort((a, b) => a.t - b.t);
  let cursor = 0;
  for (const opening of openings) {
    const center = opening.t * len;
    const a = center - opening.width / 2;
    const b = center + opening.width / 2;
    const sill = opening.kind === "door" ? 0 : windowSpec(opening.windowType)[2];
    const top = opening.kind === "door" ? DOOR_H : windowSpec(opening.windowType)[3];
    if (a - cursor > 0.02) spans.push([cursor, a, 0, WALL_H]);
    if (sill > 0.02) spans.push([a, b, 0, sill]);
    if (WALL_H - top > 0.02) spans.push([a, b, top, WALL_H]);
    holes.push({ opening, a, b, sill, top });
    cursor = Math.max(cursor, b);
  }
  if (len - cursor > 0.02) spans.push([cursor, len, 0, WALL_H]);
  const style = archiveLayouts.find(model => model.id === state.archive);
  const wood = mat(style?.siding || 0xeec49a, { map:details?.timber||null,bumpMap:details?.timber||null,bumpScale:.016,roughness:.83 });
  for (const [a, b, y0, y1] of spans) {
    const mesh = addBox(group, b - a, y1 - y0, WALL_T, (a + b) / 2, base + (y0 + y1) / 2, 0, wood.clone());
    if(y0===0) addBox(group,b-a,.14,WALL_T+.026,(a+b)/2,base+.128,0,mat(base?style?.siding||0xd6b294:0x554e48)).userData.trim=true;
    mesh.userData.cutaway = true;
    if(wall.front||wall.back){
      const faces=Array(6).fill(mesh.material);
      if(wall.front)faces[4]=surface(wall.front);
      if(wall.back)faces[5]=surface(wall.back);
      mesh.material=faces;
    }

    const uv = mesh.geometry.attributes.uv;
    for (let i=0;i<uv.count;i++) {
      uv.setXY(i, ((i>=16&&i<20?a:i>=20?-b:0)+uv.getX(i)*(b-a))/2.5, (y0 + uv.getY(i)*(y1-y0))/2.1);
    }
  }
  for (const hole of holes) {
    const hinge = new THREE.Group();
    hinge.position.set(hole.a, 0, 0);
    if (hole.opening.kind === "door") {
      const door = addBox(hinge, hole.opening.width * 0.92, DOOR_H, 0.05, hole.opening.width * 0.46, base + DOOR_H / 2, 0, mat(0x563f36,{map:details?.timber||null}));
      const brass = mat(0xbb8960,{roughness:.38,metalness:.5});
      addBox(hinge,.13,.028,.055,hole.opening.width*.74,base+1.04,.043,brass);
      addBox(hinge,.026,.028,.055,hole.opening.width*.8,base+1.04,-.043,brass);
      hinge.rotation.y = -0.55;
    } else {
      const width = hole.opening.width;
      const height = hole.top - hole.sill;
      const bottom = base + hole.sill;
      const [,,,,dl,dr,n,rail,finish]=windowSpec(hole.opening.windowType);
      const frame=mat(finish==='dark'?0x262933:0xf6f4ea,{roughness:.43});
      const h=x=>height-dl+(dl-dr)*x/width;
      const pane=new THREE.Shape();
      pane.moveTo(0,0);pane.lineTo(width,0);pane.lineTo(width,h(width));pane.lineTo(0,h(0));pane.closePath();
      const glass=new THREE.Mesh(new THREE.ExtrudeGeometry(pane,{depth:.016,bevelEnabled:false}),
        windowFinish());
      glass.position.set(0,bottom,-.008);hinge.add(glass);
      if(dl||dr){
        const cap=new THREE.Shape();
        cap.moveTo(0,height);cap.lineTo(width,height);cap.lineTo(dl?0:width,height-dl-dr);cap.closePath();
        const infill=new THREE.Mesh(new THREE.ExtrudeGeometry(cap,{depth:WALL_T,bevelEnabled:false}),wood.clone());
        infill.position.set(hole.a,bottom,-WALL_T/2);infill.castShadow=true;group.add(infill);
      }
      for(let j=0;j<=n;j++){
        const x=.032+(width-.064)*j/n;
        addBox(hinge,.065,h(x),.135,x,bottom+h(x)/2,0,frame);
      }
      if(!adjoining(wall,hole.opening.t,hole.opening.windowType,state.floors[Math.round(base/FLOOR_RISE)-1],.01))addBox(hinge,width,.069,.14,width/2,bottom+.034,0,frame);
      addBox(hinge,Math.hypot(width,dl-dr),.069,.14,width/2,bottom+h(width/2)-.032,0,frame).rotation.z=Math.atan2(dl-dr,width);
      if(rail)addBox(hinge,rail<1?width/2:width,.048,.09,rail<1?width/4:width/2,bottom+(rail<1?height*rail:rail),0,frame);
      if(finish==='trim'){
        const trim=mat(0x303137);
        for(const x of [hole.a-.04,hole.b+.04])addBox(group,.08,height+.16,.21,x,bottom+height/2,0,trim);
        for(const y of [bottom-.04,bottom+height+.04])addBox(group,width,.08,.21,hole.a+width/2,y,0,trim);
      }
      if(hole.sill>0)addBox(group,width+.11,.046,.29,hole.a+width/2,bottom-.025,0,frame);
    }
    hinge.userData.opening=hole.opening;
    hinge.rotation.y=(hingeState.get(hole.opening.id)??(hole.opening.kind==="door"))?-1.18:0;
    group.add(hinge);
    tag(hinge, { type: "opening", id: hole.opening.id, wallId: wall.id });
  }
  if(!exporting)for(const part of group.children){
    if(!part.userData.trim)wallMeshes.push(part);
  }
  tag(group, { type: "wall", id: wall.id, ux, uz });
  wood.dispose();
  if (!exporting && selected && view!==0 && !showExterior && selected.type === "wall" && selected.id === wall.id) {
    const line = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(len, WALL_H, WALL_T + 0.02)),
      new THREE.LineBasicMaterial({ color: 0xe23e8c })
    );
    line.position.set(len / 2, base + WALL_H / 2, 0);
    group.add(line);
  }
  return group;
}

function highestFloor() {
  for (let i = state.floors.length - 1; i >= 0; i--) {
    if (state.floors[i].walls.length) return i;
  }
  return 0;
}

function boundsOf(walls) {
  if (!walls.length) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const wall of walls) {
    minX = Math.min(minX, wall.x1, wall.x2);
    maxX = Math.max(maxX, wall.x1, wall.x2);
    minZ = Math.min(minZ, wall.z1, wall.z2);
    maxZ = Math.max(maxZ, wall.z1, wall.z2);
  }
  return { minX, maxX, minZ, maxZ };
}

function addRoof(parent, bounds, y) {
  const style=archiveLayouts.find(m=>m.id===state.archive);
  const roof=new THREE.Group();
  const w=bounds.maxX-bounds.minX, d=bounds.maxZ-bounds.minZ;
  const hip=state.roof==="hip", flatTop=state.roof==="flat", shed=state.roof==="shed";
  const rotate=!shed&&d>w;
  roof.position.set((bounds.minX+bounds.maxX)/2,y,(bounds.minZ+bounds.maxZ)/2);
  if(rotate)roof.rotation.y=Math.PI/2;
  parent.add(roof);
  const over=flatTop ? .25:.48, a=(rotate?d:w)/2+over, b=(rotate?w:d)/2+over;
  const rise=flatTop?0:Math.min(shed?2:3.35,b*(shed ? .43:.64));
  const metal=new THREE.Color(style?.roof||0x404759);
  const finishes=[
    mat(metal,{map:details?.steel||null,bumpMap:details?.steel||null,bumpScale:.012,envMap:details?.reflections||null,envMapIntensity:.86,roughness:.32,metalness:.63}),
    mat(metal.clone().multiplyScalar(.54),{roughness:.46,metalness:.22}),
    mat(metal.clone().multiplyScalar(1.42),{envMap:details?.reflections||null,roughness:.27,metalness:.62}),
    mat(0xb68157),mat(style?.siding||0xe7b983),mat(0x282531)
  ];
  // Batch the folded sheets and trim by finish, even on a large footprint.
  const batches=finishes.map(()=>[]);
  const V=(x,h,z)=>new THREE.Vector3(x,h,z);
  function face(i,...points){
    for(let n=2;n<points.length;n++){
      for(const p of [points[0],points[n-1],points[n]])batches[i].push(p.x,p.y,p.z);
    }
  }
  function beam(i,p,q,width,height){
    if(p.distanceToSquared(q)<1e-7)return;
    const v=q.clone().sub(p).normalize();
    const side=V(-v.z,0,v.x).normalize();
    const up=side.clone().cross(v).multiplyScalar(height/2);
    side.multiplyScalar(width/2);
    const ring=pt=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([s,t])=>pt.clone().addScaledVector(side,s).addScaledVector(up,t));
    const l=ring(p),r=ring(q);
    face(i,...l);face(i,...[...r].reverse());
    for(let k=0;k<4;k++){const j=(k+1)%4;face(i,l[k],r[k],r[j],l[j])}
  }
  const shift=(p,h)=>p.clone().add(V(0,h,0));
  const top=.16;
  // Each pitch spans a lower and upper edge. Clip standing seams at the hips.
  function pitch(p,q,r,s){
    face(0,p,q,r);if(r.distanceToSquared(s)>1e-8)face(0,p,r,s);
    face(3,shift(p,-top),shift(q,-top),shift(r,-top));
    if(r.distanceToSquared(s)>1e-8)face(3,shift(p,-top),shift(r,-top),shift(s,-top));
    for(const [u,v] of [[p,q],[q,r],[s,p],[r,s]]){
      if(u.distanceToSquared(v)<1e-8)continue;
      face(1,u,v,shift(v,-top),shift(u,-top));
      beam(2,u,v,.061,.046);
    }
    const len=p.distanceTo(q),inset=(len-r.distanceTo(s))/2;
    const count=Math.max(2,Math.round(len/.47));
    for(let k=1;k<count;k++){
      const x=len*k/count;
      const from=p.clone().lerp(q,k/count);
      const end=from.clone().add(s.clone().sub(p).add(r.clone().sub(q)).multiplyScalar(.5));
      if(inset>.001)end.lerp(from,1-Math.min(1,x/inset,(len-x)/inset));
      beam(1,from,end,.038,.061);
      beam(2,shift(from,.032),shift(end,.032),.022,.02);
    }
    beam(5,shift(p,-.115),shift(q,-.115),.119,.085);
  }
  const A=V(-a,top,-b),B=V(a,top,-b),C=V(a,top,b),D=V(-a,top,b);
  const span=hip?a-b:a;
  const L=V(-span,top+rise,0),R=V(span,top+rise,0);
  if(flatTop||shed){
    const E=shift(A,rise),F=shift(B,rise);
    pitch(D,C,F,E);
    for(const [p,q] of [[D,C],[C,F],[F,E],[E,D]])beam(1,shift(p,.025),shift(q,.025),.12,flatTop ? .22:.09);
    if(shed){
      const h=rise*(1-over/(2*b)),lo=rise-h;
      for(const x of [over-a,a-over])face(4,V(x,0,over-b),V(x,h,over-b),V(x,lo,b-over),V(x,0,b-over));
      for(const [z,t] of [[over-b,h],[b-over,lo]])face(4,V(over-a,0,z),V(a-over,0,z),V(a-over,t,z),V(over-a,t,z));
    }
  }else{
    pitch(A,B,R,L);pitch(C,D,L,R);
    if(hip){
      pitch(D,A,L,L);pitch(B,C,R,R);
      for(const [p,q] of [[A,L],[D,L],[B,R],[C,R]])beam(2,shift(p,.035),shift(q,.035),.17,.09);
      const h=rise*over/b;
      addBox(roof,2*(a-over),h,2*(b-over),0,h/2,0,finishes[4]);
    }else{
      const z=b-over,h=rise*over/b;
      for(const sign of [-1,1]){
        const x=sign*(a-over);
        face(4,V(x,0,-z),V(x,h,-z),V(x,rise,0),V(x,h,z),V(x,0,z));
        for(let i=.12;i<rise;i+=.165){
          const t=Math.min(z,b*(1-i/rise));
          beam(3,V(x,i,-t),V(x,i,t),.022,.018);
        }
        for(const t of [-b,b])beam(1,V(sign*a,.09,t),V(sign*a,rise+.09,0),.11,.19);
      }
      for(const t of [-z,z])face(4,V(over-a,0,t),V(a-over,0,t),V(a-over,h,t),V(over-a,h,t));
    }
    beam(1,shift(L,.022),shift(R,.022),.28,.09);
    beam(2,shift(L,.074),shift(R,.074),.18,.045);
  }
  batches.forEach((coords,i)=>{
    if(!coords.length)return;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    if(i===0){
      const uv=[];
      for(let j=0;j<coords.length;j+=9){
        const along=Math.abs(coords[j]-coords[j+3])>=Math.abs(coords[j+2]-coords[j+5]);
        for(let k=j;k<j+9;k+=3)uv.push(coords[k+(along?0:2)]/1.88,coords[k+(along?2:0)]/2.5);
      }
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    }
    geometry.computeVertexNormals();
    finishes[i].side=THREE.DoubleSide;
    const mesh=new THREE.Mesh(geometry,finishes[i]);
    mesh.castShadow=mesh.receiveShadow=true;
    roof.add(mesh);
  });
}

function addGrid() {
  const y = state.floorIndex * FLOOR_RISE + 0.03;
  const points = [];
  for (let x = -HALF_W; x <= HALF_W + 0.001; x += 0.5) points.push(x, y, -HALF_D, x, y, HALF_D);
  for (let z = -HALF_D; z <= HALF_D + 0.001; z += 0.5) points.push(-HALF_W, y, z, HALF_W, y, z);
  const grid = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)),
    new THREE.LineBasicMaterial({ color: 0x96b6ab })
  );
  world.add(grid);
  const border = [
    -HALF_W, y + 0.01, -HALF_D, HALF_W, y + 0.01, -HALF_D,
    HALF_W, y + 0.01, -HALF_D, HALF_W, y + 0.01, HALF_D,
    HALF_W, y + 0.01, HALF_D, -HALF_W, y + 0.01, HALF_D,
    -HALF_W, y + 0.01, HALF_D, -HALF_W, y + 0.01, -HALF_D,
  ];
  world.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(border, 3)),
    new THREE.LineBasicMaterial({ color: 0xe23e8c })
  ));
}

function galleryVoid(level){
 if(level!==state.floors[1]||!['dk15','m0825-chalet'].includes(state.archive))return null;
 const {maxZ}=boundsOf(level.walls)||{},edges=[];
 for(const w of state.floors[0].walls){
  if(Math.abs(w.z1-maxZ)>.01||Math.abs(w.z2-maxZ)>.01)continue;
  for(const o of w.openings){
   if(!o.windowType?.startsWith('base'))continue;
   const mate=adjoining(w,o.t,o.windowType,level,.01);
   if(mate)edges.push(mate.x-o.width/2,mate.x+o.width/2)
  }
 }
 return edges.length?[Math.min(...edges)-.1,maxZ-2.3,Math.max(...edges)+.1,maxZ]:null
}
function usableRooms(level){
 const rooms=findRooms(level.walls),hole=galleryVoid(level);
 if(hole){
  const [x,z,r,b]=hole;
  for(const room of rooms){
   const width=Math.max(0,Math.min(room.maxX,r)-Math.max(room.minX,x));
   const depth=Math.max(0,Math.min(room.maxZ,b)-Math.max(room.minZ,z));
   room.area=Math.max(0,Math.round((room.area-width*depth)*10)/10)
  }
 }
 return rooms
}
function overVoid(item){
 const hole=galleryVoid(floor());if(!hole)return false;
 const [a,b,c,d]=hole,cos=Math.abs(Math.cos(item.yaw)),sin=Math.abs(Math.sin(item.yaw));
 const w=(item.w*cos+item.d*sin)/2,h=(item.d*cos+item.w*sin)/2;
 return item.x+w>a&&item.x-w<c&&item.z+h>b&&item.z-h<d
}
function addFloorSlab(parent, bounds, base, below, exporting) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const surfaces = [];
  // The structural deck fills the interval between the lower wall and the
  // upper floor datum. Reuse the floor cutout so stairs stay unobstructed.
  const thickness=FLOOR_RISE-WALL_H;
  const edge=WALL_T/2;
  const siding=archiveLayouts.find(model=>model.id===state.archive)?.siding || 0xeec49a;
  const slabMaterial=base>0 ? mat(siding,{map:details?.timber||null}) : null;
  const stair = below?.furniture.find(item => item.kind === "stairs");
  if (stair) {
    const c = Math.abs(Math.cos(stair.yaw)), s = Math.abs(Math.sin(stair.yaw));
    const halfW = (stair.w*c + stair.d*s)/2;
    const halfD = (stair.d*c + stair.w*s)/2;
    const left = Math.max(minX,stair.x-halfW), right = Math.min(maxX,stair.x+halfW);
    const front = Math.max(minZ,stair.z-halfD), back = Math.min(maxZ,stair.z+halfD);
    if (right > left && back > front) {
      surfaces.push([minX,left,minZ,maxZ],[right,maxX,minZ,maxZ],[left,right,minZ,front],[left,right,back,maxZ]);
    }
  }
  if (!surfaces.length) surfaces.push([minX,maxX,minZ,maxZ]);
  // Cut the deck at aligned glazing, preserving the stair cut and the original footprint.
  const upper=state.floors[Math.round(base/FLOOR_RISE)];
  const bays=[];
  for(const wall of below?.walls||[])for(const o of wall.openings){
   if(!o.windowType?.startsWith('base'))continue;
   const joint=adjoining(wall,o.t,o.windowType,upper,.01);if(!joint)continue;
   const {x,z}=joint,horizontal=Math.abs(wall.z2-wall.z1)<.001;
   if(!horizontal&&Math.abs(wall.x2-wall.x1)>.001)continue;
   const w=o.width;
   const frame=new THREE.Group();parent.add(frame);if(!exporting)wallMeshes.push(frame);frame.position.set(x,base-thickness/2,z);
   frame.rotation.y=yawForLocalXAlong(wall.x2-wall.x1,wall.z2-wall.z1);
   const trim=mat(o.windowType==='baseBlack'?0x272831:0xf7f5ee);
   addBox(frame,w,thickness,.018,0,0,0,windowFinish());
   for(const u of [-1,1])addBox(frame,.065,thickness,.135,u*(w/2-.032),0,0,trim);
   if(o.windowType==='baseGlass')addBox(frame,.065,thickness,.135,0,0,0,trim);
   const hx=horizontal?w/2:.14,hz=horizontal?.14:w/2;
   bays.push([x-hx,x+hx,z-hz,z+hz]);
  }
  const gallery=galleryVoid(upper);
  if(gallery){
    const [a,z,b]=gallery;
    bays.push([a,b,z,maxZ+.2]);
    for(const [x1,z1,x2,z2] of [[a,z,b,z],[a,z,a,maxZ],[b,z,b,maxZ]]){
      const n=Math.ceil(Math.hypot(x2-x1,z2-z1)/.19),rail=mat(0x593a28);
      for(let i=0;i<=n;i++)addBox(parent,.042,1,.042,x1+(x2-x1)*i/n,base+.55,z1+(z2-z1)*i/n,rail);
      addBox(parent,Math.abs(x2-x1)+.085,.07,Math.abs(z2-z1)+.085,(x1+x2)/2,base+1.06,(z1+z2)/2,rail)
    }
  }
  for(const [a,b,c,d] of bays){
   const pieces=surfaces.splice(0);
   for(const [l,r,f,k] of pieces){
    const u=Math.max(a,l),v=Math.min(b,r),m=Math.max(c,f),n=Math.min(d,k);
    if(u>=v||m>=n)surfaces.push([l,r,f,k]);
    else surfaces.push([l,u,f,k],[v,r,f,k],[u,v,f,m],[u,v,n,k])
   }
  }
  for (const [x0,x1,z0,z1] of surfaces) {
    if (x1<=x0 || z1<=z0) continue;
    if (slabMaterial) {
      const left=x0===minX ? x0-edge : x0, right=x1===maxX ? x1+edge : x1;
      const front=z0===minZ ? z0-edge : z0, back=z1===maxZ ? z1+edge : z1;
      const slab=addBox(parent,right-left,thickness,back-front,
        (left+right)/2,base-thickness/2,(front+back)/2,slabMaterial);
      slab.name="FloorSlab";
      const uv=slab.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++){
        const side=i<8;
        uv.setXY(i,uv.getX(i)*(side?back-front:right-left)/2.5,
          uv.getY(i)*(i>=8&&i<16?back-front:thickness)/2.1);
      }
    }
    const steps = Math.ceil((z1-z0)/.21);
    for (let i=0;i<steps;i++) {
      const dz = (z1-z0)/steps;
      const colors = [0xe3bc96,0xeac6a1,0xe5bd92,0xeac39d,0xe7c39e];
      const plank = addBox(parent,x1-x0,.08,dz-.006,(x0+x1)/2,base+.035,z0+dz*(i+.5),mat(colors[(i*7)%colors.length], {map:details?.timber || null}));
      plank.castShadow = false;
    }
  }
}

function rebuild() {
  resetPaint();
  const shown=draft;
  if(shown)clearGhost();
  retainModels(state.floors.flatMap(level=>level.furniture),CATALOG);
  disposeObject(world);
  world.clear();
  wallMeshes.length = 0;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), mat(palette?.ground || 0xe6dfee, {map:details?.grass || null}));
  ground.rotation.x = -Math.PI / 2;
  ground.material.side = THREE.DoubleSide;
  world.add(ground);
  ground.receiveShadow = true;
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(LOT_W, LOT_D), mat(showExterior ? (palette?.ground || 0xc4ded2) : 0xc4ded2,{map:showExterior?details?.lawn||null:null,roughness:1}));
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = 0.02;
  deck.material.side = THREE.DoubleSide;
  deck.receiveShadow = true;
  world.add(deck);
  if (!showExterior) addGrid();
  if(showExterior&&details){
    // The lawn and ground share the same coordinates at the lot boundary.
    const pad=boundsOf(state.floors[0].walls);
    if(pad){
      const w=pad.maxX-pad.minX,d=pad.maxZ-pad.minZ;
      const occlusion=new THREE.Mesh(new THREE.PlaneGeometry(w+1.7,d+1.7),new THREE.MeshBasicMaterial({map:details.shade,transparent:true,depthWrite:false,opacity:.74}));
      occlusion.rotation.x=-Math.PI/2;occlusion.position.set((pad.minX+pad.maxX)/2,.027,(pad.minZ+pad.maxZ)/2);world.add(occlusion)
    }
  }
  addStructure(world);
  world.updateMatrixWorld(true);
  pickRoot = world;life?.sync();
  if(shown && cursor && !life?.active && !itemDrag)hoverAt(cursor);
}

let contactMap;
function contact(item,base){
  if(!contactMap){
    const c=document.createElement("canvas");c.width=c.height=96;
    const ctx=c.getContext("2d"),gradient=ctx.createRadialGradient(48,48,0,48,48,48);
    gradient.addColorStop(0,"#44211377");gradient.addColorStop(.6,"#44211344");gradient.addColorStop(1,"#44211300");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);contactMap=new THREE.CanvasTexture(c);
  }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(item.w*1.5+.24,item.d*1.5+.24),
    new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.rotation.order="YXZ";mesh.rotation.x=-Math.PI/2;mesh.rotation.y=item.yaw;
  mesh.position.set(item.x,base+.079,item.z);mesh.raycast=()=>{};return mesh;
}
function addStructure(root, exporting = false) {
  const top = highestFloor();
  const visibleTop = showExterior || exporting ? top : state.floorIndex;
  for (let index = 0; index <= visibleTop; index++) {
    const level = state.floors[index];
    const base = index * FLOOR_RISE;
    const storey = new THREE.Group();
    storey.userData.level=index;
    storey.name = "Floor_" + (index+1);
    const bounds = boundsOf(level.walls);
    if (bounds) addFloorSlab(storey, bounds, base, state.floors[index-1],exporting);
    for (const wall of level.walls) {
      const object = wallGroup(wall, base, exporting);
      object.name = "Wall_" + wall.id;
      storey.add(object);
    }
    for (const item of level.furniture) {
      const object = furnitureGroup(item, base, exporting);
      object.name = item.kind + "_" + item.id;
      storey.add(object);
      if (!exporting && bounds && item.kind!=="terrace") storey.add(contact(item,base));
    }
    if (index === top && bounds && (exporting ? state.roof !== "none" : showExterior)) {
      const roofRoot=new THREE.Group();
      roofRoot.userData.roof=true;
      addRoof(roofRoot, bounds, base + WALL_H);
      storey.add(roofRoot);
    }
    root.add(storey);
  }
}

async function exportScene(button) {
  if (!state.floors.some(level => level.walls.length || level.furniture.length)) {
    setStatus("Поставьте стену или предмет перед экспортом.");
    return;
  }
  const root = new THREE.Group();
  root.name = state.archive || "Siren_House";
  button.disabled = true;
  setStatus("Собирается файл 3D-модели…");
  try {
    addStructure(root,true);
    const data = await new GLTFExporter().parseAsync(root,{binary:true,maxTextureSize:1024});
    const url = URL.createObjectURL(new Blob([data],{type:"model/gltf-binary"}));
    const link = document.createElement("a");
    link.href=url;
    link.download=root.name+".glb";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setStatus("Модель GLB скачана. Для редактирования в «Сирени» сохраните также эскиз JSON.");
  } catch (error) {
    console.warn("GLB export",error);
    setStatus("Не удалось собрать GLB. Эскиз можно сохранить в JSON.");
  } finally {
    button.disabled = false;
    disposeObject(root);
  }
}

const camPoint = new THREE.Vector3();
const midPoint = new THREE.Vector3();
const toTarget = new THREE.Vector3();

function applyCutaway() {
  camPoint.copy(camera.position).sub(controls.target);
  camPoint.y=0;
  for(const part of wallMeshes){
    if(view!==1){part.visible=view!==0;continue}
    part.getWorldPosition(midPoint);
    toTarget.copy(midPoint).sub(controls.target);
    part.visible=camPoint.dot(toTarget)<=.4;
  }
}

function changeView(next,save=true){
  view=next;
  showExterior=view===3;
  if(save&&!life?.active)try { localStorage.setItem(VIEW_KEY,String(view)); } catch {}
  rebuild();
  refreshChrome();
  setStatus(views[view][0]+(showExterior&&state.roof==="none"?" · предпросмотр двускатной крыши":""));
}

function planPoint(x, z) {
  const pad = 18;
  return {
    x: pad + ((x + HALF_W) / LOT_W) * (plan.width - pad * 2),
    y: pad + ((z + HALF_D) / LOT_D) * (plan.height - pad * 2),
  };
}

function drawPlan() {
  const ctx = planCtx;
  ctx.clearRect(0, 0, plan.width, plan.height);
  ctx.fillStyle = "#fff8fd";
  ctx.fillRect(0, 0, plan.width, plan.height);
  ctx.strokeStyle = "#e7c4ef";
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 18, plan.width - 36, plan.height - 36);
  ctx.font = "22px Manrope, sans-serif";
  ctx.fillStyle = "#3a1458";
  ctx.fillText("Этаж " + (state.floorIndex + 1), 28, 48);
  const level = floor();
  for (const item of level.furniture) {
    const corners = [[item.w / 2, item.d / 2], [item.w / 2, -item.d / 2], [-item.w / 2, -item.d / 2], [-item.w / 2, item.d / 2]];
    ctx.beginPath();
    corners.forEach(([lx, lz], index) => {
      const world = localToWorld(item.yaw, lx, lz);
      const p = planPoint(item.x + world.x, item.z + world.z);
      if (index === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = item.kind === "wardrobe" ? "#e7c48a" : "#ffc2e4";
    ctx.fill();
  }
  ctx.lineWidth = 6;
  ctx.lineCap = "square";
  ctx.strokeStyle = "#3a1458";
  for (const wall of level.walls) {
    const len = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1) || 1;
    const gaps = (wall.openings || []).map((opening) => ({
      a: opening.t - (opening.width / 2) / len,
      b: opening.t + (opening.width / 2) / len,
      opening,
    })).sort((a, b) => a.a - b.a);
    let cursor = 0;
    const drawSpan = (t0, t1) => {
      if (t1 - t0 < 0.01) return;
      const a = planPoint(wall.x1 + (wall.x2 - wall.x1) * t0, wall.z1 + (wall.z2 - wall.z1) * t0);
      const b = planPoint(wall.x1 + (wall.x2 - wall.x1) * t1, wall.z1 + (wall.z2 - wall.z1) * t1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    for (const gap of gaps) {
      drawSpan(cursor, gap.a);
      if (gap.opening.kind === "door") {
        const dx = (wall.x2 - wall.x1) / len;
        const dz = (wall.z2 - wall.z1) / len;
        const hx = wall.x1 + dx * gap.a * len;
        const hz = wall.z1 + dz * gap.a * len;
        ctx.beginPath();
        ctx.strokeStyle = "#e23e8c";
        ctx.lineWidth = 2;
        for (let i = 0; i <= 8; i++) {
          const angle = (i / 8) * (Math.PI / 2);
          const rx = dx * Math.cos(angle) - dz * Math.sin(angle);
          const rz = dx * Math.sin(angle) + dz * Math.cos(angle);
          const p = planPoint(hx + rx * gap.opening.width, hz + rz * gap.opening.width);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.strokeStyle = "#3a1458";
        ctx.lineWidth = 6;
      }
      cursor = gap.b;
    }
    drawSpan(cursor, 1);
  }
  const rooms = usableRooms(level);
  ctx.fillStyle = "#3a1458";
  ctx.font = "20px Manrope, sans-serif";
  for (const room of rooms) {
    const p = planPoint(room.cx, room.cz);
    const name = state.names[roomKey(state.floorIndex, room)] || "Комната";
    ctx.fillText(name + " " + room.area.toFixed(1) + " м²", p.x - 40, p.y);
  }
  if (measure.length === 2) {
    const a = planPoint(measure[0].x, measure[0].z);
    const b = planPoint(measure[1].x, measure[1].z);
    ctx.strokeStyle = "#e23e8c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  updateMeasureLine();
}

function updateMeasureLine() {
  if (measure.length < 2) {
    measureLine.visible = false;
    return;
  }
  const y = state.floorIndex * FLOOR_RISE + 0.14;
  measureLine.geometry.setFromPoints([
    new THREE.Vector3(measure[0].x, y, measure[0].z),
    new THREE.Vector3(measure[1].x, y, measure[1].z),
  ]);
  measureLine.visible = true;
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === "class") node.className = value;
    else if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  for (const child of children || []) node.append(child && child.nodeType ? child : document.createTextNode(String(child)));
  return node;
}

function renderInspector() {
  inspector.replaceChildren();
  const level = floor();
  const rooms = usableRooms(level);
  const roomBox = el("section", {}, [el("h2", {}, ["Комнаты"])]);
  if (!rooms.length) roomBox.append(el("p", { class: "note" }, ["Замкнутый контур появится, когда стены закроют комнату."]));
  for (const room of rooms) {
    const key = roomKey(state.floorIndex, room);
    const input = el("input", { type: "text", maxlength: "40", value: state.names[key] || "" });
    input.addEventListener("change", () => {
      remember();
      const name = input.value.trim().slice(0, 40);
      if (name) state.names[key] = name;
      else delete state.names[key];
      persist();
      drawPlan();
    });
    roomBox.append(el("label", {}, [room.area.toFixed(1) + " м²", input]));
  }
  inspector.append(roomBox);

  const item = level.furniture.find((entry) => selected && selected.type === "furniture" && entry.id === selected.id);
  const wall = level.walls.find((entry) => selected && selected.type === "wall" && entry.id === selected.id);
  if (item) {
    const box = el("section", {class:"item-editor"}, [el("h2", {}, [(CATALOG[item.kind] && CATALOG[item.kind].name) || "Предмет"])]);
    const number = (label, value, min, max, step, apply) => {
      const input = el("input", { type: "number", min, max, step, value });
      input.addEventListener("change", () => {
        if (!input.validity.valid || !input.value.trim()) { input.value = value; return; }
        remember();
        apply(Number(input.value));
        publish();
      });
      box.append(el("label", {}, [label, input]));
    };
    number("Ширина, см", Math.round(item.w * 100), 20, 600, 1, (cm) => { item.w = cm / 100; });
    number("Глубина, см", Math.round(item.d * 100), 20, 600, 1, (cm) => { item.d = cm / 100; });
    number("Высота, см", Math.round(item.h * 100), 20, 320, 1, (cm) => { item.h = cm / 100; });
    if (item.kind === "wardrobe") {
      number("Полки", item.shelves, 0, 12, 1, (count) => { item.shelves = count; });
      number("Двери", item.doors, 0, 4, 1, (count) => { item.doors = count; });
      const table = el("table", { class: "cut" }, [el("tr", {}, [el("th", {}, ["Доска"]), el("th", {}, ["мм"]), el("th", {}, ["шт"])])]);
      for (const row of wardrobeCut(item.w * 100, item.d * 100, item.h * 100, item.shelves, item.doors)) {
        table.append(el("tr", {}, [
          el("td", {}, [row.name]),
          el("td", {}, [Math.round(row.w * 10) + "×" + Math.round(row.h * 10)]),
          el("td", {}, [String(row.n)]),
        ]));
      }
      box.append(el("p", { class: "note" }, ["Эскиз раскроя в миллиметрах. Это не карта для цеха."]));
      box.append(table);
    }
    const toWall = el("button", { type: "button" }, ["Придвинуть к стене"]);
    toWall.addEventListener("click", () => {
      remember();
      const snapped = snapFurniture({ ...item, snap: true }, level.walls);
      item.x = snapped.x;
      item.z = snapped.z;
      item.yaw = snapped.yaw;
      publish();
    });
    const remove = el("button", { type: "button" }, ["Убрать предмет"]);
    remove.insertAdjacentHTML("afterbegin",symbols.trash);
    remove.addEventListener("click", () => deletePick({ type: "furniture", id: item.id }));
    const turn = el("button", {type:"button"}, ["Повернуть"]);
    turn.insertAdjacentHTML("afterbegin",symbols.rotate);
    turn.addEventListener("click", () => {
      remember();
      item.yaw = (item.yaw + Math.PI/2) % (2*Math.PI);
      publish();
    });
    toWall.insertAdjacentHTML("afterbegin",symbols.wardrobe);
    const replace = el("button", { type:"button" }, ["Заменить из каталога"]);
    replace.addEventListener("click", () => library.open(item.kind, (kind) => {
      const spec = CATALOG[kind];
      remember();
      Object.assign(item,{kind,w:spec.w,d:spec.d,h:spec.h,snap:Boolean(spec.snap),shelves:spec.shelves||0,doors:spec.doors||0});
      publish();
      setStatus("Предмет заменён: " + spec.name + ".");
    }));
    box.append(el("div", { class: "row" }, [turn,toWall,replace,remove]));
    inspector.append(box);
  } else if (wall) {
    const len = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
    const box = el("section", {}, [
      el("h2", {}, ["Стена"]),
      el("p", { class: "note" }, [len.toFixed(2) + " м, проёмов: " + wall.openings.length]),
    ]);
    const remove = el("button", { type: "button" }, ["Убрать стену"]);
    remove.insertAdjacentHTML("afterbegin",symbols.trash);
    remove.addEventListener("click", () => deletePick({ type: "wall", id: wall.id }));
    box.append(remove);
    inspector.append(box);
  }
}

function showPreview(a, b) {
  if(flat) flatPreview=[a,b];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) {
    preview.visible = false;
    return;
  }
  preview.visible = true;
  preview.scale.set(len, 1, 1);
  preview.position.set((a.x + b.x) / 2, state.floorIndex * FLOOR_RISE + WALL_H / 2, (a.z + b.z) / 2);
  preview.rotation.y = yawForLocalXAlong(dx, dz);
}

// Drafts are scene siblings of world, never part of picking, history or export.
let phantom=null, draft=null, cursor=null, turn=null, wallAngle=null;
function clearGhost(){
  draft=null;
  if(!phantom)return;
  scene.remove(phantom);
  phantom.traverse(m=>{
    if(!m.userData.libraryShared)m.geometry?.dispose();
    if(m.material)for(const material of [].concat(m.material))material.dispose();
  });
  phantom=null;
}
function ghostAt(item,opening=false){
  draft=item;
  if(flat)return;
  const ghostKey=item.kind+(item.windowType||"");
  if(phantom?.name!==ghostKey){
    clearGhost();draft=item;
    if(opening){
      phantom=new THREE.Group();
      const h=item.h,w=item.w;
      const [,,,,l,r,n]=item.windowType?windowSpec(item.windowType):[0,0,0,0,0,0,1];
      const shape=new THREE.Shape();
      shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(w/2,h-r);shape.lineTo(-w/2,h-l);shape.closePath();
      phantom.add(new THREE.Mesh(new THREE.ShapeGeometry(shape),mat(0x76d6ee,{side:THREE.DoubleSide})));
      for(let j=0;j<=n;j++){
        const high=h-l+(l-r)*j/n;
        addBox(phantom,.055,high,WALL_T+.09,w*(j/n-.5),high/2,0,mat(0xfff4da));
      }
      addBox(phantom,w,.055,WALL_T+.09,0,0,0,mat(0xfff4da));
      addBox(phantom,Math.hypot(w,l-r),.055,WALL_T+.09,0,h-(l+r)/2,0,mat(0xfff4da)).rotation.z=Math.atan2(l-r,w);
    }else phantom=furnitureGroup(item,0,true);
    phantom.name=ghostKey;
    phantom.traverse(m=>{
      m.castShadow=false;m.receiveShadow=false;
      if(!m.material)return;
      const fade=original=>{
        const v=m.userData.libraryShared?original.clone():original;
        v.transparent=true;v.opacity=.43;v.depthWrite=false;
        if(opening)v.depthTest=false;
        return v;
      };
      m.material=Array.isArray(m.material)?m.material.map(fade):fade(m.material);
      m.renderOrder=4;
    });
    scene.add(phantom);
  }
  phantom.visible=true;
  phantom.position.set(item.x,state.floorIndex*FLOOR_RISE+(item.sill||0),item.z);
  phantom.rotation.y=item.yaw;
}
function wallEnd(p,a,alt){
  if(wallAngle===null)return snapWallEnd(p,floor().walls,a,HALF_W,HALF_D,false,alt).point;
  const length=Math.round(Math.hypot(p.x-a.x,p.z-a.z)*4)/4;
  return {x:Math.max(-HALF_W,Math.min(HALF_W,a.x+Math.cos(wallAngle)*length)),
          z:Math.max(-HALF_D,Math.min(HALF_D,a.z-Math.sin(wallAngle)*length))};
}
function hoverAt(e){
  cursor=e;
  const p=groundAt(e);
  if(!p||life.active||e.shiftKey){hidePreview();return}
  if(tool==='paint'){showPaint(firstHit(e));return}
  if(tool==='wall'){
    const a=pointer?.anchor||chain||snapWallEnd(p,floor().walls,null).point;
    const angle=wallAngle??0;
    const b=chain||pointer?.anchor?wallEnd(p,a,e.altKey):{x:a.x+Math.cos(angle),z:a.z-Math.sin(angle)};
    showPreview(a,b);
  }else if(tool==='furniture'){
    if(!itemDrag&&firstHit(e)?.pick.type==='furniture'){hidePreview();return}
    ghostAt(makeItem(armed,p.x,p.z));
  }else if(tool==='door'||tool==='window'){
    const hit=firstHit(e),wall=floor().walls.find(w=>w.id===(hit?.pick.wallId||hit?.pick.id));
    const o=wall&&placePane(wall,tool,hit.point);
    if(!o){hidePreview();return}
    const dx=wall.x2-wall.x1,dz=wall.z2-wall.z1;
    ghostAt({kind:tool,windowType:o.windowType,x:wall.x1+dx*o.t,z:wall.z1+dz*o.t,w:o.width,d:WALL_T,
      sill:tool==='door'?0:windowSpec(o.windowType)[2],h:tool==='door'?DOOR_H:windowSpec(o.windowType)[3]-windowSpec(o.windowType)[2],yaw:yawForLocalXAlong(dx,dz)},true);
  }
}
function turnDraft(dir){
  const step=dir*Math.PI/2;
  if(tool==='furniture'){
    turn=Math.atan2(Math.sin((turn??draft?.yaw??0)+step),Math.cos((turn??draft?.yaw??0)+step));
    if(itemDrag&&draft)ghostAt({...draft,yaw:turn});
    else if(cursor)hoverAt(cursor);
  }else if(tool==='wall'){
    wallAngle=(wallAngle??(preview.visible?preview.rotation.y:0))+step;
    if(cursor)hoverAt(cursor);
  }else return false;
  setStatus('Z — влево · X — вправо · щелчок для установки');
  return true;
}

function hidePreview() {
  resetPaint();
  clearGhost();cursor=null;
  flatPreview=null;
  preview.visible = false;
}

function setPointer(event) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function groundAt(event) {
  if(flat){
    const rect=canvas.getBoundingClientRect(), box=planBox();
    return {x:((event.clientX-rect.left-box.left)/box.scale-18)*LOT_W/(plan.width-36)-HALF_W,
            z:((event.clientY-rect.top-box.top)/box.scale-18)*LOT_D/(plan.height-36)-HALF_D};
  }
  setPointer(event);
  raycaster.setFromCamera(ndc, camera);
  const dir = raycaster.ray.direction;
  if (Math.abs(dir.y) < 1e-6) return null;
  const y = state.floorIndex * FLOOR_RISE;
  const t = (y - raycaster.ray.origin.y) / dir.y;
  if (t < 0) return null;
  return {
    x: raycaster.ray.origin.x + dir.x * t,
    z: raycaster.ray.origin.z + dir.z * t,
  };
}

function firstHit(event) {
  if(flat) return planHit(groundAt(event));
  setPointer(event);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(pickRoot.children, true);
  for (const hit of hits) {
    let object = hit.object;
    let visible=true;
    for(let parent=object;parent;parent=parent.parent){
      if(!parent.visible){visible=false;break}
      if(parent.userData.roof)return null;
      if(parent.userData.level!==undefined && parent.userData.level!==state.floorIndex)return null;
    }
    if(!visible)continue;
    while (object && !object.userData.pick) object = object.parent;
    if (!object) continue;
    // In outline view demolition only targets furniture, even over a baseboard.
    if((tool==="delete"||sweeping) && view===0 && object.userData.pick.type!=="furniture")continue;
    const side=hit.object.userData.cutaway&&Math.abs(hit.face?.normal.z)>.99?(hit.face.normal.z>0?"front":"back"):null;
    return { pick: object.userData.pick, point: hit.point, side };
  }
  return null;
}

function tryPlaceWall(a, b) {
  const draft = { x1: a.x, z1: a.z, x2: b.x, z2: b.z, openings: [] };
  const problem = wallConflict(draft, floor().walls);
  if (problem === "short") {
    setStatus("Слишком короткая стена.");
    return false;
  }
  if (problem === "overlap") {
    setStatus("Эта стена уже стоит.");
    return false;
  }
  remember();
  const wall = { id: uid(), x1: a.x, z1: a.z, x2: b.x, z2: b.z, openings: [] };
  floor().walls.push(wall);
  selected = { type: "wall", id: wall.id };
  publish();
  setStatus("Стена " + Math.hypot(b.x - a.x, b.z - a.z).toFixed(2) + " м.");
  return true;
}

function placePane(wall,kind,point){
 const type=paneList.value,o=openingAt(wall,kind,point,type);
 if(!o||kind!=='window')return o;
 if(type.startsWith('base')||type.startsWith('crown')){
  if(Math.abs(wall.x1-wall.x2)>.001&&Math.abs(wall.z1-wall.z2)>.001)return null
 }
 const mate=adjoining(wall,o.t,type,state.floors[state.floorIndex+(type.startsWith('base')?1:-1)]);
 if(mate){
  const len=Math.hypot(wall.x2-wall.x1,wall.z2-wall.z1);
  if(wall.openings.every(q=>Math.abs(q.t-mate.t)*len>=(q.width+o.width)/2-.001))o.t=mate.t
 }
 return o
}
function tryOpening(kind, wallId, point) {
  const wall = floor().walls.find((entry) => entry.id === wallId);
  if (!wall) {
    setStatus("Щёлкните по стене.");
    return;
  }
  const type=paneList.value;
  if(kind==='window'&&/^(base|crown)/.test(type)){
    if(Math.abs(wall.x1-wall.x2)>.001&&Math.abs(wall.z1-wall.z2)>.001)return setStatus('Для стыковки панорамы выберите стену вдоль сетки.');
    if(type.startsWith('crown')&&state.floorIndex===0)return setStatus('Верхняя секция ставится на втором или третьем этаже. Сначала выберите низ.');
    if(type.startsWith('base')&&state.floorIndex===2)return setStatus('Для нижней секции нужен ещё один этаж сверху.')
  }
  const opening = placePane(wall,kind,point);
  if (!opening) {
    setStatus(kind === "door" ? "Дверь не встаёт: край стены или другой проём." : "Окно не встаёт: край стены или другой проём.");
    return;
  }
  remember();
  wall.openings.push({ id: uid(), ...opening });
  publish();
  if(opening.windowType?.startsWith('base'))return setStatus(adjoining(wall,opening.t,opening.windowType,state.floors[state.floorIndex+1],.01)?'Панорама состыкована.':'Низ панорамы готов. На следующем этаже выберите верх той же ширины.');
  if(opening.windowType?.startsWith('crown'))return setStatus(adjoining(wall,opening.t,opening.windowType,state.floors[state.floorIndex-1],.01)?'Панорама состыкована.':'Под этим окном можно поставить нижнюю секцию той же ширины.');
  setStatus(kind === "door" ? "Дверь врезана в стену." : "Окно врезано в стену.");
}

function makeItem(kind, x, z) {
  const spec = CATALOG[kind];
  if (!spec) return;
  let item = {
    id: "tmp", kind, x, z, yaw: 0,
    w: spec.w, d: spec.d, h: spec.h,
    snap: Boolean(spec.snap), shelves: spec.shelves || 0, doors: spec.doors || 0,
  };
  if (item.snap && turn===null) item = snapFurniture(item, floor().walls);
  if(turn!==null)item.yaw=turn;
  item.x = Math.max(-HALF_W + 0.3, Math.min(HALF_W - 0.3, item.x));
  item.z = Math.max(-HALF_D + 0.3, Math.min(HALF_D - 0.3, item.z));
  return item;
}
function placeItem(kind,x,z){
  const item=makeItem(kind,x,z),spec=CATALOG[kind];
  if(overVoid(item))return setStatus("Здесь второй свет. Выберите место за ограждением.");
  remember();
  item.id = uid();
  floor().furniture.push(item);
  selected = { type: "furniture", id: item.id };
  publish();
  setStatus(spec.name + " стоит на этаже.");
}

function deletePick(pick,keep=false,batch=false) {
  if (!pick) {
    setStatus("Нечего сносить.");
    return;
  }
  if(!keep)remember();
  if (pick.type === "opening") {
    const wall = floor().walls.find((entry) => entry.id === pick.wallId);
    if (wall) wall.openings = wall.openings.filter((opening) => opening.id !== pick.id);
  } else if (pick.type === "furniture") {
    floor().furniture = floor().furniture.filter((item) => item.id !== pick.id);
  } else if (pick.type === "wall") {
    floor().walls = floor().walls.filter((wall) => wall.id !== pick.id);
  }
  selected = null;
  if(batch)return;
  publish();
  setStatus("Снесено. Отмена вернёт.");
}

function replaceState(next, message) {
  remember();
  hingeState.clear();
  state = next;
  hidePreview();
  selected = null;
  chain = null;
  measure = [];
  publish();
  focusFloor(true);
  setStatus(message);
}

function undoOnce() {
  if (!undo.length) return;
  redo.push(JSON.parse(JSON.stringify(state)));
  state = undo.pop();
  selected = null;
  chain = null;
  publish();
  focusFloor(true);
  setStatus("Шаг назад.");
}

function redoOnce() {
  if (!redo.length) return;
  undo.push(JSON.parse(JSON.stringify(state)));
  state = redo.pop();
  selected = null;
  publish();
  focusFloor(true);
  setStatus("Шаг вперёд.");
}

function focusFloor(force) {
  chain=wallAngle=null;hidePreview();
  const y = state.floorIndex * FLOOR_RISE + 1.5;
  if (!force && Math.abs(controls.target.y - y) < 0.001) return;
  const dy = y - controls.target.y;
  controls.target.y = y;
  camera.position.y += dy;
  controls.update();
}

function orbitYaw(delta) {
  const offset = camera.position.clone().sub(controls.target);
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), delta);
  camera.position.copy(controls.target).add(offset);
  camera.lookAt(controls.target);
  controls.update();
}

function dolly(factor) {
  const offset = camera.position.clone().sub(controls.target);
  const next = offset.length() * factor;
  if (next < 4 || next > 36) return;
  camera.position.copy(controls.target).add(offset.multiplyScalar(factor));
  controls.update();
}

function setTool(next) {
  if(flat && next==="camera") return;
  if(next==="furniture") document.querySelector(".panel").scrollTop=0;
  turn=wallAngle=null;
  tool = next;
  chain = null;
  hidePreview();
  refreshChrome();
  if(next==="paint"){
    setStatus(view===0||view===3?"Откройте комнату кнопкой среза стен · наведите и нажмите на стену":"Наведите на стену для примерки · клик — нанести · Esc — выход");
    return;
  }
  const names = { wall: "Стена", door: "Дверь", window: "Окно", furniture: "Мебель", measure: "Рулетка", delete: "Снос", camera: "Камера" };
  setStatus(next==="furniture"||next==="wall"?names[next]+" · Z / X — поворот · Esc — отмена":names[next]+".");
}

function onPointerDown(event) {
  life.clearBox();
  if(life.active||event.shiftKey)return;
  if (event.button !== 0 || tool === "camera" || !event.isPrimary) return;
  canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
  const ground = groundAt(event);
  const hit = firstHit(event);
  pointer = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    ground,
    hit,
    hadChain: Boolean(chain),
    moved: false,
    anchor: null,
  };
  if(ground && !event.shiftKey)hoverAt(event);
  if (tool === "furniture" && hit && hit.pick.type === "furniture" && ground) {
    const item = floor().furniture.find((entry) => entry.id === hit.pick.id);
    if (item) {
      selected = { type: "furniture", id: item.id };
      turn=null; itemDrag = { id: item.id, dx: item.x - ground.x, dz: item.z - ground.z, remembered: false };
      renderInspector();
    }
  } else itemDrag = null;
}

function onPointerMove(event) {
  if(life.active)return;
  if(!pointer && event.buttons){hidePreview();return}
  if(!pointer && event.isPrimary && event.shiftKey && event.pointerType==="mouse" && !event.buttons && !event.ctrlKey&&!event.metaKey&&!event.altKey&&!document.querySelector("dialog[open],input:focus,textarea:focus,select:focus")){
    life.clearBox();chain=null;hidePreview();
    const keep=sweeping;sweeping=true;
    const hit=firstHit(event);
    if(hit && (view!==0||hit.pick.type==="furniture")){deletePick(hit.pick,keep);life.swept=true}
    sweeping=life.swept;return;
  }
  if(!event.shiftKey&&sweeping)endSweep();
  if (!pointer || event.pointerId !== pointer.id) {
    if(!pointer && !event.buttons && !event.shiftKey)hoverAt(event);
    return;
  }
  if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 5) return;
  pointer.moved = true;
  if(tool==="delete")return life.box(pointer,event,false);
  const ground = groundAt(event);
  if (!ground) return;
  if (tool === "wall") {
    if (!pointer.anchor) pointer.anchor = chain ? { ...chain } : snapWallEnd(pointer.ground || ground, floor().walls, null).point;
    cursor=event; const end=wallEnd(ground,pointer.anchor,event.altKey);
    showPreview(pointer.anchor, end);
    setStatus("Стена " + Math.hypot(end.x - pointer.anchor.x, end.z - pointer.anchor.z).toFixed(2) + " м.");
  } else if (itemDrag && tool === "furniture") {
    const item = floor().furniture.find((entry) => entry.id === itemDrag.id);
    if (!item) return;
    if(!itemDrag.moving){
      itemDrag.moving=true;
      world.traverse(m=>{if(m.userData.itemId===item.id){itemDrag.node=m;m.visible=false}});
    }
    let next={...item,x:Math.max(.3-HALF_W,Math.min(HALF_W-.3,ground.x+itemDrag.dx)),
      z:Math.max(.3-HALF_D,Math.min(HALF_D-.3,ground.z+itemDrag.dz))};
    if(turn!==null)next.yaw=turn;
    else if(next.snap)next=snapFurniture(next,floor().walls);
    ghostAt(next);
  }else if(['door','window','furniture'].includes(tool)){
    hoverAt(event);
  }
}

function onPointerUp(event) {
  if (!pointer || event.pointerId !== pointer.id) return;
  const snapshot = pointer,placed=draft;
  if(itemDrag?.node)itemDrag.node.visible=true;
  if(snapshot.moved && (tool==="door"||tool==="window"))snapshot.hit=firstHit(event);
  pointer = null;
  if(tool==="delete"&&snapshot.moved)return life.box(snapshot,event,true);
  hidePreview();
  if(tool==="paint"){
    if(!snapshot.moved)paintWall(snapshot.hit);
    return;
  }
  const ground = groundAt(event) || snapshot.ground;
  if (tool === "wall" && ground) {
    if (snapshot.moved && snapshot.anchor) {
      const end = wallEnd(ground,snapshot.anchor,event.altKey);
      tryPlaceWall(snapshot.anchor, end);
      chain = null;
    } else {
      const end = chain?wallEnd(ground,chain,event.altKey):snapWallEnd(ground,floor().walls,null).point;
      if (!chain) {
        chain = end;
        setStatus("Начало стены. Второй щелчок продолжает, короткий щелчок заканчивает.");
      } else if (Math.hypot(end.x - chain.x, end.z - chain.z) < 0.45) {
        chain = null;
        setStatus("Цепочка закончена.");
      } else if (tryPlaceWall(chain, end)) chain = end;
    }
    if(!chain||snapshot.hadChain)wallAngle=null;
    return;
  }
  if ((tool === "door" || tool === "window") && snapshot.hit && (snapshot.hit.pick.type === "wall" || snapshot.hit.pick.type === "opening")) {
    const wallId = snapshot.hit.pick.type === "wall" ? snapshot.hit.pick.id : snapshot.hit.pick.wallId;
    tryOpening(tool, wallId, snapshot.hit.point);
    return;
  }
  if (tool === "door" || tool === "window") {
    setStatus("Щёлкните по стене, не по полу.");
    return;
  }
  if (tool === "measure" && ground && !snapshot.moved) {
    measure.push(snapWallEnd(ground, floor().walls, null).point);
    if (measure.length > 2) measure = [measure[measure.length - 1]];
    drawPlan();
    if (measure.length === 2) {
      const dist = Math.hypot(measure[1].x - measure[0].x, measure[1].z - measure[0].z);
      setStatus("Рулетка: " + dist.toFixed(2) + " м (" + Math.round(dist * 100) + " см).");
    } else setStatus("Вторая точка рулетки.");
    return;
  }
  if (tool === "delete" && !snapshot.moved) {
    if(snapshot.hit)deletePick(snapshot.hit.pick);
    else setStatus(view===0?"Выберите предмет. Стены скрыты и защищены.":"Выберите объект на текущем этаже.");
    return;
  }
  if (tool === "furniture") {
    if(itemDrag?.moving&&placed&&overVoid(placed)){itemDrag=null;return setStatus("Здесь второй свет. Предмет остался на месте.")}
    if (itemDrag?.moving && placed) {
      const item=floor().furniture.find(e=>e.id===itemDrag.id);
      if(item){remember();Object.assign(item,placed)}
      turn=null;
      itemDrag = null;
      publish();
      setStatus("Предмет сдвинут.");
      return;
    }
    itemDrag = null;
    if (ground && firstHit(event)?.pick.type!=="furniture" && snapshot.hit?.pick.type!=="furniture") placeItem(armed,ground.x,ground.z);
    else if (snapshot.hit && snapshot.hit.pick.type === "furniture") {
      selected = { type: "furniture", id: snapshot.hit.pick.id };
      rebuild();
      drawPlan();
      renderInspector();
    }
  }
}

function resize() {
  const width = canvas.clientWidth || canvas.parentElement.clientWidth;
  const height = canvas.clientHeight || canvas.parentElement.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

function worldToClient(x, z) {
  const vector = new THREE.Vector3(x, state.floorIndex * FLOOR_RISE, z);
  vector.project(camera);
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + (vector.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-vector.y * 0.5 + 0.5) * rect.height,
  };
}

let library;
function bootCatalog() {
  const catalog = document.getElementById("catalog");
  library = mountInteriorLibraries({
    catalog, symbols, specs:CATALOG, THREE, build:furnitureGroup, dispose:disposeObject,
    stage: document.querySelector(".stage"),
    setStatus,
    arm(kind) {
      armed = kind;
      setTool("furniture");
    },
  });
}

document.querySelectorAll("[data-tool]").forEach((button) => {
  button.addEventListener("click", () => button.dataset.tool==="paint"?finishes.open():button.dataset.tool==="furniture" && tool==="furniture" ? library.open() : setTool(button.dataset.tool));
});

document.body.addEventListener("click", (event) => {
  const button = event.target.closest("[data-act]");
  if (!button) return;
  const act = button.dataset.act;
  if (act === "undo") undoOnce();
  if (act === "redo") redoOnce();
  if (act === "export-3d") void exportScene(button);
  if (act === "light" && details) {
    lightMode = ({day:"evening",evening:"night",night:"day"})[lightMode];
    palette = details.apply(lightMode);
    button.textContent = palette.label;
    button.setAttribute("aria-pressed", String(lightMode !== "day"));
    rebuild();
    setStatus(palette.label);
  }
  if (act === "cutaway") changeView((view+1)%4);
  if (act === "orbit-l" && !turnDraft(1)) orbitYaw(0.25);
  if (act === "orbit-r" && !turnDraft(-1)) orbitYaw(-0.25);
  if (act === "zoom-in") dolly(0.82);
  if (act === "zoom-out") dolly(1.22);
  if (act === "floor-down" && state.floorIndex > 0) {
    state.floorIndex -= 1;
    focusFloor(true);
    publish();
  }
  if (act === "floor-up" && state.floorIndex < 2) {
    state.floorIndex += 1;
    focusFloor(true);
    publish();
  }
  if (act === "lift") {
    if (state.floorIndex >= 2) setStatus("Выше третьего этажа эскиз не поднимается.");
    else if (!floor().walls.length) setStatus("На этом этаже нет стен.");
    else {
      const source = floor().walls;
      remember();
      state.floorIndex += 1;
      state.floors[state.floorIndex].walls = copyContour(source, state);
      publish();
      focusFloor(true);
      setStatus("Контур скопирован на этаж " + (state.floorIndex + 1) + ".");
    }
  }
  if (act === "roof") {
    remember();
    const roofs = ["none", "gable", "shed", "hip", "flat"];
    state.roof = roofs[(roofs.indexOf(state.roof) + 1) % roofs.length];
    publish();
  }
  if (act === "sample") replaceState(presetState(key), "Эскиз «"+models[key]+"». Две комнаты, дверь и окна.");
  if (act === "blank") replaceState(blankState(), "Участок пуст. Отмена вернёт прежний эскиз.");
  if (act === "download") {
    const blob = new Blob([JSON.stringify(state)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "siren-house.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }
});

document.getElementById("upload").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const next = sanitize(await file.text());
  if (!next) {
    setStatus("Файл не похож на эскиз этой страницы.");
    return;
  }
  replaceState(next, "Эскиз открыт из файла.");
});

window.addEventListener("keydown", (event) => {
  if(life.active||document.querySelector("dialog[open]"))return;
  if(event.key==="Escape")life.clearBox();
  if(event.key==="Shift"&&!pointer)hidePreview();
  if(event.key==="Shift"&&!event.target.matches("input,textarea,select")){document.body.classList.add("sweep");setStatus("Shift · снос под курсором. Отмена вернёт весь проход.")}
  if (event.target.matches("input, textarea, select")) return;
  if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&["KeyZ","KeyX"].includes(event.code)){
    if(!event.repeat&&turnDraft(event.code==="KeyZ"?1:-1))event.preventDefault();
    return;
  }
  const map = { Digit1: "wall", Digit2: "door", Digit3: "window", Digit4: "furniture", Digit5: "measure", Digit6: "delete", Digit7: "camera" };
  if (map[event.code]) setTool(map[event.code]);
  if ((event.metaKey || event.ctrlKey) && event.code === "KeyZ") {
    event.preventDefault();
    if (event.shiftKey) redoOnce();
    else undoOnce();
  }
  if ((event.metaKey || event.ctrlKey) && event.code === "KeyY") {
    event.preventDefault();
    redoOnce();
  }
  if(event.code==="KeyR"&&draft)return;
  if (event.code === "KeyR") {
    const item = floor().furniture.find((entry) => selected && selected.type === "furniture" && entry.id === selected.id);
    if (!item) return;
    remember();
    item.yaw = Math.atan2(Math.sin(item.yaw + Math.PI / 2), Math.cos(item.yaw + Math.PI / 2));
    publish();
  }
  if (event.code === "Escape") {
    if(itemDrag?.node)itemDrag.node.visible=true;
    pointer=itemDrag=turn=wallAngle=null;
    if(tool==="paint"||tool==="furniture"||tool==="wall"||tool==="window"||tool==="door")setTool(flat?"measure":"camera");
    chain = null;
    hidePreview();
    setStatus("Построение остановлено.");
  }
  if ((event.code === "Backspace" || event.code === "Delete") && selected) {
    event.preventDefault();
    deletePick(selected.type === "opening" ? selected : selected);
  }
  if (event.code === "BracketLeft" && state.floorIndex > 0) {
    state.floorIndex -= 1;
    focusFloor(true);
    publish();
  }
  if (event.code === "BracketRight" && state.floorIndex < 2) {
    state.floorIndex += 1;
    focusFloor(true);
    publish();
  }
});
function endSweep(){document.body.classList.remove("sweep");if(sweeping)setStatus("Снесено. Шаг назад вернёт весь проход.");sweeping=life.swept=false}
window.addEventListener("keyup",e=>{if(e.key==="Shift")endSweep()});
window.addEventListener("blur",endSweep);
canvas.addEventListener("pointerleave",e=>{
  if(!pointer && !e.relatedTarget?.closest?.(".camera"))hidePreview();
});
document.querySelector(".camera").addEventListener("pointerleave",e=>{
  if(!pointer && e.relatedTarget!==canvas)hidePreview();
});
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", () => {
  life.clearBox();if(itemDrag?.node)itemDrag.node.visible=true;
  pointer = itemDrag = null;
  hidePreview();
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("resize", resize);

document.getElementById("top").addEventListener("click", () => {
  if (camera.position.y-controls.target.y > controls.getDistance()*.99) frameHouse();
  else {
    camera.position.copy(controls.target).add(new THREE.Vector3(0, Math.min(36,Math.max(21,20/camera.aspect)), .01));
    controls.update();
  }
});
bootCatalog();
const archiveDialog = document.getElementById("archive");
const archiveCards = document.getElementById("archive-cards");
for (const model of archiveLayouts) {
  const photo = el("img", {src:model.image,alt:model.name,loading:"lazy"});
  const use = el("button", { type:"button", "aria-label":"Поставить макет " + model.name }, ["Поставить макет"]);
  use.addEventListener("click", () => {
    replaceState(makeArchiveLayout(model.id),model.name + " на участке. Шаг назад вернёт прежний проект.");
    frameHouse();
    archiveDialog.close();
  });
  const original = el("a", {href:model.href,target:"_blank",rel:"noopener"}, ["Альбом проекта ↗"]);
  const actions = el("div", {class:"archive-actions"}, [use,original]);
  const floors = model.levels === 2 ? "С мансардой" : "Один этаж";
  archiveCards.append(el("article", {class:"archive-card"}, [
    photo,el("h3",{},[model.name]),el("small",{},[floors]),
    el("p",{},[model.description]),actions
  ]));
}
document.getElementById("archive-open").addEventListener("click", () => archiveDialog.showModal());
document.getElementById("archive-close").addEventListener("click", () => archiveDialog.close());
new ResizeObserver(() => resize()).observe(canvas.parentElement);
resize();
life=createLife({galleryVoid,garden:details?.garden,scene,camera,canvas,world,renderer,controls,flat,openings:hingeState,firstHit,highestFloor,boundsOf,resize,refreshChrome,setStatus,rebuild,setTool,changeView,remember,deletePick,publish,library,CATALOG,reduced,
 get state(){return state},get tool(){return tool},get view(){return view},get night(){return lightMode==="night"},
 cancel(){pointer=itemDrag=chain=selected=null;hidePreview();endSweep()}});
publish();
setStatus(state.archive ? "Открыт макет «"+(archiveLayouts.find(model=>model.id===state.archive)?.name || state.archive)+"»." : saved ? "Открыт эскиз, сохранённый в этом браузере." : "Эскиз «"+models[key]+"». Тяните стену или поставьте дверь щелчком по стене.");

window.__build = {
  ready: false,
  report: runSelfCheck(),
  worldToClient,
  rooms: () => usableRooms(floor()).map((room) => ({
    area: room.area,
    name: state.names[roomKey(state.floorIndex, room)] || "",
  })),
  counts: () => ({
    walls: floor().walls.length,
    openings: floor().walls.reduce((sum, wall) => sum + wall.openings.length, 0),
    furniture: floor().furniture.length,
  }),
  walls: () => floor().walls.map((wall) => [wall.x1, wall.z1, wall.x2, wall.z2]),
};

function frame(t=0) {
  requestAnimationFrame(frame);
  if(!reduced)details?.tick(t);
  if(!flat&&controls.enabled) controls.update();
  if(!flat)life.tick();
  if(!flat) applyCutaway();
  if(flat && itemDrag) drawPlan();
  renderer.render(scene, camera);
  if (!window.__build.ready) {
    window.__build.ready = true;
    document.getElementById("probe").textContent = runSelfCheck() + (flat?" plan":" framed");
    canvas.parentElement.classList.add("is-ready");
  }
}
frame();
