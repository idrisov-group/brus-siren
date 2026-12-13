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
test('Фасадные проёмы в каждом из 14 проектов',()=>{
 const counts=[3,3,1,5,5,4,6,5,3,4,4,3,1,3];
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
