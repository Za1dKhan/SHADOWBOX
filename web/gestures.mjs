// Seated motion history. Only detector measurements enter these tracks.
// In particular the trial script and the predicted rig cannot generate evidence.
export class Gestures {
  history = [];
  lastArc = [-Infinity, -Infinity];
  edge = [-Infinity, -Infinity];
  top = [-Infinity, -Infinity];
  support = [-Infinity, -Infinity];
  large = [-Infinity, -Infinity];
  held = [false, false];
  released = [-Infinity, -Infinity];
  update({ p, h, t, handAge, cue }, b, aspect) {
    const unit = b.span * aspect;
    const hands =
      Math.abs(handAge) < 160
        ? h?.filter((a) => a[17] && a[9] && a[5]) || []
        : [];
    const palms = hands
      .map((a) => ({
        x: (a[0].x - b.x) / b.span,
        y: (b.y - a[0].y) / unit,
        width:
          Math.hypot(a[5].x - a[17].x, (a[5].y - a[17].y) / aspect) / b.span,
        tilt: (a[9].x - a[0].x) / b.span,
        rise: (a[0].y - a[9].y) / unit,
      }))
      .sort((a, b) => b.x - a.x);
    const wrists = [0, 1].map((j) => ({
      x: ((p[15 + j].x - b.x) * (j ? -1 : 1)) / b.span,
      y: p[15 + j].y,
      elbow: p[13 + j].y,
    }));
    this.history = this.history.filter((r) => t - r.t < 420);
    const recent = this.history.filter((r) => t - r.t < 260);
    const pair = palms.length === 2 && palms[0].x - palms[1].x > 0.16;
    const calm = cue?.score < 0.18;
    const bothWide =
      (wrists.every((w) => w.x > 0.74 && w.y < 1) &&
        Math.abs(wrists[0].y - wrists[1].y) < 0.26 * unit) ||
      (t - this.cross < 500 && wrists.every((w) => w.x > 0.69 && w.y < 1));
    const outward = palms.some(
      (a) =>
        Math.abs(a.x) < 0.48 &&
        a.x * a.tilt > 0.035 &&
        a.rise > 0.06 &&
        a.y < 0.31,
    );
    const bothOut =
      pair && palms.every((a) => a.x * a.tilt > 0.02 && a.y < 0.35);
    if (
      outward &&
      (bothOut || t - this.wide < 950 || t - this.cross < 400) &&
      wrists.every((w) => w.elbow > b.y + 0.22 * unit)
    )
      this.cross = t;
    if (bothWide && wrists.every((w) => w.elbow > b.y + 0.22 * unit))
      this.wide = t;
    const spread = t - this.wide < 450;
    const crossing = t - this.cross < 450 && !bothWide;
    const joined = wrists.every(
      (w) =>
        w.x < 0.49 && w.y < 1 && w.y > b.head && w.elbow > b.y + 0.3 * unit,
    );
    const switching =
      joined && !hands.length && cue?.front < 0.73 && cue?.score > 0.48;
    const defense = spread || crossing || switching;
    const arc = [];
    const inhibit = [],
      loading = [];
    const startHold = [];
    const bothHeld = this.held.every(Boolean);
    for (let j = 0; j < 2; j++) {
      const s = j ? -1 : 1,
        w = wrists[j],
        opposite = wrists[1 - j];
      if (w.y < 0.04 && w.elbow < b.y - 0.14 * unit) this.top[j] = t;
      const sweep =
        w.x > 0.75 &&
        w.y > b.head &&
        w.y < b.y &&
        opposite.y < 1 &&
        opposite.x < 0.6 &&
        cue?.front < 0.54 &&
        cue?.score > 0.7;
      const wide = recent.some((r) => r.w[j].x > 0.89 && r.w[j].y < 1);
      const below = this.history.filter(
        (r) => r.w[j].y > 1.15 && r.w[1 - j].y < 1 && r.w[j].x < 0.95,
      );
      const loaded =
        recent.every((r) => r.w[1 - j].y < 1) &&
        below.length >= 3 &&
        below.at(-1).t - below[0].t > 140 &&
        below.at(-1).t > t - 210;
      loading[j] =
        loaded &&
        w.y > b.head + 0.1 * unit &&
        opposite.y < 1 &&
        cue?.score > 0.3;
      const rising =
        w.y < b.head + 0.09 * unit &&
        w.y > 0 &&
        w.elbow < b.y + 0.25 * unit &&
        opposite.elbow > b.y + 0.3 * unit;
      const turning =
        (wide ||
          (w.elbow < b.y - 0.1 * unit &&
            recent.some((r) => r.w[j].x > 0.63))) &&
        recent.some((r) => r.w[j].y > b.y - 0.03 * unit && r.w[j].y < 1.4) &&
        w.elbow < b.y + 0.43 * unit &&
        w.y < b.y - 0.18 * unit &&
        w.y > 0 &&
        w.x > 0.4 &&
        opposite.x < 0.9 &&
        (rising || recent.some((r) => r.w[j].x - w.x > 0.32));
      if (
        !defense &&
        opposite.y < 1 &&
        opposite.x < 0.9 &&
        t - this.released[j] > 500 &&
        !this.held.some(Boolean) &&
        t - this.lastArc[j] > 580 &&
        cue?.score > 0.45 &&
        (!pair || palms.every((a) => a.width < 0.38)) &&
        (turning || (loaded && rising))
      ) {
        arc[j] = turning ? "hook" : "uppercut";
        this.lastArc[j] = t;
      }
      const palm = palms.find((a) => a.x * s > 0.09);
      const big = palm?.width > 0.38 && palm.rise > 0.32;
      if (big) this.large[j] = t;
      // A large palm followed by a motionless image can hide its own wrist
      // for several seconds. Require independent support from the other hand.
      if (palms.some((a) => a.x * s < -0.15 && a.width < 0.38))
        this.support[j] = t;
      const supported = t - this.support[j] < 350;
      const confirmed =
        big &&
        this.history.some(
          (r) =>
            t - r.t > 75 && r.big[j] && Math.abs(t - handAge - r.handTime) > 10,
        );
      if (!this.held[j] && confirmed && t - this.released[j] > 300) {
        this.held[j] = true;
        startHold[j] = true;
      }
      // A fist partly outside the side of the image may keep its wrist
      // near the edge after the hand detector loses the knuckles.
      if (w.x > 0.88 && w.y < 1) this.edge[j] = t;
      const atEdge =
        (t - this.edge[j] < 300 ||
          (t - this.edge[j] < 950 &&
            supported &&
            !palm &&
            cue?.score < 0.66)) &&
        t - this.large[j] < 3800;
      if (
        this.held[j] &&
        !atEdge &&
        t - this.large[j] > 165 &&
        ((cue?.score > 0.54 &&
          t - this.large[j] > 380 &&
          (w.x < 0.85 ||
            (cue.axis &&
              s * (cue.axis - b.x) > 0 &&
              cue.detail > cue.before + 140))) ||
          (!supported &&
            !this.held[1 - j] &&
            t - this.large[j] > 600 &&
            (!calm || t - this.large[j] > 1100)) ||
          (palm && palm.width < 0.33 && !calm) ||
          t - this.large[j] > 5500)
      ) {
        this.held[j] = false;
        this.released[j] = t;
      }
      if (
        this.held[j] &&
        !big &&
        !atEdge &&
        palm &&
        palm.width < 0.3 &&
        w.y > b.y &&
        t - this.large[j] > 200
      ) {
        this.held[j] = false;
        this.released[j] = t;
      }
      const lifting =
        pair &&
        w.y < 1 &&
        recent.some((r) => r.w[j].y > 1.25) &&
        w.elbow > b.y + 0.4 * unit &&
        cue?.front < 0.65;
      inhibit[j] =
        loading[j] ||
        sweep ||
        lifting ||
        defense ||
        t - this.top[j] < 1650 ||
        t - this.lastArc[j] < 575 ||
        (loaded && w.y > 1 && cue?.front < 0.7) ||
        t - this.released[j] < 550 ||
        (calm && recent.some((r) => r.calm) && cue?.front < 0.12);
    }
    if (bothHeld && this.held[0] !== this.held[1])
      startHold[Number(this.held[1])] = true;
    this.history.push({
      t,
      handTime: t - handAge,
      w: wrists,
      calm,
      big: this.large.map((x) => x === t),
    });
    const still =
      pair &&
      calm &&
      palms.every(
        (a) => Math.abs(a.x) < 0.66 && a.rise > 0.06 && a.width < 0.4,
      );
    const low =
      still &&
      palms.some((a) => a.y < -0.22) &&
      palms.every((a) => a.y > -0.55);
    const label = low
      ? palms.every((a) => a.y < -0.13)
        ? "Low guard"
        : palms[0].y > 0.12
          ? "Left cover"
          : palms[1].y > 0.12
            ? "Right cover"
            : ""
      : "";
    return {
      inhibit,
      loading,
      arc,
      held: this.held,
      startHold,
      defense,
      crossing,
      palms,
      label,
    };
  }
}
