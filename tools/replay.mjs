// Local regression benchmark for the annotated 180s seated take.
// Pass its motion.json and optionally a second aligned landmark extraction.
// Trials perturb detector output, not pixels. No trial prompts enter Motion.
import fs from "node:fs";
import { Motion } from "../web/motion.mjs";
const sources = process.argv
  .slice(2)
  .map((f) => JSON.parse(fs.readFileSync(f)));
if (!sources.length || sources.some((s) => s.rows.at(-1).t < 179000))
  throw Error("Supply the complete annotated seated trial JSON");
let seed = Number(process.env.SEED || 123);
const rnd = () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const range = (a, b) => a + (b - a) * rnd();
const cases = [
  [
    "Straight punches",
    30.95,
    40,
    "Ls Ls Rs Rs Rs Rs",
    [31.56, 32.31, 35.78, 36.6, 37.62, 38.51],
  ],
  [
    "Repeated jabs",
    41,
    50.5,
    "Ls Ls Ls Ls Ls Rs Rs Rs Rs Rs Rs",
    [41.58, 42, 43.29, 43.71, 45.08, 46, 46.62, 47.65, 48.21, 49.25, 49.92],
  ],
  ["Hooks", 51, 56, "Lh Rh Lh Rh", [51.46, 52.8, 54.1, 55.4]],
  ["Uppercuts", 56, 60, "Lu Lu", [57, 58.55]],
  [
    "Guards",
    72,
    91,
    "",
    [],
    [
      [72.6, 76, "High guard"],
      [83.7, 85.6, "Low guard"],
      [86.7, 87.8, "Left cover"],
      [88.7, 90, "Right cover"],
    ],
  ],
  [
    "Wrist crosses",
    91,
    100,
    "",
    [],
    [
      [91.87, 92.25, "Cross guard"],
      [93.62, 94.13, "Cross guard"],
    ],
  ],
  [
    "Frame exits",
    101,
    110,
    "Ls Rs",
    [105.15, 108.55],
    [
      [102.2, 102.85, "L"],
      [107.32, 108, "R"],
    ],
  ],
  [
    "Head turns and slips",
    110,
    120,
    "",
    [],
    [
      [111, 115, "Still"],
      [116.57, 117.05, "Left dodge"],
      [118.27, 118.72, "Right dodge"],
    ],
  ],
  [
    "Ducks and weaves",
    120,
    141,
    "",
    [],
    [
      [121.32, 121.65, "Duck"],
      [122.87, 123.2, "Duck"],
      [132.24, 132.85, "Duck"],
      [133.89, 134.35, "Duck"],
      [137.6, 138.45, "Left weave"],
      [139.3, 139.73, "Right weave"],
    ],
  ],
  [
    "Alternating combos",
    141,
    150,
    "Ls Rs Ls Rs Rs Ls Rs Ls",
    [141.7, 142.15, 142.8, 143.45, 146.1, 146.57, 147.42, 147.9],
  ],
];
function check(a, label) {
  if (!a) return false;
  const { q, chest: c, dodge: d, guardLabel: g } = a;
  const l = q[15],
    r = q[16];
  if (label === "Still") return !d;
  if (label === "L" || label === "R")
    return (label === "L" ? l : r).y > c.y + 0.32;
  if (label === "Duck") return d === label && c.y < 1.4;
  if (label.includes("dodge") || label.includes("weave"))
    return d === label && q[0].x * (label.startsWith("L") ? 1 : -1) > 0.04;
  if (g !== label) return false;
  if (label === "Cross guard") return l.x < r.x;
  if (label === "Low guard") return Math.max(l.y, r.y) < c.y;
  if (label === "High guard") return Math.min(l.y, r.y) > c.y + 0.05;
  return (label.startsWith("L") ? l : r).y > c.y;
}
for (const [name, start, end, sequence, times, windows = []] of cases) {
  let fails = {};
  for (let i = 0; i < 100; i++) {
    const { rows, profile, settings } = sources[i % sources.length],
      m = new Motion(),
      hits = [],
      out = [];
    const rate = range(0.9, 1.1),
      noise = range(0, 0.002),
      opt = { ...settings, ms: range(24, 42) };
    const perturb = (v) => ({
      ...v,
      x: v.x + range(-noise, noise),
      y: v.y + range(-noise, noise),
    });
    for (const r of rows) {
      const s = r.t / 1000;
      if (s < start - 0.8 || s > end) continue;
      const a = m.update(
        {
          ...r,
          t: r.t * rate + range(-4, 4),
          p: r.p?.map(perturb),
          h: r.h?.map((hand) => hand.map(perturb)),
        },
        profile,
        opt,
      );
      if (s < start) continue;
      out.push({ s, a });
      if (a?.strike) {
        const side = a.strike[0],
          kind = a.strike.split(" ")[1][0],
          v = a.q[side === "L" ? 15 : 16].clone().sub(a.chest);
        hits.push({
          s,
          id: side + kind,
          ok: v.z > (kind === "s" ? 0.4 : 0.2) && (kind !== "u" || v.y > 0.06),
        });
      }
    }
    const bad = windows.find(([lo, hi, label]) => {
      const samples = out.filter((o) => o.s >= lo && o.s <= hi);
      return (
        !samples.length ||
        samples.filter((o) => check(o.a, label)).length < samples.length * 0.5
      );
    });
    const reason =
      hits.map((h) => h.id).join(" ") !== sequence
        ? "sequence"
        : hits.some((h, k) => !h.ok || Math.abs(h.s - times[k]) > 0.23)
          ? "reach/timing"
          : bad?.[2];
    if (reason) fails[reason] = (fails[reason] || 0) + 1;
  }
  const score = 100 - Object.values(fails).reduce((a, b) => a + b, 0);
  console.log(name, score, fails);
  if (score < 95) process.exitCode = 1;
}
