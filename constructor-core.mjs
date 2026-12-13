// Эскиз дома для витрины «Сирень».
// Привязка конца стены повторяет порядок threejs-sims-house-builder
// (MIT, © 2026 Bassem Chagra): вершина, стык, шаг 15°, сетка.
// Код написан заново. Кадр: Y вверх, земля XZ, локальный +x стены
// вдоль стены через yawForLocalXAlong. rotation.y поворачивает
// локальный +x в (cos y, 0, −sin y).

export const LOT_W = 16;
export const LOT_D = 12;
export const HALF_W = LOT_W / 2;
export const HALF_D = LOT_D / 2;
export const GRID = 0.5;
export const SNAP = 0.55;
export const MIN_WALL = 0.45;
export const ANGLE_STEP = (15 * Math.PI) / 180;
export const FLOOR_RISE = 3;
export const WALL_H = 2.7;
export const WALL_T = 0.18;
export const DOOR_W = 0.9;
export const WIN_W = 1.2;
export const DOOR_H = 2.1;
export const WIN_SILL = 0.9;
export const WIN_TOP = 2.0;
export const BOARD_T_CM = 1.8;

import {spiralTypes} from './stairs.mjs';
export const CATALOG = {
  tv: {name:"Телевизор с тумбой",w:1.68,d:.42,h:1.30,snap:true},
  stairs: { name: "Лестница", w: 1.05, d: 3.4, h: FLOOR_RISE, snap: false },
  ...spiralTypes,
  terrace: { name: "Терраса", w: 3, d: 1.6, h: .32, snap: false },
  cabinet: { name: "Кухня", w: 2.4, d: .62, h: .90, snap: true },
  bath: { name: "Ванна", w: .78, d: 1.7, h: .58, snap: false },
  table: { name: "Стол", w: 1.4, d: 0.8, h: 0.75, snap: false },
  chair: { name: "Стул", w: 0.48, d: 0.5, h: 0.9, snap: false },
  bed: { name: "Кровать", w: 1.6, d: 2.05, h: 0.55, snap: true },
  sofa: { name: "Диван", w: 2.1, d: 0.9, h: 0.78, snap: true },
  lamp: { name: "Торшер", w: 0.32, d: 0.32, h: 1.5, snap: false },
  plant: { name: "Кашпо", w: 0.42, d: 0.42, h: 0.85, snap: false },
  wardrobe: { name: "Шкаф", w: 1.6, d: 0.62, h: 2.2, snap: true, shelves: 3, doors: 2 },
};

export function onGrid(value, step = GRID) {
  const q = value / step;
  const r = q < 0 ? -Math.round(-q) : Math.round(q);
  const out = r * step;
  return Object.is(out, -0) ? 0 : out;
}

export function qCoord(value) {
  const out = Math.round(value * 1000) / 1000;
  return Object.is(out, -0) ? 0 : out;
}

export function yawForLocalXAlong(dx, dz) {
  return Math.atan2(-dz, dx);
}

export function localToWorld(yaw, lx, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
}

export function clampLot(point, halfW = HALF_W, halfD = HALF_D) {
  return {
    x: Math.max(-halfW, Math.min(halfW, point.x)),
    z: Math.max(-halfD, Math.min(halfD, point.z)),
  };
}

export function projectPoint(x, z, wall) {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-8) return null;
  let t = ((x - wall.x1) * dx + (z - wall.z1) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = wall.x1 + t * dx;
  const pz = wall.z1 + t * dz;
  return { t, point: { x: px, z: pz }, dist: Math.hypot(x - px, z - pz), len: Math.sqrt(len2) };
}

function lotEdges(halfW, halfD) {
  return [
    { x1: -halfW, z1: -halfD, x2: halfW, z2: -halfD },
    { x1: halfW, z1: -halfD, x2: halfW, z2: halfD },
    { x1: halfW, z1: halfD, x2: -halfW, z2: halfD },
    { x1: -halfW, z1: halfD, x2: -halfW, z2: -halfD },
  ];
}

function gridAlong(point, wall) {
  const horizontal = Math.abs(wall.z2 - wall.z1) < 1e-6;
  const vertical = Math.abs(wall.x2 - wall.x1) < 1e-6;
  if (horizontal) {
    const a = Math.min(wall.x1, wall.x2);
    const b = Math.max(wall.x1, wall.x2);
    return { x: Math.max(a, Math.min(b, onGrid(point.x))), z: wall.z1 };
  }
  if (vertical) {
    const a = Math.min(wall.z1, wall.z2);
    const b = Math.max(wall.z1, wall.z2);
    return { x: wall.x1, z: Math.max(a, Math.min(b, onGrid(point.z))) };
  }
  return { x: point.x, z: point.z };
}

function reachOnRay(from, dirX, dirZ, length, halfW, halfD) {
  let reach = Math.max(GRID, onGrid(length));
  let guard = 0;
  while (guard++ < 80) {
    const x = from.x + dirX * reach;
    const z = from.z + dirZ * reach;
    if (Math.abs(x) <= halfW + 1e-6 && Math.abs(z) <= halfD + 1e-6) {
      return { x: qCoord(x), z: qCoord(z) };
    }
    reach = onGrid(reach - GRID);
    if (reach < GRID) break;
  }
  return clampLot(from, halfW, halfD);
}

function angleStep(from, cursor, halfW, halfD) {
  const dx = cursor.x - from.x;
  const dz = cursor.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return null;
  const steps = Math.round(Math.atan2(dz, dx) / ANGLE_STEP);
  let dirX = Math.cos(steps * ANGLE_STEP);
  let dirZ = Math.sin(steps * ANGLE_STEP);
  if (Math.abs(dirX) < 1e-8) dirX = 0;
  if (Math.abs(dirZ) < 1e-8) dirZ = 0;
  if (Math.abs(Math.abs(dirX) - 1) < 1e-8) dirX = Math.sign(dirX);
  if (Math.abs(Math.abs(dirZ) - 1) < 1e-8) dirZ = Math.sign(dirZ);
  return {
    point: reachOnRay(from, dirX, dirZ, length, halfW, halfD),
    kind: steps % 6 === 0 ? "right-angle" : "angle",
  };
}

function axisLock(from, cursor, halfW, halfD) {
  const dx = cursor.x - from.x;
  const dz = cursor.z - from.z;
  if (Math.hypot(dx, dz) < 0.05) return null;
  const horizontal = Math.abs(dx) >= Math.abs(dz);
  const dirX = horizontal ? Math.sign(dx) || 1 : 0;
  const dirZ = horizontal ? 0 : Math.sign(dz) || 1;
  const length = horizontal ? Math.abs(dx) : Math.abs(dz);
  return { point: reachOnRay(from, dirX, dirZ, length, halfW, halfD), kind: "right-angle" };
}

export function snapWallEnd(point, walls, from, halfW = HALF_W, halfD = HALF_D, free = false, diagonal = false) {
  const clamped = clampLot(point, halfW, halfD);
  const vertices = lotEdges(halfW, halfD).flatMap((edge) => [
    { x: edge.x1, z: edge.z1 },
    { x: edge.x2, z: edge.z2 },
  ]);
  for (const wall of walls) {
    vertices.push({ x: wall.x1, z: wall.z1 }, { x: wall.x2, z: wall.z2 });
  }
  let best = null;
  let bestDist = SNAP;
  for (const vertex of vertices) {
    const dist = Math.hypot(vertex.x - clamped.x, vertex.z - clamped.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = { point: { x: qCoord(vertex.x), z: qCoord(vertex.z) }, kind: "vertex" };
    }
  }
  if (best) return best;

  bestDist = SNAP;
  const segments = walls.concat(lotEdges(halfW, halfD));
  for (const wall of segments) {
    const projected = projectPoint(clamped.x, clamped.z, wall);
    if (!projected || projected.dist >= bestDist || projected.t <= 0.001 || projected.t >= 0.999) continue;
    bestDist = projected.dist;
    const landed = free ? projected.point : gridAlong(projected.point, wall);
    best = { point: clampLot({ x: qCoord(landed.x), z: qCoord(landed.z) }, halfW, halfD), kind: "on-wall" };
  }
  if (best) return best;

  if (from && !free) {
    const angled = diagonal ? angleStep(from, clamped, halfW, halfD) : axisLock(from, clamped, halfW, halfD);
    if (angled) return angled;
  }
  if (free) return { point: { x: qCoord(clamped.x), z: qCoord(clamped.z) }, kind: "none" };
  return {
    point: clampLot({ x: onGrid(clamped.x), z: onGrid(clamped.z) }, halfW, halfD),
    kind: "grid",
  };
}

function overlapLength(a, b) {
  const adx = a.x2 - a.x1;
  const adz = a.z2 - a.z1;
  const alen = Math.hypot(adx, adz);
  const bdx = b.x2 - b.x1;
  const bdz = b.z2 - b.z1;
  const blen = Math.hypot(bdx, bdz);
  if (alen < 1e-6 || blen < 1e-6) return 0;
  const dot = Math.abs((adx * bdx + adz * bdz) / (alen * blen));
  if (dot < 0.985) return 0;
  const ux = adx / alen;
  const uz = adz / alen;
  const nx = -uz;
  const nz = ux;
  const gap = Math.abs((b.x1 - a.x1) * nx + (b.z1 - a.z1) * nz);
  if (gap > WALL_T * 0.8) return 0;
  const proj = (x, z) => (x - a.x1) * ux + (z - a.z1) * uz;
  const a0 = 0;
  const a1 = alen;
  const b0 = Math.min(proj(b.x1, b.z1), proj(b.x2, b.z2));
  const b1 = Math.max(proj(b.x1, b.z1), proj(b.x2, b.z2));
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function wallConflict(wall, walls) {
  const len = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  if (len < MIN_WALL) return "short";
  for (const other of walls) {
    if (other.id && wall.id && other.id === wall.id) continue;
    if (overlapLength(wall, other) > 0.2) return "overlap";
  }
  return "";
}

// label, width, sill, top, left and right drops, lights, crossbar, finish
export const glazing = {
 baseGlass:['Панорама · низ',2.26,.12,2.7,0,0,2,0],
 crownL:['Панорама · верх ↗',2.26,0,2.44,1.22,0,2,0],
 crownR:['Панорама · верх ↘',2.26,0,2.44,0,1.22,2,0],
 crownFlat:['Панорама · верх прямой',2.26,0,2.44,0,0,2,0],
 baseBlack:['Шале · низ',1.25,.42,2.7,0,0,1,0,'dark'],
 crownHigh:['Шале · высокий верх',1.25,0,2.55,0,.41,1,0,'dark'],
 crownMid:['Шале · средний верх',1.25,0,2.02,0,.41,1,0,'dark'],
 crownLow:['Шале · низкий верх',1.25,0,1.49,0,.41,1,0,'dark'],
 classic:['Две створки',1.2,.9,2,0,0,2,0],
 tall:['Высокое с перемычкой',1.24,.48,2.23,0,0,2,.65],
 trim:['Тёмный наличник',1.04,.44,2.26,0,0,2,.65,'trim'],
 slim:['Узкое',.78,.57,2.16,0,0,1,0],
 triple:['Три створки',2.08,.5,2.22,0,0,3,0],
 rise:['Мансардное ↗',1.24,.62,2.4,.93,0,2,0],
 fall:['Мансардное ↘',1.24,.62,2.4,0,.93,2,0],
 loftL:['Панорама ↗',1.23,.12,2.64,.61,0,1,1.87,'dark'],
 loftR:['Панорама ↘',1.23,.12,2.64,0,.61,1,1.87,'dark'],
 edgeL:['Край панорамы ↗',1.05,.12,2.05,.35,0,1,1.45,'dark'],
 edgeR:['Край панорамы ↘',1.05,.12,2.05,0,.35,1,1.45,'dark'],
 hallL:['Гостиная ↗',2.26,.16,2.63,.58,0,2,1.8],
 hallR:['Гостиная ↘',2.26,.16,2.63,0,.58,2,1.8],
 shed:['Графит под скатом',1.25,.52,2.61,0,.39,2,1.13,'dark'],
 graphite:['Графит',1.18,.71,2.08,0,0,2,0,'dark']
};
export function windowSpec(key){return Object.hasOwn(glazing,key)?glazing[key]:glazing.classic}
export function openingAt(wall, kind, point,windowType='classic') {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const len = Math.hypot(dx, dz);
  const width = kind === "door" ? DOOR_W : windowSpec(windowType)[1];
  const margin = 0.12;
  if (len < width + margin * 2) return null;
  const projected = projectPoint(point.x, point.z, wall);
  if (!projected || projected.dist > 0.7) return null;
  const minCenter = margin + width / 2;
  const maxCenter = len - margin - width / 2;
  let center = Math.max(minCenter, Math.min(maxCenter, projected.t * len));
  center = Math.max(minCenter, Math.min(maxCenter, Math.round(center / 0.1) * 0.1));
  for (const opening of wall.openings || []) {
    const other = opening.t * len;
    if (Math.abs(other - center) < (opening.width + width) / 2 - 0.02) return null;
  }
  return { kind, t: center / len, width,...(kind==="window"?{windowType}:{}) };
}

export function adjoining(wall,t,type,other,radius=.54){
 if(!other||!type||!/^base|^crown/.test(type))return null;
 const dx=wall.x2-wall.x1,dz=wall.z2-wall.z1,len=Math.hypot(dx,dz);
 let nearest=null;
 for(const w of other.walls){
  const u=w.x2-w.x1,v=w.z2-w.z1;
  if(Math.abs(dx*v-dz*u)>.001)continue;
  for(const o of w.openings){
   if(!o.windowType?.startsWith(type.startsWith('base')?'crown':'base')||o.width!==windowSpec(type)[1])continue;
   const x=w.x1+u*o.t-wall.x1,z=w.z1+v*o.t-wall.z1;
   const pos=(dx*x+dz*z)/len,dist=Math.abs(pos-t*len);
   if(Math.abs(x*dz-z*dx)/len>.01||dist>radius||pos<o.width/2+.11||pos>len-o.width/2-.11)continue;
   nearest={t:pos/len,x:x+wall.x1,z:z+wall.z1,o};radius=dist
  }
 }
 return nearest
}
export function snapFurniture(item, walls) {
  if (!item.snap) return item;
  let best = null;
  let bestDist = 0.7;
  for (const wall of walls) {
    const projected = projectPoint(item.x, item.z, wall);
    if (!projected || projected.t <= 0.04 || projected.t >= 0.96 || projected.dist >= bestDist) continue;
    const len = projected.len;
    const dx = (wall.x2 - wall.x1) / len;
    const dz = (wall.z2 - wall.z1) / len;
    const nx = -dz;
    const nz = dx;
    const side = Math.sign((item.x - projected.point.x) * nx + (item.z - projected.point.z) * nz) || 1;
    const gap = WALL_T / 2 + item.d / 2;
    bestDist = projected.dist;
    best = {
      x: qCoord(projected.point.x + nx * side * gap),
      z: qCoord(projected.point.z + nz * side * gap),
      yaw: Math.atan2(-(nx * side), -(nz * side)),
    };
  }
  if (!best) return item;
  return { ...item, x: best.x, z: best.z, yaw: best.yaw };
}

export function wardrobeCut(widthCm, depthCm, heightCm, shelves, doors) {
  const t = BOARD_T_CM;
  const innerW = Math.max(0, round1(widthCm - 2 * t));
  const rows = [
    { name: "Боковина", w: round1(depthCm), h: round1(heightCm), n: 2 },
    { name: "Крышка и дно", w: innerW, h: round1(depthCm), n: 2 },
  ];
  if (shelves > 0) rows.push({ name: "Полка", w: innerW, h: round1(Math.max(0, depthCm - 2)), n: shelves });
  rows.push({ name: "Задняя стенка", w: round1(Math.max(0, widthCm - 0.4)), h: round1(Math.max(0, heightCm - 0.4)), n: 1 });
  if (doors > 0) rows.push({ name: "Дверь", w: round1(innerW / doors), h: round1(Math.max(0, heightCm - 0.4)), n: doors });
  return rows;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function normAng(angle) {
  const turn = angle % (Math.PI * 2);
  return turn < 0 ? turn + Math.PI * 2 : turn;
}

function segmentHit(a, b) {
  const dax = a.x2 - a.x1;
  const daz = a.z2 - a.z1;
  const dbx = b.x2 - b.x1;
  const dbz = b.z2 - b.z1;
  const den = dax * dbz - daz * dbx;
  if (Math.abs(den) < 1e-8) return null;
  const t = ((b.x1 - a.x1) * dbz - (b.z1 - a.z1) * dbx) / den;
  const u = ((b.x1 - a.x1) * daz - (b.z1 - a.z1) * dax) / den;
  if (t < -1e-4 || t > 1 + 1e-4 || u < -1e-4 || u > 1 + 1e-4) return null;
  return { x: qCoord(a.x1 + t * dax), z: qCoord(a.z1 + t * daz), t: Math.max(0, Math.min(1, t)) };
}

function splitPieces(walls) {
  const pieces = [];
  const seen = new Set();
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    const points = [
      { x: qCoord(wall.x1), z: qCoord(wall.z1), t: 0 },
      { x: qCoord(wall.x2), z: qCoord(wall.z2), t: 1 },
    ];
    for (let j = 0; j < walls.length; j++) {
      if (i === j) continue;
      const hit = segmentHit(wall, walls[j]);
      if (hit && hit.t > 0.01 && hit.t < 0.99) points.push(hit);
    }
    points.sort((a, b) => a.t - b.t);
    for (let k = 0; k < points.length - 1; k++) {
      const a = points[k];
      const b = points[k + 1];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 0.04) continue;
      const forward = a.x + "," + a.z + ">" + b.x + "," + b.z;
      const back = b.x + "," + b.z + ">" + a.x + "," + a.z;
      if (seen.has(forward) || seen.has(back)) continue;
      seen.add(forward);
      pieces.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
    }
  }
  return pieces;
}

function signedArea(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

function polygonCentroid(poly) {
  let area = 0;
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p.x * q.z - q.x * p.z;
    area += cross;
    sx += (p.x + q.x) * cross;
    sz += (p.z + q.z) * cross;
  }
  if (Math.abs(area) < 1e-6) return { x: poly[0].x, z: poly[0].z };
  return { x: sx / (3 * area), z: sz / (3 * area) };
}

export function findRooms(walls) {
  const pieces = splitPieces(walls);
  const adj = new Map();
  const add = (x, z) => {
    const key = x + "," + z;
    if (!adj.has(key)) adj.set(key, []);
    return key;
  };
  for (const piece of pieces) {
    const from = add(piece.x1, piece.z1);
    const to = add(piece.x2, piece.z2);
    const forward = Math.atan2(piece.z2 - piece.z1, piece.x2 - piece.x1);
    const back = Math.atan2(piece.z1 - piece.z2, piece.x1 - piece.x2);
    adj.get(from).push({ from, to, ang: forward, x: piece.x1, z: piece.z1 });
    adj.get(to).push({ from: to, to: from, ang: back, x: piece.x2, z: piece.z2 });
  }
  for (const edges of adj.values()) edges.sort((a, b) => normAng(a.ang) - normAng(b.ang));

  const chooseNext = (edge) => {
    const outs = adj.get(edge.to) || [];
    if (!outs.length) return null;
    const back = normAng(edge.ang + Math.PI);
    let twin = 0;
    let best = Infinity;
    outs.forEach((out, index) => {
      let delta = Math.abs(normAng(out.ang) - back);
      if (delta > Math.PI) delta = Math.PI * 2 - delta;
      if (delta < best) {
        best = delta;
        twin = index;
      }
    });
    return outs[(twin - 1 + outs.length) % outs.length];
  };

  const used = new Set();
  const rooms = [];
  for (const edges of adj.values()) {
    for (const start of edges) {
      const startKey = start.from + ">" + start.to;
      if (used.has(startKey)) continue;
      const poly = [];
      let curr = start;
      let guard = 0;
      while (curr && guard++ < 600) {
        const key = curr.from + ">" + curr.to;
        if (used.has(key)) break;
        used.add(key);
        poly.push({ x: curr.x, z: curr.z });
        const next = chooseNext(curr);
        if (!next || next.from + ">" + next.to === startKey) break;
        curr = next;
      }
      const area = signedArea(poly);
      if (poly.length < 3 || area < 0.8) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const point of poly) {
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minZ = Math.min(minZ, point.z);
        maxZ = Math.max(maxZ, point.z);
      }
      const center = polygonCentroid(poly);
      rooms.push({
        area: Math.round(area * 10) / 10,
        minX, maxX, minZ, maxZ,
        cx: center.x,
        cz: center.z,
        poly,
      });
    }
  }
  rooms.sort((a, b) => b.area - a.area);
  return rooms;
}

export function roomKey(floorIndex, room) {
  return [floorIndex, room.minX, room.minZ, room.maxX, room.maxZ].map((value) => Number(value).toFixed(1)).join(":");
}

export function blankFloor() {
  return { walls: [], furniture: [] };
}

export function blankState() {
  return { v: 1, nextId: 1, floorIndex: 0, roof: "none", cutaway: false, names: {}, floors: [blankFloor(), blankFloor(), blankFloor()] };
}

function takeId(state) {
  state.nextId += 1;
  return "n" + state.nextId;
}

export function sampleState() {
  const state = blankState();
  state.roof = "none";
  state.cutaway = true;
  const wall = (x1, z1, x2, z2, openings) => ({
    id: takeId(state),
    x1, z1, x2, z2,
    openings: (openings || []).map((opening) => ({ ...opening, id: takeId(state) })),
  });
  state.floors[0].walls = [
    wall(-5, 4, 5, 4, [{ kind: "door", t: 0.5, width: DOOR_W }]),
    wall(5, 4, 5, -4, [{ kind: "window", t: 0.5, width: WIN_W }]),
    wall(5, -4, -5, -4, [{ kind: "window", t: 0.32, width: WIN_W }, { kind: "window", t: 0.7, width: WIN_W }]),
    wall(-5, -4, -5, 4, []),
    wall(-1, 4, -1, -4, [{ kind: "door", t: 0.55, width: DOOR_W }]),
  ];
  const add = (kind, x, z, yaw) => {
    const spec = CATALOG[kind];
    state.floors[0].furniture.push({
      id: takeId(state),
      kind,
      x, z, yaw,
      w: spec.w,
      d: spec.d,
      h: spec.h,
      snap: spec.snap,
      shelves: spec.shelves || 0,
      doors: spec.doors || 0,
    });
  };
  add("table", 2.2, 0.2, 0);
  add("chair", 2.2, -1.1, Math.PI);
  add("bed", -3.1, 0.4, 0);
  add("wardrobe", -3, 3.55, 0);
  add("plant", 4.45, 3.36, 0);
  add("plant", -4.35, -3.3, 0);
  add("sofa", 1.5, -3.4, Math.PI);
  add("chair", 2.2, 1.25, 0);
  add("lamp", 3.4, -3.4, 0);
  add("lamp", -4.1, 1.0, 0);
  state.floors[0].furniture[3] = snapFurniture(state.floors[0].furniture[3], state.floors[0].walls);
  state.names[roomKey(0, { minX: -5, minZ: -4, maxX: -1, maxZ: 4 })] = "Спальня";
  state.names[roomKey(0, { minX: -1, minZ: -4, maxX: 5, maxZ: 4 })] = "Гостиная";
  return state;
}

export function copyContour(walls, state) {
  return walls.map((wall) => ({
    id: takeId(state),
    ...wallCoats(wall),
    x1: wall.x1,
    z1: wall.z1,
    x2: wall.x2,
    z2: wall.z2,
    openings: [],
  }));
}

function keepKind(kind) {
  if (CATALOG[kind]) return kind;
  if (typeof kind === "string" && /^(pf|sh|lb):[a-z0-9-]{1,96}$/.test(kind)) return kind;
  return "table";
}

function num(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function wallCoats(wall){
 const result={};
 for(const field of ['front','back']){
  if(typeof wall[field]==='string' && /^(?:[0-9]|1[0-9]):[a-f0-9]{6}$/i.test(wall[field]))result[field]=wall[field];
 }
 return result
}
export function sanitize(raw) {
  let data = raw;
  if (typeof raw === "string") {
    try { data = JSON.parse(raw); } catch { return null; }
  }
  if (!data || data.v !== 1 || !Array.isArray(data.floors)) return null;
  const state = blankState();
  state.nextId = num(data.nextId, 1, 100000, 1);
  state.floorIndex = num(data.floorIndex, 0, 2, 0);
  state.roof = ["flat", "none", "shed", "hip"].includes(data.roof) ? data.roof : "gable";
  if (typeof data.archive === "string" && /^[a-z0-9-]{1,40}$/.test(data.archive)) {
    state.archive = data.archive;
  }
  state.cutaway = Boolean(data.cutaway);
  state.names = {};
  if (data.names && typeof data.names === "object") {
    for (const [key, value] of Object.entries(data.names)) {
      if (typeof value === "string" && key.length < 80) state.names[key] = value.slice(0, 40);
    }
  }
  state.floors = [0, 1, 2].map((index) => {
    const floor = data.floors[index] || {};
    const walls = Array.isArray(floor.walls) ? floor.walls.slice(0, 180) : [];
    const furniture = Array.isArray(floor.furniture) ? floor.furniture.slice(0, 180) : [];
    return {
      walls: walls.map((wall) => ({
        ...wallCoats(wall),
        id: String(wall.id || takeId(state)),
        x1: num(wall.x1, -HALF_W, HALF_W, 0),
        z1: num(wall.z1, -HALF_D, HALF_D, 0),
        x2: num(wall.x2, -HALF_W, HALF_W, 0),
        z2: num(wall.z2, -HALF_D, HALF_D, 0),
        openings: (Array.isArray(wall.openings) ? wall.openings : []).slice(0, 12).map((opening) => ({
          id: String(opening.id || takeId(state)),
          kind: opening.kind === "window" ? "window" : "door",
          t: num(opening.t, 0.05, 0.95, 0.5),
          width: opening.kind === "window" ? windowSpec(opening.windowType)[1] : DOOR_W,
          ...(opening.kind==="window"?{windowType:Object.hasOwn(glazing,opening.windowType)?opening.windowType:"classic"}:{}),
        })),
      })).filter((wall) => Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1) >= MIN_WALL),
      furniture: furniture.map((item) => ({
        id: String(item.id || takeId(state)),
        kind: keepKind(item.kind),
        x: num(item.x, -HALF_W, HALF_W, 0),
        z: num(item.z, -HALF_D, HALF_D, 0),
        yaw: num(item.yaw, -Math.PI * 2, Math.PI * 2, 0),
        w: num(item.w, 0.2, 6, 1),
        d: num(item.d, 0.2, 6, 1),
        h: num(item.h, 0.2, 3.2, 0.8),
        snap: Boolean(item.snap),
        shelves: num(item.shelves, 0, 12, 0),
        doors: num(item.doors, 0, 4, 0),
      })),
    };
  });
  return state;
}

export function runSelfCheck() {
  const errors = [];
  const yawEast = yawForLocalXAlong(1, 0);
  if (Math.abs(yawEast) > 1e-9) errors.push("yaw +x");
  const yawNorth = yawForLocalXAlong(0, 1);
  const north = localToWorld(yawNorth, 1, 0);
  if (Math.abs(north.x) > 1e-6 || Math.abs(north.z - 1) > 1e-6) errors.push("yaw +z");
  const front = localToWorld(Math.PI / 2, 0, -1);
  if (Math.abs(front.x + 1) > 1e-6 || Math.abs(front.z) > 1e-6) errors.push("front yaw");
  if (onGrid(-0.25) !== -0.5 || onGrid(0.25) !== 0.5) errors.push("grid");

  const walls = [{ id: "a", x1: -2, z1: -2, x2: 2, z2: -2, openings: [] }];
  const vertex = snapWallEnd({ x: 2.2, z: -1.7 }, walls, null);
  if (vertex.kind !== "vertex" || vertex.point.x !== 2 || vertex.point.z !== -2) errors.push("vertex");
  const axis = snapWallEnd({ x: 3.2, z: 0.15 }, [], { x: 0, z: 0 });
  if (Math.abs(axis.point.z) > 0.02 || axis.point.x < 3) errors.push("axis " + JSON.stringify(axis));
  const locked = snapWallEnd({ x: 3.2, z: 1.2 }, [], { x: 0, z: 0 });
  if (Math.abs(locked.point.z) > 0.02) errors.push("lock " + JSON.stringify(locked));
  const diagonal = snapWallEnd({ x: 3.46, z: 2 }, [], { x: 0, z: 0 }, HALF_W, HALF_D, false, true);
  const degrees = Math.atan2(diagonal.point.z, diagonal.point.x) * 180 / Math.PI;
  if (Math.abs(degrees - 30) > 2) errors.push("diag " + degrees.toFixed(1));

  const doorWall = { x1: 0, z1: 0, x2: 4, z2: 0, openings: [{ t: 0.5, width: DOOR_W, kind: "door" }] };
  if (openingAt(doorWall, "door", { x: 2, z: 0.1 })) errors.push("overlap");
  if (!openingAt(doorWall, "window", { x: 0.7, z: 0.05 })) errors.push("window");
  if (openingAt({ x1: 0, z1: 0, x2: 1, z2: 0, openings: [] }, "door", { x: 0.5, z: 0 })) errors.push("short door");

  const sample = sampleState();
  const rooms = findRooms(sample.floors[0].walls);
  const area = rooms.reduce((sum, room) => sum + room.area, 0);
  if (rooms.length !== 2) errors.push("rooms " + rooms.length);
  if (Math.abs(area - 80) > 0.6) errors.push("area " + area);
  const box = findRooms([
    { x1: -5, z1: -4, x2: 5, z2: -4 },
    { x1: 5, z1: -4, x2: 5, z2: 4 },
    { x1: 5, z1: 4, x2: -5, z2: 4 },
    { x1: -5, z1: 4, x2: -5, z2: -4 },
  ]);
  if (box.length !== 1 || Math.abs(box[0].area - 80) > 0.6) errors.push("box " + (box[0] && box[0].area));
  if (findRooms([{ x1: -2, z1: -2, x2: 2, z2: -2 }]).length !== 0) errors.push("open wall");

  const cut = wardrobeCut(160, 62, 220, 3, 2);
  const side = cut.find((row) => row.name === "Боковина");
  if (!side || side.n !== 2 || side.w !== 62 || side.h !== 220) errors.push("cut");
  const wardrobe = sample.floors[0].furniture.find((item) => item.kind === "wardrobe");
  if (!wardrobe || Math.abs(wardrobe.z - 3.6) > 0.08) errors.push("wardrobe z " + (wardrobe && wardrobe.z));
  if (!wardrobe || Math.abs(wardrobe.yaw) > 0.05) errors.push("wardrobe yaw");

  const overlap = wallConflict({ x1: -5, z1: 4, x2: 5, z2: 4 }, sample.floors[0].walls);
  if (overlap !== "overlap") errors.push("overlap wall");
  const tee = wallConflict({ x1: 0, z1: 4, x2: 0, z2: 0 }, sample.floors[0].walls);
  if (tee) errors.push("tee " + tee);

  return errors.length
    ? "FAIL " + errors.join("; ")
    : "OK rooms=" + rooms.length + " area=" + area.toFixed(1) + " cut=" + cut.length;
}

export function presetState(key) {
  const state = sampleState();
  if (!['fog','ink'].includes(key)) return state;
  const level = state.floors[0];
  const x = key === 'fog' ? 8 : 4, z = key === 'fog' ? 3 : 4;
  for (const wall of level.walls) {
    for (const k of ['x1','x2']) if (Math.abs(wall[k])===5) wall[k]=Math.sign(wall[k])*x;
    for (const k of ['z1','z2']) wall[k]=Math.sign(wall[k])*z;
  }
  level.furniture=[];
  state.names={};
  return state;
}
