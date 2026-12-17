import { test } from "node:test";
import assert from "node:assert/strict";
import { Approach } from "../web/approach.mjs";
import { Motion, features } from "../web/motion.mjs";
import { demo } from "../web/demo.mjs";

const opt = { aspect: 16 / 9, upper: true, gain: 1, ms: 38, conf: 0.5 };
const frame = (t) => ({ ...demo(2356), t, handAge: 20 });
const b = { ...features(frame(0).p, frame(0).w, opt.aspect), lean: 0.8 };
const box = { x: 0, y: 0, w: 1, h: 1 };
const pixels = () => new Uint8ClampedArray(96 * 54 * 4).fill(110);
function blob() {
  const a = pixels();
  for (let y = 20; y < 41; y++)
    for (let x = 39; x < 60; x++)
      a.fill(30, 4 * (y * 96 + x), 4 * (y * 96 + x + 1));
  return a;
}
test("Uniform exposure changes, crop changes and stale frames are ignored", () => {
  for (const [data, t, bounds] of [
    [pixels().fill(190), 170, box],
    [blob(), 175, { ...box, w: 0.8 }],
    [blob(), 320, box],
    [pixels(), 130, box],
  ]) {
    const a = new Approach();
    a.sample(pixels(), 0, box);
    assert.equal(a.sample(data, t, bounds), null);
  }
});
for (const j of [0, 1]) {
  test(
    "Central occlusion scores one straight and extends the correct arm " + j,
    () => {
      const m = new Motion(),
        detector = new Approach();
      detector.sample(pixels(), 0, box);
      m.update(frame(0), b, opt);
      const cue = detector.sample(blob(), 170, box);
      assert.ok(cue.score > 0.9);
      for (const t of [170, 235, 300]) {
        const d = frame(t);
        d.cue = cue;
        d.h = [[d.p[16 - j]]];
        d.p[15 + j].y = 1.4;
        d.w[15 + j].z = 0.4;
        const a = m.update(d, b, opt);
        assert.equal(
          a.strike,
          t === 170 ? (j ? "Right straight" : "Left straight") : "",
        );
        assert.ok(a.q[15 + j].z - a.chest.z > 0.5);
        assert.ok(a.q[16 - j].z - a.chest.z < 0.45);
      }
      const back = m.update(frame(400), b, opt);
      assert.equal(back.strike, "");
      assert.ok(back.q[15 + j].z < 0.35);
    },
  );
}
test("Image changes without a displaced wrist or during a slip cannot score", () => {
  for (const slip of [true, false]) {
    const m = new Motion();
    m.update(frame(0), b, opt);
    const d = frame(165);
    d.cue = { x: 0.55, y: 0.5, score: 0.98 };
    if (slip) {
      d.p.forEach((p) => (p.x += 0.12));
      d.p[15].y = 1.3;
    }
    const pose = m.update(d, b, opt);
    assert.equal(pose.strike, "");
    assert.equal(pose.closeSide, -1);
  }
});
