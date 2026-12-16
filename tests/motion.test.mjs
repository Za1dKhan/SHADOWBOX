import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../web/demo.mjs";
import { Vector3 as V } from "../web/vendor/three.mjs";
import {
  smooth,
  ik,
  profile,
  features,
  Motion,
  scan,
  accepts,
} from "../web/motion.mjs";
const opt = { ms: 0, gain: 1, conf: 0.5, aspect: 16 / 9 };
const packet = (t = 0) => ({ ...demo(2356), t });
const measure = ({ p, w }) => features(p, w, opt.aspect);
const base = { ...measure(packet()), lean: 0.8 };
const run = (d, m = new Motion(), o = opt) => m.update(d, base, o);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " != " + b);
test("IK lengths for crossed, coincident, vertical and unreachable targets", () => {
  const a = new V();
  for (const t of [
    new V(),
    new V(-0.45, 0, 0.03),
    new V(0, 3, 0),
    new V(3, 1, -1),
  ]) {
    const [e, w] = ik(a, new V(), t, 0.31, 0.28);
    near(e.length(), 0.31);
    near(e.distanceTo(w), 0.28);
  }
});
test("filter response is independent of update frequency", () => {
  for (const n of [15, 30, 60, 120]) {
    let x = 0;
    for (let i = 0; i < n; i++) x += (1 - x) * smooth(1000 / n, 100);
    near(x, 1 - Math.exp(-10));
  }
});
test("smoothing reduces a wrist step", () => {
  const m = new Motion(),
    a = run(packet(), m),
    d = packet(33);
  d.w[15].z -= 0.12;
  const b = run(d, m, { ...opt, ms: 70 });
  assert.ok(b.q[15].distanceTo(a.q[15]) < 0.08);
});
test("missing shoulders freeze and long gaps reset velocity", () => {
  const m = new Motion();
  run(packet(), m);
  const d = packet(50);
  d.p[11].visibility = 0;
  assert.equal(run(d, m), null);
  assert.deepEqual(run(demo(900), m).speed, [0, 0]);
});
test("partial occlusion leaves right side valid and suppresses false hits", () => {
  const m = new Motion();
  run(packet(), m);
  const d = packet(85);
  d.p[15].visibility = 0.05;
  d.w[15].z = -2;
  const a = run(d, m);
  assert.equal(a.speed[0], 0);
  assert.equal(scan(d.p)[3][1], true);
  assert.ok(a.q[16].z > 0);
});
test("anatomical left stays left through crossing", () => {
  const d = packet();
  d.w[15].x = -0.125;
  d.w[16].x = 0.125;
  const a = run(d);
  assert.ok(a.q[15].x < a.q[16].x);
});
for (const j of [0, 1])
  test(["Left", "Right"][j] + " fast reach and slow return", () => {
    const m = new Motion();
    run(packet(), m);
    const d = packet(110);
    d.w[15 + j].z = -0.56;
    assert.equal(run(d, m).action, (j ? "Right" : "Left") + " straight");
    assert.equal(run(packet(700), m).defense, "High guard");
  });
test("normalized resolutions produce identical lateral travel", () => {
  for (const [width, height] of [
    [640, 480],
    [1280, 720],
    [1920, 1080],
  ]) {
    for (const sign of [-1, 1]) {
      const d = packet();
      d.p.forEach((v) => (v.x = (v.x * width + sign * width * 0.06) / width));
      const a = run(d, new Motion(), { ...opt, aspect: width / height });
      near(a.chest.x, (sign * 0.06 * 0.42) / base.span);
      assert.equal(a.defense, sign > 0 ? "Left dodge" : "Right dodge");
    }
  }
});
test("all nine calibration gates and profile extraction", () => {
  const samples = [];
  for (let i = 0; i < 9; i++) {
    const d = packet();
    if (i === 1) {
      d.p[15].x = 0.85;
      d.p[16].x = 0.15;
    }
    if (i === 2) d.p[15].y = d.p[16].y = 0.02;
    if (i === 4 || i === 5) d.w[11 + i].z = -0.6;
    if (i === 6 || i === 7) d.p.forEach((v) => (v.x += i === 6 ? 0.06 : -0.06));
    const f = measure(d);
    assert.ok(accepts(i, d.p, f, base), "step " + i);
    samples.push(f);
  }
  assert.deepEqual(profile(samples).reach, [0.6, 0.6]);
  assert.equal(accepts(2, packet().p, base, base), false);
});
test("upper body fallback and duck", () => {
  const d = packet();
  d.p.slice(23).forEach((v) => (v.visibility = 0));
  d.p.forEach((v) => (v.y += 0.14));
  const a = run(d);
  assert.equal(a.defense, "Duck");
  assert.ok(a.q.every((v) => Number.isFinite(v.length())));
});
for (const j of [0, 1]) {
  for (const kind of ["hook", "uppercut"]) {
    test((j ? "Right " : "Left ") + kind, () => {
      const m = new Motion(),
        a = packet(),
        b = packet(95);
      if (kind === "hook") {
        a.w[15 + j].x = (j ? -1 : 1) * 0.4;
      } else a.w[15 + j].y = 0.21;
      run(a, m);
      assert.equal(run(b, m).action, (j ? "Right " : "Left ") + kind);
    });
  }
}
test("low guard and a slow reach do not count as a strike", () => {
  const m = new Motion();
  for (let n = 0; n <= 10; n++) {
    const d = packet(n * 70);
    d.w[15].y = d.w[16].y = 0.14;
    d.w[15].z -= 0.02 * n;
    const a = run(d, m);
    assert.equal(a.action, "Low guard");
  }
});
