// For a small upper body in frame, shoulder-relative image motion is
// usually more reliable than changes in monocular wrist depth alone.
const sat = (x) => Math.max(0, Math.min(1, x));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export class Distant {
  history = [];
  downward = [false, false];
  released = [true, true];
  confirmedOnReturn = [false, false];
  lastKind = ["", ""];
  fired = [-Infinity, -Infinity];
  samples = [];
  update(p, w, b, o, t, hands, handAge) {
    const u = b.span * o.aspect;
    const x = (p[11].x + p[12].x) / 2,
      y = (p[11].y + p[12].y) / 2;
    const faceX = (p[7].x + p[8].x) / 2,
      faceY = (p[7].y + p[8].y) / 2;
    this.start ??= t;
    // Recenter once after stepping away from the record button. Require
    // relaxed arms, stable shoulders and an upright, visible head.
    if (!this.base && t - this.start > 540 && t - this.start < 5500) {
      if (
        [0, 7, 8, 13, 14].every((i) => (p[i].visibility ?? 1) >= o.conf) &&
        [15, 16].every(
          (i) => p[i - 2].y > y + 0.48 * u && p[i].y > y + 0.48 * u,
        ) &&
        y - faceY > 0.34 * u &&
        y - faceY < 0.95 * u
      ) {
        this.samples.push({ x, y, faceX, faceY, head: p[0].y, t });
        this.samples = this.samples.filter((r) => t - r.t < 600);
        if (
          t - this.samples[0].t > 360 &&
          this.samples.length >= 5 &&
          this.samples.every(
            (r) =>
              Math.abs(r.y - y) < 0.06 * u &&
              Math.abs(r.faceY - faceY) < 0.07 * u &&
              Math.abs(r.x - x) < 0.08 * b.span,
          )
        ) {
          this.base = {};
          for (const key of ["x", "y", "faceX", "faceY", "head"])
            this.base[key] =
              this.samples.reduce((sum, r) => sum + r[key], 0) /
              this.samples.length;
        }
      } else this.samples = [];
    }
    if (this.base) b = { ...b, ...this.base };
    const face = [7, 8].every((i) => (p[i].visibility ?? 1) >= o.conf);
    const side =
        (face ? 0.6 * (faceX - b.faceX) + 0.4 * (x - b.x) : x - b.x) / b.span,
      down = (face ? 0.7 * (faceY - b.faceY) + 0.3 * (y - b.y) : y - b.y) / u;
    const duck =
      down > (this.dodge === "Duck" ? 0.2 : 0.33) && (y - b.y) / u > 0.12;
    if (duck && down > 0.438) this.roll = t;
    const lateral = Math.abs(side) > (this.dodge?.includes(" ") ? 0.32 : 0.45);
    this.dodge = lateral
      ? (side > 0 ? "Left " : "Right ") +
        (t - this.roll < 550 ? "weave" : "dodge")
      : duck
        ? "Duck"
        : "";
    const arms = [0, 1].map((j) => {
      const i = 11 + j,
        a = p[i],
        e = p[i + 2],
        h = p[i + 4],
        s = j ? -1 : 1;
      const ext =
        distance(w[i], w[i + 4]) /
        Math.max(0.01, distance(w[i], w[i + 2]) + distance(w[i + 2], w[i + 4]));
      return {
        flare: (s * (e.x - a.x)) / b.span,
        drop: (e.y - a.y) / u,
        height: (a.y - h.y) / u,
        out: (s * (h.x - a.x)) / b.span,
        ext,
        depth: w[i].z - w[i + 4].z,
        ok: [e, h].every((v) => (v.visibility ?? 1) > 0.32),
      };
    });
    this.history = this.history.filter((r) => t - r.t <= 330);
    const gap = (p[15].x - p[16].x) / b.span;
    // Elbows tucked under touching gloves distinguish a block from
    // straight arms pointed at the camera. Preserve a small release margin.
    // On a dip the wrists can spread slightly as the head descends.
    // Widen the hold only while the elbows remain tucked.
    const dipping = (duck || t - this.roll < 550 || (this.cover && t - this.cover.t < 125)) &&
      arms.every(a => a.drop > .28 && a.height > -.09);
    const near = gap > -.22 && gap < (dipping ? .71 : .57) && arms.every(a =>
      a.ok && a.drop < .7 && a.out < .1 && a.ext < .91)
    const tight = near && arms.every(a => a.height > -.12)
    // One glove can hide the second wrist. Use fresh knuckles near the
    // face to corroborate the pair, never a stale screen-space target.
    const knuckle = Math.abs(handAge) < 145 && hands?.find(h =>
      h[9] && Math.abs(h[9].x - p[0].x) < .48 * b.span &&
      Math.abs(h[9].y - p[0].y) < .31 * u)
    const joined = near && Math.max(...arms.map(a => a.height)) > -.09 &&
      (tight || knuckle || t - this.coverAt < 190) && arms.every(a => a.height > -.66)
    const high = arms.map((a) => a.ok && a.height > 0.015 && a.out < 0.17);
    let guard = high.every(Boolean)
      ? gap < -0.12
        ? "Cross guard"
        : "High guard"
      : high[0]
        ? "Left cover"
        : high[1]
          ? "Right cover"
          : arms.every(
                (a) => a.ok && a.height > -0.76 && a.height < 0 && a.out < 0.18,
              )
            ? "Low guard"
            : "";
    if (
      gap < -0.18 &&
      arms.every((a) => a.ok && a.height > -0.38 && a.out < -0.3)
    )
      guard = "Cross guard";
    if (joined) guard = "High guard"
    const closingPair = gap < .6 && arms.every(a => a.drop > .53 && a.out < -.09)
    for (let j = 0; j < 2; j++) {
      const a = arms[j],
        other = arms[1 - j],
        past = this.history
          .filter((r) => r.t > this.fired[j] && r.arms[j].ok)
          .map((r) => r.arms[j]);
      const rise = Math.max(0, ...past.map((r) => r.drop - a.drop));
      // Do not interpret a simultaneous two-hand lift from rest as a wind-up.
      const loaded = this.history
        .filter(
          (r) =>
            r.t > this.fired[j] && r.arms[j].ok && r.arms[1 - j].height > -0.6,
        )
        .map((r) => r.arms[j]);
      const upper = loaded.some(
        (r) =>
          r.height < -0.705 &&
          a.height - r.height > 0.87 &&
          r.out < 0.26 &&
          r.depth > 0.08,
      );
      const sweep =
        past.some((r) => r.out > 0.33 && r.depth > 0.12 && r.height < 0.24) &&
        a.out < 0.31;
      // A downward load followed by a fast vertical reversal can finish
      // with a bent elbow. Ignore unreliable depth at the bottom of the arc.
      const vertical =
        loaded.some(
          (r) => r.height < -1 && a.height - r.height > 1.35 && r.out < 0.36,
        ) &&
        a.height > 0.3 &&
        a.flare < 0.49;
      const hook =
        sweep ||
        (a.height > 0.65 &&
          a.drop < -0.12 &&
          a.flare < 0.22 &&
          a.ext > 0.93 &&
          past.some((r) => r.flare > 0.37)) ||
        a.drop < -0.32 ||
        (a.height > 0.69 && a.flare > 0.45);
      const drivingLow =
        a.height < -0.32 &&
        a.height > -0.9 &&
        a.drop < 0.49 &&
        rise > 0.34 &&
        a.ext > 0.85 &&
        a.depth > 0.18 &&
        a.depth < 0.25 &&
        Math.abs(a.out) < 0.23 &&
        other.drop > 0.65;
      const low =
        a.height < -0.17 &&
        a.height > -1.02 &&
        a.ext > 0.855 &&
        a.depth > 0.24 &&
        (rise > 0.096 ||
          (a.depth > 0.26 &&
            a.out < -0.21 &&
            a.height < -0.56 &&
            past.some((r) => r.height > -0.4))) &&
        past.some((r) => r.height > -0.25 || r.ext < 0.78) &&
        a.out < 0.09 &&
        other.drop > 0.63;
      // Short jabs may reverse before the elbow reaches shoulder height.
      // Compact first jab: rapid elbow lift from tucked guard with the
      // opposite elbow still down. Do not promote a small wrist feint.
      const compact =
        a.drop > 0.28 &&
        a.out > -0.11 &&
        a.out < 0.085 &&
        other.height < -0.12 &&
        a.drop < 0.43 &&
        a.height > 0.055 &&
        a.height < 0.5 &&
        Math.abs(a.out) < 0.19 &&
        other.drop > 0.67 &&
        a.depth > 0.22 &&
        a.ext > 0.68 &&
        past.slice(-2).some((r) => r.drop - a.drop > 0.38 && r.height < -0.12);
      const short =
        past.slice(-2).some((r) => r.drop - a.drop > 0.37) &&
        a.height < 0.4 &&
        rise > 0.43 &&
        a.drop < 0.42 &&
        other.drop > 0.815 &&
        a.height > -0.14 &&
        a.out < 0.19 &&
        a.ext > 0.735 &&
        a.depth > 0.23;
      const scoop =
        vertical && rise > 0.19 && a.drop < 0.5 && other.drop > 0.58;
      const body =
        a.height < -0.69 &&
        a.height > -1.55 &&
        a.ext > 0.845 &&
        a.depth > 0.16 &&
        a.drop > 0.52 &&
        rise > 0.14 &&
        other.drop > 0.69 &&
        past.some((r) => r.height > -0.46 && r.ext < 0.8) &&
        other.height < -0.38 &&
        other.height - a.height > 0.13 &&
        !vertical;
      // After a slip the punching shoulder may still be outside the neutral lane.
      const counter =
        lateral &&
        a.out > 0.32 &&
        (a.out < .96 || (a.out < 1.23 && a.drop < -.35 && a.height > .9)) &&
        a.drop < 0 &&
        a.height > 0.24 &&
        a.ext > 0.9 &&
        rise > 0.47 &&
        other.drop > 0.47;
      // Short extension from a tucked elbow, including a jab with little depth change.
      const turn = w[12 - j].z - w[11 + j].z
      const snap = t - this.fired[j] > 520 &&
        (gap < .92 || a.ext > .89) &&
        (Math.abs(turn) > .065 || a.flare > .38) &&
        a.drop < .54 &&
        a.drop > .32 &&
        other.drop > .76 &&
        other.height < -.35 &&

        Math.abs(a.out) < .095 && a.height > -.06 && a.height < .36 && a.depth > .21 &&
        a.ext > .69 && rise > .29 && past.some(r => r.height < -.3 && r.drop > .72)
      const rising = a.height > .29 && a.drop < .49 && a.flare < .32 && a.ext > .73 && rise > .29 &&
         other.drop > .6 && past.some(r => r.height < -.95 && a.height - r.height > 1.35)

      // During alternating low shots both elbows may stay near the torso.
      // Require a newly straightened arm and rotation toward that side.
      const lowTurn = a.ext > .92 && a.height < -.88 && a.height > -1.32 &&
        turn > .055 && a.drop < .75 && Math.abs(a.out) < .31 &&
        (a.depth > .24 || (a.depth > .16 && a.ext > .95 && turn > .09)) &&
        other.height > a.height + .23 && other.height < -.18 &&
        past.some(r => r.height > a.height + .32 && r.ext < .9);
      const lowFollow = t - this.fired[1 - j] < 630 &&
        this.lastKind[1 - j] === "straight" && a.ext > .88 && a.depth > .19 &&
        turn > .035 && a.height < -.83 && a.height > -1.24 &&
        a.drop < .71 && other.height > a.height + .16 &&
        past.some(r => r.height > a.height + .31 && r.ext < .84);
      const lowReach = a.height < -1 && a.height > -1.5 && a.ext > .91 &&
        a.depth > .135 && Math.abs(a.out) < .27 && other.height > -.7 &&
        other.drop > .67 && past.some(r => r.height > -.55 && r.ext < .8) &&
        (turn > .03 || t - this.fired[1 - j] < 500);
      const lowDrop = t - this.fired[1 - j] < 400 && this.lastKind[1 - j] === "straight" &&
        a.height < -1.15 && a.ext > .9 && a.drop > .7 && other.drop > .72 && other.height > -.85 &&
        Math.abs(a.out) < .18 && past.slice(-2).some(r => r.height > -.55 && r.depth > .28);
      const lowCross = t - this.fired[1 - j] < 530 && this.lastKind[1 - j] === "straight" &&
        a.drop < .75 && a.ext > .84 && a.depth > .2 && turn > .035 &&
        a.height < -.86 && other.height > a.height + .13 && other.drop > .72 &&
        past.some(r => r.height > -.5 && r.ext < .8);
      const deepDrive = lowFollow || lowTurn || a.ext > .90 && a.depth > .24 && a.height < -.63 && a.height > -1.32 &&
        a.drop > .52 && a.drop < .82 && other.drop > .68 && turn > .045 && rise > .09 &&
        past.some(r => r.ext < .85 && r.height > -.68)
      const lowDrive = deepDrive || lowCross || lowDrop || lowReach;
      // A quick lead probe can have little shoulder rotation. Require a
      // simultaneous elbow lift, wrist lift and forward depth from rest.
      const probe = a.depth > .305 && a.ext > .75 && a.drop < .47 &&
        a.drop > .26 && a.height > -.04 && a.height < .24 && other.height > -.85 &&
        Math.abs(a.out) < .23 && other.drop > .68 && other.height < -.38 &&
        !upper && rise > .31 && past.some(r => r.height < -.49 && r.drop > .7);
      // A scooping hand often stays bent and finishes inside its shoulder.
      const inside = (!sweep || a.flare < .2) && a.drop > .32 && a.out < -.065 && a.out > -.57 && a.ext < .805 &&
        (a.height > .185 || (a.height > .08 && a.out < -.3 && a.ext < .73)) && a.drop < .67 && other.drop > .55 &&
        a.depth > .14 && turn > .025 && (rise > .28 || (a.depth > .25 && rise > .17) || a.flare < -.21) &&
        past.some(r => r.height < -.84 && r.out > -.12 && r.drop > .65);
      // Short straight from guard, including a fast cross while the
      // previous hand is still coming home. Require forward depth.
      const returning = t - this.fired[1 - j] < 360;
      const quick = a.depth > (returning ? .32 : .39) && a.ext > .81 && a.height > -.09 &&
        a.height < .26 && a.drop < .58 && other.drop > .7 &&
        other.height < -.33 && Math.abs(a.out) < (returning ? .32 : .16) &&
        rise > .22 && past.some(r => r.drop > .73 && (returning || r.height < -.25));
      const bentRise = a.drop < .62 && a.height > .14 && a.flare < -.1 &&
        a.depth > .22 && a.out < -.18 && a.ext < .81 && other.drop > .52 &&
        past.some(r => r.height < -1.05 && r.drop > .7 && r.depth < .2);
      const wideHook = a.drop < -.28 && a.flare > .55 && a.out < .18 &&
        a.height > .7 && rise > .75 && other.drop > .55 &&
        past.some(r => r.out > .6 && r.height < .8);
      // Short lead jab: a fast elbow lift can reverse well below the
      // shoulder. Look for a simultaneous wrist lift from a tucked stance.
      const lead = a.drop > .33 && a.drop < .61 && a.height > -.17 &&
        a.height < .26 && a.depth > .26 && a.ext > .65 &&
        Math.abs(a.out) < .3 && (other.drop > .86 || (other.drop > .79 && a.height < .185 && a.depth < .31)) && other.height < -.18 &&
        (rise > .39 || (turn < 0 && a.height < .2 && rise > .31)) && !sweep && past.slice(-4).some(r =>
          r.drop > .82 && r.height < -.37 && a.height - r.height > .32);
      // The forearm can rotate up sharply while the elbow remains low.
      const lifting = a.drop > .2 && a.height > .13 && a.drop < .5 && a.out < -.23 &&
        a.flare < .09 && turn > .02 && past.some(r => r.height < -.73 && r.depth < .24);
      const pivot = lifting || a.drop > .62 && a.drop < .86 && a.height > .025 &&
        a.out < -.18 && a.ext < .77 && a.flare < .02 && turn > .015 &&
        other.drop > .6 && past.slice(-4).some(r => r.height < -1.06 && r.depth < .13);
      // A hook can peak before the opposite glove has fully returned.
      const exchange = t - this.fired[1 - j] < 435 && hook && a.drop < -.38 && rise > .8 &&
        a.height > .7 && a.flare > .4 && other.drop > .14 &&
        past.some(r => r.drop > .65 && r.height < -.25);
      // A head-on probe may change apparent fist size more than elbow
      // position. Only compare recent, same-side knuckles near this wrist.
      const hand = Math.abs(handAge) < 110 && hands?.find(h => h[17] &&
        (h[9].x - x) * (j ? -1 : 1) > .22 * b.span &&
        Math.abs(h[9].x - p[15 + j].x) < .28 * b.span &&
        Math.abs(h[9].y - p[15 + j].y) < .42 * u);
      if (hand) a.palm = Math.hypot((hand[5].x - hand[17].x) / b.span,
        (hand[5].y - hand[17].y) / u);
      const lens = a.palm > .285 && a.drop > .58 && a.drop < .82 &&
        a.height > -.45 && a.height < .05 && a.depth > .29 && other.drop > .8 &&
        rise > .1 && past.some(r => r.palm > .14 && a.palm > 1.36 * r.palm &&
          r.height < a.height - .25 && r.drop > .83);
      const fastReturn = returning && a.drop < .43 && rise > .52 &&
        a.ext > .73 && a.depth > .32 && Math.abs(a.out) < .31 &&
        a.height > -.16 && a.height < .29 && other.drop > .68;
      const burst = fastReturn || rise > .45 && a.drop < .41 && a.height > -.12 &&
        a.depth > .28 && a.ext > .7 && other.drop > .83 && other.height < -.22 &&
        Math.abs(a.out) < .17 && past.slice(-2).some(r => r.drop > .79);
      // A raised guard leaves less vertical travel before a jab.
      // Measure elbow excursion relative to the recent starting position.
      a.probing = a.drop > .19 && a.drop < .62 && a.depth > .275 &&
        a.ext > .68 && Math.abs(a.out) < .27 && a.height > -.13 &&
        a.height < .3 && other.drop > .61 && other.height < .1 &&
        Math.abs(turn) < .075 && !sweep && rise > .20 &&
        past.slice(-4).some(r => r.drop > .67 && r.height < -.12 &&
          a.height - r.height > .10 && r.drop - a.drop > .18);
      // Animate immediately but score an ambiguous short probe only on
      // reversal, so lifting a fist to a stationary cheek cover stays safe.
      const peak = past.slice(-2).filter(r => r.probing).sort((a, b) => a.drop - b.drop)[0];
      const highStart = peak && (peak.drop < .55 || Math.abs(peak.out) > .07) &&
        (peak.out > -.14 || peak.flare < .24) &&
        a.drop > peak.drop + (a.height < peak.height - .12 ? .025 : .045) &&
        a.height < .25 && a.height < peak.height + .04 && !sweep &&
        other.drop > .59 && a.drop < .8 && a.depth > .22 &&
        t - this.fired[j] > 290 && !past.some(r => r.height < -.83) && past.some(r => r.height < -.19);
      // When the elbow is foreshortened, follow the measured short
      // wrist pulse without requiring the full-arm extension threshold.
      const pulse = a.drop > .6 && a.drop < .86 && a.depth > .26 &&
        a.height > -.28 && a.height < .05 && Math.abs(a.out) < .22 &&
        other.drop > .65 && other.height < -.23 && a.ext < .8 && a.ok &&
        past.slice(-4).some(r => r.height < a.height - .21 && r.drop > .74);
      const secondJab = this.confirmedOnReturn[j] && t - this.fired[j] < 420 &&
        a.drop < .35 && a.height > -.18 && a.depth > .23 && a.ext > .69 &&
        Math.abs(a.out) < .4 && rise > .34 && other.drop > .64;
      // A lens-directed fist can be just below shoulder level, even at
      // full extension. Use a fresh elbow excursion and real straightening
      // to distinguish a punch from a held guard or a returning glove.
      const horizontalDrive = a.drop < .35 && a.height > -.24 &&
        a.height < .28 && a.depth > .32 && a.ext > .84 &&
        a.out > -.38 && a.out < .22 && other.drop > .56 &&
        rise > .40 && !sweep && !joined &&
        past.slice(-4).some(r => r.drop > .71 && a.ext - r.ext > .115);
      // Crosses in a combo sometimes have very little estimated depth:
      // the elbow rises rapidly, the punching shoulder rotates forward,
      // and the other arm has already recovered. Require all three.
      const compactCross = t - this.fired[1 - j] < 650 &&
        this.lastKind[1 - j] === "straight" &&
        !joined && a.drop > .30 && a.drop < .52 &&
        a.height > -.29 && a.height < .16 && a.depth > .21 &&
        a.ext > .68 && a.out > -.25 && a.out < .12 &&
        other.drop > .80 && turn > .075 && rise > .40 &&
        past.slice(-4).some(r => r.drop > .74 && r.ext < .70);
      // Strong image-plane acceleration can survive even when the
      // monocular depth model collapses a straight fist toward the lens.
      // Use it only during an actual exchange, beneath cheek height,
      // and when the other elbow is still tucked.
      const armSnap = t - this.fired[1 - j] < 760 &&
        this.lastKind[1 - j] === "straight" && !joined && !sweep &&
        a.drop > .17 && a.drop < .40 && a.depth > .18 && a.ext > .59 &&
        a.height > -.16 && a.height < .17 && a.out > -.42 && a.out < .12 &&
        other.drop > .68 && other.height < .07 && rise > .45 &&
        past.slice(-4).some(r => r.drop > .79 && a.height - r.height > .10) &&
        past.slice(-2).some(r => r.drop - a.drop > .26);
      // A tight uppercut remains bent at the top. During a hook/uppercut
      // exchange the wrist may travel from the waist to the face in
      // two frames with little elbow extension.
      const rapidScoop = t - this.fired[1 - j] < 560 &&
        ["hook", "uppercut"].includes(this.lastKind[1 - j]) &&
        !joined && a.height > .23 && a.height < .60 &&
        a.drop > .43 && a.drop < .70 && a.ext < .78 &&
        a.out > -.37 && a.out < .18 && a.flare < .25 &&
        a.depth > .17 && other.drop > .58 && other.height < .25 &&
        past.slice(-4).some(r => r.height < -1.03 &&
          a.height - r.height > 1.23 && r.depth < .21);
      // Slipping or ducking and striking may happen in the same sample.
      // The lowered torso must not disable credible one-arm punches.
      const counterStraight = duck && !joined && !sweep &&
        a.drop < .42 && a.height > -.17 && a.height < .40 &&
        a.ext > .72 && a.depth > .27 && Math.abs(a.out) < .40 &&
        other.drop > .54 && (
          (rise > .36 && past.slice(-4).some(r => r.drop > .68 && r.drop - a.drop > .35)) ||
          (t - this.fired[1 - j] < 340 && a.ext > .75 && a.depth > .33 &&
            other.drop > .70 && rise > .23 &&
            past.slice(-3).some(r => r.drop > .60 && r.drop - a.drop > .22))
        );
      const counterHook = duck && !joined && a.drop < .04 &&
        a.height > .46 && a.flare > .30 && a.ext > .55 &&
        a.out < .33 && a.out > -.40 && rise > .40 && other.drop > .52 &&
        past.some(r => r.out > .43 && r.out - a.out > .22 && r.height < .65);
      const lensDrive = (!joined || (other.drop - a.drop > .36 &&
          a.height - other.height > .20 && other.height < .07)) &&
        !sweep && a.drop < .295 &&
        a.height > .08 && a.height < .36 && a.ext > .75 &&
        a.depth > .30 && a.out > -.22 && a.out < .14 &&
        other.drop > .61 && rise > .43 &&
        past.slice(-4).some(r => r.drop > .70 && r.ext < .78);
      const forward =
        (a.drop < 0.26 || (a.drop < 0.32 && (upper || a.flare < 0.12))) &&
        a.height > -0.1 &&
        rise > 0.19 &&
        other.drop > 0.43 &&
        (a.flare < 0.59 || (a.flare < .66 && rise > .65 && a.depth > .28 && Math.abs(a.out) < .15) || (sweep && a.drop < 0));
      // Demand an actual return before a second same-hand strike.
      const rearmed =
        t - this.fired[j] > 460 ||
        past.slice(past.findLastIndex(r => r.drop < 0) + 1).some(r => r.drop > .28) ||
        past.some(
          (r) => r.drop > a.drop + 0.28 && r.height < 0.19 && r.ext < 0.74,
        );
      // A cheek cover lifts the hand vertically without driving the shoulder.
      // Keep it classified until the arm changes direction or extends.
      a.coverLift = (Math.abs(turn) < .055 || (past.at(-1)?.coverLift && Math.abs(turn) < .11)) && Math.abs(a.out) < .23 &&
        a.height > (past.at(-1)?.coverLift ? .18 : .29) && a.height < .5 && a.depth < .39 && a.ext < .9 && other.height < -.4 &&
        (past.at(-1)?.coverLift || (!upper && !sweep && a.drop > .08 &&
          past.some(r => r.height > .235 && r.drop > a.drop + .11)));
      // Stop carrying strike depth as soon as the elbow returns to guard.
      // Keep scoring cooldown independent so the return cannot score again.
      if (a.ok && a.drop > .65 && a.height < .15 && a.depth < .36 &&
          !this.downward[j]) this.released[j] = true;
      // A settled cheek cover must not become a strike merely because
      // older outward motion is still in the history.
      const heldCheek = a.height > .19 && a.height < .53 && a.drop > .12 &&
        other.height < -.25 && a.ext < .87 && a.depth < .35 && Math.abs(a.out) < .16 && past.length >= 2 &&
        past.slice(-2).every(r => Math.abs(a.drop - r.drop) < .085 &&
          Math.abs(a.height - r.height) < .085 && a.depth - r.depth < .055);
      const settledLift = a.height > .25 && a.height < .5 &&
        a.drop > .18 && a.drop < .42 && a.ext < .85 && a.depth < .325 &&
        Math.abs(a.out) < .14 && other.height < -.33 &&
        past.slice(-4).some(r => r.depth - a.depth > .055 && r.height < .12) &&
        past.slice(-2).some(r => r.height > .20 && a.drop > r.drop - .15);
      const active = !this.released[j] && t - this.fired[j] < 175;
      if (
        !(
          this.lastKind[j] === "uppercut" &&
          t - this.fired[j] < 610 &&
          !past.some((r) => r.height < 0)
        ) &&
        rearmed && (!closingPair || highStart) &&
        !a.coverLift && !heldCheek && !settledLift &&
        !(a.height < -.7 && a.depth < .22 && a.flare < .08 &&
          turn < 0 && a.ext < .91 && !lowDrive) &&
        // A still-extended arm has not reset, even when depth jitters.
        !(t - this.fired[j] < 400 && a.ext > .9 && a.depth > .36 && a.height < 0 &&
          past.length >= 2 && past.slice(-2).every(r => r.drop < .4 && r.depth > .36)) &&
        // A shallow downward drift during hook recovery is not a body shot.
        !(this.lastKind[1 - j] === "hook" && sweep && a.height < -.5 && rise < .14 && other.height < -.35 && !lowTurn) &&
        // Lowering both arms together is a release, even with straight elbows.
        !(a.height < -.86 && other.height < -.85 && Math.abs(turn) < .04 &&
          Math.abs(a.height - other.height) < .14 && a.drop > .55) &&
        !(low && a.drop > .64 && Math.abs(a.out) < .15 && a.ext < .9 && rise < .21 && !lowDrive) &&
        !(
          a.out > 0.12 &&
          past.some((r) => r.out > 0.48) &&
          other.drop < 0.62
        ) &&
        !(
          a.out > 0.09 &&
          a.height > 0.55 &&
          past.every((r) => r.out > 0.12) &&
          a.flare < 0.38
        ) &&
        !(
          a.flare > 0.56 &&
          a.out > 0.08 &&
          a.depth > 0.2 &&
          a.ext < 0.78 &&
          !sweep
        ) &&
        !(low && !lowDrive && rise < 0.19 && t - this.fired[1 - j] < 280) &&
        !(a.out > .22 && other.height > .15 && a.depth < .34 && a.drop > .1 && !sweep) &&
        !(a.out > .22 && other.height > 0 && turn < -.05 && a.depth < .22) &&
        a.ok &&
        (!duck || counterStraight || counterHook || counter || lowDrive || (low && rise > 0.19 && down < 0.5)) &&
        (!lateral || counterStraight || counterHook || highStart || burst || lead || pivot || quick || bentRise || inside || probe || lowDrive || snap ||
          compact ||
          (forward && a.ext > 0.8 && a.depth > 0.3 && a.drop < 0.16) ||
          a.drop < 0.1 ||
          a.height > 0.34 ||
          (low && rise > 0.19)) &&
        t - this.start > 350 &&
        t - this.fired[j] > (this.lastKind[j] === "straight" ?
          (this.confirmedOnReturn[j] ? 185 : 228) :
          returning && sweep && rise > .55 ? 290 : 380) &&
        (a.out < 0.33 ||
          counter ||
          (a.ext > 0.91 && a.depth > 0.36 && a.out < 0.42)) &&
        (lensDrive || counterStraight || counterHook || rapidScoop || armSnap || compactCross || horizontalDrive || secondJab || highStart || lens || burst || exchange || lead || pivot || wideHook || quick || bentRise || inside || probe || snap || rising || lowDrive || compact ||
          drivingLow ||
          forward ||
          low ||
          short ||
          scoop ||
          counter ||
          body) &&
        (other.drop - a.drop > 0.29 || counterStraight || counterHook || rapidScoop || low || body || scoop || lowDrive || rising || inside || probe || quick || bentRise || lead || pivot || lens || burst || highStart) &&
        !(high.every(Boolean) && gap < 0.45 && other.drop < 0.57)
      ) {
        // A rapid alternating straight can start low during the return.
        const alternating = t - this.fired[1 - j] < 340 &&
          this.lastKind[1 - j] === "straight" && a.depth > .29 &&
          a.drop < .32 && a.ext > .8 && !sweep && other.height > -.6;
        const repeat = t - this.fired[j] < 490 && this.lastKind[j] === "straight" &&
          !sweep && a.height < .4;
        // A wide inward sweep can also have a rising wrist. Favor the
        // horizontal arc when the elbow stays out through the turn.
        const arcing = sweep && a.flare > .43 && a.height > .2 &&
          past.some(r => r.out > .55);
        const turningHook = (a.flare > .43 && a.ext < .84 && a.height > .24 &&
          a.out < .16 && rise > .40 &&
          past.some(r => r.out > .22 && r.out - a.out > .19 && r.drop > .55 &&
            r.height < .05 && r.depth > a.depth + .015)) ||
          (a.drop < -.35 && a.height > .9 && a.flare > .37 &&
            a.ext > .82 && a.out < .30 &&
            past.some(r => r.out > .4 && r.out - a.out > .20 && r.height < .75));
        a.kind = counterHook || turningHook || exchange || wideHook || arcing || (sweep && a.drop < -.35 && a.flare > .37)
          ? "hook"
          : lensDrive || counterStraight || armSnap || compactCross || horizontalDrive || secondJab || highStart || lens || burst || lead || alternating || quick || repeat
          ? "straight"
          : rapidScoop || pivot || bentRise || inside || vertical || rising
          ? "uppercut"
          : probe || lowDrive || snap || (a.ext > .93 && a.depth > .32 && a.height < .82 && !sweep) || low ||
              body ||
              counter ||
              drivingLow ||
              (t - this.fired[j] < 490 &&
                this.lastKind[j] === "straight" &&
                !sweep)
            ? "straight"
            : hook && a.flare > 0.49
              ? "hook"
              : upper &&
                  (this.lastKind[j] !== "straight" || t - this.fired[j] > 550)
                ? "uppercut"
                : hook
                  ? "hook"
                  : "straight";
        this.downward[j] = a.kind === "straight" && (lowDrop || lowReach) &&
          !deepDrive && !body && !low && a.height < -1 && a.depth < .22 && a.drop > .67;
        this.released[j] = false;
        this.confirmedOnReturn[j] = !!highStart;
        this.fired[j] = t;
        this.lastKind[j] = a.kind;
      }
      const moving = a.kind || active;
      a.moving = !!moving;
      // A vertically held fist sits above the wrist. Taper the offset
      // as the hand returns instead of leaving it at the strike height.
      if (moving && this.lastKind[j] === "uppercut" && a.drop > .25)
        a.fistLift = .095 * sat((a.height + .3) / .32) *
          sat(1 - (t - this.fired[j]) / 175);
      if (moving) guard = "";
      // Continuous extension between events follows the measured elbow.
      const drive = sat((0.66 - a.drop) / 0.52) * sat((0.26 - a.out) / 0.22);
      a.reach =
        moving && this.lastKind[j] === "straight"
          ? Math.max(a.kind ? 1 : 0, drive)
          : drive * sat((a.ext - 0.73) / 0.16);
      if (moving && this.lastKind[j] !== "straight") a.reach = 0.37;
      if (moving && a.height < -0.5 && a.ext > 0.84 && a.depth > 0.16)
        a.reach = Math.max(a.reach, 0.7);
      // Follow the measured travel on a short punch instead of forcing
      // a full-length jab for one sample. Start the reach as the elbow lifts.
      if (a.kind === "straight" && a.ext < .94 && a.height > -.6 && !body && !lowDrive)
        a.reach = Math.max(drive, 1 - .42 * sat((a.drop - .4) / .16));
      if (!moving && a.ok && !joined && other.drop > .55 && a.drop < .58 &&
          rise > .2 && a.depth > .28 && a.ext > .74 && Math.abs(a.out) < .28 &&
          past.slice(-2).some(r => r.drop > a.drop + .15))
        a.reach = Math.max(a.reach, sat((.7 - a.drop) / .52) * .85);
      // Avoid snapping back immediately after a short jab. Follow the
      // elbow back to guard, with no extra hold on a measured return.
      if (!moving && a.probing && !a.coverLift)
        a.reach = Math.max(a.reach, .7 * sat((.79 - a.drop) / .38));
      if (!moving && !joined && !a.coverLift && a.ok &&
          a.drop < .56 && a.height > -.24 && a.height < .38 &&
          Math.abs(a.out) < .4 && a.depth > .22 && other.drop > .6 &&
          rise > .19 && past.slice(-3).some(r => r.drop > a.drop + .16)) {
        // Respond on the outward sample, even if the classifier is
        // awaiting the return. Scale this as a partial extension.
        a.reach = Math.max(a.reach,
          .70 * sat((.75 - a.drop) / .58) * sat((a.ext - .56) / .24));
      }
      if (a.kind === "straight" && (lead || lens || highStart || compactCross || armSnap)) a.reach = Math.max(.74, a.reach);
      if (active && !a.kind && this.lastKind[j] === "straight" && a.depth > .25)
        a.reach = Math.max(a.reach, .74 * sat((.82 - a.drop) / .32));
      // A downward strike consumes much of the arm length vertically.
      // Keep modest measured depth rather than pulling the wrist upward.
      if (moving && this.downward[j] && a.height < -.85)
        a.reach = .3 * sat(1 - (t - this.fired[j]) / 175);
      if (pulse && !moving && !joined && !a.coverLift)
        a.reach = Math.max(a.reach, .38 * sat((a.height + .3) / .2));
      if (highStart && a.kind && !forward)
        a.reach = Math.max(drive, .65 * sat((.86 - a.drop) / .38));
      // Both hands reaching forward is a pose, not a pair of simultaneous strikes.
      if (
        a.ext > 0.89 &&
        a.depth > 0.38 &&
        a.drop < 0.4 &&
        Math.abs(a.out) < 0.45 &&
        gap > 0.72 &&
        !moving
      )
        a.reach = Math.max(a.reach, sat((a.depth - 0.26) / 0.21));
      // Render part of a quick probe even when the movement is too
      // short to score. Return immediately as the elbow comes back.
      if (
        !moving &&
        other.drop > 0.66 &&
        Math.abs(a.out) < 0.25 &&
        a.depth > 0.22 &&
        a.height > -0.16 &&
        a.drop < 0.7 &&
        rise > 0.16 &&
        past.some((r) => a.height - r.height > 0.28)
      )
        a.reach = Math.max(a.reach, 0.45 * sat((0.75 - a.drop) / 0.35));
      if ((a.coverLift || tight || gap < 0.48 && high.every(Boolean)) && !moving) a.reach = 0;
    }
    // When both elbows point forward together, a single foreshortened
    // forearm can appear bent. Blend toward the shared extension only
    // while the two measured paths agree. Release on the first divergence.
    const holding = t - this.sharedAt < 200;
    if (
      gap > 0.7 &&
      arms.every(
        (a, j) =>
          a.ok &&
          t - this.fired[j] > 180 &&
          a.depth > (holding ? 0.255 : 0.32) &&
          a.ext > (holding ? 0.725 : 0.75) &&
          a.drop < 0.43 &&
          Math.abs(a.out) < 0.32,
      ) &&
      Math.abs(arms[0].height - arms[1].height) < 0.26 &&
      Math.abs(arms[0].drop - arms[1].drop) < 0.24
    ) {
      const shared = sat((arms[0].depth + arms[1].depth - 0.53) / 0.34);
      this.sharedReach = Math.max(
        shared * 0.9,
        holding ? this.sharedReach * Math.exp(-(t - this.sharedAt) / 600) : 0,
      );
      this.sharedAt = t;
      const floor = Math.max(
        this.sharedReach,
        0.8 * arms[0].reach,
        0.8 * arms[1].reach,
      );
      for (const a of arms) a.reach = Math.max(a.reach, floor);
      guard = "";
    } else this.sharedAt = -Infinity;
    let cover = null
    // Require repeated close measurements before overriding wrist position.
    // A single frame of overlap during an alternating punch is insufficient.
    const paired = joined && guard === "High guard" && arms.every(a => a.drop > .12)
    if (!paired) this.joinedAt = undefined
    else this.joinedAt ??= t
    const carry = t - this.coverAt < 205 && gap > -.33 && gap < .85 &&
      arms.every(a => a.drop > .08 && a.drop < .73 && a.height > -.8)
    if ((carry || (paired && t - this.joinedAt >= 65)) &&
        this.fired.every((at, j) => this.released[j] || t - at > 175)) {
      guard = "High guard"
      if (joined && (tight || knuckle)) this.coverAt = t
      // Follow the face through a duck. Bound wrist separation when the
      // pose model reports both wrists on top of each other.
      const nose = (y - p[0].y) / u
      const height = Math.max(...arms.map(a => a.height))
      const aim = knuckle ? Math.min(nose + .06, (y - knuckle[9].y) / u) : height + .09
      cover = {
        y: Math.max(.13, Math.min(.51, Math.max(height, aim - .08, nose - .19))),
        x: Math.max(-.26, Math.min(.26, ((p[15].x + p[16].x) / 2 - x) / b.span)),
        half: Math.max(.202, Math.min(.25, gap / 2))
      }
    }
    if (cover && this.cover && t - this.cover.t < 160) {
      const alpha = 1 - Math.exp(-(t - this.cover.t) / 95)
      for (const k of ["x", "y", "half"]) cover[k] = this.cover[k] + alpha * (cover[k] - this.cover[k])
    }
    this.cover = cover ? {...cover, t} : null
    this.history.push({ arms, t });
    return {
      arms,
      guard,
      cover,
      dodge: this.base || t - this.start > 2100 ? this.dodge : "",
      base: b,
    };
  }
}
