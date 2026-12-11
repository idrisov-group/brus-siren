import assert from "node:assert/strict";
import test from "node:test";
import { runSelfCheck } from "./constructor-core.mjs";

test("wall snap, rooms, openings and wardrobe cut", () => {
  const report = runSelfCheck();
  assert.equal(report.startsWith("OK"), true, report);
});
