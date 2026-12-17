# Full trial 2 • Movement review

All 2,882 samples over three minutes were replayed. The table compares the original recording with the updated motion mapper. The two error columns measure average shoulder-relative wrist versus glove position in the camera plane, scaled to a 42 cm avatar shoulder span. Lower is better. These are avatar centimeters, not physical measurements. The calculation includes low-confidence and edge frames. A glove center can sit above a wrist, and the avatar cannot reach every projected point.

The video and recorded landmarks guided 61 strike annotations. The original had 52 events. Updated replay matched all 61 in hand order. Absolute differences between event time and the estimated punch peak had a median of 55 ms and a maximum of 121 ms. A trigger can precede full extension. This does not measure camera-to-screen latency. The original worker took 57 ms at the median, with about 16 pose samples per second.

| Seconds | Instruction | Before | After | Observations |
|---|---|---:|---:|---|
| 0–5 | Baseline | 12.57 | 12.52 | Opening lean can corrupt neutral. Wait for settled shoulders. Resting arms still approach the image boundary. |
| 5–10 | Guard | 5.96 | 4.52 | Reduced upward glove offset while keeping the two-hand guard. |
| 10–15 | Left arm | 4.26 | 2.59 | Left arm opens outward without a punch. |
| 15–20 | Right arm | 4.01 | 2.46 | Right lift stays separate from the opposite cover. |
| 20–25 | Slow left | 3.04 | 1.82 | Both hands went forward together. Both gloves reach without scoring a pair of strikes. |
| 25–30 | Slow right | 1.55 | 1.07 | Both arms stayed forward lower down. Depth is estimated. |
| 30–35 | Left jabs | 0.64 | 0.44 | The first short jab was missed. All four now register. |
| 35–40 | Right straights | 0.74 | 0.50 | All four right straights register with faster wrist response. |
| 40–45 | Left double | 0.74 | 0.49 | Four events became six. The short first strokes of two pairs were missing. |
| 45–50 | Right double | 0.95 | 0.70 | Five events became six. The final pair now separates. |
| 50–55 | Hooks | 0.83 | 0.56 | Four alternating hooks, including the right hook just after 55 seconds. |
| 55–60 | Uppercuts | 1.53 | 1.00 | All four upward strokes now score as uppercuts. The last one landed near 60 seconds. |
| 60–65 | Low targets | 1.04 | 0.94 | Four events became six. A shallow dip no longer suppresses the right body shot. |
| 65–70 | Feints | 1.13 | 0.80 | One pronounced right follow-through scored. Smaller movements stayed unscored. |
| 70–75 | High block | 1.14 | 0.85 | The guard changes from vertical to elbows out. Glove height tracks that change. |
| 75–80 | Block release | 2.68 | 1.64 | Checked return to guard and the subsequent lowering of both hands. |
| 80–85 | Low block | 0.12 | 0.09 | Both gloves stay below shoulder level. |
| 85–90 | One hand | 1.93 | 1.16 | The left cover is sustained. The right cover carries into the next interval. |
| 90–95 | Overlap | 3.52 | 2.11 | Checked the right cover and crossed wrists, including a lower cross. |
| 95–100 | Lost hands | 6.33 | 5.76 | Hands lower and return twice. Confidence drops near the lower edge. |
| 100–105 | Left edge | 3.98 | 3.25 | Left arm reaches toward the edge without scoring. |
| 105–110 | Right edge | 3.40 | 3.14 | Right arm reaches toward the edge without scoring. Exact off-screen motion remains unknown. |
| 110–115 | Head turns | 0.31 | 0.27 | Turning in place did not trigger a dodge during the center check. |
| 115–120 | Slips | 0.34 | 0.29 | Shallow lateral dips are less likely to turn into weave labels. |
| 120–125 | Ducks | 0.92 | 0.66 | Two deep drops and recoveries were visible. |
| 125–130 | Guarded slips | 3.71 | 2.24 | Both lateral directions tracked while the gloves stayed raised. |
| 130–135 | Guarded duck | 4.44 | 2.76 | Checked both dips with the hands together. |
| 135–140 | Roll | 4.37 | 2.76 | The two deep changes of direction registered as weaves. |
| 140–145 | Fast straights | 2.01 | 1.36 | Four alternating straights registered. |
| 145–150 | Reverse combo | 0.91 | 0.69 | Four alternating strikes. Some arcs were overhead, so only hand order, reach and timing were scored. |
| 150–155 | Mixed combo | 0.94 | 0.76 | Three alternating strikes starting left. Exact type is ambiguous. |
| 155–160 | Counter | 0.73 | 0.62 | Right counter recovered. Left event moved from 158.557 to 158.310 seconds. |
| 160–165 | Block to jab | 2.33 | 1.66 | Two left strikes then a right after the guard. The largest original disagreement was at 162.761 seconds. |
| 165–170 | Freestyle | 2.77 | 2.04 | Hands came together near 167 seconds. The block was excluded from the strike count. |
| 170–175 | Recovery | 3.76 | 2.27 | Two final arcs carried past 170 seconds, then a held guard. |
| 175–180 | Finish | 10.21 | 9.73 | Gloves lower to rest. The bottom-edge and arm-length limits leave visible residual error. |

## Reproducing the checks

Run `node tools/distance-replay.mjs path/to/motion.json --standing` on the extracted second distant recording. Omit the flag for the earlier distant take. The 21 groups vary timing, smoothing and landmark noise 100 times. The event checks require hand order, reach and timing within 180 ms. Singles, doubles, hooks, uppercuts and fast straights also require the annotated punch type. Pose checks require the expected state or position on at least half the frames in selected windows. The 61 timing labels were estimated with the same video and landmark traces used to tune the mapper. These checks measure regression stability on this take. They cannot certify live accuracy on new video.

Mean projected velocity error on 5,721 consecutive confident wrist pairs fell from 0.256 to 0.202 shoulder widths per second. This compares the change in each glove's position relative to its shoulder with the corresponding camera wrist motion. The model still estimates depth and cannot resolve every motion between frames.
