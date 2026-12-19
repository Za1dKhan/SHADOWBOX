// The script describes requests, never ground truth. Keep it out of motion detection.
export const routine = [
  ["Baseline", "Sit centered with hands down. Hold still."],
  ["Guard", "Raise both fists to your cheeks. Hold."],
  ["Left arm", "Trace a slow circle. Keep right still."],
  ["Right arm", "Trace a slow circle. Keep left still."],
  ["Slow left", "Reach toward the lens. Hold, then return.", "L"],
  ["Slow right", "Reach toward the lens. Hold, then return.", "R"],
  ["Left jabs", "Two quick lefts at the lens. Reset each time.", "LL"],
  ["Right straights", "Two quick rights at the lens. Reset each time.", "RR"],
  ["Left double", "Left, left fast. Pause. Repeat.", "LLLL"],
  ["Right double", "Right, right fast. Pause. Repeat.", "RRRR"],
  ["Hooks", "Left hook, reset. Right hook, reset.", "LR"],
  ["Uppercuts", "Left uppercut, reset. Right uppercut.", "LR"],
  ["Low targets", "Punch low left, then low right. Reset.", "LR"],
  ["Feints", "Fake a left, then a right. Stop short."],
  ["High block", "Touch fists in front of your face. Hold."],
  ["Block release", "Open to cheeks, close, then lower both."],
  ["Low block", "Cover your ribs. Hold with elbows tucked."],
  ["One hand", "Cover left cheek only, then right only."],
  ["Overlap", "Cross wrists, uncross. Reverse and repeat."],
  ["Lost hands", "Lower both out of view. Return to guard."],
  ["Left edge", "Reach left out of frame. Return slowly."],
  ["Right edge", "Reach right out of frame. Return slowly."],
  ["Head turns", "Look left, then right. Keep chest still."],
  ["Slips", "Slip left, center, right, center."],
  ["Ducks", "Duck twice. Sit upright between dips."],
  ["Guarded slips", "Keep fists together. Slip left, then right."],
  ["Guarded duck", "Hold a tight block. Duck and rise twice."],
  ["Roll", "Roll under to the left, then to the right."],
  ["Fast straights", "Left, right, left, right. Hold guard.", "LRLR"],
  ["Reverse combo", "Right, left, right, left. Hold guard.", "RLRL"],
  ["Mixed combo", "Left jab, right hook, left uppercut.", "LRL"],
  ["Counter", "Slip left, punch right. Slip right, punch left.", "RL"],
  ["Block to jab", "Block, jab left, block, punch right.", "LR"],
  ["Freestyle", "Mix punches, blocks and dodges freely.", null],
  ["Recovery", "Hold both fists together. Stay still."],
  ["Finish", "Lower both hands. Sit centered and still."],
];
export const stageMs = 5000;
export function stageAt(t, ms, count) {
  const stage = Math.max(0, Math.min(count - 1, Math.floor(t / ms)));
  const remaining = Math.max(0, (stage + 1) * ms - t);
  return {
    stage,
    seconds: Math.ceil(remaining / 1000),
    fraction: Math.min(1, remaining / ms),
  };
}

export function planFrom(first) {
  if (!Number.isInteger(first) || first < 0 || first >= routine.length)
    throw new RangeError("Invalid starting step");
  return first ? [routine[0], ...routine.slice(first)] : routine;
}
export function reviewStages(rows, elapsed, plan = routine) {
  return plan
    .map(([name, prompt, requested = ""], stage) => {
      const startMs = stage * stageMs;
      const frames = rows.filter((r) => r.stage === stage);
      const strikes = frames
        .filter((r) => r.strike)
        .map((r) => ({ t: r.t, move: r.strike }));
      const detected = strikes.map((s) => s.move[0]).join("");
      const flags = [];
      const lost = frames.filter((r) => r.status === "Lost").length;
      const reacquiring = frames.filter((r) => r.status === "Reacquiring").length;
      const complete = elapsed >= startMs + stageMs;
      if (complete && !frames.length) flags.push("no frames");
      if (lost) flags.push("tracking lost");
      if (reacquiring) flags.push("player reacquisition");
      if (
        complete &&
        frames.length &&
        requested !== null &&
        detected !== requested
      )
        flags.push("check strike sequence");
      return {
        stage,
        step: routine.indexOf(plan[stage]) + 1,
        name,
        prompt,
        startMs,
        complete,
        requested,
        detected,
        strikes,
        frames: frames.length,
        lost,
        reacquiring,
        guardFrames: frames.filter((r) => r.guard).length,
        dodgeFrames: frames.filter((r) => r.dodge).length,
        estimatedFrames: [0, 1].map(
          (j) => frames.filter((r) => r.estimated?.[j]).length,
        ),
        flags,
      };
    })
    .filter((s) => s.startMs < elapsed || s.frames);
}
