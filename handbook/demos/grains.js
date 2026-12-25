// Choosing an engine: test the hardest part of the game first. The same sand, water and crates fall into two worlds. The left one
// treats everything as rigid bodies, as a ready-made engine would. The right one is a grid where every cell is a grain, and it
// knows nothing else. Both are really computed and timed, and neither passes all three tests.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const W = U.W, WW = 312, WH = 285, CELL = 1.5, CW = WW / CELL, CH = WH / CELL, TAU = Math.PI * 2;
  const LEFT = 4, RIGHT = 324, TOP = 4, AT = [LEFT, RIGHT];
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const SAND = 2, WATER = 3, WOOD = 4, BUDGET = 4, NEED = 12000, CRATE = 24;
  // Stone, the same in both worlds: x, y, width, height.
  const STONE = [[0, 270, WW, 30], [126, 237, 60, 33], [0, 168, 63, 12], [249, 138, 63, 12]];

  // ---------------------------------------------------------------- world one: rigid bodies, solved with impulses
  const G = 360, R = 0.9, SPAN = 2 * R, GX = Math.ceil(WW / SPAN) + 1, GY = Math.ceil((WH + 20) / SPAN) + 1, MOST = 16000, FIRM = 0.15;
  const box = (x, y, hw, hh, a = 0, solid = false) => ({ x, y, hw, hh, a, vx: 0, vy: 0, w: 0, im: solid ? 0 : 1 / (hw * hh * 4), ii: solid ? 0 : 3 / (hw * hh * 4 * (hw * hw + hh * hh)), c: Math.cos(a), s: Math.sin(a), id: 0 });
  function bodies() {
    const walls = [box(-20, WH / 2, 20, 600, 0, true), box(WW + 20, WH / 2, 20, 600, 0, true), ...STONE.map(([x, y, w, h]) => box(x + w / 2, y + h / 2, w / 2, h / 2, 0, true))]; walls.forEach((b, k) => { b.id = k; });
    const near = new Uint8Array(GX * GY); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const x = i * SPAN, y = j * SPAN; if (x < 5 || x > WW - 7 || STONE.some(([a, b, w, h]) => x > a - 5 && x < a + w + 5 && y > b - 9 && y < b + h + 5)) near[j * GX + i] = 1; }
    const f = () => new Float32Array(MOST), many = MOST * 4, g = () => new Float32Array(many);
    return { n: 0, x: f(), y: f(), vx: f(), vy: f(), kind: new Uint8Array(MOST), shade: new Uint8Array(MOST), cell: new Int32Array(MOST), next: new Int32Array(MOST), head: new Int32Array(GX * GY), near, walls, crates: [], ids: 10,
      ca: new Int32Array(many), cb: new Int32Array(many), nx: g(), ny: g(), bias: g(), jn: g(), jt: g(), mu: g(), oldB: new Int32Array(many), oldN: g(), oldT: g(), from: new Int32Array(MOST + 1), oldFrom: new Int32Array(MOST + 1), oldCount: 0, kept: new Map(), ms: 0 };
  }
  const cellOf = (x, y) => clamp(Math.floor(y / SPAN), 0, GY - 1) * GX + clamp(Math.floor(x / SPAN), 0, GX - 1);
  function addGrain(w, x, y, kind, vy) {
    if (w.n >= MOST || STONE.some(([a, b, q, h]) => x > a - R && x < a + q + R && y > b - R && y < b + h + R)) return false;
    const c = cellOf(x, y); for (const d of [0, 1, -1, GX, -GX, GX + 1, GX - 1, 1 - GX, -GX - 1]) for (let k = c + d >= 0 && c + d < GX * GY ? w.head[c + d] - 1 : -1; k >= 0; k = w.next[k]) if ((w.x[k] - x) ** 2 + (w.y[k] - y) ** 2 < SPAN * SPAN * 0.8) return false;
    const k = w.n++; w.x[k] = x; w.y[k] = y; w.vx[k] = (Math.random() - 0.5) * 12; w.vy[k] = vy; w.kind[k] = kind; w.shade[k] = Math.random() * 255; w.next[k] = w.head[c] - 1; w.head[c] = k + 1; return true;
  }
  function addCrate(w, x, y, a = 0) { if (w.crates.length > 23) return false; const b = box(x, y, CRATE / 2, CRATE / 2, a); b.id = w.ids++; w.crates.push(b); return true; }
  // Two boxes: the axis with the least overlap, then the corners of one box cut to the side of the other.
  function clash(A, B, out) {
    let best = 1e9, nx = 0, ny = 0, face; const dx = B.x - A.x, dy = B.y - A.y;
    for (let k = 0; k < 4; k++) {
      const O = k < 2 ? A : B, ax = k & 1 ? -O.s : O.c, ay = k & 1 ? O.c : O.s, d = dx * ax + dy * ay;
      const ra = A.hw * Math.abs(A.c * ax + A.s * ay) + A.hh * Math.abs(-A.s * ax + A.c * ay), rb = B.hw * Math.abs(B.c * ax + B.s * ay) + B.hh * Math.abs(-B.s * ax + B.c * ay), over = ra + rb - Math.abs(d);
      if (over <= -0.3) return; if (over < best - (k < 2 ? 0 : 0.3)) { best = over; const sign = d < 0 ? -1 : 1; nx = ax * sign; ny = ay * sign; face = k; }
    }
    const O = face < 2 ? A : B, Q = face < 2 ? B : A, out1 = face < 2 ? 1 : -1, fx = nx * out1, fy = ny * out1; // O's side, facing Q
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j], id) => ({ x: Q.x + Q.c * Q.hw * i - Q.s * Q.hh * j, y: Q.y + Q.s * Q.hw * i + Q.c * Q.hh * j, id }));
    let low = 0, worst = 1e9; for (let k = 0; k < 4; k++) { const p = pts[k], q = pts[(k + 1) % 4], d = (p.x + q.x) * fx + (p.y + q.y) * fy; if (d < worst) { worst = d; low = k; } }
    const tx = -fy, ty = fx, half = face & 1 ? O.hw : O.hh, deep = face & 1 ? O.hh : O.hw, mid = O.x * tx + O.y * ty; let p = pts[low], q = pts[(low + 1) % 4]; const tp = p.x * tx + p.y * ty - mid, tq = q.x * tx + q.y * ty - mid;
    const cut = (t) => { const v = clamp(t, -half, half), u = Math.abs(tq - tp) < 1e-6 ? 0 : (v - tp) / (tq - tp); return [p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u]; };
    [tp, tq].forEach((t, k) => { const [x, y] = cut(t), gap = (x - O.x) * fx + (y - O.y) * fy - deep; if (gap < 0.3) out.push({ A, B, x, y, nx, ny, depth: -gap, key: A.id * 4096 + B.id * 8 + k, jn: 0, jt: 0 }); });
  }
  function push(b, jx, jy, rx, ry, sign) { b.vx += sign * jx * b.im; b.vy += sign * jy * b.im; b.w += sign * (rx * jy - ry * jx) * b.ii; }
  const GRAIN = 1 / 14; // one over the weight of a grain
  function stepBodies(w, dt) {
    const t0 = performance.now(), { x, y, vx, vy, head, next, cell, ca, cb, nx, ny, bias, jn, jt, mu, from, oldFrom, oldB, oldN, oldT } = w, n = w.n, all = w.crates;
    head.fill(0); for (let k = 0; k < n; k++) { vy[k] = Math.min(vy[k] + G * dt, 270); const c = cellOf(x[k], y[k]); cell[k] = c; next[k] = head[c] - 1; head[c] = k + 1; }
    // Which grains touch, with what each contact carried on the last step.
    let m = 0; const many = ca.length, inv = 1 / dt;
    for (let a = 0; a < n; a++) {
      from[a] = m; const c = cell[a], ax = x[a], ay = y[a], first = a < w.oldCount ? oldFrom[a] : 0, last = a < w.oldCount ? oldFrom[a + 1] : 0;
      for (let row = -GX; row <= GX; row += GX) for (let d = -1; d <= 1; d++) {
        const q = c + row + d; if (q < 0 || q >= head.length) continue;
        for (let b = head[q] - 1; b >= 0; b = next[b]) {
          if (b <= a) continue; const dx = x[b] - ax, dy = y[b] - ay, r2 = dx * dx + dy * dy; if (r2 >= SPAN * SPAN || m >= many) continue;
          const r = Math.sqrt(r2) || 1e-3; ca[m] = a; cb[m] = b; nx[m] = dx / r; ny[m] = dy / r; bias[m] = Math.min(FIRM * inv * Math.max(0, SPAN - r - 0.12), 60); mu[m] = w.kind[a] === WATER || w.kind[b] === WATER ? 0 : 0.6; jn[m] = jt[m] = 0;
          for (let o = first; o < last; o++) if (oldB[o] === b) { jn[m] = oldN[o]; jt[m] = oldT[o]; break; } m++;
        }
      }
    }
    from[n] = m;
    for (let k = 0; k < m; k++) { const a = ca[k], b = cb[k], px = nx[k] * jn[k] - ny[k] * jt[k], py = ny[k] * jn[k] + nx[k] * jt[k]; vx[a] -= px; vy[a] -= py; vx[b] += px; vy[b] += py; }
    // Grains against stone and crates.
    const side = [];
    const touch = (b, k) => {
      const dx = x[k] - b.x, dy = y[k] - b.y, lx = b.c * dx + b.s * dy, ly = -b.s * dx + b.c * dy; if (Math.abs(lx) > b.hw + R || Math.abs(ly) > b.hh + R) return; let px, py, depth;
      const ix = b.hw - Math.abs(lx), iy = b.hh - Math.abs(ly);
      if (ix >= 0 && iy >= 0) { if (ix < iy) { px = Math.sign(lx) || 1; py = 0; depth = ix + R; } else { px = 0; py = Math.sign(ly) || 1; depth = iy + R; } } else { const ex = lx - clamp(lx, -b.hw, b.hw), ey = ly - clamp(ly, -b.hh, b.hh), e = Math.hypot(ex, ey); if (e >= R) return; px = ex / e; py = ey / e; depth = R - e; }
      const wx = b.c * px - b.s * py, wy = b.s * px + b.c * py; side.push({ b, k, nx: wx, ny: wy, rx: dx - wx * R, ry: dy - wy * R, bias: Math.min(FIRM * inv * Math.max(0, depth - 0.1), 60), mu: w.kind[k] === WATER ? 0 : 0.6, jn: 0, jt: 0 });
    };
    for (let k = 0; k < n; k++) if (w.near[cell[k]]) for (const b of w.walls) if (Math.abs(x[k] - b.x) < b.hw + R && Math.abs(y[k] - b.y) < b.hh + R) touch(b, k);
    for (const b of all) { b.vy += G * dt; const r = (Math.abs(b.c) + Math.abs(b.s)) * b.hw + R, i0 = clamp(Math.floor((b.x - r) / SPAN), 0, GX - 1), i1 = clamp(Math.floor((b.x + r) / SPAN), 0, GX - 1), j0 = clamp(Math.floor((b.y - r) / SPAN), 0, GY - 1), j1 = clamp(Math.floor((b.y + r) / SPAN), 0, GY - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = head[j * GX + i] - 1; k >= 0; k = next[k]) touch(b, k); }
    const hard = []; for (let i = 0; i < all.length; i++) { for (const s of w.walls) clash(s, all[i], hard); for (let j = i + 1; j < all.length; j++) if (Math.abs(all[i].x - all[j].x) < 36 && Math.abs(all[i].y - all[j].y) < 36) clash(all[i], all[j], hard); }
    for (const c of hard) {
      const { A, B } = c; c.ax = c.x - A.x; c.ay = c.y - A.y; c.bx = c.x - B.x; c.by = c.y - B.y; const cr = (rx, ry, X, Y) => rx * Y - ry * X, tx = -c.ny, ty = c.nx;
      c.kn = 1 / (A.im + B.im + cr(c.ax, c.ay, c.nx, c.ny) ** 2 * A.ii + cr(c.bx, c.by, c.nx, c.ny) ** 2 * B.ii); c.kt = 1 / (A.im + B.im + cr(c.ax, c.ay, tx, ty) ** 2 * A.ii + cr(c.bx, c.by, tx, ty) ** 2 * B.ii); c.bias = c.depth > 0 ? Math.min(FIRM * inv * Math.max(0, c.depth - 0.25), 60) : c.depth * inv;
      const o = w.kept.get(c.key); if (o) { c.jn = o.jn; c.jt = o.jt; const px = c.nx * c.jn + tx * c.jt, py = c.ny * c.jn + ty * c.jt; push(A, px, py, c.ax, c.ay, -1); push(B, px, py, c.bx, c.by, 1); }
    }
    // Eight rounds that also push overlapping bodies apart, then the move, then two rounds that take that push out of the speed.
    for (let turn = 0; turn < 10; turn++) {
      const firm = turn < 8 ? 1 : 0;
      if (turn === 8) {
        for (let k = 0; k < n; k++) { x[k] = clamp(x[k] + vx[k] * dt, R, WW - R); y[k] += vy[k] * dt; }
        for (const b of all) { b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; b.c = Math.cos(b.a); b.s = Math.sin(b.a); }
      }
      for (let k = 0; k < m; k++) {
        const a = ca[k], b = cb[k], X = nx[k], Y = ny[k]; let dx = vx[b] - vx[a], dy = vy[b] - vy[a]; const was = jn[k], now = Math.max(0, was + 0.5 * (bias[k] * firm - dx * X - dy * Y)), d = now - was; jn[k] = now; vx[a] -= X * d; vy[a] -= Y * d; vx[b] += X * d; vy[b] += Y * d;
        const lim = mu[k] * now; if (lim > 0 || jt[k] !== 0) { dx = vx[b] - vx[a]; dy = vy[b] - vy[a]; const wt = jt[k], nt = Math.max(-lim, Math.min(lim, wt - 0.5 * (dy * X - dx * Y))), e = nt - wt; jt[k] = nt; vx[a] += Y * e; vy[a] -= X * e; vx[b] -= Y * e; vy[b] += X * e; }
      }
      for (const s of side) {
        const { b, k } = s, kn = 1 / (GRAIN + b.im), vX = () => vx[k] - b.vx + b.w * s.ry, vY = () => vy[k] - b.vy - b.w * s.rx; let was = s.jn; s.jn = Math.max(0, was + kn * (s.bias * firm - vX() * s.nx - vY() * s.ny)); let d = s.jn - was; vx[k] += s.nx * d * GRAIN; vy[k] += s.ny * d * GRAIN; push(b, s.nx * d, s.ny * d, s.rx, s.ry, -1);
        const lim = s.mu * s.jn; was = s.jt; s.jt = clamp(was - kn * (vY() * s.nx - vX() * s.ny), -lim, lim); d = s.jt - was; vx[k] -= s.ny * d * GRAIN; vy[k] += s.nx * d * GRAIN; push(b, -s.ny * d, s.nx * d, s.rx, s.ry, -1);
      }
      for (const c of hard) {
        const { A, B } = c, vX = () => B.vx - B.w * c.by - A.vx + A.w * c.ay, vY = () => B.vy + B.w * c.bx - A.vy - A.w * c.ax; let was = c.jt; const lim = 0.5 * c.jn, tx = -c.ny, ty = c.nx; c.jt = clamp(was - c.kt * (vX() * tx + vY() * ty), -lim, lim); let d = c.jt - was; push(A, tx * d, ty * d, c.ax, c.ay, -1); push(B, tx * d, ty * d, c.bx, c.by, 1);
        was = c.jn; c.jn = Math.max(0, was + c.kn * ((firm || c.bias < 0 ? c.bias : 0) - vX() * c.nx - vY() * c.ny)); d = c.jn - was; push(A, c.nx * d, c.ny * d, c.ax, c.ay, -1); push(B, c.nx * d, c.ny * d, c.bx, c.by, 1);
      }
    }
    for (let k = 0; k < n; k++) if (w.kind[k] !== WATER && vx[k] * vx[k] + vy[k] * vy[k] < 1600) { vx[k] *= 0.5; vy[k] *= 0.5; } // slow grains come to rest
    w.kept.clear(); for (const c of hard) w.kept.set(c.key, c); w.oldFrom = from; w.from = oldFrom; w.oldB = cb; w.cb = oldB; w.oldN = jn; w.jn = oldN; w.oldT = jt; w.jt = oldT; w.oldCount = n; w.touching = m;
    return performance.now() - t0;
  }

  // ---------------------------------------------------------------- world two: a grid, where each grain looks at the cells below it
  function cells() { const w = { type: new Uint8Array(CW * CH), color: new Uint32Array(CW * CH), n: 0, flip: 0, seed: 7919, awake: new Uint8Array(CH).fill(1), later: new Uint8Array(CH), ms: 0 }; for (const [x, y, q, h] of STONE) for (let j = Math.round(y / CELL); j < Math.min(CH, Math.round((y + h) / CELL)); j++) for (let i = Math.round(x / CELL); i < Math.round((x + q) / CELL); i++) w.type[j * CW + i] = 1; return w; }
  function addCell(w, x, y, kind, color) { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); if (i < 0 || j < 0 || i >= CW || j >= CH || w.type[j * CW + i]) return false; w.type[j * CW + i] = kind; w.color[j * CW + i] = color; w.awake[j] = 1; if (kind !== WOOD) w.n++; return true; }
  // A row where nothing could move on the last pass is skipped until something near it moves again.
  function stepCells(w) {
    const t0 = performance.now(), { type, color } = w; let seed = w.seed;
    for (let pass = 0; pass < 3; pass++) {
      w.flip ^= 1; const awake = w.awake, next = w.later; next.fill(0);
      for (let j = CH - 2; j >= 0; j--) {
        if (!awake[j]) continue; let moved = false, unsure = false;
        for (let q = 0; q < CW; q++) {
          const i = w.flip ? q : CW - 1 - q, k = j * CW + i, t = type[k]; if (t < 2) continue; const below = k + CW, u = type[below]; let to = -1;
          if (u === 0 || (u === WATER && t !== WATER)) to = below;
          else {
            seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; const d = seed & 1 ? 1 : -1, stay = t === WATER ? 0 : t === WOOD ? 166 : 51;
            for (let e = d, z = 0; z < 2; z++, e = -d) { if (i + e < 0 || i + e >= CW) continue; const v = type[below + e], beside = type[k + e]; if ((v === 0 || (v === WATER && t !== WATER)) && (beside === 0 || beside === WATER)) { if (((seed >>> (8 + z * 8)) & 255) < stay) unsure = true; else { to = below + e; break; } } }
            if (to < 0 && t === WATER) { for (let r = 1; r <= 5; r++) { const z = i + d * r; if (z < 0 || z >= CW || type[k + d * r] !== 0) break; to = k + d * r; if (type[to + CW] === 0) break; } if (to < 0) unsure = true; }
          }
          if (to >= 0) { const c = color[k]; type[k] = type[to]; color[k] = color[to]; type[to] = t; color[to] = c; moved = true; }
        }
        if (moved) next[j + 1] = next[j] = next[Math.max(0, j - 1)] = awake[Math.max(0, j - 1)] = 1; else if (unsure) next[j] = 1;
      }
      w.awake = next; w.later = awake;
    }
    w.seed = seed; return performance.now() - t0;
  }

  // ---------------------------------------------------------------- the picture both worlds start from
  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), LAMP = [156, 40];
  const lit = (x, y) => clamp(1.15 / (1 + ((x - LAMP[0]) ** 2 + (y - LAMP[1]) ** 2) / 9500), 0, 1);
  function canvas(w, h, often) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', often ? { willReadFrequently: true } : undefined); }
  function crate(c, s) {
    c.fillStyle = '#7a4a26'; c.fillRect(0, 0, s, s); const u = s / 16; for (let k = 0; k < 4; k++) { c.fillStyle = ['#c98a4b', '#bb7b3e', '#d0935a', '#b97a3f'][k]; c.fillRect(u, u + k * 3.5 * u, 14 * u, 3 * u); }
    c.save(); c.beginPath(); c.rect(0, 0, s, s); c.clip(); c.strokeStyle = '#8a5429'; c.lineWidth = 3.4 * u; c.beginPath(); c.moveTo(0, s); c.lineTo(s, 0); c.stroke(); c.strokeStyle = '#e2a768'; c.lineWidth = 2 * u; c.stroke(); c.restore();
    c.strokeStyle = '#e8b174'; c.lineWidth = 2 * u; c.strokeRect(u, u, s - 2 * u, s - 2 * u); c.strokeStyle = '#6b3f1f'; c.lineWidth = u * 0.8; c.strokeRect(u * 0.4, u * 0.4, s - u * 0.8, s - u * 0.8); c.fillStyle = '#5a3418'; for (const i of [2, 14]) for (const j of [2, 14]) c.fillRect(i * u - u / 2, j * u - u / 2, u, u);
  }
  function scenery(c, k) {
    c.save(); c.scale(k, k); let g = c.createLinearGradient(0, 0, 0, 262); [[0, '#0d1034'], [0.45, '#2b2560'], [0.75, '#7a3f78'], [1, '#e08a5e']].forEach(([a, b]) => g.addColorStop(a, b)); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
    for (let n = 0; n < 90; n++) { const s = U.hash(n, 3) ** 3 * 1.3 + 0.5; c.globalAlpha = 0.35 + 0.6 * U.hash(n, 4); c.fillStyle = '#fff3dc'; c.fillRect(U.hash(n, 1) * WW, U.hash(n, 2) * 150, s, s); } c.globalAlpha = 1;
    g = c.createRadialGradient(252, 52, 10, 252, 52, 80); g.addColorStop(0, '#ffe9c066'); g.addColorStop(1, '#ffe9c000'); c.fillStyle = g; c.fillRect(150, 0, 162, 150); c.fillStyle = '#ffeecb'; c.beginPath(); c.arc(252, 52, 19, 0, TAU); c.fill(); c.fillStyle = '#ecd2a4'; for (const [x, y, r] of [[246, 47, 4], [258, 57, 5], [255, 44, 2.4]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    // pyramids, dunes, then two rows of columns
    for (const [x, y, r, a, b] of [[88, 170, 62, '#8a4a72', '#5a3266'], [140, 196, 38, '#7d4470', '#4f2d5e'], [226, 184, 50, '#844871', '#553064']]) { c.fillStyle = b; c.beginPath(); c.moveTo(x - r, 250); c.lineTo(x, y); c.lineTo(x + r, 250); c.fill(); c.fillStyle = a; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r, 250); c.lineTo(x + r * 0.2, 250); c.fill(); }
    for (const [y, a, f, p, col] of [[226, 9, 0.021, 1, '#5b2f5c'], [243, 8, 0.03, 3, '#432450']]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, WH); for (let x = 0; x <= WW; x += 3) c.lineTo(x, y + Math.sin(x * f + p) * a + Math.sin(x * f * 2.3) * a * 0.3); c.lineTo(WW, WH); c.fill(); }
    for (const x of [14, 42, 262, 290]) { const top = x < 100 ? 180 : 150; g = c.createLinearGradient(x - 7, 0, x + 8, 0); x < 100 ? (g.addColorStop(0, '#2c1b3c'), g.addColorStop(1, '#6d4453')) : (g.addColorStop(0, '#6d4453'), g.addColorStop(1, '#2c1b3c')); c.fillStyle = g; c.fillRect(x - 6, top, 13, 100); c.fillStyle = '#7d5058'; c.fillRect(x - 9, top, 19, 5); c.fillStyle = '#00000030'; for (let y = top + 16; y < 270; y += 17) c.fillRect(x - 6, y, 13, 1.4); }
    for (const [x, y, w, h] of STONE) {
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let j = 0; j * 11 < h; j++) for (let i = -1; i * 20 < w + 20; i++) { const bx = x + i * 20 + (j % 2) * 10, by = y + j * 11, v = lit(bx + 10, by) * 0.95 + 0.16, n = 0.86 + 0.2 * U.hash(i, j, x + 1); c.fillStyle = `rgb(${[196, 150, 118].map((q, z) => Math.min(255, q * v * n + [10, 8, 26][z])).join(',')})`; c.fillRect(bx, by, 20, 11); c.fillStyle = '#1a0f2470'; c.fillRect(bx, by + 10, 20, 1.2); c.fillRect(bx + 19, by, 1.2, 11); }
      c.fillStyle = '#ffe2b066'; c.fillRect(x, y, w, 1.6); c.restore();
    }
    c.strokeStyle = '#caa06a'; c.lineWidth = 1; c.beginPath(); c.moveTo(LAMP[0], 0); c.lineTo(LAMP[0], LAMP[1] - 9); c.stroke(); c.fillStyle = '#8a5a2c'; c.beginPath(); c.moveTo(LAMP[0] - 9, LAMP[1] - 6); c.lineTo(LAMP[0], LAMP[1] - 13); c.lineTo(LAMP[0] + 9, LAMP[1] - 6); c.fill(); c.fillStyle = '#ffdf8e'; c.beginPath(); c.ellipse(LAMP[0], LAMP[1] + 1, 7, 8, 0, 0, TAU); c.fill(); c.fillStyle = '#fff8dc'; c.beginPath(); c.ellipse(LAMP[0], LAMP[1] + 2, 3.4, 5, 0, 0, TAU); c.fill(); c.fillStyle = '#8a5a2c'; c.fillRect(LAMP[0] - 5, LAMP[1] + 8, 10, 2.4);
    c.globalCompositeOperation = 'lighter'; g = c.createRadialGradient(...LAMP, 3, ...LAMP, 150); g.addColorStop(0, '#ffb85a78'); g.addColorStop(0.3, '#ff9a4a2c'); g.addColorStop(1, '#ff8a4000'); c.fillStyle = g; c.fillRect(0, 0, WW, WH); c.restore();
  }
  let art;
  function open() {
    if (art) return art;
    const big = canvas(WW * 2, WH * 2, true), small = canvas(CW, CH, true); scenery(big, 2); scenery(small, 1 / CELL);
    const data = (c) => { const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height), px = new Uint32Array(image.data.buffer); return { image, px, clean: px.slice() }; };
    const wood = canvas(48, 48); crate(wood, 48); const tiny = canvas(16, 16, true); crate(tiny, 16); const grain = tiny.getImageData(0, 0, 16, 16).data;
    const light = new Uint8Array(CW * CH); for (let k = 0; k < light.length; k++) light[k] = lit((k % CW) * CELL, Math.floor(k / CW) * CELL) * 31;
    const table = (list) => { const t = new Uint32Array(list.length * 32); list.forEach((c, i) => { for (let l = 0; l < 32; l++) { const v = l / 31, q = [0.60 + v * 0.62, 0.52 + v * 0.58, 0.62 + v * 0.32].map((m, z) => Math.min(255, c[z] * m) | 0); t[i * 32 + l] = (255 << 24) | (q[2] << 16) | (q[1] << 8) | q[0]; } }); return t; };
    const paint = []; paint[SAND] = table(['#f2c063', '#ecb759', '#f5c86f', '#e6ae50', '#efbb5e', '#f9d284', '#e9b254', '#f3c369'].map(rgb)); paint[WATER] = table(['#3f8fe0', '#4a9cec', '#3a86d6', '#5bb0f4', '#4394e4', '#3f8bdc', '#4e9fee', '#8fd0ff'].map(rgb)); paint[WOOD] = table(Array.from({ length: 256 }, (_, k) => [...grain.slice(k * 4, k * 4 + 3)]));
    return (art = { big, small, a: data(big), b: data(small), wood: wood.canvas, light, paint });
  }

  // ---------------------------------------------------------------- the genie who pours, and a camel who has to live with it
  function genie(c, x, y, t, tool, busy, way) {
    c.save(); c.translate(x, y); c.scale(way, 1); c.translate(21, -15 + Math.sin(t * 3) * 2); c.lineCap = c.lineJoin = 'round'; const skin = '#3fc7b8', dark = '#23877f';
    c.globalAlpha = 0.9; c.fillStyle = skin; c.beginPath(); c.moveTo(-8, 4); c.quadraticCurveTo(-7, 16, 4 + Math.sin(t * 4) * 3, 17); c.quadraticCurveTo(13, 19, 11 + Math.sin(t * 4 + 1) * 3, 27); c.quadraticCurveTo(20, 17, 9, 12); c.quadraticCurveTo(9, 8, 8, 4); c.fill(); c.globalAlpha = 1;
    c.beginPath(); c.moveTo(-10, -7); c.quadraticCurveTo(0, -12, 10, -7); c.quadraticCurveTo(9, 3, 8, 6); c.lineTo(-8, 6); c.quadraticCurveTo(-9, 2, -10, -7); c.fill(); c.fillStyle = '#e4527a'; c.fillRect(-8.5, 3, 17, 4); c.fillStyle = '#ffd86b'; c.fillRect(-2, 3, 4, 4);
    c.strokeStyle = dark; c.lineWidth = 5; c.beginPath(); c.moveTo(-9, -5); c.lineTo(-17, 1); c.lineTo(-19, busy ? 5 : 1); c.stroke(); c.strokeStyle = skin; c.lineWidth = 4; c.beginPath(); c.moveTo(9, -5); c.lineTo(15, 1); c.lineTo(9, 5); c.stroke();
    c.fillStyle = skin; c.beginPath(); c.arc(0, -16, 7.6, 0, TAU); c.fill(); c.fillStyle = '#1d2433'; c.beginPath(); c.moveTo(-4, -22); c.quadraticCurveTo(0, -36, 9 + Math.sin(t * 5) * 2, -29); c.quadraticCurveTo(2, -29, 4, -22); c.fill(); c.fillStyle = '#ffd86b'; c.fillRect(-4, -24.5, 8, 3);
    c.fillStyle = '#fff'; for (const e of [-3.6, 1.6]) { c.beginPath(); c.arc(e, -17, 2.3, 0, TAU); c.fill(); } c.fillStyle = '#1d2433'; for (const e of [-4.3, 0.9]) { c.beginPath(); c.arc(e, -16.4, 1.2, 0, TAU); c.fill(); } c.beginPath(); c.moveTo(-4, -12.4); c.quadraticCurveTo(-1, -10, 2, -12.4); c.lineWidth = 1.2; c.strokeStyle = '#1d2433'; c.stroke();
    // what he holds: a jar that tips, a crate or a spade
    c.translate(-21, 5); if (tool === 'crate') { c.drawImage(open().wood, -9, -14, 18, 18); } else if (tool === 'dig') { c.strokeStyle = '#a9713d'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(4, -14); c.lineTo(0, 4); c.stroke(); c.fillStyle = '#cfd8e6'; c.beginPath(); c.moveTo(-5, 2); c.lineTo(5, 4); c.lineTo(-1, 14); c.fill(); }
    else { c.rotate(busy ? -2.2 : -0.3); c.fillStyle = '#c8643c'; c.beginPath(); c.ellipse(0, 0, 7, 8, 0, 0, TAU); c.fill(); c.fillRect(-3.6, -12, 7.2, 6); c.fillStyle = '#e88a58'; c.fillRect(-5, -13, 10, 2.6); c.fillStyle = tool === 'water' ? '#5bb0f4' : '#f2c063'; c.fillRect(-6, -1.6, 12, 3); } c.restore();
  }
  function camel(c, { x, y, way, step, lean }) {
    c.save(); c.translate(x, y); c.scale(way, 1); c.rotate(lean); c.lineCap = c.lineJoin = 'round'; const fur = '#d79a5c', dark = '#a86f3c';
    for (const [i, q] of [[-7, 0], [6, 2.2], [-9, Math.PI], [8, Math.PI + 2.2]]) { const s = Math.sin(step + q); c.strokeStyle = q >= Math.PI ? fur : dark; c.lineWidth = 2.8; c.beginPath(); c.moveTo(i, -13); c.lineTo(i + s * 2 + 1, -7); c.lineTo(i + s * 4, -Math.max(0, Math.cos(step + q)) * 2.4); c.stroke(); }
    c.fillStyle = fur; c.beginPath(); c.ellipse(0, -16, 12, 6, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-9, -19); c.quadraticCurveTo(-5, -30, -1, -20); c.quadraticCurveTo(4, -30, 8, -18); c.fill(); c.strokeStyle = fur; c.lineWidth = 4.4; c.beginPath(); c.moveTo(10, -16); c.quadraticCurveTo(18, -13, 17, -26); c.stroke(); c.beginPath(); c.ellipse(20, -27, 5, 3.1, 0.15, 0, TAU); c.fill(); c.fillStyle = '#1d2433'; c.beginPath(); c.arc(19, -28, 0.9, 0, TAU); c.fill();
    c.strokeStyle = dark; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-12, -17); c.lineTo(-15, -11); c.stroke(); c.fillStyle = '#e4527a'; c.beginPath(); c.moveTo(-6, -21); c.lineTo(5, -21); c.lineTo(6, -12); c.lineTo(-7, -12); c.fill(); c.fillStyle = '#ffd86b'; c.fillRect(-6.6, -15, 12.4, 1.8); c.restore();
  }
  // How high the ground is in each column, counted up from the floor or the plinth, so falling grains do not count.
  const base = (i) => { const x = i * CELL; return Math.round((x > 125 && x < 186 ? 237 : 270) / CELL) - 1; };
  function ground(full) { const top = new Int16Array(CW); for (let i = 0; i < CW; i++) { let j = base(i), gap = 0, best = j; for (; j > 20 && gap < 3; j--) if (full[j * CW + i] > 1) { best = j - 1; gap = 0; } else gap++; top[i] = best; } return top; }
  function roam(k, top, dt) {
    const y = (x) => { let s = 0; for (let d = -4; d <= 4; d++) s += top[clamp(Math.round(x / CELL) + d, 0, CW - 1)]; return (s / 9 + 1) * CELL; }; const here = y(k.x), ahead = y(k.x + k.way * 14); k.wait -= dt;
    if (k.x < 72 || k.x > 240 || Math.abs(ahead - here) > 20) { if (k.wait < 0 || k.x < 72 || k.x > 240) { k.way = k.x < 72 ? 1 : k.x > 240 ? -1 : -k.way; k.wait = 0.8; } } else { k.x += k.way * 17 * dt; k.step += dt * 8; }
    k.y += (here - k.y) * (1 - Math.exp(-12 * dt)); const lean = Math.atan2(y(k.x + k.way * 8) - y(k.x - k.way * 8), 16); k.lean += (clamp(lean, -0.6, 0.6) - k.lean) * (1 - Math.exp(-6 * dt));
  }

  // ---------------------------------------------------------------- the tests
  const TESTS = [{ k: 'sand', name: 'A sea of sand' }, { k: 'tower', name: 'A crate tower' }, { k: 'both', name: 'Both at once' }], num = (n) => Math.round(n).toLocaleString('en-US');
  function clear(S) { S.a = bodies(); S.b = cells(); S.full = false; S.over = 0; S.stack = [0, 0]; S.camels = [0, 1].map(() => ({ x: 92, y: 270, way: 1, step: 0, lean: 0, wait: 0 })); }
  function test(S, k) { clear(S); S.run = { k, t: 0, crates: 0, done: 0, next: 0.5 }; }
  function pour(S, x, y, kind, tries) {
    for (let k = 0; k < tries; k++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 15, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (px < 2 || px > WW - 2 || py < 2 || py > WH - 2) continue; if (!S.b.type[Math.floor(py / CELL) * CW + Math.floor(px / CELL)] && (S.full || addGrain(S.a, px, py, kind, 150))) addCell(S.b, px, py, kind, Math.random() * 8); }
  }
  function drop(S, x, y) { x = clamp(x, 13, WW - 13); y = clamp(y, 13, 255); addCrate(S.a, x, y, (Math.random() - 0.5) * 0.04); const i0 = Math.round((x - 12) / CELL), j0 = Math.round((y - 12) / CELL); for (let k = 0; k < 256; k++) addCell(S.b, (i0 + (k & 15) + 0.5) * CELL, (j0 + (k >> 4) + 0.5) * CELL, WOOD, k); }
  function dig(S, x, y) {
    const w = S.a, r = 18; for (let k = w.n - 1; k >= 0; k--) if ((w.x[k] - x) ** 2 + (w.y[k] - y) ** 2 < r * r) { const l = --w.n; for (const f of ['x', 'y', 'vx', 'vy', 'kind', 'shade']) w[f][k] = w[f][l]; w.oldCount = 0; }
    for (const b of w.crates) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1; if (d < 34) { b.vx += dx / d * 26; b.vy += dy / d * 26 - 8; } }
    const g = S.b; g.awake.fill(1); for (let j = Math.max(0, Math.floor((y - r) / CELL)); j < Math.min(CH, (y + r) / CELL); j++) for (let i = Math.max(0, Math.floor((x - r) / CELL)); i < Math.min(CW, (x + r) / CELL); i++) { const k = j * CW + i; if (g.type[k] > 1 && (i * CELL - x) ** 2 + (j * CELL - y) ** 2 < r * r) { if (g.type[k] !== WOOD) g.n--; g.type[k] = 0; } }
  }
  // The genie runs a test: he pours or stacks, then the two worlds are judged on what is there.
  function conduct(S, dt) {
    const r = S.run; r.t += dt; S.busy = false; if (r.done) { r.done += dt; S.gx = lerp(S.gx, 156, 0.05); S.gy = lerp(S.gy, 84, 0.05); return; }
    const t = r.t, stacking = r.k !== 0 && r.crates < 5, lay = r.k ? 5 : 0;
    if (stacking) { S.tool = 'crate'; const y = 237 - 12 - 24 * r.crates - 7; S.gx = lerp(S.gx, 156, 0.2); S.gy = lerp(S.gy, y - 6, 0.2); if (t > r.next + 0.35) { drop(S, 156 + (r.crates % 2 ? 1.5 : -1), y); r.crates++; r.next = t + 0.35; } r.from = t; return; }
    if (r.k === 1) { S.gy = lerp(S.gy, 60, 0.08); S.gx = lerp(S.gx, 214, 0.06); if (t > r.from + 2.4) judge(S); return; }
    const u = t - (r.from || 0) - (lay ? 1.6 : 0.4); if (u < 0) { S.gy = lerp(S.gy, 56, 0.1); return; } const side = Math.sin(u * 1.25), x = lay ? 156 + Math.sign(side) * (52 + 46 * Math.abs(side)) : 156 + side * 104; S.tool = 'sand'; S.gx = lerp(S.gx, x, 0.16); S.gy = lerp(S.gy, 56, 0.1);
    if (S.b.n < NEED && u < 30) { S.busy = true; pour(S, S.gx, S.gy, SAND, Math.min(26, NEED - S.b.n)); r.end = t; } else if (S.a.n < NEED && !S.full && u < 34) { S.busy = true; pour(S, S.gx, S.gy, SAND, 26); r.end = t; } else if (t > r.end + 1.6) judge(S);
  }
  function judge(S) {
    const r = S.run, enough = [S.a.n >= NEED * 0.98 && S.a.ms <= BUDGET * 1.1, S.b.n >= NEED * 0.98 && S.b.ms <= BUDGET * 1.1], tall = S.stack.map((v) => v >= 5); r.done = 0.01; r.enough = enough; r.tall = tall; r.n = S.a.n;
    S.marks[r.k] = [0, 1].map((w) => (r.k === 0 ? enough[w] : r.k === 1 ? tall[w] : enough[w] && tall[w]));
  }
  function verdict(S, w) {
    const r = S.run; if (!r || !r.done) return null; const sand = r.enough[w] ? `all ${num(NEED)} grains` : `sand stops at ${num(w ? S.b.n : r.n)}`, wood = r.tall[w] ? 'tower stands' : w ? 'tower is dust' : 'tower fell', up = (s) => s[0].toUpperCase() + s.slice(1);
    return [S.marks[r.k][w], r.k === 0 ? up(sand) : r.k === 1 ? up(wood) : `${up(wood)}, ${sand}`];
  }

  // ---------------------------------------------------------------- drawing
  function picture(ctx, S) {
    const s = open(), { a, b, light, paint } = s, w = S.a, g = S.b;
    a.px.set(a.clean); const wide = WW * 2, tall = WH * 2;
    for (let k = 0; k < w.n; k++) {
      const x = Math.round(w.x[k] * 2) - 2, y = Math.round(w.y[k] * 2) - 2; if (y < 0 || y > tall - 5 || x < 0 || x > wide - 4) continue; const l = light[Math.min(CH - 1, (y / 3) | 0) * CW + Math.min(CW - 1, (x / 3) | 0)], t = paint[w.kind[k]], q = (w.shade[k] & 7) * 32, c = t[q + l], up = t[q + Math.min(31, l + 5)], low = t[q + Math.max(0, l - 6)], p = y * wide + x;
      a.px[p + 1] = a.px[p + 2] = up; a.px[p + wide] = up; a.px[p + wide + 1] = a.px[p + wide + 2] = a.px[p + wide + 3] = c; a.px[p + wide * 2] = a.px[p + wide * 2 + 1] = a.px[p + wide * 2 + 2] = c; a.px[p + wide * 2 + 3] = a.px[p + wide * 3 + 1] = a.px[p + wide * 3 + 2] = low;
    }
    s.big.putImageData(a.image, 0, 0); b.px.set(b.clean); for (let k = 0; k < g.type.length; k++) { const t = g.type[k]; if (t > 1) b.px[k] = paint[t][g.color[k] * 32 + light[k]]; } s.small.putImageData(b.image, 0, 0);
    const glow = (c) => { const gx = S.gx + 20 * S.way, h = c.createRadialGradient(gx, S.gy - 16, 2, gx, S.gy - 16, 46); h.addColorStop(0, '#5ff0dc50'); h.addColorStop(1, '#5ff0dc00'); c.globalCompositeOperation = 'lighter'; c.fillStyle = h; c.fillRect(gx - 50, S.gy - 66, 100, 100); c.globalCompositeOperation = 'source-over'; };
    const c = s.small; c.save(); c.scale(1 / CELL, 1 / CELL); camel(c, S.camels[1]); glow(c); genie(c, S.gx, S.gy, S.t, S.tool, S.busy, S.way); c.restore();
    ctx.save(); ctx.beginPath(); ctx.roundRect(LEFT, TOP, WW, WH, 10); ctx.clip(); ctx.drawImage(s.big.canvas, LEFT, TOP, WW, WH); ctx.translate(LEFT, TOP);
    for (const q of w.crates) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.drawImage(s.wood, -q.hw, -q.hh, CRATE, CRATE); ctx.fillStyle = `rgba(22, 12, 48, ${clamp(0.62 - lit(q.x, q.y) * 0.62, 0, 0.6)})`; ctx.fillRect(-q.hw, -q.hh, CRATE, CRATE); ctx.restore(); }
    camel(ctx, S.camels[0]); glow(ctx); genie(ctx, S.gx, S.gy, S.t, S.tool, S.busy, S.way); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.roundRect(RIGHT, TOP, WW, WH, 10); ctx.clip(); ctx.imageSmoothingEnabled = false; ctx.drawImage(s.small.canvas, RIGHT, TOP, WW, WH); ctx.imageSmoothingEnabled = true; ctx.restore();
    AT.forEach((x, k) => { const v = verdict(S, k) || (k === 0 && S.full ? [false, `Full at ${num(w.n)} grains`] : null); if (!v) return; const pop = S.run?.done ? ease(S.run.done * 4) : 1, col = v[0] ? C.good : C.bad; ctx.font = U.font(16, 700); const tw = ctx.measureText(v[1]).width + 44; ctx.save(); ctx.translate(x + WW / 2, TOP + 124); ctx.scale(pop, pop); ctx.fillStyle = `${C.bg}ea`; ctx.beginPath(); ctx.roundRect(-tw / 2, -18, tw, 36, 18); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1; mark(ctx, -tw / 2 + 19, 0, v[0]); ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.fillText(v[1], -tw / 2 + 32, 5.5); ctx.restore(); });
  }
  function mark(ctx, x, y, good) { ctx.strokeStyle = good ? C.good : C.bad; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.beginPath(); if (good) { ctx.moveTo(x - 5, y); ctx.lineTo(x - 1.5, y + 4); ctx.lineTo(x + 5.5, y - 4.5); } else { ctx.moveTo(x - 4.5, y - 4.5); ctx.lineTo(x + 4.5, y + 4.5); ctx.moveTo(x + 4.5, y - 4.5); ctx.lineTo(x - 4.5, y + 4.5); } ctx.stroke(); ctx.lineWidth = 1; ctx.lineCap = 'butt'; }

  const NY = TOP + WH, CY = NY + 88, BY = CY + 66, CARD = (W - 24 - 16) / 3, TW = (W - 24 - 32) / 5;
  const CARDS = TESTS.map((_, k) => ({ k, x: 12 + k * (CARD + 8), y: CY, w: CARD, h: 58 })), TOOLS = ['sand', 'water', 'crate', 'dig', 'clear'].map((k, i) => ({ k, x: 12 + i * (TW + 8), y: BY, w: TW, h: 44 }));
  function panel(ctx, S) {
    AT.forEach((x, k) => {
      const w = k ? S.b : S.a, hot = w.ms > BUDGET * 0.95 || (!k && S.full), high = S.stack[k]; U.text(ctx, k ? 'Your own engine' : 'Ready-made engine', x + 8, NY + 23, C.ink, 18); U.text(ctx, `${w.ms.toFixed(1)} of ${BUDGET} ms`, x + WW - 8, NY + 23, hot ? C.bad : C.good, 16, 'right');
      ctx.fillStyle = C.grid; ctx.fillRect(x + 8, NY + 31, WW - 16, 6); ctx.fillStyle = hot ? C.bad : C.good; ctx.fillRect(x + 8, NY + 31, (WW - 16) * clamp(w.ms / BUDGET, 0, 1), 6);
      U.text(ctx, k ? 'a grid of grains' : 'rigid bodies', x + 8, NY + 55, C.mute, 15.5); U.text(ctx, `${high ? `${high} crate${high > 1 ? 's' : ''} high${w.n ? ', ' : ''}` : ''}${w.n || !high ? `${num(w.n)}${high ? '' : ' grains'}` : ''}`, x + WW - 8, NY + 55, C.ink, 15.5, 'right');
    });
    U.text(ctx, 'The hardest part of my game is', 14, CY - 9, C.mute, 15.5);
    for (const { k, x, y, w, h } of CARDS) {
      const on = S.run?.k === k, m = S.marks[k]; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fillStyle = on ? '#2c2a24' : C.bg2; ctx.fill(); ctx.strokeStyle = on ? C.yellow : C.line; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1; U.text(ctx, TESTS[k].name, x + 12, y + 23, on ? C.yellow : C.ink, 18);
      if (m) ['ready-made', 'own'].forEach((n, i) => { const tx = x + 18 + i * 120; mark(ctx, tx, y + 41, m[i]); U.text(ctx, n, tx + 12, y + 46, C.mute, 15.5); }); else U.text(ctx, on ? 'testing both' : 'tap to test both', x + 12, y + 46, C.mute, 15.5);
    }
    for (const { k, x, y, w, h } of TOOLS) { const on = k === S.tool && !S.run; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fillStyle = on ? '#2c2a24' : C.bg2; ctx.fill(); ctx.strokeStyle = on ? C.yellow : C.line; ctx.stroke(); U.text(ctx, k[0].toUpperCase() + k.slice(1), x + w / 2, y + 28, on ? C.yellow : C.ink, 17.5, 'center'); }
  }
  function captionOf(S) {
    const r = S.run, all = S.marks.every(Boolean), same = S.marks.some((m) => m && m[0] && m[1]);
    if (r?.done) {
      if (all && !same && r.done > 3) return [C.yellow, 'Neither engine passed every test. The hardest part of your game decides, and you find out by building that part first.'];
      if (S.marks[r.k][0] && S.marks[r.k][1]) return [C.good, 'Both passed on this computer. Test again on the slowest device you mean to ship on.'];
      if (r.k === 0) return [C.good, `The ready-made physics checks how every grain touches its neighbors, and its ${BUDGET} ms ran out. The grid only asks what is in the cell below. Noita got its own engine for a need like this one.`];
      if (r.k === 1) return [C.good, 'Stacking was already in the ready-made engine. The grid only knows grains, so a crate is a pile of wood dust. You would have to write the rest.'];
      return [C.bad, 'Each engine did half. Whichever you pick, you write the other half yourself, and now you know which half that is.'];
    }
    if (r) return [C.info, r.k === 0 ? `This game needs ${num(NEED)} grains of sand. Both worlds get the same pour, and ${BUDGET} ms a frame to compute it.` : r.k === 1 ? 'This game needs a tower of five crates that stays up. Both worlds get the same five.' : `This game needs the tower and ${num(NEED)} grains around it.`];
    if (S.full) return [C.bad, `The ready-made engine has used its ${BUDGET} ms, so it takes no more grains. Your own still does.`];
    if (S.tool === 'water' && S.b.n > 300) return [C.info, 'Water in the left world is a heap of slippery balls. In the right one it is a cell that also looks sideways.'];
    if (S.tool === 'crate' && S.a.crates.length) return [C.info, 'A crate is one body on the left. On the right it is 256 grains of wood with nothing to hold them together.'];
    return [C.mute, 'Pour the same thing into both worlds, or pick the hardest part of your game and test it.'];
  }

  // One step of 1/60 s for both worlds and for whoever pours into them.
  const STEP = 1 / 60;
  function advance(S) {
    const dt = STEP; if (S.run) { conduct(S, dt); if (!S.mine && S.run.done > (S.run.k === 2 ? 7 : 4.5)) { const k = (S.run.k + 1) % 3; if (!k) S.marks = [null, null, null]; test(S, k); } }
    const a = S.a, b = S.b, mix = (was, now) => was + (Math.min(now, 30) - was) * 0.1; a.ms = mix(a.ms, stepBodies(a, dt)); b.ms = mix(b.ms, stepCells(b));
    S.over = a.ms > BUDGET && a.n > 500 ? S.over + dt : 0; if (S.over > 0.1) S.full = true; else if (a.ms < BUDGET * 0.85) S.full = false;
    // What the camels stand on, and how high the wood is stacked over the plinth.
    const full = (S.solid ||= new Uint8Array(CW * CH)); full.fill(0); for (let k = 0; k < a.n; k++) if (Math.abs(a.vy[k]) < 90) full[clamp((a.y[k] / CELL) | 0, 0, CH - 1) * CW + clamp((a.x[k] / CELL) | 0, 0, CW - 1)] = 2; for (const q of a.crates) for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) full[clamp(((q.y + j * CELL) / CELL) | 0, 0, CH - 1) * CW + clamp(((q.x + i * CELL) / CELL) | 0, 0, CW - 1)] = WOOD;
    [full, b.type].forEach((grid, k) => { roam(S.camels[k], ground(grid), dt); let best = 0; for (let i = 86; i < 122; i++) { let j = 157, gap = 0, top = 158; for (; j > 0 && gap < 3; j--) if (grid[j * CW + i] === WOOD) { top = j; gap = 0; } else gap++; best = Math.max(best, 158 - top); } S.stack[k] = Math.round(best / 16); });
    if (!S.run && S.busy && (S.tool === 'sand' || S.tool === 'water')) pour(S, S.gx, S.gy, S.tool === 'water' ? WATER : SAND, 26);
  }

  define('choosing-an-engine', {
    h: BY + 56, fidelity: 'playable',
    modelNote: `Both worlds are computed as you watch, and the times are measured on your device, so your numbers will differ. The left one is a small rigid-body solver written for this demo. Its grains do not spin. It stands in for the physics that comes with an engine, and a finished one would fit in more. The ${BUDGET} ms, the ${num(NEED)} grains and the five crates are made up. You can also write a grid of grains inside a ready-made engine: then you write that part, and keep the rest.`,
    play: { controls: 'drag to pour into both worlds', tap: 'Space' },
    hint: 'Drag over either picture to pour the same thing into both. Tap a card to run a test: can this engine do the hardest part of your game inside 4 ms a frame? Find something each world cannot do.',
    watch: 'The same sand falls into a ready-made engine and into one made for sand. Both get 4 ms a frame. The ready-made one is full at about 5,000 grains, and the other takes all 12,000. Then comes a tower of crates, and the result turns around.',
    params: [],
    init() { const S = { t: 0, tool: 'sand', marks: [null, null, null], gx: 156, gy: 60, way: 1, busy: false, mine: false, wait: 0, due: 0 }; clear(S); test(S, 0); return S; },
    update(S, dt, P, I) {
      const m = I.mouse; S.t += dt; S.wait -= dt; S.due += dt; if (S.mine === I.auto) { S.mine = !I.auto; if (!S.mine) { S.marks = [null, null, null]; test(S, 0); } }
      if (S.mine) {
        I.pinned = performance.now() - (I.lastInput || 0) < 45000 || !I.lastInput; const inside = (b) => m.x > b.x - 3 && m.x < b.x + b.w + 3 && m.y > b.y - 3 && m.y < b.y + b.h + 3, world = AT.findIndex((x) => m.x >= x && m.x <= x + WW);
        if (m.clicked) { const card = CARDS.find(inside), tool = TOOLS.find(inside); S.held = m.y < TOP + WH && world >= 0; if (card) test(S, card.k); else if (tool) { S.run = null; if (tool.k === 'clear') clear(S); else S.tool = tool.k; } else if (S.held) S.run = null; }
        if (I.pressed.has('Space') && !m.clicked) test(S, S.run ? (S.run.k + 1) % 3 : 0); [1, 2, 3].forEach((n) => { if (I.pressed.has(`Digit${n}`)) test(S, n - 1); }); if (!m.down) S.held = false;
        if (!S.run) {
          S.busy = false; const over = m.y < TOP + WH && world >= 0 && (m.inside || m.down); if (over) { S.gx = clamp(m.x - AT[world], 4, WW - 4); S.gy = clamp(m.y - TOP, 52, WH - 6); }
          if (S.held && over) { S.busy = true; if (S.tool === 'crate') { if (m.clicked || S.wait < 0) { drop(S, S.gx, S.gy); S.wait = 0.4; } } else if (S.tool === 'dig') dig(S, S.gx, S.gy); }
        }
      }
      S.way = lerp(S.way, S.gx > 268 ? -1 : S.gx < 250 ? 1 : Math.sign(S.way) || 1, 1 - Math.exp(-13 * dt));
      // The worlds move in steps of 1/60 s on every screen. A device that cannot keep up gets slower worlds, not fewer pictures.
      for (let n = S.a.ms + S.b.ms > 5 ? 1 : 2; n > 0 && S.due >= STEP; n--) { S.due -= STEP; advance(S); } S.due = Math.min(S.due, STEP);
    },
    draw(ctx, S) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, BY + 56); picture(ctx, S); panel(ctx, S); const [color, caption] = captionOf(S); U.captions = [{ color, caption }]; },
  });
})();
