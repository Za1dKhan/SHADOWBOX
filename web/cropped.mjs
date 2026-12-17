import { retreating } from "./approach.mjs";
// When neutral elbows are below the image, world-depth spikes are unreliable.
// Use optical expansion, measured palm size and short wrist trajectories instead.
export class Cropped {
  history = [];
  last = -Infinity;
  lastSide = -1;
  held = [-Infinity, -Infinity];
  edge = [-Infinity, -Infinity];
  until = -Infinity;
  guardUntil = -Infinity;
  dipUntil = -Infinity;
  crossUntil = -Infinity;

  update({ p, h, handAge, t, cue }, b, aspect, missing = false) {
    const u = b.span * aspect;
    const palms =
      Math.abs(handAge) < 165
        ? (h || [])
            .filter((a) => a[17] && a[5] && a[9])
            .map((a) => ({
              tilt: (a[9].x - a[0].x) / b.span,
              x: (a[0].x - b.x) / b.span,
              y: (b.y - a[0].y) / u,
              width:
                Math.hypot(a[5].x - a[17].x, (a[5].y - a[17].y) / aspect) /
                b.span,
            }))
            .sort((a, b) => b.x - a.x)
        : [];
    this.history = this.history.filter((r) => t - r.t < 420);
    // At low frame rates keep enough observations to verify a retraction.
    // Cap the extra time so a stall cannot suppress an unrelated punch.
    const dt = this.history
      .slice(1)
      .map((v, i) => v.t - this.history[i].t)
      .sort((a, b) => a - b);
    const cadence =
      dt.length >= 2
        ? Math.max(1, Math.min(1.32, dt[Math.floor((dt.length - 1) / 2)] / 70))
        : 1;
    const recent = this.history.filter((r) => t - r.t < 260 * cadence);
    const w = [p[15], p[16]],
      span = (p[11].x - p[12].x) / b.span;
    const {
      score = 0,
      front = 0,
      axis = b.x,
      height = 0,
      before = 0,
      detail = 0,
      x = axis,
    } = cue || {};
    const loss = before - detail;
    const pair = palms.length === 2 && palms[0].x - palms[1].x > 0.11;
    const big = palms.map((a) => a.width > 0.41);
    const up = w.every((v) => v.y < b.head + 0.04 * u);
    const open = w.every(
      (v) => Math.abs(v.x - b.x) > 0.58 * b.span && v.y < b.y - 0.11 * u,
    );
    const together = Math.abs(w[0].x - w[1].x) < 0.48 * b.span;
    const tilted = palms.some(
      (a) => a.y > 0.62 && Math.abs(a.tilt) > 0.12 && a.tilt * a.x > 0.018,
    );
    const raised =
      pair &&
      palms.every((a) => a.y > 0.55) &&
      Math.abs(palms[0].x - palms[1].x) < 0.8;
    if (
      up &&
      together &&
      (tilted ||
        (raised && span > 0.43 && palms[0].x - palms[1].x > 0.38) ||
        this.history.some((r) => r.open) ||
        t < this.crossUntil)
    )
      this.crossUntil = t + 240;
    if (open) this.crossUntil = -Infinity;
    const crossing = t < this.crossUntil;
    const hiddenPair =
      palms.length === 1 &&
      Math.abs(palms[0].x) < 0.23 &&
      palms[0].y > 0.29 &&
      palms[0].width > 0.145 &&
      palms[0].width < 0.32 &&
      span < 0.72;
    const tight =
      hiddenPair ||
      (pair &&
        !big.some(Boolean) &&
        palms[0].x > 0 &&
        palms[1].x < 0 &&
        palms[0].x - palms[1].x < 0.54 &&
        palms.every((a) => a.y > -0.1 && Math.abs(a.x) < 0.65));
    let guard = "";
    if (crossing) guard = "Cross guard";
    else if (
      pair &&
      !big.some(Boolean) &&
      palms.every((a) => Math.abs(a.x) < 0.82)
    ) {
      guard = palms.every((a) => a.y < -0.03)
        ? "Low guard"
        : palms.every((a) => a.y > -0.16)
          ? "High guard"
          : "";
    } else if (
      palms.length === 1 &&
      palms[0].y > 0.08 &&
      Math.abs(palms[0].x) < 0.52 &&
      !big[0] &&
      w.some((v) => v.y > 1.1)
    )
      guard = palms[0].x > 0 ? "Left cover" : "Right cover";
    if (
      !guard &&
      !crossing &&
      together &&
      span < 0.65 &&
      w.every((a) => a.y < b.y + 0.06 * u) &&
      !big.some(Boolean)
    )
      guard = "High guard";
    if (hiddenPair && !crossing) guard = "High guard";
    if (
      !crossing &&
      together &&
      w.every((v) => v.y < b.y) &&
      palms.length === 1 &&
      Math.abs(palms[0].x) < 0.32 &&
      span < 0.68
    )
      guard = "High guard";
    // Large circular motions are not stationary cheek guards.
    if (
      guard === "High guard" &&
      !tight &&
      (open || palms.some((a) => Math.abs(a.x) > 0.65 || a.y > 0.55))
    )
      guard = "";
    if (guard) {
      this.guard = guard;
      this.guardUntil = t + 175;
    } else if (t < this.guardUntil && score < 0.52 && !open) guard = this.guard;
    // Behind joined fists the pose detector can swap shoulders. Require a
    // previously raised guard plus loss of the face/shoulder geometry.
    if (
      (tight || this.history.filter((r) => r.tight).length >= 2) &&
      !crossing &&
      (missing || span < 0.21) &&
      (this.history.filter((r) => r.elevated).length >= 2 ||
        (span < 0.21 && palms.some((a) => a.y > 0.63))) &&
      (up || this.history.some((r) => r.up || r.tight))
    ) {
      this.dipStart = t;
      this.dipUntil = t + 340;
    }
    // A compact high guard can leave both shoulders visible. Confirm
    // downward face travel behind the wrists, or sustain an existing dip
    // during a brief recovery of the estimated shoulder width.
    if (
      tight &&
      pair &&
      !crossing &&
      !missing &&
      palms.every((a) => a.y > 0.34)
    ) {
      const ears = (p[7].y + p[8].y) / 2;
      const descending =
        palms.every((a) => a.y > 0.6) &&
        p[0].y > b.head + 0.055 * u &&
        ears > b.faceY + 0.023 * u &&
        this.history.some((r) => r.elevated && ears - r.ears > 0.04 * u);
      if (
        descending ||
        (t < this.dipUntil && span < 0.55 && t - this.dipStart < 850)
      )
        this.dipUntil = t + 220;
    }
    if (pair && palms.every((a) => a.y < 0.17)) this.dipUntil = -Infinity;
    const duck = t < this.dipUntil && !crossing;
    const bothLow = w.every((v) => v.y > 1.08);

    for (let j = 0; j < 2; j++) {
      const palm = palms.find((a) => a.x * (j ? -1 : 1) > 0.07);
      if (
        palm?.width > 0.41 &&
        this.history.some(
          (r) =>
            r.large[j] &&
            t - r.t > 70 &&
            Math.abs(t - handAge - r.handTime) > 15,
        )
      )
        this.held[j] = t + 320;
      if (palm?.width < 0.26 && score > 0.25) this.held[j] = -Infinity;
      if (w[j].y < 0.23 && w[1 - j].y > 1) this.edge[j] = t;
    }
    if (
      open &&
      big.some(Boolean) &&
      score < 0.32 &&
      w.every((a) => a.y < b.y)
    ) {
      // One near fist can hide its own knuckles. Require symmetric extension
      // and a quiet optical field before holding both.
      if (this.history.some((r) => r.open && r.large.some(Boolean)))
        this.held.fill(t + 240);
    }
    const held = this.held.map((v) => v > t);
    // Near-lens holds can start with a wrist outside the image.
    const reach = held.findIndex(
      (v, j) =>
        v &&
        !held[1 - j] &&
        w[1 - j].y > 1.08 &&
        !this.history.some((r) => r.held[j]) &&
        this.history.some((r) => r.front > 0.45),
    );
    let side = Number(axis < b.x);
    if (Math.abs(axis - b.x) < 0.027 && Math.abs(x - b.x) > 0.06)
      side = Number(x < b.x);
    if (
      Math.abs(axis - b.x) < 0.11 &&
      (Math.abs(x - b.x) < 0.09 ||
        Math.sign(axis - b.x) !== Math.sign(x - b.x)) &&
      palms.length === 1 &&
      Math.abs(palms[0].x) > 0.26 &&
      palms[0].width < 0.27
    )
      side = Number(palms[0].x > 0);
    // A glove already pulled back into view on the previous striking
    // side can be the stationary hand when the other fist hides the face.
    if (
      side === this.lastSide &&
      this.kind === "straight" &&
      t - this.last < 720 * cadence &&
      t - this.last > 300 &&
      front > 0.92 &&
      palms.length === 1 &&
      palms[0].width < 0.25 &&
      palms[0].x * (side ? -1 : 1) > 0.42 &&
      recent.some(
        (r) =>
          r.w[1 - side].y > 1.18 &&
          r.palms.length === 1 &&
          Math.abs(r.palms[0].x - palms[0].x) < 0.14,
      )
    )
      side = 1 - side;
    const sign = side ? -1 : 1;
    const highBoth = w.every((v) => v.y < b.head + 0.1 * u);
    const support = palms.some((a) => a.x * sign < -0.12 && a.width < 0.32);
    const recentWide = recent.some(
      (r) => r.open || (r.up && r.together && !r.tight),
    );
    const returnFromEdge = t - this.edge[side] < 650;
    const rising =
      recent.some((r) => r.w[side].y > b.y + 0.16 * u) &&
      w[side].y < b.head + 0.15 * u &&
      w[1 - side].y > b.head + 0.16 * u;
    const upper =
      support &&
      rising &&
      Math.abs(axis - b.x) < 0.55 * b.span &&
      front > 0.34 &&
      score > 0.4 &&
      recent.some((r) => r.height > b.y - 0.22 * u);
    // At the lower border there may be very little foreground left.
    // Check for an observed plunge below a low guard and a supporting palm.
    const bodyFollow =
      side !== this.lastSide &&
      t - this.last < 570 &&
      this.low &&
      height > 0.68 &&
      w[side].y > 1.12 &&
      w[1 - side].y < 1 &&
      recent.some((r) => r.w[side].y < 1) &&
      palms.some((a) => a.x * sign < -0.26 && a.y < 0) &&
      loss > 95 &&
      front > 0.23;
    const low =
      bodyFollow ||
      (height > b.y - 0.2 * u &&
        w[side].y > b.y - 0.02 * u &&
        front > 0.52 &&
        loss > 45 &&
        score > 0.54 &&
        !bothLow);
    const advancing =
      front > 0.57 && score > 0.86 && support && height > b.head && loss < -130;
    // A punch aimed along the viewing axis may barely move the wrist
    // sideways. Require an advancing elbow and a growing patch on that side.
    const previous = recent.at(-1);
    const driving =
      previous &&
      !missing &&
      t - previous.t <= 140 &&
      previous.elbows[side] - p[13 + side].y > 0.09 * u &&
      previous.elbows[1 - side] - p[14 - side].y < 0.065 * u &&
      Math.abs(axis - b.x) < 0.57 * b.span &&
      height > b.head - 0.14 * u &&
      score > 0.38 &&
      front > previous.front + 0.11 &&
      support &&
      !tight &&
      !open &&
      !crossing &&
      !duck;
    const axial =
      driving &&
      !low &&
      front > 0.47 &&
      score > 0.55 &&
      loss > 90 &&
      Math.abs(previous.axis - axis) < 0.24 * b.span &&
      previous.front > 0.12 &&
      !upper;
    const burst =
      axial ||
      (front > 0.69 &&
        score > 0.64 &&
        height > 0.28 &&
        (loss > 0 || score > 0.78 || support)) ||
      advancing ||
      (front > 0.57 &&
        score > 0.78 &&
        height > 0.6 &&
        support &&
        w[1 - side].y > 1.2 &&
        Math.abs(axis - b.x) < 0.13 &&
        loss > 0) ||
      (front > 0.61 &&
        score > 0.63 &&
        support &&
        t - this.last < 510 * cadence &&
        side === this.lastSide &&
        (w[side].x - w[1 - side].x) * sign < 0.1 &&
        recent.some((r) => r.front < 0.22)) ||
      (support &&
        front > 0.59 &&
        score > 0.58 &&
        loss > 135 &&
        height > 0.58 &&
        recent.some((r) => r.front > 0.38 && r.front < front)) ||
      (front > 0.8 &&
        score > 0.72 &&
        height > 0.64 &&
        recent.some(
          (r) =>
            r.front > 0.43 && r.front < 0.65 && Math.abs(r.axis - axis) < 0.1,
        )) ||
      (front > 0.61 && score > 0.86 && loss > 50 && height > 0.48);
    const motionless =
      pair &&
      !big.some(Boolean) &&
      recent.some(
        (r) =>
          t - r.t >= 95 &&
          r.palms.length === 2 &&
          r.palms.every(
            (a, i) =>
              Math.abs(a.x - palms[i].x) < 0.04 &&
              Math.abs(a.y - palms[i].y) < 0.04,
          ),
      ) &&
      w.every((v) => v.y < b.head + 0.14 * u);
    const sweeping =
      !(loss < 0 && highBoth && p[13 + side].y > b.y - 0.12 * u) &&
      Math.abs(axis - b.x) > 0.63 * b.span &&
      loss < 100 &&
      w[side].y < 1.45 &&
      ((front > 0.78 &&
        loss < -140 &&
        w[1 - side].y < 1.14 &&
        Math.abs(axis - b.x) > 0.8 * b.span &&
        w[side].y < 1) ||
        (support &&
          (loss > 0 || front > 0.82 || Math.abs(axis - b.x) > b.span)) ||
        w[side].y < b.head - 0.26 * u) &&
      height > 0.44 &&
      !(w[side].y > 1 && w[1 - side].y < b.y && Math.abs(x - b.x) < 0.22);
    const opening =
      !support &&
      ((height < 0.5 && front < 0.9 && !upper) ||
        (Math.abs(axis - b.x) < 0.12 &&
          w.every((a) => a.y < b.y + 0.12 * u) &&
          front < 0.9) ||
        (w[1 - side].y > 1.2 && Math.abs(axis - b.x) > b.span && loss < 0));
    // The opposite fist can uncover textured background on retraction.
    const retreat =
      (height < 0.4 &&
        t - this.last < 800 &&
        side !== this.lastSide &&
        w[side].y > b.head + 0.27 * u) ||
      (pair &&
        w[side].y < b.head + 0.1 * u &&
        t - this.last < 650 * cadence &&
        front < 0.82 &&
        loss > 0);
    const resetAfterArc = recent.some(
      (r) => r.front < 0.16 && r.w[side].y > b.head && r.w[side].y < 1,
    );
    // Require an independent optical burst before interrupting a held
    // glove. A return with a large palm packet must not score again.
    if (
      front > 0.8 &&
      score > 0.7 &&
      axis !== b.x &&
      loss > 110 &&
      t - this.last > 285 &&
      t - this.last < 620 &&
      (support || loss > 210) &&
      !held[side]
    ) {
      held[1 - side] = false;
      this.held[1 - side] = -Infinity;
    }
    const highSwitch =
      side !== this.lastSide &&
      front > 1 &&
      score > 0.93 &&
      w[side].y < b.head - 0.3 * u &&
      p[13 + side].y < b.y &&
      Math.abs(axis - b.x) > 0.45 * b.span;
    const deflect =
      (height < 0.36 && loss < 0 && pair && !big.some(Boolean)) ||
      (height < 0.32 && t - this.last < 1000) ||
      (w[1 - side].y > 1.22 &&
        !support &&
        Math.abs(axis - b.x) > b.span &&
        !recent.some((r) => r.w[side].y < 0.5)) ||
      (!support &&
        Math.abs(axis - b.x) < 0.08 &&
        front < 0.9 &&
        w.some((v) => v.y < b.head + 0.05 * u)) ||
      retreat ||
      motionless ||
      opening ||
      crossing ||
      open ||
      (tight && !support) ||
      (highBoth && together) ||
      recentWide ||
      duck ||
      returnFromEdge ||
      held.some(Boolean) ||
      (bothLow && !support && (loss < 0 || recent.some((r) => r.up))) ||
      (!support &&
        Math.abs(axis - b.x) < 0.12 &&
        Math.min(...w.map((v) => v.y)) < b.head - 0.14 * u &&
        p[13].y < b.y + 0.16 * u &&
        p[14].y < b.y + 0.16 * u) ||
      (pair &&
        t - this.last < 1100 * cadence &&
        this.kind === "hook" &&
        side === this.lastSide &&
        height < 0.65 &&
        front < 0.95 &&
        loss < 100) ||
      (t - this.last < 340 &&
        side !== this.lastSide &&
        !support &&
        front < 0.95) ||
      (this.kind === "hook" &&
        side === this.lastSide &&
        !resetAfterArc &&
        t - this.last < 1000 * cadence) ||
      (this.kind === "hook" &&
        t - this.last < 850 * cadence &&
        !support &&
        front < 0.82) ||
      (up && !support) ||
      (together &&
        Math.abs(axis - b.x) < 0.13 &&
        w.every((v) => v.y < b.y + 0.12 * u) &&
        !support &&
        front < 0.9);
    const reset = recent.some((r) => r.t > this.last && r.front < 0.33);
    const repeat = side === this.lastSide;
    const elapsed = t - this.last;
    if (
      this.kind === "straight" &&
      !held[this.lastSide] &&
      retreating(cue, this.reference, elapsed)
    ) {
      this.until = Math.min(this.until, t);
      this.retracted = true;
    }
    // Require a distinct incoming pulse after the return, not just another
    // frame from a single blurred fist. Keep guard and overlap exclusions.
    const second =
      repeat &&
      this.kind === "straight" &&
      this.retracted &&
      elapsed < 530 &&
      front > 0.8 &&
      score > 0.72 &&
      loss > 115 &&
      height > 0.42 &&
      !tight &&
      !motionless;

    const cooldown = second
      ? 210
      : this.kind === "hook"
        ? repeat
          ? 710 * cadence
          : 420
        : repeat
          ? reset &&
            (loss > 190 ||
              (support &&
                (w[side].x - w[1 - side].x) * sign < 0.1 &&
                front > 0.61))
            ? 275
            : 530 * cadence
          : 270;
    let event = -1;
    const occludedStrike =
      missing &&
      !tight &&
      !duck &&
      front > 0.95 &&
      loss > 70 &&
      score > 0.86 &&
      recent.some((r) => r.front > 0.92 && Math.abs(r.axis - axis) < 0.17);
    if (!missing && reach >= 0 && t - this.last > 650) {
      event = reach;
      this.retracted = false;
      this.reference = before;
      this.last = t;
      this.lastSide = reach;
      this.kind = "straight";
      this.low = false;
    } else if (
      (!missing || occludedStrike) &&
      (!deflect || (highSwitch && !tight && !crossing && !duck && !open)) &&
      (burst || upper || low) &&
      t - this.last > (highSwitch ? 205 : cooldown)
    ) {
      event = side;
      this.kind =
        (upper && !burst && front < 0.72 && height > 0.6) ||
        (support &&
          Math.abs(axis - b.x) < 0.5 * b.span &&
          height > 0.74 &&
          w[side].y < b.head - 0.14 * u &&
          recent.some((r) => r.w[side].y > b.y + 0.08 * u))
          ? "uppercut"
          : sweeping
            ? "hook"
            : "straight";
      this.low = low && !burst;
      this.last = t;
      this.lastSide = side;
      this.reference = before;
      this.retracted = false;
      this.until = t + (this.kind === "straight" ? 155 : 270);
    }
    if (
      t - this.last < 170 &&
      !held[this.lastSide] &&
      this.kind === "straight" &&
      w[this.lastSide].y < b.head - 0.35 * u &&
      p[13 + this.lastSide].y < b.y + 0.07 * u
    ) {
      this.kind = "hook";
      this.until = this.last + 285;
    }
    // Project around the upper/side border using the last two actual
    // samples only. Never feed the estimate back as an observation.
    const border = w.map((v, j) => {
      const prev = recent.at(-1),
        older = recent.at(-2);
      const near = (a) => a.y < 0.38 || a.x < 0.13 || a.x > 0.87;
      const seen = (a) =>
        a.x >= 0 &&
        a.x <= 1 &&
        a.y >= 0 &&
        a.y <= 1 &&
        (a.visibility ?? 1) > 0.35;
      if (!missing && seen(v) && near(v)) return v;
      if (
        !prev ||
        !older ||
        t - prev.t > 145 ||
        !near(prev.w[j]) ||
        !seen(prev.w[j]) ||
        !seen(older.w[j])
      )
        return null;
      const ratio = Math.min(1, (t - prev.t) / Math.max(1, prev.t - older.t));
      const predict = (k) =>
        prev.w[j][k] +
        ratio * Math.max(-0.1, Math.min(0.1, prev.w[j][k] - older.w[j][k]));
      if (!seen(v) || v.y - prev.w[j].y > 0.45)
        return { x: predict("x"), y: predict("y") };
      return null;
    });
    // Continue a slower extension only while the same area still obscures
    // detail. Never re-open an expired extension from a later frame.
    if (
      event < 0 &&
      this.kind === "straight" &&
      t < this.until &&
      elapsed < 300 &&
      !this.retracted &&
      front > 0.65 &&
      loss > 95 &&
      side === this.lastSide &&
      !tight
    )
      this.until = Math.max(this.until, t + 70);
    const active = t < this.until ? this.lastSide : -1;
    if (active >= 0 || held.some(Boolean)) guard = "";
    this.history.push({
      t,
      elbows: [p[13].y, p[14].y],
      axis,
      w,
      palms,
      held,
      ears: (p[7].y + p[8].y) / 2,
      elevated: tight && pair && palms.every((a) => a.y > 0.36),
      front,
      up,
      open,
      together,
      tight,
      height,
      handTime: t - handAge,
      large: [1, -1].map((s) =>
        palms.some((a) => a.x * s > 0.07 && a.width > 0.41),
      ),
    });
    return {
      lead: driving && !deflect && elapsed > 250 && !motionless ? side : -1,
      event,
      active,
      border,
      kind: this.kind,
      low: this.low,
      guard,
      crossing,
      tight,
      held,
      palms,
      duck,
      open,
      elapsed: t - this.last,
    };
  }
}
