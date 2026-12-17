import test from "node:test";
import assert from "node:assert/strict";
import { Gestures } from "../web/gestures.mjs";
import { planFrom, reviewStages, routine } from "../web/routine.mjs";

function setup() {
  const b = { span: 0.3, y: 0.7, x: 0.5, head: 0.4 },
    aspect = 1.8;
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.7 }));
  p[13] = { x: 0.7, y: 0.99 };
  p[14] = { x: 0.3, y: 0.99 };
  p[15] = { x: 0.62, y: 0.6 };
  p[16] = { x: 0.38, y: 0.6 };
  const tracker = new Gestures();
  function frame(t, h = [], score = 0, handAge = 0) {
    return tracker.update(
      { p, h, t, handAge, cue: { score, front: score } },
      b,
      aspect,
    );
  }
  return { p, frame };
}
function hand(x, y, width = 0.06, tilt = 0) {
  const a = [];
  a[0] = { x, y };
  a[9] = { x: x + tilt, y: y - 0.19 };
  a[5] = { x: x - width / 2, y };
  a[17] = { x: x + width / 2, y };
  return a;
}
test("Resume includes neutral baseline and absolute exercise numbers", () => {
  const plan = planFrom(22);
  assert.equal(plan.length, 15);
  assert.equal(plan[0], routine[0]);
  const stages = reviewStages([{ stage: 1, t: 5100 }], 5800, plan);
  assert.equal(stages[1].step, 23);
  assert.equal(stages[1].frames, 1);
  assert.equal(stages[1].complete, false);
  assert.throws(() => planFrom(36), RangeError);
});
test("An uppercut starts below frame with the other wrist visible", () => {
  for (const side of [0, 1]) {
    const { p, frame } = setup();
    p[15 + side].y = 1.32;
    for (const t of [0, 60, 120, 180]) frame(t);
    p[15 + side].y = 0.66;
    assert.ok(frame(215, [], 0.92).inhibit[side]);
    p[15 + side].y = 0.4;
    p[13 + side].y = 0.65;
    assert.equal(frame(260, [], 0.82).arc[side], "uppercut");
    assert.ok(!frame(310, [], 0.85).arc[side]);
  }
});
test("Both hands returning together cannot prime an uppercut", () => {
  const { p, frame } = setup();
  p[15].y = p[16].y = 1.32;
  for (const t of [0, 60, 120, 180]) frame(t);
  p[15].y = p[16].y = 0.66;
  assert.deepEqual(frame(230, [], 0.9).loading, [false, false]);
});
test("A wide bent arm turning inward registers a hook", () => {
  const { p, frame } = setup();
  p[15] = { x: 0.84, y: 0.78 };
  frame(0);
  p[15] = { x: 0.7, y: 0.4 };
  p[13].y = 0.65;
  assert.equal(frame(100, [], 0.8).arc[0], "hook");
});
test("Confirm a sustained reach only on independent hand frames and release on return", () => {
  const { frame } = setup();
  const near = hand(0.62, 0.68, 0.15),
    other = hand(0.38, 0.64);
  frame(0, [near, other]);
  assert.ok(!frame(100, [near, other], 0, 100).held[0]);
  assert.ok(frame(150, [near, other]).startHold[0]);
  for (let t = 200; t <= 2200; t += 50) {
    const g = frame(t, [other]);
    assert.ok(g.held[0] && !g.startHold[0]);
  }
  assert.ok(!frame(2250, [hand(0.62, 0.64), other], 0.7).held[0]);
});
test("Crossed palms inhibit strikes while low and one-sided covers remain distinct", () => {
  const { frame } = setup();
  const cross = frame(0, [
    hand(0.57, 0.69, 0.06, 0.06),
    hand(0.43, 0.69, 0.06, -0.06),
  ]);
  assert.ok(cross.crossing && cross.inhibit.every(Boolean));
  assert.equal(
    frame(600, [hand(0.62, 0.86), hand(0.38, 0.86)]).label,
    "Low guard",
  );
  assert.equal(
    frame(700, [hand(0.62, 0.59), hand(0.38, 0.86)]).label,
    "Left cover",
  );
  assert.equal(
    frame(800, [hand(0.62, 0.86), hand(0.38, 0.59)]).label,
    "Right cover",
  );
});
