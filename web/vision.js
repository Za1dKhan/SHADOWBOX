// Classic worker so the Tasks WASM loader can call importScripts.
let pose, hands;
onmessage = async ({ data }) => {
  try {
    if (data.init) {
      const { FilesetResolver, PoseLandmarker, HandLandmarker } = await import(
        "./vendor/vision_bundle.mjs"
      );
      const files = await FilesetResolver.forVisionTasks(
        new URL("vendor/wasm", location.href).href,
      );
      const options = (name) => ({
        baseOptions: {
          modelAssetPath: new URL("vendor/" + name + ".task", location.href)
            .href,
        },
        runningMode: "VIDEO",
      });
      if (!data.hand)
        pose = await PoseLandmarker.createFromOptions(
          files,
          options(data.full ? "pose_landmarker_full" : "pose_landmarker_lite"),
        );
      else
        hands = await HandLandmarker.createFromOptions(files, {
          ...options("hand_landmarker"),
          numHands: 2,
        });
      postMessage({ ready: true });
      return;
    }
    const { frame, t, box } = data;
    try {
      if (hands) {
        postMessage({ h: hands.detectForVideo(frame, t).landmarks, t, box });
        return;
      }
      const p = pose.detectForVideo(frame, t);

      postMessage({ p: p.landmarks[0], w: p.worldLandmarks[0], t, box });
    } finally {
      frame.close();
    }
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
