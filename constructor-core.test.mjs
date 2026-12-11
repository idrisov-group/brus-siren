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
