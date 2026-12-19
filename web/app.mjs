import { captureWidth, freshPose } from "./timing.mjs";
let resumed = 0;
import { trialController } from "./trial.mjs";
import { framing, reacquireFraming, restore } from "./tracking.mjs";
let neutralHold = null;
let wideUntil = 0,
  zoom = 1;
import { stage } from "./render.mjs";
import {
  Motion,
  centerProfile,
  steps,
  features,
  profile,
  accepts,
  scan,
  valid,
} from "./motion.mjs";
import { demo } from "./demo.mjs";
import { panel, pop, toggle } from "./dashboard.mjs";
const $ = (id) => document.getElementById(id),
  video = $("camera"),
  progress = document.querySelector("progress");
let scene;
try {
  scene = stage($("ring"));
} catch (e) {
  $("guide").textContent =
    "WebGL 2 unavailable. Enable graphics acceleration in Chrome or Edge and restart.";
  throw e;
}
const trial = trialController();
let generation = 0,
  lastRestart = -Infinity,
  input = document.createElement("canvas");
const opt = { aspect: 16 / 9 };
let mode = "idle",
  motion = new Motion(),
  handWorker,
  handReady = false,
  latestHands = null,
  worker,
  ready = false,
  busy = false,
  session = 0,
  paused = false,
  bones = false,
  base,
  step = -1,
  start = 0,
  samples = [],
  batch = [],
  message = "Choose a camera or try simulated motion.",
  last = 0,
  rate = 0,
  arrivals = [],
  fps = 0,
  count = 0,
  stamp = 0,
  lat = 0,
  frameTime = -1;
const fixture = demo(0),
  ref = features(fixture.p, fixture.w, 16 / 9);
ref.lean = 0.8;
let pose = new Motion().update(fixture, ref, {
  gain: 1,
  conf: 0.5,
  ms: 0,
  aspect: 16 / 9,
});
for (const id of [
  "gain",
  "ms",
  "conf",
  "upper",
  "full",
  "mirror",
  "fingers",
  "res",
]) {
  const el = $(id),
    saved = localStorage.getItem(
      ["upper", "ms"].includes(id) ? "adaptive/" + id : id,
    );
  if (saved !== null) {
    if (el.type === "checkbox") el.checked = saved === "true";
    else el.value = saved;
  }
  el.oninput = () => {
    opt[id] =
      el.type === "checkbox" ? el.checked : id === "res" ? el.value : +el.value;
    if (el.type === "range")
      el.nextElementSibling.value = el.value + (id === "ms" ? " ms" : "");
    localStorage.setItem(
      ["upper", "ms"].includes(id) ? "adaptive/" + id : id,
      opt[id],
    );
  };
  el.oninput();
}
async function cameras() {
  try {
    let cams = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === "videoinput" && d.deviceId,
    );
    if (cams.length) {
      let preferred =
        video.srcObject?.getVideoTracks()[0]?.getSettings().deviceId ||
        localStorage.device;
      $("device").replaceChildren(
        ...cams.map(
          (d, i) => new Option(d.label || "Camera " + (i + 1), d.deviceId),
        ),
      );
      if (cams.some((d) => d.deviceId === preferred))
        $("device").value = preferred;
    }
  } catch {}
}
cameras();
function show(packet = null, result = null) {
  trial.enable(mode === "live" && !paused && step < 0 && !!base && !!result);
  if (trial.recording && packet && packet.t === input.time) {
    count++;
    const rendered = scene.draw(pose, bones, true);
    trial.pair(packet, result, input, rendered, lat, opt);
  }
  const p = packet?.p;
  const confidence = p
    ? Math.round(
        ([0, 11, 12, 13, 14, 15, 16].reduce((a, i) => a + p[i].visibility, 0) *
          100) /
          7,
      )
    : 0;
  $("quick").hidden = step < 0;
  const status =
    result?.tracking === "Reacquiring" && !paused
      ? "REACQUIRING"
      : result?.tracking === "Estimated" && !paused
      ? "ESTIMATED"
      : paused
        ? "PAUSED"
        : mode === "demo"
          ? "SIMULATED"
          : mode === "live"
            ? result
              ? "LIVE · " + confidence + "%"
              : "SEARCHING"
            : mode.toUpperCase();
  $("state").textContent = paused
    ? "Paused"
    : result
      ? result.action
      : mode === "live"
        ? "Tracking lost"
        : mode;
  panel(
    packet,
    result,
    opt,
    mode === "live" && video.readyState >= 2
      ? trial.recording && packet && packet.t === input.time
        ? input
        : video
      : null,
    status,
    message,
    step >= 0,
    [
      mode === "live" ? Math.round(rate) + " CV fps" : "— CV fps",
      fps + " draw fps",
      mode === "live" ? Math.round(lat) + " ms worker" : "— ms",
    ],
  );
}
function stop(msg = "Camera off. Start again when ready.") {
  neutralHold = null;
  trial.finish(msg);
  zoom = 1;
  wideUntil = 0;
  session++;
  worker?.terminate();
  handWorker?.terminate();
  handReady = false;
  latestHands = null;
  worker = null;
  ready = busy = paused = false;
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  mode = "idle";
  message = msg;
  step = -1;
  arrivals = [];
  last = rate = lat = progress.value = 0;
  motion = new Motion();
  $("pause").textContent = "P  Pause";
  $("live").textContent = "Start camera";
  show();
}
function key() {
  return (
    "profile3/" +
    opt.full +
    "/" +
    localStorage.device +
    "/" +
    opt.res +
    "/" +
    opt.upper
  );
}
function calibrate() {
  neutralHold = null;
  trial.finish("Recalibration");
  if (mode !== "live") {
    if (mode !== "loading") live(true);
    return;
  }
  step = 0;
  motion = new Motion();
  wideUntil = 0;
  start = 0;
  samples = [];
  batch = [];
  base = null;
  progress.value = 0;
}
function scanFrame(p, f, t) {
  $("quick").disabled = !samples.length;
  const ok = opt.upper
    ? [0, 11, 12, 15, 16].every((i) => valid(p, i, opt.conf))
    : scan(p, opt.conf)
        .slice(0, 4)
        .every((v) => v[1]);
  let hint = !valid(p, 0, opt.conf)
    ? "Center your face and check lighting"
    : f.span > 0.48
      ? "Move slightly backward"
      : f.span < 0.063
        ? "Move closer"
        : !ok
          ? "Bring both arms into view"
          : step === 0 && Math.abs(f.x - 0.5) > 0.14
            ? "Center yourself"
            : "";
  if (!hint && accepts(step, p, f, samples[0])) {
    if (!start) start = t;
    batch.push(f);
    progress.value = Math.min(1, (t - start) / 750);
    if (t - start >= 750 && batch.length >= 3) {
      const median = (k) => k.sort((a, b) => a - b)[Math.floor(k.length / 2)];
      const sample = {};
      for (const k in f)
        sample[k] = Array.isArray(f[k])
          ? f[k].map((_, j) => median(batch.map((v) => v[k][j])))
          : median(batch.map((v) => v[k]));
      samples.push(sample);
      step++;
      batch = [];
      start = progress.value = 0;
      if (step === steps.length) {
        base = profile(samples);
        localStorage.setItem(key(), JSON.stringify(base));
        step = -1;
        progress.value = 1;
        message = "Calibrated · Move freely";
        motion = new Motion();
        return;
      }
    }
  } else {
    start = progress.value = 0;
    batch = [];
  }
  message =
    step +
    1 +
    " / 9  ·  " +
    (hint ||
      (opt.upper && step === 0
        ? "Sit upright · keep both wrists visible"
        : steps[step])) +
    (start ? "  ·  Hold" : "");
}
function receive(packet) {
  const { p, w, t } = packet;
  arrivals.push(performance.now());
  while (arrivals.length > 1 && arrivals.at(-1) - arrivals[0] > 1200)
    arrivals.shift();
  rate =
    arrivals.length > 1
      ? ((arrivals.length - 1) * 1000) / (arrivals.at(-1) - arrivals[0])
      : 0;
  last = t;
  if (![11, 12].every((i) => valid(p, i, opt.conf))) {
    if (base && step < 0 && mode === "live") {
      const bridge = motion.update(packet, base, opt);
      if (bridge) {
        if (bridge.tracking === "Reacquiring") message = "Hold position · reacquiring your pose";
        pose = bridge;
        show(packet, pose);
        return;
      }
    }
    message = "Show both shoulders and check lighting.";
    start = progress.value = 0;
    batch = [];
    show(packet);
    return;
  }
  const f = features(p, w, opt.aspect);
  if (neutralHold && base && step < 0 && mode === "live") {
    if (!neutralHold.start) neutralHold.start = t;
    if ([0, 7, 8].every((i) => valid(p, i, opt.conf)))
      neutralHold.samples.push(f);
    if (neutralHold.samples.length === 1 && neutralHold.samples[0] === f) {
      // Start the hold at the current position even with an obsolete profile.
      Object.assign(base, {
        x: f.x,
        y: f.y,
        head: f.head,
        faceX: f.faceX,
        faceY: f.faceY,
      });
      motion = new Motion();
    }
    if (t - neutralHold.start >= 750) {
      Object.assign(base, centerProfile(base, neutralHold.samples));
      motion = new Motion();
      neutralHold = null;
    }
  }
  if (step >= 0) scanFrame(p, f, t);
  else
    message =
      mode === "demo"
        ? "Simulation · Left arm reach loop"
        : neutralHold
          ? "Sit centered · hold still"
          : "Calibrated · Move freely";
  const b = mode === "demo" ? ref : base || samples[0] || f;
  pose = motion.update(packet, { ...b, lean: b.lean || 0.8 }, opt);
  if (pose?.tracking === "Reacquiring") message = "Hold position · reacquiring your pose";
  show(packet, pose);
}
async function live(force = false) {
  stop();
  const token = session;
  mode = "loading";
  message = "Allow camera access in your browser.";
  show();
  try {
    const [width, height] = opt.res.split("×").map(Number);
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: $("device").value ? { exact: $("device").value } : undefined,
        frameRate: { ideal: 60 },
        width: { ideal: width },
        height: { ideal: height },
      },
      audio: false,
    });
    if (token !== session) {
      stream.getTracks().forEach((x) => x.stop());
      return;
    }
    stream.getVideoTracks()[0].onended = () => {
      if (token === session) stop("Camera disconnected");
    };
    video.srcObject = stream;
    await video.play();
    if (token !== session) return;
    localStorage.device =
      stream.getVideoTracks()[0].getSettings().deviceId || "default";
    cameras();
    opt.aspect = video.videoWidth / video.videoHeight;
    message = "Loading local pose and hand models…";
    show();
    startWorkers(token, force);
  } catch (e) {
    if (token === session)
      stop(e.name + " · " + e.message + " Try another camera or Simulate.");
  }
}
function startWorkers(token, force, recovering = false) {
  const id = ++generation;
  worker = new Worker("vision.js");
  // Hand inference is optional. Never hold a body update while waiting for fingers.
  handWorker = new Worker("vision.js");
  handWorker.onmessage = ({ data }) => {
    if (token !== session || generation !== id) return;
    if (data.error) {
      console.warn(data.error);
      $("fingers").checked = opt.fingers = false;
      return;
    }
    if (data.h && data.t >= resumed && !paused)
      latestHands = {
        t: data.t,
        h: data.h.map((hand) => restore(hand, data.box)),
      };
    handReady = true;
  };
  handWorker.postMessage({ init: true, hand: true });
  worker.onerror = (e) => {
    if (token === session && generation === id)
      stop(e.message || "Vision worker failed. Check browser console.");
  };
  worker.onmessage = ({ data }) => {
    if (token !== session || generation !== id) return;
    if (data.error) {
      stop(data.error);
      return;
    }
    if (data.ready) {
      mode = "live";
      ready = true;
      frameTime = -1;
      last = performance.now();
      $("live").textContent = "Restart camera";
      if (recovering) {
        message = "Reacquiring motion…";
        return;
      }
      base = JSON.parse(localStorage.getItem(key()) || "null");
      if (force || !base) calibrate();
      else if (opt.upper) neutralHold = { samples: [] };
      return;
    }
    busy = false;
    lat = performance.now() - data.t;
    if (lat > 1800 && !paused) {
      restartTracking();
      return;
    }
    data.p = restore(data.p, data.box);
    if (
      !data.p ||
      [0, 11, 12, 13, 14, 15, 16].some((i) => !valid(data.p, i, opt.conf))
    ) {
      if (data.box?.w < 0.999 && !data.p) wideUntil = Infinity;
      else wideUntil = Math.max(wideUntil, data.t + 900);
    }
    data.handAge = latestHands ? data.t - latestHands.t : Infinity;
    data.h =
      opt.fingers && latestHands && Math.abs(latestHands.t - data.t) < 145
        ? latestHands.h
        : [];
    const next = () => {
      if (!paused && ready && !busy && generation === id && session === token &&
          video.readyState >= 2 && video.currentTime !== frameTime) capture();
    };
    // Start the next snapshot before UI work. During trials the shared
    // review canvas must first be paired with the completed pose.
    if (!trial.recording) next();
    if (!paused && freshPose(data.t, performance.now(), last, resumed)) receive(data);
    if (trial.recording) next();
  };
  worker.postMessage({ init: true, full: opt.full });
}
// A GPU reset can leave the inference workers processing the last good
// texture. Rebuild both pipelines without closing the camera or trial.
function restartTracking() {
  if (mode !== "live" || !ready || performance.now() - lastRestart < 5000)
    return;
  lastRestart = performance.now();
  ready = busy = handReady = false;
  latestHands = null;
  worker?.terminate();
  handWorker?.terminate();
  input = document.createElement("canvas");
  input.getContext("2d", { willReadFrequently: true });
  wideUntil = performance.now() + 1000;
  message = "Restoring tracking…";
  show();
  try {
    startWorkers(session, false, true);
  } catch (e) {
    stop(String(e));
  }
}
$("ring").addEventListener("webglcontextlost", restartTracking);
async function capture() {
  const id = generation;
  busy = true;
  const token = session,
    t = performance.now();
  frameTime = video.currentTime;
  try {
    const W = video.videoWidth,
      H = video.videoHeight;
    // MediaPipe carries an ROI between frames. Limit the change per result.
    const focus = opt.upper && step < 0 && base && motion.reacquiring;
    const target = focus
      ? reacquireFraming(base, motion.safeCenter, W, H)
      : framing(opt.upper && step < 0 && t >= wideUntil ? base : null, W, H);
    zoom = focus ? target.w / W : Math.min(1, Math.max(target.w / W, zoom * 0.965));
    if (target.w === W) zoom = 1;
    const w = Math.round(zoom * W),
      h = Math.round(zoom * H);
    const blend = target.w === W ? 0 : (W - w) / (W - target.w);
    const x = Math.round(target.x * blend),
      y = Math.round(target.y * blend);
    const box = { x: x / W, y: y / H, w: w / W, h: h / H };
    const width = captureWidth(opt.full, w);
    // Snapshot once, before inference. The worker and trial use exactly the same pixels.
    const paired = trial.recording;
    if (paired) {
      // The full frame only needs enough pixels for the worker and 640px
      // review. Preserve the entire source resolution for cropped camera ROIs.
      const sw = w === W ? Math.max(width, Math.min(640, W)) : W;
      const sh = Math.round((sw * H) / W);
      if (input.width !== sw || input.height !== sh) {
        input.width = sw;
        input.height = sh;
      }
      input.time = t;
      input.getContext("2d").drawImage(video, 0, 0, sw, sh);
    }
    const frame =
      paired && input.width === width && w === W
        ? await createImageBitmap(input)
        : await createImageBitmap(paired ? input : video, x, y, w, h, {
            resizeWidth: width,
            resizeHeight: Math.round((width * h) / w),
            resizeQuality: "low",
          });
    if (token !== session || generation !== id) {
      frame.close();
      return;
    }
    if (opt.fingers && handReady && (!latestHands || t - latestHands.t >= 50)) {
      handReady = false;
      handWorker.postMessage({ frame, t, box });
    }
    worker.postMessage({ frame, t, box }, [frame]);
  } catch (e) {
    if (token === session && generation === id) stop(String(e));
  }
}
function loop(t) {
  requestAnimationFrame(loop);
  if (paused) return;
  if (!trial.recording) count++;
  if (t - stamp >= 1000) {
    fps = Math.round((1000 * count) / (t - stamp));
    count = 0;
    stamp = t;
  }
  if (mode === "demo" && t - last >= 32) receive(demo(t));
  if (mode === "live" && ready) {
    if (
      busy &&
      t - last > 1800 &&
      video.readyState >= 2 &&
      frameTime !== video.currentTime
    ) {
      restartTracking();
      return;
    }
    if (!busy && video.readyState >= 2 && frameTime !== video.currentTime)
      capture();
    if (t - last > 850 && message !== "Waiting for fresh frames…") {
      message = "Waiting for fresh frames…";
      start = 0;
      batch = [];
      show();
    }
  }
  if (!trial.recording) scene.draw(pose, bones);
}
$("live").onclick = () => live();
$("full").onchange =
  $("device").onchange =
  $("res").onchange =
    () => {
      if (mode === "live") live();
    };
$("upper").onchange = () => {
  if (mode === "live") calibrate();
};
$("demo").onclick = () => {
  stop();
  mode = "demo";
  opt.aspect = 16 / 9;
};
$("cal").onclick = calibrate;
$("quick").onclick = () => {
  if (!samples.length) return;
  base = {
    ...samples[0],
    lean: 0.8,
    reach: samples[0].arms.map((v) => v * 0.85),
  };
  localStorage.setItem(key(), JSON.stringify(base));
  step = -1;
  progress.value = 1;
  motion = new Motion();
};
$("pause").onclick = () => {
  trial.finish("Paused");
  paused = !paused;
  if (!paused) {
    resumed = performance.now();
    latestHands = null;
    motion = new Motion();
    last = resumed;
  }
  $("pause").textContent = paused ? "P  Resume" : "P  Pause";
  start = 0;
  batch = [];
  if (paused) show();
};
$("debug").onclick = pop;
$("bones").onclick = () => {
  $("bones").classList.toggle("on");
  bones = !bones;
};
const views = [...$("views").children].slice(0, 5);
views.forEach(
  (button, i) =>
    (button.onclick = () => {
      scene.view(i);
      views.forEach((b) => b.classList.toggle("on", b === button));
    }),
);
$("trial").onclick = () => {
  if (!trial.recording) {
    views[0].click();
    if (opt.upper) neutralHold = { samples: [] };
  }
  trial.begin({ ...opt }, base);
};
onkeydown = (e) => {
  const k = e.key.toLowerCase();
  const id = { f1: "debug", f2: "bones", v: "overlay", p: "pause", c: "cal" }[
    k
  ];
  if (e.repeat || e.ctrlKey || e.altKey) return;
  if (id) {
    e.preventDefault();
    if (k === "v") toggle();
    else $(id).click();
  }
  if (k === "escape") stop();
  if (+k >= 1 && +k <= 5) views[+k - 1].click();
};
show();
requestAnimationFrame(loop);
if (location.search.includes("debug")) {
  $("bones").click();
  $("guide").textContent = "Debug mode · F1 opens the separate dashboard.";
}
