# Alternating combinations trial

Each row covers five seconds. The event columns show the recorded tracker and revised replay. L and R indicate side. Error is the mean difference between glove and pose-wrist velocity vectors in the image plane, relative to each shoulder, in shoulder widths per second. Lower is closer to the wrist estimate. Occlusions, fist-to-wrist offset and intentional guard stabilization can affect this measure. It does not measure display latency.

| Seconds | Cue | Original | Revised | Velocity error before → after | Finding |
|---|---|---|---|---|---|
| 0–5 | Baseline | – | – | 0.425 → 0.425 | Stepped back into view. No strike. |
| 5–10 | Guard | – | – | 0.061 → 0.061 | Raised both hands. High guard identified. |
| 10–15 | Left arm | – | – | 0.080 → 0.080 | Left arm circle with opposite hand up. |
| 15–20 | Right arm | – | – | 0.113 → 0.113 | Right arm raised and rotated. No extra punch. |
| 20–25 | Slow left | – | – | 0.183 → 0.183 | Slow extension treated as a hold. |
| 25–30 | Slow right | – | – | 0.060 → 0.060 | Return and opposite extension. Depth uncertain along camera axis. |
| 30–35 | Left jabs | LLLLLL | LLLLLL | 0.053 → 0.053 | Six left straights retained. |
| 35–40 | Right straights | RRRRR | RRRRRR | 0.063 → 0.046 | Short opening right restored at 35.55 s. |
| 40–45 | Left double | LLLL | LLLL | 0.191 → 0.163 | Both left pairs retained. |
| 45–50 | Right double | RRRRR | RRRRRR | 0.101 → 0.079 | Third pair restored at 49.06 s. Second event of first pair now straight. |
| 50–55 | Hooks | LRLR | LRLR | 0.100 → 0.083 | Four alternating hooks retained. |
| 55–60 | Uppercuts | LRR | LRLR | 0.417 → 0.403 | Recovered bent left at 58.01 s. |
| 60–65 | Low targets | LRLL | LRLRLR | 0.162 → 0.233 | Two right follow-ups restored between left shots. |
| 65–70 | Feints | LRLR | LRLR | 0.182 → 0.155 | Four pronounced follow-throughs. Intent of smaller probes uncertain. |
| 70–75 | High block | – | – | 0.480 → 0.480 | No punches on a two-hand block. |
| 75–80 | Block release | – | – | 0.469 → 0.512 | Release and close without scoring. |
| 80–85 | Low block | – | – | 0.063 → 0.063 | Low guard sustained. |
| 85–90 | One hand | L | – | 0.064 → 0.049 | Removed false left straight on cheek cover. |
| 90–95 | Overlap | – | – | 0.140 → 0.136 | Crossed guard recorded. Hidden fingertips remain uncertain. |
| 95–100 | Lost hands | – | – | 0.449 → 0.458 | Hands drop and return. No strike. |
| 100–105 | Left edge | L | – | 0.517 → 0.515 | Removed false event at 100.70 s while lowering both arms. |
| 105–110 | Right edge | – | – | 0.472 → 0.471 | Reach to opposite edge. Extrapolation outside the image remains uncertain. |
| 110–115 | Head turns | – | – | 0.314 → 0.314 | Head turns without a strike or duck label. |
| 115–120 | Slips | – | – | 0.188 → 0.188 | Both lateral directions recorded. Dips can also trigger weave labels. |
| 120–125 | Ducks | – | – | 0.200 → 0.200 | Duck motion recorded. |
| 125–130 | Guarded slips | – | – | 1.406 → 1.491 | Both lateral directions with guard. Labels vary as head height changes. |
| 130–135 | Guarded duck | – | – | 0.600 → 0.625 | Preserve both gloves as wrists spread during dips. |
| 135–140 | Roll | – | – | 1.048 → 1.054 | Both weave directions recorded with guard. |
| 140–145 | Fast straights | LRLR | LRLR | 0.442 → 0.432 | Two left-right pairs retained. |
| 145–150 | Reverse combo | RLRRLRL | RLRLRLRL | 0.272 → 0.241 | Restored fourth strike in first set at 146.51 s. |
| 150–155 | Mixed combo | LRLLRL | LRLLRL | 0.579 → 0.545 | Second right arc now a hook. Both combinations classified straight, hook, uppercut. |
| 155–160 | Counter | LRL | RLRL | 0.562 → 0.562 | Recovered wide right at 156.58 s. Last left extends across cue boundary. |
| 160–165 | Block to jab | LLR | LLR | 0.385 → 0.364 | Two left strikes and a right. Joined lift around 163.23 s treated as defense. |
| 165–170 | Freestyle | LRLRLRR | LRLRLRLR | 0.589 → 0.559 | Recovered wide left at 169.01 s. Overlapping arms near 167 s make timing approximate. |
| 170–175 | Recovery | – | – | 0.418 → 0.418 | Hands lowered. No extra strike. |
| 175–180 | Finish | – | – | 0.334 → 0.334 | Relaxed finish. No extra strike. |

## Replay method

Run `node tools/distance-replay.mjs motion.json --alternating` with the extracted log. The 17 groups use 100 variations each of sample timing, landmark coordinates and smoothing. Strike groups check sequence, reach, and timing within 180 ms of estimated extension peaks. Groups with coded types also check classification. Pose windows require half the samples to match. Counts reflect selected visible movements and are not independent measurements of every gesture. The original camera frames were not rerun through a newly trained model.

## Interpretation

The previous replay matched 65 of 73 marked extensions by side within the timing allowance, plus two extra strikes. The revision matched all 73 in order. Median absolute difference from the estimated peak was 45 ms and the largest was 174 ms. The median interval between tracking samples was 56 ms. A strike can be recognized before peak extension. These measurements cannot establish end-to-end camera latency.

From 131 to 134 seconds, both gloves stayed at least 5 avatar cm above their respective shoulders in 60 of 60 samples, up from 33. The 95th percentile glove step relative to the shoulder fell from 6.4 to 1.2 avatar cm. Holding the gloves up increases disagreement with some noisy wrist estimates. The velocity error rose slightly during guarded ducks and rolls. In the 140–170 second combo section it fell from 0.470 to 0.449 shoulder widths per second.
