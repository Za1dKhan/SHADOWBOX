import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../web/demo.mjs";
import { Motion, features } from "../web/motion.mjs";
const opt = { aspect: 16 / 9, ms: 38, upper: true, gain: 1, conf: 0.5 };
function sample(t, dy = 0) {
  const packet = demo(2356);
  packet.t = t;
  for (const p of packet.p) p.y += 0.39 + dy;
  for (const i of [13, 14]) packet.p[i].y = 0.755 + dy;
  for (const i of [15, 16]) packet.p[i].y = 0.91 + dy;
  return packet;
}
const start = sample(0, -0.13);
const base = { ...features(start.p, start.w, opt.aspect), lean: 0.8 };
function settle() {
  const m = new Motion();
  for (let t = 0; t < 1000; t += 50) m.update(sample(t), base, opt);
  return m;
}
test("Step back to neutral, duck, recover and resume after a gap", () => {
  const m = settle();
  for (const [t, y, label] of [
    [1000, 0, ""],
    [1100, 0.14, "Duck"],
    [1160, 0, ""],
    [1600, 0, ""],
    [3900, 0, ""],
  ]) {
    assert.equal(m.update(sample(t, y), base, opt).dodge, label);
  }
});
for (const j of [0, 1])
  test("Distant straight, hold, return and repeat " + j, () => {
    const m = settle(),
      events = [];
    for (let t = 1000; t < 2000; t += 50) {
      const r = sample(t);
      for (const i of [15, 16]) r.p[i].y = 0.565;
      if (t >= 1150 && (t < 1550 || t >= 1750)) {
        r.p[13 + j].y = 0.6;
        r.p[15 + j].y = 0.51;
      }
      const a = m.update(r, base, opt);
      if (a.strike) events.push([t, a.strike]);
    }
    const expected = j ? "Right straight" : "Left straight";
    assert.deepEqual(events, [
      [1150, expected],
      [1750, expected],
    ]);
  });

test("Brief reversed shoulders do not create a strike or overwrite the good frame", () => {
  const m = settle();
  const good = m.distant.lastGood;
  assert.equal(good, 950);
  for (const t of [1000, 1050]) {
    const r = sample(t);
    [r.p[11], r.p[12]] = [r.p[12], r.p[11]];
    const result = m.update(r, base, opt);
    assert.ok(!result.strike);
    assert.equal(m.distant.lastGood, good);
  }
  m.update(sample(1100), base, opt);
  assert.equal(m.distant.lastGood, 1100);
});
