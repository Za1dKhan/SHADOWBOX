import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../web/demo.mjs";
import { Motion, features, smooth } from "../web/motion.mjs";
import {
  response,
  depthFit,
  framing,
  restore,
  refineHands,
} from "../web/tracking.mjs";
import { Vector3 as V } from "../web/vendor/three.mjs";
const opt = { ms: 0, gain: 1, conf: 0.5, aspect: 16 / 9, upper: true };
function frame(t, x = 0.14) {
  const d = demo(2356);
  d.t = t;
  for (const j of [0, 1]) {
    Object.assign(d.w[15 + j], { x: j ? -x : x, y: -0.08, z: -0.23 });
    d.p[15 + j].x = 0.5 + d.w[15 + j].x * 0.34;
  }
  return d;
}
const base = { ...features(frame(0).p, frame(0).w, opt.aspect), lean: 0.8 };
const tracker = (ms = 0) => {
  const m = new Motion();
  return (d) => m.update(d, base, { ...opt, ms });
};
test("transient wrist ID swap near the midline is corrected", () => {
  const run = tracker();
  run(frame(0, 0.1));
  const d = frame(34, -0.1);
  const b = run(d);
  assert.equal(b.tracking, "Reassigned");
  assert.ok(b.q[15].x > b.q[16].x);
  assert.equal(b.action, "High guard");
});
test("a continuous crossing survives an identical wrist measurement", () => {
  const run = tracker(38);
  const results = [0.18, 0.115, 0.055, 0, -0.055, -0.115, -0.18].map((x, i) =>
    run(frame(i * 33, x)),
  );
  assert.equal(results[3].tracking, "Overlap");
  assert.ok(results.at(-1).q[15].x < -0.08);
  assert.ok(results.at(-1).q[16].x > 0.08);
});
test("paired inward movement into guard does not fire a hook", () => {
  const run = tracker();
  run(frame(0, 0.34));
  assert.equal(run(frame(100, 0.1)).action, "High guard");
});
test("missing wrist stays up briefly and then relaxes", () => {
  const run = tracker(),
    a = run(frame(0));
  for (const t of [33, 75, 130, 200, 300, 400]) {
    const d = frame(t);
    d.p[15].visibility = 0.01;
    const b = run(d);
    if (t < 155) assert.ok(b.q[15].distanceTo(a.q[15]) < 0.001);
    if (t === 400) assert.ok(b.q[15].y < a.q[15].y - 0.2);
    assert.equal(b.speed[0], 0);
  }
});
test("a visible wrist can move when its elbow is hidden", () => {
  const run = tracker(),
    a = run(frame(0)),
    d = frame(50);
  d.p[13].visibility = 0;
  d.w[15].y = -0.27;
  const b = run(d);
  assert.ok(b.q[15].y > a.q[15].y + 0.12);
  assert.equal(b.speed[0], 0);
});
test("fast movement gets less delay and small jitter gets the original filter", () => {
  for (const dt of [16, 33, 50]) {
    assert.ok(response(dt, 38, 0.24) > smooth(dt, 38));
    assert.equal(response(dt, 38, 0.006), smooth(dt, 38));
  }
});
test("calibrated depth gain is per arm and constrained", () => {
  assert.equal(depthFit(0.22, 0.24, 0.58), 1);
  assert.ok(depthFit(0.17, 0.41, 0.62) > 1);
  assert.ok(depthFit(0.17, 0.76, 0.62) < 1);
  assert.ok(depthFit(0.15, 0.31, 0.9) <= 1.23);
});
test("seated camera crop maps back into full-frame coordinates", () => {
  for (const [W, H] of [
    [640, 480],
    [1280, 720],
    [1920, 1080],
  ]) {
    const b = { span: 0.09, x: 0.46, y: 0.43 };
    const { x, y, w, h } = framing(b, W, H);
    assert.ok(w < W && x >= 0 && x + w <= W && y >= 0 && y + h <= H);
    const [p] = restore(
      [{ x: (b.x * W - x) / w, y: (b.y * H - y) / h, z: 0 }],
      { x: x / W, y: y / H, w: w / W, h: h / H },
    );
    assert.ok(Math.abs(p.x - b.x) < 1e-6 && Math.abs(p.y - b.y) < 1e-6);
  }
});
test("ambiguous or delayed hands cannot pull wrists together", () => {
  const d = frame(0),
    raw = d.w.map((v) => new V(v.x, -v.y, -v.z));
  const x = raw[15].x,
    hand = { ...d.p[15], x: d.p[15].x + 0.012 };
  const refine = (h, t) =>
    refineHands(raw, d.p, h, t, base.span, opt.aspect, 1);
  refine([[hand]], 99);
  refine([[hand], [hand]], 0);
  assert.equal(raw[15].x, x);
  refine([[hand]], 0);
  assert.ok(raw[15].x > x);
});
