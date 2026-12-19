// Shoulder-relative vectors keep the association independent of torso translation.
import { Vector3 as V } from "./vendor/three.mjs";
const limit = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Fit a regularized depth gain per arm from guard and comfortable reach.
// Anchor the fit at guard. A short/noisy calibration falls back to identity.
export function depthFit(guard, reach, length) {
  const x = reach - guard;
  if (x < 0.12 || length < 0.32) return 1;
  const y = 0.9 * length - guard;
  return limit((x * y + 0.028) / (x * x + 0.028), 0.88, 1.23);
}

export function response(dt, ms, delta) {
  // Leave small jitter filtered. During deliberate travel reduce the time constant.
  const speed = delta / Math.max(0.016, dt / 1000);
  const fast = limit((55 - ms) / 17, 0, 1);
  const boost =
    1 +
    (3.8 + 0.7 * fast) *
      limit((speed - 0.35) / 1.7, 0, 1) *
      limit((delta - 0.025) / (0.17 - 0.045 * fast), 0, 1) ** 2;
  return 1 - Math.exp(-dt / Math.max(1, ms / boost));
}

export class WristHistory {
  tracks = [null, null];
  correctingSince = null;
  update(raw, visible, t) {
    const center = raw[11].clone().lerp(raw[12], 0.5);
    const rel = (i) => raw[i].clone().sub(center);
    const fresh = this.tracks.every((a) => a && t - a.t < 155);
    let swapped = false;
    const sep = raw[15].distanceTo(raw[16]);
    // Only reassign a pair when both motion and limb geometry support it.
    // Never use screen left/right as an identity rule.
    if (fresh && visible.every(Boolean)) {
      const pred = this.tracks.map((a) =>
        a.pos.clone().addScaledVector(a.vel, Math.min(t - a.t, 55) / 1000),
      );
      const cost = (j, k) => {
        const p = rel(15 + k);
        const err = Math.abs(p.distanceTo(rel(13 + j)) - this.tracks[j].length);
        return pred[j].distanceTo(p) + 0.45 * err;
      };
      const direct = cost(0, 0) + cost(1, 1),
        flipped = cost(0, 1) + cost(1, 0);
      const near =
        this.tracks[0].pos.distanceTo(this.tracks[1].pos) < 0.24 || sep < 0.24;
      // A reversal near contact looks like a crossing to a velocity predictor.
      // Require independent evidence from the previous positions. Expire a
      // correction after a brief dropout so model identities can recover.
      const priorCost = (k) =>
        this.tracks[0].pos.distanceTo(rel(15 + k)) +
        this.tracks[1].pos.distanceTo(rel(16 - k));
      if (
        priorCost(1) + 0.05 < priorCost(0) &&
        (this.correctingSince === null || t - this.correctingSince < 115) &&
        flipped + (near ? 0.055 : 0.21) < direct &&
        (near || flipped < 0.22)
      ) {
        swapped = true;
        for (let i = 15; i <= 21; i += 2)
          [raw[i], raw[i + 1]] = [raw[i + 1], raw[i]];
      }
    }
    this.correctingSince = swapped ? (this.correctingSince ?? t) : null;
    const merged = sep < 0.036 && fresh && visible.every(Boolean);
    for (let j = 0; j < 2; j++) {
      const prev = this.tracks[j];
      if (!visible[j]) continue;
      const pos = rel(15 + j),
        vel = new V();
      if (prev && t > prev.t && t - prev.t < 155) {
        vel
          .copy(pos)
          .sub(prev.pos)
          .multiplyScalar(1000 / (t - prev.t))
          .clampLength(0, 3.8);
        if (merged) {
          // Keep estimated paths separate only during a short, unresolved overlap.
          const predicted = prev.pos
            .clone()
            .addScaledVector(prev.vel, Math.min(t - prev.t, 45) / 1000);
          const offset = predicted.sub(pos).clampLength(0, 0.042);
          raw[15 + j].add(offset);
          continue;
        }
        vel.lerp(prev.vel, 0.25);
      }
      this.tracks[j] = { pos, vel, t, length: pos.distanceTo(rel(13 + j)) };
    }
    return { merged, swapped };
  }
}

// Match each hand once, rejecting close ties and outliers. Hand landmarks
// contribute a small screen-plane correction only, never camera depth.
export function refineHands(raw, p, h, age, span, aspect, scale) {
  if (!h?.length || Math.abs(age) > 55) return;
  const dx = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect) / span;
  const used = new Set();
  for (const i of [15, 16]) {
    const other = 31 - i;
    const ranked = h
      .map((hand) => hand[0])
      .sort((a, b) => dx(a, p[i]) - dx(b, p[i]));
    const a = ranked[0],
      d = dx(a, p[i]);
    if (
      used.has(a) ||
      d > 0.22 ||
      dx(a, p[other]) < d + 0.085 ||
      (ranked[1] && dx(ranked[1], p[i]) < d + 0.08)
    )
      continue;
    const weight = (0.5 * (1 - Math.abs(age) / 60) * 0.42) / (span * scale);
    raw[i].x += (a.x - p[i].x) * weight;
    raw[i].y -= ((a.y - p[i].y) * weight) / aspect;
    used.add(a);
  }
}

// Crop once from neutral measurements, retaining a generous arm and lean margin.
export function framing(b, width, height) {
  if (!b) return { x: 0, y: 0, w: width, h: height };
  const fraction = limit(
    b.span * Math.max(5, (3.35 * width) / height),
    0.48,
    1,
  );
  const w = Math.round(width * fraction),
    h = Math.round(height * fraction);
  return {
    x: limit(Math.round(b.x * width - w * 0.5), 0, width - w),
    y: limit(Math.round(b.y * height - h * 0.45), 0, height - h),
    w,
    h,
  };
}
// When the detector has switched players, temporarily zoom around the
// last accepted torso instead of eagerly following the wrong skeleton.
// This still contains a wide arm span. The normal framing resumes after
// reacquisition, so edge punches are not permanently cropped.
export function reacquireFraming(b, center, width, height) {
  const fraction = limit(b.span * 3.7, .54, .82);
  const w = Math.round(width * fraction), h = Math.round(height * fraction);
  return {
    x: limit(Math.round(center * width - w / 2), 0, width - w),
    y: limit(Math.round(b.y * height - h * .51), 0, height - h),
    w, h,
  };
}
export function restore(points, box) {
  if (!box || !points) return points;
  return points.map((v) => ({
    ...v,
    x: box.x + v.x * box.w,
    y: box.y + v.y * box.h,
    z: v.z * box.w,
  }));
}

// For clearly extended lateral arms, trust the measured image direction
// more than an inconsistent monocular depth reconstruction. Keep depth
// and planar length unchanged. Ignore ambiguous foreshortened reaches.
export function alignLateral(raw, p, aspect, c) {
  for (const i of [11, 12]) {
    const shoulder = raw[i],
      wrist = raw[i + 4];
    if (
      [i + 2, i + 4].some(
        (k) =>
          p[k].visibility < c ||
          p[k].x < 0 ||
          p[k].x > 1 ||
          p[k].y < 0 ||
          p[k].y > 1,
      )
    )
      continue;
    if (
      Math.abs(wrist.x - shoulder.x) < 0.34 ||
      Math.abs(wrist.z - shoulder.z) > 0.29
    )
      continue;
    for (const k of [i + 2, i + 4]) {
      const x = raw[k].x - shoulder.x,
        y = raw[k].y - shoulder.y;
      const dx = p[k].x - p[i].x,
        dy = (p[i].y - p[k].y) / aspect;
      if (dx * x <= 0 || Math.abs(dx) < 0.035) continue;
      const turn =
        limit(Math.atan2(x * dy - y * dx, x * dx + y * dy), -0.24, 0.24) * 0.72;
      const mx = x * Math.cos(turn) - y * Math.sin(turn) - x,
        my = x * Math.sin(turn) + y * Math.cos(turn) - y;
      for (let n = k; n <= (k === i + 4 ? i + 10 : k); n += 2) {
        raw[n].x += mx;
        raw[n].y += my;
      }
    }
  }
}

// Seated users often have elbows below the frame and dark sleeves against
// a dark torso. Use independent palm observations to recover a missing wrist.
// Reserve hands belonging to a visible wrist before attempting recovery.
export function recoverWrists(p, hands, age, span, aspect, valid) {
  const result = [null, null];
  if (!hands?.length || Math.abs(age) > 105) return result;
  const distance = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect) / span;
  const candidates = hands
    .map((h) => h[0])
    .filter((a) => a && a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1);
  for (const j of [0, 1]) {
    if (valid(15 + j)) continue;
    const other = 16 - j;
    const options = candidates.filter((a) => {
      if (valid(other) && distance(a, p[other]) < 0.24) return false;
      // Require a clear shoulder association when the pose wrist is lost.
      const d = distance(a, p[11 + j]);
      return (
        d < 1.15 &&
        d + 0.12 < distance(a, p[12 - j]) &&
        (valid(other) ||
          distance(a, p[other]) > 0.18 ||
          candidates.length === 2)
      );
    });
    if (options.length === 1) result[j] = options[0];
  }
  if (result[0] && result[1] && distance(...result) < 0.17) return [null, null];
  return result;
}

// Toward-camera jabs can have almost no world-space wrist displacement.
// Look for rapid unilateral elbow lift and foreshortening, measured in
// calibrated shoulder widths. Re-arm only after the elbow comes back down.
export class SeatedReach {
  samples = [];
  active = false;
  update(t, drop, otherDrop, dx, dy, depth, blocked, cropped = false) {
    this.samples = this.samples.filter((a) => t - a.t <= 240);
    if (!this.samples.length || drop >= 0.405 || blocked) this.active = false;
    const rise = Math.max(0, ...this.samples.map((a) => a.drop - drop));
    const start =
      !blocked &&
      !this.active &&
      drop < 0.37 &&
      rise > (cropped ? 0.135 : 0.155) &&
      otherDrop > drop + (cropped ? 0.085 : 0.115) &&
      Math.abs(dx) < 0.78 &&
      dy > -0.55 &&
      dy < 0.18 &&
      drop - dy < (cropped ? 0.765 : 0.63) &&
      depth > 0.24;
    if (start) {
      this.active = true;
      this.samples = [];
    }
    if (Number.isFinite(drop))
      this.samples.push({ t, drop: limit(drop, 0, 0.53) });
    return { start, extended: this.active && drop < 0.405 };
  }
}

// Track relative to the shoulder so a slip cannot create glove velocity.
// Extrapolate from measured samples only. Never feed estimates back into velocity.
export class EdgeMotion {
  samples = [];
  update(t, hand, elbow, outside, drop, oppositeDrop, length, blocked) {
    if (blocked) {
      this.samples = [];
      return null;
    }
    this.samples = this.samples.filter((a) => t - a.t <= 350);
    const last = this.samples.at(-1);
    if (hand) {
      if (last && t - last.t > 125) this.samples = [];
      this.samples.push({ t, hand, elbow, drop });
      return null;
    }
    if (!outside || !last || t - last.t > 150) return null;
    const prev = this.samples.findLast(
      (a) => last.t - a.t >= 28 && last.t - a.t <= 125,
    );
    if (!prev) return null;
    const age = t - last.t;
    const delta = last.hand.clone().sub(prev.hand);
    const velocity = delta
      .multiplyScalar(1000 / (last.t - prev.t))
      .clampLength(0, 4.5);
    const shift =
      elbow && last.elbow
        ? elbow.clone().sub(last.elbow).clampLength(0, 0.16)
        : null;
    const lift = Math.max(
      0,
      ...this.samples.filter((a) => t - a.t < 235).map((a) => a.drop - drop),
    );
    const drive =
      !!shift &&
      lift > 0.16 &&
      drop < 0.36 &&
      oppositeDrop > drop + 0.11 &&
      shift.z > 0.035 &&
      velocity.z > 0.6 &&
      last.hand.z > 0.22;
    if (velocity.length() < 0.75 && (!shift || shift.length() < 0.045))
      return null;
    // Ease off after roughly one missed frame. Let a reversing elbow pull
    // back immediately rather than continuing along the outgoing path.
    const prior = this.samples.findLast(
      (a) => prev.t - a.t >= 28 && prev.t - a.t < 125,
    );
    const previous = prior && prev.hand.clone().sub(prior.hand);
    const consistent =
      previous &&
      previous.length() > 0.035 &&
      previous.normalize().dot(velocity.clone().normalize()) > 0.8;
    const horizon = consistent ? 0.021 : 0.004;
    const travel = velocity.multiplyScalar(horizon * (1 - Math.exp(-age / 25)));
    if (shift) {
      if (shift.dot(travel) < 0) travel.multiplyScalar(0.15);
      travel.addScaledVector(shift, 0.75);
    }
    const point = last.hand.clone().add(travel.clampLength(0, 0.18));
    if (drive) point.z = Math.max(point.z, 0.84 * length);
    return { point: point.clampLength(0, length), drive };
  }
}

// When fists meet, the pose model can drop either wrist far below the
// image even though both sets of knuckles remain visible. Track the pair
// relative to the chest, with a bounded grace period for mutual occlusion.
export class GuardPair {
  update(t, p, h, age, span, aspect, confidence, cue, base) {
    const cx = (p[11].x + p[12].x) / 2,
      cy = (p[11].y + p[12].y) / 2;
    const unit = span * aspect;
    const pair =
      h?.length === 2 && Math.abs(age) <= 165 && h.every((a) => a[9])
        ? h
            .map((a) => ({ x: a[0].x, y: a[0].y, knuckle: a[9] }))
            .sort((a, b) => b.x - a.x)
        : [];
    const sep = pair.length ? (pair[0].x - pair[1].x) / span : 0;
    // The nose often jumps to the lower edge of touching forearms.
    // Check knuckle height against calibrated shoulders in that case.
    const tight =
      sep > 0.13 &&
      sep < 0.58 &&
      pair.every(
        (a) =>
          Math.abs(a.x - cx) < 0.78 * span &&
          a.y < base?.y - 0.12 * unit &&
          a.y > base?.y - 0.85 * unit &&
          a.y - a.knuckle.y > 0.1 * unit,
      );
    const raised =
      tight ||
      (sep > 0.13 &&
        sep < 0.96 &&
        Math.abs(pair[0].y - pair[1].y) < 0.26 * unit &&
        pair.every(
          (a) =>
            Math.abs(a.x - cx) < (this.active ? 0.92 : 0.68) * span &&
            a.y < cy + 0.14 * unit &&
            a.y - a.knuckle.y > (cue?.score < 0.18 ? 0.06 : 0.11) * unit &&
            Math.abs(a.knuckle.y - p[0].y) <
              (this.active ? 0.53 : 0.415) * unit,
        ));
    const crossed =
      p[15].visibility >= confidence &&
      p[16].visibility >= confidence &&
      p[16].x - p[15].x > 0.12 * span;
    const departing =
      !(tight && (cue?.score ?? 0) < 0.62) &&
      (crossed ||
        [0, 1].some((j) => {
          const w = p[15 + j],
            e = p[13 + j],
            s = p[11 + j];
          return (
            w.visibility >= confidence &&
            w.y >= 0 &&
            w.y <= 1 &&
            (Math.abs(w.x - cx) > 0.68 * span ||
              (w.y > cy + 0.18 * unit && e.y < 1) ||
              (e.y - s.y < 0.22 * unit &&
                p[14 - j].y - p[12 - j].y > 0.39 * unit &&
                w.y > p[0].y + 0.04 * unit))
          );
        }));
    const solo =
      h?.length === 1 &&
      Math.abs(age) < 165 &&
      h[0][9] &&
      Math.abs(h[0][9].y - p[0].y) < 0.43 * unit &&
      h[0][0].y - h[0][9].y > 0.11 * unit;
    // During a slip the near fist can hide the far one. Keep a
    // previously confirmed tight block only while one fist stays raised.
    const slipping =
      solo &&
      this.active &&
      this.points[0].x - this.points[1].x < 0.25 &&
      Math.abs(p[0].x - cx) > 0.13 * span &&
      Math.abs(h[0][0].x - cx) < 0.6 * span;
    // Slipping behind both gloves may leave just one set of knuckles
    // and the adjacent wrist. Require continued evidence for both sides.
    const adjacent =
      solo &&
      this.lastTight != null &&
      t - this.lastTight < 2350 &&
      [0, 1].some((j) => {
        const w = p[15 + j],
          hidden = p[16 - j],
          palm = h[0][0];
        return (
          hidden.y > 1 &&
          w.visibility >= confidence &&
          w.y < cy &&
          w.y > p[0].y - 0.3 * unit &&
          Math.abs(w.y - palm.y) < 0.23 * unit &&
          (w.x - palm.x) * (j ? -1 : 1) > 0.14 * span &&
          Math.abs(w.x - palm.x) < 0.46 * span &&
          Math.abs(w.x - cx) < 0.55 * span &&
          Math.abs(palm.x - cx) < 0.55 * span
        );
      });
    // A tight pair can merge into one central landmark. Track a raised
    // palm plus a neighboring wrist, or a high wrist after a bilateral
    // occlusion. Do not use a low-motion image alone to start a cover.
    const central = (v) =>
      v &&
      Math.abs(v.x - base?.x) < 0.29 * span &&
      v.y < base.y - 0.275 * unit &&
      v.y > base.y - 0.83 * unit;
    const high = p
      .slice(15, 17)
      .find((v) => v.visibility >= confidence && central(v));
    const obscured = p
      .slice(15, 17)
      .every((v) => v.y > 1 || v.visibility < confidence);
    const calm = (cue?.score ?? 0) < 0.45;
    if (obscured) this.missing = t;
    const palm = solo && central(h[0][0]) ? h[0][0] : null;
    const low = p
      .slice(15, 17)
      .some(
        (v) => v.visibility >= confidence && v.y < 1 && v.y > cy + 0.18 * unit,
      );
    const lifted = p
      .slice(15, 17)
      .find(
        (v) =>
          v.visibility >= confidence &&
          Math.abs(v.x - base?.x) < 0.27 * span &&
          v.y < base.y - 0.14 * unit &&
          v.y > base.y - 0.72 * unit,
      );
    const returning =
      lifted &&
      t - this.missing < 310 &&
      p[0].y < base.head + 0.06 * unit &&
      (calm || cue?.front < 0.82);
    // Bridge a momentary bad skeleton only when the image is stable
    // or the user is leaning behind the last confirmed pair.
    const stationary = cue?.score < 0.14 && t - this.seen < 245;
    const leaning =
      Math.abs(p[0].x - base?.x) > 0.32 * span &&
      (cue?.score ?? 1) < 0.62 &&
      t - this.seen < 950 &&
      this.points &&
      this.points[0].x - this.points[1].x < 0.37;
    if (
      this.active &&
      !pair.length &&
      (stationary || leaning) &&
      !p.slice(15, 17).every((v) => v.y < 1 && v.y > cy + 0.14 * unit)
    ) {
      this.raised = true;
      return this.points;
    }
    const converging =
      palm &&
      cue?.score < 0.52 &&
      p.slice(15, 17).some((v) => v.y > 1) &&
      p
        .slice(15, 17)
        .some(
          (v) =>
            v.y < cy &&
            Math.abs(v.x - palm.x) < 0.45 * span &&
            Math.abs(v.y - palm.y) < 0.2 * unit,
        );
    const cluster =
      !pair.length &&
      !low &&
      base &&
      (converging ||
        returning ||
        (high && t - this.missing < 285 && (calm || cue?.front < 0.85)) ||
        (palm &&
          calm &&
          (high || this.active || obscured || t - this.missing < 350)) ||
        (high && calm && this.active && t - this.lastTight < 450));
    if (cluster) {
      const v = palm || high || lifted;
      const y = limit((0.42 * (cy - v.y)) / unit, 0.075, 0.265);
      if (
        !this.active ||
        !this.points ||
        this.points[0].x - this.points[1].x > 0.215
      ) {
        const x = limit((0.42 * (base.x - cx)) / span, -0.14, 0.14);
        this.points = [new V(x + 0.09, y, 0.27), new V(x - 0.09, y, 0.27)];
      }
      this.start ??= t;
      this.seen = t;
      this.lastTight = t;
      this.active = this.raised = true;
      return this.points;
    }
    if (adjacent && !departing) {
      const x =
        (0.42 * ((p[15].y > 1 ? p[16] : p[15]).x + h[0][0].x - 2 * cx)) /
        (2 * span);
      const y = (0.42 * (cy - h[0][0].y)) / unit;
      this.points = [new V(x + 0.09, y, 0.27), new V(x - 0.09, y, 0.27)];
      this.active = true;
      this.seen = t - age;
    }
    if (
      departing ||
      (pair.length && !raised) ||
      (raised ? t - age : t) - this.seen > (slipping ? 880 : solo ? 440 : 300)
    ) {
      this.points = null;
      this.active = false;
    }
    this.raised = raised && !departing;
    if (this.raised) {
      const next = pair.map(
        (a, j) =>
          new V(0.42 * ((a.x - cx) / span), (0.42 * (cy - a.y)) / unit, 0.27),
      );
      if (!this.points) {
        this.start = t - age;
        this.points = next;
      } else if (Math.abs(this.seen - (t - age)) > 8) {
        const dt = Math.max(0, t - age - this.seen);
        next.forEach((v, j) => {
          const d = this.points[j].distanceTo(v);
          if (d > 0.006)
            this.points[j].lerp(v, 1 - Math.exp(-dt / (d > 0.055 ? 55 : 140)));
        });
        if (t - age - this.start >= 85) this.active = true;
      }
      this.seen = t - age;
      if (this.active && sep < 0.6) this.lastTight = t - age;
    }
    return this.active ? this.points : null;
  }
}
