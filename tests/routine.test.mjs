import test from "node:test";
import assert from "node:assert/strict";
import { routine, stageMs, stageAt, reviewStages } from "../web/routine.mjs";
test("Three minutes of instructions use the same clock at every frame boundary", () => {
  assert.equal(routine.length * stageMs, 180000);
  for (let i = 0; i < routine.length; i++) {
    const at = (t) => stageAt(t, stageMs, routine.length);
    assert.deepEqual(at(i * stageMs), { stage: i, seconds: 5, fraction: 1 });
    assert.equal(at((i + 1) * stageMs - 1).seconds, 1);
    assert.equal(at((i + 1) * stageMs - 1).stage, i);
  }
  assert.equal(stageAt(180000, stageMs, 36).stage, 35);
});
test("Review separates detections, tracking failures and incomplete steps", () => {
  const rows = [
    { stage: 0, status: "Lost" },
    { stage: 1, strike: "Left straight", t: 6000 },
    { stage: 4, strike: "Left straight", t: 21000, estimated: [true, false] },
    { stage: 5 },
  ];
  const stages = reviewStages(rows, 26500);
  assert.equal(stages.length, 6);
  assert.deepEqual(stages[0].flags, ["tracking lost"]);
  assert.deepEqual(stages[1].flags, ["check strike sequence"]);
  assert.deepEqual(stages[2].flags, ["no frames"]);
  assert.deepEqual(stages[4].flags, []);
  assert.deepEqual(stages[4].estimatedFrames, [1, 0]);
  assert.equal(stages[5].complete, false);
  assert.deepEqual(stages[5].flags, []);
});
test("Freestyle has no fixed sequence", () => {
  const i = routine.findIndex(([name]) => name === "Freestyle");
  const stage = reviewStages(
    [{ stage: i, strike: "Right hook", t: i * stageMs + 20 }],
    (i + 1) * stageMs,
  )[i];
  assert.deepEqual(stage.flags, []);
  assert.equal(stage.detected, "R");
});
