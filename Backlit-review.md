# Three-minute backlit trial review

The video and motion log were reviewed together. Each row covers five seconds. The sequences are detected events in that interval, L for left and R for right. Guard counts are frames with any guard label. Step is the 95th percentile of shoulder-center-relative 3D glove movement per sample in avatar centimeters across both hands. A smaller step is useful during a hold but may be undesirable during a punch. Values compare the recorded boxer with replay of the same camera landmarks through the update.

| Seconds | Cue | Events old → new | Guard frames old → new | Step old → new | Observation |
|---|---|---|---|---|---|
| 0–5 | Baseline | – → – | 0 → 4 | 7.9 → 7.8 | Step back and settle. No strike. |
| 5–10 | Guard | – → – | 59 → 59 | 9.7 → 9.6 | Hands rise to guard. No strike. |
| 10–15 | Left arm | – → – | 81 → 81 | 13.9 → 13.9 | Left circle with opposite hand up. |
| 15–20 | Right arm | – → – | 80 → 80 | 15.3 → 15.3 | Right circle with opposite hand up. |
| 20–25 | Slow left | – → – | 36 → 36 | 17.6 → 17.1 | Both arms reach forward around 21.6. Held reach, not an isolated jab. |
| 25–30 | Slow right | – → – | 45 → 57 | 21.5 → 21.3 | Both forward again around 26.6. Held reach. |
| 30–35 | Left jabs | LLLLL → LLLL | 3 → 51 | 24.9 → 19.0 | Removed extra event during retraction at 33.442. |
| 35–40 | Right straights | RRRR → RRRR | 2 → 37 | 26.3 → 25.7 | Four right straights retained. |
| 40–45 | Left double | LLL → LLLL | 8 → 52 | 17.8 → 18.9 | Recovered the first strike of the second pair around 43.23. |
| 45–50 | Right double | RRR → RRRR | 8 → 46 | 19.0 → 27.4 | Recovered the short right around 47.02. |
| 50–55 | Hooks | LRLR → LRLR | 28 → 50 | 26.5 → 26.4 | Four alternating hooks retained. |
| 55–60 | Uppercuts | LLR → LRLR | 59 → 60 | 33.4 → 32.9 | Recovered the right rising punch at 57.35. |
| 60–65 | Low targets | LLL → LRLRL | 44 → 55 | 17.9 → 26.6 | Recovered the right side of alternating low shots. Last right crosses into next cue. |
| 65–70 | Feints | LRR → RLRR | 53 → 61 | 22.2 → 24.7 | First right at 65.215 belongs to low targets. Three later follow-throughs counted. Intent ambiguous. |
| 70–75 | High block | R → – | 74 → 77 | 17.5 → 10.6 | Elbows flare while closing. Removed false right at 71.111. |
| 75–80 | Block release | – → – | 66 → 66 | 11.3 → 11.0 | Close twice then separate. Less glove drift during the first hold. |
| 80–85 | Low block | – → – | 15 → 57 | 1.9 → 2.3 | Sustained low block around 82–85. More frames recognized. |
| 85–90 | One hand | – → – | 52 → 65 | 15.0 → 15.1 | Left then right cover without firing. |
| 90–95 | Overlap | – → – | 34 → 35 | 36.9 → 29.3 | Crossing around 91 and 93. Still a large change when wrists cross. |
| 95–100 | Lost hands | – → – | 21 → 22 | 21.9 → 21.9 | Lower and raise twice. Hidden wrists remain estimates. |
| 100–105 | Left edge | – → – | 38 → 39 | 13.8 → 13.8 | Left reaches edge. No new strike. |
| 105–110 | Right edge | – → – | 78 → 78 | 10.9 → 10.9 | Right reaches edge. Direction beyond frame is uncertain. |
| 110–115 | Head turns | – → – | 57 → 57 | 1.1 → 1.2 | Head turns without a punch. |
| 115–120 | Slips | – → – | 60 → 62 | 4.7 → 3.3 | Shoulder order briefly reversed around 117.75. Short hold prevents the arms swapping. |
| 120–125 | Ducks | – → – | 79 → 79 | 1.9 → 2.2 | Two dips retained. |
| 125–130 | Guarded slips | – → – | 75 → 78 | 15.6 → 14.4 | Both directions. Gloves stay closer to the face during lateral movement. |
| 130–135 | Guarded duck | – → – | 76 → 80 | 27.8 → 5.7 | Two dips. Reduced left glove collapse. |
| 135–140 | Roll | – → – | 79 → 79 | 17.1 → 7.4 | Both weave directions. Less glove jumping. |
| 140–145 | Fast straights | LRLR → LRLR | 56 → 58 | 25.0 → 26.4 | Four alternating strikes. Final right now classified straight. |
| 145–150 | Reverse combo | RLRL → RLRL | 53 → 55 | 22.6 → 21.8 | Four in reverse order. |
| 150–155 | Mixed combo | LRL → LRL | 55 → 58 | 23.1 → 23.2 | Three strikes, ending in a rising left. |
| 155–160 | Counter | RLR → RLR | 54 → 56 | 25.3 → 25.3 | Right, left, right after defensive movements. |
| 160–165 | Block to jab | LLLR → LLLR | 58 → 58 | 14.6 → 16.5 | Three left events and a right. Last two have an arc. Side only scored. |
| 165–170 | Freestyle | RLRLRLRLR → RLRLRLRLR | 41 → 43 | 38.4 → 38.1 | Nine alternating events starting on the right. |
| 170–175 | Recovery | – → – | 55 → 74 | 5.3 → 5.3 | Gloves stay raised through the hold. |
| 175–180 | Finish | – → – | 14 → 17 | 4.8 → 5.1 | Arms return down. No strike. |

## What the scores mean

Run `node tools/distance-replay.mjs motion.json --fourth` locally with the extracted log. The 22 groups use 100 variations of timing, smoothing and landmark noise each. All passed at least 98 times with the default seed. Two doubles runs missed a right and two freestyle runs gained an extra right. Pose checks require at least half of the samples in each selected window. Strike checks use order, side, reach and a 180 ms allowance around estimated peaks. Only groups with coded strike types also require classification. The tracker receives no stage names or expected times.

On the unperturbed take, 54 of 60 annotated events plus two extra events became 60 of 60 with no extras. Median absolute timing difference was about 65 ms, maximum 138 ms. Recognition often precedes maximum extension. This does not measure camera-to-display latency or independent accuracy on new footage.

Across 3,214 available hand observations under 145 ms old, average projected distance from middle knuckle to nearest glove fell from 11.47 to 10.32 avatar cm, and from 16.67 to 8.59 during 125–141 s. This uses shoulder-centered coordinates, scaling shoulder width to 42 cm. Nearest glove can hide side errors and hand estimates share the camera input. Meanwhile the replay tool's mean velocity error relative to individual pose wrists rose from 0.195 to 0.336 shoulder widths/s. Stabilizing the fists above noisy wrists sacrifices some wrist agreement, particularly at guard transitions. Fast, crossed or obscured hands and bright backlighting remain limitations. No model weights were retrained.

