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
  const boost =
    1 +
    3.8 *
      limit((speed - 0.35) / 2, 0, 1) *
      limit((delta - 0.025) / 0.17, 0, 1) ** 2;
  return 1 - Math.exp(-dt / Math.max(1, ms / boost));
}

export class WristHistory {
  tracks = [null, null];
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
      if (
        flipped + (near ? 0.055 : 0.21) < direct &&
        (near || flipped < 0.22)
      ) {
        swapped = true;
        for (let i = 15; i <= 21; i += 2)
          [raw[i], raw[i + 1]] = [raw[i + 1], raw[i]];
      }
    }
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
export function restore(points, box) {
  if (!box || !points) return points;
  return points.map((v) => ({
    ...v,
    x: box.x + v.x * box.w,
    y: box.y + v.y * box.h,
    z: v.z * box.w,
  }));
}
