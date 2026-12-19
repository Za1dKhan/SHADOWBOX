import {test} from "node:test";
import assert from "node:assert/strict";
import {captureWidth, freshPose} from "../web/timing.mjs";

test("Ignore delayed, duplicate, reversed and pre-resume results", () => {
  assert.ok(freshPose(100, 155, 50, 0));
  assert.ok(!freshPose(100, 265, 50, 0));
  assert.ok(!freshPose(100, 125, 100, 0));
  assert.ok(!freshPose(100, 125, 110, 0));
  assert.ok(!freshPose(100, 125, 50, 105));
});

test("Full tracking preserves detail and never upscales small cameras", () => {
  assert.equal(captureWidth(true, 1920), 960);
  assert.equal(captureWidth(true, 800), 800);
  assert.equal(captureWidth(false, 1920), 640);
});
