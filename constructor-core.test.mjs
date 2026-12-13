import assert from "node:assert/strict";
import test from "node:test";
import { runSelfCheck, sanitize, blankState } from "./constructor-core.mjs";

test("wall snap, rooms, openings and wardrobe cut", () => {
  const report = runSelfCheck();
  assert.equal(report.startsWith("OK"), true, report);
});

test("library furniture kinds survive a saved sketch", () => {
  const state = sanitize({
    v: 1,
    floors: [{
      furniture: [
        { kind: "pf:bed-6e10e8", x: 1, z: -1, yaw: 0, w: 1.6, d: 2, h: 0.6 },
        { kind: "nope", x: 0, z: 0, yaw: 0, w: 1, d: 1, h: 1 },
      ],
    }],
  });
  assert.equal(state.floors[0].furniture[0].kind, "pf:bed-6e10e8");
  assert.equal(state.floors[0].furniture[1].kind, "table");
});

import { presetState, findRooms } from './constructor-core.mjs';
for (const [key, area] of [['fog',96],['peony',80],['ink',64]]) {
  test(key+' floor plan survives save and restore',()=>{
    const state=sanitize(JSON.stringify(presetState(key)));
    const rooms=findRooms(state.floors[0].walls);
    assert.equal(rooms.length,2);
    assert.equal(rooms.reduce((sum,r)=>sum+r.area,0),area);
  });
}

test("a new lot starts open and an existing roof survives import", () => {
  const state = blankState();
  assert.equal(state.roof, "none");
  state.roof = "gable";
  assert.equal(sanitize(JSON.stringify(state)).roof, "gable");
});

import {planRoute} from './routes.mjs';
const routeMap={bounds:[-5,-5,5,5],land:{bounds:[-5,-5,5,5]},water:[]};
test('Обход дивана и подход к нему',()=>{
 const map={...routeMap,obstacles:[{bounds:[-1,-1,1,1],bottom:0,top:.85}]};
 const p=planRoute(map,{x:-3,z:0},{x:3,z:0});
 assert.ok(p.length>6&&p.points.some(v=>Math.abs(v.z)>1));
 assert.equal(planRoute(map,{x:-3,z:0},{x:0,z:0}).moved,true);
});
test('Персонаж проходит через дверь и не проходит сквозь глухую стену',()=>{
 const wall=(a,b)=>({bounds:[-.08,a,.08,b],bottom:0,top:2.7});
 const go=obstacles=>planRoute({...routeMap,obstacles},{x:-3,z:0},{x:3,z:0},{clearance:.16});
 assert.equal(go([wall(-5,5)]),undefined);
 assert.ok(go([wall(-5,-.45),wall(.45,5)]));
});

import { archiveLayouts, makeArchiveLayout } from './archive-layouts.mjs';
import { glazing, openingAt, WALL_H } from './constructor-core.mjs';
test('Типы окон сохраняются и вписываются в стену',()=>{
 for(const [type,[,width,bottom,top,l,r]] of Object.entries(glazing)){
  const state=blankState(),wall={id:'wall',x1:-3,x2:3,z1:0,z2:0,openings:[]};
  state.floors[0].walls.push(wall);
  const pane=openingAt(wall,'window',{x:0,z:0},type);
  wall.openings.push({...pane,id:'pane'});
  assert.ok(top<=WALL_H&&bottom<top-Math.max(l,r));
  assert.equal(pane.width,width);
  assert.deepEqual(sanitize(state).floors[0].walls[0].openings,wall.openings)
 }
});
test('Фасадные проёмы в каждом из 15 проектов',()=>{
 const counts=[3,3,1,5,5,4,6,5,3,4,4,3,1,3,6];
 assert.equal(archiveLayouts.length,counts.length);
 archiveLayouts.forEach(({id},i)=>{
  const state=makeArchiveLayout(id);
  assert.equal(state.floors[0].walls[0].openings.length,counts[i],id);
  for(const f of state.floors)for(const wall of f.walls){
   const len=Math.hypot(wall.x2-wall.x1,wall.z2-wall.z1);
   let end=0;
   for(const o of wall.openings.slice().sort((a,b)=>a.t-b.t)){
    assert.ok(o.t*len-o.width/2>=end-.00001,id);end=o.t*len+o.width/2;assert.ok(end<=len,id)
   }
  }
 })
});

import {adjoining} from './constructor-core.mjs';
import {wardrobe,looks,applyChoice} from './wardrobe.mjs';
test('Верх шале совпадает с нижней секцией, включая сохранённые макеты',()=>{
 for(const [id,n] of [['dk15',3],['m0825-chalet',2]]){
  const [a,b]=sanitize(makeArchiveLayout(id)).floors;
  const wall=a.walls[0],panes=wall.openings.filter(o=>o.windowType?.startsWith('base'));
  assert.equal(panes.length,n);
  for(const o of panes)assert.ok(adjoining(wall,o.t,o.windowType,b,.001))
 }
});
test('Стыковка с обратным направлением стены и смещением руки, защита от разных размеров',()=>{
 const wall={x1:2,x2:-2,z1:3,z2:3},below={walls:[{x1:-2,x2:2,z1:3,z2:3,openings:[{windowType:'baseBlack',width:1.25,t:.3}]}]};
 assert.equal(adjoining(wall,.62,'crownMid',below).t,.7);
 assert.equal(adjoining(wall,.62,'crownFlat',below),null);
 assert.equal(adjoining(wall,.15,'crownMid',below),null)
});
test('Гардероб содержит совместимые комплекты и сохраняет выбор остальных членов семьи',()=>{
 const base={name:'А',years:11,coat:'tee'};
 assert.equal(new Set(looks.map(l=>l.section)).size,8);
 for(const l of looks){
  const p=applyChoice(base,l);
  for(const key of ['coat','lower','shoe','hat'])assert.ok(Object.values(wardrobe).flat().some(o=>o!==l&&o.patch[key]===p[key]));
  assert.equal(p.years,11);assert.equal(base.coat,'tee')
 }
});

import {workshop,construct} from './workshop.mjs';
import {CATALOG,copyContour} from './constructor-core.mjs';
test("Обои на двух сторонах стены переживают сохранение и копирование",()=>{
 const s=blankState();
 s.floors[0].walls.push({x1:0,z1:0,x2:4,z2:0,front:'19:aabbcc',back:'0:ffffff'});
 const w=sanitize(JSON.stringify(s)).floors[0].walls[0];
 assert.equal(w.front,'19:aabbcc');
 assert.equal(copyContour([w],s)[0].back,'0:ffffff');
 s.floors[0].walls[0].front='20:000000';
 assert.equal(sanitize(s).floors[0].walls[0].front,undefined)
});
test("Новые предметы имеют разные размеры или геометрию и сохраняют идентификатор",()=>{
 const entries={},seen=new Set();
 workshop(entries);
 assert.equal(Object.keys(entries).length,4320);
 for(const [kind,spec] of Object.entries(entries)){
  const parts=[];
  function box(parent,w,h,d,x,y,z){
   assert.ok([w,h,d].every(n=>n>0)&&[x,y,z].every(Number.isFinite));
   const rotation={};parts.push([w,h,d,x,y,z,rotation]);return {rotation}
  }
  construct(spec,{scale:{set(){}}},spec,{addBox:box,cushion:box,mat:()=>({})});
  const shape=JSON.stringify(parts);
  assert.ok(!seen.has(shape),kind);seen.add(shape)
 }
 const kind=Object.keys(entries).at(-1);
 CATALOG[kind]=entries[kind];
 try{
  const s=blankState();s.floors[0].furniture.push({kind,...entries[kind]});
  assert.equal(sanitize(s).floors[0].furniture[0].kind,kind)
 }finally{delete CATALOG[kind]}
});

import {spiralTypes,stairPath,isStair,opening as stairOpening} from './stairs.mjs';
test('Шесть винтовых лестниц, поворот проёма, высота ступеней и сохранение',()=>{
 const s=blankState();
 assert.equal(Object.keys(spiralTypes).length,6);
 for(const [kind,spec] of Object.entries(spiralTypes)){
  const o={kind,x:2,z:1,yaw:Math.PI/2,...spec};
  assert.ok(isStair(o));
  const path=stairPath(o),[l,r,f,b]=stairOpening(o);
  assert.equal(path.length,spec.count+2);
  assert.equal(path[0].y,0);
  assert.ok(path[0].x>r);
  assert.ok(o.dir===1?path.at(-1).z>b:path.at(-1).z<f);
  assert.equal(path.at(-1).y,3);
  for(let i=1;i<=spec.count;i++){
   const p=path[i];
   assert.ok(p.x>l&&p.x<r&&p.z>f&&p.z<b);
   assert.ok(p.y>path[i-1].y&&p.y-path[i-1].y<.19);
   assert.ok(Math.abs(Math.hypot(p.x-o.x,p.z-o.z)-o.w*.335)<1e-6)
  }
  s.floors[0].furniture.push(o)
 }
 assert.deepEqual(sanitize(JSON.stringify(s)).floors[0].furniture.map(o=>o.kind),Object.keys(spiralTypes))
});
test('Старые лестницы сохраняют направление подъёма и размер проёма',()=>{
 const o={kind:'stairs',x:0,z:0,yaw:0,w:1,d:3.4};
 assert.deepEqual(stairOpening(o),[-.5,.5,-1.7,1.7]);
 assert.deepEqual(stairPath(o),[{x:0,y:0,z:1.7},{x:0,y:3,z:-1.7}])
});
