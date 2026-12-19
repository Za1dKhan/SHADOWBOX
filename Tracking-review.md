# Full trial 6 — accuracy before speed

The full three-minute camera/boxer comparison and motion telemetry were inspected across all 36 five-second stages. The recording contains 3,494 pose requests. The camera was configured for 1920×1080, the Full pose model, seated/upper-body mode, and hand tracking. Median sample spacing was 50 ms (about 20 CV updates/s), median worker time was 47 ms (95th percentile 63 ms), and median captured-packet-to-presented time was 49 ms (95th percentile 66 ms). These are recording telemetry, not an independent measurement from physical movement to displayed pixels.

## Most important failures and changes

- **Player identity / high block (71.38–76.09 s).** The pose model first placed the face on the forearms and then tracked a bystander entering the side of the camera view. The original replay produced 53 erroneous dodge frames and 24 missing poses in the 71.18–76.4 s comparison. A distant-player continuity gate now rejects unrelated or collapsed skeletons, keeps the last reliable pose visibly marked as reacquiring, and clears stale strike history on return. The revised replay has zero erroneous dodge frames and three missing poses in that interval. 88 of 91 packets retain high guard; held estimates are not new observations. The live capture path temporarily crops around the last accepted subject to help reacquire them, then restores the regular view. The crop's effect on live detection still requires a camera test.
- **Short lens-directed jabs (31.16 s, 143.11 s, 143.96 s).** A rising elbow can be more trustworthy than world-space wrist depth during foreshortening. Use one-arm acceleration, elbow separation, extension and direction, and only promote ambiguous depth pulses during a confirmed exchange. Avoid mistaking a stationary pair of gloves for punches.
- **Reverse sequence (147.88–149.11 s).** Two central punches were missed in the previous implementation. Updated sequence is right-left-right-left; detections occur at 147.82, 148.20, 148.74 and 149.06 s. This includes a cross whose estimated world depth collapsed despite a clear camera-visible extension.
- **Mixed combination (151.43–155.03 s).** Distinguish a wide inward arm sweep from a straight or a bent uppercut. Recover the first left uppercut at 152.13 s using the rapid waist-to-face wrist rise after the right hook. All three observed left-straight/right-hook/left-uppercut repetitions now score in the deterministic replay.
- **One-hand defense (86.16 s).** The left straight was a false strike while the fist was held beside the cheek. Require fresh outward motion rather than scoring an old elbow rise after the wrist stops. Slower vertical lifts with decreasing depth remain a cheek cover.
- **Freestyle (166–170 s).** A duck used to suppress punches even when the other arm was tucked and the punching arm clearly moved. Separate torso motion from individual arm events, requiring credible fresh extension or an inward hook sweep. Recover six additional distinct strikes during the freestyle segment. Retain measured position and strengthen visual response to short, uncertain pulses without issuing a strike based on uncertain position alone.
- **Guard transitions.** Reduce the entry time constant from 85 ms to 48 ms and release from 56 ms to 36 ms only for the far-camera guard correction. Preserve the Full pose model, camera input width, and safety checks for old frames. This is response tuning, not a measured increase in live camera FPS.

## Stage-by-stage assessment

| Seconds | Cue | Finding |
|---|---|---|
| 0–5 | Baseline | Steps into view and settles. No phantom strike. |
| 5–10 | Guard | Both fists raised and held. |
| 10–15 | Left arm | Independent slow circles; opposite hand stays in guard. |
| 15–20 | Right arm | Independent right circles; no punch event. |
| 20–25 | Slow left | Slow overhead and forward reaches; movement differs from the prompt. No new strike forced. |
| 25–30 | Slow right | Overhead/forward motion and self-occlusion; a few collapsed observations rejected. |
| 30–35 | Left jabs | Five pronounced pulses; first scores at 31.16 s rather than on return at 31.21 s. Smaller partial probes remain uncertain. |
| 35–40 | Right straights | Repeated right extensions; early 35.00 left belongs to preceding action. |
| 40–45 | Left double | Four clear events retained. Some small probes may not score. |
| 45–50 | Right double | Three pronounced events retained; weak intervening pulses remain ambiguous. |
| 50–55 | Hooks | First left sweep reclassified as hook. Four reviewed hooks retained. |
| 55–60 | Uppercuts | Alternating rising fists; action crosses cue boundary. |
| 60–65 | Low targets | Five low strikes and prior uppercut continuation retained. |
| 65–70 | Feints | Pronounced follow-throughs scored; intent of shorter fakes cannot be inferred from pixels alone. |
| 70–75 | High block | Bystander and collapsed-face error rejected; block held visibly. |
| 75–80 | Block release | Reacquire original player; release follows measured pose when reliable. |
| 80–85 | Low block | Held low cover retained. |
| 85–90 | One hand | Removed false left straight; both individual cheek covers checked. |
| 90–95 | Overlap | Crossed-arm guard preserved; exact hidden wrist geometry uncertain. |
| 95–100 | Lost hands | Lower and return; no strike forced during missing observations. |
| 100–105 | Left edge | Lateral reach retained. Out-of-view geometry remains estimated. |
| 105–110 | Right edge | Opposite lateral reach retained. |
| 110–115 | Head turns | No false strike or dodge in the reviewed still window. |
| 115–120 | Slips | Torso lateral motion observed; no strikes. |
| 120–125 | Ducks | Vertical body movement observed; no strikes. |
| 125–130 | Guarded slips | Guard with lateral movement retained. |
| 130–135 | Guarded duck | Tight block with vertical movement retained. |
| 135–140 | Roll | Guard with rolling motion; no phantom strike. |
| 140–145 | Fast straights | Two previously missed left jabs recovered in alternate exchange. |
| 145–150 | Reverse combo | Two formerly missed central punches recovered. |
| 150–155 | Mixed combo | First right hook and following left uppercut repaired. |
| 155–160 | Counter | Reviewed right-left-right counter sequence retained. |
| 160–165 | Block to jab | Left, left hook, and right movement retained. Actual repetitions differ from prompt. |
| 165–170 | Freestyle | Additional uppercut and ducking strikes restored. |
| 170–175 | Recovery | Guard reacquired; no strike after the last combination. |
| 175–180 | Finish | Lowered hands; no extra event. |

## Verification and limits

The unit tests check pose geometry, overlap, guards, timing and player reacquisition. The nine recording replays operate on previously captured landmarks, with 100 variants per labeled scenario per seed that perturb frame times, motion rate, XY landmarks, and smoothing. They verify event order, event timing within 180 ms, strike reach and selected defensive pose windows. Review labels come from the video and telemetry, not simply the instructed sequence. The tests do not feed prompts into the tracking code. The original video and raw landmarks are not included in GitHub. New labels omit ambiguous intervals rather than asserting unreliable ground truth.

In the ninth recording, the masked mean image-plane velocity residual against measured landmarks over 6,375 valid samples is 0.2324 before and 0.2356 after shoulder widths/s. The fast-straight segment improves from 0.235 to 0.228, and reverse combo from 0.076 to 0.071. Across the whole trial this simple residual is slightly higher, partly because the boxer now performs movements it had omitted. This metric is not true physical velocity accuracy, and cannot validate lens-axis distance. The replays cannot establish a live camera-to-screen latency improvement or 100% tracking of occluded and out-of-frame hands. No model weights were retrained; changes are in landmark interpretation, subject tracking, animation response, and test coverage.

### Results

| Validation | Result |
|---|---:|
| Unit tests | 106/106 |
| Prior version on the latest trial's reviewed scenarios, two seeds | 1,581/3,000 |
| Revised version on those same scenarios | 2,998/3,000 |
| Nine recordings, seed 367 | 13,893/13,900 |
| Nine recordings, seed 9183 | 13,897/13,900 |
| Lowest pass count for any labeled scenario, either seed | 97/100 |

These are strict scenario pass counts (entire sequence, timing, reach and/or pose window), not percentages of real human motion reproduced. Trial telemetry now explicitly counts reacquiring frames and excludes their unmeasured wrist gaps from the discrepancy statistic. They are still preserved in the local video and estimation logs for inspection.
