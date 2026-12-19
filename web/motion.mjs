import { Distant } from "./distant.mjs";
import { Cropped } from "./cropped.mjs";
import { Gestures } from "./gestures.mjs";
import { LensJab } from "./approach.mjs";
import {
  alignLateral,
  depthFit,
  response,
  WristHistory,
  refineHands,
  recoverWrists,
  SeatedReach,
  EdgeMotion,
  GuardPair,
} from "./tracking.mjs";
import { Vector3 as V } from "./vendor/three.mjs";
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mid = (a, b) => a.clone().lerp(b, 0.5);
export const dist = (a, b) => a.distanceTo(b);
export const valid = (p, i, c = 0.5) =>
  !!p?.[i] &&
  (p[i].visibility ?? 1) >= c &&
  [p[i].x, p[i].y].every((n) => n >= 0 && n <= 1);
export function scan(p, c = 0.5) {
  return Object.entries({
    Head: [0],
    Shoulders: [11, 12],
    "L arm": [13, 15],
    "R arm": [14, 16],
    Torso: [11, 12, 23, 24],
    Hips: [23, 24],
    Legs: [25, 26, 27, 28],
  }).map(([name, ids]) => [name, ids.every((i) => valid(p, i, c))]);
}
// Keep bone lengths fixed. Project the observed elbow into the plane normal to the reach.
export function ik(a, hint, target, l, r, pole = new V(0, -1, -0.3)) {
  const axis = target.clone().sub(a);
  const d = clamp(axis.length(), Math.abs(l - r) + 0.025, (l + r) * 0.998);
  if (axis.length() < 0.0001) axis.set(0, 0, 1);
  axis.normalize();
  const bend = hint.clone().sub(a).projectOnPlane(axis);
  if (bend.length() < 0.018) bend.copy(pole).projectOnPlane(axis);
  if (bend.length() < 0.001) bend.set(1, 0, 0).projectOnPlane(axis);
  const x = (l * l - r * r + d * d) / (2 * d);
  return [
    a
      .clone()
      .addScaledVector(axis, x)
      .addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, l * l - x * x))),
    a.clone().addScaledVector(axis, d),
  ];
}
export const steps = [
  "Stand naturally",
  "Spread both arms to the sides",
  "Raise both hands above your eyes",
  "Bring both hands beside your cheeks",
  "Reach left hand toward camera",
  "Reach right hand toward camera",
  "Lean to your left",
  "Lean to your right",
  "Return to center",
];
export function features(p, w, aspect) {
  const a = w.map((v) => new V(v.x, -v.y, -v.z));
  const span = Math.max(0.06, Math.abs(p[11].x - p[12].x));
  return {
    x: (p[11].x + p[12].x) / 2,
    y: (p[11].y + p[12].y) / 2,
    head: p[0].y,
    faceX: (p[7].x + p[8].x) / 2,
    faceY: (p[7].y + p[8].y) / 2,
    span,
    width: dist(a[11], a[12]),
    arms: [11, 12].map((i) => dist(a[i], a[i + 2]) + dist(a[i + 2], a[i + 4])),
    torso: dist(mid(a[11], a[12]), mid(a[23], a[24])),
    height: (Math.max(p[27].y, p[28].y) - p[0].y) / aspect,
    reach: [11, 12].map((i) => a[i + 4].z - a[i].z),
  };
}
export function accepts(i, p, f, b) {
  const dx = (f.x - (b?.x ?? f.x)) / (b?.span || f.span);
  return [
    true,
    p[15].x - p[16].x > 1.95 * f.span,
    [15, 16].every((k) => p[k].y < p[0].y),
    [15, 16].every(
      (k) =>
        Math.abs(p[k].x - p[0].x) < 0.87 * f.span &&
        Math.abs(p[k].y - p[0].y) < 0.54 * f.span,
    ),
    f.reach[0] > 0.49 * f.arms[0],
    f.reach[1] > 0.49 * f.arms[1],
    dx > 0.18,
    dx < -0.18,
    Math.abs(dx) < 0.15,
  ][i];
}
// Recenter only during the instructed neutral hold. Preserve measured limb lengths.
export function centerProfile(base, samples) {
  if (samples.length < 3) return base;
  const result = { ...base };
  for (const key of ["x", "y", "faceX", "faceY", "head"]) {
    const values = samples.map((f) => f[key]).sort((a, b) => a - b);
    if (!values.every(Number.isFinite)) return base;
    result[key] = values[Math.floor(values.length / 2)];
  }
  return result;
}
export function profile(samples) {
  const b = samples[0];
  return {
    ...b,
    arms: samples[1].arms,
    reach: [samples[4].reach[0], samples[5].reach[1]],
    lean: clamp((samples[6].x - samples[7].x) / b.span, 0.45, 1.6),
    guard: samples[3].reach,
    depthGain: [0, 1].map((j) =>
      depthFit(
        samples[3].reach[j],
        samples[4 + j].reach[j],
        samples[1].arms[j],
      ),
    ),
  };
}
export function smooth(dt, ms) {
  return 1 - Math.exp(-dt / Math.max(1, ms));
}
export class Motion {
  constructor() {
    this.last = -Infinity;
    this.prev = [];
    this.limbs = [];
    this.seen = [-Infinity, -Infinity];
    this.wristSeen = [-Infinity, -Infinity];
    this.history = new WristHistory();
    this.reaches = [new SeatedReach(), new SeatedReach()];

    this.traces = [[], []];
    this.until = 0;
  }
  update({ p, w, t, h, handAge, cue }, b, opt) {
    if (t <= this.last) return null;
    const c = opt.conf;
    // A seated user's neutral forearms can be below the bottom border.
    if (cue) this.lastOptical = t;
    const cropped =
      t - this.lastOptical < 900 &&
      opt.upper &&
      b.y + 0.32 * b.span * opt.aspect > 1 &&
      b.head > 0.52;
    const missing = ![11, 12].every((i) => valid(p, i, c));
    // Reject another person's pose and anatomically collapsed detections.
    // A confident MediaPipe packet can still contain the wrong person.
    // Only enable this lock in the distant upper-body mode.
    const lock = opt.upper && !cropped && b.y > .33 && b.span < .215 &&
      b.y + .55 * b.span * opt.aspect < 1;
    if (lock && this.safePose) {
      const center = p && !missing ? (p[11].x + p[12].x) / 2 : NaN;
      const shoulderY = p && !missing ? (p[11].y + p[12].y) / 2 : NaN;
      const span = p && !missing ? (p[11].x - p[12].x) / b.span : NaN;
      const face = !missing && [0, 7, 8].every(i => valid(p, i, c));
      const headGap = face ? (shoulderY - (p[7].y + p[8].y) / 2) /
        (b.span * opt.aspect) : Infinity;
      const lane = this.distant?.base?.x ?? b.x;
      const wrong = !missing && (
        Math.abs(center - lane) > 1.65 * b.span ||
        (Math.abs(center - this.safeCenter) > .90 * b.span &&
          Math.abs(center - lane) > .9 * b.span && t - this.last < 180) ||
        (headGap < .27 && span < .82 && span > 0) ||
        // Touching gloves sometimes makes the detector place the face
        // on the forearms. A sudden neck collapse from a stable high
        // guard is not a duck.
        (this.safePose.guardLabel === "High guard" &&
          headGap < .41 && this.safeHeadGap - headGap > .105 &&
          span < .85 && shoulderY - this.safeShoulderY > .15 * b.span * opt.aspect) ||
        (this.reacquiring && (span < .52 || headGap < Math.min(.40, .8 * this.safeHeadGap)))
      );
      if (wrong || (missing && this.reacquiring)) {
        this.reacquiring = true;
        // Do not feed an unrelated skeleton into motion/strike histories.
        // The last valid pose remains visible but marked as unmeasured.
        return { ...this.safePose, action: "Reacquiring player",
          tracking: "Reacquiring", strike: "", closeSide: -1,
          estimated: [true, true], gloveSpeed: [0, 0] };
      }
      if (!missing && this.reacquiring) {
        // A new valid observation starts a fresh motion history, avoiding
        // a phantom punch from the gap between players.
        this.last = -Infinity;
        this.reacquiring = false;
      }
    }
    if (missing) {
      if (!cropped || !this.source) return null;
      // A shoulder just below the bottom border can invalidate an otherwise
      // sound pose. Use this frame's head and hands when both shoulders
      // remain confident and adjacent to the image. Never refresh the
      // last fully measured timestamp from a projected sample.
      const border =
        w &&
        valid(p, 0, c) &&
        [11, 12].every(
          (i) =>
            p[i]?.visibility > 0.8 &&
            p[i].x >= 0 &&
            p[i].x <= 1 &&
            p[i].y >= 0 &&
            p[i].y < 1.04,
        );
      const limit = border ? 750 : this.source.guard ? 450 : 150;
      if (t - this.source.t > limit) return null;
      if (border)
        p = p.map((v, i) =>
          i === 11 || i === 12 ? { ...v, y: Math.min(v.y, 1) } : v,
        );
      else {
        p = this.source.p;
        w = this.source.w;
      }
    }
    const reset = t - this.last > 300,
      dt = reset ? 33 : Math.max(1, t - this.last);
    this.last = t;

    const raw = w.map((v) => new V(v.x, -v.y, -v.z));
    const center = mid(raw[11], raw[12]);
    const scale = 0.42 / clamp(b.width, 0.28, 0.52);
    const gain = opt.gain;
    const visible = [0, 1].map(
      (j) => valid(p, 13 + j, c) && valid(p, 15 + j, c),
    );
    if (reset) {
      this.fired = [-Infinity, -Infinity];
      this.pair = new GuardPair();
      this.lens = new LensJab();
      this.gestures = new Gestures();
      this.crop = new Cropped();
      this.weave = 0;
      this.duckFrames = 0;
      this.edge = [new EdgeMotion(), new EdgeMotion()];
      this.lostAt = [-Infinity, -Infinity];
      this.cool = [-Infinity, -Infinity];
      this.punches = [null, null];
      this.dodge = "";
      this.guard = "";
      this.guardTime = -Infinity;
      this.history = new WristHistory();
      this.reaches = [new SeatedReach(), new SeatedReach()];
      this.seen = [-Infinity, -Infinity];
      this.wristSeen = [-Infinity, -Infinity];
    }
    if (reset || dt > 180) {
      const neutral = this.distant?.base;
      this.distant = new Distant();
      this.distant.base = neutral;
    }
    // A flipped shoulder pair corrupts both local arm axes. Bridge only
    // a short inversion, without feeding it into strike history.
    const flipped = !reset && p[11].x < p[12].x && t - this.distant.lastGood < 155
    const far =
      opt.upper &&
      !cropped &&
      b.y > 0.33 &&
      b.span < 0.215 &&
      b.y + 0.55 * b.span * opt.aspect < 1 &&
      Number.isFinite(b.faceY)
        ? flipped ? this.distant.frame : this.distant.update(p, w, b, opt, t, h, handAge)
        : null;
    if (far && !flipped) {
      this.distant.lastGood = t
      this.distant.frame = {...far, arms:far.arms.map(a => ({...a, kind:""}))}
    }
    if (far) b = far.base;
    // Verify two distinct hands beside the face across independent hand frames.
    // A single stale hand packet must never override a fast reach.
    const unit = b.span * opt.aspect;
    const view = cropped
      ? this.crop.update({ p, h, t, handAge, cue }, b, opt.aspect, missing)
      : null;
    if (!missing) this.source = { p, w, t, guard: view?.guard };
    const g =
      opt.upper && !cropped && !far
        ? this.gestures.update({ p, h, t, handAge, cue }, b, opt.aspect)
        : null;
    const suppressed =
      g &&
      (g.defense ||
        g.loading.some(Boolean) ||
        g.arc.some(Boolean) ||
        g.held.some(Boolean) ||
        (g.inhibit.every(Boolean) && cue?.score > 0.4));
    const closeSide = view
      ? view.kind === "straight"
        ? view.event
        : -1
      : opt.upper && !far
        ? this.lens.update(
            t,
            p,
            h,
            handAge,
            suppressed ? null : cue,
            b,
            opt.aspect,
            c,
            this.fired,
          )
        : -1;
    if (suppressed) this.lens.active.fill(-Infinity);
    const close = view
      ? [0, 1].map((j) => view.active === j && view.kind === "straight")
      : this.lens.active.map((until) => t < until);
    if (closeSide >= 0) this.pair = new GuardPair();
    const anchors =
      opt.upper && valid(p, 0, c)
        ? this.pair.update(t, p, h, handAge, b.span, opt.aspect, c, cue, b)
        : null;
    let covered =
      !!anchors &&
      !close.some(Boolean) &&
      !g?.held.some(Boolean) &&
      !g?.arc.some(Boolean) &&
      !g?.label &&
      !g?.crossing;
    if (view) covered = false;
    const palms =
      opt.upper && valid(p, 0, c) && h?.length === 2 && Math.abs(handAge) < 150
        ? h.map((hand) => hand[0]).sort((a, b) => b.x - a.x)
        : [];
    const centered =
      palms.length === 2 &&
      palms.every(
        (v, j) =>
          (v.x - p[0].x) * (j ? -1 : 1) > 0.12 * b.span &&
          Math.abs(v.x - p[0].x) < 0.54 * b.span &&
          Math.abs(v.y - p[0].y) < 0.225 * unit,
      );
    const stable =
      centered &&
      !reset &&
      this.palms?.length === 2 &&
      palms.every(
        (v, j) =>
          Math.hypot(
            v.x - this.palms[j].x,
            (v.y - this.palms[j].y) / opt.aspect,
          ) <
          0.105 * b.span,
      );
    if (!stable) this.holdStart = t;
    this.palms = centered ? palms : [];
    const restingGuard = stable && t - this.holdStart >= 160;
    const recovered = opt.upper
      ? recoverWrists(p, h, handAge ?? Infinity, b.span, opt.aspect, (i) =>
          valid(p, i, c),
        )
      : [null, null];
    if (restingGuard)
      for (const j of [0, 1]) {
        const wrist = p[15 + j];
        if (
          p[13 + j].y > 1 &&
          Math.abs(wrist.x - palms[j].x) < 0.25 * b.span &&
          wrist.y - palms[j].y > 0.25 * unit
        )
          recovered[j] = palms[j];
      }
    const wristOK = (j) => valid(p, 15 + j, c) || !!recovered[j];
    for (const j of [0, 1]) {
      const hand = recovered[j];
      if (!hand) continue;
      const unit = 0.42 / (b.span * scale);
      raw[15 + j]
        .copy(center)
        .add(
          new V(
            (hand.x - (p[11].x + p[12].x) / 2) * unit,
            (((p[11].y + p[12].y) / 2 - hand.y) * unit) / opt.aspect,
            0.245 / scale,
          ),
        );
    }
    refineHands(raw, p, h, handAge ?? Infinity, b.span, opt.aspect, scale);
    const { merged, swapped } = this.history.update(raw, visible, t);
    if (opt.upper) alignLateral(raw, p, opt.aspect, c);
    for (let j = 0; j < 2; j++) {
      if (visible[j]) this.seen[j] = t;
      if (!wristOK(j)) this.lostAt[j] = t;
      if (wristOK(j)) this.wristSeen[j] = t;
      if (b.depthGain) {
        const z = raw[15 + j].z - raw[11 + j].z - b.guard[j];
        raw[15 + j].z += Math.max(0, z) * (b.depthGain[j] - 1);
      }
    }

    const drop = [0, 1].map((j) => (p[13 + j].y - p[11 + j].y) / unit);
    const wrists = [0, 1].map((j) => recovered[j] || p[15 + j]);
    const paired =
      opt.upper &&
      wristOK(0) &&
      wristOK(1) &&
      Math.abs(wrists[0].x - wrists[1].x) < 0.68 * b.span &&
      wrists.every(
        (v) =>
          v.y < (p[11].y + p[12].y) / 2 + 0.08 * unit &&
          v.y > p[0].y - 0.42 * unit,
      );
    const compact = wrists.every(
      (v) => Math.abs(v.x - (p[11].x + p[12].x) / 2) < 0.62 * b.span,
    );
    const nearCheeks =
      opt.upper &&
      valid(p, 0, c) &&
      wristOK(0) &&
      wristOK(1) &&
      compact &&
      wrists.every(
        (v) =>
          Math.abs(v.x - p[0].x) < 0.5 * b.span &&
          Math.abs(v.y - p[0].y) < 0.36 * unit,
      );
    const guardingHands =
      opt.upper &&
      h?.length === 2 &&
      Math.abs(handAge) <= 90 &&
      Math.abs(h[0][0].x - h[1][0].x) < 0.65 * b.span &&
      h.every(
        (hand) =>
          Math.abs(hand[0].x - (p[11].x + p[12].x) / 2) < 0.55 * b.span &&
          hand[0].y < b.y + 0.05 * unit,
      );
    const reach = this.reaches.map((state, j) => {
      const i = 11 + j;

      const blocked =
        g?.defense ||
        g?.held.some(Boolean) ||
        !!g?.label ||
        (covered && this.pair.raised) ||
        (guardingHands && Math.abs(handAge) < 45) ||
        !opt.upper ||
        merged ||
        swapped ||
        !!recovered[j] ||
        !valid(p, i + 4, c) ||
        !(
          valid(p, i + 2, Math.max(0.3, c * 0.65)) ||
          (p[i + 2].visibility >= c &&
            p[i + 2].y > 1 &&
            p[i + 2].y < 1 + 0.16 * unit &&
            Math.abs(p[i + 2].x - p[i].x) < 0.8 * b.span)
        ) ||
        (paired && Math.abs(drop[0] - drop[1]) < 0.12);
      const r = state.update(
        t,
        drop[j],
        drop[1 - j],
        (p[i + 4].x - p[i].x) / b.span,
        (p[i + 4].y - p[i].y) / unit,
        (p[i].z - p[i + 4].z) / b.span,
        blocked,
        p[i].y > 0.76 && p[i + 2].y > 0.88 && !restingGuard,
      );
      if (
        r.start &&
        covered &&
        nearCheeks &&
        wrists.every((v, k) => v.y < p[11 + k].y - 0.28 * unit)
      ) {
        r.start = r.extended = false;
        state.active = false;
      }
      if (r.start && covered) {
        covered = false;
        this.pair = new GuardPair();
      }
      if (r.extended) {
        const extension = clamp(
          0.96 - 0.85 * Math.max(0, drop[j] - 0.15),
          0.68,
          0.96,
        );
        raw[i + 4].z = Math.max(
          raw[i + 4].z,
          raw[i].z + (extension * clamp(b.arms[j] * scale, 0.52, 0.71)) / scale,
        );
      }
      return r;
    });
    // A bent arm with a palm at the cheek can have exaggerated monocular
    // depth, especially when the lower frame cuts off the elbow.
    if ((nearCheeks || restingGuard) && !reach.some((r) => r.extended)) {
      for (const j of [0, 1]) {
        const i = 15 + j;
        if (
          restingGuard ||
          (drop[j] > 0.34 &&
            p[i - 2].y - wrists[j].y > 0.45 * unit &&
            (p[i - 2].y > 1 || (h?.length === 2 && Math.abs(handAge) < 150)))
        ) {
          raw[i].z = Math.min(raw[i].z, center.z + 0.36 / scale);
        }
      }
    }
    const root = new V(
      clamp(
        ((((p[11].x + p[12].x) / 2 - b.x) * 0.42) / b.span) * gain,
        -0.8,
        0.8,
      ),
      1.44 +
        clamp(
          (((b.y - (p[11].y + p[12].y) / 2) * 0.42) / b.span / opt.aspect) *
            gain,
          -0.67,
          0.25,
        ),
      0,
    );
    // Measure head translation independently of shoulder rotation. The ear
    // midpoint moves less than the nose when the player just turns their head.
    const faceOK =
      [0, 7, 8].every((i) => valid(p, i, c)) &&
      Number.isFinite(b.faceX) &&
      Number.isFinite(b.faceY);
    const sx = ((p[11].x + p[12].x) / 2 - b.x) / b.span;
    const sy = ((p[11].y + p[12].y) / 2 - b.y) / unit;
    const hx = faceOK ? ((p[7].x + p[8].x) / 2 - b.faceX) / b.span : sx;
    const hy = faceOK ? ((p[7].y + p[8].y) / 2 - b.faceY) / unit : sy;
    if (opt.upper && faceOK) {
      const ears = mid(raw[7], raw[8]).sub(center).multiplyScalar(scale);
      const correction =
        (clamp((hx - sx) * 0.42 - ears.x, -0.095, 0.095) * 0.68) / scale;
      for (let i = 0; i <= 10; i++) raw[i].x += correction;
    }
    const q = raw.map((v, i) => {
      let point = v.sub(center).multiplyScalar(scale).add(root);
      if (!valid(p, i, c) && !recovered[i - 15] && this.prev[i] && !reset)
        point = this.prev[i].clone();
      if (reset) return point;
      const alpha =
        i <= 22
          ? response(dt, opt.ms, point.distanceTo(this.prev[i]))
          : smooth(dt, opt.ms);
      // At fast glove speeds, follow the measurement on this frame.
      // Preserve the selected smoothing for small movement and jitter.
      const travel = point.distanceTo(this.prev[i]);
      const catchUp =
        i >= 13 && i <= 16 && opt.ms <= 50 && valid(p, i, c)
          ? clamp((travel - 0.022) / 0.05, 0, 1) *
            clamp(((travel * 1000) / dt - 1) / 1.25, 0, 1)
          : 0;
      return this.prev[i].clone().lerp(point, alpha + (1 - alpha) * catchUp);
    });
    // The fist can hide the shoulder line or flip the model's left/right
    // assignment. Keep the last reliable torso for this brief occlusion.
    const reversed =
      opt.upper &&
      !reset &&
      (this.lens.ambiguous || q[11].x <= q[12].x || p[11].x < p[12].x);
    if (
      !reset &&
      (close.some(Boolean) ||
        reversed ||
        (g?.held.some(Boolean) && q[11].x - q[12].x < 0.24))
    ) {
      for (let i = 0; i <= 12; i++) q[i] = this.prev[i].clone();
    }
    // A covered face can collapse the shoulder span. Keep the previous
    // orientation while allowing the torso to translate with a slip.
    if (covered && !reset && !reversed) {
      const shoulder = mid(q[11], q[12]);
      const last = mid(this.prev[11], this.prev[12]);
      const blend = smooth(dt, Math.max(60, opt.ms));
      const width = q[11].x - q[12].x;
      const offset = this.prev[11].clone().sub(last);
      if (width > 0.24) offset.lerp(q[11].clone().sub(shoulder), blend);
      const stable = last.lerp(shoulder, blend);
      q[11] = stable.clone().add(offset);
      q[12] = stable.clone().sub(offset);
      for (let i = 0; i <= 10; i++) q[i].lerp(this.prev[i], 1 - blend);
    }
    if (view) {
      // An obscured face often produces a spuriously high, narrow shoulder line.
      const dip =
        valid(p, 0, c) && faceOK && (p[0].y - b.head) / unit > 0.16 && hy > 0.1;
      this.duckFrames = dip && !close.some(Boolean) ? this.duckFrames + 1 : 0;
      view.down =
        view.duck ||
        this.duckFrames >= 2 ||
        (this.dodge === "Duck" && hy > 0.09 && (p[0].y - b.head) / unit > 0.09);
      const center = mid(q[11], q[12]);
      const stable =
        !reset &&
        (missing ||
          view.tight ||
          view.held.some(Boolean) ||
          reversed ||
          view.down);
      if (stable) {
        const prevCenter = mid(this.prev[11], this.prev[12]);
        const y = view.down
          ? 1.44 - 0.115 * gain
          : 1.44 - clamp(sy * 0.42 * gain, -0.035, 0.065);
        const goal = new V(clamp(sx * 0.42 * gain, -0.55, 0.55), y, 0);
        if (missing || reversed || view.held.some(Boolean))
          goal.x = prevCenter.x;
        const next = prevCenter.clone().lerp(goal, smooth(dt, 58));
        const axis = this.prev[11]
          .clone()
          .sub(prevCenter)
          .normalize()
          .multiplyScalar(0.21);
        axis.lerp(new V(0.21, 0, 0), smooth(dt, 140));
        q[11] = next.clone().add(axis);
        q[12] = next.clone().sub(axis);
        for (let i = 0; i <= 10; i++) {
          const relative = q[i].clone().sub(center);
          if (missing || reversed || view.duck || view.held.some(Boolean))
            relative.copy(this.prev[i]).sub(prevCenter);
          q[i] = this.prev[i]
            .clone()
            .sub(prevCenter)
            .lerp(relative, smooth(dt, 80))
            .add(next);
        }
      }
    }
    this.prev = q.map((v) => v.clone());
    const chest = mid(q[11], q[12]);
    const hips = !opt.upper && [23, 24].every((i) => valid(p, i, c));
    const pelvis = hips
      ? mid(q[23], q[24])
      : new V(chest.x * 0.65, chest.y - 0.52, 0);
    pelvis.sub(chest).normalize().multiplyScalar(0.52).add(chest);
    if (!valid(p, 0, c)) q[0] = chest.clone().add(new V(0, 0.19, 0.12));
    // Suppress paired inward sweeps into guard without masking a single hook.
    const closing =
      dist(q[15], q[16]) < 0.33 &&
      [0, 1].every((j) => {
        const prev = this.traces[j][0];
        return (
          prev &&
          t - prev.t <= 245 &&
          (j ? -1 : 1) * (prev.rel.x - (q[15 + j].x - chest.x)) > 0.065
        );
      });
    const estimated = [false, false],
      gloveSpeed = [0, 0];
    let speed = [],
      angles = [],
      guard = [],
      hit = "";
    for (let j = 0; j < 2; j++) {
      const i = 11 + j,
        s = j ? -1 : 1;
      q[23 + j] = pelvis.clone().add(new V(0.127 * s, 0, 0));
      const foot =
        !opt.upper && [25 + j, 27 + j].every((k) => valid(p, k, c))
          ? q[27 + j]
          : new V(pelvis.x * 0.45 + s * 0.21, 0.095, s * 0.115);
      foot.y = clamp(foot.y, 0.095, 0.83);
      [q[25 + j], q[27 + j]] = ik(
        q[23 + j],
        hips && valid(p, 25 + j, c) ? q[25 + j] : new V(foot.x, 0.53, 0.42),
        foot,
        0.436,
        0.43,
        new V(0, 0, 1),
      );
      const a = q[i],
        ok = [i + 2, i + 4].every((k) => valid(p, k, c));
      const len = clamp(b.arms[j] * scale, 0.52, 0.71);
      const target = q[i + 4].clone().sub(a).multiplyScalar(gain).add(a);
      const wrist = p[i + 4];
      const outside = wrist.x < 0 || wrist.x > 1 || wrist.y < 0 || wrist.y > 1;
      const elbowOK = valid(p, i + 2, c);
      const prediction = this.edge[j].update(
        t,
        valid(p, i + 4, c) ? target.clone().sub(a) : null,
        elbowOK ? q[i + 2].clone().sub(a) : null,
        outside,
        drop[j],
        drop[1 - j],
        len,
        covered ||
          !opt.upper ||
          merged ||
          swapped ||
          recovered[j] ||
          restingGuard ||
          (!outside && !valid(p, i + 4, c)),
      );
      if (!ok) {
        const wristVisible = wristOK(j);
        if (!wristVisible) target.copy(a).add(new V(0.08 * s, -0.46, 0.18));
        q[i + 2] = a.clone().add(new V(0.13 * s, -0.24, -0.05));
        if (this.limbs[j] && !reset) {
          const hold = (last) =>
            Math.exp(-Math.min(dt, Math.max(0, t - last - 155)) / 210);
          if (!wristVisible)
            target.lerp(
              a.clone().add(this.limbs[j].hand),
              hold(this.wristSeen[j]),
            );
          q[i + 2].lerp(a.clone().add(this.limbs[j].elbow), hold(this.seen[j]));
        }
        if (prediction) {
          target.copy(a).add(prediction.point);
          if (elbowOK) q[i + 2] = this.prev[i + 2].clone();
          estimated[j] = true;
        }
        this.traces[j] = [];
      }
      if (reversed && !close.some(Boolean) && this.limbs[j]) {
        target.copy(a).add(this.limbs[j].hand);
        q[i + 2] = a.clone().add(this.limbs[j].elbow);
        estimated[j] = true;
        this.traces[j] = [];
      }
      if (
        close[1 - j] &&
        (target.z - chest.z > 0.38 ||
          target.z < chest.z + 0.16 ||
          target.y < chest.y - 0.03 ||
          (target.x - chest.x) * s < 0 ||
          !wristOK(j))
      ) {
        // A stationary guard hand should not mirror the punching glove.
        const palm = h?.find(
          (hand) =>
            Math.abs(handAge) < 165 &&
            (hand[0].x - b.x) * s > 0.06 * b.span &&
            Math.abs(hand[0].x - b.x) < 0.64 * b.span &&
            Math.abs(hand[0].y - p[0].y) < 0.55 * unit,
        )?.[0];
        target
          .copy(chest)
          .add(
            new V(
              palm ? ((palm.x - b.x) * 0.42) / b.span : s * 0.14,
              palm ? clamp(((b.y - palm.y) * 0.42) / unit, -0.04, 0.2) : 0.07,
              0.28,
            ),
          );
        q[i + 2] = a.clone().add(new V(0.04 * s, -0.24, 0.09));
        estimated[j] = true;
      }
      if (close[j]) {
        // Wrist depth collapses near the camera. Keep the reach on its
        // own side, following the shoulder and the last trustworthy height.
        if (closeSide === j) {
          this.lens.target = new V(
            -s * 0.075,
            clamp(this.limbs[j]?.hand.y ?? 0.05, -0.05, 0.14),
            len * 0.94,
          );
        }
        target.copy(a).add(this.lens.target);
        q[i + 2] = a.clone().add(new V(0.055 * s, -0.07, len * 0.47));
        this.traces[j] = [];
        estimated[j] = true;
      }
      // Ease an occluded wrist back toward a bent guard as soon as
      // the optical extension expires. Release to a measured hand.
      const returning =
        t - this.lens.last[j] < 490 &&
        !close.some(Boolean) &&
        !covered &&
        !recovered[j] &&
        (!wristOK(j) ||
          outside ||
          reversed ||
          (target.z - chest.z > 0.44 && !elbowOK));
      if (returning && this.limbs[j]) {
        target
          .copy(a)
          .add(this.limbs[j].hand)
          .lerp(chest.clone().add(new V(s * 0.14, 0.07, 0.28)), smooth(dt, 64));
        q[i + 2] = a.clone().add(new V(s * 0.04, -0.23, 0.09));
        this.traces[j] = [];
        estimated[j] = true;
      }
      if (
        g &&
        t - this.gestures.lastArc[j] < 335 &&
        !covered &&
        !g.held.some(Boolean) &&
        wristOK(j) &&
        !outside
      ) {
        // Keep the glove in front of the shoulder during a bent-arm arc.
        // Foreshortening can otherwise put a rising fist behind the body.
        const x = clamp(((wrist.x - b.x) * 0.42) / b.span, -0.54, 0.54);
        const y = clamp(((b.y - wrist.y) * 0.42) / unit, -0.28, 0.4);
        target.lerp(
          chest.clone().add(new V(x, y, clamp(target.z - chest.z, 0.22, 0.42))),
          0.72,
        );
        target.z = Math.max(target.z, chest.z + 0.17);
        estimated[j] = true;
      } else if (g?.crossing && !g.held.some(Boolean)) {
        const crossed = chest
          .clone()
          .add(new V(-s * 0.115, 0.085, j ? 0.31 : 0.235));
        target
          .copy(a)
          .add(this.limbs[j]?.hand || new V())
          .lerp(crossed, smooth(dt, 54));
        q[i + 2] = a.clone().add(new V(-s * 0.14, -0.21, 0.14));
        estimated[j] = true;
      } else if (g?.held[j]) {
        target.copy(a).add(new V(s * 0.015, 0.065, len * 0.95));
        q[i + 2] = a.clone().add(new V(0.055 * s, -0.08, len * 0.47));
        estimated[j] = true;
      } else if (g?.label) {
        const palm = g.palms[j];
        target.copy(chest).add(new V(0.42 * palm.x, 0.42 * palm.y, 0.24));
        q[i + 2] = a.clone().add(new V(0.035 * s, -0.28, 0.06));
        estimated[j] = true;
      }
      if (covered) {
        // Keep a small separation so the glove shells meet without clipping.
        const offset = anchors[j].clone();
        const gap = anchors[0].x - anchors[1].x;
        offset.x += s * Math.max(0, 0.18 - gap) * 0.5;
        target.copy(chest).add(offset);
        q[i + 2] = chest.clone().add(new V(offset.x + 0.06 * s, -0.22, 0.14));
        this.wristSeen[j] = t;
        this.seen[j] = t;
        this.traces[j] = [];
        estimated[j] = true;
      }
      if (view) {
        const moving = view.active === j;
        const sidePalm = view.palms.find((a) => a.x * s > 0.05);
        const high = view.guard === "High guard";
        const low = view.guard === "Low guard";
        const single = view.guard === (j ? "Right cover" : "Left cover");
        let offset;
        if (view.held[j] || (moving && view.kind === "straight")) {
          offset = new V(
            s * 0.14,
            view.low && moving ? -0.16 : 0.07,
            len * 0.94,
          );
        } else if (moving) {
          const hook = view.kind === "hook";
          const x = clamp(((p[15 + j].x - b.x) * 0.42) / b.span, -0.44, 0.44);
          const y = clamp(((b.y - p[15 + j].y) * 0.42) / unit, 0.04, 0.42);
          offset = new V(hook ? x : s * 0.1, y, 0.38);
        } else if (view.lead === j && view.active < 0) {
          // Partial reach only. A visual lead never emits a strike.
          offset = new V(
            s * 0.15,
            0.075,
            len * clamp(0.44 + 0.28 * cue.score, 0.5, 0.68),
          );
        } else if (view.crossing) {
          offset = new V(-s * 0.12, 0.275, j ? 0.33 : 0.245);
        } else if (view.border[j] && !view.tight && !low && !missing) {
          const v = view.border[j];
          offset = new V(
            clamp((0.42 * (v.x - b.x)) / b.span, -0.58, 0.58),
            clamp((0.42 * (b.y - v.y)) / unit + 0.05, -0.2, 0.6),
            0.21,
          );
        } else if (
          high ||
          low ||
          single ||
          (view.elapsed < 270 &&
            !moving &&
            sidePalm &&
            sidePalm.width < 0.3 &&
            this.crop.lastSide !== j)
        ) {
          const joined =
            high &&
            (view.tight ||
              (view.palms.length < 2 &&
                Math.abs(p[15].x - p[16].x) < 0.5 * b.span));
          const height = joined
            ? view.palms.reduce((a, v) => a + v.y, 0) /
              Math.max(1, view.palms.length)
            : (sidePalm?.y ?? 0.24);
          const horizontal =
            high && !joined && sidePalm
              ? clamp(Math.abs(sidePalm.x) * 0.42, 0.11, 0.36)
              : low
                ? 0.19
                : joined
                  ? 0.09
                  : 0.15;
          offset = new V(
            s * horizontal,
            low ? -0.095 : clamp(0.42 * height + 0.055, 0.07, 0.32),
            0.245,
          );
        } else if (
          view.open ||
          (sidePalm && sidePalm.y > 0.22 && sidePalm.width < 0.35)
        ) {
          const px = sidePalm?.x ?? (p[15 + j].x - b.x) / b.span;
          const py = sidePalm?.y ?? (b.y - p[15 + j].y) / unit;
          offset = new V(
            clamp(0.42 * px, -0.58, 0.58),
            clamp(0.42 * py + 0.05, -0.2, 0.54),
            0.24,
          );
        }
        if (offset) {
          const goal = chest.clone().add(offset);
          const fast = moving || view.held[j];
          if (this.limbs[j] && !reset && !fast)
            target
              .copy(a)
              .add(this.limbs[j].hand)
              .lerp(goal, smooth(dt, view.tight ? 68 : 36));
          else target.copy(goal);
          const hook = moving && view.kind === "hook";
          q[i + 2] = a
            .clone()
            .add(
              new V(
                s * (hook ? 0.24 : 0.055),
                hook ? 0.035 : -0.24,
                fast ? 0.28 : 0.11,
              ),
            );
          estimated[j] = true;
        }
      }
      // Keep the camera plane independent of monocular depth noise.
      // If the wrist leaves frame, retain the existing edge prediction.
      if (far && far.arms[j].ok && !outside) {
        const arm = far.arms[j];
        const offset = new V(
          s * arm.out * 0.42,
          arm.height * 0.42 + (arm.fistLift ?? 0),
          0.22 + arm.reach * (len * 0.98 - 0.22),
        );
        if (!arm.moving && arm.height > 0 && arm.drop > 0) {
          // Keep the glove above the wrist in guard. Fade the lift on
          // extension so the return does not add a vertical kick.
          const lift = far.guard === "High guard" || far.arms.every(v => v.height > 0) ? .021 :
            .009 + .012 * clamp((arm.height - .3) / .18, 0, 1);
          offset.y += Math.min(lift, arm.height * .28, arm.drop * .15);
        }
        if (arm.height < -0.83 && arm.reach < 0.3) offset.z = 0.1;
        if (Math.abs(arm.out) > 0.7 && arm.reach < 0.3) offset.z = 0.08;
        offset.multiplyScalar(gain);
        if (!reset && this.limbs[j] && !arm.moving) {
          const last = this.limbs[j].hand;
          const travel = last.distanceTo(offset);
          // More damping at rest, catch up within the current sample on release.
          const held = far.guard && far.guard === this.guard && travel < .013
          offset.lerp(
            last,
            (1 - smooth(dt, opt.ms * (held ? 2.4 : 1.4))) *
              clamp(
                1 - Math.max(travel / (held ? .05 : .027), (travel * 1000) / dt / (held ? .78 : .42)),
                0,
                1,
              ),
          );
        }
        target.copy(a).add(offset);
        q[i + 2] = a
          .clone()
          .add(
            new V(
              ((p[i + 2].x - p[i].x) * 0.42) / b.span,
              -arm.drop * 0.42,
              0.13 + 0.13 * arm.reach,
            ),
          );
      }
      // Ease into a confirmed cover. Never carry this correction into a strike.
      const priorCover = !reset && this.limbs[j]?.cover;
      if (far?.cover && !flipped) {
        const {x, y, half} = far.cover
        const goal = chest.clone().add(new V(.42 * (x + s * half), .42 * y, .235))
        if (!reset && this.limbs[j] && this.guard === "High guard") {
          const previous = a.clone().add(this.limbs[j].hand)
          goal.lerp(previous, (1 - smooth(dt, opt.ms * 2.6)) * clamp(1 - previous.distanceTo(goal) / .14, 0, 1))
        }
        target.lerp(goal, priorCover ? 1 : smooth(dt, 48));
      } else if (far && priorCover && !flipped && !outside &&
                 !far.arms[j].kind && far.arms[j].reach < .25 && far.guard) {
        target.lerp(a.clone().add(this.limbs[j].hand), 1 - smooth(dt, 36));
      }
      if (far && flipped && this.limbs[j]) {
        target.copy(a).add(this.limbs[j].hand)
        q[i + 2] = a.clone().add(this.limbs[j].elbow)
        estimated[j] = true
      }
      [q[i + 2], q[i + 4]] = ik(a, q[i + 2], target, len * 0.52, len * 0.48);
      const e = q[i + 2],
        hand = q[i + 4];
      if (!reset && this.limbs[j])
        gloveSpeed[j] =
          (hand.clone().sub(a).distanceTo(this.limbs[j].hand) * 1000) / dt;
      this.limbs[j] = { hand: hand.clone().sub(a), elbow: e.clone().sub(a), cover: !!far?.cover };
      angles.push(
        Math.round(
          (a.clone().sub(e).angleTo(hand.clone().sub(e)) * 180) / Math.PI,
        ),
      );
      const history = this.traces[j];
      if (
        reset ||
        merged ||
        swapped ||
        closing ||
        covered ||
        close.some(Boolean)
      )
        history.length = 0;
      while (history.length && history[0].t < t - 185 && history.length > 1)
        history.shift();
      const rel = hand.clone().sub(chest);
      // A measured return re-arms only this hand. Remove the outbound
      // samples so the next jab starts at the retracted wrist.
      const last = this.punches[j];
      if (last && wristOK(j) && !recovered[j] && !merged && !swapped) {
        const travel = rel.dot(last.axis);
        last.peak = Math.max(last.peak, travel);
        const returned = Math.abs(rel.x) < 0.38 && rel.z < 0.42 && rel.y > -0.3;
        if (last.peak - travel > 0.125 && returned && !reach[j].extended) {
          this.cool[j] = Math.min(this.cool[j], last.t + 135);
          this.punches[j] = null;
          history.length = 0;
        }
      }
      // After a quick return, measure the next burst from the local depth minimum.
      if (
        history.length &&
        t < this.cool[j] + 135 &&
        rel.z < history[0].rel.z &&
        Math.abs(rel.x) < 0.38 &&
        !last
      )
        history.length = 0;
      const old =
        history[0] && t - history[0].t <= 245 ? history[0] : { rel, t };
      const d = rel.clone().sub(old.rel);
      speed.push((d.length() * 1000) / Math.max(1, t - old.t));
      if (
        !close.some(Boolean) &&
        !covered &&
        ok &&
        !merged &&
        !swapped &&
        !reach[j].extended
      )
        history.push({ rel, t });
      guard.push(
        wristOK(j) &&
          !reach[j].extended &&
          Math.abs(rel.x) < 0.34 &&
          rel.z > 0.025
          ? rel.y > 0.025
            ? "High"
            : rel.y > -0.27
              ? "Low"
              : ""
          : "",
      );
      let kind = "";
      if (
        (reach[j].start ||
          (prediction?.drive && (!last || t - last.t > 550))) &&
        t >= this.cool[j]
      ) {
        kind = "straight";
      } else if (
        ok &&
        !reach[j].extended &&
        !recovered[j] &&
        !reset &&
        t >= this.cool[j] &&
        t - old.t >= 30 &&
        speed[j] > 0.82 &&
        d.length() > 0.145
      ) {
        kind =
          d.z > Math.max(0.12, Math.abs(d.x), d.y) &&
          rel.z > clamp(b.reach[j] * scale * 0.62, 0.19, 0.37)
            ? "straight"
            : d.y > 0.145 && rel.z > 0.15
              ? "uppercut"
              : -s * d.x > 0.15 && rel.z > 0.125
                ? "hook"
                : "";
        if (
          opt.upper &&
          (((paired || guardingHands || (nearCheeks && kind === "uppercut")) &&
            !(kind === "straight" && rel.z > 0.47 && d.z > 0.21)) ||
            (kind === "straight" && drop[1 - j] < drop[j] - 0.12))
        )
          kind = "";
      }
      // A glove rising as it retracts or reappears after a dropout is
      // not sufficient evidence of an uppercut.
      if (
        opt.upper &&
        kind === "uppercut" &&
        (d.z < -0.065 || (t - this.lostAt[j] < 300 && d.z < 0.075))
      )
        kind = "";
      // A simultaneous two-arm lift into a high cover is not a jab.
      if (
        covered ||
        (opt.upper &&
          this.pair.raised &&
          this.guard === "High guard" &&
          drop.every((x) => x > 0.32)) ||
        (opt.upper &&
          nearCheeks &&
          wrists.every((v) => v.y < p[0].y + 0.05 * unit) &&
          wrists.every((v, j) => v.y < p[11 + j].y - 0.28 * unit))
      )
        kind = "";
      // Suppress a one-frame opposite-arm echo and a lost glove
      // reappearing on the same stroke without a measured return.
      if (
        kind &&
        (t - this.fired[1 - j] < 90 ||
          (last && t - this.fired[j] < 450 && t - this.lostAt[j] < 140))
      )
        kind = "";
      if (closeSide === j) kind = "straight";
      else if (
        reversed ||
        close.some(Boolean) ||
        t - Math.max(...this.lens.last) < 325 ||
        t - this.lens.last[j] < 420
      )
        kind = "";
      if (g) {
        if (
          g.inhibit[j] ||
          g.held.some(Boolean) ||
          g.startHold.some(Boolean) ||
          g.label ||
          (cue &&
            t - this.fired[j] < 390 &&
            t - this.lostAt[j] < 220 &&
            closeSide !== j)
        )
          kind = "";
        if (g.startHold[j] && !g.held[1 - j] && t - this.fired[j] > 500)
          kind = "straight";
        if (g.arc[j] && t - this.fired[j] > 500) kind = g.arc[j];
      }
      if (far) kind = far.arms[j].kind || "";
      if (view) kind = view.event === j ? view.kind : "";
      if (kind) {
        this.fired[j] = t;
        const axis =
          kind === "straight"
            ? new V(0, 0, 1)
            : kind === "hook"
              ? new V(-s, 0, 0)
              : new V(0, 1, 0);
        this.punches[j] = { t, axis, peak: rel.dot(axis) };
        hit = (j ? "Right " : "Left ") + kind;
        this.cool[j] = t + (opt.upper ? 310 : 430);
        history.length = 0;
      }
    }
    const cheekBlock =
      nearCheeks && [15, 16].every((i) => q[i].y > chest.y - 0.055);
    // A sustained two-glove cover can briefly overestimate wrist depth.
    const cover =
      this.guard === "High guard" &&
      paired &&
      wrists.every(
        (v, j) =>
          v.y < p[11 + j].y - 0.2 * unit &&
          Math.abs(v.x - p[0].x) < 0.48 * b.span,
      );
    const depthLimit = cover ? 0.54 : 0.49;
    const observedGuard =
      (paired || cheekBlock || restingGuard) &&
      !reach.some((r) => r.extended) &&
      [15, 16].every((i) => q[i].z - chest.z < depthLimit) &&
      wrists.every(
        (v) => Math.abs(v.x - (p[11].x + p[12].x) / 2) < 0.7 * b.span,
      )
        ? "High guard"
        : guard[0] &&
            guard[0] === guard[1] &&
            q[15].z - chest.z < 0.46 &&
            q[16].z - chest.z < 0.46
          ? guard[0] + " guard"
          : "";
    const extended =
      reach.some((r) => r.extended) ||
      [15, 16].some((i) => q[i].z - chest.z > depthLimit);
    if (covered) {
      this.guard = "High guard";
      this.guardTime = t;
    } else if (hit || extended || close.some(Boolean)) this.guard = "";
    else if (observedGuard) {
      this.guard = observedGuard;
      this.guardTime = t;
    } else if (
      t - this.guardTime > 90 ||
      (wristOK(0) && wristOK(1) && !merged && !swapped)
    )
      this.guard = "";
    if (g?.label) this.guard = g.label;
    if (g?.crossing) this.guard = "Cross guard";
    if (g?.held.some(Boolean) || g?.arc.some(Boolean)) this.guard = "";
    if (view) {
      this.guard = view.guard;
      covered =
        this.guard === "High guard" &&
        (view.tight || Math.abs(p[15].x - p[16].x) < 0.47 * b.span);
    }
    if (far) {
      this.guard = far.guard;
      covered = far.guard === "High guard";
    }
    const guardLabel = this.guard;

    // Use calibrated camera distances, independent of avatar movement gain.
    // A smaller release threshold prevents flicker at a dodge boundary.
    const side = 0.38 * sx + 0.62 * hx;
    const down =
      opt.upper && faceOK ? 0.18 * sy + 0.82 * hy : 0.45 * sy + 0.55 * hy;
    const threshold = clamp(
      b.lean * 0.23,
      Math.abs(sx) < 0.09 ? 0.16 : 0.21,
      0.3,
    );
    const direction = side > 0 ? "Left dodge" : "Right dodge";
    const duck = down > (this.dodge === "Duck" ? 0.17 : 0.265);
    const lateral =
      (!faceOK || Math.abs(hx) > 0.15 || Math.abs(sx - hx) < 0.18) &&
      Math.abs(side) > threshold * (this.dodge === direction ? 0.7 : 1);
    this.dodge =
      lateral && Math.abs(side) > (this.dodge === direction ? 0.29 : 0.36)
        ? direction
        : duck
          ? "Duck"
          : lateral
            ? direction
            : "";
    if (close.some(Boolean) || reversed) this.dodge = "";
    if (view) {
      const slipping =
        Math.abs(side) > 0.23 && Math.abs(hx) > 0.18 && Math.abs(sx) > 0.1;
      this.slipFrames = slipping && !reset ? (this.slipFrames || 0) + 1 : 0;
      if (
        view.active >= 0 ||
        view.elapsed < 500 ||
        this.slipFrames < 2 ||
        view.held.some(Boolean) ||
        reversed ||
        view.crossing
      )
        this.dodge = "";
      else if (!slipping) this.dodge = "";
      if (slipping && view.down && !reversed && this.slipFrames >= 2)
        this.weave = t + 230;
      if (view.down && view.active < 0 && !view.held.some(Boolean))
        this.dodge = slipping
          ? side > 0
            ? "Left weave"
            : "Right weave"
          : "Duck";
      else if (t < this.weave && slipping && this.dodge)
        this.dodge = side > 0 ? "Left weave" : "Right weave";
    }
    if (far) this.dodge = far.dodge;
    const defense = this.dodge || guardLabel || "Neutral";
    if (reset) this.until = 0;
    if (hit) {
      this.action = hit;
      this.until = t + 185;
    } else if (
      this.dodge ||
      (guardLabel && this.punches.every((a) => !a || t - a.t > 185))
    )
      this.until = 0;
    const result = {
      q,
      chest,
      pelvis,
      angles,
      speed,
      defense,
      dodge: this.dodge,
      tracking: missing
        ? "Estimated"
        : merged
          ? "Overlap"
          : swapped
            ? "Reassigned"
            : visible.every(Boolean)
              ? "Tracked"
              : "Partial",
      guardLabel,
      covered,
      strike: hit,
      closeSide,
      estimated,
      gloveSpeed,
      recovered: recovered.map(Boolean),
      action: t < this.until ? this.action : defense,
    };
    if (lock && !missing && !flipped) {
      this.safePose = result;
      this.safeCenter = (p[11].x + p[12].x) / 2;
      this.safeShoulderY = (p[11].y + p[12].y) / 2;
      this.safeHeadGap = (this.safeShoulderY - (p[7].y + p[8].y) / 2) /
        (b.span * opt.aspect);
    }
    return result;
  }
}
