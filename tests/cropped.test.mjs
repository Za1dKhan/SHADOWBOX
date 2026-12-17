import test from "node:test";
import assert from "node:assert/strict";
import { Motion, features } from "../web/motion.mjs";
import { demo } from "../web/demo.mjs";
import { summarize } from "../web/trial.mjs";
const opt = { upper: true, aspect: 16 / 9, gain: 1, conf: 0.5, ms: 38 };
const quiet = {
  front: 0,
  score: 0,
  axis: 0.5,
  height: 0.6,
  x: 0.5,
  before: 950,
  detail: 950,
};
function frame(t) {
  const d = demo(2356);
  for (const [i, x, y] of [
    [0, 0.5, 0.7],
    [7, 0.55, 0.66],
    [8, 0.45, 0.66],
    [11, 0.64, 0.88],
    [12, 0.36, 0.88],
    [13, 0.66, 1.15],
    [14, 0.34, 1.15],
    [15, 0.63, 0.89],
    [16, 0.37, 0.89],
  ])
    Object.assign(d.p[i], { x, y, visibility: 1 });
  return { ...d, t, h: [], handAge: 0, cue: quiet };
}
const d = frame(0);
const base = {
  ...features(d.p, d.w, opt.aspect),
  lean: 0.6,
  reach: [0.45, 0.45],
  head: 0.7,
  faceY: 0.66,
  span: 0.34,
};
function hand(x, y, tilt = 0) {
  const a = Array.from({ length: 21 }, () => ({ x, y }));
  a[9] = { x: x + tilt, y: y - 0.1 };
  a[5].x += 0.032;
  a[17].x -= 0.032;
  return a;
}
function stream() {
  const m = new Motion();
  return (r) => m.update(r, base, opt);
}
function burst(t, x) {
  return {
    ...frame(t),
    cue: {
      ...quiet,
      front: 1,
      score: 0.92,
      axis: x,
      x,
      height: 0.73,
      detail: 600,
    },
  };
}
test("Cropped elbows allow repeated jabs after retraction without double counting a burst", () => {
  for (const [x, side] of [
    [0.65, "Left"],
    [0.35, "Right"],
  ]) {
    const run = stream();
    run(frame(0));
    assert.equal(run(burst(70, x)).strike, side + " straight");
    assert.equal(run(burst(145, x)).strike, "");
    run(frame(230));
    run(frame(290));
    assert.equal(run(burst(390, x)).strike, side + " straight");
  }
});
test("Two descending face samples detect a shallow duck, then release", () => {
  const run = stream();
  run(frame(0));
  for (const t of [70, 140]) {
    const f = frame(t);
    f.p[0].y += 0.14;
    f.p[7].y += 0.1;
    f.p[8].y += 0.1;
    assert.equal(run(f).dodge, t === 70 ? "" : "Duck");
  }
  assert.equal(run(frame(220)).dodge, "");
});
test("Lateral head and torso travel plus a dip produces a directional weave", () => {
  for (const s of [-1, 1]) {
    const run = stream();
    run(frame(0));
    let a;
    for (const t of [70, 140, 210]) {
      const f = frame(t);
      f.p.forEach((v) => (v.x += s * 0.15));
      for (const i of [0, 7, 8]) f.p[i].y += 0.14;
      a = run(f);
    }
    assert.equal(a.dodge, s === 1 ? "Left weave" : "Right weave");
  }
});
test("A fresh high guard can bridge a short missing pose, without scoring", () => {
  const run = stream(),
    f = frame(0);
  f.h = [hand(0.55, 0.68), hand(0.45, 0.68)];
  assert.equal(run(f).guardLabel, "High guard");
  const lost = { ...burst(70, 0.67), p: null, w: null, h: f.h };
  const bridge = run(lost);
  assert.equal(bridge.tracking, "Estimated");
  assert.equal(bridge.strike, "");
  assert.equal(run({ ...lost, t: 510 }), null);
  assert.equal(
    summarize([{ status: "Estimated", gap: [null, null], ms: 70 }]).bridged,
    1,
  );
});
test("Low guard, cross and single cover stay distinct", () => {
  const run = stream(),
    f = frame(0);
  f.h = [hand(0.66, 0.98), hand(0.34, 0.98)];
  assert.equal(run(f).guardLabel, "Low guard");
  const c = burst(100, 0.63);
  c.p[15] = { x: 0.54, y: 0.52 };
  c.p[16] = { x: 0.46, y: 0.52 };
  c.h = [hand(0.44, 0.39, -0.065)];
  const a = run(c);
  assert.equal(a.guardLabel, "Cross guard");
  assert.equal(a.strike, "");
  assert.ok(a.q[15].x < a.q[16].x);
  const solo = frame(450);
  solo.h = [hand(0.59, 0.74)];
  solo.p[16].y = 1.38;
  assert.equal(run(solo).guardLabel, "Left cover");
});
test("A rising wrist with a visible support hand yields a single uppercut", () => {
  const run = stream();
  const first = frame(0);
  first.p[15].y = 1.16;
  first.cue = { ...quiet, height: 0.81 };
  run(first);
  const f = frame(75);
  f.h = [hand(0.36, 0.87)];
  f.p[15].y = 0.7;
  f.cue = { ...quiet, height: 0.79, axis: 0.63, score: 0.65, front: 0.55 };
  assert.equal(run(f).strike, "Left uppercut");
  assert.equal(run({ ...f, t: 150 }).strike, "");
});
test("A missing wrist alone never scores a punch", () => {
  const run = stream();
  for (let t = 0; t < 1000; t += 65) {
    const f = frame(t);
    f.p[15].y = t < 150 ? 0.1 : -0.2;
    const a = run(f);
    assert.equal(a.strike, "");
    assert.ok(a.q.every((v) => v.toArray().every(Number.isFinite)));
  }
});

test("Keep alternating fast punches separate after a missing sample", () => {
  for (const period of [52, 69, 84]) {
    const run = stream(),
      hits = [];
    for (let i = 0; i < 26; i++) {
      if (i % 4 === 2) continue;
      const j = [3, 9, 15, 21].indexOf(i);
      const a = run(
        j < 0 ? frame(i * period) : burst(i * period, j % 2 ? 0.33 : 0.67),
      );
      if (a.strike) hits.push(a.strike[0]);
    }
    assert.equal(hits.join(""), "LRLR");
  }
});
test("Joined fists stay stable through optical noise without inventing a duck", () => {
  const run = stream();
  for (let i = 0; i < 30; i++) {
    const f = i % 5 === 0 ? burst(i * 70, 0.56) : frame(i * 70);
    f.p[15].x = 0.55;
    f.p[16].x = 0.45;
    f.p[15].y = f.p[16].y = 0.7;
    f.h = [hand(0.55, 0.71), hand(0.45, 0.71)];
    const a = run(f);
    assert.equal(a.guardLabel, "High guard");
    assert.equal(a.strike, "");
    assert.equal(a.dodge, "");
  }
});
test("Border estimates expire without refreshing their own timestamp", () => {
  const run = stream();
  run(frame(0));
  for (const t of [100, 300, 500, 700, 800]) {
    const f = frame(t);
    f.p[11].y = 1.02;
    const a = run(f);
    if (t <= 750) {
      assert.equal(a.tracking, "Estimated");
      assert.equal(a.strike, "");
    } else assert.equal(a, null);
    assert.equal(f.p[11].y, 1.02);
  }
});
test("No pose and no guard only bridge a short interval", () => {
  const run = stream();
  run(frame(0));
  assert.equal(run({ t: 100, cue: quiet }).tracking, "Estimated");
  assert.equal(run({ t: 180, cue: quiet }), null);
});

test("Fast same-hand double needs a measured return, on either side", () => {
  for (const x of [0.35, 0.65]) {
    for (const retract of [false, true]) {
      const run = stream();
      run(frame(0));
      assert.ok(run(burst(60, x)).strike);
      const r = frame(180);
      if (retract) r.cue = { ...quiet, before: 610, detail: 940, front: 0.14 };
      run(r);
      assert.equal(Boolean(run(burst(290, x)).strike), retract);
    }
  }
});
test("Moderate lens approach requires elbow drive and support", () => {
  for (const drive of [true, false]) {
    const run = stream();
    const start = frame(0);
    start.cue = { ...quiet, front: 0.22, axis: 0.64 };
    run(start);
    const f = frame(70);
    f.h = [hand(0.37, 0.8)];
    if (drive) f.p[13].y -= 0.13;
    f.cue = {
      ...quiet,
      axis: 0.63,
      front: 0.54,
      height: 0.68,
      score: 0.62,
      detail: 825,
    };
    assert.equal(run(f).strike, drive ? "Left straight" : "");
  }
});

test("Visible shoulders allow a dip behind a steady raised block", () => {
  const run = stream();
  for (let i = 0; i < 8; i++) {
    const f = frame(i * 70);
    f.h = [hand(0.55, 0.46), hand(0.45, 0.46)];
    if (i >= 5) {
      f.p[0].y += 0.06;
      for (const j of [7, 8]) f.p[j].y += 0.06;
    }
    assert.equal(run(f).dodge, i >= 5 ? "Duck" : "");
  }
});
