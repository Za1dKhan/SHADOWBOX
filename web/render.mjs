import * as T from "./vendor/three.mjs";
import { mid, clamp } from "./motion.mjs";
const V = T.Vector3,
  up = new V(0, 1, 0),
  pi = Math.PI;
export function stage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(37, 1, 0.05, 60);
  scene.background = new T.Color(0x0a1221);
  scene.fog = new T.FogExp2(0x0b1424, 0.095);
  scene.add(new T.HemisphereLight(0xf2faff, 0x807894, 1.85));
  function light(x, y, z, c, n) {
    let l = new T.DirectionalLight(c, n);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(3, 5, 4, 0xffedd6, 2);
  light(-3, 2, -3, 0x2fbeff, 4);
  const ink = 0x12192c,
    skin = 0xb96342,
    blue = 0x1553ed,
    aqua = 0x40ffdf,
    ice = 0xf3fbff;
  function group(parent = scene) {
    let g = new T.Group();
    parent.add(g);
    return g;
  }
  function mesh(g, geo, c, x, y, z, lit = true) {
    const m = new T.Mesh(
      geo,
      lit
        ? new T.MeshStandardMaterial({ color: c, roughness: 0.55 })
        : new T.MeshBasicMaterial({ color: c }),
    );
    g.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function ball(g, c, x, y, z, sx, sy, sz) {
    const m = mesh(g, new T.SphereGeometry(1, 24, 16), c, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  }
  function box(g, c, x, y, z, w, h, d, lit = true) {
    return mesh(g, new T.BoxGeometry(w, h, d), c, x, y, z, lit);
  }
  function suit(g, c, y, rows) {
    const geo = new T.LatheGeometry(
      rows.map(([r, h]) => new T.Vector2(r, h)),
      36,
    );
    const m = mesh(g, geo, c, 0, y, 0);
    m.scale.z = 0.66;
    return m;
  }
  function segment(c, r1, r2) {
    const m = mesh(scene, new T.CylinderGeometry(r2, r1, 1, 20), c, 0, 0, 0);
    return (a, b) => {
      m.position.copy(mid(a, b));
      m.scale.y = a.distanceTo(b);
      m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    };
  }
  box(scene, 0x172339, 0, -0.055, 0, 12, 0.1, 12);
  const walls = [];
  for (let i = 0; i < 4; i++) {
    let wall = group();
    walls.push(wall);
    wall.rotation.y = (i * pi) / 2;
    for (let k = -4; k <= 4; k++) {
      box(wall, 0x101a30, k, 1.9, -4.9, 0.97, 4, 0.1);
      box(
        wall,
        k % 2 ? 0x184a67 : 0x2cdede,
        k,
        2.5,
        -4.82,
        0.025,
        2.7,
        0.04,
        false,
      );
      box(wall, 0x2c4760, k * 0.6, 0.002, -2.13, 0.007, 0.003, 1.4);
    }
    for (let j = 0; j < 3; j++)
      box(
        wall,
        j === 2 ? aqua : 0x577596,
        0,
        0.55 + j * 0.36,
        -2.9,
        5.84,
        0.035,
        0.035,
      );
    box(wall, blue, 2.9, 0.8, -2.9, 0.18, 1.6, 0.18);
  }
  for (let r of [1.36, 1.4, 2.76])
    mesh(
      scene,
      new T.RingGeometry(r, r + 0.012, 96),
      0x377c98,
      0,
      0.004,
      0,
      false,
    ).rotation.x = -pi / 2;
  const shadow = ball(scene, 0x050919, 0, 0.006, 0, 0.6, 0.007, 0.31);
  const torso = group(),
    head = group(),
    shorts = group();
  suit(torso, ink, 0, [
    [0, -0.54],
    [0.15, -0.54],
    [0.152, -0.35],
    [0.22, -0.16],
    [0.239, -0.055],
    [0.19, 0.005],
    [0.085, 0.045],
    [0, 0.045],
  ]);
  suit(torso, blue, 0, [
    [0.158, -0.35],
    [0.183, -0.3],
    [0.222, -0.18],
    [0.228, -0.15],
  ]);
  for (let s of [-1, 1]) {
    box(torso, aqua, s * 0.076, -0.131, 0.151, 0.026, 0.123, 0.009).rotation.z =
      -s * 0.75;
    ball(torso, ink, s * 0.095, 0.006, -0.06, 0.125, 0.07, 0.095);
  }
  suit(shorts, blue, 0, [
    [0, -0.146],
    [0.205, -0.145],
    [0.19, 0.015],
    [0.153, 0.096],
    [0, 0.096],
  ]);
  suit(shorts, ink, 0, [
    [0.202, 0.002],
    [0.168, 0.085],
  ]);
  box(shorts, aqua, 0, 0.04, 0.124, 0.084, 0.052, 0.012);
  const neck = segment(skin, 0.069, 0.064);
  ball(head, skin, 0, 0, 0, 0.112, 0.143, 0.114);
  ball(head, skin, 0, -0.052, 0.018, 0.096, 0.091, 0.098);
  ball(head, skin, 0, -0.027, 0.111, 0.017, 0.025, 0.019);
  ball(head, ink, 0, 0.081, -0.017, 0.127, 0.099, 0.13);
  ball(head, ink, 0, -0.082, 0.108, 0.031, 0.004, 0.006);
  for (let s of [-1, 1]) {
    ball(head, skin, 0.109 * s, -0.012, 0, 0.022, 0.037, 0.019);
    ball(head, ice, 0.045 * s, 0.001, 0.103, 0.025, 0.011, 0.009);
    ball(head, ink, 0.043 * s, 0.001, 0.11, 0.009, 0.011, 0.005);
    box(head, ink, 0.048 * s, 0.022, 0.107, 0.061, 0.012, 0.01).rotation.z =
      s * 0.23;
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    let m = mesh(
      head,
      new T.ConeGeometry(0.055, 0.123, 6),
      i % 4 ? ink : blue,
      0.076 * Math.cos(a),
      0.144 + 0.019 * Math.sin(i),
      0.08 * Math.sin(a),
    );
    m.rotation.z = 0.32 + 0.48 * Math.cos(a);
  }
  const arms = [0, 1].map((j) => {
    const s = j ? -1 : 1,
      glove = group(),
      boot = group();
    ball(glove, j ? blue : 0x00bdd8, 0, 0.034, 0, 0.101, 0.116, 0.103);
    ball(
      glove,
      j ? blue : 0x00bdd8,
      -s * 0.07,
      0.012,
      0.046,
      0.054,
      0.074,
      0.05,
    );
    ball(glove, ink, 0, -0.047, 0, 0.087, 0.064, 0.085);
    for (let k of [-1, 1])
      ball(glove, aqua, 0, -0.05 + k * 0.015, 0, 0.087, 0.009, 0.086);
    box(glove, ice, 0, 0.04, 0.099, 0.059, 0.016, 0.008);
    ball(boot, ink, 0, 0.005, 0.045, 0.082, 0.093, 0.155);
    ball(boot, blue, 0, -0.059, 0.048, 0.085, 0.033, 0.16);
    box(boot, aqua, 0, 0.013, 0.176, 0.069, 0.015, 0.014);
    return {
      glove,
      boot,
      shoulder: ball(scene, skin, 0, 0, 0, 0.102, 0.103, 0.102),
      elbow: ball(scene, skin, 0, 0, 0, 0.064, 0.064, 0.064),
      upper: segment(skin, 0.089, 0.061),
      lower: segment(skin, 0.069, 0.045),
      thigh: segment(ink, 0.098, 0.075),
      calf: segment(ink, 0.079, 0.054),
      knee: ball(scene, ink, 0, 0, 0, 0.077, 0.079, 0.077),
      trim: segment(blue, 0.126, 0.113),
    };
  });
  const pairs = [
    [0, 11],
    [0, 12],
    [11, 12],
    [11, 13],
    [13, 15],
    [12, 14],
    [14, 16],
    [11, 23],
    [12, 24],
    [23, 24],
    [23, 25],
    [25, 27],
    [24, 26],
    [26, 28],
  ];
  const lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: aqua, depthTest: false }),
  );
  lines.renderOrder = 99;
  scene.add(lines);
  let angle = 0.16,
    pitch = 0.095,
    radius = 3.4,
    mode = 0,
    drag = false;
  canvas.onpointerdown = (e) => {
    drag = true;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = false);
  canvas.onpointermove = (e) => {
    if (drag) {
      mode = 4;
      angle -= e.movementX * 0.009;
      pitch = clamp(pitch + e.movementY * 0.007, -0.12, 1.25);
    }
  };
  canvas.onwheel = (e) => {
    radius = clamp(radius + e.deltaY * 0.002, 1.5, 6);
  };
  function view(i) {
    mode = i;
    angle = [0, pi / 2, pi, pi + 0.34, 0.48][i];
    pitch = i === 3 ? 0.19 : 0.075;
    radius = [3.85, 3.85, 3.85, 2.16, 3.4][i];
  }
  // A graphics reset can leave a transparent canvas even while the
  // tracking worker continues. Keep a CPU-only mirror for those frames.
  const backup = document.createElement("canvas");
  backup.width = 800;
  backup.height = 560;
  backup.hidden = true;
  backup.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#0a1221";
  canvas.after(backup);
  const ink2 = backup.getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  });
  const sample = document.createElement("canvas");
  sample.width = sample.height = 12;
  const check = sample.getContext("2d", { willReadFrequently: true });
  let lastWidth = 800,
    lastHeight = 560;
  let lost = false,
    frame = 0;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    frame = 0;
  });
  function fallback(q) {
    backup.hidden = false;
    ink2.fillStyle = "#0a1221";
    ink2.fillRect(0, 0, 800, 560);
    // Keep the same joints and glove depth cues during a GPU reset.
    const ctx = ink2,
      point = (i) => [400 - 255 * q[i].x, 525 - 255 * q[i].y];
    const line = (a, b, width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(...point(a));
      ctx.lineTo(...point(b));
      ctx.stroke();
    };
    const disk = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * pi);
      ctx.fill();
    };
    ctx.lineCap = "round";
    ctx.fillStyle = "#162a42";
    ctx.fillRect(0, 380, 800, 180);
    for (const y of [200, 270, 340]) {
      ctx.fillStyle = "#325a70";
      ctx.fillRect(0, y, 800, 5);
    }
    for (const j of [0, 1]) {
      line(23 + j, 25 + j, 38, "#243556");
      line(25 + j, 27 + j, 30, "#1c2844");
      line(23 + j, 25 + j, 40, "#1d3c91");
      disk(...point(27 + j), 21, "#275ce1");
    }
    ctx.fillStyle = "#133484";
    ctx.beginPath();
    for (const i of [11, 12, 24, 23]) ctx.lineTo(...point(i));
    ctx.closePath();
    ctx.fill();
    line(23, 24, 49, "#2658da");
    line(11, 12, 30, "#1a3061");
    const [x, y] = point(0);
    disk(x, y, 36, "#ad6347");
    disk(x, y - 20, 29, "#161c2e");
    for (const dx of [-12, 12]) disk(x + dx, y + 6, 3, "#09182b");
    for (const j of [0, 1].sort((a, b) => q[15 + a].z - q[15 + b].z)) {
      line(11 + j, 13 + j, 32, "#874832");
      line(13 + j, 15 + j, 27, "#ba7050");
      const [gx, gy] = point(15 + j),
        r = 24 + 20 * clamp(q[15 + j].z, 0, 1);
      disk(gx, gy, r + 3, "#081a30");
      disk(gx, gy, r, j ? "#2459ec" : "#00b9b8");
      disk(gx - r * 0.28, gy - r * 0.34, r * 0.28, j ? "#5987ff" : "#4fe6d8");
    }
    ctx.font = "bold 16px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText("2D MIRROR   /   Recovering 3D view", 18, 24);
    return backup;
  }
  function draw(
    { q, chest, pelvis, covered, estimated },
    bones,
    recording = false,
  ) {
    if (lost || renderer.getContext().isContextLost()) return fallback(q);
    const ratio = recording ? 1 : Math.min(devicePixelRatio, 1.6);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);

    // During minimization or a layout change a zero drawing buffer
    // breaks both projection and recorded frames. Keep the last good size.
    if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
      lastWidth = canvas.clientWidth;
      lastHeight = canvas.clientHeight;
    }
    const width = lastWidth,
      height = lastHeight;
    if (
      canvas.width !== Math.floor(width * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(height * renderer.getPixelRatio())
    )
      renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const aim = new V(
      mode === 3 ? chest.x + 0.28 : 0,
      mode === 3 ? 1.29 : 0.985,
      0,
    );
    camera.position
      .setFromSphericalCoords(
        radius * Math.max(1, 0.72 / camera.aspect),
        pi / 2 - pitch,
        angle,
      )
      .add(aim);
    camera.lookAt(aim);
    // Fade out the near side of the ring by excluding the wall facing the lens.
    walls.forEach(
      (wall, i) =>
        (wall.visible =
          [
            -camera.position.z,
            -camera.position.x,
            camera.position.z,
            camera.position.x,
          ][i] < 2.52),
    );

    canvas.style.transform = mode === 0 ? "scaleX(-1)" : "";
    torso.position.copy(chest);
    shorts.position.copy(pelvis);
    shadow.position.x = pelvis.x;
    const y = chest.clone().sub(pelvis).normalize(),
      x = q[11].clone().sub(q[12]).projectOnPlane(y).normalize();
    torso.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(x, y, x.clone().cross(y)),
    );
    shorts.quaternion.copy(torso.quaternion).slerp(new T.Quaternion(), 0.52);
    const face = q[0].clone().sub(mid(q[7], q[8])).normalize();
    head.position.copy(q[0]).addScaledVector(face, -0.11);
    head.position.sub(chest).clampLength(0.155, 0.29).add(chest);
    head.rotation.set(
      clamp(-face.y, -0.55, 0.55),
      clamp(Math.atan2(face.x, face.z), -1.25, 1.25),
      clamp((q[2].y - q[5].y) * 8, -0.6, 0.6),
      "YXZ",
    );
    neck(chest, head.position);
    arms.forEach((a, j) => {
      const [s, e, w, h, k, f] = [11, 13, 15, 23, 25, 27].map((i) => q[i + j]);
      a.upper(s, e);
      a.lower(e, w);
      a.shoulder.position.copy(s);
      a.elbow.position.copy(e);
      a.glove.position.copy(w);
      const forearm = w.clone().sub(e).normalize();
      const palm = mid(q[17 + j], q[19 + j]).sub(w);
      if (
        !covered &&
        !estimated?.[j] &&
        palm.length() > 0.02 &&
        palm.length() < 0.25
      )
        forearm.lerp(palm.normalize(), 0.31).normalize();
      a.glove.quaternion.setFromUnitVectors(up, forearm);
      a.thigh(h, k);
      a.trim(h.clone().add(new V(0, 0.039, 0)), h.clone().lerp(k, 0.44));
      a.calf(k, f);
      a.knee.position.copy(k);
      a.boot.position.copy(f);
    });
    lines.visible = bones;
    if (bones) {
      lines.geometry.setFromPoints(pairs.flat().map((i) => q[i]));
      lines.geometry.computeBoundingSphere();
    }
    try {
      renderer.render(scene, camera);
      if (recording && (frame++ % 5 === 0 || !backup.hidden)) {
        check.clearRect(0, 0, 12, 12);
        check.drawImage(canvas, 0, 0, 12, 12);
        const pixels = check.getImageData(0, 0, 12, 12).data;
        if (!pixels.some((v, i) => i % 4 !== 3 && v > 50)) return fallback(q);
      }
      backup.hidden = true;
      return canvas;
    } catch (error) {
      if (backup.hidden) console.warn("3D view unavailable", error);
      return fallback(q);
    }
  }
  view(0);
  return { draw, view };
}
