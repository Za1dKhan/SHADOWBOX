# SHADOWBOX • Motion Lab 01

An offline, single-person webcam prototype. This milestone ends at retargeting and motion labels. No matches, hitboxes or CPU opponents yet.

## Windows 11 quick start

1. Install 64-bit Python 3.12 with the Windows launcher if needed. Check with `py -3.12 --version`. Use Chrome or Edge with WebGL 2 and hardware acceleration.
2. Extract **all** files to a writable folder. Open the folder containing Play.cmd. Double-click Play.cmd or run `.\Play.cmd` from PowerShell. It calls Setup.cmd, creates a project-only .venv, checks bundled SHA-256 hashes and runs launch.py. No pip packages, model downloads, accounts or external server required. Debug.cmd starts with the rig overlay.
3. Keep the console open. If your default browser doesn't open the app, go to http://127.0.0.1:8765/ in Chrome or Edge. Do not double-click index.html. Try Simulate to check rendering without granting webcam permission.
4. Pick a camera and request a resolution. Press Start camera and allow video. After permission, named devices should be available. The actual frame size appears under the feed. Choosing another device or resolution restarts capture.
5. Face the camera with your face, shoulders, elbows and wrists visible. Leave space on both sides. Seated is on by default. Turn it off to track your legs. Follow the nine prompts. Use your own left and right. Hold each position for about 0.75 seconds and at least three valid samples. Use small, comfortable movements. Avoid contact with nearby objects. The silhouette is a guide. The colored labels measure landmark visibility.
6. After neutral capture you can finish early with neutral measurements if a pose is hard to detect. This substitutes default reach and lean thresholds. C repeats calibration. Preferences and summaries are saved in browser local storage for this origin. Profiles depend on camera ID, requested size and seated mode and pose model. Clear site data to erase them. Recalibrate after changing camera placement.
7. Press F1 or Pop out for the second window and put it beside the main view. Allow local pop-ups if prompted. P freezes the app, leaving the camera open. Escape releases the camera. Close both tabs and press Ctrl+C in the terminal to stop the server.

| Control | Function |
|---|---|
| 1 / 2 / 3 / 4 / 5 | Front mirror / side / rear / over shoulder / inspection |
| Drag and scroll | Orbit and zoom. Press 1 to restore mirrored orientation. |
| F2 | Virtual joint connections |
| V | Camera inset. Drag its bottom-right corner to resize. |
| Camera & motion | Change smoothing time, sensitivity, visibility threshold, legs, hand inference and camera mirroring. |

## Combos and defense

Sit centered and still for the first second when opening a saved seated profile or starting a trial. SHADOWBOX refreshes neutral head and shoulder positions in memory while preserving calibrated reach. Press **C** for a full calibration if the camera distance changes. The tracker combines head and shoulder travel for slips and ducks. Changing avatar gain leaves the camera thresholds unchanged.

Each arm can register a follow-up sooner after a visible return toward guard. Faster head, shoulder and glove motion receives less smoothing at the default setting. In seated mode with Hands enabled, consecutive knuckle detections stabilize both gloves relative to the chest. A confirmed cover can bridge a gap of up to 300 ms, or 440 ms with one raised hand still visible. During a slip the tracker can bridge up to 950 ms with image support. It can rebuild a tight guard from a raised fist and a nearby visible wrist, or a central wrist after both wrists disappear. Other guards use a 90 ms grace period. The covered field in motion.json marks frames using this stabilization. The trial records guard and dodge separately so you can review both during a guarded slip.

In seated mode a wrist that exits the camera image can continue for up to 150 ms from its last measured path and the visible elbow. A missing wrist alone cannot score a punch. The dashboard marks inferred motion with **est.** and the trial saves per-arm **estimated** flags and **gloveSpeed** in left/right order. Speed is shoulder-relative avatar units per second between tracking frames. Camera exposure, inference latency and missing frames limit timing accuracy.

### Straight punches toward the lens

In Seated mode a short, local history of 96×54 camera thumbnails helps detect a fist obscuring the wrist. The tracker checks for a rapidly changing smooth area, recent glove position, torso motion and which hand remains visible. A second image check measures where fine detail disappears. An ambiguous crossing can delay the decision until the next frame. The initial 180 ms estimate can extend to about half a second while the view stays obscured. A fresh matching palm and wrist can rearm a quick double jab. The tracker holds the last reliable shoulder orientation during a close-up and estimates the return to guard when the wrist stays hidden. The trial log includes the image change cue and closeSide (0 for left, 1 for right and -1 for no new close-up jab). Thumbnail history is discarded as capture proceeds. This estimate cannot measure true depth or guarantee detection during motion blur.

## Seated tracking update

Start with Seated, Full pose model and Hands checked. The new default smoothing time is 38 ms. Recalibrate in your chair, keeping your shoulders, elbows and wrists in view. Rest your hands above the desk during the first prompt. Complete all nine prompts to fit the reach of each arm. If the CV rate is low, try Lite by unchecking Full pose model. This restarts capture and uses a separate calibration profile. Hands can also be switched off to reduce CPU load.

The game uses the pretrained Full or Lite model. It fits a small local correction for each arm from the median guard and reach measurements. This scales depth beyond guard toward 90% of measured arm length at comfortable extension. A bounded gain and regularization limit overcorrection. Using the neutral shortcut skips this fit. No frames are stored or sent for training.

After calibration the seated crop uses shoulder width to give distant users more of the inference image. The feed stays full width. When landmarks disappear, the tracker returns to the wider frame. Cropping cannot recover detail absent from the camera image.

In web/tracking.mjs, the wrist assignment compares predicted paths and elbow distances. Fresh hand detections can refine wrist location when their match is unambiguous. During short overlaps the tracker may estimate a wrist position. Partial means a joint is missing, Overlap indicates a near-merged pair and Reassigned indicates a suspected swap. The dashboard skeleton shows the detector output so you can compare it with the corrected 3D rig. The percentage is mean visibility, not a motion accuracy score. Longer occlusions, blur and abrupt reversals can still cause identity errors. Fast changes get less smoothing, while small motions retain the chosen smoothing time.

In Seated mode a rapid elbow lift on one side helps detect a jab when depth is unreliable. A fresh, unambiguous hand detection can keep a glove raised when the pose model loses a wrist against clothing. Recovered hands alone cannot score a strike. The left glove is turquoise and the right glove is blue. Trial video shows the current action, and motion.json records individual strike events and which wrists were recovered.

## Seated tracking near the bottom of the frame

When a seated calibration puts the elbows below the image, the tracker uses optical motion, the other hand and recent wrist positions to resolve punches. Keep Hands enabled and stay centered during calibration. For better tracking, tilt the camera down enough to see your elbows and leave room for a duck. The webcam cannot measure a fully hidden limb. Near an image border the tracker can project a short segment from two recent wrist samples. A projection by itself cannot score a strike.

A slip with a head dip can display as a left or right weave. When pose detection drops, the rig can use the last shoulder line for up to 150 ms during motion or 450 ms in guard. If the face remains visible and the detector still places both shoulders confidently within 4% of the image boundary, the tracker can use the partial measurements for up to 750 ms. The status reads **ESTIMATED** during that interval. The recorder counts these frames separately as bridged and excludes them from the wrist discrepancy measurement. Long losses still require reacquisition. A raised block can resemble a guarded duck when it covers the face. Large feints can resemble punches.

## Record a guided motion trial

After calibration, select **Full · 36 moves** and click **Record 3 min trial**. You can preview the script before starting. Use your own left and right. Stay centered for the first five seconds, then follow the countdown and next-move preview. Aim toward the lens while staying well clear of the camera. Skip any uncomfortable step. Keep the camera, settings and tab fixed. The trial switches to mirror view.

The full trial includes solo arm motion, straight punches, doubles, hooks, uppercuts, feints, guards, overlapping wrists, exits from the frame, turns, slips, ducks, rolls, combinations and a freestyle interval. The **Quick · 40s** option keeps the original ten prompts.

To continue after an interruption, choose **Start at** in Full mode. A fresh five-second baseline precedes the selected exercise. Save each ZIP separately. In motion.json, stage is the zero-based index within this recording and step is the original exercise number starting at one. Version 4 records firstStep, stopReason and the renderer for each frame. If the 3D view fails during capture, a labeled 2D mirror shows the tracked joints while the app tries to recover. Closing the tab or a browser crash can still lose unsaved data.

Click **Finish early** or pause to stop. Review the side-by-side video and click **Save trial ZIP**. Discard clears the in-memory review only. A new trial replaces the previous unsaved review. The full recording saves as **Shadowbox-Full-Trial.zip**. Its motion.json includes a zero-based stages list with requested punch sides, actual detection times, guard and dodge frames, and tracking gaps. The prompts never affect the motion detector. A flagged step needs visual review because a person may skip a movement or finish it during the next step.

The ZIP contains comparison.webm (your face, camera surroundings and the rendered boxer, no audio) and motion.json (timestamped detector landmarks, settings, calibration measurements, rig coordinates and diagnostics). Share the ZIP privately only if comfortable. Keep trial files out of Git. You can share just motion.json for landmark analysis without images, but it cannot show what the detector missed.

During capture the same source snapshot feeds pose inference and the comparison canvas. The recording shows the resulting pose beside the matching input. It does not measure end-to-end display delay. The timer in the clip matches the capture time t in milliseconds in the log. After any brief guard estimate expires, frames with no tracking show the frozen boxer. Recording adds processing overhead, encoded video may skip frames, and the log covers processed responses only.

The review highlights the largest paired discrepancy between the detected 2D wrists and the rig wrists in the frontal plane. Both are centered at the shoulders and scaled by their shoulder span with the camera aspect and vertical direction corrected. This is a diagnostic for replay, not a percentage of accuracy. Perspective, smoothing, body proportions and unreliable detector output can all contribute. Inspect the actual video before attributing a mismatch to the model.

## First physical test

Start at 720p with default settings. Record the CV fps, draw fps and worker milliseconds after ten seconds. Repeat with Hands disabled. Measure again at 640×480. Worker time runs from starting the frame copy through receiving the pose result. It excludes sensor buffering, optional finger processing and display time. It cannot establish motion-to-screen latency. Use external high-frame-rate footage of your hand and the screen together to measure that.

* Lift only your left hand in mirror view. It should appear on screen left. Check the other hand. Rotate to side view for extension. In an unmirrored frontal inspection view your anatomical left appears on screen right.
* Draw a slow circle with each wrist. Check elbow stability in F2. Cross wrists, uncross, then cover one elbow. Watch for identity swaps. Move fully out of frame and return. The pose should freeze during loss and resume without a stale action.
* Test high and low guards, small sideways shifts, ducking, and separate forward, lateral and upward glove movements. Try a slow reach and a quicker one. Labels are game inputs. Strength has no effect.
* Report the step number if stuck, camera resolution, rates, and the first motion that looks wrong. A V-off screenshot of the rig and the numbers is enough to start debugging.

## Troubleshooting

- Permission denied or black camera feed — close other camera apps, enable Windows camera access for desktop apps, allow the site in the browser and retry. If the device disappeared, reload and select Default webcam.
- Stutter — switch off Hands first. Lower resolution, close the pop-out, shrink the window and check graphics acceleration. Increasing smoothing reduces jitter and adds delay. Try 25 ms for less lag or 80 ms for more stability.
- Missing arms — improve front lighting and step back. Lower visibility slightly if needed. A lower threshold can admit bad estimates. If the camera disconnects, reconnect and click Restart camera.
- Python not found — run `py -0p` to inspect installed interpreters. The fallback uses PATH Python 3.12 or newer. Only Python 3.12 was exercised during development. Re-extract into a fresh folder if the local environment or asset check fails.
- Port occupied — close a previous launcher before reopening. The server only listens on IPv4 loopback. The camera stays in your browser. Recording is opt-in and stays in the browser until you save a ZIP. No camera data is posted to a server.

## Engineering notes

Python serves static files. Three.js draws an original procedural boxer. Two browser workers run MediaPipe Tasks Vision locally and exchange timestamped ImageBitmaps and landmarks via postMessage. Each model has at most one frame in flight. Body inference uses frames up to 960 pixels wide in Full or 640 in Lite, preserving aspect ratio. Old hand results expire and poses older than 400 ms are discarded. The rendering loop can redraw the last pose independently.

This architecture keeps capture and rendering in one browser. Godot, Unity and Unreal have strong animation editors but require a separate engine installation and an integration layer for Python tracking. Panda3D keeps the client in Python with additional native packages. Here the Python standard library and bundled JS avoid that installation work. MediaPipe Pose supplies estimated depth and 33 landmarks including eyes and feet. MoveNet and common YOLO pose variants would need additional work for equivalent depth and finger detail. Hand Landmarker independently draws 21 points per detected hand. Gloves use the pose forearm and coarse palm direction. Individual fingers do not articulate inside the gloves.

1. **Coordinates.** If shoulders span 200 pixels, a 50-pixel movement is one quarter shoulder width. With a 0.42-unit shoulder reference, that shifts the chest 0.105 units. Image displacement moves the root because model world points are body-relative. Depth is inferred from one view and can be wrong. Apparent span serves as a distance proxy. Height and torso measurements are estimates, especially when cropped.
2. **Retargeting.** Subtract the shoulder midpoint, invert image down and depth signs, scale to the avatar, and add the moving chest. Shoulder and hip directions define the torso basis. The nose, ears and eyes orient the head. Missing legs use a planted stance. Feet use ankle positions and simplified boot alignment.
3. **Inverse kinematics.** Two 0.30-unit bones cannot reach a wrist 0.80 units away. Clamp the target just inside 0.60. For lengths l and r and reach d, the elbow projects x = (l² − r² + d²)/(2d) along the reach. Its sideways distance is sqrt(l² − x²). The measured elbow selects the bend direction. Knees use the same solver. Near straight limbs, noisy depth and severe occlusion can still cause flips or clipping.
4. **Rotations.** A quaternion stores a 3D rotation in four values. setFromUnitVectors rotates the model's upward axis onto an observed bone. Spherical interpolation softens pelvis rotation. Dot products inside angleTo give the elbow angle, close to 180° when straight.
5. **Smoothing.** Each update moves a fraction 1 − exp(−dt/τ) toward the measurement. When dt equals τ, about 63% of the gap closes. This keeps behavior consistent across frame rates.
6. **Classification.** A short history of wrist displacement relative to the chest separates forward, inward and rising movement. Minimum speed, travel and cooldown filter repeats. Posture uses hand height and calibrated body offsets. Movement labels never select a canned animation. The classifier is heuristic and needs real-user tuning.

## Files and checks

- web/app.mjs manages capture, calibration, preferences and scheduling. web/vision.js runs the two detector instances.
- web/cropped.mjs handles seated motion when the camera cuts off the elbows. web/motion.mjs handles measurements, filtering, IK and labels. web/render.mjs draws the articulated model and training room. web/dashboard.mjs draws the camera and analytics. web/demo.mjs generates synthetic landmarks.
- Run `py -3.12 verify.py` from the project root to check assets. Optional developer tests require Node 20+ for `node --test "tests/*.test.mjs"`. No npm install needed.
- Optional browser integration test with the server running in another terminal uses a separate environment. Run `py -3.12 -m venv .qa`, then `.\.qa\Scripts\python -m pip install playwright`, `.\.qa\Scripts\python -m playwright install chromium`, and `.\.qa\Scripts\python tests/browser.py`. It substitutes synthetic landmarks at the worker boundary. It does not measure model accuracy.
- Bundled dependencies in web/vendor include Three.js 0.170.0 (MIT, THREE-LICENSE.txt), MediaPipe Tasks Vision 0.10.22-rc.20250304 from jsDelivr and the Google MediaPipe float16 v1 pose_landmarker_lite, [pose_landmarker_full](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task) and hand_landmarker task bundles (Apache-2.0.txt). See [pose](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) and [hand](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) sources.

## Development observations

Simulation.png is a screenshot of the running synthetic demo. A separate Linux headless Chromium test looped a 960×640 still image through a virtual camera with the real models. One dashboard reading was 10 pose updates/s, 20 draws/s and 91 ms pose worker round trip with software WebGL. The still reached step 3, then correctly waited for raised hands. No fingers were detected on this distant subject. This is a diagnostic sample, not a benchmark for a physical Windows camera. Tracking and rendering targets remain unverified on target hardware.

### Distant upper-body tracking

With Seated enabled and a small shoulder span in the image, stand or sit back in your normal position and relax both arms for a second during the opening baseline. Keep both elbows visible. The tracker can correct the center once during the first 5.5 seconds if you leaned toward the record button. Punches use elbow lift and return, wrist trajectory and arm extension. The avatar follows the measured shoulder-relative wrist path with extra smoothing on small movements. Depth and hidden joints remain estimates.

To reproduce the distance regression checks locally, extract the matching three-minute trial and run `node tools/distance-replay.mjs path/to/motion.json`. The tool contains annotations specific to that take. It runs 100 variations of timing, landmark noise and smoothing across 15 groups. A sequence must match in order, reach and timing within 180 ms. Feint follow-through, mixed punches, counters and freestyle check side, timing and reach without scoring punch type. Pose checks require the expected state and position on at least half of each labeled window. The reported velocity error measures projected shoulder-relative motion on consecutive confident wrist samples. It cannot measure physical fist speed, inference latency or accuracy on new video. Keep recordings and motion data private.

### Partial trial and graphics recovery

Run `node tools/distance-replay.mjs path/to/motion.json --partial` with the third distant take. Its 16 groups use the first 135 seconds. A 3.29-second interruption and nearly stationary landmarks despite visible camera motion make the end unsuitable for scoring. A small probe near 41.76 seconds is treated as partial movement. The body shots and feint follow-through are scored by side, timing and reach without requiring a specific punch type. Replay uses stored landmarks and does not measure camera-to-display latency.

The camera session now recreates the pose and hand workers on graphics context loss or a prolonged inference stall. A 2D boxer uses the current pose while WebGL is unavailable. The optional browser test exercises loss and recovery during a trial when the WebGL context-loss extension is available.
