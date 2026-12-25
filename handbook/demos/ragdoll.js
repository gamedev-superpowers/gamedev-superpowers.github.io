// Ragdolls: one jointed robot, one solver and four pieces of slapstick.
// A cannon, a boxing glove, swinging sandbags and a knockout. Every bone is a rigid body in a 2D position-based solver
// (XPBD-style substeps): point joints, angle limits, contact with Coulomb friction, and stable PD motors that pull
// each joint toward the clip. Fixed 60 Hz step, deterministic.
(() => {
  const { U, define } = window.Demo;
  const { C } = U;
  const PI = Math.PI, TAU = 2 * PI, D = PI / 180;
  const wrap = (a) => a - TAU * Math.round(a / TAU);
  const smooth = (u) => { u = U.clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- skeleton
  const M = 62, G = 600;                    // px per metre and gravity: real gravity for a robot of 1.5 m
  const W = 640, H = 440, LANE = H / 2, HEAD = 28, FLOOR = LANE - 24;
  // Each body is a capsule along its local x axis, from -hl (joint with its parent) to +hl, in metres.
  // [name, parent, attach x on parent, rest angle to parent, hl, r, limit lo, limit hi, mass]
  const SPEC = [
    ['hips', -1, 0, 0, 0.08, 0.15, 0, 0, 11],
    ['chest', 0, 0.08, 0, 0.14, 0.18, -30 * D, 30 * D, 16],
    ['head', 1, 0.15, 0, 0.25, 0.27, -40 * D, 40 * D, 8],
    ['arm', 1, 0.07, PI, 0.09, 0.08, -170 * D, 70 * D, 2.6],
    ['forearm', 3, 0.09, 0, 0.1, 0.09, -140 * D, 0, 2.2],
    ['arm', 1, 0.07, PI, 0.09, 0.08, -170 * D, 70 * D, 2.6],
    ['forearm', 5, 0.09, 0, 0.1, 0.09, -140 * D, 0, 2.2],
    ['thigh', 0, -0.08, PI, 0.11, 0.1, -115 * D, 35 * D, 6],
    ['shin', 7, 0.11, 0, 0.11, 0.09, 0, 140 * D, 5],
    ['thigh', 0, -0.08, PI, 0.11, 0.1, -115 * D, 35 * D, 6],
    ['shin', 9, 0.11, 0, 0.11, 0.09, 0, 140 * D, 5],
  ];
  for (const s of SPEC) { s[2] *= M; s[4] *= M; s[5] *= M; }
  const N = SPEC.length, TOTAL = 70;
  const FAR = new Set([3, 4, 7, 8]);
  const LEGS = [0, 7, 8, 9, 10], SHINS = [8, 10];
  // the broken rig alternates heavy and light bodies, so every connected pair differs by the full ratio
  const HEAVY = new Set([0, 2, 4, 6, 8, 10]);
  // collision points per body in local coords: [x, y, radius]
  const POINTS = SPEC.map(([name, , , , hl, r]) => name === 'head' ? [[0.02 * M, 0, r]] : name === 'shin' ? [[-hl, 0, r], [hl, 0, r], [hl + 0.02 * M, -0.13 * M, 0.07 * M]] : [[-hl, 0, r], [hl, 0, r]]);

  // ---------------------------------------------------------------- poses: joint angles, returns the lean of the hips
  function poseFly(t, th) {
    th[1] = -0.12; th[2] = -0.55;
    th[3] = -2.75; th[4] = -0.2; th[5] = -2.85; th[6] = -0.1;
    th[7] = 0.3; th[8] = 0.3 + 0.1 * Math.sin(t * 16); th[9] = 0.42; th[10] = 0.15 - 0.1 * Math.sin(t * 16);
    return 0;
  }
  function poseProud(t, th) {
    const breath = Math.sin(t * 3.2) * 0.03;
    th[1] = -0.03 + breath; th[2] = -0.02 - breath;
    th[3] = 0.62; th[4] = -1.5; th[5] = 0.62; th[6] = -1.5;
    th[7] = -0.22; th[8] = 0.12; th[9] = 0.22; th[10] = 0.04;
    return 0;
  }
  const PACE = 1.3;
  function poseWalk(t, th) {
    const f = TAU * t * PACE;
    th[1] = 0.04; th[2] = -0.04;
    [[7, 8, 3, 4, f], [9, 10, 5, 6, f + PI]].forEach(([hip, knee, shoulder, elbow, p]) => {
      th[hip] = -0.12 - 0.55 * Math.sin(p); th[knee] = 0.12 + 0.9 * Math.max(0, Math.cos(p));
      th[shoulder] = 0.55 * Math.sin(p); th[elbow] = -0.55;
    });
    return 0.05;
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
  const blankPose = () => ({ x: new Float64Array(N), y: new Float64Array(N), a: new Float64Array(N) });
  const FKT = blankPose();
  // root height that puts the lowest foot point on the floor
  function standY(ra, th) {
    fk(0, 0, ra, th, FKT);
    let low = -1e9;
    for (const j of SHINS) for (const [lx, ly, r] of POINTS[j]) low = Math.max(low, FKT.y[j] + Math.sin(FKT.a[j]) * lx + Math.cos(FKT.a[j]) * ly + r);
    return FLOOR - low;
  }

  // ---------------------------------------------------------------- the clips: what the animation wants at time t
  const FUSE = 0.55, MUZZLE = [104, FLOOR - 74], SPEED = [420, -232], TOP = FUSE - SPEED[1] / G; // the ragdoll starts at the top of the arc
  const STEP_LENGTH = 66; // px per second that keep the feet of the walk in place
  const CLIPS = {
    cannon(t, c) {
      const u = Math.max(0, t - FUSE);
      poseFly(t, c.th);
      c.x = MUZZLE[0] + SPEED[0] * u; c.y = MUZZLE[1] + SPEED[1] * u + G / 2 * u * u;
      c.a = Math.atan2(SPEED[1] + G * u, SPEED[0]); c.stand = c.y;
    },
    proud(t, c) { c.a = -PI / 2 + poseProud(t, c.th); c.x = W / 2; c.y = c.stand = standY(c.a, c.th); },
    walk(t, c) { c.a = -PI / 2 + poseWalk(t, c.th); c.x = 60 + STEP_LENGTH * t; c.vx = STEP_LENGTH; c.y = c.stand = standY(c.a, c.th); },
  };
  const newClip = () => ({ x: 0, y: 0, a: 0, vx: 0, stand: 0, th: new Float64Array(N) });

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

  // ---------------------------------------------------------------- barrels and sandbags: round bodies that hit the robot and each other
  const ball = (x, y, r, mass, o = {}) => ({ x, y, r, a: 0, vx: 0, vy: 0, w: 0, iM: 1 / mass, iI: 2 / (mass * r * r), x0: x, y0: y, awake: false, ...o });
  function pushApart(b, balls, j, lx, ly, r) {
    for (const q of balls) {
      const ca = Math.cos(b.a[j]), sa = Math.sin(b.a[j]), rx = ca * lx - sa * ly, ry = sa * lx + ca * ly;
      const dx = q.x - b.x[j] - rx, dy = q.y - b.y[j] - ry, far = Math.hypot(dx, dy) || 1e-6, pen = r + q.r - far;
      if (pen <= 0) continue;
      const nx = dx / far, ny = dy / far, lam = pen / (wGen(b, j, rx, ry, nx, ny) + q.iM);
      nudge(b, j, rx, ry, -nx * lam, -ny * lam);
      q.x += nx * lam * q.iM; q.y += ny * lam * q.iM; q.awake = true;
      if (pen > 0.6) b.bump = { x: q.x - nx * q.r, y: q.y - ny * q.r, power: pen };
    }
  }
  function ballStep(balls, h) {
    for (const q of balls) {
      q.px = q.x; q.py = q.y;
      if (!q.awake) continue;
      q.vy += G * h; q.x += q.vx * h; q.y += q.vy * h; q.a += q.w * h;
    }
    for (let i = 0; i < balls.length; i++) for (let k = i + 1; k < balls.length; k++) {
      const p = balls[i], q = balls[k];
      if ((!p.awake && !q.awake) || p.rope) continue;
      const dx = q.x - p.x, dy = q.y - p.y, far = Math.hypot(dx, dy) || 1e-6, pen = p.r + q.r - far;
      if (pen <= 0) continue;
      if (pen > 0.05) p.awake = q.awake = true;
      const nx = dx / far * pen / 2, ny = dy / far * pen / 2;
      p.x -= nx; p.y -= ny; q.x += nx; q.y += ny;
    }
    for (const q of balls) if (q.awake) {
      if (q.rope) {
        const dx = q.x - q.rope[0], dy = q.y - q.rope[1], far = Math.hypot(dx, dy);
        q.x = q.rope[0] + dx / far * q.rope[2]; q.y = q.rope[1] + dy / far * q.rope[2];
      }
      q.floor = q.y + q.r > FLOOR;
      if (q.floor) q.y = FLOOR - q.r;
    }
  }
  function ballSpeeds(balls, h) {
    for (const q of balls) if (q.awake) {
      const fall = q.vy;
      q.vx = (q.x - q.px) / h; q.vy = (q.y - q.py) / h;
      const fast = Math.min(1, 700 / Math.hypot(q.vx, q.vy)); q.vx *= fast; q.vy *= fast;
      if (q.floor) { // bounce a little, and turn sliding into rolling
        if (fall > 90) q.vy = -fall * 0.32;
        const slip = q.vx - q.w * q.r, grip = U.clamp(slip, -G * 0.6 * h, G * 0.6 * h) / 3;
        q.vx -= grip; q.w += 2 * grip / q.r; q.vx *= Math.exp(-0.5 * h); q.w *= Math.exp(-0.5 * h);
      }
    }
  }

  function substep(b, h, c, strength, assist, balls) {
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
        const s = strength, M = TOTAL, oy = TAU * 2.5, ox = TAU * (c.vx ? 0.35 : 0.8), oa = TAU * (c.vx ? 1.2 : 2.5);
        b.vy[0] -= (s * M * G * h) / b.m[0];
        b.vy[0] += stablePD(b.vy[0], c.stand - b.y[0], s * M * oy * oy, s * 2 * M * oy, h, b.iM[0]);
        b.vx[0] += stablePD(b.vx[0] - c.vx, c.x - b.x[0], s * M * ox * ox, s * 2 * M * ox, h, b.iM[0]);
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
    ballStep(balls, h);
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
    // 5. barrels and bags, then floor contact with static friction
    if (balls.length) for (let j = 0; j < N; j++) if (b.iM[j]) for (const [lx, ly, r] of POINTS[j]) pushApart(b, balls, j, lx, ly, r);
    b.contacts.length = 0; b.support -= h;
    for (let j = 0; j < N; j++) for (const [lx, ly, r] of POINTS[j]) {
      if (!b.iM[j]) continue;
      const ca = Math.cos(b.a[j]), sa = Math.sin(b.a[j]), rx = ca * lx - sa * ly, ry = sa * lx + ca * ly;
      const x = b.x[j] + rx, push = U.clamp(x, r + 3, W - 3 - r) - x;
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
      if (j === 8 || j === 10) b.support = 0.2;
    }
    // 6. velocities from positions, then dynamic friction
    for (let j = 0; j < N; j++) {
      if (!b.iM[j]) continue;
      b.vx[j] = (b.x[j] - b.px[j]) / h; b.vy[j] = (b.y[j] - b.py[j]) / h; b.w[j] = wrap(b.a[j] - b.pa[j]) / h;
    }
    ballSpeeds(balls, h);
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

  // ---------------------------------------------------------------- the cape: a strip of cloth that hangs from the shoulders
  const ROWS = 8, LINK = 0.105 * M;
  const wide = (k) => (0.24 + 0.032 * k) * M;
  function shoulders(b) {
    const ux = Math.cos(b.a[1]), uy = Math.sin(b.a[1]), at = (up, side) => [b.x[1] + ux * up * M - uy * side * M, b.y[1] + uy * up * M + ux * side * M];
    return [at(0.17, -0.22), at(0.17, 0.02)];
  }
  // (vx, vy) = speed of the robot: a cape in flight starts out behind it.
  function newCape(b, vx = 0, vy = 0) {
    const fast = Math.hypot(vx, vy), [dx, dy] = fast ? [-vx / fast, -vy / fast] : [0, 1], rows = [];
    for (let k = 0; k < ROWS; k++) for (const [px, py] of shoulders(b)) { const x = px + dx * k * LINK, y = py + dy * k * LINK; rows.push({ x, y, px: x - vx * STEP, py: y - vy * STEP }); }
    return rows;
  }
  function capeStep(rows, b, t) {
    const pins = shoulders(b);
    rows.forEach((n, k) => {
      if (k < 2) { [n.x, n.y] = pins[k]; return; }
      const gust = (Math.sin(t * 2.3 + k * 0.4) + Math.sin(t * 5.1 + k)) * 14 - 26;
      const vx = (n.x - n.px) * 0.965 + gust * STEP * STEP * 4, vy = (n.y - n.py) * 0.965 + G * STEP * STEP * 0.8;
      n.px = n.x; n.py = n.y; n.x += vx; n.y += vy;
    });
    const link = (i, j, rest) => {
      const p = rows[i], q = rows[j], dx = q.x - p.x, dy = q.y - p.y, far = Math.hypot(dx, dy) || 1e-6, share = i < 2 ? 1 : 0.5, off = (far - rest) / far;
      if (i >= 2) { p.x += dx * off * 0.5; p.y += dy * off * 0.5; }
      q.x -= dx * off * share; q.y -= dy * off * share;
    };
    for (let pass = 0; pass < 8; pass++) {
      for (let k = 1; k < ROWS; k++) { link(k * 2 - 2, k * 2, LINK); link(k * 2 - 1, k * 2 + 1, LINK); if (pass % 2) link(k * 2, k * 2 + 1, wide(k)); }
      for (let k = 2; k < rows.length; k++) if (rows[k].y > FLOOR - 1) { rows[k].y = FLOOR - 1; rows[k].px = U.lerp(rows[k].px, rows[k].x, 0.4); }
    }
  }

  // ---------------------------------------------------------------- the demo
  const STEP = 1 / 60;
  const STILL = 0.32 * M; // slower than this counts as lying still
  const TARGETS = { Chest: 1, Head: 2, Forearm: 6 };
  const HITS = { Motors: [0.9, 2.7, 4.5, 6.3], 'Get up': [0.9] };
  const LENGTH = { Motors: 8, 'Get up': 5.8, 'Upper body': 8.6 };
  const PUNCH = 15000;

  function barrels() {
    return [[520, 0], [551, 0], [582, 0], [535.5, 1], [566.5, 1], [551, 2]].map(([x, level]) => ball(x, FLOOR - 15 - level * 26.9, 15, 3.5, { a: x }));
  }
  // Every bag swings toward the robot at the moment it gets there.
  function sandbags() {
    const rope = 106, beat = TAU * Math.sqrt(rope / G) * 1.036, spin = TAU / beat;
    return [0, 1, 2].map((k) => {
      const meet = 1.6 + k * beat, x = 60 + STEP_LENGTH * meet + 34, swing = 0.75 * Math.sin(spin * 1.6), speed = -0.75 * spin * Math.cos(spin * 1.6) * rope;
      return ball(x + Math.sin(swing) * rope, 22 + Math.cos(swing) * rope, 17, 34, { rope: [x, 22, rope], awake: true, vx: Math.cos(swing) * speed, vy: -Math.sin(swing) * speed });
    });
  }
  function figure(ratio, limits, balls) {
    return { b: rig(ratio, limits), balls, trail: [], puffs: [], gapPk: 0, rest: 0, m: { gap: 0, bent: 0, speed: 0, err: 0 }, shove: null, cape: null };
  }

  function copyMotion(b, j, now, was) {
    b.vx[j] = (now.x[j] - was.x[j]) / STEP;
    b.vy[j] = (now.y[j] - was.y[j]) / STEP;
    b.w[j] = wrap(now.a[j] - was.a[j]) / STEP;
    b.x[j] = now.x[j]; b.y[j] = now.y[j]; b.a[j] = now.a[j];
  }

  function startPhysics(S) {
    const c = S.clip;
    CLIPS[S.clipName](S.t - STEP, S.prev);
    const now = fk(c.x, c.y, c.a, c.th, blankPose()), was = fk(S.prev.x, S.prev.y, S.prev.a, S.prev.th, blankPose());
    for (const f of S.figs) {
      for (let j = 0; j < N; j++) copyMotion(f.b, j, now, f.carry ? was : now);
      f.startX = f.b.x[0];
      f.startSpeed = f.b.vx[0];
    }
    S.live = true;
  }

  function shove(S, f, hit) {
    const b = f.b, j = hit.bone, dir = hit.dir, rx = Math.cos(b.a[j]) * 3, ry = Math.sin(b.a[j]) * 3;
    impulse(b, j, rx, ry, dir * hit.force, -0.2 * hit.force);
    f.shove = { t: S.t, x: b.x[j] + rx, y: b.y[j] + ry, dir };
    f.rest = 0;
  }

  // Preserve the final root and local angles. Blend through a crouch, then extend the legs.
  // Both sides use the same standing pose on the same flat floor.
  const STAND = new Float64Array(N);
  function rise(S, f, duration) {
    const b = f.b, saved = f.saved, u = duration ? smooth((S.t - saved.t) / duration) : 1, bend = Math.sin(PI * u), th = f.risePose;
    poseProud(S.t, STAND);
    for (let j = 1; j < N; j++) th[j] = U.lerp(saved.th[j], STAND[j], u);
    for (const hip of [7, 9]) { th[hip] -= 0.9 * bend; th[hip + 1] += 1.3 * bend; }
    const a = -PI / 2 + wrap(saved.a + PI / 2) * (1 - u) + 0.35 * bend, pose = fk(saved.x, 0, a, th, FKT);
    let low = -Infinity;
    for (let j = 0; j < N; j++) for (const [x, y, r] of POINTS[j]) low = Math.max(low, pose.y[j] + Math.sin(pose.a[j]) * x + Math.cos(pose.a[j]) * y + r);
    // A second punch inherits the motion of the rise. The instantaneous cut has no
    // meaningful velocity and must not generate a launch impulse.
    for (let j = 0; j < N; j++) {
      pose.y[j] += FLOOR - low;
      copyMotion(b, j, pose, duration ? b : pose);
    }
    f.progress = u;
  }

  function advance(S, f, P, i) {
    const b = f.b, c = S.clip;
    if (S.mode === 'Upper body' && i === 1) {
      const target = fk(c.x, c.y, c.a, c.th, FKT);
      for (const j of LEGS) copyMotion(b, j, target, b);
    }
    const powered = S.mode === 'Upper body' || (S.mode === 'Motors' && i === 1), count = P.sub ?? 4;
    b.bump = null;
    for (let k = 0; k < count; k++) substep(b, STEP / count, c, powered ? P.strength : 0, P.assist ?? true, f.balls);
    if (b.bump && S.t - (f.pow?.t ?? -1) > 0.3) f.pow = { t: S.t, ...b.bump };
    f.m = measure(b, c);
    f.gapPk = Math.max(f.m.gap, f.gapPk);
    if (f.landing == null && b.contacts.length) {
      f.landing = b.x[0];
      if (S.clipName === 'cannon') for (let k = 0; k < 7; k++) f.puffs.push({ t: S.t, x: b.x[0] + (k - 3) * 9, y: FLOOR - 3, vx: (k - 3) * 22, vy: -12, r: 7, color: '#8f9a92' });
    }
    if (S.mode !== 'Get up') return;
    f.rest = b.contacts.length && f.m.speed < STILL ? f.rest + STEP : 0;
    if (f.rest >= 0.5 && !P.blocked) {
      f.saved = { t: S.t, a: b.a[0], x: b.x[0], th: Float64Array.from(b.a, (_, j) => j ? relAngle(b, j) : 0) };
      f.risePose = new Float64Array(N);
      f.progress = 0;
      S.end = Math.max(S.end, S.t + P.blend + 1.4);
    }
  }

  const fallen = (f) => f.balls.filter((q) => Math.hypot(q.x - q.x0, q.y - q.y0) > 8).length;
  function panel(S, f, P, i) {
    const good = i === 1, m = f.m;
    let label, verdict, caption, verdictGood;
    switch (S.mode) {
      case 'Momentum':
        label = f.carry ? 'pose and speed are copied' : 'only the pose is copied';
        verdict = S.live ? `starts at ${(f.startSpeed / M).toFixed(1)} m/s · hits ${fallen(f)} of 6 barrels` : 'still the animation';
        caption = f.carry ? 'Every body starts with the speed it had in the animation, so the flight goes on.' : 'The ragdoll starts in the right pose but with no speed. The robot drops as if a wire was cut.';
        break;
      case 'Mass ratio':
        label = good ? 'natural masses' : `${P.ratio}:1 between neighbors`;
        verdict = `joints open up to ${(f.gapPk / M * 100).toFixed(0)} cm`;
        caption = good ? 'Both robots weigh the same and use the same joints. Here no body is much heavier than its neighbor.' : 'A light body between two heavy ones passes each correction on slowly, so the joints come apart. More substeps help.';
        break;
      case 'Joint limits':
        label = good ? 'joints with limits' : 'joints that bend any way';
        verdict = `${m.bent} joints bent too far`;
        caption = good ? 'Each joint resists when it bends past its range.' : 'The joints hold together, but a knee can fold either way. Yellow corners mark the broken ones.';
        break;
      case 'Motors':
        label = good ? `motors at ${Math.round(P.strength * 100)}%${P.assist ? ', hips supported' : ''}` : 'limp';
        verdict = `${Math.round(m.err)}° away from the pose`;
        caption = good ? 'Each joint gives way to the punch, then turns back toward the pose. The faint robot shows that pose.' : 'Same body, same punches, no motors. Nothing brings the pose back.';
        break;
      case 'Upper body': {
        const drift = Math.hypot(f.b.x[0] - S.clip.x, f.b.y[0] - S.clip.y) / M;
        label = good ? 'physics above the waist only' : 'physics on the whole body';
        verdict = drift < 0.05 ? 'hips on time' : `hips ${Math.round(drift * 100)} cm off`;
        verdictGood = drift < 0.05;
        caption = good ? 'The bag rocks the chest and the head. The legs keep walking, so the feet land on time.' : 'The same hit moves the hips and breaks the step. The faint robot shows where the walk should be.';
        break;
      }
      case 'Get up':
        label = good ? 'gets up from where it landed' : 'jumps to the standing pose';
        verdict = f.saved ? (f.progress === 1 ? 'standing' : `getting up · ${Math.round(f.progress * 100)}%`) : f.rest >= 0.5 ? 'no room to stand' : S.live ? 'down' : 'standing';
        caption = good ? 'After half a second of rest, the robot unfolds from the pose it landed in.' : 'After half a second of rest, the robot is suddenly upright. Between two frames, everything moved.';
        break;
    }
    return { label, good, verdict, verdictGood, caption };
  }

  // ---------------------------------------------------------------- drawing
  const ORDER = [3, 4, 7, 8, 0, 9, 10, 1, 2, 5, 6];
  // The robot is turned a little toward you, so the shoulders and hips on the near side sit further left.
  const ASIDE = { 3: 0.16, 4: 0.16, 5: -0.17, 6: -0.17, 7: 0.09, 8: 0.09, 9: -0.09, 10: -0.09 };
  function robot(c, pose, o) {
    const parts = ORDER.map((j) => {
      const upright = Math.max(0, -Math.sin(pose.a[j < 7 ? 1 : 0]));
      return [SPEC[j][0], pose.x[j] + (ASIDE[j] || 0) * M * upright, pose.y[j], pose.a[j] + (j < 3 ? PI / 2 : -PI / 2), FAR.has(j)];
    });
    const rows = o.cape && Array.from({ length: ROWS }, (_, k) => [o.cape[k * 2].x, o.cape[k * 2].y, o.cape[k * 2 + 1].x, o.cape[k * 2 + 1].y]);
    U.doll(c, parts, { size: M, ...o, cape: rows });
  }
  function disc(c, x, y, r, color) {
    c.fillStyle = color;
    for (let row = -r; row < r; row += 2) { const half = Math.round(Math.sqrt(r * r - row * row) / 2) * 2; c.fillRect(Math.round(x) - half, Math.round(y + row), half * 2, 2); }
  }
  function smoke(c, S, f) {
    f.puffs = f.puffs.filter((p) => S.t - p.t < 0.9);
    for (const p of f.puffs) { const u = (S.t - p.t) / 0.9; c.globalAlpha = 0.75 * (1 - u); disc(c, p.x + p.vx * u, p.y + p.vy * u, Math.round(p.r * (0.7 + u)), p.color); }
    c.globalAlpha = 1;
  }
  // The glove waits outside the picture, on a spring.
  function glove(c, S, f, P) {
    const next = (HITS[S.mode] || []).find((t) => t > S.t && t - S.t < 0.2), since = f.shove ? S.t - f.shove.t : 9;
    let dir, reach, x, y;
    if (next && !(S.live && S.manual)) { dir = way(S, HITS[S.mode].indexOf(next)); reach = smooth(1 - (next - S.t) / 0.2); const j = TARGETS[P.target] ?? 1; x = f.b.x[j]; y = f.b.y[j]; }
    else if (since < 0.55) { dir = f.shove.dir; reach = 1 - smooth(since / 0.55); x = f.shove.x; y = f.shove.y; } else return;
    const wall = dir > 0 ? -46 : W + 46, gx = U.lerp(wall, x - dir * 34, reach), coils = 13;
    y = Math.min(y, FLOOR - 22);
    c.strokeStyle = '#aeb8c4'; c.lineWidth = 3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(wall, y);
    for (let k = 1; k <= coils; k++) c.lineTo(U.lerp(wall, gx - dir * 26, k / coils), y + (k % 2 ? 9 : -9) * (k < coils ? 1 : 0));
    c.stroke();
    U.prop(c, 'glove', gx, y + 22, 44, { face: dir });
  }
  const way = (S, k) => (S.mode === 'Motors' && k % 2 ? -1 : 1);

  function stage(c, S, P, i, w, h) {
    const f = S.figs[i], b = f.b, tint = i ? C.good : C.bad, outside = S.clipName === 'cannon';
    U.world(c, 0, HEAD, w, h - HEAD, { theme: outside ? 'night' : 'castle', ground: true, line: FLOOR - HEAD, seed: 2 });
    if (!outside) for (const x of [80, 400]) U.torch(c, x + 1, 112, S.t + i + x);
    const boom = S.t - FUSE;
    if (outside && boom > 0 && boom < 0.16) U.glow(c, MUZZLE[0] + 8, MUZZLE[1] - 6, 110, '#ffb14a', 0.9);
    // where the hips have been
    for (const [x, y, live] of f.trail) { c.fillStyle = live ? tint : '#dfe9f5'; c.globalAlpha = 0.7; c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    c.globalAlpha = 1;
    for (const q of f.balls) if (q.rope) {
      const [ax, ay] = q.rope, turn = Math.atan2(q.x - ax, q.y - ay);
      c.strokeStyle = '#c9b48a'; c.lineWidth = 3; c.beginPath(); c.moveTo(ax, ay); c.lineTo(q.x - Math.sin(turn) * 30, q.y - Math.cos(turn) * 30); c.stroke();
      U.shadow(c, q.x, FLOOR, 60, 30);
      U.prop(c, 'sandbag', q.x, q.y + 33, 66, { rot: -turn });
    }
    // what the animation wants
    if (S.live && (S.mode === 'Motors' || S.mode === 'Upper body' || (outside && !i && S.mode === 'Momentum' && S.t < TOP + 0.6))) {
      const p = { ...S.clip };
      robot(c, fk(p.x, p.y, p.a, p.th, FKT), { ghost: true, color: C.ink, alpha: 0.2 });
    }
    const seen = !outside || S.live || S.t >= FUSE;
    if (seen) {
      U.shadow(c, b.x[0], FLOOR, Math.max(0, FLOOR - b.y[0] - 30), 30);
      robot(c, b, { color: tint, cape: f.cape });
    }
    for (const q of f.balls) if (!q.rope) { if (q.x < W + 40) U.prop(c, 'barrel', q.x, q.y + 15, 30, { rot: q.a }); }
    if (outside) {
      const kick = boom > 0 ? Math.max(0, 1 - boom / 0.5) * 9 * Math.min(1, boom * 30) : 0;
      U.prop(c, 'cannon', 62 - kick, FLOOR, 96);
      if (boom < 0) { const x = 30 + 9 * (1 + boom / FUSE), y = FLOOR - 44; U.glow(c, x, y, 20, '#ffb14a', 0.8); U.burst(c, x, y, 5 + 3 * Math.abs(Math.sin(S.t * 40)), '#ffe9a8', 5, S.t * 9); }
    }
    smoke(c, S, f);
    glove(c, S, f, P);
    for (const hit of [f.pow, f.shove]) if (hit && S.t - hit.t < 0.22) { const k = (S.t - hit.t) / 0.22; U.burst(c, hit.x, hit.y, 14 + k * 26, k < 0.4 ? '#ffffff' : C.accent, 8, hit.t); }
    broken(c, S, b);
    if (S.mode === 'Get up' && S.live && !f.saved) {
      if (P.blocked && f.landing != null) { U.platform(c, b.x[0] - 130, FLOOR - 78, 260, 18); U.tag(c, b.x[0], FLOOR - 92, 'low ceiling', C.yellow); }
      if (b.contacts.length) for (let k = 0; k < 4; k++) { const a = S.t * 5 + k * PI / 2, x = b.x[2] + Math.cos(a) * 30, y = b.y[2] - 34 + Math.sin(a) * 8; c.fillStyle = '#ffd23c'; c.fillRect(Math.round(x) - 1, Math.round(y) - 3, 3, 7); c.fillRect(Math.round(x) - 3, Math.round(y) - 1, 7, 3); }
    }
    if (S.mode === 'Momentum' && Math.abs(S.t - TOP) < 0.13) U.tag(c, b.x[0], b.y[0] + 60, 'physics takes over', C.yellow);
  }
  // Joints pulled apart, and joints bent past their limit.
  function broken(c, S, b) {
    for (let j = 1; S.live && j < N; j++) {
      const [, p, ax, , hl, , lo, hi] = SPEC[j], th = relAngle(b, j);
      const bx = b.x[j] - Math.cos(b.a[j]) * hl, by = b.y[j] - Math.sin(b.a[j]) * hl, qx = b.x[p] + Math.cos(b.a[p]) * ax, qy = b.y[p] + Math.sin(b.a[p]) * ax;
      if (Math.hypot(bx - qx, by - qy) > 3) { U.pixelLine(c, qx, qy, bx, by, C.yellow, 2); c.fillStyle = C.yellow; c.fillRect(Math.round(qx) - 2, Math.round(qy) - 2, 4, 4); }
      if (th < lo - SLACK || th > hi + SLACK) { c.fillStyle = C.yellow; const x = Math.round(bx), y = Math.round(by); for (const s of [-1, 1]) { c.fillRect(x + s * 9 - 1, y + s * 9 - (s > 0 ? 6 : 0), 2, 7); c.fillRect(x + s * 9 - (s > 0 ? 6 : 0), y + s * 9 - 1, 7, 2); } }
    }
  }

  const substeps = { k: 'sub', label: 'Substeps per 60 Hz step', min: 1, max: 8, step: 1, v: 4, reset: true };
  const motors = { k: 'strength', label: 'Motor strength', min: 0, max: 1, step: 0.05, v: 0.8 };
  const support = { k: 'assist', label: 'Hip support', type: 'bool', v: true };
  const force = { k: 'force', label: 'Punch strength', min: 0.25, max: 2, step: 0.25, v: 1, unit: '×', reset: true };
  const target = { k: 'target', label: 'Your punch lands on', type: 'select', options: Object.keys(TARGETS), v: 'Chest', reset: true };
  const experiment = {
    h: H,
    fidelity: 'playable',
    play: { controls: 'Space to punch, or tap beside a robot to punch it from there', tap: 'Space' },
    init(P) {
      const mode = P.view || this.mode, clipName = mode === 'Motors' && !P.view || mode === 'Get up' ? 'proud' : mode === 'Upper body' ? 'walk' : mode === 'Motors' ? 'proud' : 'cannon';
      const balls = clipName === 'cannon' ? barrels : clipName === 'walk' ? sandbags : () => [];
      const figs = [figure(mode === 'Mass ratio' ? P.ratio : 0, mode !== 'Joint limits', balls()), figure(0, true, balls())];
      const S = { mode, clipName, t: 0, acc: 0, live: false, end: LENGTH[mode] ?? 4.2, clip: newClip(), prev: newClip(), figs, frame: 0, pending: null, manual: false };
      if (mode === 'Upper body') for (const j of LEGS) figs[1].b.iM[j] = figs[1].b.iI[j] = 0;
      CLIPS[clipName](0, S.clip);
      for (const [i, f] of figs.entries()) {
        f.carry = mode === 'Momentum' ? !!i : P.carry !== false;
        setFromClip(f.b, S.clip);
        f.cape = newCape(f.b);
      }
      return S;
    },
    update(S, dt, P, I) {
      if (S.t > S.end || (P.blocked && S.figs[0].saved)) Object.assign(S, this.init(P));
      // Input lasts a render frame. Keep its direction until a physics tick consumes it.
      if (I.pressed.has('Space') || I.mouse.clicked) {
        const x = S.figs[I.mouse.clicked && I.mouse.y > LANE ? 1 : 0].b.x[1];
        S.pending = { bone: TARGETS[P.target] ?? 1, dir: I.mouse.clicked ? (I.mouse.x > x ? -1 : 1) : x < W / 2 + 20 ? 1 : -1, force: PUNCH * (P.force ?? 1) };
        S.manual = true;
      }
      // Time slows down while physics takes over from the animation.
      const slow = S.mode === 'Momentum' && !S.manual && Math.abs(S.t - TOP) < 0.09;
      S.acc += Math.min(dt, 0.1) * (slow ? 0.2 : 1);
      while (S.acc >= STEP) {
        S.acc -= STEP;
        this.tick(S, P);
      }
    },
    tick(S, P) {
      CLIPS[S.clipName](S.t, S.clip);
      let hit = S.pending;
      S.pending = null;
      const plan = HITS[S.mode] || [], k = plan.findIndex((t) => Math.round(t / STEP) === S.frame);
      if (!hit && !S.manual && k >= 0) hit = { bone: TARGETS[P.target] ?? 1, dir: way(S, k), force: PUNCH * (P.force ?? 1) };
      const start = S.clipName === 'cannon' ? S.t >= TOP : S.clipName === 'walk';
      if (!S.live && (start || hit)) startPhysics(S);
      if (S.clipName === 'cannon' && S.frame === Math.ceil(FUSE / STEP)) for (const f of S.figs) {
        setFromClip(f.b, S.clip); f.cape = newCape(f.b, ...SPEED);
        for (let n = 0; n < 12; n++) f.puffs.push({ t: S.t + n * 0.012, x: MUZZLE[0] + 4, y: MUZZLE[1] - 4, vx: 20 + 70 * U.hash(n, 1), vy: -10 - 60 * U.hash(n, 2), r: 8 + 7 * U.hash(n, 3), color: n % 3 ? '#c4ccd6' : '#8d99ab' });
      }
      for (const [i, f] of S.figs.entries()) {
        if (hit) {
          f.saved = null;
          shove(S, f, hit);
          S.end = Math.max(S.end, S.t + 3.4);
        }
        if (!S.live) setFromClip(f.b, S.clip);
        else if (f.saved) rise(S, f, i ? P.blend : 0);
        else advance(S, f, P, i);
        capeStep(f.cape, f.b, S.t + i);
        if (S.clipName === 'cannon' && S.t > FUSE && S.frame % 3 === 0 && f.trail.length < 60 && f.landing == null) f.trail.push([f.b.x[0], f.b.y[0], S.live]);
      }
      S.frame++;
      S.t = S.frame * STEP;
    },
    draw(ctx, S, P) {
      U.clear(ctx, H);
      U.lanes(ctx, H, S.figs.map((f, i) => panel(S, f, P, i)), (c, w, h, i) => stage(c, S, P, i, w, h));
    },
  };

  define('ragdolls', {
    ...experiment,
    params: [
      { k: 'view', label: 'Compare', type: 'select', options: ['Momentum', 'Mass ratio', 'Joint limits', 'Motors'], v: 'Momentum', reset: true },
      { k: 'ratio', label: 'Top mass ratio', min: 1, max: 40, step: 1, v: 20, unit: ':1', reset: true },
      { k: 'carry', label: 'Copy the speed on both sides', type: 'bool', v: true, reset: true },
      motors, support, substeps,
    ],
    visible(p, P) {
      if (p === motors || p === support) return P.view === 'Motors';
      if (p.k === 'ratio') return P.view === 'Mass ratio';
      return p.k !== 'carry' || (P.view !== 'Momentum' && P.view !== 'Motors');
    },
    help: (P) => ({
      Momentum: 'The cannon fires the same animation twice. At the top of the arc both robots become ragdolls. The dots show the path of the hips.',
      'Mass ratio': 'Both robots fly into the barrels with the same joints and the same total weight. Only the top one has heavy bodies next to light ones. Yellow lines show joints that came apart.',
      'Joint limits': 'Only the bottom robot limits how far its joints bend. Watch the knees and elbows after the crash.',
      Motors: 'The bottom robot tries to hold the pose of the faint one. Turn hip support off to see how much of the balance comes from it.',
    })[P.view],
  });
  define('active-ragdolls', {
    ...experiment, mode: 'Motors',
    hint: 'The same punches hit both robots. In the bottom one, each joint has a motor that turns it back toward the faint pose. Hip support is a separate helper that keeps the hips up while a foot touches the ground. Turn it off to test the motors alone.',
    params: [motors, support, force, substeps],
  });
  define('physical-hit-reactions', {
    ...experiment, mode: 'Upper body',
    hint: 'Both robots walk through the same sandbags with the same joint motors. In the bottom one the hips and legs stay on the animation, and only the upper body is physics.',
    params: [target, { ...force, v: 0.25 }, motors, substeps],
  });
  define('balance-and-recovery', {
    ...experiment, mode: 'Get up',
    hint: 'One punch, and both robots wait until they lie still for half a second. Then the top one is simply upright, while the bottom one blends from the pose it landed in. Put a low ceiling above them, and both have to wait.',
    params: [
      { k: 'blend', label: 'Time to get up', min: 0.2, max: 2, step: 0.1, v: 1.1, unit: ' s', reset: true },
      { k: 'blocked', label: 'Low ceiling', type: 'bool', v: false },
      force,
    ],
  });

  // The robot itself, for other animation demos and for the films.
  window.Demo.Robot = { M, STEP, fk, blankPose, poseFly, poseProud, poseWalk, newCape, capeStep, draw: robot };
})();
