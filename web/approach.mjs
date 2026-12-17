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
    this.history.push({ rgb, t, box });
    if (!old || t - old.t < 110) return null;
    const sum = new Uint16Array(n);
    let changed = 0;
    for (let y = 1; y < h; y++) {
      let count = 0;
      for (let x = 1; x < w; x++) {
        const k = y * w + x;
        let diff = 0,
          texture = 0;
        for (let c = 0; c < 3; c++) {
          const i = k * channels + c;
          diff += Math.abs(rgb[i] - old.rgb[i]);
          texture +=
            Math.abs(rgb[i] - rgb[i - channels]) +
            Math.abs(rgb[i] - rgb[i - w * channels]);
        }
        if (diff > 78) {
          changed++;
          if (texture < 72) count++;
        }
        sum[k] = sum[k - w] + count;
      }
    }
    if (changed > n * 0.47) return null;
    const size = 17;
    let best = 0,
      x,
      y;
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
    if (!best) return null;
    return {
      x: box.x + x * box.w,
      y: box.y + y * box.h,
      score: best / (size * size),
    };
  }
}

// A fast fist can obscure its own wrist. Use recent guard history and
// the remaining hand to disambiguate a central blur. No pixels are saved.
export class LensJab {
  ready = [-Infinity, -Infinity];
  last = [-Infinity, -Infinity];
  active = [-Infinity, -Infinity];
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
    if (
      !cue ||
      cue.score < 0.65 ||
      cue.y < p[0].y - 0.46 * unit ||
      Math.abs(cx - b.x) > 0.36 * span ||
      Math.abs(p[0].x - b.x) > 0.4 * span
    )
      return -1;
    const lone = hands.length === 1 ? hands[0][0] : null;
    const j =
      lone && Math.abs(lone.x - cx) > 0.14 * span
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
    if (
      x < -0.4 ||
      t - this.ready[j] > 520 ||
      t - this.last[j] < 540 ||
      t - fired[j] < 480 ||
      t - fired[1 - j] < 145 ||
      (!displaced && !nearLens) ||
      (!support &&
        (cue.score < 0.68 ||
          x < 0 ||
          other.y > 1 ||
          other.visibility < c * 0.62))
    )
      return -1;
    this.last[j] = t;
    this.active[j] = t + 180;
    this.active[1 - j] = -Infinity;
    return j;
  }
}
