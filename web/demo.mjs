export function demo(t) {
  const u = t * 0.002,
    r = (Math.sin(u) + 1) / 2;
  const w = Array.from({ length: 33 }, () => ({
    x: 0,
    y: -0.18,
    z: -0.12,
    visibility: 1,
  }));
  function place(i, x, y, z) {
    w[i] = { x, y: -y, z: -z, visibility: 1 };
  }
  for (let j = 0; j < 2; j++) {
    const s = j ? -1 : 1,
      k = j ? 0 : r;
    place(2 + j * 3, 0.04 * s, 0.21, 0.105);
    place(7 + j, 0.1 * s, 0.18, 0);
    place(11 + j, 0.21 * s, 0, 0);
    place(13 + j, s * (0.305 - 0.11 * k), -0.22 + 0.23 * k, 0.14 + 0.16 * k);
    place(
      15 + j,
      s * (0.145 - 0.06 * k),
      0.095 + 0.025 * Math.sin(u + j),
      0.235 + 0.39 * k,
    );
    place(23 + j, s * 0.125, -0.52, 0);
    place(25 + j, s * 0.19, -0.94, 0.12 + s * 0.115);
    place(27 + j, s * 0.21, -1.345, s * 0.115);
    for (let n = 29 + j; n <= 32; n += 2)
      place(n, s * 0.21, -1.4, s * 0.115 + 0.095);
    for (let n = 17 + j; n <= 22; n += 2)
      place(n, s * 0.14, 0.18, 0.28 + 0.38 * k);
  }
  const p = w.map((v) => ({
    ...v,
    x: 0.5 + 0.035 * Math.sin(u * 0.5) + v.x * 0.34,
    y: 0.195 + v.y * 0.53,
  }));
  return { p, w, h: [], t };
}
