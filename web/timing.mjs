// One pose request in flight. Slow results must not rewind the displayed combo.
export const maxPoseAge = 160;
export function freshPose(t, now, last, resumed) {
  return t > last && t >= resumed && now >= t && now - t <= maxPoseAge;
}

// Adapt bitmap cost with hysteresis. Keep the selected pose model.
export class CaptureSize {
  width = 960;
  slow = 0;
  fast = 0;
  sample(ms) {
    this.slow = ms > 48 ? this.slow + 1 : 0;
    this.fast = ms < 30 ? this.fast + 1 : 0;
    if (this.slow >= 4) {
      this.width = Math.max(640, this.width - 160);
      this.slow = 0;
    } else if (this.fast >= 45) {
      this.width = Math.min(960, this.width + 160);
      this.fast = 0;
    }
  }
}
