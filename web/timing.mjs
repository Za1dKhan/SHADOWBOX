// One pose request in flight. Slow results must not rewind the displayed combo.
export const maxPoseAge = 160;
export function freshPose(t, now, last, resumed) {
  return t > last && t >= resumed && now >= t && now - t <= maxPoseAge;
}

// Preserve detail across slow frames so a distant fist stays the same
// size in model input pixels throughout a combination.
export function captureWidth(full, available) {
  return Math.min(full ? 960 : 640, available);
}
