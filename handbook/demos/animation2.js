// Ragdolls and physical animation: four experiments share a pair of 12-body robots.
// Each uses the same 2D position-based rigid-body solver (XPBD-style substeps, rigid
// constraints) moves every bone: point joints, angle limits, floor contact with Coulomb friction, and
// stable PD motors that pull each joint toward the clip. Fixed 60 Hz step, deterministic.
(() => {
  const { U, define } = window.Demo;
  const { C } = U;
  const PI = Math.PI, TAU = 2 * PI;
  const wrap = (a) => a - TAU * Math.round(a / TAU);

  // ---------------------------------------------------------------- skeleton
  // Each body is a capsule along its local x axis, from -hl (joint with its parent) to +hl.
  // [name, parent, attach x on parent, rest angle to parent, hl, r, limit lo, limit hi, mass (good rig)]
  const D = PI / 180;
  const SPEC = [
    ['pelvis', -1, 0, 0, 5, 6.5, 0, 0, 11],
    ['belly', 0, 5, 0, 4, 6, -25 * D, 25 * D, 8],
    ['chest', 1, 4, 0, 6, 7.5, -25 * D, 25 * D, 12],
    ['head', 2, 6, 0, 6, 7, -45 * D, 45 * D, 5],
    ['arm', 2, 4, PI, 8, 3.5, -160 * D, 60 * D, 2.2],
    ['forearm', 4, 8, 0, 7.5, 3, -140 * D, 0, 1.6],
    ['arm', 2, 4, PI, 8, 3.5, -160 * D, 60 * D, 2.2],
    ['forearm', 6, 8, 0, 7.5, 3, -140 * D, 0, 1.6],
    ['thigh', 0, -5, PI, 9, 4.5, -110 * D, 25 * D, 7],
    ['shin', 8, 9, 0, 9, 3.5, 0, 140 * D, 4],
    ['thigh', 0, -5, PI, 9, 4.5, -110 * D, 25 * D, 7],
    ['shin', 10, 9, 0, 9, 3.5, 0, 140 * D, 4],
  ];
  const K = 1.3; // figure scale
  for (const s of SPEC) { s[2] *= K; s[4] *= K; s[5] *= K; }
  const N = SPEC.length, TOTAL = 70;
  const FAR = new Set([4, 5, 8, 9]);
  // the broken rig alternates heavy and light bodies, so every connected pair differs by the full ratio
  const HEAVY = new Set([0, 2, 5, 7, 9, 11]);
  const SHINS = [9, 11];
  // collision points per body in local coords: [x, y, radius]
  const POINTS = SPEC.map(([name, , , , hl, r]) => name === 'head' ? [[K, 0, 8 * K]] : name === 'shin' ? [[-hl, 0, r], [hl, 0, r], [hl - K, -6 * K, 2 * K]] : [[-hl, 0, r], [hl, 0, r]]);

  // ---------------------------------------------------------------- the animation clip
  const X0 = 22, VR = 90, TJ = 0.75, VJ = 330, G = 900, TL = TJ + (2 * VJ) / G, TS = 1.1, FLOOR = 238;
  const smooth = (u) => { u = U.clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  function poseRun(t, th) {
    const f = TAU * t * 2.2;
    th[1] = 0.1; th[2] = 0.08; th[3] = -0.12;
    [[8, 9, 4, 5, f], [10, 11, 6, 7, f + PI]].forEach(([hip, knee, sh, el, p]) => {
      th[hip] = -0.3 - 0.7 * Math.sin(p); th[knee] = 0.3 + 1.3 * Math.max(0, Math.cos(p));
      th[sh] = -0.2 + 0.9 * Math.sin(p); th[el] = -1.5;
    });
    return 0.14;
  }
  function poseReach(t, th) {
    th[1] = 0.04; th[2] = 0.02; th[3] = -0.1;
    th[8] = -0.55; th[9] = 0.12; th[10] = 0.12; th[11] = 0.04;
    th[4] = -2.3; th[5] = -0.35; th[6] = -1.9; th[7] = -0.5;
    return 0.08;
  }
  function poseWalk(t, th) {
    const f = TAU * t * 0.95;
    th[1] = 0.02; th[2] = 0.02; th[3] = 0;
    [[8, 9, 4, 5, f], [10, 11, 6, 7, f + PI]].forEach(([hip, knee, sh, el, p]) => {
      th[hip] = -0.12 - 0.42 * Math.sin(p); th[knee] = 0.12 + 0.75 * Math.max(0, Math.cos(p));
      th[sh] = 0.38 * Math.sin(p); th[el] = -0.35;
    });
    return 0.03;
  }
  const tmpA = new Float64Array(N), tmpB = new Float64Array(N);
  function blendPose(fa, fb, u, t, th) {
    const la = fa(t, tmpA), lb = fb(t, tmpB);
    for (let j = 1; j < N; j++) th[j] = U.lerp(tmpA[j], tmpB[j], u);
    return U.lerp(la, lb, u);
  }
  // forward kinematics: root pose + relative angles -> body centers and angles
  function fk(rx, ry, ra, th, out) {
    out.x[0] = rx; out.y[0] = ry; out.a[0] = ra;
    for (let j = 1; j < N; j++) {
      const [, p, ax, ref, hl] = SPEC[j], pa = out.a[p];
      const jx = out.x[p] + Math.cos(pa) * ax, jy = out.y[p] + Math.sin(pa) * ax, a = pa + ref + th[j];
      out.x[j] = jx + Math.cos(a) * hl; out.y[j] = jy + Math.sin(a) * hl; out.a[j] = a;
    }
    return out;
  }
  const FKT = { x: new Float64Array(N), y: new Float64Array(N), a: new Float64Array(N) };
  // root height that puts the lowest foot point on the floor
  function standY(ra, th) {
    fk(0, 0, ra, th, FKT);
    let low = -1e9;
    for (const j of SHINS) for (const [lx, ly, r] of POINTS[j]) {
      const a = FKT.a[j]; low = Math.max(low, FKT.y[j] + Math.sin(a) * lx + Math.cos(a) * ly + r);
    }
    return FLOOR - low;
  }
  // clip(t) -> {x, y, a, th, stand}: what the animation wants at time t
  function clip(t, out) {
    const th = out.th;
    let lean;
    if (t < TJ) lean = poseRun(t, th);
    else if (t < TL) lean = blendPose(poseRun, poseReach, smooth((t - TJ) / 0.12), t, th);
    else lean = blendPose(poseReach, poseWalk, smooth((t - TL) / 0.35), t - TL, th);
    const a = -PI / 2 + lean, stand = standY(a, th), tau = t - TJ;
    const lift = t > TJ && t < TL ? VJ * tau - (G / 2) * tau * tau : 0;
    let x = X0 + VR * Math.min(t, TL);
    if (t > TL) { const s = t - TL; x += 22 * s + (VR - 22) * 0.12 * (1 - Math.exp(-s / 0.12)); }
    out.x = Math.min(x, 276); out.y = stand - Math.max(0, lift); out.a = a; out.stand = stand;
    return out;
  }
  const newClip = () => ({ x: 0, y: 0, a: 0, stand: 0, th: new Float64Array(N) });

  // ---------------------------------------------------------------- the rig
  function rig(ratio, limits) {
    const m = SPEC.map((s, j) => (ratio ? (HEAVY.has(j) ? ratio : 1) : s[8]));
    const sum = m.reduce((a, b) => a + b, 0);
    const b = { limits, x: new Float64Array(N), y: new Float64Array(N), a: new Float64Array(N), vx: new Float64Array(N), vy: new Float64Array(N), w: new Float64Array(N),
      px: new Float64Array(N), py: new Float64Array(N), pa: new Float64Array(N), m: new Float64Array(N), iM: new Float64Array(N), I: new Float64Array(N), iI: new Float64Array(N),
      Isub: new Float64Array(N), contacts: [], support: 0, ratio: 0 };
    for (let j = 0; j < N; j++) {
      const [, , , , hl, r] = SPEC[j];
      b.m[j] = (m[j] * TOTAL) / sum; b.iM[j] = 1 / b.m[j];
      b.I[j] = (b.m[j] * ((2 * hl) ** 2 + (2 * r) ** 2)) / 12; b.iI[j] = 1 / b.I[j];
    }
    for (let j = 1; j < N; j++) { const p = SPEC[j][1]; b.ratio = Math.max(b.ratio, b.m[j] / b.m[p], b.m[p] / b.m[j]); }
    // inertia of each joint's subtree about the joint, in the rest pose: sets the motor gains
    fk(0, 0, -PI / 2, new Float64Array(N), FKT);
    const kids = (j) => [j, ...SPEC.map((s, k) => k).filter((k) => SPEC[k][1] === j).flatMap(kids)];
    for (let j = 0; j < N; j++) {
      const [, , , , hl] = SPEC[j], jx = FKT.x[j] - Math.cos(FKT.a[j]) * hl, jy = FKT.y[j] - Math.sin(FKT.a[j]) * hl;
      for (const k of kids(j)) b.Isub[j] += b.I[k] + b.m[k] * ((FKT.x[k] - jx) ** 2 + (FKT.y[k] - jy) ** 2);
    }
    b.Isub[0] = 0; for (let k = 0; k < N; k++) b.Isub[0] += b.I[k] + b.m[k] * ((FKT.x[k] - FKT.x[0]) ** 2 + (FKT.y[k] - FKT.y[0]) ** 2);
    return b;
  }
  const SLACK = 0.25; // a joint counts as bent past its limit beyond this (rad)
  const relAngle = (b, j) => wrap(b.a[j] - b.a[SPEC[j][1]] - SPEC[j][3]);

  function setFromClip(b, c) { fk(c.x, c.y, c.a, c.th, b); }

  // impulse p at world offset (rx, ry) from body j's center
  function impulse(b, j, rx, ry, px, py) {
    b.vx[j] += px * b.iM[j]; b.vy[j] += py * b.iM[j]; b.w[j] += b.iI[j] * (rx * py - ry * px);
  }
  // position correction p (already divided by the generalized mass) at offset (rx, ry)
  function nudge(b, j, rx, ry, px, py) {
    b.x[j] += px * b.iM[j]; b.y[j] += py * b.iM[j]; b.a[j] += b.iI[j] * (rx * py - ry * px);
  }
  const wGen = (b, j, rx, ry, nx, ny) => b.iM[j] + b.iI[j] * (rx * ny - ry * nx) ** 2;

  // stable PD (Tan, Liu, Turk 2011): uses the next step's velocity, so stiff gains cannot explode
  function stablePD(v, err, kp, kd, h, w) { return (v + h * w * kp * err) / (1 + h * w * (kp * h + kd)) - v; }

  // point joints: move the two attach points together, split by generalized inverse mass
  function joints(b) {
    for (let j = 1; j < N; j++) {
      if (!b.iM[j]) continue;
      const [, p, ax, , hl] = SPEC[j];
      const rax = Math.cos(b.a[p]) * ax, ray = Math.sin(b.a[p]) * ax, rbx = -Math.cos(b.a[j]) * hl, rby = -Math.sin(b.a[j]) * hl;
      const dx = b.x[j] + rbx - b.x[p] - rax, dy = b.y[j] + rby - b.y[p] - ray, d = Math.hypot(dx, dy);
      if (d < 1e-9) continue;
      const nx = dx / d, ny = dy / d, lam = d / (wGen(b, p, rax, ray, nx, ny) + wGen(b, j, rbx, rby, nx, ny));
      nudge(b, p, rax, ray, nx * lam, ny * lam); nudge(b, j, rbx, rby, -nx * lam, -ny * lam);
    }
  }

  function substep(b, h, c, strength, assist) {
    // 1. motors: torque = kp * error - kd * angular velocity, +torque on the child, -torque on the parent
    if (strength > 0) {
      const om = TAU * 7;
      for (let j = 1; j < N; j++) {
        if (!b.iM[j]) continue;
        const p = SPEC[j][1], wsum = b.iI[j] + b.iI[p];
        const kp = strength * b.Isub[j] * om * om, kd = strength * 2 * b.Isub[j] * om;
        const dv = stablePD(b.w[j] - b.w[p], wrap(c.th[j] - relAngle(b, j)), kp, kd, h, wsum) / wsum;
        b.w[j] += b.iI[j] * dv; b.w[p] -= b.iI[p] * dv;
      }
      // the pelvis is held upright and at standing height while a foot is (or just was) on the floor
      if (assist && b.support > 0) {
        const s = strength, M = TOTAL, oy = TAU * 2.5, ox = TAU * 0.8, oa = TAU * 2.5;
        b.vy[0] -= (s * M * G * h) / b.m[0];
        b.vy[0] += stablePD(b.vy[0], c.stand - b.y[0], s * M * oy * oy, s * 2 * M * oy, h, b.iM[0]);
        b.vx[0] += stablePD(b.vx[0], c.x - b.x[0], s * M * ox * ox, s * 2 * M * ox, h, b.iM[0]);
        b.w[0] += stablePD(b.w[0], wrap(c.a - b.a[0]), s * b.Isub[0] * oa * oa, s * 2 * b.Isub[0] * oa, h, b.iI[0]);
      }
    }
    // 2. integrate
    for (let j = 0; j < N; j++) {
      if (!b.iM[j]) continue;
      b.px[j] = b.x[j]; b.py[j] = b.y[j]; b.pa[j] = b.a[j];
      b.vy[j] += G * h;
      b.x[j] += b.vx[j] * h; b.y[j] += b.vy[j] * h; b.a[j] += b.w[j] * h;
    }
    // 3. angle limits: an equal and opposite turn on parent and child, split by inverse inertia
    if (b.limits) for (let j = 1; j < N; j++) {
      if (!b.iM[j]) continue;
      const [, p, , , , , lo, hi] = SPEC[j], th = relAngle(b, j);
      const err = th < lo ? th - lo : th > hi ? th - hi : 0;
      if (!err) continue;
      // Correct large violations gradually. A full turn in one substep would
      // reappear as an enormous angular velocity during reconstruction.
      const k = U.clamp(err, -12 * h, 12 * h) / (b.iI[p] + b.iI[j]);
      b.a[p] += b.iI[p] * k; b.a[j] -= b.iI[j] * k;
    }
    // 4. joints: attach points meet (one Gauss-Seidel pass)
    joints(b);
    // 5. floor contact with static friction
    b.contacts.length = 0; b.support -= h;
    for (let j = 0; j < N; j++) for (const [lx, ly, r] of POINTS[j]) {
      if (!b.iM[j]) continue;
      const ca = Math.cos(b.a[j]), sa = Math.sin(b.a[j]), rx = ca * lx - sa * ly, ry = sa * lx + ca * ly;
      const x = b.x[j] + rx, push = U.clamp(x, r + 3, 317 - r) - x;
      if (push) nudge(b, j, rx, ry, push / wGen(b, j, rx, ry, 1, 0), 0);
      const pen = b.y[j] + ry + r - FLOOR;
      if (pen <= 0) continue;
      const lam = pen / wGen(b, j, rx, ry, 0, -1);
      nudge(b, j, rx, ry, 0, -lam);
      const cp = Math.cos(b.pa[j]), sp = Math.sin(b.pa[j]);
      const ca2 = Math.cos(b.a[j]), sa2 = Math.sin(b.a[j]), rx2 = ca2 * lx - sa2 * ly, ry2 = sa2 * lx + ca2 * ly;
      const slide = b.x[j] + rx2 - (b.px[j] + cp * lx - sp * ly);
      if (Math.abs(slide) < 0.9 * pen) nudge(b, j, rx2, ry2, -slide / wGen(b, j, rx2, ry2, 1, 0), 0);
      b.contacts.push([j, lx, ly, lam]);
      if (j === 9 || j === 11) b.support = 0.2;
    }
    // 6. velocities from positions, then dynamic friction
    for (let j = 0; j < N; j++) {
      if (!b.iM[j]) continue;
      b.vx[j] = (b.x[j] - b.px[j]) / h; b.vy[j] = (b.y[j] - b.py[j]) / h; b.w[j] = wrap(b.a[j] - b.pa[j]) / h;
    }
    for (const [j, lx, ly, lam] of b.contacts) {
      const ca = Math.cos(b.a[j]), sa = Math.sin(b.a[j]), rx = ca * lx - sa * ly, ry = sa * lx + ca * ly;
      const vt = b.vx[j] - b.w[j] * ry, wt = wGen(b, j, rx, ry, 1, 0);
      const dv = -Math.sign(vt) * Math.min(Math.abs(vt), (0.7 * lam) / h);
      impulse(b, j, rx, ry, dv / wt, 0);
      const vn = b.vy[j] + b.w[j] * rx;
      if (vn > 0) impulse(b, j, rx, ry, 0, -vn / wGen(b, j, rx, ry, 0, 1));
    }
    // Bound correction speeds when a light link is squeezed between heavy
    // neighbors. Ground damping also lets a resting pile settle at low substeps.
    const drag = Math.exp(-h * (b.contacts.length ? 3 : 0.08));
    for (let j = 0; j < N; j++) {
      if (!b.iM[j]) continue;
      const limit = drag * Math.min(1, 800 / Math.hypot(b.vx[j], b.vy[j]));
      b.vx[j] *= limit; b.vy[j] *= limit;
      b.w[j] = drag * U.clamp(b.w[j], -35, 35);
    }
  }

  function measure(b, c) {
    let gap = 0, bent = 0, speed = 0, err = 0;
    for (let j = 1; j < N; j++) {
      const [, p, ax, , hl, , lo, hi] = SPEC[j];
      const gx = b.x[j] - Math.cos(b.a[j]) * hl - b.x[p] - Math.cos(b.a[p]) * ax, gy = b.y[j] - Math.sin(b.a[j]) * hl - b.y[p] - Math.sin(b.a[p]) * ax;
      gap = Math.max(gap, Math.hypot(gx, gy));
      const th = relAngle(b, j);
      if (th < lo - SLACK || th > hi + SLACK) bent++;
      err += Math.abs(wrap(c.th[j] - th));
    }
    for (let j = 0; j < N; j++) speed = Math.max(speed, Math.hypot(b.vx[j], b.vy[j]) + Math.abs(b.w[j]) * (SPEC[j][4] + SPEC[j][5]));
    err += Math.abs(wrap(c.a - b.a[0])); // the pelvis counts too: a body lying flat is not in the pose
    return { gap, bent, speed, err: err / N / D };
  }

  // ---------------------------------------------------------------- drawing
  const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const px32 = (h) => { const [r, g, b] = hexRGB(h); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; };
  const INK = '#1b2226';
  const HEAD = ['..wwwwwwww..', '.wwwwwwwwws.', '.wkkkkkkkks.', '.wkkkkokkos.', '.wkkkkokkos.', '.wkkkkkkkks.', '.wwwwwwwwss.', '..ssssssss..'];
  const paletteCache = {};
  function palette(tint) {
    if (paletteCache[tint]) return paletteCache[tint];
    const set = (base, far) => { const c = far ? U.mix(base, INK, 0.38) : base; return [px32(c), px32(U.mix(c, '#ffffff', 0.32)), px32(U.mix(c, INK, 0.3))]; };
    const p = { ink: px32(INK) };
    for (const far of [false, true]) {
      p[far ? 'far' : 'near'] = {
        tint: set(tint, far), dark: set(U.mix(tint, INK, 0.32), far), gray: set('#c9cdbf', far), foot: set('#52606a', far),
      };
    }
    p.head = { w: px32('#f8f6ea'), s: px32('#c9cdbf'), k: px32(INK), o: px32(tint) };
    return (paletteCache[tint] = p);
  }
  const ROLE = ['dark', 'tint', 'tint', null, 'gray', 'tint', 'gray', 'tint', 'gray', 'tint', 'gray', 'tint'];
  const ORDER = [4, 5, 8, 9, 0, 1, 10, 11, 2, 3, 6, 7];

  function capsule(L, x0, y0, x1, y1, r, cols, ink, top) {
    const { u32, w, h } = L, dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-9, R = r + 2;
    const hx0 = Math.max(0, Math.floor((Math.min(x0, x1) - R) / 2)), hx1 = Math.min(w - 1, Math.ceil((Math.max(x0, x1) + R) / 2));
    const hy0 = Math.max(0, Math.floor((Math.min(y0, y1) - R - top) / 2)), hy1 = Math.min(h - 1, Math.ceil((Math.max(y0, y1) + R - top) / 2));
    for (let py = hy0; py <= hy1; py++) for (let px = hx0; px <= hx1; px++) {
      const cx = px * 2 + 1, cy = top + py * 2 + 1;
      const t = U.clamp(((cx - x0) * dx + (cy - y0) * dy) / len2, 0, 1), ex = cx - x0 - dx * t, ey = cy - y0 - dy * t, d = Math.hypot(ex, ey);
      if (d > R) continue;
      const i = py * w + px;
      if (d > r) { u32[i] = ink; continue; }
      const rim = d > r - 2.6;
      u32[i] = rim && ey < -0.4 * d ? cols[1] : rim && ey > 0.4 * d ? cols[2] : cols[0];
    }
  }
  const mask = new Uint8Array(24 * 24);
  function head(L, x, y, ang, pal, top) {
    const { u32, w, h } = L, ca = Math.cos(-ang), sa = Math.sin(-ang), hx = x / 2, hy = (y - top) / 2;
    const bx = Math.floor(hx) - 12, by = Math.floor(hy) - 12;
    mask.fill(0);
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
      const ox = bx + i + 0.5 - hx, oy = by + j + 0.5 - hy, lx = (ca * ox - sa * oy) / K + 6, ly = (sa * ox + ca * oy) / K + 4;
      const ch = HEAD[Math.floor(ly)]?.[Math.floor(lx)];
      if (ch && ch !== '.') mask[j * 24 + i] = ch.charCodeAt(0);
    }
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
      const X = bx + i, Y = by + j;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const m = mask[j * 24 + i];
      if (m) u32[Y * w + X] = pal.head[String.fromCharCode(m)];
      else if ((i > 0 && mask[j * 24 + i - 1]) || (i < 23 && mask[j * 24 + i + 1]) || (j > 0 && mask[j * 24 + i - 24]) || (j < 23 && mask[j * 24 + i + 24])) u32[Y * w + X] = pal.ink;
    }
  }
  function paintBody(L, b, tint, top) {
    const pal = palette(tint);
    for (const j of ORDER) {
      const [, , , , hl, r] = SPEC[j], ca = Math.cos(b.a[j]), sa = Math.sin(b.a[j]);
      if (j === 3) { head(L, b.x[j] + ca * K, b.y[j] + sa * K, b.a[j] + PI / 2, pal, top); continue; }
      const side = FAR.has(j) ? pal.far : pal.near;
      if (j === 9 || j === 11) {
        const fx = b.x[j] + ca * (hl - K), fy = b.y[j] + sa * (hl - K);
        capsule(L, fx, fy, fx + sa * 6 * K, fy - ca * 6 * K, 2.5 * K, side.foot, pal.ink, top);
      }
      capsule(L, b.x[j] - ca * hl, b.y[j] - sa * hl, b.x[j] + ca * hl, b.y[j] + sa * hl, r, side[ROLE[j]], pal.ink, top);
    }
  }
  const layers = [];
  function layer(i, w, h) {
    let L = layers[i];
    if (!L || L.w !== w || L.h !== h) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const img = new ImageData(w, h);
      L = layers[i] = { cv, img, u32: new Uint32Array(img.data.buffer), w, h };
    }
    L.u32.fill(0);
    return L;
  }

  // ---------------------------------------------------------------- the demo
  const STEP = 1 / 60;
  const REST = 0.3 * 62; // the get-up check: 0.3 m/s, with the 1.8 m robot about 112 px tall
  function figure(ratio, limits) {
    return { b: rig(ratio, limits), trail: [], gapPk: 0, rest: 0, m: { gap: 0, bent: 0, speed: 0, err: 0 }, shove: null };
  }
  const LEGS = [0, 8, 9, 10, 11];
  const TARGETS = { Chest: 2, Head: 3, Forearm: 7 };
  const blankPose = () => ({ x: new Float64Array(N), y: new Float64Array(N), a: new Float64Array(N) });

  function copyMotion(b, j, now, was) {
    b.vx[j] = (now.x[j] - was.x[j]) / STEP;
    b.vy[j] = (now.y[j] - was.y[j]) / STEP;
    b.w[j] = wrap(now.a[j] - was.a[j]) / STEP;
    b.x[j] = now.x[j]; b.y[j] = now.y[j]; b.a[j] = now.a[j];
  }

  function sample(mode, t, c) {
    if (mode !== 'Upper body') return clip(t, c);
    c.a = -PI / 2 + poseWalk(t, c.th);
    c.x = Math.min(260, 90 + 28 * t);
    c.y = c.stand = standY(c.a, c.th);
    return c;
  }

  function startPhysics(S) {
    const c = S.clip, prev = sample(S.mode, S.t - STEP, S.prev);
    const now = fk(c.x, c.y, c.a, c.th, blankPose());
    const was = fk(prev.x, prev.y, prev.a, prev.th, blankPose());
    for (const f of S.figs) {
      const b = f.b;
      for (let j = 0; j < N; j++) {
        copyMotion(b, j, now, f.carry ? was : now);
      }
      f.startX = b.x[0];
      f.startSpeed = b.vx[0];
    }
    S.live = true;
  }

  function shove(S, f, hit) {
    const b = f.b, j = hit.bone, dir = hit.dir;
    const rx = Math.cos(b.a[j]) * 3, ry = Math.sin(b.a[j]) * 3;
    impulse(b, j, rx, ry, dir * hit.force, -0.2 * hit.force);
    f.shove = { t: S.t, x: b.x[j] + rx, y: b.y[j] + ry, dir };
    f.rest = 0;
  }

  // Preserve the final root and local angles. Blend through a crouch, then extend
  // the legs. Both sides use the same standing pose on the same flat floor.
  function rise(f, t, duration) {
    const b = f.b, saved = f.saved;
    const u = duration ? smooth((t - saved.t) / duration) : 1;
    const bend = Math.sin(PI * u);
    const th = f.risePose;
    for (let j = 1; j < N; j++) th[j] = saved.th[j] * (1 - u);
    th[4] += 0.42 * u; th[6] -= 0.22 * u;
    th[5] -= 0.4 * u; th[7] -= 0.6 * u;
    th[8] -= 0.26 * u; th[10] += 0.18 * u;
    for (const hip of [8, 10]) { th[hip] -= 0.85 * bend; th[hip + 1] += 1.25 * bend; }
    const a = -PI / 2 + wrap(saved.a + PI / 2) * (1 - u) + 0.35 * bend;
    const pose = fk(saved.x, 0, a, th, FKT);
    let low = -Infinity;
    for (let j = 0; j < N; j++) for (const [x, y, r] of POINTS[j]) {
      low = Math.max(low, pose.y[j] + Math.sin(pose.a[j]) * x + Math.cos(pose.a[j]) * y + r);
    }
    // A second shove inherits the motion of the rise. The instantaneous cut
    // has no meaningful velocity and must not generate a launch impulse.
    for (let j = 0; j < N; j++) {
      pose.y[j] += FLOOR - low;
      copyMotion(b, j, pose, duration ? b : pose);
    }
    f.progress = u;
  }

  function advance(S, f, P, i) {
    const b = f.b, c = S.clip;
    const partial = S.mode === 'Upper body' && i === 1;
    if (partial) {
      const target = fk(c.x, c.y, c.a, c.th, FKT);
      for (const j of LEGS) copyMotion(b, j, target, b);
    }
    const powered = S.mode === 'Upper body' || (S.mode === 'Motors' && i === 1);
    const count = P.sub ?? 4;
    for (let k = 0; k < count; k++) substep(b, STEP / count, c, powered ? P.strength : 0, P.assist);
    f.m = measure(b, c);
    f.gapPk = Math.max(f.m.gap, f.gapPk);
    if (f.landing == null && b.contacts.length) f.landing = b.x[0];
    if (S.mode !== 'Get up') return;
    f.rest = b.contacts.length && f.m.speed < REST ? f.rest + STEP : 0;
    if (f.rest >= 0.5 && !P.blocked) {
      f.saved = { t: S.t, a: b.a[0], x: b.x[0], th: Float64Array.from(b.a, (_, j) => j ? relAngle(b, j) : 0) };
      f.risePose = new Float64Array(N);
      f.progress = 0;
      S.end = Math.max(S.end, S.t + P.blend + 0.8);
    }
  }

  function panel(S, f, P, i) {
    const good = i === 1, m = f.m;
    let label, verdict, caption;
    switch (S.mode) {
      case 'Momentum':
        label = f.carry ? 'Pose + velocity' : 'Pose only';
        verdict = Math.round(f.startSpeed) + ' px/s at release · Δx ' + Math.round((f.landing ?? f.b.x[0]) - f.startX) + ' px' + (f.landing == null ? '' : ' at contact');
        caption = f.carry ? 'Two samples preserve the motion of every body. The green trail continues the jump.' : 'The pose matches at release. With no initial velocity, gravity takes over and the runner loses the forward arc.';
        break;
      case 'Mass ratio':
        label = good ? 'Anatomical masses' : P.ratio + ':1 between neighbors';
        verdict = 'Peak gap ' + f.gapPk.toFixed(1) + ' px · now ' + m.gap.toFixed(1) + ' px';
        caption = good ? 'Both rigs weigh 70 kg and use the same joint limits. Watch how far the anchors separate on landing.' : 'A light body between two heavy ones passes a correction along slowly. Raise the substeps and compare peak gaps.';
        break;
      case 'Joint limits':
        label = good ? 'Hinges with limits' : 'Free hinges';
        verdict = m.bent + ' joints past limit · ' + m.gap.toFixed(1) + ' px gap';
        caption = good ? 'Both sides have the same masses. Each hinge here resists bending past its range.' : 'The anchors still meet, but a knee can fold either way. Yellow brackets flag angles outside the intended range.';
        break;
      case 'Motors':
        label = good ? 'Drive ' + Math.round(P.strength * 100) + '%' + (P.assist ? ' · hip support' : '') : 'Limp';
        verdict = 'Mean pose error ' + Math.round(m.err) + '°';
        caption = good ? 'The faint skeleton is the target. Turn off hip support to see how well the joints follow it while the whole body falls.' : 'Gravity and contact move the limbs. The joints have the same limits and masses as the powered rig.';
        break;
      case 'Upper body':
        label = good ? 'Animated legs' : 'Whole body reacts';
        verdict = 'Hip drift ' + Math.round(Math.hypot(f.b.x[0] - S.clip.x, f.b.y[0] - S.clip.y)) + ' px';
        caption = good ? 'The legs follow the walk. The moving pelvis anchors the simulated spine. Try another hit before the torso settles.' : 'The same impulse can move the hips and interrupt the next step. The ghost keeps walking on schedule.';
        break;
      case 'Get up':
        label = good ? 'Blend from landing' : 'Cut to standing';
        verdict = f.saved ? (f.progress === 1 ? 'Standing' : 'Rising · ' + Math.round(f.progress * 100) + '%') :
          f.rest >= 0.5 ? 'Blocked · no headroom' : f.rest ? 'Still for ' + f.rest.toFixed(2) + ' s' : 'Waiting for rest';
        caption = good ? 'After half a second of rest, the robot unfolds from its saved joint angles. Add a low ceiling to delay both recoveries.' : 'Cutting straight to the standing pose makes the head jump. Step through the moment the rest timer fills.';
        break;
    }
    if (!S.live) verdict = 'Following animation';
    return { label, good, verdict, caption };
  }

  const substeps = { k: 'sub', label: 'Substeps per 60 Hz step', min: 1, max: 8, step: 1, v: 3, reset: true };
  const motors = { k: 'strength', label: 'Motor strength', min: 0, max: 1, step: 0.05, v: 0.8 };
  const support = { k: 'assist', label: 'Hip support', type: 'bool', v: true };
  const force = { k: 'force', label: 'Shove strength', min: 0.25, max: 2, step: 0.25, v: 1, unit: '×', reset: true };
  const target = { k: 'target', label: 'Hit location', type: 'select', options: Object.keys(TARGETS), v: 'Chest', reset: true };
  const experiment = {
    h: 300,
    fidelity: 'playable',
    play: { controls: 'Space to shove, or tap either side of a robot to push it away', tap: 'Space' },
    init(P) {
      const mode = P.view || this.mode;
      const figs = [figure(mode === 'Mass ratio' ? P.ratio : 0, mode !== 'Joint limits'), figure(0, true)];
      const S = { mode, t: 0, acc: 0, live: false, end: mode === 'Get up' ? 5.6 : 4.8, clip: newClip(), prev: newClip(), figs, frame: 0, pending: null };
      if (mode === 'Upper body') for (const j of LEGS) figs[1].b.iM[j] = figs[1].b.iI[j] = 0;
      for (const [i, f] of figs.entries()) {
        f.carry = mode === 'Momentum' ? !!i : P.carry !== false;
        setFromClip(f.b, sample(mode, 0, S.clip));
      }
      return S;
    },
    update(S, dt, P, I) {
      if (S.t > S.end || (P.blocked && S.figs[0].saved)) Object.assign(S, this.init(P));
      // Input lasts a render frame. Keep its direction until a physics tick consumes it.
      if (I.pressed.has('Space') || I.mouse.clicked) {
        let dir = S.figs[0].b.x[2] < 80 ? 1 : -1;
        if (I.mouse.clicked) {
          const side = I.mouse.x >= 320 ? 1 : 0;
          dir = I.mouse.x - side * 320 > S.figs[side].b.x[2] ? -1 : 1;
        }
        S.pending = { bone: TARGETS[P.target] ?? 2, dir, force: 3600 * (P.force ?? 1) };
      }
      S.acc += Math.min(dt, 0.1);
      while (S.acc >= STEP) {
        S.acc -= STEP;
        sample(S.mode, S.t, S.clip);
        let hit = S.pending;
        S.pending = null;
        if (!S.live && !I.auto && !hit && S.frame >= Math.round(TS / STEP)) continue;
        if (!S.live && (S.frame >= Math.round(TS / STEP) || hit)) {
          startPhysics(S);
          if (!hit && S.mode !== 'Momentum') hit = { bone: TARGETS[P.target] ?? 2, dir: S.mode === 'Upper body' ? -1 : 1, force: 2400 * (P.force ?? 1) };
        }
        if (S.mode === 'Upper body' && I.auto && S.frame === 168 && !hit) hit = { bone: TARGETS[P.target], dir: 1, force: 2400 * P.force };
        for (const [i, f] of S.figs.entries()) {
          if (hit) {
            f.saved = null;
            shove(S, f, hit);
            S.end = Math.max(S.end, S.t + 3.2);
          }
          if (!S.live) setFromClip(f.b, S.clip);
          else if (f.saved) rise(f, S.t, i ? P.blend : 0);
          else advance(S, f, P, i);
          if (S.frame % 3 === 0) { f.trail.push([f.b.x[0], f.b.y[0], S.live]); if (f.trail.length > 140) f.trail.shift(); }
        }
        S.frame++;
        S.t = S.frame * STEP;
      }
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const lh = (H - 56) / 2;
      const ghost = S.live && (S.mode === 'Motors' || S.mode === 'Upper body' || (S.mode === 'Momentum' && S.t < TL + 0.3));
      const panels = S.figs.map((f, i) => panel(S, f, P, i));
      U.pair(ctx, H, panels, (c, w, t, b, i) => {
        const f = S.figs[i], body = f.b, tint = i ? C.good : C.bad;
        U.world(c, 0, t, w, b - t, { theme: 'castle', ground: true, line: FLOOR - t, seed: 2 });
        U.torch(c, 40, 118, S.t + i); U.torch(c, 280, 118, S.t + i + 1.7);
        // pelvis trail: gray while animated, tinted once the solver owns it
        for (const [x, y, live] of f.trail) { c.fillStyle = live ? U.mix(tint, C.bg, 0.35) : C.line; c.fillRect(Math.round(x / 2) * 2 - 1, Math.round(y / 2) * 2 - 1, 2, 2); }
        // what the animation wants
        if (ghost) {
          const g = fk(S.clip.x, S.clip.y, S.clip.a, S.clip.th, FKT);
          c.globalAlpha = 0.45;
          for (let j = 0; j < N; j++) {
            const [, , , , hl] = SPEC[j], ca = Math.cos(g.a[j]), sa = Math.sin(g.a[j]);
            U.pixelLine(c, g.x[j] - ca * hl, g.y[j] - sa * hl, g.x[j] + ca * hl, g.y[j] + sa * hl, C.ink, 2);
          }
          U.planet(c, g.x[3], g.y[3], 6, C.ink);
          c.globalAlpha = 1;
        }
        U.shadow(c, body.x[0], FLOOR, FLOOR - body.y[0] - 30, 26);
        const L = layer(i, 160, Math.round(lh));
        paintBody(L, body, tint, t);
        L.cv.getContext('2d').putImageData(L.img, 0, 0);
        U.blit(c, L.cv, 0, t, 320, L.h * 2);
        if (!S.live && S.mode !== 'Momentum' && S.t > TS - 0.4) {
          const j = TARGETS[P.target] ?? 2, dir = S.mode === 'Upper body' ? -1 : 1;
          const x = body.x[j], y = body.y[j];
          const distance = 18 + 86 * U.clamp((TS - S.t) / 0.4, 0, 1);
          U.arrow(c, x - dir * (distance + 26), y, x - dir * distance, y, C.accent, 3);
          U.circle(c, x, y, 4, C.accent, C.bg);
        }
        if (f.shove && S.t - f.shove.t < 0.25) {
          const sh = f.shove, k = S.t - sh.t;
          U.burst(c, sh.x - sh.dir * 10, sh.y, 10 + k * 30, C.accent, 7, sh.t);
          U.arrow(c, sh.x - sh.dir * 40, sh.y - 6, sh.x - sh.dir * 14, sh.y, C.accent, 3);
        }
        // debug: joints pulled apart, joints bent past their limit
        for (let j = 1; j < N; j++) {
          const [, p, ax, , hl, , lo, hi] = SPEC[j];
          const bx = body.x[j] - Math.cos(body.a[j]) * hl, by = body.y[j] - Math.sin(body.a[j]) * hl;
          const qx = body.x[p] + Math.cos(body.a[p]) * ax, qy = body.y[p] + Math.sin(body.a[p]) * ax, th = relAngle(body, j);
          if (Math.hypot(bx - qx, by - qy) > 2.5) { U.pixelLine(c, qx, qy, bx, by, C.yellow, 2); c.fillStyle = C.yellow; c.fillRect(Math.round(qx) - 2, Math.round(qy) - 2, 4, 4); }
          if (S.live && (th < lo - SLACK || th > hi + SLACK)) { c.fillStyle = C.yellow; const X = Math.round(bx / 2) * 2, Y = Math.round(by / 2) * 2; c.fillRect(X - 6, Y - 6, 4, 2); c.fillRect(X - 6, Y - 6, 2, 4); c.fillRect(X + 2, Y + 4, 4, 2); c.fillRect(X + 4, Y + 2, 2, 4); }
        }
        if (S.mode === 'Momentum' && S.live) {
          const x = f.landing ?? body.x[0];
          c.fillStyle = C.mute;
          for (let y = FLOOR - 105; y < FLOOR; y += 8) c.fillRect(f.startX - 1, y, 2, 3);
          U.pixelLine(c, f.startX, FLOOR + 15, x, FLOOR + 15, tint, 2);
          for (const tick of [f.startX, x]) U.pixelLine(c, tick, FLOOR + 10, tick, FLOOR + 20, tint, 2);
        }
        if (S.mode === 'Get up' && S.live) {
          if (P.blocked && f.landing != null) {
            U.pixelLine(c, 0, FLOOR - 88, w, FLOOR - 88, C.yellow, 4);
            U.tag(c, w / 2, FLOOR - 102, 'Low ceiling', C.yellow);
          }
          const fill = Math.min(1, f.rest / 0.5);
          U.pixelLine(c, 80, FLOOR + 16, 240, FLOOR + 16, C.line, 4);
          if (fill) U.pixelLine(c, 80, FLOOR + 16, 80 + 160 * fill, FLOOR + 16, C.accent, 4);
        }
      });
    },
  };

  define('ragdolls', {
    ...experiment,
    params: [
      { k: 'view', label: 'Compare', type: 'select', options: ['Momentum', 'Mass ratio', 'Joint limits', 'Motors'], v: 'Momentum', reset: true },
      { k: 'ratio', label: 'Left mass ratio', min: 1, max: 40, step: 1, v: 20, unit: ':1', reset: true },
      { k: 'carry', label: 'Copy velocity on both sides', type: 'bool', v: true, reset: true },
      motors, support, substeps,
    ],
    visible(p, P) {
      if (p === motors || p === support) return P.view === 'Motors';
      if (p.k === 'ratio') return P.view === 'Mass ratio';
      return p.k !== 'carry' || P.view !== 'Momentum';
    },
    help: (P) => ({
      Momentum: 'At the top of the jump both robots go limp without an extra push. Watch the hip trails. The ruler shows horizontal travel until the first floor contact. Press Space to add a shove.',
      'Mass ratio': 'Both robots get the same hit and have the same joint limits. Change how the left rig distributes mass. Yellow lines show joint gaps.',
      'Joint limits': 'Only the right robot limits its joint angles. Watch the knees and elbows after impact. Yellow brackets mark bends more than 14° outside their range.',
      Motors: 'The right robot tries to follow the ghost. Disable hip support to separate joint tracking from assisted balance.',
    })[P.view],
  });
  define('active-ragdolls', {
    ...experiment, mode: 'Motors',
    hint: 'Push both robots. On the right each joint tries to match the ghost. The hip support is a separate helper that lifts and steers the pelvis while a foot touches the ground. Turn it off to test the motors alone.',
    params: [motors, support, force, substeps],
  });
  define('physical-hit-reactions', {
    ...experiment, mode: 'Upper body',
    hint: 'Choose where the shove lands. Both robots use the same joint motors. Only the right one keeps its pelvis and legs on the walk cycle. Watch the distance between the hips and the ghost.',
    params: [target, force, motors, substeps],
  });
  define('balance-and-recovery', {
    ...experiment, mode: 'Get up',
    hint: 'The bar fills after half a second of quiet contact. The left robot snaps upright. The right one blends from its landing pose through a crouch. Block headroom to hold both down, then clear it. Shove again to interrupt.',
    params: [
      { k: 'blend', label: 'Time to stand', min: 0.2, max: 2, step: 0.1, v: 1.1, unit: ' s', reset: true },
      { k: 'blocked', label: 'Block headroom', type: 'bool', v: false },
      force,
    ],
  });
})();
