import { scan, valid } from "./motion.mjs";
const chains = [
  [0, 1, 2, 3, 7],
  [0, 4, 5, 6, 8],
  [9, 10],
  [11, 12, 24, 23, 11],
  [11, 13, 15, 17, 19, 15, 21],
  [12, 14, 16, 18, 20, 16, 22],
  [23, 25, 27, 29, 31, 27],
  [24, 26, 28, 30, 32, 28],
];
const fingers = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
];
const $ = (id) => document.getElementById(id),
  canvas = $("feed"),
  ctx = canvas.getContext("2d");
let popup,
  inset,
  trails = [[], []];
export function pop() {
  if (popup && !popup.closed) {
    popup.close();
    return;
  }
  popup = window.open("", "shadowVision", "width=780,height=790");
  if (!popup) {
    alert("Allow pop-ups for this local page and press F1 again.");
    return;
  }
  popup.document.head.innerHTML =
    '<title>SHADOWBOX / Vision</title><link rel="stylesheet" href="style.css">';
  popup.document.body.className = "pop";
  popup.document.body.innerHTML =
    $("monitor").outerHTML + '<div id="guide"></div>';
  popup.onkeydown = (e) => {
    if (e.key === "F1") {
      e.preventDefault();
      popup.close();
    }
  };
  copy();
}
export function toggle() {
  if (inset) {
    inset.remove();
    inset = null;
  } else {
    inset = document.createElement("canvas");
    $("overlay").append(inset);
    copy();
  }
}
function copy() {
  const doc = popup && !popup.closed ? popup.document : null;
  if (doc)
    for (const id of ["flags", "data", "meters", "status", "guide"])
      doc.getElementById(id).innerHTML = $(id).innerHTML;
  for (const c of [inset, doc?.getElementById("feed")])
    if (c) {
      c.width = canvas.width;
      c.height = canvas.height;
      c.getContext("2d").drawImage(canvas, 0, 0);
    }
}
export function panel(
  packet,
  pose,
  opt,
  source,
  status,
  guide,
  scanning,
  stats,
) {
  const { p, h = [] } = packet || {};
  const W = 640,
    H = Math.round(W / opt.aspect);
  canvas.height = H;
  ctx.save();
  if (opt.mirror) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  if (source) ctx.drawImage(source, 0, 0, W, H);
  function path(points, color, width) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    for (const v of points) if (v) ctx.lineTo(v.x * W, v.y * H);
    ctx.stroke();
  }
  function skeleton(points, edges, hand = false) {
    for (const ids of edges)
      for (let j = 1; j < ids.length; j++) {
        const i = ids[j],
          a = ids[j - 1];
        if (valid(points, i, opt.conf) && valid(points, a, opt.conf))
          path(
            [points[a], points[i]],
            hand ? "#ffdb69" : i % 2 ? "#43ffdf" : "#ff7799",
            hand ? 2 : 4,
          );
      }
    points.forEach((v, i) => {
      if (valid(points, i, opt.conf)) {
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(v.x * W, v.y * H, hand ? 2 : 3, 0, 7);
        ctx.fill();
      }
    });
  }
  if (scanning || !packet) {
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#aeccfb";
    ctx.beginPath();
    ctx.arc(320, H * 0.18, H * 0.1, 0, 7);
    ctx.fill();
    for (const s of [-1, 1]) {
      path(
        [
          { x: 0.5, y: 0.36 },
          { x: 0.5 + s * 0.13, y: 0.37 },
          { x: 0.5 + s * 0.18, y: 0.76 },
        ],
        "#aeccfb",
        38,
      );
      path(
        [
          { x: 0.5 + s * 0.05, y: 0.47 },
          { x: 0.5 + s * 0.05, y: 0.86 },
        ],
        "#aeccfb",
        74,
      );
    }
    ctx.globalAlpha = 1;
  }
  if (p) {
    skeleton(p, chains);
    h.forEach((hand) => skeleton(hand, fingers, true));
  }
  trails.forEach((a, j) => {
    if (valid(p, j + 15, opt.conf)) {
      a.push(p[15 + j]);
      if (a.length > 10) a.shift();
      path(a, j ? "#ff779999" : "#43ffdf99", 3);
    } else a.length = 0;
  });
  ctx.restore();
  $("flags").innerHTML = scan(p, opt.conf)
    .map(
      ([k, v]) =>
        '<div class="' +
        (v ? "yes" : "") +
        '">' +
        (v ? "● " : "○ ") +
        k +
        "</div>",
    )
    .join("");
  $("status").textContent = status;
  $("guide").textContent = guide;
  $("meters").innerHTML = stats.map((s) => "<div>" + s + "</div>").join("");
  const pos = (i) =>
    !p?.[i] ? "unseen" : [p[i].x, p[i].y].map((v) => v.toFixed(2)).join(",");
  $("data").textContent = pose
    ? [0, 1]
        .map(
          (j) =>
            (j ? "R" : "L") +
            "  " +
            pose.angles[j] +
            "°   " +
            pose.gloveSpeed[j].toFixed(2) +
            (pose.estimated[j] ? " u/s   est. " : " u/s   wrist ") +
            pos(15 + j),
        )
        .join("\n") +
      "\nHead " +
      pos(0) +
      "  •  yaw " +
      Math.round(
        Math.atan2(pose.q[12].z - pose.q[11].z, pose.q[11].x - pose.q[12].x) *
          57.3,
      ) +
      "°  •  " +
      pose.defense +
      "\n" +
      pose.tracking +
      " · " +
      pose.action +
      "  /  " +
      h.length +
      " hands   " +
      (source
        ? (source.videoWidth || source.width) +
          "×" +
          (source.videoHeight || source.height)
        : "synthetic")
    : "Waiting for shoulders in frame";
  copy();
}
