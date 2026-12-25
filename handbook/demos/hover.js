// Before Wolfenstein: one small maze drawn in the three ways id Software used between 1991 and 1992.
// Two of them follow the walls from the left edge of the view to the right. The third sends a ray through every column.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const TAU = Math.PI * 2, W = U.W, H = 604;
  const VIEW = { w: W, h: 288 }, TABS = { y: 294, w: 208, h: 38 }, MAP = { x: 0, y: 342, s: 17 }, SIDE = { x: 352, w: 280 };
  const SWATCH = { y: 478, w: 37, h: 34 }, SLOW = { x: SIDE.x, y: 522, w: SIDE.w, h: 38 }, SCRUB = { x: SIDE.x + 8, y: 584, w: SIDE.w - 16 };
  const GAMES = [{ name: 'Hovertank', year: 1991, follow: true, flat: true }, { name: 'Catacomb 3-D', year: 1991, follow: true }, { name: 'Wolfenstein 3D', year: 1992, rich: true }];
  const surface = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------- two ways to find the walls
  // Distances are in blocks and y grows downward. A face is one side of one solid block, named by the way it looks.
  let VW = 320, VH = 144, CX = 160, SCALE = 143; // SCALE: the width in pixels of a block one block away
  const NORTH = 0, EAST = 1, SOUTH = 2, WEST = 3, OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]], HAIR = 1e-6;

  function cast(map, eye, a) {
    const dx = Math.cos(a), dy = Math.sin(a), sx = Math.sign(dx), sy = Math.sign(dy), ax = Math.abs(1 / dx), ay = Math.abs(1 / dy); let tx = Math.floor(eye.x), ty = Math.floor(eye.y), nx = (sx > 0 ? tx + 1 - eye.x : eye.x - tx) * ax, ny = (sy > 0 ? ty + 1 - eye.y : eye.y - ty) * ay, d = 0, side = 0, reads = 0, color = 0;
    do { if (nx < ny) { d = nx; nx += ax; tx += sx; side = sx > 0 ? WEST : EAST; } else { d = ny; ny += ay; ty += sy; side = sy > 0 ? NORTH : SOUTH; } reads++; } while (!(color = map.at(tx, ty)) && reads < 200);
    return { d, tx, ty, side, color, reads, x: eye.x + dx * d, y: eye.y + dy * d };
  }
  function columns(map, eye) { const list = []; let reads = 0; for (let x = 0; x < VW; x++) { const o = Math.atan((x + 0.5 - CX) / SCALE), r = cast(map, eye, eye.a + o); r.h = SCALE / (r.d * Math.cos(o)); reads += r.reads; list.push(r); } return { list, reads }; }

  // Seen from the front, a face that looks north runs from east to west, one that looks east from north to south, and so on round.
  // `way` is 1 to walk to the right in the view and -1 to walk to the left.
  function follow(map, eye) {
    const walls = [], steps = []; let reads = 0, face, from, tint;
    const look = (x, y) => { const r = cast(map, eye, Math.atan2(y - eye.y, x - eye.x)); reads += r.reads; return r; }, read = (x, y) => { reads++; return map.at(x, y); };
    const along = (f, way) => { const [x, y] = OUT[(f.side + 3) % 4]; return [x * way, y * way]; }, same = (a, b) => a.tx === b.tx && a.ty === b.ty && a.side === b.side;
    const corner = (f, way) => { const [nx, ny] = OUT[f.side], [dx, dy] = along(f, way); return [f.tx + 0.5 + (nx + dx) / 2, f.ty + 0.5 + (ny + dy) / 2]; };
    const note = (kind, x, y, open) => steps.push({ kind, x, y, walls: walls.length, reads, open: open ? { from, to: [x, y], color: tint, side: face.side } : null });
    const close = (to) => { walls.push({ from, to, color: tint, side: face.side }); note('wall', ...to); };
    const open = (f, at) => { face = f; from = at; tint = f.color || read(f.tx, f.ty); };
    const turn = (f, way) => { // the face that touches this one at its corner, or nothing if the wall turns out of sight there
      const [nx, ny] = OUT[f.side], [dx, dy] = along(f, way), [px, py] = corner(f, way), round = (f.side + 3 * way + 4) % 4;
      if (read(f.tx + nx + dx, f.ty + ny + dy)) return { tx: f.tx + nx + dx, ty: f.ty + ny + dy, side: (round + 2) % 4 };
      if (read(f.tx + dx, f.ty + dy)) return { tx: f.tx + dx, ty: f.ty + dy, side: f.side };
      return (eye.x - px) * dx + (eye.y - py) * dy > 0 ? { tx: f.tx, ty: f.ty, side: round } : null;
    };
    const covered = (f, way) => { const [x, y] = corner(f, way), [dx, dy] = along(f, way), hit = look(x - dx * HAIR, y - dy * HAIR); return same(hit, f) ? null : hit; };
    const half = Math.atan(CX / SCALE), right = cast(map, eye, eye.a + half), left = cast(map, eye, eye.a - half);
    reads = right.reads; note('ray', right.x, right.y); reads += left.reads; note('ray', left.x, left.y); open(left, [left.x, left.y]); note('start', left.x, left.y);
    for (let guard = 0; guard < 300 && !same(face, right); guard++) {
      const end = corner(face, 1); let front = covered(face, 1);
      if (front) { // something stands nearer: go to its left edge, and end this wall behind that edge
        let edge; for (let k = 0; k < 60; k++) {
          const nearer = covered(front, -1), next = nearer || turn(front, -1); if (next) { front = next; continue; }
          edge = corner(front, -1); const [ax, ay] = along(front, -1), past = look(edge[0] + ax * HAIR, edge[1] + ay * HAIR); if (past.side === face.side && (face.side & 1 ? past.tx === face.tx : past.ty === face.ty)) break; front = past;
        }
        const dx = edge[0] - eye.x, dy = edge[1] - eye.y, k = face.side & 1 ? (end[0] - eye.x) / dx : (end[1] - eye.y) / dy;
        close([eye.x + dx * k, eye.y + dy * k]); open(front, edge); note('near', ...edge); continue;
      }
      const next = turn(face, 1), [dx, dy] = along(face, 1);
      if (!next) { close(end); const far = look(end[0] + dx * HAIR, end[1] + dy * HAIR); open(far, [far.x, far.y]); note('far', far.x, far.y); continue; }
      const color = map.at(next.tx, next.ty); if (next.side === face.side && color === tint) { note('walk', ...end, true); face = next; } else { close(end); open({ ...next, color }, end); }
    }
    close([right.x, right.y]); return { walls, steps, reads };
  }
  // The columns each wall covers, and its height in them: a straight line between its two ends.
  function lay(walls, eye) {
    const cos = Math.cos(eye.a), sin = Math.sin(eye.a), own = new Int16Array(VW).fill(-1), tall = new Float32Array(VW), at = ([x, y]) => { const z = (x - eye.x) * cos + (y - eye.y) * sin; return [CX + (((y - eye.y) * cos - (x - eye.x) * sin) / z) * SCALE, SCALE / z]; };
    walls.forEach((w, i) => { const [x1, h1] = at(w.from), [x2, h2] = at(w.to), grow = (h2 - h1) / (x2 - x1 || 1); for (let x = Math.max(0, Math.ceil(x1 - 0.5)); x < Math.min(VW, x2 - 0.5 + HAIR); x++) { own[x] = i; tall[x] = h1 + grow * (x + 0.5 - x1); } });
    return { own, tall };
  }

  // ---------------------------------------------------------------- the maze
  const PLAN = ['11111111111444444444', '1........1.........4', '1..2222..1..66666..4', '1..2..2.....6...6..4', '1.....2..1......6..4', '1..2222..1..66466..4', '1........1.........4', '111.151111.55555.444', '3..........5.......5', '3..3333.2..5..66...5', '3..3..3.2.....66...5', '3..3....4..5.......5', '3..3133.2..5555.5555', '3..................5', '33333533333555555555'];
  const MW = PLAN[0].length, MH = PLAN.length;
  function maze() { const cells = Uint8Array.from(PLAN.join(''), (c) => (c === '.' ? 0 : +c)); return { cells, at: (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? 1 : cells[y * MW + x]) }; }

  // ---------------------------------------------------------------- sixteen colors, and the pictures on the walls
  const EGA = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), RGB = EGA.map(hex), pack = ([r, g, b]) => (0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0, INK = RGB.map(pack);
  const nearest = (c) => { const vivid = Math.max(...c) - Math.min(...c); let best = 0, least = Infinity; RGB.forEach((q, i) => { const d = (q[0] - c[0]) ** 2 * 0.8 + (q[1] - c[1]) ** 2 * 1.2 + (q[2] - c[2]) ** 2 * 0.7 + (Math.max(...q) - Math.min(...q) < 1 ? vivid ** 2 * (q[0] ? 1.1 : 0.35) : 0); if (d < least) { least = d; best = i; } }); return best; };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], TS = 64;
  const ramp = (stops, t) => { const k = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)); return stops[i].map((v, q) => lerp(v, stops[i + 1][q], k - i)); };
  const R = (...l) => l.map(hex), grit = (x, y, s) => U.vnoise(x * 0.35, y * 0.35, s) * 0.6 + U.hash(x, y, s) * 0.4, mod = (a, n) => ((a % n) + n) % n;
  const STONE = R('#141c3a', '#2c4a8c', '#5c86d0', '#b0d0ff'), MOSS = R('#10240f', '#2c6a2c', '#64a83c', '#d0e870'), TEAL = R('#06282c', '#0f6a70', '#2cb0a8', '#b8fff0'), BRICK = R('#2a0c0c', '#7a201c', '#c0483a', '#ff9a7a'), PLUM = R('#1c0a28', '#5a2478', '#a050c0', '#f0b0ff'), WOOD = R('#1e0f08', '#5a3216', '#a06a30', '#f0c070'), GOLD = R('#4a2a08', '#c08020', '#ffe080');
  const blocks = (x, y, bw, bh, s) => { const row = Math.floor(y / bh), off = row & 1 ? bw / 2 : 0, bx = mod(x + off, bw), by = y % bh; if (!bx || !by) return 0.04; return 0.42 + U.hash(Math.floor(mod(x + off, TS) / bw), row, s) * 0.2 + (grit(x, y, s) - 0.5) * 0.34 + (bx === 1 || by === 1 ? 0.24 : bx === bw - 1 || by === bh - 1 ? -0.16 : 0); };
  const cat = (x, y) => { const m = Math.abs(x); if (m < 9 && Math.abs(y) < 7 && m + Math.abs(y) * 0.7 < 11) return m > 2 && m < 6 && y > -3 && y < 1 ? 2 : 1; return y <= -4 && y > -13 && m > 2 && m < 9 && y + 13 > Math.abs(m - 7) * 2.4 ? 1 : 0; };
  const WALLS = [null,
    (x, y) => { const e = Math.hypot(x - 32, (y - 30) * 0.82), w = Math.abs(x - 32) < 12 && y > 16 && y < 48 && (y > 28 || Math.hypot(x - 32, y - 28) < 12); if (w) { if (Math.abs(x - 32) > 9.5 || y > 45 || (y < 28 && Math.hypot(x - 32, y - 28) > 9.5)) return ramp(STONE, 0.95 - (x - 20) * 0.02); return Math.abs(x - 32) < 1 || y === 32 ? hex('#141c3a') : ramp(R('#c04a1c', '#ffb040', '#fff4b0'), 1.15 - e / 22); } return ramp(STONE, blocks(x, y, 16, 16, 3)); },
    (x, y) => { const vine = U.vnoise(x * 0.17, y * 0.08, 21) + U.hash(x, y, 22) * 0.22 - y * 0.004; return vine > 0.72 ? ramp(MOSS, 0.35 + U.hash(x, y, 23) * 0.6) : ramp(R('#1c241c', '#4a5a44', '#86987a', '#d0dcb8'), blocks(x, y, 32, 16, 9)); },
    (x, y) => { const u = x % 32, v = y % 32, d = Math.hypot(u - 15.5, v - 15.5), a = Math.atan2(v - 15.5, u - 15.5); if (!u || !v) return TEAL[0]; if (d < 3) return hex('#ffe080'); if (d < 11 + 2.6 * Math.cos(a * 8)) return ramp(R('#e8fff8', '#38a0c8'), d / 12 + (grit(x, y, 4) - 0.5) * 0.2); return ramp(TEAL, 0.48 + (u + v < 5 ? 0.3 : 0) + (grit(x, y, 5) - 0.5) * 0.3 - (u > 29 || v > 29 ? 0.24 : 0)); },
    (x, y) => { const m = Math.abs(x - 32), flag = m < 15 && y > 5 && y < 52 - m * 0.55 + (m < 2 ? -3 : 0); if (y > 3 && y < 7 && m < 19) return ramp(GOLD, 1 - (y - 3) * 0.25); if (flag) { const c = cat(x - 31.5, y - 28); if (c) return c === 2 ? BRICK[0] : ramp(GOLD, 0.95 - (y - 16) * 0.014); return ramp(R('#3a0a1c', '#a01838', '#ff5a6a'), 0.55 + Math.sin(x * 0.55) * 0.22 + (m > 12.5 ? 0.5 : 0) - y * 0.003); } return ramp(BRICK, blocks(x, y, 16, 8, 14)); },
    (x, y) => { const shelf = y % 21, col = Math.floor(x / 1); if (x < 3 || x > 60 || shelf < 3) return ramp(WOOD, 0.62 + (grit(x, y >> 2, 6) - 0.5) * 0.5 - (shelf === 2 ? 0.4 : 0)); let at = 3, k = 0; const row = Math.floor(y / 21); while (at < col + 1 && k < 30) { const w = 4 + Math.floor(U.hash(k, row, 31) * 4); if (col < at + w) { const tall = 21 - 13 - Math.floor(U.hash(k, row, 32) * 5), kind = Math.floor(U.hash(k, row, 33) * 5); if (shelf < tall) return PLUM[0]; if (col === at) return hex('#08040c'); return shelf === tall + 4 || shelf === 17 ? ramp(GOLD, 0.8) : ramp([PLUM, BRICK, TEAL, PLUM, MOSS][kind], 0.62 - (col - at) / w * 0.3); } at += w; k++; } return PLUM[0]; },
    (x, y) => { const p = x % 16, edge = p === 0 || p === 15, grain = U.vnoise(x * 0.7, y * 0.06, 8 + Math.floor(x / 16)); if (y < 5 || y > 58 || (y > 34 && y < 39)) return y === 4 || y === 38 || y === 63 ? WOOD[0] : ramp(WOOD, 0.86 - (y % 34) * 0.04 + (grit(x, y >> 1, 9) - 0.5) * 0.2); if (p === 8 && (y === 10 || y === 53)) return GOLD[2]; return edge ? WOOD[0] : ramp(WOOD, 0.3 + grain * 0.5 + (p === 1 ? 0.2 : 0)); },
  ];
  let art = null;
  function paint() { // every wall in a light and a dark version, in full color and in sixteen
    if (art) return art; art = { rich: [], ega: [] };
    WALLS.forEach((fn, i) => { if (!fn) return; for (const dark of [0, 1]) { const rich = new Uint32Array(TS * TS), ega = new Uint32Array(TS * TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const full = fn(x, y), c = full.map((v) => v * (dark ? 0.62 : 1)), o = x * TS + y, n = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 58; rich[o] = pack(c.map((v) => v & 0xf8)); ega[o] = INK[nearest(full.map((v) => v * (dark ? 0.72 : 1.12) + n))]; } art.rich[i * 2 + dark] = rich; art.ega[i * 2 + dark] = ega; } });
    return art;
  }

  // ---------------------------------------------------------------- the lost cats
  const CATS = [['#ff9a3c', '#c85a1c', '#fff0d0'], ['#e8e8f0', '#8a8aa0', '#ffffff'], ['#6a6a7c', '#34343f', '#e8e8f0'], ['#ffd070', '#c08020', '#fff8e0'], ['#c06a8c', '#7a3050', '#ffe0ec']], CS = 56, cats = new Map();
  function drawCat(g, k, wave) { // sitting, with one paw up
    const [m, d, l] = CATS[k], oval = (c, x, y, rx, ry = rx, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); }, tri = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.fill(); }, line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
    line(d, 5, 38, 50, 53, 48, 47, 33 + wave * 2); oval(m, 28, 42, 12.5, 13); oval(l, 28, 45, 7, 9); oval(d, 21, 53, 5, 3); oval(l, 35, 53, 5, 3);
    line(m, 6, 37, 38, 45, 34, 45 + wave * 2, 24 - wave * 3); oval(l, 45 + wave * 2, 23 - wave * 3, 3.6);
    for (const s of [-1, 1]) { tri(d, 28 + s * 5, 12, 28 + s * 16, 1, 28 + s * 15, 19); tri('#ff8aa0', 28 + s * 8, 12, 28 + s * 14, 5, 28 + s * 13.5, 17); }
    oval(m, 28, 21, 15.5, 13); for (const x of [-5, 0, 5]) line(d, 2.2, 28 + x, 9, 28 + x, 11, 28 + x * 0.8, 14); oval(l, 28, 26.5, 8.5, 6);
    for (const s of [-1, 1]) { oval('#fff', 28 + s * 7, 19.5, 4.2, 4.8); oval('#101018', 28 + s * 6.6, 20, 2.3, 3.4); oval('#fff', 28 + s * 6.6 - 0.9, 18.6, 1); } tri('#d84a6a', 26, 23.6, 30, 23.6, 28, 26); line('#6a2030', 1.5, 28, wave ? 28 : 27, 28, wave ? 31 : 29, 31, 28);
    line('#e8383c', 3, 18, 32, 28, 37, 38, 32); oval('#ffe060', 28, 36, 2.6);
  }
  function catSprite(k, wave, rich) {
    const key = `${k}${wave}${rich}`; if (cats.has(key)) return cats.get(key);
    const c = surface(CS * 2, CS * 2), g = c.getContext('2d', { willReadFrequently: true }); g.scale(2, 2); drawCat(g, k, wave); const d = g.getImageData(0, 0, CS * 2, CS * 2).data, solid = new Uint32Array(CS * CS);
    for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) { let n = 0; const sum = [0, 0, 0]; for (let q = 0; q < 4; q++) { const o = ((y * 2 + (q >> 1)) * CS * 2 + x * 2 + (q & 1)) * 4; if (d[o + 3] > 128) { n++; for (let i = 0; i < 3; i++) sum[i] += d[o + i]; } } if (n > 1) { const v = sum.map((s) => s / n), o = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 50; solid[x * CS + y] = rich ? pack(v) : INK[nearest(v.map((s) => s + o))]; } }
    const px = solid.slice(), at = (x, y) => x >= 0 && y >= 0 && x < CS && y < CS && solid[x * CS + y]; for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) px[x * CS + y] = INK[0];
    cats.set(key, px); return px;
  }

  // ---------------------------------------------------------------- drawing one view
  function size(P) { VW = +P.width; VH = VW * 0.45; CX = VW / 2; SCALE = VW * 0.447; }
  const hue = (color, side) => ((color - 1) % 6) + 1 + (side & 1 ? 8 : 0); // two sides of a block get the dark and the bright color
  function screen(S) { if (S.buffer?.w !== VW) { const c = surface(VW, VH), g = c.getContext('2d'), image = g.createImageData(VW, VH); S.buffer = { c, g, image, w: VW, px: new Uint32Array(image.data.buffer) }; } return S.buffer; }
  function render(S, game) {
    const { px, g, image, c } = screen(S), { eye } = S, { list } = S.rays, mid = VH / 2, pics = game.rich ? paint().rich : paint().ega, floor = game.rich ? pack([112, 112, 112]) : INK[8], roof = game.rich ? pack([56, 56, 60]) : INK[0], hidden = pack([20, 21, 22]);
    const upto = S.slow ? S.q : 1, tall = new Float32Array(VW); let own = null, walls = null, laid = null, done = VW;
    if (game.follow) { const cut = S.slow ? S.walk.steps[S.at] : null; walls = S.slow ? S.walk.walls.slice(0, cut.walls) : S.walk.walls; if (cut?.open) walls = [...walls, cut.open]; laid = lay(walls, eye); own = laid.own; } else done = Math.floor(VW * upto);
    for (let x = 0; x < VW; x++) {
      const r = list[x]; let h, color, side, u, edge = false;
      if (game.follow) {
        const i = own[x]; if (i < 0) { h = 0; } else {
          const w = walls[i], a = eye.a + Math.atan((x + 0.5 - CX) / SCALE), dx = Math.cos(a), dy = Math.sin(a); h = laid.tall[x]; color = w.color; side = w.side; u = side & 1 ? eye.y + ((w.from[0] - eye.x) / dx) * dy : eye.x + ((w.from[1] - eye.y) / dy) * dx; edge = x > 0 && own[x - 1] !== i;
        }
      } else if (x < done) { h = r.h; color = r.color; side = r.side; u = r.side & 1 ? r.y : r.x; } else h = 0;
      tall[x] = h; if (!h) { for (let y = 0, o = x; y < VH; y++, o += VW) px[o] = ((x + y) & 7) < 1 ? floor : hidden; continue; }
      const top = Math.max(0, Math.ceil(mid - h / 2)), end = Math.min(VH, Math.floor(mid + h / 2)); let o = x, y = 0; for (; y < top; y++, o += VW) px[o] = roof;
      if (game.flat) { const ink = edge ? INK[0] : INK[hue(color, side)]; for (; y < end; y++, o += VW) px[o] = ink; }
      else { const f = u - Math.floor(u), tx = Math.floor((side === NORTH || side === EAST ? 1 - f : f) * TS) & 63, tex = pics[color * 2 + (side & 1 ? 0 : 1)], base = tx * TS, grow = TS / h; let v = (y - mid + h / 2) * grow; for (; y < end; y++, o += VW) { px[o] = tex[base + (v & 63)]; v += grow; } }
      for (; y < VH; y++, o += VW) px[o] = floor;
    }
    // the cats, far to near, each column kept only where the cat is taller than the wall there
    const cos = Math.cos(eye.a), sin = Math.sin(eye.a), seen = S.cats.filter((k) => !k.home).map((k) => ({ k, z: (k.x - eye.x) * cos + (k.y - eye.y) * sin, s: (k.y - eye.y) * cos - (k.x - eye.x) * sin })).filter((v) => v.z > 0.25).sort((a, b) => b.z - a.z);
    if (!S.slow || upto >= 1) for (const { k, z, s } of seen) {
      const full = SCALE / z, h = full * 0.62, left = CX + (s / z) * SCALE - h / 2, top = mid + full / 2 - h - Math.abs(Math.sin(S.t * 5 + k.x * 3)) * full * 0.05, pic = catSprite(k.kind, Math.floor(S.t * 4 + k.x) & 1, Boolean(game.rich));
      for (let x = Math.max(0, Math.ceil(left)); x < Math.min(VW, left + h); x++) if (full > tall[x]) { const col = Math.floor(((x - left) / h) * CS) * CS; for (let y = Math.max(0, Math.ceil(top)), o = y * VW + x; y < Math.min(VH, top + h); y++, o += VW) { const ink = pic[col + Math.floor(((y - top) / h) * CS)]; if (ink) px[o] = ink; } }
    }
    g.putImageData(image, 0, 0); return { c, laid, walls };
  }

  // ---------------------------------------------------------------- play
  const free = (map, x, y) => { for (const [a, b] of [[0.27, 0.27], [-0.27, 0.27], [0.27, -0.27], [-0.27, -0.27]]) if (map.at(Math.floor(x + a), Math.floor(y + b))) return false; return true; };
  function scatter(S) { const n = 5; S.cats = []; for (let i = 0; i < n; i++) for (let tries = 0; tries < 90; tries++) { const x = 1 + Math.floor(S.random() * (MW - 2)) + 0.5, y = 1 + Math.floor(S.random() * (MH - 2)) + 0.5; if (S.map.at(Math.floor(x), Math.floor(y)) || Math.hypot(x - S.eye.x, y - S.eye.y) < 3 || S.cats.some((c) => Math.hypot(c.x - x, c.y - y) < 4)) continue; S.cats.push({ x, y, kind: i % CATS.length, home: 0 }); break; } }
  function route(S) { // steps through the maze to the nearest cat
    const from = Math.floor(S.eye.y) * MW + Math.floor(S.eye.x), prev = new Int16Array(MW * MH).fill(-1), queue = [from], goals = new Map(S.cats.filter((c) => !c.home).map((c) => [Math.floor(c.y) * MW + Math.floor(c.x), c])); prev[from] = from;
    for (let i = 0; i < queue.length; i++) { const at = queue[i]; if (goals.has(at)) { const path = []; for (let k = at; k !== from; k = prev[k]) path.unshift(k); return path; } for (const d of [1, -1, MW, -MW]) { const to = at + d; if (to >= 0 && to < MW * MH && prev[to] < 0 && !S.map.cells[to]) { prev[to] = at; queue.push(to); } } } return [];
  }
  const inside = (m, b) => m.x >= b.x && m.x < b.x + b.w && m.y >= b.y && m.y < b.y + b.h;
  const freeze = (S, on) => { S.slow = on; S.q = 0; S.drag = false; };
  const TOUR = [[0, 0, false], [6, 0, true], [18, 1, false], [24, 1, true], [33, 2, false], [38, 2, true], [45, 2, false]];
  const unpatch = (S) => { if (S.patch) S.map.cells[S.patch.at] = S.patch.old; S.patch = null; };
  function patch(S) { // the tour paints one block in the middle of the widest wall
    const { own } = lay(S.walk.walls, S.eye), wide = (i) => own.reduce((n, o) => n + (o === i), 0), length = (w) => Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
    const long = S.walk.walls.map((w, i) => ({ w, n: length(w) > 2.4 ? wide(i) : 0 })).sort((p, q) => q.n - p.n)[0]; if (!long?.n) return;
    const { from, to, side, color } = long.w, [nx, ny] = OUT[side], tx = Math.floor((from[0] + to[0]) / 2 - nx / 2), ty = Math.floor((from[1] + to[1]) / 2 - ny / 2), at = ty * MW + tx; S.patch = { at, old: color, was: S.walk.walls.length }; S.map.cells[at] = color === 6 ? 2 : 6;
  }
  function update(S, dt, P, I) {
    S.t += dt; size(P); const { mouse } = I, play = !I.auto, { eye } = S;
    if (play) {
      S.idle = 0; S.tour = S.want = false; unpatch(S);
      if (mouse.clicked) {
        GAMES.forEach((_, i) => { if (inside(mouse, { x: i * (TABS.w + 8), ...TABS })) { S.game = i; S.q = 0; } });
        if (inside(mouse, SLOW)) freeze(S, !S.slow); for (let i = 0; i < 7; i++) if (inside(mouse, { x: SIDE.x + i * (SWATCH.w + 3.5), ...SWATCH })) S.brush = (i + 1) % 7;
        if (S.slow && mouse.y > SCRUB.y - 20 && mouse.x > SIDE.x) S.drag = true;
      }
      if (S.slow && ((mouse.clicked && mouse.y < VIEW.h) || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => I.keys.has(k)))) freeze(S, false);
      if (!mouse.down) { S.drag = false; S.paint = null; }
      if (S.drag) S.q = clamp((mouse.x - SCRUB.x) / SCRUB.w, 0, 1);
      const cx = Math.floor((mouse.x - MAP.x) / MAP.s), cy = Math.floor((mouse.y - MAP.y) / MAP.s);
      if ((mouse.down || mouse.clicked) && cx > 0 && cy > 0 && cx < MW - 1 && cy < MH - 1 && mouse.y > MAP.y) { const at = cy * MW + cx; if (S.paint === null) S.paint = S.map.cells[at] === S.brush ? 0 : S.brush; const old = S.map.cells[at]; S.map.cells[at] = S.paint; if (S.paint && !free(S.map, eye.x, eye.y)) S.map.cells[at] = old; for (const c of S.cats) if (Math.floor(c.x) === cx && Math.floor(c.y) === cy && S.paint) c.home = 9; }
    } else if (S.tour) { const was = S.lesson; S.lesson += dt; for (const [at, game, slow] of TOUR) if (was <= at && S.lesson > at) { unpatch(S); S.game = game; freeze(S, false); S.want = slow; } if (S.lesson > 50) S.lesson = 0;
      if (S.want) { const near = S.rays.list.filter((r) => r.h > VH * 1.1).length / VW; if ((S.walk.walls.length > 4 && near < 0.35) || S.lesson > 41.5) { freeze(S, true); S.want = false; } }
      if (S.game === 0 && S.slow && was <= 14 && S.lesson > 14 && S.q >= 1) patch(S);
    } else if (S.slow === false && (S.idle += dt) > 16) { S.tour = true; S.lesson = 0; }

    if (S.slow) { if (!S.drag && !(play && mouse.down)) S.q = Math.min(1.12, S.q + dt / (GAMES[S.game].follow ? Math.max(3.4, S.walk.steps.length * 0.13) : 3.6)); }
    else {
      let go = 0, turn = 0;
      if (play) { const k = I.keys; go = k.has('ArrowUp') - k.has('ArrowDown'); turn = k.has('ArrowRight') - k.has('ArrowLeft'); if (mouse.down && mouse.y < VIEW.h) { go = mouse.y > VIEW.h * 0.82 ? -0.7 : 1; const e = (mouse.x / W - 0.5) * 2.6; turn = clamp(Math.abs(e) < 0.12 ? 0 : e, -1, 1); } }
      else { const path = route(S), next = path.length > 1 && Math.hypot((path[0] % MW) + 0.5 - eye.x, Math.floor(path[0] / MW) + 0.5 - eye.y) < 0.42 ? path[1] : path[0]; let want = eye.a + 0.5; if (next !== undefined) want = Math.atan2(Math.floor(next / MW) + 0.5 - eye.y, (next % MW) + 0.5 - eye.x); else { const c = S.cats.find((k) => !k.home); if (c && path.length === 0) want = Math.atan2(c.y - eye.y, c.x - eye.x); } const off = Math.atan2(Math.sin(want - eye.a), Math.cos(want - eye.a)); turn = clamp(off * 2.4, -1, 1); go = Math.abs(off) < 0.6 ? 0.82 : 0.12; }
      S.vel += (go * 2.7 - S.vel) * (1 - Math.exp(-dt * 6)); S.spin += (turn * 2.3 - S.spin) * (1 - Math.exp(-dt * 11)); eye.a = (eye.a + S.spin * dt) % TAU;
      const dx = Math.cos(eye.a) * S.vel * dt, dy = Math.sin(eye.a) * S.vel * dt; if (free(S.map, eye.x + dx, eye.y)) eye.x += dx; if (free(S.map, eye.x, eye.y + dy)) eye.y += dy;
      for (const c of S.cats) if (!c.home && Math.hypot(c.x - eye.x, c.y - eye.y) < 0.62) { c.home = 1; S.basket.push(c.kind); S.hop = 1; } if (S.cats.every((c) => c.home)) { S.done += dt; if (S.done > 2) { S.basket = []; S.done = 0; scatter(S); } }
      S.hop = Math.max(0, S.hop - dt * 2);
    }
    S.walk = follow(S.map, eye); S.rays = columns(S.map, eye); S.at = clamp(Math.floor(S.q * (S.walk.steps.length - 1)), 0, S.walk.steps.length - 1);
  }

  // ---------------------------------------------------------------- the picture
  function cockpit(ctx, S) { // the front of a hover scooter, with the rescued cats in the basket
    const x = W / 2 + S.spin * 10, y = VIEW.h + 6 + Math.sin(S.t * 2.2) * 2; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, VIEW.h); ctx.clip(); ctx.translate(x, y); ctx.rotate(S.spin * 0.05); ctx.lineCap = 'round';
    S.basket.forEach((k, i) => { const n = S.basket.length, last = i === n - 1 ? smooth(S.hop) * 16 : 0; ctx.save(); ctx.translate((i - (n - 1) / 2) * Math.min(38, 150 / n) - 24, -87 - last + Math.sin(S.t * 6 + i * 2) * 1.5); ctx.scale(0.86, 0.86); drawCat(ctx, k, Math.floor(S.t * 4 + i) & 1); ctx.restore(); });
    ctx.fillStyle = '#7a4a24'; ctx.beginPath(); ctx.moveTo(-86, -48); ctx.lineTo(86, -48); ctx.lineTo(72, 10); ctx.lineTo(-72, 10); ctx.fill(); ctx.strokeStyle = '#c08a48'; ctx.lineWidth = 3; for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 19, -46); ctx.lineTo(i * 16, 8); ctx.stroke(); } for (const v of [-32, -14]) { ctx.beginPath(); ctx.moveTo(-82, v); ctx.lineTo(82, v); ctx.stroke(); } ctx.strokeStyle = '#ffd080'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-88, -48); ctx.lineTo(88, -48); ctx.stroke();
    for (const s of [-1, 1]) { ctx.strokeStyle = '#8a8f9a'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(s * 84, 4); ctx.quadraticCurveTo(s * 130, -8, s * 158, -30); ctx.stroke(); ctx.strokeStyle = C.accent; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(s * 146, -21); ctx.lineTo(s * 176, -44); ctx.stroke(); }
    ctx.restore();
  }
  const css = (color, side = 1) => EGA[hue(color, side)];
  function plan(ctx, S, game) {
    const { x: ox, y: oy, s } = MAP, { eye } = S, X = (v) => ox + v * s, Y = (v) => oy + v * s;
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, MW * s, MH * s); ctx.clip(); ctx.fillStyle = C.bg2; ctx.fillRect(ox, oy, MW * s, MH * s); ctx.fillStyle = C.grid; for (let i = 0; i < MW; i++) for (let j = 0; j < MH; j++) ctx.fillRect(X(i), Y(j), 1, 1);
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const v = S.map.cells[j * MW + i]; if (v) { ctx.fillStyle = css(v, 0); ctx.fillRect(X(i), Y(j), s, s); } }
    const { list } = S.rays, line = (color, w, x1, y1, x2, y2) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke(); }; ctx.lineCap = 'round';
    if (game.follow) {
      const { steps, walls } = S.walk, cut = S.slow ? S.at : steps.length - 1, now = steps[cut];
      steps.slice(0, 2).forEach((r, i) => { if (cut >= i) line(C.yellow, 2, eye.x, eye.y, r.x, r.y); });
      const shown = walls.slice(0, S.slow ? now.walls : walls.length); shown.forEach((w) => { line(C.bg, 7, ...w.from, ...w.to); line(css(w.color, w.side | 1), 4.5, ...w.from, ...w.to); }); if (S.slow && now.open) line(C.ink, 5, ...now.open.from, ...now.open.to);
      for (const w of shown) for (const p of [w.from, w.to]) U.circle(ctx, X(p[0]), Y(p[1]), 3.2, C.ink, C.bg);
      if (S.slow) { const before = steps[Math.max(0, cut - 1)], k = smooth((S.q * (steps.length - 1)) % 1), jump = now.kind === 'ray' || now.kind === 'start', px = X(jump ? now.x : lerp(before.x, now.x, k)), py = Y(jump ? now.y : lerp(before.y, now.y, k)); if (now.kind === 'far' || now.kind === 'near') line(C.accent, 2, before.x, before.y, now.x, now.y); U.circle(ctx, px, py, 9, C.accent + '55'); U.circle(ctx, px, py, 5, C.accent, C.ink); }
    } else { const to = S.slow ? Math.floor(VW * Math.min(1, S.q)) : VW; ctx.globalAlpha = 0.32; for (let i = 0; i < to; i += VW / 80) { const r = list[Math.floor(i)]; line(C.yellow, 1, eye.x, eye.y, r.x, r.y); } ctx.globalAlpha = 1; for (let i = 0; i < to; i++) { ctx.fillStyle = C.ink; ctx.fillRect(X(list[i].x) - 1, Y(list[i].y) - 1, 2, 2); } if (S.slow && to < VW && to) { const r = list[to]; line(C.accent, 2.4, eye.x, eye.y, r.x, r.y); U.circle(ctx, X(r.x), Y(r.y), 5, C.accent, C.ink); } }
    for (const c of S.cats) if (!c.home) { ctx.save(); ctx.translate(X(c.x) - 10, Y(c.y) - 11); ctx.scale(0.36, 0.36); drawCat(ctx, c.kind, Math.floor(S.t * 4 + c.x) & 1); ctx.restore(); }
    ctx.translate(X(eye.x), Y(eye.y)); ctx.rotate(eye.a); ctx.fillStyle = C.ink; ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, 6.5); ctx.lineTo(-4, 0); ctx.lineTo(-7, -6.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function panel(ctx, S, game) {
    const { x, w } = SIDE, done = S.slow && game.follow ? S.walk.steps[S.at].reads : S.walk.reads, rays = S.slow && !game.follow ? S.rays.list.slice(0, Math.floor(VW * Math.min(1, S.q))).reduce((a, r) => a + r.reads, 0) : S.rays.reads, most = Math.max(2400, rays);
    U.text(ctx, 'Map squares read for this picture', x, 356, C.mute, 13.5);
    [['Follow the walls', done, true], ['A ray for each column', rays, false]].forEach(([label, n, kind], i) => { const y = 378 + i * 41, on = kind === Boolean(game.follow); U.text(ctx, label, x, y, on ? C.ink : C.mute, 15); U.text(ctx, n.toLocaleString('en-US'), x + w, y, on ? C.ink : C.mute, 16, 'right'); ctx.fillStyle = C.grid; ctx.fillRect(x, y + 7, w, 9); ctx.fillStyle = on ? C.accent : C.line; ctx.fillRect(x, y + 7, Math.max(2, (w * n) / most), 9); });
    U.text(ctx, 'Paint the map', x, 469, C.ink, 15);
    for (let i = 0; i < 7; i++) { const c = (i + 1) % 7, sx = x + i * (SWATCH.w + 3.5); U.shape(ctx, sx, SWATCH.y, SWATCH.w, SWATCH.h, c ? css(c, 0) : C.bg2, S.brush === c ? C.ink : C.line); if (c) { ctx.fillStyle = css(c); ctx.fillRect(sx + 4, SWATCH.y + 4, SWATCH.w - 8, 10); } else { ctx.strokeStyle = C.mute; ctx.lineWidth = 2; ctx.strokeRect(sx + 11, SWATCH.y + 10, SWATCH.w - 22, SWATCH.h - 20); } if (S.brush === c) { ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.strokeRect(sx + 1.5, SWATCH.y + 1.5, SWATCH.w - 3, SWATCH.h - 3); } }
    U.shape(ctx, SLOW.x, SLOW.y, SLOW.w, SLOW.h, S.slow ? C.accent : C.bg2, S.slow ? null : C.line); U.text(ctx, S.slow ? 'Drive on' : 'Stop, and draw it slowly', SLOW.x + SLOW.w / 2, SLOW.y + 25, S.slow ? C.bg : C.ink, 16, 'center');
    if (S.slow) { ctx.fillStyle = C.line; ctx.fillRect(SCRUB.x, SCRUB.y - 2, SCRUB.w, 4); ctx.fillStyle = C.accent; ctx.fillRect(SCRUB.x, SCRUB.y - 2, SCRUB.w * Math.min(1, S.q), 4); U.circle(ctx, SCRUB.x + SCRUB.w * Math.min(1, S.q), SCRUB.y, 9, C.ink); }
    else U.text(ctx, game.follow ? `2 rays, ${S.walk.walls.length} ${S.walk.walls.length === 1 ? 'wall' : 'walls'}` : `${VW} rays, one for each column`, x, 588, C.mute, 14);
  }
  function draw(ctx, S, P) {
    size(P); const game = GAMES[S.game]; if (!S.rays || S.rays.list.length !== VW) { S.walk = follow(S.map, S.eye); S.rays = columns(S.map, S.eye); S.at = Math.min(S.at, S.walk.steps.length - 1); }
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); const { c, laid, walls } = render(S, game); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, VIEW.w, VIEW.h); const k = VIEW.w / VW;
    if (S.slow) { // mark what has just been found
      if (game.follow && walls.length) { const i = walls.length - 1, a = laid.own.indexOf(i), b = laid.own.lastIndexOf(i); if (a >= 0) { const y = (h) => Math.min(VIEW.h / 2 + 4, (h * k) / 2); ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a * k, VIEW.h / 2 - y(laid.tall[a])); ctx.lineTo((b + 1) * k, VIEW.h / 2 - y(laid.tall[b])); ctx.lineTo((b + 1) * k, VIEW.h / 2 + y(laid.tall[b])); ctx.lineTo(a * k, VIEW.h / 2 + y(laid.tall[a])); ctx.closePath(); ctx.stroke(); } }
      else if (!game.follow && S.q < 1) { ctx.fillStyle = C.accent; ctx.fillRect(Math.floor(S.q * VW) * k, 0, Math.max(2, k), VIEW.h); }
    } else cockpit(ctx, S);
    GAMES.forEach((g, i) => { const x = i * (TABS.w + 8), on = i === S.game; U.shape(ctx, x, TABS.y, TABS.w, TABS.h, on ? C.accent : C.bg2, on ? null : C.line); U.text(ctx, `${g.name}, ${g.year}`, x + TABS.w / 2, TABS.y + 25, on ? C.bg : C.ink, 15.5, 'center'); });
    plan(ctx, S, game); panel(ctx, S, game);
    const step = S.walk.steps[S.at], says = S.slow
      ? game.follow ? [S.patch ? `One block in another color, and the list grows from ${S.patch.was} walls to ${S.walk.walls.length}. The walk has to end a wall wherever the color changes.` : S.q >= 1 ? `Done: two rays and one walk found all ${S.walk.walls.length} walls. A flat wall costs the same however wide it looks.` : { ray: 'One ray finds the last block on the right, and one the first block on the left.', start: 'From the block on the left, the walk begins.', walk: 'The walk follows the wall, one block at a time.', wall: 'The wall ends here: at a corner, or where its color changes. It goes on the list.', far: 'Nothing beside this corner, so it looks on along the same line to the next wall.', near: 'Something nearer stands in front. The walk jumps to it.' }[step.kind], C.accent] : [S.q < 1 ? 'One ray after another, through every column. Each asks the map again, block by block.' : `Done: ${VW} rays. Nothing here can lose its way, and nothing depends on the shape of the walls.`, C.accent]
      : [['Whole walls in one color, found by walking along them.', C.good], ['The same walk, now with a picture on the walls and still only sixteen colors.', C.good], ['A ray for every column, and 256 colors to paint with. More work, simpler code.', C.info]][S.game];
    U.captions = [{ caption: says[0], color: says[1] }];
  }

  define('first-raycasters', {
    h: H,
    fidelity: 'model',
    params: [{ k: 'width', label: 'Columns in the view', type: 'select', options: ['160', '320', '640'], v: '320' }],
    play: { controls: 'arrows to drive, or press in the view', tap: 'Pointer' },
    hint: 'Drive with the arrow keys, or press in the view to go that way, and collect the cats. Paint blocks on the map to change the maze: one block in another color splits a wall in two. “Stop, and draw it slowly” shows how the picture comes together, and the handle under it moves through the steps. Choose more columns and see which of the two counts grows.',
    modelNote: 'The wall walk is our own code, built on the idea in Hovertank: two rays, then along the walls. Ours looks back at the eye from every corner, so it does not lose its way as the original could. The count is of the map squares each method reads here, not of time. The maze, the wall pictures and the cats are ours. The real games had other art, and Wolfenstein’s view was smaller than the screen.',
    init(P) { size(P); const S = { t: 0, tour: true, lesson: 0, idle: 0, game: 0, slow: false, q: 0, at: 0, drag: false, paint: null, brush: 4, map: maze(), eye: { x: 1.6, y: 13.4, a: -0.1 }, vel: 0, spin: 0, basket: [], hop: 0, done: 0, want: false, patch: null, random: U.rng(12) }; scatter(S); S.walk = follow(S.map, S.eye); S.rays = columns(S.map, S.eye); return S; },
    update, draw,
  });
})();
