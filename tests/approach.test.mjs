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

const incoming = (j) => ({
  x: b.x + (j ? -1 : 1) * b.span * 0.42,
  y: 0.48,
  score: 0.95,
  axis: b.x + (j ? -1 : 1) * b.span * 0.42,
  height: 0.48,
  front: 1.22,
  before: 1600,
  detail: 1200,
});
const quiet = { score: 0.02, front: 0, detail: 1600, before: 1600 };
function punch(t, j) {
  const f = frame(t);
  f.p[15 + j].y = 1.3;
  f.cue = incoming(j);
  return f;
}
test("The forward evidence distinguishes lost texture from revealed texture", () => {
  const a = new Approach(),
    sharp = pixels(),
    smooth = pixels();
  for (let y = 12; y < 40; y++)
    for (let x = 30; x < 60; x++) {
      const i = (96 * y + x) * 4;
      sharp.fill((x + y) % 2 ? 20 : 200, i, i + 3);
    }
  a.sample(sharp, 0, box);
  const toward = a.sample(smooth, 160, box);
  const away = a.sample(sharp, 320, box);
  assert.ok(toward.front > 1 && toward.front > away.front);
  assert.ok(toward.before > toward.detail);
});
for (const j of [0, 1]) {
  test(
    "An approaching fist stays extended through lost detail and returns once " +
      j,
    () => {
      const m = new Motion();
      m.update(frame(0), b, opt);
      const d = punch(100, j);
      d.h = [[d.p[15 + j]]];
      assert.equal(m.update(d, b, opt).closeSide, j);
      for (const t of [165, 220, 275, 330, 390]) {
        const f = punch(t, j);
        f.cue = { ...quiet, detail: 1200, before: 1200 };
        const a = m.update(f, b, opt);
        assert.equal(a.strike, "");
        assert.ok(a.q[15 + j].z - a.chest.z > 0.5);
        assert.equal(a.guardLabel, "");
      }
      const back = m.update(
        { ...frame(440), cue: { ...quiet, before: 1100 } },
        b,
        opt,
      );
      assert.equal(back.strike, "");
      assert.ok(back.q[15 + j].z - back.chest.z < 0.4);
    },
  );
  test("A new optical double jab needs a corroborated return " + j, () => {
    for (const measured of [true, false]) {
      const m = new Motion();
      m.update(frame(0), b, opt);
      m.update(punch(100, j), b, opt);
      const back = frame(300);
      back.cue = quiet;
      back.h = measured ? [[back.p[15 + j]]] : [];
      m.update(back, b, opt);
      const a = m.update(punch(410, j), b, opt);
      assert.equal(a.closeSide, measured ? j : -1);
    }
  });
}
test("A corrupted shoulder frame cannot invert the boxer before a punch", () => {
  const m = new Motion();
  const first = m.update(frame(0), b, opt);
  const d = frame(55);
  for (const points of [d.p, d.w])
    [points[11], points[12]] = [points[12], points[11]];
  const a = m.update(d, b, opt);
  assert.equal(a.strike, "");
  assert.ok(a.q[11].distanceTo(first.q[11]) < 0.001);
  const next = m.update(punch(105, 0), b, opt);
  assert.ok(next.q[11].x > next.q[12].x && next.q[15].x > next.chest.x);
});
test("A central wrist after mutual occlusion holds a block and releases on lowering", () => {
  const m = new Motion();
  m.update(frame(0), b, opt);
  const lost = frame(55);
  lost.p[15].y = lost.p[16].y = 1.4;
  m.update(lost, b, opt);
  for (const t of [110, 160, 220, 275]) {
    const d = frame(t);
    d.p[15].x = b.x + 0.1 * b.span;
    d.p[15].y = b.head;
    d.p[16].y = 1.31;
    d.w[15].z = -0.62;
    const a = m.update({ ...d, cue: quiet }, b, opt);
    assert.equal(a.guardLabel, "High guard");
    assert.equal(a.strike, "");
    assert.ok(a.q[15].distanceTo(a.q[16]) >= 0.179);
  }
  const down = frame(335);
  down.p[15].y = down.p[16].y = b.y + 0.16;
  assert.equal(m.update({ ...down, cue: quiet }, b, opt).covered, false);
});

test("A fast change over a closing guard cannot score from a lost wrist", () => {
  const m = new Motion();
  m.update(frame(0), b, opt);
  const hidden = frame(50);
  hidden.p[15].y = hidden.p[16].y = 1.3;
  m.update(hidden, b, opt);
  const block = frame(110);
  block.p[15].x = b.x + 0.12 * b.span;
  block.p[15].y = b.head;
  block.p[16].y = 1.3;
  block.cue = { ...incoming(0), front: 0.76, score: 0.8 };
  const a = m.update(block, b, opt);
  assert.equal(a.strike, "");
  assert.equal(a.guardLabel, "High guard");
});
test("A crossed pair waits for direction before committing a close punch", () => {
  const m = new Motion();
  m.update(frame(0), b, opt);
  const d = frame(100);
  d.cue = { ...incoming(0), axis: b.x };
  [d.p[15], d.p[16]] = [d.p[16], d.p[15]];
  assert.equal(m.update(d, b, opt).strike, "");
  assert.equal(m.update(punch(150, 1), b, opt).strike, "Right straight");
});
