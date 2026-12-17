// Compare a short history of camera thumbnails. Look for a broad, smooth
// region replacing the background or face when a fist approaches the lens.
// Return evidence only. The pose tracker decides whether this was a strike.
export class Approach {
  history = [];
  sample(rgb, t, box, channels = 4) {
    const w = 96,
      h = 54,
      n = w * h;
    this.history = this.history.filter(
      (f) => t - f.t < 240 && Math.abs(box.w - f.box.w) < 0.015,
    );
    const old = this.history.find((f) => t - f.t <= 205);
    const edges = new Uint8Array(n),
      smooth = new Uint8Array(n);
    let detail = 0;
    for (let y = 1; y < h; y++)
      for (let x = 1; x < w; x++) {
        const k = y * w + x;
        let gradient = 0;
        for (let c = 0; c < 3; c++) {
          const i = k * channels + c;
          gradient +=
            Math.abs(rgb[i] - rgb[i - channels]) +
            Math.abs(rgb[i] - rgb[i - w * channels]);
        }
        if (gradient < 72) smooth[k] = 1;
        if (gradient >= 42) {
          edges[k] = 1;
          detail++;
        }
      }
    this.history.push({ rgb, t, box, edges, detail });
    if (!old || t - old.t < 88) return null;
    const sum = new Uint16Array(n);
    // A retreat reveals detail. Favor regions that instead obscure edges.
    const incoming = new Int16Array(n);
    let changed = 0;
    for (let y = 1; y < h; y++) {
      let count = 0,
        weight = 0;
      for (let x = 1; x < w; x++) {
        const k = y * w + x;
        let diff = 0;
        for (let c = 0; c < 3; c++) {
          const i = k * channels + c;
          diff += Math.abs(rgb[i] - old.rgb[i]);
        }
        if (diff > 78) {
          changed++;
          if (smooth[k]) count++;
          weight += edges[k] ? -1 : 1 + old.edges[k];
        }
        sum[k] = sum[k - w] + count;
        incoming[k] = incoming[k - w] + weight;
      }
    }
    if (changed > n * 0.47) return null;
    const size = 17;
    let best = 0,
      x = 0.5,
      y = 0.5;
    for (let j = size; j < h; j++)
      for (let i = size; i < w; i++) {
        const k = j * w + i;
        const score =
          sum[k] - sum[k - size] - sum[k - size * w] + sum[k - size * w - size];
        if (score > best) {
          best = score;
          x = (i - 8) / w;
          y = (j - 8) / h;
        }
      }
    let strength = 0,
      axis = 0,
      height = 0;
    const r = 20;
    for (let j = r; j < h; j++)
      for (let i = r; i < w; i++) {
        const k = j * w + i;
        const v =
          incoming[k] -
          incoming[k - r] -
          incoming[k - w * r] +
          incoming[k - w * r - r];
        if (v > strength) {
          strength = v;
          axis = (i - 9.5) / w;
          height = (j - 9.5) / h;
        }
      }
    if (!best && !detail && !changed) return null;
    return {
      x: box.x + x * box.w,
      y: box.y + y * box.h,
      score: best / (size * size),
      front: strength / (r * r),
      axis: box.x + box.w * axis,
      height: box.y + box.h * height,
      detail,
      before: old.detail,
    };
  }
}

// A retreat restores background texture as the forward motion dies away.
// Compare with the pre-punch reference so exposure noise alone cannot rearm.
export function retreating(cue, reference, elapsed) {
  return (
    elapsed >= 85 &&
    elapsed < 460 &&
    reference > 0 &&
    cue?.front < 0.5 &&
    cue.detail >= reference * 0.86 &&
    cue.detail - cue.before > Math.max(85, reference * 0.07)
  );
}

// A fast fist can obscure its own wrist. Use recent guard history and
// the remaining hand to disambiguate a central blur. No pixels are saved.
export class LensJab {
  ready = [-Infinity, -Infinity];
  last = [-Infinity, -Infinity];
  active = [-Infinity, -Infinity];
  returned = [false, false];
  update(t, p, h, age, cue, b, aspect, c, fired) {
    const cx = (p[11].x + p[12].x) / 2,
      span = b.span,
      unit = span * aspect;
    const hands = Math.abs(age) < 175 ? h || [] : [];
    for (let j = 0; j < 2; j++) {
      const v = p[15 + j];
      if (
        hands.length === 2 &&
        hands.some(
          (hand) =>
            Math.abs(hand[0].x - cx) < 0.63 * span &&
            (hand[0].x - cx) * (j ? -1 : 1) > 0.08 * span &&
            Math.abs(hand[0].y - p[0].y) < 0.54 * unit,
        )
      )
        this.ready[j] = t - age;
      if (
        v.visibility >= c &&
        v.y > p[0].y - 0.32 * unit &&
        v.y < p[11 + j].y + 0.12 * unit &&
        Math.abs(v.x - cx) < 0.68 * span
      )
        this.ready[j] = t;
    }
    // A fresh palm and matching wrist back beside the face can rearm
    // a double jab early. A disappearing wrist alone never rearms it.
    for (let j = 0; j < 2; j++) {
      const v = p[15 + j];
      if (
        t - age - this.last[j] > 105 &&
        Math.abs(age) < 125 &&
        cue?.score < 0.4 &&
        v.visibility >= c &&
        v.y < 1 &&
        (v.x - cx) * (j ? -1 : 1) > 0.08 * span &&
        Math.abs(v.y - p[0].y) < 0.5 * unit &&
        hands.some(
          ([w]) => Math.hypot(w.x - v.x, (w.y - v.y) / aspect) < 0.14 * span,
        )
      ) {
        this.returned[j] = true;
        this.active[j] = Math.min(t, this.active[j]);
      }
    }
    const lost = p.slice(15, 17).map((v) => v.y > 1);
    if (lost.every(Boolean)) this.bothLost = t;
    if (lost[0] !== lost[1]) {
      this.lostSide = Number(lost[1]);
      this.lostTime = t;
    }
    const pending = this.ambiguous;
    this.ambiguous = false;
    const since = t - Math.max(...this.last);
    const prev = this.last[0] > this.last[1] ? 0 : 1;
    // Keep the extension while fine detail is still missing, even if the
    // fist stops and consecutive camera frames become identical.
    if (
      since < 480 &&
      t <= this.active[prev] &&
      cue?.detail != null &&
      (cue.detail < this.reference * 0.91 ||
        (cue.front > 0.88 && cue.detail <= cue.before + 40))
    ) {
      this.active[prev] = Math.max(this.active[prev], t + 78);
    }
    if (retreating(cue, this.reference, since))
      this.active[prev] = Math.min(t, this.active[prev]);
    if (
      since > 165 &&
      cue?.detail > cue?.before + 190 &&
      cue.detail > this.reference * 0.84
    )
      this.active[prev] = Math.min(this.active[prev], t);
    // A strong second impact can appear above the face in a combo.
    const highFollowUp =
      since < 420 && cue?.front > 1.1 && cue.detail < cue.before - 125;
    if (
      !cue ||
      cue.score < 0.53 ||
      (cue.y < p[0].y - 0.46 * unit && !highFollowUp) ||
      Math.abs(cx - b.x) > 0.36 * span ||
      Math.abs(p[0].x - b.x) > 0.4 * span
    )
      return -1;
    // A broad new occluder can make the pose model hallucinate two
    // visible wrists or swap sides. Use the camera axis before the
    // shoulder fit collapses. A high central wrist can be a closed cover.
    const highCenter = p
      .slice(15, 17)
      .some(
        (w) => w.y < b.y - 0.26 * unit && Math.abs(w.x - b.x) < 0.22 * span,
      );
    const offset = (cue.axis - b.x) / span;
    const approach =
      cue.front >= 0.72 &&
      (cue.detail < cue.before + 45 ||
        (cue.front > 1.1 && cue.detail < cue.before * 1.1)) &&
      (cue.height > 0.28 || highFollowUp);
    const strong =
      approach && (cue.front > 0.97 || cue.before - cue.detail > 85);
    const lone = hands.length === 1 ? hands[0][0] : null;
    const missing = p.slice(15, 17).map((w) => w.y > 1 || w.visibility < c);
    const oneLost = missing[0] !== missing[1];
    // If both wrists cross or the missing side contradicts a central
    // approach, wait for the expanding patch to resolve the side.
    const crossed = p[15].x < p[16].x;
    const central = Math.abs(offset) < 0.2;
    const duplicate =
      hands.length === 2 &&
      Math.abs(hands[0][0].x - hands[1][0].x) < 0.1 * span;
    const closing =
      t - this.bothLost < 180 &&
      p
        .slice(15, 17)
        .some(
          (v) => v.y < b.y - 0.14 * unit && Math.abs(v.x - b.x) < 0.25 * span,
        );
    if (closing && cue.front < 0.86 && !lone) return -1;
    const collapsed = p[11].x < p[12].x && t - this.lostTime < 175 && strong;
    if (
      !collapsed &&
      approach &&
      central &&
      !lone &&
      (crossed || duplicate || (Math.abs(offset) < 0.07 && !oneLost))
    ) {
      this.ambiguous = true;
      return -1;
    }
    const j = collapsed
      ? this.lostSide
      : strong && oneLost && central && lost.some(Boolean)
        ? Number(missing[1])
        : strong && (Math.abs(offset) > 0.07 || missing.every(Boolean))
          ? Number(offset < 0)
          : lone && Math.abs(lone.x - cx) > 0.14 * span
            ? Number(lone.x > cx)
            : Number(cue.x < cx);
    const side = j ? -1 : 1,
      w = p[15 + j],
      other = p[16 - j];
    const x = (side * (cue.x - cx)) / span;
    const absent = w.y > 1 || w.visibility < c;
    const displaced =
      absent ||
      side * (w.x - cx) > 0.68 * span ||
      w.y > p[11 + j].y + 0.15 * unit;
    const support =
      lone &&
      side * (cx - lone.x) > 0.14 * span &&
      Math.abs(lone.y - p[0].y) < 0.63 * unit;
    const nearLens =
      support && cue.score > 0.81 && x > 0.23 && (w.x - cx) * side < 0;
    // For a smaller fist against the torso, require a visible guard
    // hand on the other side and corroboration from the motion patch.
    const supported =
      support &&
      cue.front > 0.53 &&
      cue.detail < cue.before + 45 &&
      cue.height > 0.3 &&
      Math.abs(offset) < 0.52 &&
      offset * side > -0.15 &&
      Math.abs(w.x - cx) < 0.5 * span &&
      w.y > p[0].y &&
      (absent || (cue.score > 0.65 && cue.before - cue.detail > 65));
    const optical =
      supported ||
      (strong &&
        (Math.abs(offset) > 0.07 || missing.some(Boolean)) &&
        (!highCenter || cue.front > 0.96 || p[0].y < b.head - 0.25 * unit) &&
        (displaced ||
          support ||
          cue.front > 0.97 ||
          p[0].y < b.head - 0.25 * unit ||
          hands.length === 0 ||
          pending ||
          missing.some(Boolean)));
    const rearmed =
      this.returned[j] &&
      optical &&
      t - this.last[j] >= (strong && cue.front > 0.92 ? 215 : 270) &&
      fired[j] === this.last[j];
    if (
      (approach &&
        highCenter &&
        cue.front < 0.97 &&
        p[0].y >= b.head - 0.25 * unit &&
        !support) ||
      (cue.front != null &&
        cue.front < 0.52 &&
        cue.detail > cue.before + 100) ||
      (since < 400 &&
        !strong &&
        cue.front != null &&
        cue.detail > cue.before + 95) ||
      (cue.score < 0.65 && !supported) ||
      since < (strong && oneLost && prev !== j ? 120 : 165) ||
      (!optical && x < -0.4) ||
      (t - this.ready[j] > 520 && !(optical && since < 500)) ||
      (!rearmed && (t - this.last[j] < 540 || t - fired[j] < 480)) ||
      t - fired[1 - j] < (strong && oneLost ? 120 : 145) ||
      (!optical && !displaced && !nearLens) ||
      (!optical &&
        !support &&
        (cue.score < 0.68 ||
          x < 0 ||
          other.y > 1 ||
          other.visibility < c * 0.62))
    )
      return -1;
    this.reference = cue.before;
    this.returned[j] = false;
    this.last[j] = t;
    this.active[j] = t + 180;
    this.active[1 - j] = -Infinity;
    return j;
  }
}
