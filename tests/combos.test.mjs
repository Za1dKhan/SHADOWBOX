import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../web/demo.mjs";
import { features, Motion } from "../web/motion.mjs";

const options = { aspect: 16 / 9, upper: true, gain: 1, ms: 38, conf: 0.5 };
const frame = (t) => ({ ...demo(2356), t });
const neutral = frame(0);
const base = {
  ...features(neutral.p, neutral.w, options.aspect),
  lean: 0.8,
  reach: [0.55, 0.55],
};
function stream(settings = {}) {
  const motion = new Motion();
  return (d) => motion.update(d, base, { ...options, ...settings });
}
for (const fps of [15, 20, 30, 60]) {
  test("Double jab and alternating combo at " + fps + " FPS", () => {
    const run = stream(),
      events = [];
    for (let i = 0; i < fps * 1.6; i++) {
      const t = (i * 1000) / fps,
        d = frame(t);
      for (const j of [0, 1]) {
        const peaks = j ? [650, 1050] : [250, 450, 850, 1250];
        const extension = Math.max(
          0,
          ...peaks.map((x) => 1 - Math.abs(t - x) / 100),
        );
        d.w[15 + j].z = -0.235 - 0.33 * extension;
      }
      const pose = run(d);
      if (pose.strike) events.push(pose.strike);
    }
    assert.deepEqual(
      events,
      ["Left", "Left", "Right", "Left", "Right", "Left"].map(
        (side) => side + " straight",
      ),
    );
  });
}
test("An extended glove does not repeat and a return restores the guard", () => {
  const run = stream();
  run(frame(0));
  for (let t = 50; t <= 500; t += 50) {
    const d = frame(t);
    d.w[15].z = -0.56;
    assert.equal(run(d).strike, t === 50 ? "Left straight" : "");
  }
  assert.equal(run(frame(550)).action, "High guard");
});
test("Returning to guard or dodging immediately replaces a punch label", () => {
  for (const dodge of [true, false]) {
    const run = stream();
    run(frame(0));
    const d = frame(70);
    d.w[15].z = -0.56;
    assert.equal(run(d).strike, "Left straight");
    const r = frame(140);
    if (dodge) r.p.forEach((v) => (v.x += base.span * 0.25));
    assert.equal(run(r).action, dodge ? "Left dodge" : "High guard");
  }
});
test("Head slips, threshold hysteresis and returning to center", () => {
  for (const sign of [1, -1]) {
    const run = stream({ gain: 0.6 });
    run(frame(0));
    for (const [t, amount, on] of [
      [50, 0.32, true],
      [100, 0.24, true],
      [150, 0.1, false],
    ]) {
      const d = frame(t);
      for (let i = 0; i <= 10; i++) d.p[i].x += sign * base.span * amount;
      const a = run(d);
      assert.equal(
        a.dodge,
        on ? (sign > 0 ? "Left dodge" : "Right dodge") : "",
      );
      assert.equal(a.guardLabel, "High guard");
      assert.equal(a.strike, "");
      if (t === 50) assert.ok(a.q[0].x * sign > 0.025);
    }
  }
});
test("A nose turn or a single moving shoulder alone is not a dodge", () => {
  const run = stream();
  run(frame(0));
  const d = frame(50);
  d.p[0].x += 0.06;
  d.p[11].x += 0.06;
  assert.equal(run(d).dodge, "");
});
test("Duck follows vertical travel independently of gain", () => {
  const run = stream({ gain: 0.5 });
  run(frame(0));
  const d = frame(90);
  d.p.forEach((v) => (v.y += base.span * options.aspect * 0.33));
  assert.equal(run(d).dodge, "Duck");
});
test("A short wrist dropout preserves guard and a long one releases it", () => {
  const run = stream();
  run(frame(0));
  for (const t of [45, 130]) {
    const d = frame(t);
    d.p[15].visibility = 0.1;
    assert.equal(run(d).guardLabel, t === 45 ? "High guard" : "");
  }
});
test("Raising both gloves beside the cheeks is a block, not an uppercut", () => {
  const run = stream();
  for (const t of [0, 90]) {
    const d = frame(t);
    for (const j of [0, 1]) {
      const x = j ? -0.18 : 0.18;
      d.w[15 + j].x = x;
      d.w[15 + j].y = t ? -0.1 : 0.15;
      d.p[15 + j].x = d.p[0].x + x * 0.34;
      d.p[15 + j].y = d.p[11].y + (t ? -0.06 : 0.08);
    }
    const a = run(d);
    assert.equal(a.strike, "");
    assert.equal(a.guardLabel, t ? "High guard" : "Low guard");
  }
});

test("Neutral hold replaces stale camera offsets without changing reach", async () => {
  const { centerProfile } = await import("../web/motion.mjs");
  const stale = {
    ...base,
    y: base.y - 0.2,
    faceX: undefined,
    faceY: undefined,
  };
  const sample = frame(0);
  const old = new Motion().update(sample, stale, options);
  assert.equal(old.dodge, "Duck");
  const fixed = centerProfile(stale, [base, base, { ...base, y: 0.98 }]);
  assert.deepEqual(fixed.reach, base.reach);
  assert.equal(new Motion().update(sample, fixed, options).dodge, "");
  assert.equal(centerProfile(stale, [base]), stale);
});
test("An elbow just below the camera edge can lift into a seated jab", () => {
  const run = stream();
  for (const t of [0, 65, 125]) {
    const d = frame(t),
      unit = base.span * options.aspect;
    for (const j of [0, 1]) {
      d.p[11 + j].y = 0.94;
      d.p[13 + j].y = 0.94 + unit * (j === 0 && t === 125 ? 0.23 : 0.46);
      d.p[15 + j].y = 0.94 - unit * (j === 0 && t === 125 ? 0.43 : 0.16);
    }
    const a = run(d);
    assert.equal(a.strike, t === 125 ? "Left straight" : "");
  }
});
test("A glove that reappears while extended does not score twice", () => {
  const run = stream();
  run(frame(0));
  for (const t of [60, 125, 220, 320, 410]) {
    const d = frame(t);
    d.w[15].z = -0.57;
    if (t > 60 && t < 410) d.p[15].visibility = 0.1;
    assert.equal(run(d).strike, t === 60 ? "Left straight" : "");
  }
});

for (const j of [0, 1]) {
  test(
    "Visible elbow confirms a short off-camera straight on side " + j,
    () => {
      const run = stream();
      run(frame(0));
      const start = frame(45);
      start.w[15 + j].z = -0.324;
      const first = run(start);
      assert.equal(first.strike, "");
      for (const t of [90, 135, 215]) {
        const d = frame(t);
        d.p[15 + j].x = j ? -0.1 : 1.1;
        d.w[15 + j].z = -3;
        d.w[13 + j].z = -0.26;
        d.p[13 + j].y = d.p[11 + j].y + 0.03;
        const a = run(d);
        assert.equal(a.estimated[j], t < 200);
        assert.equal(
          a.strike,
          t === 90 ? (j ? "Right straight" : "Left straight") : "",
        );
        assert.ok(a.q[15 + j].distanceTo(a.q[11 + j]) <= 0.71);
        if (t === 90) assert.ok(a.q[15 + j].z > first.q[15 + j].z + 0.09);
      }
      const back = run(frame(255));
      assert.equal(back.estimated[j], false);
      assert.equal(back.strike, "");
      assert.ok(back.q[15 + j].z < 0.3);
    },
  );
}
test("Off-screen wrist without elbow confirmation cannot score", () => {
  const run = stream();
  run(frame(0));
  const move = frame(40);
  move.w[15].z = -0.32;
  const before = run(move);
  for (const t of [80, 140, 220]) {
    const d = frame(t);
    d.p[15].y = 1.25;
    d.p[13].y = 1.1;
    const a = run(d);
    assert.equal(a.strike, "");
    assert.equal(a.estimated[0], t < 200);
    if (t === 80) assert.ok(a.q[15].z > before.q[15].z);
  }
});
test("Stationary guard and in-frame confidence loss cannot create extrapolated strikes", () => {
  const run = stream();
  for (const t of [0, 45, 90, 135]) {
    const d = frame(t);
    if (t === 90) d.p[15].x = 1.1;
    if (t === 135) d.p[15].visibility = 0;
    const a = run(d);
    assert.equal(a.strike, "");
    assert.equal(a.estimated[0], false);
  }
});
test("A fast visible wrist follows measured travel within one frame at 60 FPS", () => {
  const run = stream();
  run(frame(0));
  const d = frame(1000 / 60);
  d.w[15].z = -0.316;
  const a = run(d);
  assert.ok(Math.abs(a.q[15].z - 0.316) < 0.005);
  assert.ok(Math.abs(a.gloveSpeed[0] - 4.86) < 0.3);
});

function coverFrame(t) {
  const d = frame(t);
  d.handAge = 0;
  d.h = [1, -1].map((sign) => {
    const x = base.x + sign * base.span * 0.16;
    return Array.from({ length: 21 }, (_, i) => ({
      x,
      y: base.head + (i === 0 ? 0.033 : 0),
    }));
  });
  return d;
}
test("Independent knuckles stabilize a tight guard across wrist dropouts and swapped hand order", () => {
  const run = stream();
  run(coverFrame(0));
  const start = run(coverFrame(110));
  assert.equal(start.covered, true);
  for (let i = 1; i <= 10; i++) {
    const d = coverFrame(110 + 60 * i);
    if (i % 2) d.h.reverse();
    d.p[15 + (i % 2)].y = 1.4;
    d.w[16 - (i % 2)].z = -0.68;
    const a = run(d);
    assert.equal(a.strike, "");
    assert.equal(a.guardLabel, "High guard");
    for (const k of [13, 14, 15, 16])
      assert.ok(a.q[k].distanceTo(start.q[k]) < 0.002);
    assert.ok(a.q[15].distanceTo(a.q[16]) >= 0.179);
  }
});
test("Mutual occlusion is bounded and repeated hand packets cannot start a hold", () => {
  const run = stream();
  run(coverFrame(0));
  const stale = coverFrame(120);
  stale.handAge = 120;
  assert.equal(run(stale).covered, false);
  assert.equal(run(coverFrame(170)).covered, true);
  for (const t of [250, 360, 510]) {
    const d = frame(t);
    d.p[15].y = d.p[16].y = 1.3;
    assert.equal(run(d).covered, t < 500);
  }
});
test("A block releases when the gloves lower or a jab starts", () => {
  for (const jab of [true, false]) {
    const run = stream();
    run(coverFrame(0));
    assert.equal(run(coverFrame(120)).covered, true);
    const d = frame(185);
    if (jab) {
      d.p[13].y = d.p[11].y + 0.02;
      d.w[15].z = -0.55;
    } else d.p[15].y = d.p[16].y = base.y + 0.14;
    const a = run(d);
    assert.equal(a.covered, false);
    assert.equal(a.strike, jab ? "Left straight" : "");
  }
});
test("A deep lateral slip retains its side while the head drops", () => {
  const run = stream();
  run(frame(0));
  const d = frame(75);
  d.p.forEach((v) => {
    v.x += base.span * 0.58;
    v.y += base.span * options.aspect * 0.33;
  });
  assert.equal(run(d).dodge, "Left dodge");
});
