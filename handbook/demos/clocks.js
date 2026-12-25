// needs: glow
// Turns, real time and hybrids: one sword fight on four clocks. The fight moves in beats, and play() below is the whole
// rule book. A clock only decides when the next beat falls: after an order, at a steady pace, at a pace that can be
// paused, or fast while the hero acts and slowly while they stand. When time stops the picture turns to ink.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 428, PANEL = 170, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the rules
  const COLS = 7, ROWS = 5, REACH = 3, WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // [beat, kind, column, row]: everybody who will come, the same on every clock.
  const WAVES = [[0, 'blade', 0, 1], [0, 'blade', 6, 3], [1, 'bow', 6, 0], [3, 'blade', 0, 4], [3, 'blade', 3, 0], [5, 'bow', 0, 2], [5, 'blade', 6, 2], [6, 'blade', 3, 4], [8, 'bow', 3, 0], [8, 'blade', 0, 0], [9, 'blade', 6, 4], [11, 'blade', 6, 1]];
  const start = () => ({ beat: 0, hero: { x: 3, y: 2 }, foes: [], hits: 0, felled: 0, news: [] });
  const on = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const foeAt = (g, x, y) => g.foes.find((f) => f.x === x && f.y === y);
  // Where an order leads: to the first enemy within reach that way, or one tile on.
  function lead(g, way) { if (way < 0) return null; const [dx, dy] = WAYS[way]; for (let k = 1; k <= REACH; k++) { const x = g.hero.x + dx * k, y = g.hero.y + dy * k; if (!on(x, y)) break; const foe = foeAt(g, x, y); if (foe) return { x, y, foe }; } const x = g.hero.x + dx, y = g.hero.y + dy; return on(x, y) ? { x, y } : null; }
  // One beat of the fight: the hero acts, then every enemy, in order. way is 0 to 3, or -1 to stand still.
  function play(old, way) {
    const g = { beat: old.beat + 1, hero: { ...old.hero }, foes: old.foes.map((f) => ({ ...f })), hits: old.hits, felled: old.felled, news: [] }, to = lead(g, way);
    if (to) { if (to.foe) { g.foes = g.foes.filter((f) => f !== to.foe); g.felled++; g.news.push({ kind: 'cut', x: to.x, y: to.y, foe: to.foe }); } g.hero.x = to.x; g.hero.y = to.y; }
    for (const f of [...g.foes]) {
      if (!g.foes.includes(f)) continue; const dx = g.hero.x - f.x, dy = g.hero.y - f.y;
      if (f.aim) {
        if (f.kind === 'blade') { g.news.push({ kind: 'swing', x: f.x + f.aim[0], y: f.y + f.aim[1], id: f.id }); if (dx === f.aim[0] && dy === f.aim[1]) { g.hits++; g.news.push({ kind: 'hit' }); } }
        else { let x = f.x + f.aim[0], y = f.y + f.aim[1]; while (on(x, y) && !(g.hero.x === x && g.hero.y === y) && !foeAt(g, x, y)) { x += f.aim[0]; y += f.aim[1]; } g.news.push({ kind: 'arrow', from: [f.x, f.y], to: [x, y] }); const other = foeAt(g, x, y); if (g.hero.x === x && g.hero.y === y) { g.hits++; g.news.push({ kind: 'hit' }); } else if (other) { g.foes = g.foes.filter((q) => q !== other); g.felled++; g.news.push({ kind: 'cut', x, y, foe: other }); } }
        f.aim = null; f.rest = 1; continue;
      }
      if (f.rest) { f.rest--; continue; }
      const far = Math.abs(dx) + Math.abs(dy);
      if (f.kind === 'blade' ? far === 1 : !dx || !dy) { f.aim = [Math.sign(dx), Math.sign(dy)]; continue; }
      const across = [[Math.sign(dx), 0], Math.abs(dx)], along = [[0, Math.sign(dy)], Math.abs(dy)], order = (f.kind === 'blade' ? across[1] >= along[1] : across[1] <= along[1]) ? [across, along] : [along, across];
      for (const [[mx, my], n] of order) if (n && !foeAt(g, f.x + mx, f.y + my) && !(g.hero.x === f.x + mx && g.hero.y === f.y + my)) { f.x += mx; f.y += my; break; }
    }
    for (const [k, [beat, kind, x, y]] of WAVES.entries()) if (beat === old.beat) { let spot = [x, y], q = 0; while ((foeAt(g, ...spot) || (g.hero.x === spot[0] && g.hero.y === spot[1])) && q++ < 35) { const n = (spot[1] * COLS + spot[0] + 1) % (COLS * ROWS); spot = [n % COLS, Math.floor(n / COLS)]; } g.foes.push({ id: k, kind, x: spot[0], y: spot[1], aim: null, rest: 0 }); }
    return g;
  }
  const over = (g) => g.felled === WAVES.length;
  // The best next moves, found by trying every order a few beats ahead.
  function plan(g, depth) {
    const look = (s, left) => { if (!left || over(s)) { let near = 0; for (const f of s.foes) near += Math.abs(f.x - s.hero.x) + Math.abs(f.y - s.hero.y); return { v: over(s) ? 6 * left : -near * 0.05 - (Math.abs(s.hero.x - 3) + Math.abs(s.hero.y - 2)) * 0.12, path: [] }; }
      let best = null; for (const way of [0, 1, 2, 3, -1]) { if (way >= 0 && !lead(s, way)) continue; const next = play(s, way), r = look(next, left - 1), v = r.v + (next.felled - s.felled) * (3 + left * 0.2) - (next.hits - s.hits) * (40 + left); if (!best || v > best.v) best = { v, path: [way, ...r.path] }; } return best; };
    return look(g, depth).path;
  }

  // ---------------------------------------------------------------- the clocks
  const CLOCKS = [
    { key: 'turns', name: 'Turns', tone: C.yellow, say: 'The rules wait for your order, however long it takes. The leaves keep falling: only the game stops, not the program.' },
    { key: 'real', name: 'Real time', tone: C.blue, say: 'The next beat falls whether you are ready or not. A good move that comes late is a different move.' },
    { key: 'pause', name: 'With pause', tone: C.violet, say: 'Real time that you can stop. Pause, line up to four orders, and let it run.' },
    { key: 'move', name: 'Moves with you', tone: C.good, say: 'Time runs when you act and creeps when you stand still, so you can think, but not forever.' },
  ];
  const QUICK = 0.44, STAND = { turns: 0.94, move: 0.7 }, CREEP = 0.07;
  const waits = (S) => S.clock in STAND && S.g % 1 >= STAND[S.clock] && !S.queue.length;
  function speed(S, P) {
    if (S.phase !== 'fight') return 0;
    if (S.clock === 'real') return 1 / P.beat;
    if (S.clock === 'pause') return S.paused ? 0 : 1 / P.beat;
    if (S.g % 1 < STAND[S.clock]) return 1 / QUICK;
    return S.queue.length ? 3.5 / QUICK : S.clock === 'move' ? CREEP : 0;
  }
  function begin(S, clock) {
    S.clock = clock; S.phase = 'fight'; S.old = start(); S.now = play(S.old, -1); S.g = 1; S.queue = []; S.paused = false; S.real = 0; S.ends = 0; S.think = 0; S.seen = null; S.marks = []; S.falls = []; S.blots = []; S.arrows = []; S.arcs = []; S.pose = { x: 3, y: 2 }; S.face = 0; S.hurt = 0;
    S.run = S.runs[clock] = { line: [[0, 0]], dots: [], hits: [], time: 0, count: 0, done: false };
  }
  function tick(S) {
    const way = S.queue.length ? S.queue.shift() : -1, acted = way >= 0; S.old = S.now; S.now = play(S.old, way); const { run } = S; if (acted) { S.face = Math.atan2(WAYS[way][0], WAYS[way][1]); run.dots.push([S.real, S.now.beat - 1]); }
    for (const n of S.now.news) {
      if (n.kind === 'cut') { S.falls.push({ foe: n.foe, t: 0, spin: U.hash(n.foe.id, 3) - 0.5, side: S.face }); }
      if (n.kind === 'hit') { S.hurt = 1; S.shake = 1; run.count++; run.hits.push([S.real, S.now.beat - 1]); }
      if (n.kind === 'arrow') S.arrows.push({ ...n, t: 0 }); if (n.kind === 'swing') S.arcs.push({ ...n, t: 0 });
    }
    if (over(S.now)) { S.phase = 'won'; S.ends = 0; run.done = true; }
  }

  // The visitor who plays by itself needs time to think, and that is all that sets the clocks apart for it.
  const VISIT = ['turns', 'real', 'pause', 'move'];
  function direct(S, dt) {
    const foes = S.now.foes.length, need = 0.42 + 0.06 * foes; S.think += dt;
    if (waits(S)) { if (!S.still) { S.still = true; S.think = 0; } if (S.think > need) S.queue = [plan(S.now, 4)[0]]; return; } S.still = false;
    if (S.clock === 'pause') {
      if (S.paused) { S.orders ||= plan(S.now, 4).slice(0, 3); if (S.think > 0.9 + S.queue.length * 0.35) { if (S.queue.length < S.orders.length) S.queue.push(S.orders[S.queue.length]); else { S.paused = false; S.orders = null; S.think = 0; } } }
      else if (!S.queue.length && foes) { S.paused = true; S.think = 0; S.orders = null; }
    } else if (S.clock === 'real') { S.seen ||= S.now; if (S.think > 0.5 + 0.1 * foes && !S.queue.length) { S.queue = [plan(S.seen, 4)[0]]; S.seen = null; S.think = 0; } }
  }

  // ---------------------------------------------------------------- the camera
  const LENS = 30, EYE = [0, 9.1, 8.3], AIM = [0, 0, -0.55];
  const cam = (() => { const f = AIM.map((v, k) => v - EYE[k]), n = Math.hypot(...f), fwd = f.map((v) => v / n), up = [0, -fwd[2], fwd[1]]; return { fwd, up, zoom: VIEW / 2 / Math.tan(LENS / 2 * Math.PI / 180) }; })();
  function project(x, y, z) { const d = [x - EYE[0], y - EYE[1], z - EYE[2]], k = cam.zoom / (d[1] * cam.fwd[1] + d[2] * cam.fwd[2]); return [W / 2 + d[0] * k, VIEW / 2 - (d[1] * cam.up[1] + d[2] * cam.up[2]) * k, k]; }
  const FLOOR = 0.16, wx = (c) => c - (COLS - 1) / 2, wz = (r) => r - (ROWS - 1) / 2;

  // ---------------------------------------------------------------- shapes
  const TINT = Object.fromEntries(Object.entries({ sand: '#e9d9b8', slab: '#8f9a97', slab2: '#a9b1a6', slab3: '#7f8c8b', rim: '#5d6a6c', moss: '#6f8f4a', stone: '#77807f', stone2: '#98a09a', wood: '#6b4532', wood2: '#8c5d3f', torii: '#e2412c', black: '#1d1a22', paper: '#fff0cf', robe: '#2b6fb0', robe2: '#1d4d86', sash: '#ffd45e', skin: '#f0c39a', straw: '#f0cf7c', straw2: '#c99b4a', steel: '#f4f8ff', dusk: '#3a3145', dusk2: '#292333', mask: '#e23b2e', bone: '#f3ead2', plum: '#6a3f78', plum2: '#4b2b58', leaf: '#e8452c', leaf2: '#f0802e', leaf3: '#c22a2a', trunk: '#4b3430' }).map(([k, v]) => [k, light(v)]));
  const ball = (r, n = 8, y = 0, tall = 1) => Array.from({ length: n + 1 }, (_, k) => { const a = -Math.PI / 2 + k / n * Math.PI; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * tall]; });
  function rod(s, a, b, r, tint, glow = 0) { const n = 7, d = b.map((v, k) => v - a[k]), len = Math.hypot(...d) || 1, u = Math.abs(d[1]) / len > 0.9 ? [1, 0, 0] : [0, 1, 0], p = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], pl = Math.hypot(...p), e = p.map((v) => v / pl), f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]].map((v) => v / len), at = (q, k) => { const w = k / n * TAU; return q.map((v, i) => v + (Math.cos(w) * e[i] + Math.sin(w) * f[i]) * r); }; s.middle = a.map((v, k) => (v + b[k]) / 2); for (let k = 0; k < n; k++) s.face([at(a, k), at(a, k + 1), at(b, k + 1), at(b, k)], tint, glow); s.middle = [0, 0, 0]; return s; }
  const ROCKS = [[-4.35, -3.2, 0.5], [4.7, -2.7, 0.62], [-4.75, 1.9, 0.42]];
  function court() {
    const s = new Glow.Solid(); s.box(0, 0.03, 0, COLS + 0.42, 0.16, ROWS + 0.42, TINT.rim, { bevel: 0.05 });
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const q = U.hash(c, r, 4); s.box(wx(c), FLOOR - 0.06, wz(r), 0.95, 0.12, 0.95, ((c + r) % 2 ? TINT.slab : TINT.slab2).map((v) => v * (0.88 + 0.24 * q)), { bevel: 0.035 }); }
    for (const [x, z, r] of ROCKS) { s.move(x, 0, z, r * 7).turned([[r * 1.05, -0.05], [r, r * 0.35], [r * 0.7, r * 0.85], [r * 0.2, r * 1.1], [0, r * 1.12]], 8, [TINT.stone, TINT.stone, TINT.stone2, TINT.stone2], { smooth: false, wobble: (k, i) => 0.84 + 0.3 * U.hash(k, i, 6) }).move(x + r * 0.9, 0, z + r * 0.35).turned([[r * 0.5, -0.05], [r * 0.45, r * 0.25], [0, r * 0.42]], 7, TINT.stone, { smooth: false }).move(); }
    // the gate
    for (const q of [-1, 1]) s.move(q * 1.15, 0, -3.72).turned([[0.15, 0], [0.15, 0.16]], 12, TINT.black).turned([[0.105, 0.1], [0.09, 1.62]], 12, TINT.torii).move();
    s.box(0, 1.28, -3.72, 2.75, 0.13, 0.13, TINT.torii, { bevel: 0.02 }).box(0, 1.62, -3.72, 3.1, 0.12, 0.2, TINT.torii, { bevel: 0.02 }).box(0, 1.72, -3.72, 3.4, 0.09, 0.28, TINT.black, { bevel: 0.02 }).box(0, 1.45, -3.7, 0.24, 0.24, 0.08, TINT.sash, { bevel: 0.02 });
    // the house behind it
    s.box(0, 0.14, -5.1, 13, 0.28, 1.2, TINT.wood2, { bevel: 0.03 }).box(0, 1.2, -5.75, 13, 2.4, 0.1, TINT.wood); for (let k = -5; k <= 5; k++) { s.box(k * 1.2, 1.0, -5.66, 1.02, 1.5, 0.06, TINT.paper, { bevel: 0.01, glow: 0.55 }); for (const q of [-0.25, 0.25]) s.box(k * 1.2 + q, 1.0, -5.62, 0.03, 1.5, 0.03, TINT.wood, { bevel: 0 }); for (const y of [0.6, 1.0, 1.4]) s.box(k * 1.2, y, -5.62, 1.02, 0.03, 0.03, TINT.wood, { bevel: 0 }); }
    // a stone lantern on each side of the gate
    for (const x of [-2.5, 2.5]) s.move(x, 0, -3.45).turned([[0.2, 0], [0.18, 0.1], [0.08, 0.14], [0.07, 0.5], [0.19, 0.54], [0.19, 0.6]], 8, TINT.stone2, { smooth: false }).turned([[0.12, 0.6], [0.12, 0.8]], 8, TINT.sash, { smooth: false, glow: 1.7 }).turned([[0.29, 0.8], [0.12, 0.96], [0.04, 1.02], [0, 1.08]], 8, TINT.stone, { smooth: false }).move();
    return s.build();
  }
  function maple(seed) {
    const s = new Glow.Solid(); rod(s, [0, -0.1, 0], [0.12, 0.8, 0.05], 0.13, TINT.trunk); rod(s, [0.1, 0.75, 0.05], [-0.45, 1.5, 0.1], 0.08, TINT.trunk); rod(s, [0.1, 0.75, 0.05], [0.65, 1.45, 0.0], 0.07, TINT.trunk);
    const puffs = [[-0.6, 1.6, 0.1, 0.62], [0.7, 1.55, 0.05, 0.6], [0.05, 1.95, -0.1, 0.72], [0.15, 1.45, 0.55, 0.5], [-0.15, 1.75, -0.6, 0.55], [1.15, 1.3, 0.35, 0.36], [-1.1, 1.35, 0.35, 0.36]];
    puffs.forEach(([x, y, z, r], p) => { for (let k = 0; k < 150; k++) { const a = U.hash(k, p, seed) * TAU, v = U.hash(k, p, seed + 1) * 2 - 1, q = Math.sqrt(1 - v * v), w = r * (0.8 + 0.28 * U.hash(k, p, seed + 2)), c = [x + Math.cos(a) * q * w, y + v * w * 0.72, z + Math.sin(a) * q * w], t = 0.09 + 0.07 * U.hash(k, p, seed + 3), e = [-Math.sin(a), 0.2, Math.cos(a)], f = [-Math.cos(a) * v * 0.6, 0.9, -Math.sin(a) * v * 0.6]; s.middle = [x, y - 0.2, z]; s.face([[1, 0], [0.25, 0.3], [0, 1], [-0.25, 0.3], [-1, 0], [0, -0.7]].map(([i, j]) => c.map((m, n) => m + (e[n] * i + f[n] * j) * t)), [TINT.leaf, TINT.leaf2, TINT.leaf3][Math.floor(U.hash(k, p, seed + 4) * 3)], 0.12); } });
    s.middle = [0, 0, 0]; return s.build();
  }
  // Everybody faces +z. The arms turn round the shoulders, which is the origin of the second shape.
  function heroShape() { const s = new Glow.Solid(); s.turned([[0, 0], [0.27, 0.01], [0.25, 0.2], [0.17, 0.42], [0.2, 0.58], [0.13, 0.7], [0, 0.72]], 16, [TINT.robe2, TINT.robe2, TINT.robe, TINT.robe, TINT.robe]).turned([[0.185, 0.36], [0.2, 0.39], [0.2, 0.45], [0.185, 0.47]], 16, TINT.sash).move(0, 0.8, 0.01).turned(ball(0.125), 14, TINT.skin).move().turned([[0.36, 0.83], [0.355, 0.85], [0.2, 0.97], [0.05, 1.07], [0, 1.08]], 20, [TINT.straw2, TINT.straw, TINT.straw2, TINT.straw]).turned([[0.35, 0.83], [0.02, 0.96]], 20, TINT.straw2); return s.build(); }
  function swordArms(robe, long, glow) { const s = new Glow.Solid(); for (const q of [-1, 1]) rod(s, [q * 0.17, 0, 0], [q * 0.03, -0.1, 0.27], 0.062, robe); s.move(0, -0.1, 0.29).turned(ball(0.055), 8, TINT.skin).move(); rod(s, [0, -0.12, 0.2], [0, -0.07, 0.4], 0.028, TINT.black); s.box(0, -0.065, 0.42, 0.11, 0.09, 0.02, TINT.sash, { bevel: 0.005 }); s.middle = [0, 0, 0.6]; const y0 = -0.06, y1 = y0 + long * 0.2, z0 = 0.42, z1 = z0 + long; for (const q of [-1, 1]) s.face([[q * 0.012, y0 - 0.035, z0], [q * 0.012, y0 + 0.035, z0], [q * 0.008, y1 + 0.03, z1 - 0.05], [q * 0.004, y1, z1]], TINT.steel, glow); s.middle = [0, -9, 0.6]; s.face([[-0.012, y0 + 0.035, z0], [0.012, y0 + 0.035, z0], [0.008, y1 + 0.03, z1 - 0.05], [-0.008, y1 + 0.03, z1 - 0.05]], TINT.steel, glow); s.middle = [0, 0, 0]; return s.build(); }
  function bladeShape() { const s = new Glow.Solid(); s.turned([[0, 0], [0.27, 0.01], [0.26, 0.18], [0.19, 0.4], [0.25, 0.58], [0.14, 0.7], [0, 0.72]], 14, [TINT.dusk2, TINT.dusk2, TINT.dusk, TINT.dusk, TINT.dusk]).turned([[0.2, 0.34], [0.215, 0.37], [0.215, 0.41], [0.2, 0.44]], 14, TINT.mask).move(0, 0.82, 0).turned(ball(0.155), 14, TINT.dusk2).move(); s.box(0, 0.8, 0.12, 0.2, 0.2, 0.1, TINT.mask, { bevel: 0.03 }); for (const q of [-1, 1]) { s.box(q * 0.05, 0.835, 0.172, 0.04, 0.025, 0.02, TINT.sash, { bevel: 0.004, glow: 1.4 }); rod(s, [q * 0.08, 0.92, 0.04], [q * 0.19, 1.12, 0.06], 0.028, TINT.bone); s.box(q * 0.24, 0.6, 0, 0.16, 0.07, 0.24, TINT.dusk2, { bevel: 0.02 }); } return s.build(); }
  function bowShape() { const s = new Glow.Solid(); s.turned([[0, 0], [0.29, 0.01], [0.26, 0.2], [0.16, 0.44], [0.2, 0.6], [0.12, 0.72], [0, 0.74]], 14, [TINT.plum2, TINT.plum2, TINT.plum, TINT.plum, TINT.plum]).turned([[0.17, 0.4], [0.185, 0.43], [0.17, 0.46]], 14, TINT.bone).move(0, 0.84, 0).turned(ball(0.135), 12, TINT.bone).move().turned([[0.13, 0.92], [0.1, 1.0], [0.085, 1.2], [0, 1.24]], 12, TINT.black); for (const q of [-1, 1]) s.box(q * 0.05, 0.85, 0.125, 0.035, 0.03, 0.02, TINT.mask, { bevel: 0.004 }); return s.build(); }
  function bowArms() { const s = new Glow.Solid(), pts = Array.from({ length: 9 }, (_, k) => { const a = (k / 8 - 0.5) * 2.1; return [0, Math.sin(a) * 0.46, 0.12 + Math.cos(a) * 0.36]; }); rod(s, [0.15, 0, 0], [0, 0, 0.46], 0.055, TINT.plum); rod(s, [-0.15, 0, 0], [-0.02, 0, 0.16], 0.055, TINT.plum); pts.slice(1).forEach((p, k) => rod(s, pts[k], p, 0.024, TINT.wood2)); rod(s, pts[0], [0, 0, 0.14], 0.007, TINT.bone); rod(s, pts[8], [0, 0, 0.14], 0.007, TINT.bone); rod(s, [0, 0, 0.12], [0, 0, 0.68], 0.013, TINT.bone); rod(s, [0, 0, 0.66], [0, 0, 0.78], 0.028, TINT.mask, 1.2); return s.build(); }

  // The finished picture, and the same picture as ink on paper. Red stays red.
  const GRADE = `uniform float uInk, uHurt; uniform vec2 uPx;
    float tone(vec2 p) { vec3 q = texture2D(uImage, p).rgb; float l = dot(q, vec3(0.30, 0.55, 0.15)); return 1.0 - exp(-l * 1.9); }
    vec3 grade(vec3 c, vec2 at) {
      vec2 q = at - 0.5; float t = tone(at), gx = tone(at + vec2(uPx.x, 0.0)) - tone(at - vec2(uPx.x, 0.0)), gy = tone(at + vec2(0.0, uPx.y)) - tone(at - vec2(0.0, uPx.y)), edge = smoothstep(0.07, 0.34, length(vec2(gx, gy)));
      vec3 day = c * (1.0 - edge * 0.38) * (1.0 - dot(q, q) * 0.5); day = mix(day, day * vec3(1.5, 0.35, 0.35), uHurt * 0.55 * smoothstep(0.1, 0.6, length(q)));
      float fiber = noise(at * vec2(420.0, 60.0)) * 0.5 + noise(at * vec2(70.0, 380.0)) * 0.5, wash = fbm(at * vec2(7.0, 5.0)); vec3 paper = vec3(0.93, 0.86, 0.72) * (0.90 + 0.10 * fiber + 0.08 * wash);
      float s = smoothstep(0.05, 0.20, t) * 0.34 + smoothstep(0.22, 0.44, t + (wash - 0.5) * 0.14) * 0.36 + smoothstep(0.46, 0.66, t + (wash - 0.5) * 0.10) * 0.30; vec3 ink = mix(vec3(0.020, 0.022, 0.034), paper, s); ink = mix(ink, vec3(0.020, 0.022, 0.034), edge * 0.85);
      float red = smoothstep(0.38, 0.66, (c.r - max(c.g * 1.35, c.b)) / (c.r + 0.03)) * smoothstep(0.05, 0.2, c.r); ink = mix(ink, vec3(0.80, 0.075, 0.045) * (0.45 + 0.7 * t), red * 0.92);
      float side = min(min(at.x, 1.0 - at.x) * 1.45, min(at.y, 1.0 - at.y)) + (fbm(at * vec2(9.0, 7.0) + 3.0) - 0.5) * 0.10; ink = mix(paper, ink, smoothstep(0.0, 0.05, side));
      float bleed = fbm(at * 4.0 + 7.0), k = smoothstep(bleed - 0.12, bleed + 0.12, uInk * 1.5 - 0.25); return mix(day, ink, k);
    }`;
  const DANGER = 'varying vec2 vAt; uniform float uTime, uPower; void main() { vec2 q = abs(vAt - 0.5) * 2.0; float e = max(q.x, q.y), stripe = smoothstep(0.35, 0.5, abs(fract((vAt.x + vAt.y) * 3.0 - uTime * 0.0) - 0.5) + 0.1), a = (0.34 + 0.24 * stripe + 0.65 * smoothstep(0.84, 0.90, e)) * uPower * smoothstep(1.0, 0.98, e); gl_FragColor = vec4(vec3(1.9, 0.12, 0.07) * a, a); }';

  let stage;
  function build() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true, grade: GRADE }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 1, 40), time = { value: 0 };
    scene.add(new T.HemisphereLight(0xcfe4ff, 0xb08a66, 1.25)); const sun = new T.DirectionalLight(0xffdfae, 3.1); sun.position.set(-6.5, 8.5, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; scene.add(sun);
    const put = (geometry, material, parent = scene) => { const mesh = new T.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; parent.add(mesh); return mesh; };
    const rocks = ROCKS.map(([x, z, r]) => `{ float r = length(vSpot.xz - vec2(${x.toFixed(2)}, ${z.toFixed(2)})) - ${r.toFixed(2)}; if (r < near) near = r; }`).join(' ');
    const sand = new Glow.Solid(); sand.middle = [0, -5, 0]; sand.face([[-12, 0, -7], [12, 0, -7], [12, 0, 9], [-12, 0, 9]], TINT.sand); put(sand.build(), Glow.clay({ grain: 0.16, scale: 16, rim: [0, 0, 0], color: `float near = 0.95; ${rocks} float along = near < 0.95 ? near : vSpot.z + 0.05 * sin(vSpot.x * 0.9); diffuseColor.rgb *= 0.74 + 0.32 * smoothstep(-0.5, 0.7, sin(along * 38.0));` }));
    const matte = Glow.clay({ grain: 0.2, scale: 9, rim: [0.05, 0.05, 0.06] }), cloth = () => Glow.clay({ grain: 0.1, scale: 14, rough: 0.8, rim: [0.18, 0.14, 0.10] }); put(court(), matte);
    [[-4.9, -4.1, 1.05, 3], [4.6, -4.3, 1.12, 8]].forEach(([x, z, size, seed]) => { const m = put(maple(seed), Glow.clay({ grain: 0.12, rim: [0.10, 0.03, 0.02], uniforms: { uTime: time }, vertex: 'transformed.x += sin(uTime * 1.3 + position.y * 2.0) * 0.018 * position.y;' })); m.position.set(x, 0, z); m.scale.setScalar(size); });
    const actor = (body, arms) => { const group = new T.Object3D(), skin = cloth(); scene.add(group); put(body, skin, group); const hands = put(arms, skin, group); hands.position.set(0, 0.6, 0.02); return { group, hands, skin }; };
    const hero = actor(heroShape(), swordArms(TINT.robe, 0.72, 0.5)), bodies = { blade: bladeShape(), bow: bowShape() }, hands = { blade: swordArms(TINT.dusk, 0.56, 0.1), bow: bowArms() }, foes = WAVES.map(([, kind]) => actor(bodies[kind], hands[kind]));
    const tile = new T.PlaneGeometry(0.93, 0.93); tile.rotateX(-Math.PI / 2); const danger = Array.from({ length: 26 }, () => { const mesh = new T.Mesh(tile, new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: DANGER, uniforms: { uTime: time, uPower: { value: 1 } }, transparent: true, premultipliedAlpha: true, depthWrite: false })); mesh.renderOrder = 3; scene.add(mesh); return mesh; });
    const lines = Glow.lines(700, W, VIEW), dots = Glow.sprites(1300); scene.add(lines, dots);
    return (stage = { view, scene, camera, time, hero, foes, danger, lines, dots, px: new T.Vector2(1.1 / W, 1.1 / VIEW) });
  }

  // ---------------------------------------------------------------- the picture
  const spin = (a, b, u) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * u; };
  function render(ctx, S) {
    const s = build();
    if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, u = S.phase === 'won' ? 1 : S.g % 1, { lines, dots, hero } = s, first = ease(u / 0.34), then = ease((u - 0.3) / 0.4), jolt = S.shake * 0.05; s.time.value = t; lines.begin(); dots.begin();
    s.camera.position.set(EYE[0] + Math.sin(t * 57) * jolt, EYE[1] + Math.sin(t * 71) * jolt, EYE[2]); s.camera.lookAt(...AIM);
    // the hero
    const a = S.old.hero, b = S.now.hero, hx = lerp(wx(a.x), wx(b.x), first), hz = lerp(wz(a.y), wz(b.y), first), far = Math.abs(a.x - b.x) + Math.abs(a.y - b.y), cut = S.now.news.some((n) => n.kind === 'cut' && n.x === b.x && n.y === b.y), run = first > 0 && first < 1 ? Math.sin(first * Math.PI) : 0;
    hero.group.position.set(hx, FLOOR + run * 0.12 * (far > 0), hz); hero.group.rotation.set(run * (far > 0 ? 0.35 : 0) * Math.cos(S.look), S.look, 0, 'YXZ'); hero.group.rotation.x = run * (far > 0 ? 0.4 : 0); hero.group.scale.set(1, 1 + Math.sin(t * 3) * 0.012, 1);
    const swing = cut && u < 0.75 ? lerp(-1.5, 1.35, ease((u - 0.12) / 0.2)) * (1 - ease((u - 0.5) / 0.25)) : Math.sin(t * 2) * 0.03; hero.hands.rotation.set(cut && u < 0.75 ? -0.25 : -0.55, swing, 0, 'YXZ'); hero.skin.uniforms.uRim.value.set(0.18 + S.hurt * 3, 0.14 + S.hurt * 0.2, 0.10);
    if (cut && u < 0.7) { const k = 1 - ease((u - 0.25) / 0.4), ax = wx(a.x), az = wz(a.y); for (let q = 0; q < 14; q++) { const w0 = S.look - 1.5 + q / 14 * 3 * ease((u - 0.1) / 0.2), w1 = w0 + 3 / 14; lines.put([hx + Math.sin(w0) * 0.95, FLOOR + 0.62, hz + Math.cos(w0) * 0.95], [hx + Math.sin(w1) * 0.95, FLOOR + 0.62, hz + Math.cos(w1) * 0.95], 9 * k, [2.6, 2.7, 3], 0.75 * k); } for (const y of [0.2, 0.42, 0.66]) lines.put([ax, FLOOR + y, az], [hx, FLOOR + y, hz], 5 * k, [1.0, 1.7, 2.8], 0.6 * k); }
    // the enemies, where the beat has brought them
    const falls = new Map(S.falls.map((f) => [f.foe.id, f])); let red = 0;
    s.foes.forEach((actor, id) => {
      const now = S.now.foes.find((f) => f.id === id), old = S.old.foes.find((f) => f.id === id), fall = falls.get(id), f = now || fall?.foe; actor.group.visible = Boolean(f) && !(fall && fall.t > 0.75); if (!actor.group.visible) return;
      const from = old || f, x = lerp(wx(from.x), wx(f.x), fall ? 1 : then), z = lerp(wz(from.y), wz(f.y), fall ? 1 : then), move = now && old && (from.x !== f.x || from.y !== f.y), hop = move ? Math.sin(then * Math.PI) * 0.12 : 0, born = !old && now ? ease(u / 0.6) : 1, aim = now ? (then > 0.4 ? now.aim : old?.aim) : null, dir = aim || (move ? [f.x - from.x, f.y - from.y] : [b.x - f.x, b.y - f.y]), want = Math.atan2(dir[0], dir[1]);
      S.turns[id] = spin(S.turns[id] ?? want, want, 1 - Math.exp(-S.dt * 12)); actor.group.position.set(x, FLOOR + hop + (1 - born) * 1.6, z); actor.group.rotation.set(0, S.turns[id], 0, 'YXZ'); actor.group.scale.setScalar(born < 1 ? 0.5 + 0.5 * born : 1);
      if (f.kind === 'blade') { const strike = now && old?.aim && u > 0.3 && u < 0.85 ? ease((u - 0.3) / 0.14) : 0; actor.hands.rotation.set(strike ? lerp(-1.9, 0.5, strike) : aim ? -1.9 + Math.sin(t * 22) * 0.03 : -0.35, 0, 0); } else actor.hands.rotation.set(aim ? 0 : 0.75, 0, 0);
      actor.skin.uniforms.uRim.value.set(aim ? 0.9 + 0.4 * Math.sin(t * 9) : 0.18, 0.12, 0.10);
      if (fall) { const k = ease(fall.t / 0.5); actor.group.position.x += Math.sin(fall.side) * k * 0.7; actor.group.position.z += Math.cos(fall.side) * k * 0.7; actor.group.position.y = FLOOR + Math.sin(k * Math.PI) * 0.35 - Math.max(0, fall.t - 0.5) * 3; actor.group.rotation.x = -k * 1.6; actor.group.scale.setScalar(1 - ease((fall.t - 0.4) / 0.35)); }
      // every blow is shown one beat before it lands
      const shown = now?.aim && then > 0.4 ? now : !now?.aim && old?.aim && now && u < 0.42 ? old : null; if (shown) { let cx = shown.x + shown.aim[0], cy = shown.y + shown.aim[1]; do { const m = s.danger[red++]; if (!m) break; m.visible = true; m.position.set(wx(cx), FLOOR + 0.012, wz(cy)); m.material.uniforms.uPower.value = shown.kind === 'blade' ? 1 : 0.78; cx += shown.aim[0]; cy += shown.aim[1]; } while (shown.kind === 'bow' && on(cx, cy)); }
    });
    for (; red < s.danger.length; red++) s.danger[red].visible = false;
    for (const q of S.arrows) { if (q.t > 0.4) continue; const k = clamp(q.t / 0.13, 0, 1), p = [lerp(wx(q.from[0]), wx(q.to[0]), k), FLOOR + 0.6, lerp(wz(q.from[1]), wz(q.to[1]), k)]; lines.put([wx(q.from[0]), FLOOR + 0.6, wz(q.from[1])], p, 6, [3, 0.7, 0.4], 0.9 * (1 - q.t / 0.4)); }
    for (const q of S.arcs) { const k = 1 - q.t / 0.3; if (k <= 0) continue; for (let i = 0; i < 6; i++) { const w = i / 6 * TAU; lines.put([wx(q.x) + Math.cos(w) * 0.1, FLOOR + 0.35, wz(q.y) + Math.sin(w) * 0.1], [wx(q.x) + Math.cos(w) * 0.55, FLOOR + 0.35, wz(q.y) + Math.sin(w) * 0.55], 5 * k, [2.8, 0.6, 0.4], 0.8 * k); } }
    // ink where somebody fell, and the splash of it
    for (const m of S.marks) for (let q = 0; q < 12; q++) { const w = q * 2.4 + m.id * 1.7, r = q < 5 ? q * 0.035 : 0.2 + 0.3 * U.hash(q, m.id, 7), size = (q < 5 ? 0.3 - q * 0.03 : 0.03 + 0.05 * U.hash(q, m.id, 8)) * ease(m.t * 5); dots.put(m.x + Math.cos(w) * r, FLOOR + 0.03, m.z + Math.sin(w) * r, size, [0.02, 0.02, 0.035], q < 5 ? 0.34 : 0.7, q < 5 ? DOT.puff : DOT.disc, { solid: 1, tall: 0.62 }); }
    for (const f of S.falls) if (f.t < 0.8) for (let q = 0; q < 26; q++) { const w = f.side + (U.hash(q, f.foe.id, 2) - 0.5) * 1.7, v = 1.2 + 3.6 * U.hash(q, f.foe.id, 3), y = 0.6 + (1 + 2.6 * U.hash(q, f.foe.id, 4)) * f.t - 6 * f.t * f.t; if (y > 0) dots.put(wx(f.foe.x) + Math.sin(w) * v * f.t, FLOOR + y, wz(f.foe.y) + Math.cos(w) * v * f.t, 0.045 + 0.06 * U.hash(q, f.foe.id, 5), [0.02, 0.02, 0.035], 0.95, DOT.disc, { solid: 1, tall: 0.8 }); }
    // the leaves never stop: drawing goes on while the rules wait
    for (let k = 0; k < 64; k++) { const v = (U.hash(k, 21) + t * (0.055 + 0.04 * U.hash(k, 22))) % 1, x = -6.5 + 13 * U.hash(k, 23) + Math.sin(t * 0.9 + k) * 0.5 + v * 1.2, z = -4.6 + 8.4 * U.hash(k, 24), y = 4.2 * (1 - v); dots.put(x, y + 0.12, z, 0.075, [light('#f04a2c', 1.1), light('#ff8a34', 1.1), light('#d02c28', 1.1)][k % 3], clamp((1 - v) * 9, 0, 1), DOT.square, { solid: 1, turn: t * (1.2 + U.hash(k, 25) * 2) + k, tall: 0.3 + 0.6 * Math.abs(Math.sin(t * 2.2 + k)) }); }
    for (let k = 0; k < 90; k++) { const side = U.hash(k, 32) > 0.5 ? 1 : -1, x = side * (3.75 + 2.6 * U.hash(k, 33)), z = -4.4 + 7 * U.hash(k, 34); dots.put(x, 0.05, z, 0.07, [light('#e8452c'), light('#f0802e'), light('#c22a2a')][k % 3], 1, DOT.square, { solid: 1, turn: k, tall: 0.6 }); }
    lines.end(); dots.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.22, time: t, extra: { uInk: S.ink, uHurt: S.hurt, uPx: s.px } });
  }

  // ---------------------------------------------------------------- orders
  const TAB = { x: (k) => 10 + k * 156, y: VIEW + 9, w: 152, h: 47 }, STOP = { x: W - 162, y: 12, w: 150, h: 46 };
  const inside = (m, b) => m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;
  // Where the fight stands once the orders in line are done.
  const ahead = (S) => S.queue.reduce((g, way) => play(g, way), S.now);
  function order(S, way) { if (S.phase !== 'fight') return; const room = S.clock === 'pause' ? 4 : 1; if (S.queue.length >= room) { if (room === 1) S.queue = [way]; return; } S.queue.push(way); }
  function yourTurn(S, I) {
    const m = I.mouse;
    if (m.clicked) {
      const tab = CLOCKS.findIndex((_, k) => inside(m, { ...TAB, x: TAB.x(k) })); if (tab >= 0) begin(S, CLOCKS[tab].key);
      else if (S.clock === 'pause' && inside(m, STOP)) S.paused = !S.paused;
      else if (m.y < VIEW) { const h = (S.clock === 'pause' ? ahead(S) : S.now).hero, [x, y] = project(wx(h.x), FLOOR + 0.3, wz(h.y)), dx = m.x - x, dy = (m.y - y) * 1.25; order(S, Math.hypot(dx, dy) < 26 ? -1 : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); }
    }
    ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].forEach((key, way) => { if (I.pressed.has(key)) order(S, way); });
    if (I.pressed.has('Space')) { if (S.clock === 'pause') S.paused = !S.paused; else order(S, -1); } CLOCKS.forEach(({ key }, k) => { if (I.pressed.has(`Digit${k + 1}`)) begin(S, key); });
  }

  function overlay(ctx, S) {
    const left = WAVES.length - S.now.felled, hits = S.run.count; pill(ctx, 12, 12, S.phase === 'won' ? (hits ? `Won with ${hits} ${hits === 1 ? 'hit' : 'hits'} taken` : 'Won without a scratch') : `${hits} ${hits === 1 ? 'hit' : 'hits'} taken, ${left} left`, { color: hits ? C.bad : C.good, size: 17 });
    if (S.clock === 'pause') { ctx.fillStyle = S.paused ? C.violet : C.bg + 'dd'; ctx.beginPath(); ctx.roundRect(STOP.x, STOP.y, STOP.w, STOP.h, 14); ctx.fill(); ctx.strokeStyle = C.violet; ctx.lineWidth = 2; ctx.stroke(); U.text(ctx, S.paused ? 'Run' : 'Pause', STOP.x + STOP.w / 2, STOP.y + 30, S.paused ? C.bg : C.ink, 19, 'center'); }
    else pill(ctx, W - 12, 12, S.phase === 'won' ? 'Time stands still' : S.clock === 'real' ? 'Time runs' : waits(S) ? (S.clock === 'move' ? 'Time creeps' : 'Time waits for you') : 'Time runs', { align: 'right', size: 17 });
    // the four orders, from where the hero will stand
    if (S.mine && S.phase === 'fight' && (S.clock !== 'pause' || S.paused)) { const g = S.clock === 'pause' ? ahead(S) : S.now; if (S.queue.length < (S.clock === 'pause' ? 4 : 1)) for (let way = 0; way < 4; way++) { const to = lead(g, way); if (!to) continue; const [x, y, k] = project(wx(to.x), FLOOR, wz(to.y)), ring = to.foe && !S.queue.length; ctx.lineWidth = ring ? 3 : 2; ctx.strokeStyle = ring ? C.yellow : C.bg; ctx.beginPath(); ctx.ellipse(x, y, k * (ring ? 0.46 : 0.13), k * (ring ? 0.34 : 0.1), 0, 0, TAU); ctx.stroke(); if (!ring) { ctx.fillStyle = to.foe ? C.yellow : C.ink; ctx.fill(); } } }
    if (S.clock === 'pause' && S.queue.length) { let g = S.now, from = project(wx(g.hero.x), FLOOR, wz(g.hero.y)); S.queue.forEach((way, k) => { const cuts = lead(g, way)?.foe; g = play(g, way); const p = project(wx(g.hero.x), FLOOR, wz(g.hero.y)); ctx.strokeStyle = C.violet; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); from = p; U.circle(ctx, p[0], p[1], 13, cuts ? C.yellow : C.violet); U.text(ctx, String(k + 1), p[0], p[1] + 5.5, C.bg, 16, 'center'); }); }
    ctx.lineWidth = 1; ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL);
    CLOCKS.forEach(({ key, name, tone }, k) => { const x = TAB.x(k), now = S.clock === key, run = S.runs[key]; ctx.fillStyle = now ? C.bg2 : C.bg; ctx.beginPath(); ctx.roundRect(x, TAB.y, TAB.w, TAB.h, 12); ctx.fill(); ctx.strokeStyle = now ? tone : C.line; ctx.lineWidth = now ? 2 : 1; ctx.stroke(); U.text(ctx, name, x + TAB.w / 2, TAB.y + 20, now ? C.ink : C.mute, 16.5, 'center'); U.text(ctx, run ? `${run.count} ${run.count === 1 ? 'hit' : 'hits'}, ${run.time.toFixed(0)} s` : 'not played yet', x + TAB.w / 2, TAB.y + 39, run ? tone : C.mute, 14.5, 'center'); });
    // game time against your time, one line for every clock
    const x0 = 30, y0 = H - 24, wide = W - x0 - 14, tall = 72, runs = Object.values(S.runs), last = Math.max(16, ...runs.map((r) => r.time)) * 1.03, top = Math.max(18, ...runs.map((r) => r.line.at(-1)[1])) * 1.05, px = (s) => x0 + s / last * wide, py = (b) => y0 - b / top * tall;
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0 - tall); ctx.lineTo(x0, y0); ctx.lineTo(W - 14, y0); ctx.stroke(); U.text(ctx, 'your seconds', W - 14, y0 + 17, C.mute, 14, 'right'); U.text(ctx, '0', x0, y0 + 17, C.mute, 14, 'center'); for (let k = 5; k < last - 4; k += 5) U.text(ctx, String(k), px(k), y0 + 17, C.mute, 14, 'center'); ctx.save(); ctx.translate(18, y0 - tall / 2); ctx.rotate(-Math.PI / 2); U.text(ctx, 'beats', 0, 0, C.mute, 14, 'center'); ctx.restore();
    for (const pass of [false, true]) CLOCKS.forEach(({ key, tone }) => { const run = S.runs[key], now = key === S.clock; if (!run || now !== pass) return; ctx.globalAlpha = now ? 1 : 0.5; ctx.strokeStyle = tone; ctx.lineWidth = now ? 3 : 2; ctx.lineJoin = 'round'; ctx.beginPath(); run.line.forEach(([s, b], k) => (k ? ctx.lineTo(px(s), py(b)) : ctx.moveTo(px(s), py(b)))); ctx.stroke(); if (now) for (const [s, b] of run.dots) U.circle(ctx, px(s), py(b), 3.6, tone); ctx.globalAlpha = now ? 1 : 0.65; ctx.strokeStyle = C.bad; ctx.lineWidth = 2.6; for (const [s, b] of run.hits) { const x = px(s), y = py(b); ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke(); } ctx.globalAlpha = 1; });
    ctx.lineWidth = 1;
  }

  define('time-space-and-game-logic', {
    h: H, fidelity: 'playable',
    modelNote: 'All four clocks call the same function once per beat, with the same twelve enemies arriving on the same beats. When the demo plays itself, one planner that looks four beats ahead makes every choice. It is given about half a second to think, longer with more enemies about, so its hits show what waiting is worth to it and are not a measurement of people. The rules of the fight are made up, and hits are only counted.',
    play: { controls: 'tap a direction', tap: 'Tap' },
    hint: 'Tap beside the hero to move that way. If an enemy stands within three tiles in that direction, the hero dashes and cuts them down. A red tile will be hit on the next beat, so do not be there. Win the fight in turns, then try the same fight in real time. The enemies and the rules are identical, and only the clock changed. Then try the two clocks between them. While paused, a yellow number is an order that will cut somebody down, and enemies move on every beat, so it can point at a tile that is still empty. In the chart, a flat line is time you had to think, a dot is an order you gave, and a cross is a hit you took. Keys: arrows to move, Space to stand still or to pause, 1 to 4 for the clock.',
    params: [{ k: 'beat', label: 'One beat in real time', min: 0.4, max: 1.4, step: 0.05, v: 0.65, unit: ' s' }],
    init() { const S = { t: 0, dt: 0, runs: {}, act: 0, mine: false, ink: 1, look: 0, turns: {}, shake: 0, hurt: 0, still: false }; begin(S, VISIT[0]); return S; },
    update(S, dt, P, I) {
      S.dt = dt; S.t += dt;
      if (S.mine === I.auto) { S.mine = !I.auto; S.runs = {}; if (S.mine) begin(S, S.clock); else { S.act = 0; begin(S, VISIT[0]); } }
      if (S.mine) { I.pinned = true; yourTurn(S, I); } else if (S.phase === 'fight') direct(S, dt);
      const rate = speed(S, P), { run } = S;
      if (S.phase === 'fight') { S.real += dt; const next = S.g + rate * dt; if (Math.floor(next) > Math.floor(S.g)) { S.g = Math.floor(next); tick(S); } else S.g = next; run.time = S.real; if (!run.last || S.real - run.last > 0.06 || rate !== run.rate) { run.line.push([S.real, S.g - 1]); run.last = S.real; run.rate = rate; } }
      else { S.ends += dt; if (S.ends > (S.mine ? 4 : 2.2)) { if (S.mine) begin(S, S.clock); else { S.act++; if (S.act % VISIT.length === 0) S.runs = {}; begin(S, VISIT[S.act % VISIT.length]); } } }
      S.look = spin(S.look, S.face, 1 - Math.exp(-dt * 22)); S.ink = toward(S.ink, S.phase === 'won' ? (S.ends > 0.7 ? 1 : 0) : rate > 0.5 ? 0 : 1, rate > 0.5 ? 16 : 7, dt); S.shake = toward(S.shake, 0, 7, dt); S.hurt = toward(S.hurt, 0, 4, dt);
      for (const f of S.falls) { if (f.t < 0.3 && f.t + dt >= 0.3) S.marks.push({ x: wx(f.foe.x) + Math.sin(f.side) * 0.4, z: wz(f.foe.y) + Math.cos(f.side) * 0.4, id: f.foe.id, t: 0 }); f.t += dt; } for (const list of [S.marks, S.arrows, S.arcs]) list.forEach((q) => { q.t += dt; });
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); overlay(ctx, S);
      const clock = CLOCKS.find((c) => c.key === S.clock), done = CLOCKS.filter((c) => S.runs[c.key]?.done);
      U.captions = [{ color: clock.tone, caption: clock.say }, ...(done.length > 1 ? [{ color: C.ink, caption: `Same enemies, same rules. ${done.map((c) => `${c.name}: ${S.runs[c.key].count} ${S.runs[c.key].count === 1 ? 'hit' : 'hits'}`).join('. ')}.` }] : [])];
    },
  });
})();
