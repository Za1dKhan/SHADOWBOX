import {
  routine,
  planFrom,
  stageMs as guidedMs,
  stageAt,
  reviewStages,
} from "./routine.mjs";
// A trial never leaves the browser. Only a user-initiated download persists it.
export const prompts = [
  "Center yourself and hold still",
  "Two left jabs, pause, repeat",
  "Two right jabs, pause, repeat",
  "Fast left, right, left, then pause and repeat",
  "Raise both gloves to your cheeks and hold",
  "Touch gloves, separate, then lower both",
  "Slip left, center, right, center",
  "Duck, return upright, then repeat",
  "Keep guard up and slip left, then right",
  "Fast combo, block immediately, then relax",
];
const $ = (id) => document.getElementById(id);
export function compare(p, q, aspect, confidence) {
  // Align at shoulder center and normalize each image by its own shoulder span.
  // This is a discrepancy between two estimates, not ground truth.
  if (!p || !q || ![11, 12].every((i) => good(p[i]))) return [null, null];
  function good(v) {
    return (
      v &&
      (v.visibility ?? 1) >= confidence &&
      v.x >= 0 &&
      v.x <= 1 &&
      v.y >= 0 &&
      v.y <= 1
    );
  }
  function relative(points, i, ratio) {
    const a = points[11],
      b = points[12],
      v = points[i];
    const span = Math.hypot(a.x - b.x, (a.y - b.y) / ratio);
    if (span < 0.03) return null;
    return [
      (v.x - (a.x + b.x) / 2) / span,
      (v.y - (a.y + b.y) / 2) / ratio / span,
    ];
  }
  return [15, 16].map((i) => {
    if (!good(p[i])) return null;
    const a = relative(p, i, aspect),
      b = relative(q, i, -1); // image y points down, rig y points up
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : null;
  });
}
export function summarize(rows) {
  const valid = rows.filter((r) => r.status !== "Reacquiring" && r.gap.every(Number.isFinite));
  const worst = valid.reduce(
    (a, r) => (!a || Math.max(...r.gap) > Math.max(...a.gap) ? r : a),
    null,
  );
  const latency = rows.map((r) => r.ms).sort((a, b) => a - b);
  return {
    frames: rows.length,
    paired: valid.length,
    lost: rows.filter((r) => r.status === "Lost").length,
    bridged: rows.filter((r) => r.status === "Estimated").length,
    reacquiring: rows.filter((r) => r.status === "Reacquiring").length,
    reassignments: rows.filter((r) => r.status === "Reassigned").length,
    medianWorkerMs: latency[Math.floor(latency.length / 2)] ?? null,
    worstTimeMs: worst?.t ?? null,
    largestGapShoulderWidths: worst ? Math.max(...worst.gap) : null,
  };
}

// Minimal uncompressed ZIP. Video is already compressed by MediaRecorder.
const crcTable = Uint32Array.from({ length: 256 }, (_, x) => {
  for (let k = 0; k < 8; k++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
  return x >>> 0;
});
export async function archive(entries) {
  const parts = [],
    central = [];
  let offset = 0,
    centralSize = 0;
  for (const [name, blob] of entries) {
    const file = new TextEncoder().encode(name);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let crc = 0xffffffff;
    for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
    const header = new DataView(new ArrayBuffer(30));
    const u16 = (i, v) => header.setUint16(i, v, true),
      u32 = (i, v) => header.setUint32(i, v, true);
    u32(0, 0x04034b50);
    u16(4, 20);
    u16(12, 33);
    u32(14, ~crc);
    u32(18, bytes.length);
    u32(22, bytes.length);
    u16(26, file.length);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    new Uint8Array(dir.buffer).set(new Uint8Array(header.buffer, 4), 6);
    dir.setUint32(42, offset, true);
    central.push(dir, file);
    parts.push(header, file, bytes);
    offset += 30 + file.length + bytes.length;
    centralSize += 46 + file.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

export function trialController() {
  const button = $("trial"),
    report = $("report"),
    save = $("saveTrial"),
    cue = $("cue"),
    review = $("review");
  const mode = $("trialMode");
  const guided = () => mode.value === "guided";
  const first = $("startAt");
  routine.forEach(([name], i) =>
    first.add(new Option(i + 1 + " · " + name, i)),
  );
  first.onchange = update;
  const guide = $("instructions");
  for (const [name, text] of routine) {
    const li = document.createElement("li");
    li.textContent = name + " · " + text;
    guide.append(li);
  }
  mode.onchange = update;
  let active = null,
    finishing = false,
    ready = false;
  function update() {
    $("startLabel").hidden = !guided();
    first.disabled = !!active || finishing;
    mode.disabled = !!active || finishing;
    $("plan").hidden = !guided();
    button.disabled = finishing || (!ready && !active);
    button.textContent = active
      ? "Finish early"
      : guided()
        ? +first.value
          ? "Record " + planFrom(+first.value).length * 5 + "s trial"
          : "Record 3 min trial"
        : "Record 40s trial";
  }
  function clear() {
    for (const [el, prop] of [
      [save, "href"],
      [review, "src"],
    ]) {
      if (el.hasAttribute(prop)) URL.revokeObjectURL(el[prop]);
      el.removeAttribute(prop);
      el.hidden = true;
    }
    $("discard").hidden = true;
    report.textContent = "";
  }
  $("discard").onclick = clear;
  function display(t) {
    const { steps, stageMs, duration } = active;
    const { stage, seconds, fraction } = stageAt(t, stageMs, steps.length);
    $("phase").textContent =
      "● REC   " +
      (stage + 1) +
      " / " +
      steps.length +
      "   ·   " +
      steps[stage][0];
    $("move").textContent = steps[stage][1];
    $("countdown").textContent = seconds + "s";
    $("following").textContent =
      stage + 1 < steps.length
        ? "Next · " + steps[stage + 1][0]
        : "Last step · review follows";
    $("pace").style.transform = "scaleX(" + fraction + ")";
    const left = Math.ceil((duration - t) / 1000);
    $("timeLeft").textContent =
      Math.floor(left / 60) +
      ":" +
      String(left % 60).padStart(2, "0") +
      " left";
  }
  function finish(reason = "Finished early") {
    if (!active) return;
    const a = active;
    a.stopReason = reason;
    a.elapsed = Math.min(a.duration, Math.round(performance.now() - a.start));
    active = null;
    finishing = true;
    clearInterval(a.timer);
    cue.hidden = true;
    report.textContent = "Preparing local review…";
    update();
    if (a.rec.state !== "inactive") a.rec.stop();
  }
  function begin(settings, profile) {
    if (active) return finish();
    if (!ready || finishing) return;
    clear();
    const full = guided();
    const steps = full
      ? planFrom(+first.value)
      : prompts.map((text, i) => ["Quick " + (i + 1), text]);
    const stageMs = full ? guidedMs : 4000;
    const duration = stageMs * steps.length;
    save.download = full ? "Shadowbox-Full-Trial.zip" : "Shadowbox-Combos.zip";
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 480;
    const ctx = canvas.getContext("2d", {
      willReadFrequently: true,
      alpha: false,
    });
    ctx.fillStyle = "#0b1527";
    ctx.fillRect(0, 0, 1280, 480);
    const chunks = [],
      rows = [];
    let stream, rec, session;
    try {
      stream = canvas.captureStream(30);
      rec = new MediaRecorder(stream, {
        mimeType: "video/webm",
        videoBitsPerSecond: 3500000,
      });
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onerror = () => {
        if (active === session) finish("Recorder error");
      };
      rec.onstop = async () => {
        if (active === session) finish("Recorder stopped unexpectedly");

        stream.getTracks().forEach((track) => track.stop());
        try {
          if (!rows.length || !chunks.length) {
            report.textContent = "No paired frames. Check camera and retry.";
            return;
          }
          const video = new Blob(chunks, { type: "video/webm" });
          const summary = summarize(rows);
          const stages = full
            ? reviewStages(rows, session.elapsed, steps)
            : undefined;
          const json = JSON.stringify(
            {
              version: 4,
              stopReason: session.stopReason,
              firstStep: full ? +first.value + 1 : 1,
              mode: full ? "guided" : "quick",
              duration,
              elapsed: session.elapsed,
              stageMs,
              settings,
              profile,
              prompts: steps.map((s) => s[1]),
              stages,
              summary,
              rows,
            },
            (_, v) =>
              typeof v === "number" ? Math.round(v * 100000) / 100000 : v,
          );
          const zip = await archive([
            ["comparison.webm", video],
            ["motion.json", new Blob([json])],
          ]);
          save.href = URL.createObjectURL(zip);
          save.hidden = false;
          review.src = URL.createObjectURL(video);
          review.hidden = false;
          $("discard").hidden = false;
          const worst = summary.worstTimeMs;
          report.textContent =
            summary.paired +
            " / " +
            rows.length +
            " frames with both wrists · " +
            summary.lost +
            " lost · " +
            summary.bridged +
            " estimated · " +
            summary.reacquiring +
            " reacquiring · " +
            summary.medianWorkerMs +
            " ms median worker." +
            (worst === null
              ? ""
              : " Review the largest wrist discrepancy at " +
                (worst / 1000).toFixed(1) +
                " s.") +
            " This comparison uses estimated landmarks.";
          if (session.stopReason !== "Complete")
            report.textContent += " Stopped · " + session.stopReason + ".";
          if (full) {
            const flagged = stages.filter((s) => s.flags.length);
            report.textContent +=
              " " +
              stages.filter((s) => s.complete).length +
              " of " +
              steps.length +
              " steps completed." +
              (flagged.length
                ? " Review steps " +
                  flagged.map((s) => s.step).join(", ") +
                  ". Flags compare detections with prompts."
                : "");
          }
        } catch (e) {
          report.textContent = "Could not build trial ZIP. " + e.message;
        } finally {
          finishing = false;
          update();
        }
      };
      rec.start(1000);
    } catch (e) {
      stream?.getTracks().forEach((track) => track.stop());
      report.textContent =
        "Recording unavailable. Use desktop Chrome or Edge. " + e.message;
      return;
    }
    const start = performance.now();
    session = active = {
      steps,
      duration,
      stageMs,
      start,
      ctx,
      rows,
      rec,
      timer: setInterval(() => {
        const t = performance.now() - start;
        if (t >= duration) {
          finish("Complete");
          return;
        }
        display(t);
      }, 100),
    };
    cue.hidden = false;
    display(0);
    report.textContent = "Recording camera and boxer locally · no audio";
    update();
  }
  function pair(packet, pose, input, ring, ms, opt) {
    if (!active || packet.t < active.start || packet.t !== input.time) return;
    const { start, ctx, rows, stageMs, steps, duration } = active,
      t = Math.round(packet.t - start);
    if (t >= duration) return;
    const { stage, seconds } = stageAt(t, stageMs, steps.length);
    const status = pose?.tracking ?? "Lost";
    const gap =
      ["Estimated", "Reacquiring"].includes(status)
        ? [null, null]
        : compare(packet.p, pose?.q, opt.aspect, opt.conf);
    rows.push({
      t,
      stage,
      ms: Math.round(ms),
      presented: Math.round(performance.now() - start),
      status,
      renderer: ring.id === "ring" ? "3D" : "2D",
      gap,
      action: pose?.action,
      strike: pose?.strike,
      cue: packet.cue,
      closeSide: pose?.closeSide,
      guard: pose?.guardLabel,
      covered: pose?.covered,
      dodge: pose?.dodge,
      recovered: pose?.recovered,
      estimated: pose?.estimated,
      gloveSpeed: pose?.gloveSpeed,
      p: packet.p,
      w: packet.w,
      h: packet.h,
      handAge: packet.handAge,
      q: pose?.q,
      box: packet.box,
    });
    ctx.fillStyle = "#091222";
    ctx.fillRect(0, 0, 1280, 480);
    function fit(source, x, flip) {
      const scale = Math.min(640 / source.width, 380 / source.height);
      ctx.save();
      ctx.translate(x + 320, 240);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(
        source,
        (-source.width * scale) / 2,
        (-source.height * scale) / 2,
        source.width * scale,
        source.height * scale,
      );
      ctx.restore();
    }
    fit(input, 0, true);
    fit(ring, 640, ring.style.transform === "scaleX(-1)");
    ctx.font = "bold 21px monospace";
    ctx.fillStyle = "#52f4cf";
    ctx.fillText(
      "CAMERA   /   " + (t / 1000).toFixed(2) + " s   ·   " + steps[stage][0],
      22,
      32,
      610,
    );
    ctx.fillText(
      "BOXER   /   " + status + "   " + Math.round(ms) + " ms",
      660,
      32,
    );
    ctx.fillStyle = "white";
    ctx.font = "bold 19px Arial";
    ctx.fillText(
      stage +
        1 +
        "/" +
        steps.length +
        "   " +
        seconds +
        "s   " +
        steps[stage][1],
      22,
      464,
      610,
    );
    const label =
      pose?.dodge && pose.guardLabel && !pose.strike
        ? pose.dodge + " + " + pose.guardLabel
        : pose?.action;
    ctx.fillText(label ?? "No pose", 660, 464);
  }
  update();
  return {
    pair,
    finish,
    begin,
    get recording() {
      return !!active;
    },
    enable(value) {
      ready = value;
      update();
    },
  };
}
