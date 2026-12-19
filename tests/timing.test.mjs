import {test} from "node:test";
import assert from "node:assert/strict";
import {CaptureSize, freshPose} from "../web/timing.mjs";

test("Ignore delayed, duplicate, reversed and pre-resume results", () => {
  assert.ok(freshPose(100, 155, 50, 0));
  assert.ok(!freshPose(100, 265, 50, 0));
  assert.ok(!freshPose(100, 125, 100, 0));
  assert.ok(!freshPose(100, 125, 110, 0));
  assert.ok(!freshPose(100, 125, 50, 105));
});

test("A brief stall does not resize frames and recovery is gradual", () => {
  const size = new CaptureSize();
  const run = (count, ms) => {
    for (let i = 0; i < count; i++) size.sample(ms);
    return size.width;
  };
  assert.equal(run(3, 80), 960);
  assert.equal(run(1, 40), 960);
  assert.equal(run(4, 60), 800);
  assert.equal(run(20, 60), 640);
  assert.equal(run(44, 22), 640);
  assert.equal(run(1, 22), 800);
  assert.equal(run(100, 20), 960);
});
