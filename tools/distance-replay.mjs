import { ninth } from "./ninth.mjs";
import { shortGuard } from "./short-guard.mjs";
const shortTake = process.argv.includes("--short-guard");
import { jabs } from "./jabs.mjs";
import { alternating } from "./alternating.mjs";
import { combo } from "./combo.mjs";
import { backlit } from "./backlit.mjs";
import { partial } from "./partial.mjs";
import { standing } from "./standing.mjs";
// Regression labels for the distant 180-second recording. No prompts
// or labels are fed into Motion. Use node tools/distance-replay.mjs motion.json
import fs from "node:fs";
import { Motion } from "../web/motion.mjs";
const { rows, settings, profile } = JSON.parse(
  fs.readFileSync(process.argv[2]),
);
const early = process.argv.includes("--partial");
if (early) {
  const end = rows.findIndex((r) => r.t >= 135000);
  if (end >= 0) rows.length = end;
}
if (rows.at(-1).t < (shortTake ? 131000 : early ? 134000 : 179000) || profile.span >= 0.215)
  throw Error("Expected the distant trial");
const fullGroups = process.argv.includes("--standing")
  ? standing
  : [
      [
        "Setup",
        0,
        30,
        "",
        [],
        [
          [2.5, 5, "Still"],
          [6.5, 10, "High guard"],
          [12.45, 12.85, "R"],
          [16.25, 16.55, "L"],
        ],
      ],
      [
        "Straights",
        30,
        41,
        "Ls Ls Ls Ls Ls Ls Rs Rs Rs Rs Rs Rs",
        [
          31.47, 31.87, 33.15, 33.59, 34.9, 35.29, 36.08, 36.7, 37.84, 38.27,
          39.24, 39.7,
        ],
      ],
      [
        "Doubles",
        41,
        51,
        "Ls Ls Ls Ls Ls Ls Rs Rs Rs Rs Rs Rs",
        [
          41.82, 42.12, 43.01, 43.36, 44.3, 44.56, 45.71, 46.13, 47.07, 47.45,
          48.3, 48.68,
        ],
      ],
      ["Hooks", 51, 55.8, "Lh Rh Lh Rh", [51.77, 52.88, 54.04, 55]],
      ["Uppercuts", 55.8, 61, "Lu Ru Lu Ru", [56.39, 57.52, 58.54, 59.37]],
      [
        "Body shots",
        61,
        65.6,
        "Ls Rs Ls Rs Ls Rs",
        [61.45, 61.82, 62.98, 63.31, 64.52, 64.93],
      ],
      // Ambiguous freestyle and feint punches are checked by side and timing.
      ["Feint follow-through", 65.6, 70, "R R", [67.12, 69.05]],
      [
        "Blocks",
        70,
        96,
        "",
        [],
        [
          [71.6, 76, "High guard"],
          [78, 78.5, "High guard"],
          [82, 85.5, "Low guard"],
          [86.4, 87.4, "Left cover"],
          [88, 89, "Right cover"],
          [91, 91.7, "Cross guard"],
        ],
      ],
      [
        "Recovery and slips",
        96,
        121,
        "",
        [],
        [
          [111, 115, "Still"],
          [117.5, 118.1, "Left dodge"],
          [118.8, 119.15, "Right dodge"],
        ],
      ],
      [
        "Ducks and rolls",
        121,
        141,
        "",
        [],
        [
          [121.5, 121.8, "Duck"],
          [123, 123.5, "Duck"],
          [127.8, 128, "Left dodge"],
          [128.6, 129, "Right dodge"],
          [132, 132.3, "Duck"],
          [133.3, 133.6, "Duck"],
          [137.4, 137.8, "Left weave"],
          [139, 139.45, "Right weave"],
        ],
      ],
      [
        "Fast combos",
        141,
        151,
        "Ls Rs Ls Ls Rs Ls Rs Ls Rs Ls Rs Ls Rs",
        [
          141.55, 141.87, 142.23, 143.59, 143.87, 144.24, 146.19, 146.62,
          146.92, 148.16, 148.56, 148.82, 149.19,
        ],
      ],
      [
        "Mixed",
        151,
        156,
        "L R L L R L",
        [151.71, 152.14, 152.71, 154.46, 154.85, 155.22],
      ],
      [
        "Counters",
        156,
        165.8,
        "R L R L L R",
        [157.15, 158.7, 160.06, 162.29, 163.04, 163.93],
      ],
      [
        "Freestyle",
        165.8,
        171.6,
        "L R L R L R L R L L R",
        [
          166.27, 166.52, 166.77, 167.4, 167.8, 168.41, 168.65, 169.08, 169.54,
          171.05, 171.24,
        ],
      ],
      [
        "Finish",
        171.6,
        181,
        "",
        [],
        [
          [172, 175, "High guard"],
          [177, 179, "Still"],
        ],
      ],
    ];
const groups = process.argv.includes("--ninth") ? ninth : shortTake ? shortGuard :
  process.argv.includes("--jabs") ? jabs :
  process.argv.includes("--alternating") ? alternating :
  process.argv.includes("--combo") ? combo : process.argv.includes("--fourth") ? backlit : early ? partial : fullGroups;
function check(a, label) {
  if (!a) return false;
  const { q, chest: c, dodge: d, guardLabel: g } = a;
  const l = q[15],
    r = q[16];
  if (label === "Reach") return Math.min(l.z, r.z) > c.z + 0.38;
  if (label === "Down") return Math.max(l.y, r.y) < c.y - 0.25;
  if (label === "Left edge") return l.x > c.x + 0.5;
  if (label === "Right edge") return r.x < c.x - 0.5;
  if (label === "Still") return !d;
  if (label === "Hold player") return !d && g === "High guard" &&
    Math.min(l.y, r.y) > c.y + .05;
  if (label === "L" || label === "R")
    return (label === "L" ? l : r).y > c.y + 0.22;
  if (label === "Duck") return d === label && c.y < 1.4;
  if (label.includes("dodge") || label.includes("weave"))
    return d === label && q[0].x * (label.startsWith("L") ? 1 : -1) > 0.04;
  if (g !== label) return false;
  if (label === "Cross guard") return l.x < r.x;
  if (label === "Low guard") return Math.max(l.y, r.y) < c.y;
  if (label === "High guard") return Math.min(l.y, r.y) > c.y + 0.05;
  return (label.startsWith("L") ? l : r).y > c.y;
}
let seed = Number(process.env.SEED || 367);
const noise = (n) =>
  ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1) * n;
const fails = groups.map(() => ({}));
for (let k = 0; k < 100; k++) {
  const m = new Motion(),
    rate = 1 + noise(0.1),
    jitter = Math.abs(noise(0.002)),
    opt = { ...settings, ms: 34 + noise(10) };
  const perturb = (v) => ({
    ...v,
    x: v.x + noise(jitter),
    y: v.y + noise(jitter),
  });
  const results = rows.map((r) => {
    const a = m.update(
      {
        t: r.t * rate + noise(4),
        p: r.p?.map(perturb),
        w: r.w,
        h: r.h?.map((h) => h.map(perturb)),
        cue: r.cue,
        handAge: r.handAge,
      },
      profile,
      opt,
    );
    if (a && !a.q.every((v) => v.toArray().every(Number.isFinite)))
      throw Error(r.t);
    return { s: r.t / 1000, a };
  });
  groups.forEach(([name, start, end, seq, times, windows = []], i) => {
    const hits = results.filter(
      ({ s, a }) => s >= start && s < end && a?.strike,
    );
    const ids = hits.map(({ a }) => a.strike[0] + a.strike.split(" ")[1][0]);
    const bad = windows.find(([lo, hi, label]) => {
      const frames = results.filter(({ s }) => s >= lo && s <= hi);
      return (
        !frames.length ||
        frames.filter(({ a }) => check(a, label)).length < frames.length * (label === "Hold player" ? .95 : .5)
      );
    });
    const sideOnly =
      seq.length > 0 && seq.split(" ").every((v) => v.length === 1);
    const reason =
      ids.map((id) => (sideOnly ? id[0] : id)).join(" ") !== seq
        ? "sequence"
        : hits.some(({ s, a }, j) => {
              const v = a.q[ids[j][0] === "L" ? 15 : 16].clone().sub(a.chest);
              return (
                Math.abs(s - times[j]) > 0.18 ||
                (sideOnly && v.z < 0.18) ||
                (!sideOnly && v.z < (ids[j][1] === "s" ? 0.4 : 0.2)) ||
                (!sideOnly && ids[j][1] === "u" && v.y < 0.06)
              );
            })
          ? "reach/timing"
          : bad?.[2];
    if (reason) {
      fails[i][reason] = (fails[i][reason] || 0) + 1;
      if (process.env.DEBUG && fails[i][reason] <= 3)
        console.log(name, reason, hits.map(({ s }, j) => s + ids[j]).join(" "));
    }
  });
}
groups.forEach(([name], i) => {
  const score = 100 - Object.values(fails[i]).reduce((a, b) => a + b, 0);
  console.log(name, score, fails[i]);
  if (score < 95) process.exitCode = 1;
});

// Compare shoulder-relative 2D velocity, expressed in shoulder widths/sec.
// Break the difference chain across lost frames and low confidence wrists.
const model = new Motion();
let previous = [],
  count = 0,
  oldError = 0,
  newError = 0;
for (const row of rows) {
  const pose = model.update(row, profile, settings);
  for (const j of [0, 1]) {
    const i = j + 11;
    if (!row.q || !pose || pose.tracking === "Reacquiring" ||
        row.status === "Reacquiring" || !row.p || row.p[i + 4].visibility < settings.conf) {
      previous[j] = null;
      continue;
    }
    const residual = (q, axis) =>
      (q[i + 4][axis] - q[i][axis]) / 0.42 -
      (row.p[i + 4][axis] - row.p[i][axis]) /
        profile.span /
        (axis === "y" ? -settings.aspect : 1);
    const last = previous[j];
    const current = [row.q, pose.q].map((q) => [
      residual(q, "x"),
      residual(q, "y"),
    ]);
    if (last && row.t > last.t && row.t - last.t < 160) {
      const error = (k) =>
        (Math.hypot(...current[k].map((v, n) => v - last.values[k][n])) *
          1000) /
        (row.t - last.t);
      oldError += error(0);
      newError += error(1);
      count++;
    }
    previous[j] = { values: current, t: row.t };
  }
}
console.log("Velocity residual, shoulder widths/s", {
  count,
  before: oldError / count,
  after: newError / count,
});
