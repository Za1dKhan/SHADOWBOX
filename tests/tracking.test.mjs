import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../web/demo.mjs";
import { Motion, features, smooth } from "../web/motion.mjs";
import {
  response,
  depthFit,
  framing,
  reacquireFraming,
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

test("touch and reverse without swapping glove identities", () => {
  for (const sequence of [
    [0.18, 0.09, 0.025, 0.09, 0.18, 0.19, 0.19, 0.19],
    [0.18, 0.1, 0.02, 0.01, 0.08, 0.14, 0.19, 0.19],
  ]) {
    const run = tracker(38);
    const samples = sequence.map((x, i) => run(frame(i * 33, x)));
    assert.ok(samples.every((r) => r.tracking !== "Reassigned"));
    assert.ok(samples.at(-1).q[15].x > 0.14);
  }
});
test("a fast real crossover cannot lock the arms into a permanent swap", () => {
  const run = tracker(38);
  run(frame(0, 0.105));
  let result;
  for (let t = 33; t <= 330; t += 33) result = run(frame(t, -0.105));
  assert.ok(result.q[15].x < -0.09);
});

import { compare, summarize } from "../web/trial.mjs";
test("camera y down and rig y up align at matching shoulder proportions", () => {
  const p = [],
    q = [];
  for (const [i, x, y] of [
    [11, 0.6, 0.5],
    [12, 0.4, 0.5],
    [15, 0.7, 0.3],
    [16, 0.3, 0.7],
  ]) {
    p[i] = { x, y, visibility: 1 };
    q[i] = { x: (x - 0.5) * 2, y: 1.44 - (y - 0.5) };
  }
  const gap = compare(p, q, 2, 0.5);
  assert.ok(gap.every((v) => v < 1e-6));
  p[15].visibility = 0.01;
  assert.equal(compare(p, q, 2, 0.5)[0], null);
});
test("trial summary separates missing frames from paired wrist gaps", () => {
  const s = summarize([
    { gap: [null, null], status: "Lost", ms: 12, t: 20 },
    { gap: [0.2, 0.4], status: "Tracked", ms: 22, t: 80 },
  ]);
  assert.equal(s.paired, 1);
  assert.equal(s.lost, 1);
  assert.equal(s.worstTimeMs, 80);
});

for (const j of [0, 1]) {
  test(
    "Seated jab from a cropped elbow, return and repeat on side " + j,
    () => {
      const run = tracker(38);
      function sample(t, raised) {
        const d = frame(t);
        for (const k of [0, 1]) {
          const u = base.span * opt.aspect;
          d.p[11 + k].y = 0.8;
          d.p[13 + k].y = 0.8 + (raised && k === j ? 0.15 : 0.5) * u;
          d.p[15 + k].y = 0.8 - 0.17 * u;
        }
        return run(d);
      }
      const name = j ? "Right straight" : "Left straight";
      sample(0, false);
      const first = sample(80, true);
      assert.equal(first.strike, name);
      assert.ok(first.q[15 + j].z > 0.4);
      assert.equal(sample(125, true).strike, "");
      assert.equal(sample(205, false).strike, "");
      assert.equal(sample(415, true).strike, name);
    },
  );
  test(
    "Clear forward depth remains usable from a compact guard on side " + j,
    () => {
      const run = tracker();
      run(frame(0, 0.11));
      const d = frame(100, 0.11);
      d.w[15 + j].z = -0.57;
      assert.equal(run(d).strike, j ? "Right straight" : "Left straight");
    },
  );
}
test("Paired high block with elbows lifting together produces no strikes", () => {
  const run = tracker();
  run(frame(0, 0.1));
  for (const t of [65, 125, 215]) {
    const d = frame(t, 0.085);
    for (const i of [13, 14]) d.p[i].y = d.p[i - 2].y + 0.035;
    const a = run(d);
    assert.equal(a.strike, "");
    assert.equal(a.guardLabel, "High guard");
  }
});
test("Independent hands can recover a lost wrist without stealing the other glove", () => {
  const run = tracker();
  run(frame(0));
  for (const t of [55, 150, 250, 350, 450, 550]) {
    const d = frame(t);
    d.handAge = 45;
    d.h = [[d.p[16]], [d.p[15]]];
    d.p[15] = { ...d.p[15], visibility: 0.14, y: 1.37 };
    const a = run(d);
    assert.deepEqual(a.recovered, [true, false]);
    assert.ok(a.q[15].y > a.chest.y);
    assert.equal(a.strike, "");
  }
  for (const stale of [false, true]) {
    const d = frame(600 + Number(stale) * 40);
    d.handAge = stale ? 160 : 0;
    d.h = [[stale ? d.p[15] : d.p[16]]];
    d.p[15] = { ...d.p[15], visibility: 0.1 };
    assert.deepEqual(run(d).recovered, [false, false]);
  }
});

test("player reacquisition crop remains inside the source image", () => {
  for (const center of [.13, .5, .88]) {
    const b = { ...base, span: .176, y: .58 };
    const box = reacquireFraming(b, center, 1920, 1080);
    assert.ok(box.w < 1920 && box.h < 1080);
    assert.ok(box.x >= 0 && box.x + box.w <= 1920);
    assert.ok(box.y >= 0 && box.y + box.h <= 1080);
    assert.ok(box.x <= center * 1920 && center * 1920 <= box.x + box.w);
  }
});

test("trial summary excludes held wrong-player frames from measured gaps", () => {
  const s = summarize([
    { gap: [4, 4], status: "Reacquiring", ms: 35, t: 100 },
    { gap: [.2, .3], status: "Tracked", ms: 30, t: 150 },
  ]);
  assert.equal(s.reacquiring, 1);
  assert.equal(s.paired, 1);
  assert.equal(s.worstTimeMs, 150);
});
