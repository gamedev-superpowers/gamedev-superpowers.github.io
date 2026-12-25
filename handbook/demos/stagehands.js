// needs: glow
// Forgiveness beyond coyote time: a kabuki stage where a lion dancer runs and you jump. Stagehands dressed in black, whom
// the audience agrees not to see, do what the hidden rules of a platformer do: hold a board under a late step, push you
// round a corner, pull a flame away. A paper twin gets the same button presses without any help, so you see what each rule was worth.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT, pill } = Glow;
  const W = U.W, VIEW = 372, PANEL = 196, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the rules, in game pixels and seconds. The dancer is 8 by 13 pixels
  const RUN = 90, JUMP = 105, HELD = 0.2, FALL = 900, MOST = 160, SOFT = 40, STEP = 1 / 120, WIDE = 4, TALL = 13;
  const RULES = [
    { k: 'late', name: 'Late jump', base: 0.1, show: (v) => `${v.toFixed(2)} s` },
    { k: 'early', name: 'Early press', base: 0.1, show: (v) => `${v.toFixed(2)} s` },
    { k: 'corner', name: 'Corner', base: 4, show: (v) => `${+v.toFixed(1)} px` },
    { k: 'soft', name: 'Soft top', base: 1, show: (v) => (v ? `gravity ×${(1 / (1 + v)).toFixed(2)}` : 'gravity ×1') },
    { k: 'small', name: 'Small flames', base: 2, show: (v) => `${+v.toFixed(1)} px` },
    { k: 'long', name: 'Long reach', base: 4, show: (v) => `${+v.toFixed(1)} px` },
  ];
  const helpOf = (on, much) => Object.fromEntries(RULES.map(({ k, base }) => [k, on[k] ? base * much : 0]));
  const NONE = helpOf({}, 0);
  // One round of the stage. Boards are [from, to, top], blocks hang in the air, `at` tells the bot where to press.
  const LONG = 1008;
  const BOARDS = [[0, 126, 40], [166, 250, 40], [282, 314, 46], [354, 424, 40], [436, 506, 60], [557, 736, 60], [780, 890, 44], [926, 1008, 40]];
  const BLOCKS = [[384, 408, 62, 74]];
  const FLAMES = [[640, 650, 60, 77]];
  const COINS = [[836, 89.6]];
  const BOT = [[135, 0.2], [252, 0.2], [293.2, 0.32], [400, 0.25], [500, 0.4], [623.2, 0.22], [738, 0.2], [812, 0.25], [893, 0.15]];
  const LOOSE = [[148, 0.2], [252, 0.2], [283, 0.42], [393, 0.25], [492, 0.6], [609, 0.3], [738, 0.2], [808, 0.12], [893, 0.15]];
  const SAFE = [10, 176, 360, 444, 574, 660, 790, 936];

  const hits = (x, y, [x0, x1, y0, y1]) => x + WIDE > x0 && x - WIDE < x1 && y + TALL > y0 && y < y1;
  const solids = [...BOARDS.map(([a, b, top]) => [a, b, -400, top]), ...BLOCKS];
  // Everything repeats every LONG pixels, so look at the round the body is in and the one after it.
  const around = (x, list, test) => { const n = Math.floor(x / LONG); for (const k of [n - 1, n, n + 1]) for (const b of list) if (test([b[0] + k * LONG, b[1] + k * LONG, b[2], b[3]], k)) return true; return false; };
  const blocked = (x, y) => around(x, solids, (b) => hits(x, y, b));
  const newBody = (x, y) => ({ x, y, vy: 0, ground: true, air: 0, grace: 0, buffer: 0, early: 0, held: false, rise: 0, stuck: 0, dead: null, seen: new Set() });
  function stepBody(b, press, hold, help, tell) {
    const h = STEP; b.held = hold; if (press) { b.buffer = Math.max(help.early, h); b.early = 0; } else { b.buffer -= h; b.early += h; }
    if (b.ground) { b.grace = help.late; b.air = 0; } else { b.grace -= h; b.air += h; }
    if (b.buffer > 0 && (b.ground || (b.grace > 0 && !b.jumped))) {
      if (!b.ground) tell('late', b.air); else if (b.early > h * 1.5) tell('early', b.early);
      b.vy = JUMP; b.rise = HELD; b.ground = false; b.grace = 0; b.buffer = 0; b.jumped = true; b.from = b.x; tell('jump');
    }
    if (b.rise > 0 && hold) { b.rise -= h; b.vy = Math.max(b.vy, JUMP); } else b.rise = 0;
    if (!b.ground) b.vy = Math.max(-MOST, b.vy - FALL * (hold && Math.abs(b.vy) < SOFT ? 1 / (1 + help.soft) : 1) * h);
    const x = b.x + RUN * h; if (blocked(x, b.y)) b.stuck += h; else { b.x = x; b.stuck = 0; }
    const y = b.y + b.vy * h;
    if (b.ground) { if (!blocked(b.x, b.y - 0.5)) { b.ground = false; b.jumped = false; b.vy = 0; } }
    else if (!blocked(b.x, y)) b.y = y;
    else if (b.vy <= 0) { let top = -1e9; around(b.x, solids, (s) => { if (hits(b.x, y, s)) top = Math.max(top, s[3]); return false; }); b.y = top; b.vy = 0; b.ground = true; b.jumped = false; tell('land'); }
    else {
      // The head hit something. Try a few pixels to each side, and keep the speed if one of them is free all the way.
      let way = 0; for (let k = 0.5; k <= help.corner + 1e-6 && !way; k += 0.5) for (const s of [1, -1]) if (!way && !blocked(b.x + s * k, b.y) && !blocked(b.x + s * k, y)) way = s * k;
      if (way) { tell('corner', way); b.x += way; b.y = y; } else { b.vy = 0; b.rise = 0; tell('bonk'); }
    }
    around(b.x, FLAMES, (f, n) => { const id = `f${n} ${f[0]}`; if (!hits(b.x, b.y, f)) return false; const s = help.small, deep = Math.min(b.x + WIDE - f[0], f[1] - b.x + WIDE, f[3] - b.y); if (hits(b.x, b.y, [f[0] + s, f[1] - s, f[2], f[3] - s])) b.dead ||= 'burned'; else { b.near = Math.max(b.near || 0, deep); if (!b.seen.has(id)) { b.seen.add(id); tell('small', deep); } } return false; });
    around(b.x, COINS, ([cx, cy], n) => { const id = `c${n} ${cx}`; if (b.seen.has(id)) return false; const r = 4, dx = Math.max(0, Math.abs(cx - b.x) - WIDE - r), dy = Math.max(0, Math.abs(cy - b.y - TALL / 2) - TALL / 2 - r), off = Math.hypot(dx, dy); if (off <= help.long) { b.seen.add(id); tell('coin'); if (off > 0) tell('long', off); } return false; });
    if (b.y < -14) b.dead ||= 'fell'; if (b.stuck > 0.3) b.dead ||= 'stuck';
  }
  const nextSafe = (x) => { const n = Math.floor(x / LONG), at = x - n * LONG; for (const s of SAFE) if (s > at) return n * LONG + s; return (n + 1) * LONG + SAFE[0]; };
  const lastSafe = (x) => { const n = Math.floor(x / LONG), at = x - n * LONG; for (const s of [...SAFE].reverse()) if (s < at - 4) return n * LONG + s; return n * LONG + SAFE[0]; };
  const topAt = (x) => { const at = ((x % LONG) + LONG) % LONG; return BOARDS.find(([a, b]) => at >= a && at <= b)?.[2] ?? 40; };

  // ---------------------------------------------------------------- shapes. One unit is ten game pixels
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  function horn(solid, from, way, length, r0, r1, bend, tint, { n = 10, rings = 6, flat = 1, belly = 0, glow = 0 } = {}) {
    const right = V().crossVectors(way, bend).normalize(), p = from.clone(), dir = way.clone().normalize(), loops = [];
    for (let j = 0; j <= rings; j++) {
      const u = j / rings, r = lerp(r0, r1, u) + belly * Math.sin(u * Math.PI), up = V().crossVectors(right, dir).normalize(), loop = [];
      for (let k = 0; k < n; k++) { const a = k / n * TAU, out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a) / flat).normalize(); loop.push([p.clone().addScaledVector(up, Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r * flat).toArray(), out.toArray()]); }
      loops.push(loop); p.addScaledVector(dir, length / rings); dir.addScaledVector(bend, 1 / rings).normalize();
    }
    const paint = (j) => (Array.isArray(tint[0]) ? tint[Math.min(tint.length - 1, Math.floor(j / rings * tint.length))] : tint);
    for (let j = 0; j < rings; j++) for (let k = 0; k < n; k++) { const a = loops[j][k], b = loops[j][(k + 1) % n], c = loops[j + 1][(k + 1) % n], d = loops[j + 1][k]; for (const q of [a, b, c, a, c, d]) solid.push(q[0], q[1], paint(j), glow); }
    for (const [loop, face, tone] of [[loops[rings], dir.toArray(), paint(rings - 1)], [loops[0], way.clone().negate().toArray(), paint(0)]]) for (let k = 1; k + 1 < n; k++) for (const q of [loop[0], loop[k], loop[k + 1]]) solid.push(q[0], face, tone, glow);
    return solid;
  }
  function blob(solid, x, y, z, rx, ry, rz, tint, paint, glow = 0) {
    const ball = new T.SphereGeometry(1, 22, 16).toNonIndexed().attributes.position, n = V();
    for (let i = 0; i < ball.count; i++) { const at = [ball.getX(i), ball.getY(i), ball.getZ(i)]; n.set(at[0] / rx, at[1] / ry, at[2] / rz).normalize(); solid.push([x + at[0] * rx, y + at[1] * ry, z + at[2] * rz], n.toArray(), paint ? paint(...at) : tint, glow); }
    return solid;
  }
  const RED = light('#d9261c'), CRIMSON = light('#9e1216'), GOLD = light('#e8b23a'), WHITE = light('#fbf6ea'), INK = light('#17130f'), LACQUER = light('#231512'), WOOD = light('#d8a868'), TEAL = light('#0f5a5c'), SKIN = light('#f0c9a0'), CLOTH = light('#0c0d12'), ORANGE = light('#ff8a1c');
  const shapes = {
    // the lion dancer, looking along x
    torso: () => {
      const s = new Glow.Solid(); s.turned([[0.23, 0.46], [0.21, 0.60], [0.23, 0.82], [0.13, 0.98], [0.06, 1.02]], 18, [LACQUER, WHITE, WHITE, WHITE]);
      for (const k of [-1, 1]) { horn(s, V(0.0, 0.97, k * 0.08), V(0, -0.12, k), 0.34, 0.05, 0.17, V(0, -0.3, 0), [TEAL, TEAL, TEAL, GOLD], { flat: 0.35, rings: 8 }); blob(s, 0.215, 0.72, k * 0.09, 0.03, 0.05, 0.05, GOLD); }
      return s;
    },
    leg: () => { const s = horn(new Glow.Solid(), V(0, 0.02, 0), V(0, -1, 0), 0.38, 0.13, 0.22, V(0, 0, 0.001), [RED, RED, RED, RED, GOLD, CRIMSON], { rings: 12, belly: 0.03 }); return blob(s, 0.05, -0.43, 0, 0.13, 0.06, 0.07, WHITE); },
    sleeve: () => { const s = horn(new Glow.Solid(), V(), V(0, -1, 0), 0.40, 0.08, 0.17, V(0, 0, 0.001), [WHITE, WHITE, WHITE, WHITE, RED], { rings: 10, flat: 0.6 }); return blob(s, 0, -0.44, 0, 0.065, 0.075, 0.06, WHITE); },
    head: () => {
      const s = blob(new Glow.Solid(), 0, 0, 0, 0.29, 0.31, 0.28, WHITE); blob(s, -0.05, 0.10, 0, 0.29, 0.29, 0.30, INK); blob(s, 0.10, 0.33, 0, 0.10, 0.09, 0.12, GOLD);
      for (const k of [-1, 1]) {
        const on = (a, b, r = 0.30) => V(Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 1.05, k * Math.sin(a) * Math.cos(b) * r * 0.98), stroke = (list, w, tint) => { for (let j = 0; j + 1 < list.length; j++) { const p = on(...list[j]), q = on(...list[j + 1]), d = q.clone().sub(p); horn(s, p, d.clone().normalize(), d.length() * 1.12, w, j === list.length - 2 ? w * 0.3 : w, p.clone().normalize().multiplyScalar(-0.2), tint, { n: 6, rings: 2 }); } };
        stroke([[0.22, 0.24], [0.5, 0.40], [0.85, 0.62]], 0.034, INK); stroke([[0.26, -0.02], [0.62, 0.12], [1.0, 0.40]], 0.030, RED); stroke([[0.20, -0.22], [0.6, -0.30], [0.95, -0.06]], 0.030, RED); stroke([[0.02, -0.52], [0.28, -0.62]], 0.026, RED);
        const e = on(0.44, 0.09, 0.285); blob(s, e.x, e.y, e.z, 0.035, 0.05, 0.055, WHITE); blob(s, e.x + 0.022, e.y, e.z, 0.022, 0.034, 0.032, INK);
      }
      return s;
    },
    // a stagehand in black, looking along z
    robe: () => new Glow.Solid().turned([[0.30, 0], [0.27, 0.25], [0.20, 0.62], [0.24, 0.88], [0.14, 1.02], [0.05, 1.06]], 18, CLOTH),
    hood: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.215, 0.25, 0.22, CLOTH); s.turned([[0.225, 0.02], [0.235, 0.05], [0.225, 0.08]], 18, light('#3a3d49')); horn(s, V(0, 0.06, 0.205), V(0, -1, 0.10), 0.36, 0.17, 0.20, V(0, 0, -0.05), light('#262933'), { flat: 0.12, n: 12 }); return s; },
    arm: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.11, 0.085, V(0, 0.001, 0), CLOTH),
    hand: () => blob(new Glow.Solid(), 0, 0, 0, 0.075, 0.075, 0.075, SKIN),
    pole: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.026, 0.020, V(0, 0.001, 0), INK, { n: 6, rings: 1 }),
    board: () => { const s = new Glow.Solid(); s.box(0.5, -0.07, 0, 1, 0.14, 1.1, WOOD, { bevel: 0.02 }); s.box(0.5, -0.07, 0.56, 1, 0.16, 0.05, RED, { bevel: 0.01 }); return s; },
    wing: () => { const s = new Glow.Solid(); s.middle = [0, -9, 0]; const fan = (r, tint, y) => { const list = [[0, y, 0]]; for (let k = 0; k <= 9; k++) { const a = -0.9 + k * 0.25, q = r * (0.78 + 0.22 * Math.sin(k * 1.1)); list.push([Math.sin(a) * q, y, Math.cos(a) * q]); } for (let k = 1; k < 10; k++) s.face([list[0], list[k], list[k + 1]], tint, 0.5); }; fan(0.46, INK, 0); fan(0.41, ORANGE, 0.008); fan(0.24, light('#ffe9a0'), 0.016); return s; },
    moth: () => horn(new Glow.Solid(), V(-0.2, 0, 0), V(1, 0, 0), 0.42, 0.03, 0.03, V(0, 0.2, 0), INK),
    brazier: () => { const s = new Glow.Solid(); s.turned([[0.16, -0.02], [0.10, 0.02], [0.36, 0.06], [0.42, 0.14], [0.36, 0.14]], 14, INK, { z: 0 }); return s; },
    cloud: () => { const s = new Glow.Solid(); for (const [x, y, z, r] of [[-1.55, -0.10, 0, 0.30], [-1.0, 0.02, 0.05, 0.46], [-0.25, 0.10, -0.05, 0.58], [0.6, 0.06, 0.05, 0.52], [1.25, -0.04, 0, 0.38], [-0.65, -0.14, 0.22, 0.36], [0.2, -0.16, 0.24, 0.40], [0.95, -0.18, 0.2, 0.32]]) blob(s, x, y - 0.5, z, r, r * 0.74, r * 0.6, WHITE, (a, b) => (b < -0.35 ? light('#f3c9b4') : WHITE)); return s; },
    sign: () => { const s = new Glow.Solid(), [a, b, y0, y1] = BLOCKS[0].map((v) => v / 10), x = (a + b) / 2, y = (y0 + y1) / 2; s.box(x, y, -0.1, b - a, y1 - y0, 1.0, RED, { bevel: 0.05 }); for (const q of [a + 0.13, b - 0.13]) s.box(q, y, -0.1, 0.28, y1 - y0 + 0.04, 1.06, GOLD, { bevel: 0.03 }); for (const q of [a + 0.5, b - 0.5]) horn(s, V(q, y1, -0.1), V(0, 1, 0), 9, 0.035, 0.035, V(0, 0, 0.001), light('#c9a46a'), { n: 6, rings: 1 }); return s; },
  };
  function platforms() {
    const s = new Glow.Solid(), random = U.rng(5), back = -1.5, front = 0.55, mid = (back + front) / 2, deep = front - back;
    for (const [a, b, top] of BOARDS.map((q) => q.map((v) => v / 10))) {
      const n = Math.max(1, Math.round((b - a) / 0.62)), w = (b - a) / n; for (let k = 0; k < n; k++) s.box(a + (k + 0.5) * w, top - 0.10, mid, w - 0.012, 0.20, deep + 0.12, light('#d8a868', 0.82 + 0.3 * random()), { bevel: 0.015 });
      s.box((a + b) / 2, top - 0.27, mid, b - a - 0.02, 0.14, deep + 0.02, RED, { bevel: 0.02 }); s.box((a + b) / 2, top / 2 - 1.2, mid, b - a - 0.08, top + 1.8, deep - 0.06, LACQUER, { bevel: 0.03 });
      const m = Math.max(1, Math.round((b - a - 0.3) / 1.7)), p = (b - a - 0.2) / m; for (let k = 0; k <= m; k++) s.box(a + 0.1 + k * p, top / 2 - 1.2, front - 0.02, 0.10, top + 1.7, 0.10, GOLD, { bevel: 0.02 });
      for (let k = 0; k < m; k++) { const x = a + 0.1 + (k + 0.5) * p, y = top - 1.18, r = Math.min(0.46, p * 0.36); s.middle = [x, y, -9]; const disc = (q, tint, z) => { for (let j = 0; j < 20; j++) { const u = j / 20 * TAU, v = (j + 1) / 20 * TAU; s.face([[x, y, z], [x + Math.cos(u) * q, y + Math.sin(u) * q, z], [x + Math.cos(v) * q, y + Math.sin(v) * q, z]], tint); } }; disc(r, GOLD, front - 0.02); disc(r * 0.84, LACQUER, front - 0.012); for (let j = 0; j < 5; j++) { const u = j / 5 * TAU + TAU / 4, cx = x + Math.cos(u) * r * 0.42, cy = y + Math.sin(u) * r * 0.42; s.middle = [cx, cy, -9]; const petal = []; for (let i = 0; i < 9; i++) { const v = i / 9 * TAU; petal.push([cx + Math.cos(v) * r * 0.27, cy + Math.sin(v) * r * 0.27, front - 0.005]); } s.face(petal, GOLD); } s.middle = [0, 0, 0]; }
    }
    return s;
  }
  function lanterns() {
    const s = new Glow.Solid(); for (let k = 0; k < 24; k++) { const x = 2.1 + k * 4.2, y = 11.15 + 0.35 * Math.sin(k * 2.1), z = -3.4; s.turned([[0.18, y - 0.62], [0.42, y - 0.42], [0.50, y], [0.42, y + 0.42], [0.18, y + 0.62]], 14, [light('#ff4a2a'), light('#ff5a30')], { x, z, glow: 1.5 }); s.turned([[0.2, y + 0.60], [0.2, y + 0.72]], 12, INK, { x, z }); s.turned([[0.2, y - 0.74], [0.2, y - 0.60]], 12, INK, { x, z }); horn(s, V(x, y + 0.7, z), V(0, 1, 0), 4, 0.02, 0.02, V(0, 0, 0.001), INK, { n: 5, rings: 1 }); }
    return s;
  }

  // ---------------------------------------------------------------- painted scenery, drawn once on flat canvases
  const sheet = (w, h, paint, wrap = true) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; paint(canvas.getContext('2d'), w, h); const map = new T.CanvasTexture(canvas); map.anisotropy = 4; if (wrap) map.wrapS = T.RepeatWrapping; return map; };
  function paintWaves(g, w, h) {
    const n = 3, L = w / n, base = h * 0.98;
    for (let k = -1; k <= n; k++) {
      const x = k * L, hook = () => { g.beginPath(); g.moveTo(x - L * 0.1, base + 40); g.lineTo(x - L * 0.1, h * 0.70); g.bezierCurveTo(x + L * 0.20, h * 0.72, x + L * 0.22, h * 0.12, x + L * 0.62, h * 0.10); g.bezierCurveTo(x + L * 0.86, h * 0.10, x + L * 0.98, h * 0.30, x + L * 0.90, h * 0.44); g.bezierCurveTo(x + L * 0.86, h * 0.33, x + L * 0.74, h * 0.30, x + L * 0.68, h * 0.40); g.bezierCurveTo(x + L * 0.60, h * 0.56, x + L * 0.80, h * 0.72, x + L * 1.02, h * 0.70); g.lineTo(x + L * 1.02, base + 40); g.closePath(); };
      hook(); g.fillStyle = '#123f7c'; g.fill(); g.save(); g.clip();
      for (let j = 0; j < 7; j++) { g.beginPath(); g.moveTo(x - L * 0.1, h * (0.80 + j * 0.055)); g.bezierCurveTo(x + L * (0.24 + j * 0.03), h * (0.80 + j * 0.05), x + L * (0.26 + j * 0.035), h * (0.22 + j * 0.10), x + L * (0.62 + j * 0.01), h * (0.17 + j * 0.055)); g.strokeStyle = j % 2 ? '#2f7cc0' : '#8fd0ea'; g.lineWidth = j % 2 ? 12 : 6; g.stroke(); }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const cx = x + L * (0.36 + i * 0.13 + (j % 2) * 0.065), cy = h * (0.80 + j * 0.055); for (const [r, c] of [[27, '#0d2f61'], [21, '#bfe4f2'], [15, '#1c5a9c'], [8, '#bfe4f2']]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = c; g.fill(); } }
      g.restore(); hook(); g.strokeStyle = '#081c3c'; g.lineWidth = 5; g.stroke();
      const foam = [[0.34, 0.40, 15], [0.38, 0.31, 18], [0.43, 0.22, 20], [0.50, 0.14, 23], [0.58, 0.10, 25], [0.67, 0.09, 26], [0.76, 0.12, 26], [0.84, 0.18, 25], [0.90, 0.26, 24], [0.93, 0.35, 21], [0.91, 0.44, 17], [0.84, 0.36, 13], [0.76, 0.32, 12], [0.95, 0.50, 9], [0.99, 0.40, 9], [0.88, 0.55, 7]];
      for (const [fx, fy, r] of foam) { g.beginPath(); g.arc(x + L * fx, h * fy, r + 4, 0, TAU); g.fillStyle = '#081c3c'; g.fill(); } for (const [fx, fy, r] of foam) { g.beginPath(); g.arc(x + L * fx, h * fy, r, 0, TAU); g.fillStyle = '#f7f3e6'; g.fill(); g.beginPath(); g.arc(x + L * fx - r * 0.1, h * fy + r * 0.15, r * 0.55, 0.3, 3.6); g.strokeStyle = '#a9cfe0'; g.lineWidth = 3; g.stroke(); }
    }
  }
  function paintDrop(g, w, h) {
    const random = U.rng(12);
    const sun = [w * 0.30, h * 0.40, h * 0.27]; g.beginPath(); g.arc(...sun, 0, TAU); g.fillStyle = '#cf2016'; g.fill();
    const mist = (x, y, l, t, c) => { g.fillStyle = c; for (let k = 0; k < 3; k++) { g.beginPath(); g.roundRect(x + (k - 1) * l * 0.22, y + (k - 1) * t * 0.9, l * (1 - 0.2 * Math.abs(k - 1)), t, t / 2); g.fill(); } }; for (const [x, y, l, t] of [[0.10, 0.60, 0.26, 0.030], [0.33, 0.27, 0.20, 0.024], [0.62, 0.20, 0.22, 0.026], [0.80, 0.66, 0.26, 0.030]]) { mist(w * x - 3, h * y + 5, w * l, h * t, '#b9852c'); mist(w * x, h * y, w * l, h * t, '#fbe9b4'); }
    // far hills
    for (const [y, c, a, s] of [[0.80, '#7f9c86', 0.10, 1.0], [0.88, '#41705f', 0.07, 2.7]]) { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const u = x / w * TAU; g.lineTo(x, h * (y - a * (0.5 + 0.5 * Math.sin(u * 2 + s)) - a * 0.4 * Math.sin(u * 5 + s * 3))); } g.lineTo(w, h); g.fillStyle = c; g.fill(); }
    const pad = (x, y, rx, ry) => {
      const lobes = []; for (let k = 0; k < 9; k++) { const a = Math.PI * (1 + k / 8); lobes.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry, ry * (0.62 + 0.2 * random())]); } g.fillStyle = '#0b2f24'; for (const [a, b, r] of lobes) { g.beginPath(); g.arc(a, b, r + 5, 0, TAU); g.fill(); } g.beginPath(); g.ellipse(x, y, rx, ry * 0.8, 0, 0, TAU); g.fill();
      for (const [a, b, r] of lobes) { g.beginPath(); g.arc(a, b, r, 0, TAU); g.fillStyle = '#1b6a45'; g.fill(); g.strokeStyle = '#8fc46a'; g.lineWidth = 2.5; for (let j = 0; j < 9; j++) { const u = Math.PI * (1.08 + j / 8 * 0.84); g.beginPath(); g.moveTo(a, b + r * 0.45); g.lineTo(a + Math.cos(u) * r * 0.86, b + Math.sin(u) * r * 0.86); g.stroke(); } }
      g.fillStyle = '#14503a'; g.beginPath(); g.ellipse(x, y + ry * 0.35, rx * 0.95, ry * 0.42, 0, 0, TAU); g.fill();
    };
    const pine = (x, y, s, f) => { const limb = (list, w0, w1) => { for (const [c, more] of [['#1c0f0a', 8], ['#6b3f26', 0]]) { g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; for (let j = 0; j + 1 < list.length; j++) { g.lineWidth = (lerp(w0, w1, j / (list.length - 1)) + more) * s; g.beginPath(); g.moveTo(x + list[j][0] * s * f, y - list[j][1] * s); g.lineTo(x + list[j + 1][0] * s * f, y - list[j + 1][1] * s); g.stroke(); } } };
      limb([[0, 0], [26, 90], [-14, 190], [40, 290], [10, 390], [60, 470]], 58, 22); limb([[-10, 180], [-90, 230], [-170, 236]], 26, 12); limb([[36, 285], [130, 320], [220, 312]], 26, 12); limb([[12, 385], [-70, 430], [-120, 432]], 20, 10);
      for (const [a, b, rx, ry] of [[-190, 262, 110, 40], [236, 340, 118, 42], [-132, 462, 92, 36], [66, 520, 130, 48], [96, 210, 74, 28]]) pad(x + a * s * f, y - b * s, rx * s, ry * s); };
    for (const off of [-w, 0, w]) { pine(w * 0.66 + off, h * 1.02, 1.32, 1); pine(w * 0.98 + off, h * 1.05, 0.95, -1); }
  }
  const FLAT_V = 'varying vec2 vUv; varying vec3 vSpot; varying vec4 vClip; void main() { vUv = uv; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vClip = projectionMatrix * viewMatrix * vec4(vSpot, 1.0); gl_Position = vClip; }';
  const DROP = `${Glow.NOISE} varying vec2 vUv; varying vec3 vSpot; varying vec4 vClip; uniform sampler2D uArt; uniform float uTime;
    void main() {
      vec2 at = vClip.xy / vClip.w, g = vSpot.xy / 1.55, i = floor(g), f = fract(g); float n = hash(i + 3.0), m = hash(i + 11.0);
      vec3 gold = mix(vec3(0.60, 0.29, 0.050), vec3(0.74, 0.39, 0.085), n); gold *= 0.90 + 0.14 * fbm(vSpot.xy * 2.2 + n * 20.0); vec2 e = min(f, 1.0 - f); float seam = min(e.x, e.y); gold *= 1.0 - 0.20 * smoothstep(0.035, 0.0, seam); gold += vec3(0.30, 0.19, 0.06) * smoothstep(0.05, 0.03, abs(seam - 0.05)) * 0.35 * m;
      float sheen = pow(max(0.0, cos((at.x - (m - 0.5) * 2.6) * 1.7 + (f.x - 0.5) * 0.3)), 14.0); gold += vec3(0.75, 0.44, 0.16) * sheen * 0.42 * (0.5 + n);
      vec4 a = texture2D(uArt, vUv); vec3 art = pow(a.rgb, vec3(2.2)) * (0.90 + 0.2 * noise(vSpot.xy * 14.0)); art = mix(art, vec3(0.62, 0.36, 0.12), 0.20 * (1.0 - smoothstep(0.25, 0.6, art.r))); vec3 c = mix(gold, art, a.a) * 0.88;
      c *= mix(0.50, 1.08, smoothstep(-1.15, 0.1, at.y)) * (1.0 - 0.30 * dot(at * vec2(0.8, 0.5), at * vec2(0.8, 0.5))); gl_FragColor = vec4(c, 1.0);
    }`;
  const WAVE = `varying vec2 vUv; varying vec4 vClip; uniform sampler2D uArt; uniform vec3 uTint; uniform float uMove, uShade;
    void main() { vec2 q = vec2(vUv.x + uMove, vUv.y); vec4 a = texture2D(uArt, q), b = texture2D(uArt, q + vec2(-0.004, 0.012)); vec3 c = pow(a.rgb, vec3(2.2)) * uTint * mix(uShade, 1.0, smoothstep(0.0, 0.9, vUv.y)); float edge = max(b.a - a.a, 0.0); vec4 o = vec4(c * a.a, a.a); o = o + vec4(vec3(0.42, 0.24, 0.10) * edge * 0.8, edge) * (1.0 - o.a); if (o.a < 0.01) discard; gl_FragColor = o; }`;
  // The flame is as wide and as tall as its box in the rules. The bright part inside is all that burns.
  const FLAME = `${Glow.NOISE} varying vec2 vUv; uniform float uTime, uLean, uSmall; float shape(float u) { return u <= 0.0 || u >= 1.0 ? 0.0 : min(1.0, 2.1 * sqrt(u + 0.03) * pow(1.0 - u, 0.75)); }
    void main() {
      vec2 p = vec2((vUv.x - 0.5) * 26.0, vUv.y * 28.0 - 1.0); float up = clamp(p.y / 17.0, 0.0, 1.4), lick = noise(vec2(p.y * 0.34 - uTime * 7.0, 3.0)) - 0.5, side = sign(p.x); p.x -= up * up * uLean * 10.0 + up * (1.9 * lick + 0.7 * sin(uTime * 8.0 - p.y * 0.5));
      float tip = 17.0 + 1.2 * sin(uTime * 13.0), curl = 0.9 * sin(p.y * 0.9 - uTime * 10.0 + side * 1.3) * up, outer = 5.0 * shape(p.y / tip) + curl - abs(p.x), k = max(5.0 - uSmall, 0.02), inner = k * shape(p.y / max(17.0 - uSmall, 1.0)) - abs(p.x), e = 0.45;
      float a = smoothstep(-e, 0.0, outer), core = smoothstep(-0.2, 0.35, inner) * step(0.05, k); vec3 c = mix(vec3(0.42, 0.016, 0.01), vec3(1.15, 0.13, 0.02), smoothstep(0.25, 0.75, outer)); c = mix(c, vec3(1.35, 0.33, 0.035), smoothstep(1.2, 1.5, outer + 0.5 * lick)); vec3 hot = mix(vec3(2.6, 1.05, 0.12), vec3(3.4, 2.6, 1.3), smoothstep(0.6, 2.2, inner)); c = mix(c, hot, core); a = max(a, core); if (a < 0.01) discard; gl_FragColor = vec4(c * a, a);
    }`;
  const CURTAIN = `${Glow.NOISE} varying vec2 vUv; varying vec3 vSpot; uniform float uTime; void main() { float s = floor(fract(vUv.x * 2.0) * 3.0); vec3 c = s < 0.5 ? vec3(0.012, 0.012, 0.014) : s < 1.5 ? vec3(0.62, 0.16, 0.035) : vec3(0.02, 0.17, 0.085); float w = vUv.x * 60.0 + 1.6 * noise(vec2(vUv.x * 9.0, vUv.y * 1.5 + uTime * 0.2)); c *= 0.55 + 0.45 * sin(w) + 0.25 * sin(w * 0.37); c += 0.012; gl_FragColor = vec4(c * 1.2, 1.0); }`;
  const GRADE = 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.52); c *= 1.0 - dot(q, q) * 0.75; float l = dot(c, vec3(0.3, 0.6, 0.1)); return max(mix(vec3(l), c, 1.10), 0.0); }';

  // ---------------------------------------------------------------- the stage
  const LENS = 22, WIDE_VIEW = 14.6, TILE = 34, ROWS = [{ z: -5.2, y: 1.6, h: 3.6, l: 13, tint: [0.62, 0.66, 0.70], sway: 0.021, pace: 0.7 }, { z: -2.7, y: 1.25, h: 3.4, l: 11.5, tint: [0.82, 0.86, 0.90], sway: 0.026, pace: 0.9 }, { z: 1.6, y: 1.45, h: 3.0, l: 10.5, tint: [1.0, 1.0, 1.0], sway: 0.030, pace: 1.15 }];
  let stage = null;
  const LOCKS = 46, KNOTS = 11;
  function maneMesh(material) {
    const verts = LOCKS * (KNOTS - 1) * 6, g = new T.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['glow', 1]]) g.setAttribute(name, new T.BufferAttribute(new Float32Array(verts * size), size));
    const c = g.attributes.color.array; for (let k = 0; k < LOCKS; k++) { const tone = light(U.hash(k, 5) > 0.75 ? '#ff4a2c' : '#d3170f', 0.55 + 0.75 * U.hash(k, 6)); for (let q = 0; q < (KNOTS - 1) * 6; q++) c.set(tone, (k * (KNOTS - 1) * 6 + q) * 3); }
    const m = new T.Mesh(g, material); m.frustumCulled = false; m.castShadow = true; return m;
  }
  function drawMane(mesh, chain, t, flat) {
    const p = mesh.geometry.attributes.position.array, n = mesh.geometry.attributes.normal.array; let o = 0; const put = (x, y, z, nx, ny, nz) => { p[o] = x; p[o + 1] = y; p[o + 2] = z; n[o] = nx; n[o + 1] = ny; n[o + 2] = nz; o += 3; };
    for (let k = 0; k < LOCKS; k++) {
      const a = U.hash(k, 1) * TAU, r = Math.sqrt(U.hash(k, 2)), long = 0.78 + 0.22 * U.hash(k, 3), w0 = 0.045 + 0.03 * U.hash(k, 4), row = [];
      for (let j = 0; j < KNOTS; j++) { const u = j / (KNOTS - 1) * long, f = u * (chain.length - 1), i = Math.min(chain.length - 2, Math.floor(f)), v = f - i, A = chain[i], B = chain[i + 1], dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, wide = 0.13 + 0.30 * Math.max(0, Math.sin(Math.min(1, u * 1.15) * Math.PI)) ** 0.8, side = Math.cos(a) * r * wide + 0.05 * u * Math.sin(t * 7 + k * 1.7 + u * 7); row.push([lerp(A.x, B.x, v) - dy / l * side, lerp(A.y, B.y, v) + dx / l * side, flat ? 0.02 : Math.sin(a) * r * wide * 0.9, -dy / l, dx / l, w0 * (1 - 0.78 * u * u)]); }
      for (let j = 0; j + 1 < KNOTS; j++) { const A = row[j], B = row[j + 1], c = (q, s) => put(q[0] + q[3] * q[5] * s, q[1] + q[4] * q[5] * s, q[2], q[3] * s * 0.75, q[4] * s * 0.75, 0.66); c(A, 1); c(A, -1); c(B, -1); c(A, 1); c(B, -1); c(B, 1); }
    }
    mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.normal.needsUpdate = true;
  }
  function open() {
    if (stage || !T) return stage;
    const view = Glow.view({ grade: GRADE, shadows: true }); if (!view) return null;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 1, 80), time = { value: 0 }, lean = { value: 0 };
    const key = new T.DirectionalLight(0xffe2b8, 3.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 9, bottom: -9, near: 1, far: 40 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.radius = 2; const foot = new T.DirectionalLight(0xff9a4a, 0.9), back = new T.DirectionalLight(0xffd890, 1.7); scene.add(key, key.target, foot, foot.target, back, back.target, new T.HemisphereLight(0xfff0d8, 0x6a4028, 1.0));
    const cloth = Glow.clay({ rough: 0.72, grain: 0.10, scale: 9, rim: [0.30, 0.17, 0.06] }), lacquer = Glow.clay({ rough: 0.34, grain: 0.08, scale: 3, rim: [0.10, 0.05, 0.02] }), black = Glow.clay({ rough: 0.85, grain: 0.10, scale: 12, rim: [0.16, 0.12, 0.09] }), hair = Glow.clay({ rough: 0.36, grain: 0.05, side: T.DoubleSide, rim: [0.25, 0.03, 0.01] }), paper = Glow.clay({ rough: 0.6, grain: 0.05, side: T.DoubleSide });
    const pale = new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, uniforms: { uFade: { value: 1 } }, vertexShader: 'attribute vec3 color; varying vec3 vN; varying float vTone; void main() { vN = normalMatrix * normal; vTone = dot(color, vec3(0.33)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uFade; varying vec3 vN; varying float vTone; void main() { vec3 n = normalize(vN); gl_FragColor = vec4(mix(vec3(0.20, 0.34, 0.62), vec3(0.92, 0.97, 1.04), clamp(0.30 + 0.35 * abs(n.z) + 0.55 * vTone, 0.0, 1.0)), 0.92 * uFade); }' });
    const geo = Object.fromEntries(Object.entries(shapes).map(([k, make]) => [k, make().build()])), mesh = (g, m = cloth, cast = true) => { const q = new T.Mesh(g, m); q.frustumCulled = false; q.castShadow = q.receiveShadow = cast; return q; };
    const art = sheet(2048, 1100, paintDrop), foamy = sheet(1536, 512, paintWaves), drops = [0, 1, 2].map(() => { const q = new T.Mesh(new T.PlaneGeometry(TILE, TILE * 1100 / 2048), new T.ShaderMaterial({ vertexShader: FLAT_V, fragmentShader: DROP, uniforms: { uArt: { value: art }, uTime: time } })); q.position.set(0, 7.2, -8); q.frustumCulled = false; scene.add(q); return q; });
    const waves = ROWS.map((row, k) => { const g = new T.PlaneGeometry(44, row.h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 44 / row.l); const q = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: FLAT_V, fragmentShader: WAVE, transparent: true, premultipliedAlpha: true, depthWrite: false, uniforms: { uArt: { value: foamy }, uTint: { value: V(...row.tint) }, uMove: { value: 0 }, uShade: { value: 0.45 } } })); q.renderOrder = k < 2 ? 1 + k : 6; q.frustumCulled = false; scene.add(q); return q; });
    const set = [0, 1].map(() => { const root = new T.Group(), hang = new T.Mesh(new T.PlaneGeometry(7.2, 16, 1, 1), new T.ShaderMaterial({ vertexShader: FLAT_V, fragmentShader: CURTAIN, uniforms: { uTime: time } })); hang.position.set(0.5, 8, -5.9); hang.frustumCulled = false; root.add(mesh(geo.platforms || (geo.platforms = platforms().build()), lacquer), mesh(geo.sign, lacquer), mesh(geo.lanterns || (geo.lanterns = lanterns().build()), Glow.clay({ rough: 0.7, grain: 0.1 }), false), hang); scene.add(root); return root; });
    const dancer = (mats, flat) => { const root = new T.Group(), body = new T.Group(), head = mesh(geo.head, mats.skin, !flat), legs = [1, -1].map((s) => { const q = mesh(geo.leg, mats.cloth, !flat); q.position.set(0, 0.50, s * 0.12); body.add(q); return q; }), arms = [1, -1].map((s) => { const q = mesh(geo.sleeve, mats.cloth, !flat); q.position.set(0, 0.92, s * 0.27); body.add(q); return q; }); body.add(mesh(geo.torso, mats.cloth, !flat), head); head.position.y = 1.16; root.add(body); const mane = maneMesh(mats.hair); scene.add(root, mane); if (flat) { root.traverse((q) => { q.renderOrder = 4; }); mane.renderOrder = 3; mane.castShadow = false; } return { root, body, head, legs, arms, mane, now: null }; };
    const hero = dancer({ cloth, skin: Glow.clay({ rough: 0.42, grain: 0.03, rim: [0.2, 0.12, 0.06] }), hair }), twin = dancer({ cloth: pale, skin: pale, hair: pale }, true);
    const hands = Array.from({ length: 8 }, () => { const root = new T.Group(), robe = mesh(geo.robe, black), hood = mesh(geo.hood, black), arms = [0, 1].map(() => mesh(geo.arm, black)), palms = [0, 1].map(() => mesh(geo.hand, cloth)); root.add(robe, hood); scene.add(root, ...arms, ...palms); return { root, robe, hood, arms, palms, now: null }; });
    const small = { value: 2 }, fires = [0, 1].map(() => { const root = new T.Group(), q = new T.Mesh(new T.PlaneGeometry(2.6, 2.8), new T.ShaderMaterial({ vertexShader: FLAT_V, fragmentShader: FLAME, ...{ transparent: true, premultipliedAlpha: true, depthWrite: false }, uniforms: { uTime: time, uLean: lean, uSmall: small } })), lamp = new T.PointLight(0xff7a2a, 14, 8, 1.8); q.position.set(0, 1.3, 0.1); q.renderOrder = 5; lamp.position.set(0, 1, 0.8); root.add(q, mesh(geo.brazier, lacquer), lamp); scene.add(root); return root; });
    const board = mesh(geo.board, lacquer), cloud = mesh(geo.cloud, cloth), poles = [0, 1, 2].map(() => mesh(geo.pole, black)), moth = new T.Group(), wings = [1, -1].map((s) => { const q = mesh(geo.wing, paper); q.scale.z = s; moth.add(q); return q; }); moth.add(mesh(geo.moth, black)); scene.add(board, cloud, ...poles, moth);
    const lines = Glow.lines(40, W, VIEW), dots = Glow.sprites(420); scene.add(lines, dots);
    return (stage = { view, scene, camera, time, lean, small, key, foot, back, drops, waves, set, hero, twin, hands, fires, board, cloud, poles, moth, wings, lines, dots, pale });
  }
  const project = (x, y, z = 0) => { const q = V(x, y, z).project(stage.camera); return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * VIEW]; };
  const X = T && V(1, 0, 0), tmp = T && V(), from = T && V(), to = T && V();
  function span(mesh, a, b) { tmp.copy(b).sub(a); const len = Math.max(tmp.length(), 1e-3); mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(X, tmp.divideScalar(len)); mesh.scale.set(len, 1, 1); }

  // ---------------------------------------------------------------- posing
  // [body turn, crouch, front leg, back leg, front arm, back arm, head tilt, hop]
  function poseDancer(rig, d, dt, t) {
    const b = d.body, cycle = b.x / 26 * TAU, s = Math.sin(cycle), air = !b.ground, up = b.vy > 0; let want = air ? (up ? [-0.10, 0.02, 1.15, -0.75, 2.5, -0.9, 0.18, 0] : [0.10, 0, 0.55, -0.35, 2.0, 1.4, -0.16, 0]) : [-0.20, 0.02 + 0.05 * Math.abs(Math.cos(cycle)), 0.95 * s, -0.95 * s, -0.9 * s - 0.2, 0.9 * s - 0.2, 0.06, 0.09 * Math.abs(s)];
    if (d.pose === 'lie') want = [1.45, 0, 0.35 + 0.2 * Math.sin(t * 9), -0.1, 2.6, 2.2, 0.25, 0.35]; if (d.pose === 'drop') want = [0.9 + d.t * 3, 0, 0.9, -0.6, 2.8, 2.4, 0.3, 0.2]; if (d.squash > 0) want[1] += d.squash * 0.16;
    rig.now = rig.now ? rig.now.map((v, k) => toward(v, want[k], air ? 16 : 26, dt)) : want; const [turn, crouch, l0, l1, a0, a1, tilt, hop] = rig.now;
    rig.root.position.set(b.x / 10, b.y / 10, d.z || 0); rig.root.scale.set(1.14 * (1 + crouch * 0.4), 1.14 * (1 - crouch), d.flat ? 0.06 : 1.14); rig.body.position.y = hop; rig.body.rotation.z = turn; rig.legs.forEach((q, k) => { q.rotation.z = k ? l1 : l0; }); rig.arms.forEach((q, k) => { q.rotation.set(k ? 0.35 : -0.35, 0, k ? a1 : a0); }); rig.head.rotation.set(0, d.flat ? -0.5 : -0.62, tilt - turn * 0.6);
  }
  const headOf = (b, lie) => (lie ? [b.x / 10 - 1.2, b.y / 10 + 0.6] : [b.x / 10 - 0.10, b.y / 10 + 1.60]);
  function swing(chain, [x, y], dt, wind = 0) { // hair: every knot keeps its own speed and stays one link from the knot before it
    const h = Math.min(dt, 1 / 30); chain[0].x = x; chain[0].y = y; for (let k = 1; k < chain.length; k++) { const q = chain[k], vx = (q.x - q.px) * 0.93, vy = (q.y - q.py) * 0.93; q.px = q.x; q.py = q.y; q.x += vx - wind * h * h; q.y += vy - 20 * h * h; }
    for (let i = 0; i < 4; i++) for (let k = 1; k < chain.length; k++) { const p = chain[k - 1], q = chain[k], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, link = 0.25, f = (l - link) / l * (k === 1 ? 1 : 0.5); q.x -= dx * f; q.y -= dy * f; if (k > 1) { p.x += dx * f; p.y += dy * f; } }
  }
  const newHair = (b) => Array.from({ length: 10 }, (_, k) => ({ x: b.x / 10 - k * 0.24, y: b.y / 10 + 1.4, px: b.x / 10 - k * 0.24, py: b.y / 10 + 1.4 }));
  // A stagehand: feet at (x, y, z) in game pixels, how far it kneels, leans and turns, and where each hand is
  function poseHand(rig, w, dt, rate = 14) {
    const list = [w.x, w.y, w.z, w.kneel || 0, w.lean || 0, w.turn || 0, ...w.hands.flat()]; if (!rig.now || Math.abs(rig.now[0] - w.x) > 60) rig.now = list; rig.now = rig.now.map((v, k) => toward(v, list[k], k < 3 ? rate * 0.8 : rate, dt));
    const [x, y, z, kneel, lean, turn, ...h] = rig.now; rig.root.position.set(x / 10, y / 10, z / 10); rig.root.rotation.set(0, turn, -lean); const tall = 1 - 0.42 * kneel; rig.robe.scale.set(1 + 0.32 * kneel, tall, 1 + 0.32 * kneel); rig.hood.position.set(0, 1.24 * tall + 0.03 * kneel, 0.04); rig.root.updateMatrixWorld();
    for (const k of [0, 1]) { from.set((k ? 1 : -1) * 0.20, 0.90 * tall, 0.04).applyMatrix4(rig.root.matrixWorld); to.set(h[k * 3] / 10, h[k * 3 + 1] / 10, h[k * 3 + 2] / 10); span(rig.arms[k], from, to); rig.palms[k].position.copy(to); }
  }
  const showHand = (rig, on) => { for (const q of [rig.root, ...rig.arms, ...rig.palms]) q.visible = on; };

  // ---------------------------------------------------------------- the picture
  const PAPER = [light('#ffffff'), light('#fff1d0'), light('#ffd9d0')], SPARK = light('#ffd56a', 1.5), FOAM = light('#f4f8fa');
  function render(ctx, S) {
    const s = open(); if (!s) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, dt = S.lag; S.lag = 0; s.time.value = t; const b = S.hero.body, help = helpOf(S.on, S.much), wide = WIDE_VIEW * S.zoom, far = wide * VIEW / W / 2 / Math.tan(LENS * Math.PI / 360), cx = S.cam.x / 10, cy = S.cam.y / 10;
    s.camera.position.set(cx, cy + far * 0.085, far); s.camera.lookAt(cx, cy, 0); s.camera.updateMatrixWorld(); for (const [l, x, y, z] of [[s.key, -5, 13, 12], [s.foot, 3, -6, 12], [s.back, 4, 7, -9]]) { l.position.set(cx + x, 6 + y, z); l.target.position.set(cx, 5.5, 0); l.target.updateMatrixWorld(); }
    const tile = Math.round(cx / TILE); s.drops.forEach((q, k) => { q.position.x = (tile + k - 1) * TILE; }); s.waves.forEach((q, k) => { const row = ROWS[k]; q.position.set(cx, row.y + 0.16 * Math.sin(t * row.pace * 1.3 + k * 2), row.z); q.material.uniforms.uMove.value = (cx - 22) / row.l + k * 0.37 + row.sway * Math.sin(t * row.pace + k * 1.7) + t * 0.006 * (k - 1); }); const round = Math.floor((b.x + 200) / LONG); s.set.forEach((q, k) => { q.position.x = (round - 1 + k) * LONG / 10; }); if (b.x - round * LONG > 500 || round < 1) s.set[0].position.x = (round + 1) * LONG / 10;

    poseDancer(s.hero, S.hero, dt, t); drawMane(s.hero.mane, S.hero.hair, t); const w = S.twin; const apart = w.pose === 'run' ? clamp(Math.hypot(w.body.x - b.x, w.body.y - b.y) / 5, 0.12, 1) : 1, seen = S.helped ? w.show * apart : 0; S.ghost = toward(S.ghost, seen, 14, dt); s.pale.uniforms.uFade.value = clamp(S.ghost, 0, 1); s.twin.root.visible = s.twin.mane.visible = S.ghost > 0.02; if (S.ghost > 0.02) { poseDancer(s.twin, w, dt, t); drawMane(s.twin.mane, w.hair, t, true); }

    // the props and the people who move them. Each looks for its own place in the round that is nearest to the camera
    const here = (x) => x + Math.round((S.cam.x - x) / LONG) * LONG, near = (x, r) => Math.abs(b.x - x) < r, fire = (k, long = 0.45) => S.fire[k] && S.fire[k].t < long, down = (1 - S.seen) * 34, { lines, dots } = s; lines.begin(); dots.begin(); s.hands.forEach((h) => showHand(h, S.seen > 0.02));
    { // late: a board that is as long as the rule allows
      const edge = here(126), long = help.late * RUN, over = !b.ground && !b.jumped && b.x > edge && b.x < edge + 60, y = over ? Math.min(40, b.y) : 40; S.plank = toward(S.plank, long, 12, dt); s.board.visible = S.plank > 0.3 && S.seen > 0.02; s.board.position.set(edge / 10, (y - down) / 10, -0.05); s.board.scale.set(S.plank / 10, 1, 1);
      const on = long > 0, x = edge + 6 + S.plank * 0.62; poseHand(s.hands[0], { x, y: (on ? 23 : 8) - down, z: -11, turn: -0.2, hands: on ? [[edge + S.plank * 0.3, y - 2 - down, 1], [edge + S.plank, y - 2 - down, 1]] : [[x - 3, 16, -6], [x + 3, 16, -6]] }, dt, 20);
    }
    { // early: hands that hold on to the press until the feet are down
      const x = here(300), wait = b.buffer > 0 && !b.ground && near(x - 4, 26) && help.early > 0, throwing = fire('early', 0.35) && near(x, 50); const y = wait ? Math.max(46.5, b.y - 1.5) : throwing ? Math.min(60, b.y - 1) : 52, hx = wait || throwing ? b.x : x + 5; poseHand(s.hands[1], { x: x + 6, y: 46 - down, z: -11, kneel: throwing ? 0.1 : 0.75, lean: wait ? -0.25 : 0, turn: -0.5, hands: [[hx - 3, y - down, wait || throwing ? 3 : -5], [hx + 3, y - down, wait || throwing ? 3 : -5]] }, dt, wait || throwing ? 26 : 12);
    }
    { // corner: a push on the head
      const x = here(400), push = (fire('corner', 0.3) && near(x, 60)), ready = help.corner > 0 && b.x > x - 30 && b.x < x + 14 && b.y > 38; poseHand(s.hands[2], { x: x + (push || ready ? 2 : -2), y: 74 - down, z: -1, kneel: push || ready ? 0.7 : 0.55, lean: push ? 0.85 : ready ? 0.5 : 0, turn: 0.3, hands: push ? [[b.x - 3, b.y + 13, 3], [b.x - 1, b.y + 16, -2]] : ready ? [[x + 9, 70, 4], [x + 11, 73, 0]] : [[x - 5, 80 - down, 5], [x + 1, 80 - down, 5]] }, dt, push ? 30 : 13);
    }
    { // soft: a thread from above
      const x = here(546), y = 101, tip = [x - 15, y + 17]; s.cloud.position.set(x / 10, (y + 1) / 10 + 0.03 * Math.sin(t), -1.9); s.cloud.visible = Math.abs(x - S.cam.x) < 160; poseHand(s.hands[3], { x, y: y - down * 0, z: -17, kneel: 0.75, turn: -0.7, lean: -0.1, hands: [[x - 5, y + 9, -10], [x - 3, y + 7, -10]] }, dt); showHand(s.hands[3], S.seen > 0.5); s.poles[0].visible = S.seen > 0.5; span(s.poles[0], from.set((x - 1) / 10, (y + 6) / 10, -1), to.set(tip[0] / 10, tip[1] / 10, -0.2));
      if (S.soft > 0.02 && S.seen > 0.5) { const mine = near(x - 20, 40), top = mine ? tip : [b.x + 3, 150]; for (const q of [-0.03, 0.03]) lines.put([top[0] / 10, top[1] / 10, 0], [b.x / 10 + q, b.y / 10 + 1.1, 0.1], 1.3, [2.2, 1.9, 1.3], S.soft); }
    }
    { // small: the flame looks as big as before, but only the bright part burns, and somebody pulls it away
      const f = FLAMES[0], mid = here((f[0] + f[1]) / 2), pull = help.small > 0 && near(mid + 2, 15) && b.y > f[2] - 2 ? 1 : 0; s.lean.value = toward(s.lean.value, pull * 0.42, 16, dt); s.small.value = toward(s.small.value, help.small, 8, dt); s.fires.forEach((q, k) => { q.position.set((mid + (k ? LONG * (S.cam.x > mid ? 1 : -1) : 0)) / 10, f[2] / 10, 0); });
      const hx = mid + 9 + pull * 5; poseHand(s.hands[4], { x: mid + 17 + pull * 3, y: 60 - down, z: -11, kneel: pull ? 0.25 : 0.55, lean: pull * 0.35, turn: -0.6, hands: [[hx + 2, 66 + pull * 2 - down, -5], [hx + 5, 68 + pull * 2 - down, -6]] }, dt, 18); s.poles[1].visible = S.seen > 0.5; span(s.poles[1], from.set((hx + 5) / 10, 6.8 + pull * 0.2, -0.6), to.set((mid + pull * 3) / 10, 6.4 + pull * 0.3, -0.1));
      dots.put(mid / 10, 6.8, 0.3, 1.9, [1.5, 0.5, 0.12], 0.16 + 0.02 * Math.sin(t * 17), DOT.glow);
    }
    { // long: a paper moth on a rod
      const [mx, my] = COINS[0], x = here(mx), got = S.moth && Math.abs(S.moth.x - x) < 2 ? S.moth.t : 9, p = got < 0.7 ? ease(got / 0.16) : 0, bx = lerp(x, b.x, p) + (p ? 0 : 0.8 * Math.sin(t * 1.9)), by = lerp(my, b.y + 14, p) + (p ? 4 * Math.sin(got * 9) : 0.5 * Math.sin(t * 2.7)), gone = got > 0.7 && got < 6; s.moth.visible = !gone; s.moth.position.set(bx / 10, by / 10, 0.05); s.moth.rotation.set(0.35, 0.5 + 0.3 * Math.sin(t * 1.3), 0.25); s.wings.forEach((q, k) => { q.rotation.x = (k ? -1 : 1) * -(0.45 + 0.62 * Math.sin(t * 13)); });
      const hx = x + 14 - p * 5; poseHand(s.hands[5], { x: x + 21 - p * 4, y: 44 - down, z: -12, kneel: p ? 0 : 0.2, lean: -p * 0.35, turn: -0.7, hands: [[hx, 57 + p * 4 - down, -6], [hx + 4, 54 + p * 4 - down, -7]] }, dt); s.poles[2].visible = S.seen > 0.5; span(s.poles[2], from.set((hx + 4) / 10, 5.4 + p * 0.4, -0.7), to.set(bx / 10, by / 10 - 0.05, 0));
    }
    { // two of them carry a dancer who fell
      const c = S.carry; for (const k of [0, 1]) { const h = s.hands[6 + k]; if (!c) { h.now = null; showHand(h, false); continue; } showHand(h, true); const x = b.x + (k ? 5 : -7), step = Math.sin(t * 22 + k * 2); poseHand(h, { x, y: b.y - 11 + Math.abs(step) * 1.2, z: k ? -3 : 3, lean: 0.15, turn: 0.9, hands: [[x - 2, b.y + 1, 1], [x + 3, b.y + 1, -1]] }, dt, 60); }
    }

    // paper in the air, and the marks of the presses
    for (let k = 0; k < 90; k++) { const v = 0.7 + 0.6 * U.hash(k, 1), span2 = 26, x = cx + ((((U.hash(k, 3) * span2 - cx * (1 + 0.02 * k % 0.2) + 0.7 * Math.sin(t * 0.9 * v + k)) % span2) + span2) % span2) - span2 / 2, y = 13 - ((t * 1.15 * v + U.hash(k, 2) * 14) % 14), z = -5 + 8 * U.hash(k, 4), spin = t * 2.2 * v + k; dots.put(x, y, z, 0.055 + 0.03 * U.hash(k, 6), PAPER[k % 3], 0.95, DOT.square, { solid: 1, turn: spin, tall: 0.35 + 0.65 * Math.abs(Math.sin(spin * 1.3)) }); }
    for (const e of S.bits) { const age = e.t / e.long; dots.put(e.x, e.y, e.z, e.size, e.tint, Math.min(1, (1 - age) * 3), e.kind, { solid: 1, turn: e.turn + e.t * 5, tall: e.kind === DOT.square ? 0.3 + 0.7 * Math.abs(Math.sin(e.turn + e.t * 9)) : 1 }); }
    for (const e of S.rings) { const age = e.t / 0.4; dots.put(e.x, e.y, 0.3, 0.25 + age * 0.9, e.tint, (1 - age) ** 2, DOT.ring); }
    if (b.buffer > 0 && !b.ground && help.early > 0 && S.hero.pose === 'run') dots.put(b.x / 10, b.y / 10 - 0.05, 0.4, 0.42, [2.0, 1.8, 1.0], 0.9, DOT.ring);
    lines.end(); dots.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.24, expose: 0.92, time: t });
  }

  // ---------------------------------------------------------------- the panel: six rules, how much of them, and the falls
  const TILES = RULES.map((_, k) => [16 + (k % 3) * 205.3, VIEW + 12 + Math.floor(k / 3) * 54, 197.4, 46]), BAR = { x: 16, y: VIEW + 160, w: 236 }, SHOW = [274, VIEW + 126, 158, 56], inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1); const help = helpOf(S.on, S.much);
    RULES.forEach((r, k) => {
      const [x, y, w, h] = TILES[k], on = S.on[r.k], f = S.fire[r.k], hot = on && f && f.t < 1.6 ? 1 - ease((f.t - 0.9) / 0.7) : 0; ctx.fillStyle = S.hover === k ? C.grid : C.bg2; ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); if (hot) { ctx.globalAlpha = hot; ctx.fillStyle = '#1f4a38'; ctx.fill(); ctx.strokeStyle = C.good; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = on ? C.good : C.line; ctx.beginPath(); ctx.roundRect(x + 11, y + 14, 32, 18, 9); ctx.fill(); U.circle(ctx, x + 20 + (on ? 14 : 0), y + 23, 6.8, C.ink); U.text(ctx, r.name, x + 53, y + 20, on ? C.ink : C.mute, 14.5); U.text(ctx, on ? r.show(help[r.k]) : 'off', x + 53, y + 37, on ? C.yellow : C.mute, 13); if (hot && f.v) { ctx.globalAlpha = hot; U.text(ctx, f.v, x + w - 10, y + 37, C.ink, 13, 'right'); ctx.globalAlpha = 1; }
    });
    U.text(ctx, 'How much help', BAR.x, BAR.y - 16, C.ink, 14.5); U.text(ctx, S.much > 0.96 && S.much < 1.04 ? '×1' : `×${S.much.toFixed(1)}`, BAR.x + 116, BAR.y - 16, S.much > 1.8 ? C.bad : C.yellow, 14.5); ctx.fillStyle = C.grid; ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, BAR.w, 8, 4); ctx.fill(); const gx = BAR.x + S.much / 3 * BAR.w; ctx.fillStyle = '#e2b03c'; ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, Math.max(8, gx - BAR.x), 8, 4); ctx.fill(); ctx.fillStyle = C.mute; ctx.fillRect(BAR.x + BAR.w / 3 - 1, BAR.y + 13, 2, 6); U.circle(ctx, clamp(gx, BAR.x + 7, BAR.x + BAR.w - 7), BAR.y + 4, 11, C.ink);
    ctx.fillStyle = S.hover === 'show' ? C.grid : C.bg2; ctx.beginPath(); ctx.roundRect(...SHOW, 9); ctx.fill(); ctx.fillStyle = S.look ? C.good : C.line; ctx.beginPath(); ctx.roundRect(SHOW[0] + 11, SHOW[1] + 18, 36, 20, 10); ctx.fill(); U.circle(ctx, SHOW[0] + 21 + S.knob * 16, SHOW[1] + 28, 7.5, C.ink); U.text(ctx, 'Stagehands', SHOW[0] + 56, SHOW[1] + 24, C.mute, 13); U.text(ctx, S.look ? 'in sight' : 'hidden', SHOW[0] + 56, SHOW[1] + 42, S.look ? C.ink : C.yellow, 14.5);
    [[S.falls, 'falls of', 'the dancer', S.falls ? C.bad : C.good, 528], [S.helped ? S.saves : '–', 'falls of the', 'paper twin', S.helped && S.saves ? C.bad : C.mute, W - 16]].forEach(([n, a, c, tone, x]) => { U.text(ctx, String(n), x, SHOW[1] + 22, tone, 24, 'right'); U.text(ctx, a, x, SHOW[1] + 39, C.mute, 12.5, 'right'); U.text(ctx, c, x, SHOW[1] + 54, C.mute, 12.5, 'right'); });
  }
  function verdict(S) {
    const off = RULES.filter((r) => !S.on[r.k]); if (off.length === 6 || S.much < 0.05) return [C.bad, 'No help: the same jumps, and they fail']; if (S.much > 1.8) return [C.yellow, 'Too much: now you can see the pushes'];
    if (off.length === 1) return [C.yellow, `One rule missing: ${off[0].name.toLowerCase()}`]; if (off.length) return [C.yellow, `${off.length} rules missing`]; return [C.good, 'Six small rules save a clumsy run'];
  }

  const TOUR = [{ on: true, much: 1 }, { on: false, much: 1 }, { on: true, much: 3 }];
  const all = (v) => Object.fromEntries(RULES.map((r) => [r.k, v]));
  const SAY = { late: (v) => `${v.toFixed(2)} s late`, early: (v) => `${v.toFixed(2)} s early`, corner: (v) => `pushed ${+Math.abs(v).toFixed(1)} px`, small: (v) => `${Math.max(0.1, v).toFixed(1)} px inside`, long: (v) => `${v.toFixed(1)} px away` };
  function burst(S, x, y, n, tint, force, kind = DOT.square) { for (let k = 0; k < n; k++) { const a = S.random() * TAU, v = force * (0.4 + 0.6 * S.random()); S.bits.push({ x, y, z: (S.random() - 0.3) * 0.8, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v * 1.2, t: 0, long: 0.8 + S.random() * 0.6, size: 0.05 + S.random() * 0.05, tint, turn: S.random() * 6, kind }); } S.bits = S.bits.slice(-200); }
  const actor = (x, y, flat) => { const body = newBody(x, y); return { body, hair: newHair(body), pose: 'run', t: 0, squash: 0, flat, z: flat ? -0.35 : 0, show: 1 }; };
  function sync(S) { const w = S.twin, h = S.hero; w.body = { ...h.body, seen: new Set(h.body.seen) }; w.hair = h.hair.map((q) => ({ ...q })); w.pose = 'run'; w.t = 0; w.safe = null; w.why = null; if (w.show < 0.05) S.rings.push({ x: h.body.x / 10, y: h.body.y / 10 + 0.7, t: 0, tint: [0.9, 1.2, 1.8] }); w.show = 1; }
  // The bot presses where its list says. When it takes over, it skips what is already behind.
  const script = (S) => (S.much > 1.8 ? LOOSE : BOT);
  const skip = (S) => { const at = ((S.hero.body.x % LONG) + LONG) % LONG; S.next = script(S).findIndex((q) => q[0] > at); if (S.next < 0) S.next = script(S).length; S.lap = Math.floor(S.hero.body.x / LONG); S.rel = 0; };

  define('forgiveness-mechanics', {
    h: H, params: [], hint: 'Tap or press Space to jump. Hold for a higher jump. Switch the rules off to run without help.', watch: 'The dancer and a paper twin make the same clumsy jumps. Six small rules save the dancer: a jump pressed a little late still counts, and a corner that is barely touched does not stop it. Then the rules go off, and the same jumps fail.',
    modelNote: 'Late jump, corner and soft top use Celeste’s numbers at ×1: 0.1 s, 4 px, and half gravity below 40 px a second while the button is held. The run, the jump and the fall do too. Early press, small flames and long reach are sizes chosen for this stage. The paper twin gets every press you make and none of the rules. At each safe spot it starts again beside you.',
    play: { controls: 'tap to jump, hold for more', tap: 'Jump' },
    init() { const S = { t: 0, lag: 0, acc: 0, random: U.rng(4), on: all(true), much: 1, look: true, seen: 1, knob: 1, plank: 9, soft: 0, hero: actor(40, 40), twin: actor(40, 40, true), cam: { x: 70, y: 66 }, zoom: 1, speed: 1, ghost: 0, helped: true, slow: 0, next: 0, lap: 0, rel: 0, fire: {}, note: null, bits: [], rings: [], falls: 0, saves: 0, carry: null, moth: null, tour: 0, mine: false, drag: false, hover: null, wasAuto: true, press: false }; S.twin.show = 0.6; return S; },
    update(S, dt, P, I) {
      if (!T) return; open(); const m = I.mouse, h = S.hero, w = S.twin, b = h.body; S.t += dt; S.lag += dt;
      // the panel
      S.hover = m.inside ? (inside(SHOW, m) ? 'show' : TILES.findIndex((q) => inside(q, m))) : null; let stagePress = false;
      if (m.clicked && !I.auto) { if (S.hover === 'show') S.look = !S.look; else if (S.hover >= 0 && S.hover !== null) { const k = RULES[S.hover].k; S.on = { ...S.on, [k]: !S.on[k] }; S.mine = true; S.falls = S.saves = 0; } else if (m.y > BAR.y - 30 && m.x < BAR.x + BAR.w + 14) S.drag = true; else if (m.y < VIEW) stagePress = true; }
      if (!m.down) { S.drag = false; S.held = false; } if (stagePress) S.held = true; if (S.drag) { const v = clamp((m.x - BAR.x) / BAR.w, 0, 1) * 3; S.much = Math.abs(v - 1) < 0.08 ? 1 : v; S.mine = true; }
      S.knob = toward(S.knob, S.look ? 1 : 0, 14, dt); S.seen = clamp(S.seen + (S.look ? 1 : -1) * dt * 3, 0, 1); const help = helpOf(S.on, S.much); S.helped = S.much > 0.05 && RULES.some((q) => S.on[q.k]);
      const key = I.keys.has('Space') || I.keys.has('ArrowUp') || I.keys.has('KeyW'), hit = !I.auto && (stagePress || I.pressed.has('Space') || I.pressed.has('ArrowUp') || I.pressed.has('KeyW')); if (hit) S.press = true;
      if (I.auto !== S.wasAuto) { S.wasAuto = I.auto; skip(S); if (!I.auto) S.falls = S.saves = 0; }

      // a long look at every rescue while the demo plays by itself
      const over = !b.ground && !b.jumped && b.grace > 0 && help.late > 0, want = I.auto && h.pose === 'run' && (S.slow > 0 || over || (b.buffer > 0 && !b.ground && help.early > 0)) ? 0.22 : 1; S.slow -= dt; S.speed = toward(S.speed, want, want < 1 ? 26 : 7, dt); const step = dt * S.speed;
      S.acc = Math.min(S.acc + step, 0.1);
      const say = (text, tone, x, y) => { S.note = { text, tone, x, y, t: 0 }; };
      while (S.acc >= STEP) {
        S.acc -= STEP; if (h.pose !== 'run') { S.press = false; continue; } let press = false, hold;
        if (I.auto) { const list = script(S), lap = Math.floor(b.x / LONG); if (lap > S.lap) { S.lap = lap; S.next = 0; if (!S.mine) { S.tour = (S.tour + 1) % TOUR.length; const q = TOUR[S.tour]; S.on = all(q.on); S.much = q.much; S.falls = S.saves = 0; Object.assign(help, helpOf(S.on, S.much)); } } const q = list[S.next]; if (q && b.x - S.lap * LONG >= q[0]) { press = true; S.rel = q[1]; S.next++; } S.rel -= STEP; hold = S.rel > 0; }
        else { press = S.press; hold = key || S.held || press; } S.press = false;
        stepBody(b, press, hold, help, (k, v) => {
          if (k === 'land') { h.squash = 1; b.near = 0; burst(S, b.x / 10, b.y / 10, 4, PAPER[1], 1.6); if (S.twin.why && b.x >= S.twin.safe) sync(S); return; } if (k === 'jump') return; if (k === 'coin') { S.moth = { x: b.x, t: 0 }; S.moth.x = COINS[0][0] + Math.round((b.x - COINS[0][0]) / LONG) * LONG; burst(S, b.x / 10, b.y / 10 + 1.5, 14, SPARK, 3.2); return; }
          if (k === 'bonk') { say('bonk', C.bad, b.x, b.y + 22); return; } S.fire[k] = { t: 0, v: k === 'late' || k === 'early' ? `used ${v.toFixed(2)}` : k === 'small' ? '' : `used ${+Math.abs(v).toFixed(1)}` }; S.slow = k === 'corner' ? 0.75 : k === 'small' ? 0.9 : 0.55; say(SAY[k](v), S.much > 1.8 ? C.yellow : C.good, b.x, b.y + 24); S.note.live = k === 'small'; S.rings.push({ x: b.x / 10, y: b.y / 10 + (k === 'corner' ? 1.3 : 0.1), t: 0, tint: [1.0, 2.0, 1.3] }); burst(S, b.x / 10, b.y / 10 + 0.4, 10, SPARK, 2.4);
        });
        if (w.pose === 'run' && w.show > 0) { stepBody(w.body, press, hold, NONE, (k) => { if (k === 'land') w.squash = 1; }); if (w.body.dead) { w.why = w.body.dead; w.pose = 'drop'; w.t = 0; w.vy = w.why === 'burned' ? 60 : 10; w.vx = w.why === 'stuck' ? -30 : 20; w.safe = nextSafe(w.body.x); S.saves++; w.at = { x: w.body.x, y: Math.max(26, w.body.y) }; if (S.helped) burst(S, w.body.x / 10, Math.max(2.4, w.body.y / 10), 18, w.why === 'fell' ? FOAM : light('#dfeaff'), 3.4, w.why === 'fell' ? DOT.disc : DOT.square); } else if (b.ground && w.body.ground && Math.abs(b.x - w.body.x) > 0.3 && SAFE.some((q) => Math.abs(((b.x % LONG) + LONG) % LONG - q) < 1)) sync(S); }
        if (b.dead) { h.pose = b.dead === 'fell' ? 'drop' : 'lie'; h.t = 0; S.falls++; say(b.dead === 'stuck' ? 'hit the wall' : b.dead, C.bad, b.x, Math.max(30, b.y) + 24); const x = I.auto ? nextSafe(b.x) : lastSafe(b.x); S.carry = { x0: b.x, y0: Math.max(4, b.y), x1: x, y1: topAt(x), t: 0, long: 0.75 + Math.abs(x - b.x) / 220 }; burst(S, b.x / 10, Math.max(2.4, b.y / 10), 26, b.dead === 'burned' ? light('#ff7a1a', 2) : FOAM, 4, b.dead === 'fell' ? DOT.disc : DOT.square); if (w.why) S.saves--; w.show = Math.min(w.show, 0.01); w.pose = 'drop'; w.why = null; }
      }

      // whoever fell
      if (S.carry) { const c = S.carry; c.t += dt; const u = ease(c.t / c.long); h.pose = 'lie'; b.x = lerp(c.x0, c.x1, u); b.y = lerp(c.y0, c.y1, ease(u * 1.6)) + 16 * Math.sin(u * Math.PI); if (c.t >= c.long) { S.carry = null; h.body = newBody(c.x1, c.y1); h.pose = 'run'; h.squash = 1; skip(S); sync(S); } }
      if (w.pose === 'drop') { w.t += step; w.vy = (w.vy || 0) - 420 * step; w.body.x += (w.vx || 0) * step; w.body.y += w.vy * step; w.show = Math.min(w.show, 1 - ease(w.t / 0.7)); }
      const hb = h.body, soft = h.pose === 'run' && !hb.ground && hb.jumped && hb.held && Math.abs(hb.vy) < SOFT && help.soft > 0; if (soft) { S.fire.soft = { t: 0, v: '' }; if (I.auto && Math.abs(((hb.x % LONG) + LONG) % LONG - 528) < 14) S.slow = 0.12; } S.soft = toward(S.soft, soft ? 1 : 0, soft ? 30 : 9, dt);
      for (const d of [h, w]) { d.squash = toward(d.squash, 0, 9, dt); swing(d.hair, headOf(d.body, d.pose !== 'run'), Math.max(step, dt * 0.5), 10); }
      for (const f of Object.values(S.fire)) f.t += dt; if (S.moth) S.moth.t += step; if (S.note?.live && h.body.near) S.note.text = SAY.small(h.body.near); if (S.note && (S.note.t += dt) > 1.5) S.note = null;
      for (const e of S.bits) { e.t += step; e.vy -= 5 * step; e.vx *= Math.exp(-1.8 * step); e.vy = Math.max(e.vy, -1.6); e.x += e.vx * step; e.y += e.vy * step; } S.bits = S.bits.filter((e) => e.t < e.long); for (const e of S.rings) e.t += step; S.rings = S.rings.filter((e) => e.t < 0.4);
      const tight = I.auto && S.speed < 0.6 ? 1 : 0; S.zoom = toward(S.zoom, tight ? 0.66 : 1, tight ? 5 : 2.6, dt); S.lead = toward(S.lead ?? 38, tight ? 6 : 38, 3.5, dt); S.cam.x = hb.x + S.lead; S.cam.y = toward(S.cam.y, lerp(66, hb.y + 8, tight * 0.75 + 0.25), 4, dt);
    },
    draw(ctx, S) {
      render(ctx, S); panel(ctx, S); if (!stage) return; const [tone, text] = verdict(S); pill(ctx, 12, 12, text, { size: 16, color: tone });
      const label = (at, text, tone, size, alpha) => { const [x, y] = project(at.x / 10, at.y / 10); if (x < 0 || x > W || alpha <= 0) return; ctx.globalAlpha = Math.min(1, alpha); pill(ctx, clamp(x, 84, W - 84), clamp(y - 30, 50, VIEW - 36), text, { align: 'center', size, ink: tone }); ctx.globalAlpha = 1; };
      const w = S.twin, n = S.note; if (S.helped && w.why && w.at) label({ x: w.at.x, y: w.at.y + 8 }, `twin ${w.why === 'stuck' ? 'hit the wall' : w.why}`, C.bad, 14, (1.1 - w.t) * 4); if (n) label(n, n.text, n.tone, 16, (1.5 - n.t) * 4);
    },
  });
})();
