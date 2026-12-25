// needs: glow
// Quake's PVS build: a dungeon in a sea of slime. The two tools run for real on its plan: one cuts the plan into
// leaves and floods it from outside, the other looks from opening to opening and writes down what each leaf might see.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 430, PANEL = 126, H = VIEW + PANEL;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the plan, in blocks seen from above
  const THICK = 0.7, WORLD = [[-8, -7], [40, -7], [40, 27], [-8, 27]];
  const HULL = [[5, 1], [27, 1], [31, 5], [31, 15], [27, 19], [20, 19], [20, 15.5], [13, 15.5], [13, 19], [5, 19], [1, 15], [1, 5]];
  // Stones that can be knocked out: the side of the hull they stand in, and the stretch of it.
  const OUTER = [[0, 12.5, 14.5], [2, 3, 5], [6, 2.6, 4.4], [8, 2.6, 4.4], [10, 4, 6]];
  const WALLS = [
    [[10, 1.3], [10, 11.9], [[2.8, 4.8, 'door'], [7.4, 9.4, 'stone']]],
    [[1.3, 12], [13.35, 12], [[3.6, 5.6, 'door']]],
    [[13, 12.3], [13, 15.8], [[0.7, 2.5, 'stone']]],
    [[10.3, 6.5], [21.7, 6.5], [[4.6, 6.8, 'door']]],
    [[22, 1.3], [22, 11.9], [[2.8, 4.8, 'door'], [7.4, 9.4, 'stone']]],
    [[19.65, 12], [30.7, 12], [[6.4, 8.4, 'door']]],
    [[20, 12.3], [20, 15.8], [[0.7, 2.5, 'stone']]],
  ];
  const ring = (x, z, r, n, turn = 0) => Array.from({ length: n }, (_, k) => { const a = turn + (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
  const PILLARS = [ring(16, 11, 1.15, 8, Math.PI / 8), ring(4.6, 7.2, 0.62, 4, Math.PI / 4), ring(7.4, 7.2, 0.62, 4, Math.PI / 4), ring(26, 15.6, 0.7, 4), ring(19.2, 3.9, 0.6, 4)];
  const BLOCKS = [[[10.3, 6.8], [12.4, 6.8], [10.3, 8.5]], [[21.7, 6.8], [21.7, 8.5], [19.6, 6.8]]];

  const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const area = (poly) => poly.reduce((sum, p, k) => { const q = poly[(k + 1) % poly.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const mix2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const middle = (poly) => poly.reduce((m, p) => [m[0] + p[0] / poly.length, m[1] + p[1] / poly.length], [0, 0]);
  const facing = (poly) => (area(poly) < 0 ? [...poly].reverse() : poly);

  // Every wall and stone as a convex block. A stone that is knocked out leaves its place empty.
  const { solid: SOLID, stones: STONES } = (() => {
    const solid = [...PILLARS, ...BLOCKS].map(facing), stones = [], n = HULL.length;
    const inner = HULL.map((p, k) => {
      const a = HULL[(k + n - 1) % n], b = HULL[(k + 1) % n], unit = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
      const d = unit(a, p), e = unit(p, b), m = [-d[1] - e[1], d[0] + e[0]], s = THICK * 2 / (m[0] ** 2 + m[1] ** 2);
      return [p[0] + m[0] * s, p[1] + m[1] * s];
    });
    const wall = (a, b, c, d, cuts, outer) => { // a-b is one long side and d-c the other
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]), way = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], on = (p, s) => { const t = (a[0] + way[0] * s - p[0]) * way[0] + (a[1] + way[1] * s - p[1]) * way[1]; return [p[0] + way[0] * t, p[1] + way[1] * t]; };
      let left = [a, d];
      for (const [from, to, kind = 'stone'] of [...cuts, [long]]) {
        const right = from === long ? [b, c] : [on(a, from), on(d, from)];
        solid.push(facing([left[0], right[0], right[1], left[1]]));
        if (from === long) break;
        left = [on(a, to), on(d, to)];
        if (kind === 'stone') { const poly = facing([right[0], left[0], left[1], right[1]]); stones.push({ poly, at: middle(poly), outer, turn: Math.atan2(way[1], way[0]), long: to - from }); }
      }
    };
    HULL.forEach((p, k) => wall(p, HULL[(k + 1) % n], inner[(k + 1) % n], inner[k], OUTER.filter(([side]) => side === k).map(([, a, b]) => [a, b]), true));
    for (const [a, b, cuts] of WALLS) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * THICK / 2, nz = (b[0] - a[0]) / l * THICK / 2; wall([a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz], cuts, false); }
    return { solid, stones };
  })();

  // ---------------------------------------------------------------- the first tool: leaves, openings and the flood
  const NEAR = 1e-5;
  const side = (line, p) => line[0] * p[0] + line[1] * p[1] - line[2];
  const lineOf = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return [...n, n[0] * a[0] + n[1] * a[1]]; };
  // The part of a stretch a-b in front of a line, or null.
  function front(line, [a, b], eps = NEAR) {
    const u = side(line, a), v = side(line, b);
    if (u <= eps && v <= eps) return null;
    if (u >= -eps && v >= -eps) return [a, b];
    const cut = mix2(a, b, u / (u - v));
    return u > 0 ? [a, cut] : [cut, b];
  }
  function cutPoly(poly, line) {
    const one = [], two = [];
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length], u = side(line, p), v = side(line, q);
      if (u >= -NEAR) one.push(p); if (u <= NEAR) two.push(p);
      if ((u > NEAR && v < -NEAR) || (u < -NEAR && v > NEAR)) { const c = mix2(p, q, u / (u - v)); one.push(c); two.push(c); }
    });
    return [one, two].map((part) => (part.length > 2 && Math.abs(area(part)) > 1e-4 ? part : null));
  }

  function compile(open) {
    const blocks = [...SOLID, ...STONES.filter((_, k) => !open.has(k)).map((s) => s.poly)];
    // sides of blocks that are buried in another block are not surfaces
    const faces = [];
    blocks.forEach((poly, i) => poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length], own = lineOf(a, b); let parts = [[0, 1]];
      blocks.forEach((other, j) => {
        if (i === j || !parts.length) return;
        let t0 = 0, t1 = 1, same = false;
        for (let q = 0; q < other.length && t0 < t1; q++) {
          const line = lineOf(other[q], other[(q + 1) % other.length]), u = side(line, a), v = side(line, b);
          if (Math.abs(u) < 1e-4 && Math.abs(v) < 1e-4) { if (line[0] * own[0] + line[1] * own[1] > 0) same = true; continue; }
          if (u > 0 && v > 0) t0 = 1; else if (u > 0) t0 = Math.max(t0, u / (u - v)); else if (v > 0) t1 = Math.min(t1, u / (u - v));
        }
        if (t1 - t0 < 1e-4 || (same && i < j)) return;
        parts = parts.flatMap(([p, q]) => [[p, Math.min(q, t0)], [Math.max(p, t1), q]]).filter(([p, q]) => q - p > 1e-4);
      });
      for (const [p, q] of parts) faces.push({ a: mix2(a, b, p), b: mix2(a, b, q), line: own });
    }));
    // the tree: cut along the line that splits the fewest other sides
    const leaves = [], cuts = [];
    (function split(region, list, depth) {
      if (!list.length) { leaves.push({ poly: region, at: middle(region), solid: blocks.some((b) => b.every((p, k) => side(lineOf(p, b[(k + 1) % b.length]), middle(region)) < 1e-6)) }); return; }
      let best = null;
      for (const f of list) {
        let ahead = 0, behind = 0, broken = 0;
        for (const g of list) { const u = side(f.line, g.a), v = side(f.line, g.b), hi = Math.max(u, v) > NEAR * 10, lo = Math.min(u, v) < -NEAR * 10; if (hi && lo) broken++; if (hi) ahead++; if (lo) behind++; }
        const score = broken * 5 + Math.abs(ahead - behind) + (Math.abs(f.line[0] * f.line[1]) > 0.01 ? 6 : 0);
        if (!best || score < best.score) best = { score, line: f.line };
      }
      const { line } = best, back = line.map((v) => -v), ends = [];
      region.forEach((p, k) => { const q = region[(k + 1) % region.length], u = side(line, p), v = side(line, q); if (Math.abs(u) <= NEAR) ends.push(p); else if (u * v < 0 && Math.abs(v) > NEAR) ends.push(mix2(p, q, u / (u - v))); });
      if (ends.length > 1) cuts.push({ a: ends[0], b: ends[ends.length - 1], depth });
      const [one, two] = cutPoly(region, line), part = (l) => list.map((f) => { const s = front(l, [f.a, f.b], NEAR * 10); return s && { a: s[0], b: s[1], line: f.line }; }).filter(Boolean);
      if (one) split(one, part(line), depth + 1);
      if (two) split(two, part(back), depth + 1);
    })(facing(WORLD), faces, 0);
    // openings: stretches where two empty leaves touch. What is left of a side is a wall.
    const empty = leaves.filter((l) => !l.solid), portals = [];
    empty.forEach((l, i) => { l.id = i; l.portals = []; l.walls = []; });
    empty.forEach((l) => l.poly.forEach((a, k) => {
      const b = l.poly[(k + 1) % l.poly.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), line = lineOf(a, b); if (long < 1e-4) return;
      const at = (p) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long ** 2, holes = [];
      for (const m of empty) {
        if (m === l) continue;
        m.poly.forEach((c, q) => {
          const d = m.poly[(q + 1) % m.poly.length]; if (Math.abs(side(line, c)) > 1e-3 || Math.abs(side(line, d)) > 1e-3) return;
          const t0 = Math.max(0, Math.min(at(c), at(d))), t1 = Math.min(1, Math.max(at(c), at(d))); if ((t1 - t0) * long < 1e-3) return;
          holes.push([t0, t1]); if (m.id > l.id) portals.push({ a: mix2(a, b, t0), b: mix2(a, b, t1), from: l, to: m });
        });
      }
      let t = 0; for (const [p, q] of [...holes.sort((u, v) => u[0] - v[0]), [1, 1]]) { if ((p - t) * long > 1e-3) l.walls.push([mix2(a, b, t), mix2(a, b, p)]); t = Math.max(t, q); }
    }));
    for (const { a, b, from, to } of portals) for (const [x, y, flip] of [[from, to, false], [to, from, true]]) { const line = flip ? lineOf(b, a) : lineOf(a, b); x.portals.push({ seg: [a, b], line, from: x, to: y }); }
    // the flood from outside, opening by opening
    const start = empty.find((l) => l.poly.some((p) => p[0] < WORLD[0][0] + 0.01)), queue = [start]; start.wet = true;
    for (const l of queue) for (const p of l.portals) if (!p.to.wet) { p.to.wet = true; p.to.via = p; queue.push(p.to); }
    return { leaves: empty, rooms: leaves.filter((l) => l.solid), cuts, count: empty.length };
  }
  const leafAt = (map, p) => map.leaves.find((l) => l.poly.every((a, k) => { const b = l.poly[(k + 1) % l.poly.length]; return cross(a, b, p) >= -1e-4; }));

  // ---------------------------------------------------------------- the second tool: what each leaf might see
  const has = (bits, k) => (bits[k >> 5] >>> (k & 31)) & 1, put = (bits, k) => { bits[k >> 5] |= 1 << (k & 31); };
  function startLook(map) {
    const inside = map.leaves.filter((l) => !l.wet), words = (inside.length + 31) >> 5, make = () => new Uint32Array(words), all = [];
    inside.forEach((l, k) => { l.row = k; }); for (const l of inside) for (const p of l.portals) all.push(p);
    // the rough pass: every leaf that a flood through openings in front of this one can reach
    for (const p of all) {
      p.rough = make(); const list = [p.to]; put(p.rough, p.to.row);
      for (const l of list) for (const q of l.portals) if (!has(p.rough, q.to.row) && q.seg.some((v) => side(p.line, v) > 1e-4) && p.seg.some((v) => side(q.line, v) < -1e-4)) { put(p.rough, q.to.row); list.push(q.to); }
      p.size = list.length;
    }
    return { inside, words, make, order: [...all].sort((a, b) => a.size - b.size), next: 0, rows: Array(inside.length).fill(null), left: inside.map((l) => l.portals.length) };
  }
  // The two lines that touch an end of each opening and have the openings on different sides. Past them nothing can be seen.
  function narrow(source, pass, target) {
    for (const s of source) for (const p of pass) {
      if (Math.hypot(s[0] - p[0], s[1] - p[1]) < 1e-5) continue;
      let line = lineOf(s, p); const s2 = s === source[0] ? source[1] : source[0], p2 = p === pass[0] ? pass[1] : pass[0], u = side(line, s2), v = side(line, p2);
      if (u * v >= 0 || Math.abs(u) < 1e-6 || Math.abs(v) < 1e-6) continue;
      if (v < 0) line = line.map((w) => -w);
      target = front(line, target, 1e-6); if (!target) return null;
    }
    return target;
  }
  // From one opening through the next and the next, with the view cut narrower each time. Notes each step for the picture.
  function look(work, portal, steps) {
    const found = work.make();
    (function walk(leaf, might, source, pass) {
      put(found, leaf.row);
      for (const p of leaf.portals) {
        if (!has(might, p.to.row)) continue;
        const rest = p.done || p.rough, now = might.map((v, k) => v & rest[k]);
        if (has(found, p.to.row) && !now.some((v, k) => v & ~found[k])) continue;
        let target = front(portal.line, p.seg, 1e-6); if (!target) continue;
        let src = front(p.line.map((v) => -v), source, 1e-6); if (!src) continue;
        if (pass) {
          const wide = target;
          target = narrow(src, pass, target); if (!target) { steps?.push({ source: src, target: wide, shut: true, leaf: p.to }); continue; }
          src = narrow(target, pass, src); if (!src) continue;
        }
        if (steps && !has(found, p.to.row)) steps.push({ source: src, target, leaf: p.to });
        walk(p.to, now, src, target);
      }
    })(portal.to, portal.rough, portal.seg, null);
    return found;
  }
  // Works off one opening. When the last opening of a leaf is done, its row is ready.
  function lookNext(work, fast) {
    const p = work.order[work.next++]; if (!p) return null;
    p.done = fast ? p.rough : look(work, p);
    const l = p.from; if (--work.left[l.row]) return p;
    const row = work.make(); put(row, l.row); for (const q of l.portals) q.done.forEach((v, k) => { row[k] |= v; });
    work.rows[l.row] = row; return p;
  }
  // One bit for each leaf. A byte of zeros becomes a zero and the length of its run.
  function pack(row, n) {
    const bytes = Array.from({ length: (n + 7) >> 3 }, (_, k) => (row[k >> 2] >>> ((k & 3) * 8)) & 255), out = [];
    for (let k = 0; k < bytes.length; k++) { out.push(bytes[k]); if (bytes[k]) continue; let run = 1; while (bytes[k + 1] === 0) { run++; k++; } out.push(run); }
    return { bytes, out };
  }

  // ---------------------------------------------------------------- the same plan as a field of small squares
  const PER = 4, GX = (WORLD[1][0] - WORLD[0][0]) * PER, GZ = (WORLD[2][1] - WORLD[0][1]) * PER, CELLS = GX * GZ, FAR = 1e6;
  const cellOf = (p) => clamp(Math.floor((p[1] - WORLD[0][1]) * PER), 0, GZ - 1) * GX + clamp(Math.floor((p[0] - WORLD[0][0]) * PER), 0, GX - 1);
  const placeOf = (k) => [(k % GX + 0.5) / PER + WORLD[0][0], (Math.floor(k / GX) + 0.5) / PER + WORLD[0][1]];
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [z * GX + x, Math.hypot(x, z) / PER]);
  // How far each square is from the starting squares, walking only over free ones.
  function spread(starts, free) {
    const far = new Float32Array(CELLS).fill(FAR), queue = [...starts], waiting = new Uint8Array(CELLS); for (const k of starts) far[k] = 0;
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i], x = k % GX, z = (k - x) / GX; waiting[k] = 0; if (x < 1 || z < 1 || x > GX - 2 || z > GZ - 2) continue;
      for (const [d, long] of STEPS) { const n = k + d; if (free[n] && far[k] + long < far[n] - 1e-4) { far[n] = far[k] + long; if (!waiting[n]) { waiting[n] = 1; queue.push(n); } } }
    }
    return far;
  }
  function stamp(poly, field, value) {
    const lines = poly.map((p, k) => lineOf(p, poly[(k + 1) % poly.length])), xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    for (let z = Math.floor((Math.min(...zs) - WORLD[0][1]) * PER); z <= (Math.max(...zs) - WORLD[0][1]) * PER; z++) for (let x = Math.floor((Math.min(...xs) - WORLD[0][0]) * PER); x <= (Math.max(...xs) - WORLD[0][0]) * PER; x++) { const k = z * GX + x; if (lines.every((l) => side(l, placeOf(k)) <= 0)) field[k] = value; }
  }
  const INDOORS = new Uint8Array(CELLS);
  for (let k = 0; k < CELLS; k++) { const [x, z] = placeOf(k); let odd = false; HULL.forEach((a, i) => { const b = HULL[(i + 1) % HULL.length]; if (a[1] > z !== b[1] > z && x < a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) odd = !odd; }); INDOORS[k] = odd ? 1 : 0; }

  // How far a light at p reaches in each direction.
  const RAYS = 720;
  function rays(p, walls, out) {
    out.fill(60); const turn = Math.PI * 2;
    for (const [a, b] of walls) {
      const ax = a[0] - p[0], az = a[1] - p[1], bx = b[0] - p[0], bz = b[1] - p[1], twice = ax * bz - az * bx; if (Math.abs(twice) < 1e-6) continue;
      let from = Math.atan2(az, ax), wide = Math.atan2(bz, bx) - from; if (wide > Math.PI) wide -= turn; if (wide < -Math.PI) wide += turn; if (wide < 0) { from += wide; wide = -wide; }
      const dx = bx - ax, dz = bz - az;
      for (let k = Math.ceil(from / turn * RAYS - 0.5); k <= (from + wide) / turn * RAYS - 0.5; k++) { const g = (k + 0.5) / RAYS * turn, down = Math.cos(g) * dz - Math.sin(g) * dx, d = (ax * dz - az * dx) / down, i = ((k % RAYS) + RAYS) % RAYS; if (d > 0 && d < out[i]) out[i] = d; }
    }
    return out;
  }
  const reach = (out, dx, dz) => out[((Math.floor(Math.atan2(dz, dx) / (Math.PI * 2) * RAYS) % RAYS) + RAYS) % RAYS];

  // ---------------------------------------------------------------- who and what is inside
  const ROOMS = [ // floor pattern, floor, second floor color, wall
    { name: 'hall', style: 0, a: '#d6a35c', b: '#b98345', wall: '#c98f55' },
    { name: 'gallery', style: 1, a: '#e9dcc0', b: '#3f9aa6', wall: '#5fb0b4' },
    { name: 'court', style: 2, a: '#f4d58a', b: '#c9713c', wall: '#e0a659' },
    { name: 'den', style: 3, a: '#c4473f', b: '#8f2d3a', wall: '#c65a4a' },
    { name: 'crypt', style: 1, a: '#b79be6', b: '#6a4fb0', wall: '#8d72c9' },
    { name: 'store', style: 4, a: '#c98a4b', b: '#a96a35', wall: '#a8754a' },
  ];
  const roomOf = ([x, z]) => (z > 12 && x < 13 ? 5 : z > 12 && x > 20 ? 4 : x < 10 ? 0 : x > 22 ? 3 : z < 6.5 ? 1 : 2);
  const BEASTS = [{ at: [27.4, 8.6], size: 1.25, tint: '#ff7a52', horn: '#ffe9c4', name: 'the ogre' }, { at: [27.2, 15.4], size: 0.85, tint: '#8fb8ff', horn: '#f3f0ff', name: 'the imp' }, { at: [4.6, 15.8], size: 0.95, tint: '#ffd257', horn: '#7a4a2a', name: 'the troll' }];
  const TORCHES = [[1.95, 7.2], [5.6, 11.4], [5.6, 1.95], [13, 1.95], [19, 1.95], [27, 1.95], [30.1, 6.4], [24.6, 11.4], [16, 9.55], [10.6, 14.9], [3.2, 12.65], [29.8, 13.8], [22.2, 18.2], [12.4, 11.4], [20.6, 11.4]];
  const TALL = 1.7;

  // ---------------------------------------------------------------- the picture
  const SURFACE_VERT = `attribute vec3 color; attribute float glow, leaf, kind; attribute vec3 other; varying vec3 vSpot, vNormal2, vColor2, vOther; varying float vGlow, vLeaf, vKind;
    void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); vColor2 = color; vOther = other; vGlow = glow; vLeaf = leaf; vKind = kind; gl_Position = projectionMatrix * viewMatrix * spot; }`;
  const FIELD = `uniform sampler2D uField; vec4 field(vec2 p) { return texture2D(uField, (p - vec2(${WORLD[0].map((v) => v.toFixed(1)).join(', ')})) / vec2(${(GX / PER).toFixed(1)}, ${(GZ / PER).toFixed(1)})); }`;
  const SURFACE_FRAG = `${Glow.NOISE} ${FIELD} varying vec3 vSpot, vNormal2, vColor2, vOther; varying float vGlow, vLeaf, vKind; uniform sampler2D uSee, uRays; uniform vec3 uLamp; uniform float uTime, uLeaf, uPower;
    float line(float v, float w) { float f = abs(fract(v - 0.5) - 0.5), e = fwidth(v); return smoothstep(w - e, w + e, f); }
    float ray(float turn) { return texture2D(uRays, vec2(fract(turn), 0.5)).r; }
    void main() {
      vec3 n = normalize(vNormal2), base = vColor2; vec2 p = vSpot.xz; float shape = 1.0, gloss = 0.0; vec4 f = field(p + n.xz * 0.3);
      if (vKind > 0.5 && vKind < 5.9) { // floors
        float s = vKind - 1.0; vec2 q = p, id; float joint;
        if (s < 0.5) { id = floor(q / 1.25); joint = line(q.x / 1.25, 0.025) * line(q.y / 1.25, 0.025); base = mix(base, vOther, step(0.55, hash(id))); gloss = 0.1; }
        else if (s < 1.5) { q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p / 1.1; id = floor(q); joint = line(q.x, 0.02) * line(q.y, 0.02); base = mix(base, vOther, mod(id.x + id.y, 2.0)); gloss = 0.5; }
        else if (s < 2.5) { q = p - vec2(16.0, 11.0); float r = length(q) / 0.95, t = atan(q.y, q.x) / 6.28318 * max(8.0, floor(r) * 8.0); id = vec2(floor(r), floor(t)); joint = line(r, 0.03) * line(t, 0.04); base = mix(base, vOther, step(0.5, mod(id.x, 2.0)) * 0.85 + 0.15 * hash(id)); gloss = 0.3; }
        else if (s < 3.5) { q = p / vec2(1.5, 0.75); q.x += 0.5 * mod(floor(q.y), 2.0); id = floor(q); joint = line(q.x, 0.02) * line(q.y, 0.04); base = mix(base, vOther, hash(id)); gloss = 0.1; }
        else { q = p / vec2(3.0, 0.5); q.x += hash(vec2(floor(q.y), 3.0)); id = floor(q); joint = line(q.x, 0.008) * line(q.y, 0.06); base = mix(base, vOther, hash(id)) * (0.85 + 0.3 * noise(p * vec2(1.4, 16.0))); }
        shape = (0.5 + 0.5 * joint) * (0.8 + 0.28 * hash(id + 7.0)) * (0.86 + 0.28 * fbm(p * 2.2)); shape *= 0.4 + 0.6 * smoothstep(0.0, 0.75, f.g * 1.5);
      } else if (vKind > 5.9 && vKind < 6.5) { // walls
        float along = dot(p, vec2(-n.z, n.x)), row = floor(vSpot.y / 0.425); vec2 q = vec2(along / 0.95 + 0.5 * mod(row, 2.0), vSpot.y / 0.425);
        shape = (0.45 + 0.55 * line(q.x, 0.03) * line(q.y, 0.06)) * (0.75 + 0.4 * hash(floor(q) + 3.0)) * (0.55 + 0.5 * smoothstep(0.0, 0.8, vSpot.y)); base = mix(base, vOther, 0.3 * hash(floor(q)));
      } else if (vKind > 6.5) { // the tops of walls
        vec2 q = p / 0.9; shape = (0.75 + 0.25 * line(q.x, 0.03) * line(q.y, 0.03)) * (0.8 + 0.4 * hash(floor(q)));
      }
      float who = uLeaf > -1.5 ? uLeaf : vLeaf, see = who < -0.5 ? 0.0 : texture2D(uSee, vec2((who + 0.5) / 128.0, 0.5)).r;
      vec3 tone = base * shape;
      vec3 c = tone * vec3(0.03, 0.045, 0.1) * (0.6 + 0.4 * n.y);
      if (who < -0.5) c = tone * mix(vec3(0.1, 0.12, 0.2), vec3(0.2, 0.2, 0.26), step(6.5, vKind));
      float fire = f.a * 2.6; c += tone * see * (vec3(0.17, 0.15, 0.2) + vec3(0.85, 0.5, 0.27) * fire) * (0.65 + 0.35 * n.y);
      vec3 to = uLamp - vSpot; float flat2 = length(to.xz), far = length(to), turn = atan(-to.z, -to.x) / 6.28318, lit = 0.0; vec2 back = p + n.xz * 0.06 - uLamp.xz; flat2 = length(back); turn = atan(back.y, back.x) / 6.28318;
      for (int k = -2; k <= 2; k++) lit += step(flat2 - 0.12, ray(turn + float(k) * 0.0016)); lit /= 5.0;
      if (vKind < 0.5 || vKind > 6.5) lit = mix(lit, step(flat2 - 0.7, ray(turn)), step(vKind, 0.5));
      if (vKind > 6.5) lit = 0.0;
      float wrap = clamp(dot(n, to / far) * 0.75 + 0.25, 0.0, 1.0); vec3 glint = vec3(1.0, 0.86, 0.6) * uPower * lit / (1.0 + 0.035 * far * far);
      c += tone * glint * wrap * 1.7 * see;
      vec3 eye = normalize(cameraPosition - vSpot); c += glint * see * gloss * pow(max(dot(n, normalize(eye + to / far)), 0.0), 40.0) * shape;
      float wet = f.b * exp(-max(vSpot.y - 0.3, 0.0) * 1.3); c += (tone + 0.04) * vec3(0.22, 1.25, 0.12) * wet * 0.8;
      c += vColor2 * vGlow * (who < -0.5 ? 1.0 : 0.25 + 0.75 * see);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const SLIME_VERT = `${Glow.NOISE} ${FIELD.replace('texture2D', 'textureLod').replace('));', '), 0.0);')} uniform float uTime; varying vec2 vAt; varying float vDeep;
    void main() { vec3 p = position; vDeep = field(p.xz).r; vAt = p.xz; p.y = -0.12 + 0.72 * vDeep + 0.08 * vDeep * (noise(p.xz * 0.9 + uTime * 0.6) + 0.5 * sin(p.x * 1.4 + uTime * 1.7) * sin(p.z * 1.1 - uTime)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
  const SLIME_FRAG = `${Glow.NOISE} uniform float uTime; varying vec2 vAt; varying float vDeep;
    void main() {
      if (vDeep < 0.12) discard;
      vec2 p = vAt * 0.55; vec2 w = vec2(fbm(p + uTime * 0.07), fbm(p.yx - uTime * 0.06)); float a = fbm(p * 1.3 + w * 2.6), vein = 1.0 - abs(a * 2.0 - 0.95);
      vec3 c = mix(vec3(0.012, 0.1, 0.03), vec3(0.04, 0.28, 0.06), smoothstep(0.25, 0.75, a)); c += vec3(0.5, 1.5, 0.12) * pow(max(vein, 0.0), 14.0) * 0.75;
      c += vec3(0.75, 1.5, 0.35) * smoothstep(0.55, 0.12, vDeep) * 0.8;
      vec2 out2 = max(abs(vAt - vec2(16.0, 10.0)) - vec2(15.0, 9.0), 0.0); float off = length(out2); c *= mix(0.62, 0.05, smoothstep(0.0, 6.0, off));
      gl_FragColor = vec4(c, 1.0);
    }`;
  const SHEET_VERT = 'attribute vec4 tint; varying vec4 vTint; void main() { vTint = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
  const SHEET_FRAG = 'varying vec4 vTint; void main() { gl_FragColor = vec4(vTint.rgb * vTint.a, 0.0); }';

  const HOT = light('#ff6a5c', 2.4), GOLD = light('#ffe08a', 2.2), CYAN = light('#7fe3e0', 1.6), SHUT = light('#ff5f8f', 1.8);
  // Glow.Solid, with the numbers that this demo's surfaces need on every corner.
  function finish(solid, { leaf = -1, kind = 0, other } = {}) {
    const g = solid.build(), n = g.attributes.position.count, fill = (v) => new Float32Array(n).fill(v);
    g.setAttribute('leaf', new T.BufferAttribute(solid.leaf ? new Float32Array(solid.leaf) : fill(leaf), 1)); g.setAttribute('kind', new T.BufferAttribute(solid.kind ? new Float32Array(solid.kind) : fill(kind), 1));
    g.setAttribute('other', new T.BufferAttribute(solid.other ? new Float32Array(solid.other) : new Float32Array(n * 3).fill(other ?? 0.5), 3)); return g;
  }
  function levelShape(map) {
    const s = new Glow.Solid(); s.leaf = []; s.kind = []; s.other = [];
    const mark = (leaf, kind, other) => { while (s.leaf.length < s.data.glow.length) { s.leaf.push(leaf); s.kind.push(kind); s.other.push(...other); } };
    const stone = light('#8b93b8'), tops = light('#7d86ad');
    for (const l of map.leaves) {
      const indoors = INDOORS[cellOf(l.at)], room = ROOMS[roomOf(l.at)], id = indoors ? l.id : -1;
      if (indoors) { s.middle = [l.at[0], -5, l.at[1]]; s.face(l.poly.map(([x, z]) => [x, 0, z]), light(room.a)); mark(id, 1 + room.style, light(room.b)); }
      for (const [a, b] of l.walls) { if (a[0] < WORLD[0][0] + 1 && b[0] < WORLD[0][0] + 1) continue; const m = mix2(a, b, 0.5), away2 = lineOf(a, b); s.middle = [m[0] + away2[0], TALL / 2, m[1] + away2[1]]; s.face([[a[0], -0.4, a[1]], [b[0], -0.4, b[1]], [b[0], TALL, b[1]], [a[0], TALL, a[1]]], indoors ? light(room.wall) : stone); mark(id, 6, indoors ? light(room.a) : stone); }
    }
    for (const l of map.rooms) { s.middle = [l.at[0], 0, l.at[1]]; s.face(l.poly.map(([x, z]) => [x, TALL, z]), tops); mark(-1, 7, tops); }
    return finish(s);
  }
  function stoneShape({ long, outer }) {
    const s = new Glow.Solid(), one = light(outer ? '#ffb27a' : '#ffe2a0'), two = light(outer ? '#d9774a' : '#d9a55a'), w = THICK + 0.1;
    for (let row = 0; row < 3; row++) for (let k = 0; k < 2; k++) { const off = row % 2 ? 0.16 : -0.16, x = (k ? 1 : -1) * long / 4 + off / 2, l = long / 2 + (k ? -1 : 1) * off; s.box(x, 0.3 + row * 0.62, 0, l - 0.03, 0.6, w, (row + k) % 2 ? one : two, { bevel: 0.07, glow: 0.18 }); }
    return finish(s);
  }
  function knightShape() {
    const s = new Glow.Solid(), steel = light('#dfe8f5'), blue = light('#3f7fe0'), dark = light('#28304a'), gold = light('#ffcf5a');
    for (const x of [-0.17, 0.17]) s.box(x, 0.16, 0, 0.2, 0.32, 0.26, dark, { bevel: 0.05 });
    s.turned([[0.3, 0.26], [0.36, 0.42], [0.33, 0.72], [0.2, 0.86]], 14, blue).turned([[0.37, 0.4], [0.375, 0.47]], 14, gold);
    s.box(0, 1.12, 0, 0.5, 0.48, 0.5, steel, { bevel: 0.14 }).box(0, 1.12, 0.24, 0.36, 0.07, 0.05, light('#8ff2ff'), { bevel: 0.01, glow: 2.4 }).box(0, 1.42, -0.06, 0.1, 0.24, 0.42, light('#ff5a4e'), { bevel: 0.05, glow: 0.3 });
    for (const x of [-0.4, 0.4]) s.box(x, 0.66, 0.08, 0.18, 0.18, 0.3, steel, { bevel: 0.06 });
    s.box(0, 0.58, -0.36, 0.5, 0.62, 0.05, light('#ff5a4e'), { bevel: 0.02, top: 0.75 });
    s.box(0.42, 0.62, 0.36, 0.2, 0.26, 0.2, light('#ffd98a'), { bevel: 0.05, glow: 3 }).box(0.42, 0.78, 0.36, 0.24, 0.05, 0.24, dark, { bevel: 0.02 });
    return finish(s);
  }
  function beastShape({ size, tint, horn }) {
    const s = new Glow.Solid(), skin = light(tint), pale = light(horn), z = size;
    s.turned([[0.34 * z, 0], [0.52 * z, 0.16 * z], [0.58 * z, 0.52 * z], [0.44 * z, 0.92 * z], [0.18 * z, 1.12 * z], [0, 1.15 * z]], 16, skin);
    for (const x of [-1, 1]) {
      s.move(x * 0.2 * z, 0.78 * z, 0.38 * z).turned([[0, -0.17 * z], [0.13 * z, -0.1 * z], [0.17 * z, 0], [0.12 * z, 0.1 * z], [0, 0.16 * z]], 10, light('#ffffff'), { glow: 0.5 }).move();
      s.box(x * 0.19 * z, 0.79 * z, 0.55 * z, 0.09 * z, 0.13 * z, 0.05, light('#1a1026'), { bevel: 0.02 });
      s.move(x * 0.36 * z, 0.92 * z, 0).turned([[0.13 * z, 0], [0.09 * z, 0.18 * z], [0, 0.42 * z]], 8, pale).move(); s.box(x * 0.56 * z, 0.36 * z, 0.16 * z, 0.24 * z, 0.24 * z, 0.34 * z, skin, { bevel: 0.09 * z });
    }
    s.box(0, 0.42 * z, 0.53 * z, 0.4 * z, 0.09 * z, 0.08 * z, light('#4a1426'), { bevel: 0.03 }); for (const x of [-0.11, 0.11]) s.box(x * z, 0.45 * z, 0.58 * z, 0.07 * z, 0.1 * z, 0.05, light('#fff6e0'), { bevel: 0.01, glow: 0.2 });
    return finish(s);
  }

  let stage;
  function build() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ levels: 5 }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(25, W / VIEW, 5, 120); camera.position.set(16, 45, 36); camera.lookAt(16, 0, 10.35); camera.updateMatrixWorld();
    const bytes = (w, h) => { const t = new T.DataTexture(new Uint8Array(w * h * 4), w, h); t.minFilter = t.magFilter = T.LinearFilter; return t; };
    const field = bytes(GX, GZ), see = bytes(128, 1), lamp = new T.DataTexture(new Float32Array(RAYS * 4), RAYS, 1, T.RGBAFormat, T.FloatType); see.minFilter = see.magFilter = lamp.minFilter = lamp.magFilter = T.NearestFilter;
    const shared = { uField: { value: field }, uSee: { value: see }, uRays: { value: lamp }, uLamp: { value: new T.Vector3() }, uTime: { value: 0 }, uPower: { value: 1 } };
    const surface = (leaf = -2) => new T.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG, uniforms: { ...shared, uLeaf: { value: leaf } }, side: T.DoubleSide });
    const add = (g, m) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh; };
    const level = add(new T.BufferGeometry(), surface()), stones = STONES.map((q) => { const m = add(stoneShape(q), surface(-1)); m.position.set(q.at[0], 0, q.at[1]); m.rotation.y = -q.turn; return m; });
    const knight = add(knightShape(), surface()), beasts = BEASTS.map((b) => add(beastShape(b), surface()));
    const plane = new T.PlaneGeometry(GX / PER, GZ / PER, GX / 2, GZ / 2), at = plane.attributes.position; for (let k = 0; k < at.count; k++) at.setXYZ(k, at.getX(k) + (WORLD[0][0] + WORLD[1][0]) / 2, 0, (WORLD[0][1] + WORLD[2][1]) / 2 - at.getY(k));
    add(plane, new T.ShaderMaterial({ vertexShader: SLIME_VERT, fragmentShader: SLIME_FRAG, uniforms: shared, side: T.DoubleSide }));
    const MAX = 900, sheet = new T.BufferGeometry(); sheet.setAttribute('position', new T.BufferAttribute(new Float32Array(MAX * 3), 3)); sheet.setAttribute('tint', new T.BufferAttribute(new Float32Array(MAX * 4), 4));
    const sheets = add(sheet, new T.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide })); sheets.renderOrder = 8;
    const lines = Glow.lines(900, W, VIEW), dots = Glow.sprites(400); scene.add(lines, dots);
    const project = (x, y, z) => { const q = GL.toScreen([x, y, z], camera, 0, 0, W, VIEW); return q || [-99, -99]; };
    return (stage = { view, scene, camera, field, see, lamp, shared, level, stones, knight, beasts, sheet, lines, dots, project });
  }
  // The place on the floor under a point of the canvas.
  function under(x, y) { const v = new T.Vector3(x / W * 2 - 1, 1 - y / VIEW * 2, 0.5).unproject(stage.camera), p = stage.camera.position, t = p.y / (p.y - v.y); return [p.x + (v.x - p.x) * t, p.z + (v.z - p.z) * t]; }

  // ---------------------------------------------------------------- the build, step by step
  const RISE = { cut: 1.2, flood: 0.9, look: 3.4 }, FLOW = 6;
  function rebuild(S) {
    const map = (S.map = compile(S.open)), solid = new Uint8Array(CELLS); for (const b of [...SOLID, ...STONES.filter((_, k) => !S.open.has(k)).map((q) => q.poly)]) stamp(b, solid, 1);
    const free = solid.map((v) => 1 - v), walls = []; S.wallCells = []; S.outdoors = []; for (let k = 0; k < CELLS; k++) if (solid[k]) S.wallCells.push(k); else if (!INDOORS[k]) S.outdoors.push(k);
    S.solid = solid; S.clear = spread(S.wallCells, new Uint8Array(CELLS).fill(1)); S.far = spread(S.outdoors, free); S.edge = 0; S.floor = S.clear.map((v, k) => (INDOORS[k] && v > 0.55 ? 1 : 0));
    for (const l of map.leaves) walls.push(...l.walls); S.walls = walls;
    S.fire = new Float32Array(CELLS); const out = new Float32Array(RAYS);
    for (const t of TORCHES) { rays(t, walls, out); for (let z = -36; z <= 36; z++) for (let x = -36; x <= 36; x++) { const k = cellOf(t) + z * GX + x; if (k < 0 || k >= CELLS || !INDOORS[k]) continue; const [px, pz] = placeOf(k), dx = px - t[0], dz = pz - t[1], d = Math.hypot(dx, dz); if (d < 9 && d < reach(out, dx, dz) + 0.35) S.fire[k] += Math.max(0, 1 - d / 9) / (1 + d * d * 0.2); } }
    const people = [{ at: [S.x, S.z], name: 'the knight' }, ...BEASTS].map((b) => ({ ...b, far: S.far[cellOf(b.at)], leaf: leafAt(map, b.at) })).filter((b) => b.leaf?.wet).sort((a, b) => a.far - b.far);
    S.caught = people[0] || null; S.trail = null;
    if (S.caught) { const path = [S.caught.at]; for (let p = S.caught.leaf.via; p; p = p.from.via) path.push(mix2(...p.seg, 0.5)); const out = path.findIndex((p) => !INDOORS[cellOf(p)]); if (out > 0) { const a = path[out - 1], b = path[out], l = Math.hypot(b[0] - a[0], b[1] - a[1]); path.splice(out, FAR, mix2(a, b, Math.min(1, 2.4 / l))); } S.trail = path; }
    S.work = null; S.steps = null; S.phase = 'cut'; S.t = 0; S.fresh = true; S.damp = true; S.goal = null; S.bytes = null;
  }
  function openStone(S, k, open) {
    if (S.closing.has(k) ? !open : S.open.has(k) === open) return;
    if (!open) { S.closing.add(k); return; } if (S.closing.delete(k)) return; S.open.add(k); rebuild(S);
  }
  const leafOf = (S) => leafAt(S.map, [S.x, S.z]);
  function beginLook(S, fast) {
    const work = (S.work = startLook(S.map)), here = leafOf(S); S.order = work.order.map((p) => p.from.row); S.fast = fast;
    while (lookNext(work, fast)); S.finished = []; S.order.forEach((row, k) => { S.finished[row] = k + 1; });
    S.steps = []; if (here && !here.wet) { const known = new Set([here.id]); for (const p of here.portals) { const steps = [{ source: p.seg, target: p.seg, leaf: p.to }]; look(work, p, steps); S.steps.push(...steps.filter((q) => q.shut || !known.has(q.leaf.id) ? (q.shut || known.add(q.leaf.id), true) : false)); } }
    S.raw = S.packed = 0; for (const row of work.rows) { const { bytes, out } = pack(row, work.inside.length); S.raw += bytes.length; S.packed += out.length; }
  }
  // Which leaves can be seen from one exact place. The list has these and more.
  function seenFrom(leaf, eye) {
    const seen = new Set([leaf]);
    (function walk(l, a, b, came, deep) {
      for (const p of l.portals) {
        if (p.to === came || deep > 40 || side(p.line, eye) > -1e-4) continue; let seg = p.seg; if (a) { seg = front(a, seg); seg = seg && front(b, seg); } if (!seg) continue;
        const m = mix2(...seg, 0.5), u = lineOf(eye, seg[0]), v = lineOf(eye, seg[1]); seen.add(p.to); walk(p.to, side(u, m) > 0 ? u : u.map((q) => -q), side(v, m) > 0 ? v : v.map((q) => -q), l, deep + 1);
      }
    })(leaf, null, null, null, 0);
    return seen;
  }

  // The slime rises where the flood has come, and sinks where it can no longer reach.
  function flow(S, dt) {
    S.edge = S.caught ? S.edge + (S.phase === 'leak' ? 2.6 : FLOW) * dt : 0; let moved = S.damp; S.damp = false;
    const { wet, far, solid } = S; for (let k = 0; k < CELLS; k++) { if (solid[k]) continue; const goal = far[k] <= 0 ? 1 : far[k] < S.edge ? Math.min(0.9, (S.edge - far[k]) * 0.8) : 0, d = goal - wet[k]; if (Math.abs(d) > 0.004) { wet[k] += d * Math.min(1, dt * (d > 0 ? 6 : 2.2)); moved = true; } else wet[k] = goal; }
    if (!moved) return; S.soaked = true;
    for (const k of S.wallCells) { let top = 0; for (const [d] of STEPS) if (k + d >= 0 && k + d < CELLS && !solid[k + d]) top = Math.max(top, wet[k + d]); wet[k] = top; }
    let from = S.wet, to = S.soft; for (const [step, n, lines, jump] of [[1, GX, GZ, GX], [GX, GZ, GX, 1]]) { for (let l = 0; l < lines; l++) { let sum = 0; const at = (i) => l * jump + clamp(i, 0, n - 1) * step; for (let i = -4; i <= 4; i++) sum += from[at(i)]; for (let i = 0; i < n; i++) { to[at(i)] = sum / 9; sum += from[at(i + 5)] - from[at(i - 4)]; } } from = S.soft; to = S.softer; }
  }
  function walkTo(S, goal, speed, dt) {
    const free = S.floor; let cell = cellOf(goal);
    if (!free[cell]) { let best = FAR; for (let k = 0; k < CELLS; k++) if (free[k]) { const [x, z] = placeOf(k), d = (x - goal[0]) ** 2 + (z - goal[1]) ** 2; if (d < best) { best = d; cell = k; } } goal = placeOf(cell); }
    if (S.goal !== cell) { S.goal = cell; S.path = spread([cell], free); }
    let left = speed * dt; while (left > 0) {
      const here = cellOf([S.x, S.z]); let next = here, low = S.path[here]; if (low <= 0.01) next = null; else for (let hop = 0; hop < 3; hop++) for (const [d] of STEPS) if (S.path[next + d] < low) { low = S.path[next + d]; next += d; break; }
      const to = next == null ? goal : placeOf(next), dx = to[0] - S.x, dz = to[1] - S.z, d = Math.hypot(dx, dz); if (d < 0.02 || (next === here)) return next == null;
      const go = Math.min(left, d); S.x += dx / d * go; S.z += dz / d * go; left -= go; S.stride += go; S.way = Math.atan2(dx, dz); if (next == null && go === d) return true;
    }
    return false;
  }

  // Nobody plays: the knight walks, a stone in the hull gives way, and later one inside.
  const TOUR = [['go', 5.6, 9.6], ['go', 9, 4.9], ['go', 14, 4.4], ['go', 7, 4.6], ['go', 3.4, 9.6], ['stone', 2, 1], ['wait', 7.6], ['stone', 2, 0], ['built'], ['go', 14, 4.4], ['go', 16, 13.6], ['go', 12, 10.4], ['stone', 7, 1], ['built'], ['wait', 1], ['go', 20.6, 9.6], ['go', 25, 9], ['go', 24.4, 4.6], ['stone', 7, 0], ['built'], ['go', 16, 4.2], ['go', 7, 4.6], ['stone', 5, 1], ['built'], ['wait', 1.2], ['go', 13, 9], ['stone', 5, 0], ['built']];
  function direct(S, dt) {
    const [what, a, b] = TOUR[S.stop % TOUR.length]; let done = false; if (S.phase !== 'leak' && S.phase !== 'done' && what !== 'built') return; S.rest += dt;
    if (what === 'go') done = walkTo(S, [a, b], 4.4, dt); else if (what === 'wait') done = S.phase !== 'cut' && S.rest > a; else if (what === 'stone') { openStone(S, a, Boolean(b)); done = true; } else done = S.phase === 'done' && !S.closing.size && S.rest > 0.4;
    if (done) { S.stop++; S.rest = 0; }
  }

  const spotOf = (k, open) => { const { at } = STONES[k]; return stage.project(at[0], open ? 0.5 : TALL + 0.35, at[1]); };

  // ---------------------------------------------------------------- drawing
  function render(ctx, S, P) {
    const s = build(); if (!s) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const { map, clock: t } = S, { lines, dots } = s;
    if (s.owner !== S || S.fresh) { S.fresh = false; s.owner = S; S.soaked = true; s.level.geometry.dispose(); s.level.geometry = levelShape(map); }
    if (S.soaked) { S.soaked = false; const d = s.field.image.data; for (let k = 0; k < CELLS; k++) { d[k * 4] = S.wet[k] * 255; d[k * 4 + 1] = Math.min(1, S.clear[k] / 1.5) * 255; d[k * 4 + 2] = S.softer[k] * 255; d[k * 4 + 3] = Math.min(1, S.fire[k]) * 255; } s.field.needsUpdate = true; }
    for (let k = 0; k < 128; k++) s.see.image.data[k * 4] = clamp(S.see[k], 0, 1) * 255; s.see.needsUpdate = true;
    const here = leafOf(S), hand = [S.x + Math.cos(S.turn) * 0.42 + Math.sin(S.turn) * 0.36, S.z - Math.sin(S.turn) * 0.42 + Math.cos(S.turn) * 0.36], from = leafAt(map, hand) && S.clear[cellOf(hand)] > 0.2 ? hand : [S.x, S.z];
    rays(from, S.walls, S.reach); for (let k = 0; k < RAYS; k++) s.lamp.image.data[k * 4] = S.reach[k]; s.lamp.needsUpdate = true;
    s.shared.uLamp.value.set(from[0], 1.15, from[1]); s.shared.uTime.value = t; s.shared.uPower.value = 1.25 + 0.1 * U.noise1(t * 6, 3);
    s.stones.forEach((m, k) => { m.position.y = -(TALL + 0.35) * ease(S.sunk[k]); m.visible = S.sunk[k] < 0.99; });
    const float = (x, z) => S.wet[cellOf([x, z])] * 0.45, step = Math.abs(Math.sin(S.stride * 3.4)) * 0.12;
    s.knight.position.set(S.x, float(S.x, S.z) + step, S.z); s.knight.rotation.y = S.turn; s.knight.scale.setScalar(1.5); s.knight.material.uniforms.uLeaf.value = here && INDOORS[cellOf(here.at)] ? here.id : -1;
    BEASTS.forEach((b, k) => { const m = s.beasts[k], up = float(...b.at), l = leafAt(map, b.at), breathe = 1 + 0.03 * Math.sin(t * 2.2 + k); m.position.set(b.at[0], up + (up > 0.1 ? Math.sin(t * 4 + k) * 0.07 : 0), b.at[1]); m.scale.set(1.35 / breathe, 1.35 * breathe, 1.35 / breathe); m.rotation.set(up > 0.1 ? Math.sin(t * 3.1 + k) * 0.12 : 0, Math.sin(t * 0.5 + k * 2) * 0.5, up > 0.1 ? Math.sin(t * 2.6) * 0.16 : 0); m.material.uniforms.uLeaf.value = l ? l.id : -1; });

    lines.begin(); dots.begin();
    for (const [k, p] of TORCHES.entries()) { const l = leafAt(map, p), on = l ? S.see[l.id] : 0, f = 0.85 + 0.25 * U.noise1(t * 7, k), up = 1.25; dots.put(p[0], up + 0.1, p[1], 0.17 * f, light('#ffc256', 2.6), 0.15 + 0.85 * on, DOT.glow, { tall: 1.8 }); dots.put(p[0], up, p[1], 0.95 * f, light('#ff8a3a', 0.8), 0.45 * on); }
    dots.put(from[0], 0.95, from[1], 1.5, light('#ffd38a', 0.9), 0.55);
    for (let k = 0; k < 46; k++) { const life = (t * (0.35 + 0.3 * U.hash(k, 1)) + U.hash(k, 2)) % 1, n = Math.floor(t * (0.35 + 0.3 * U.hash(k, 1)) + U.hash(k, 2)), x = lerp(-3, 35, U.hash(k, n, 3)), z = lerp(-3, 23, U.hash(k, n, 4)), c = cellOf([x, z]); if (S.solid[c] || S.wet[c] < 0.6) continue; dots.put(x, 0.62, z, 0.08 + 0.16 * life, light('#c8ff7a', 0.9), life < 0.85 ? 0.55 : (1 - life) * 3.6, DOT.ring); }
    // the leaves: cut lines first, then their outlines
    const cutting = S.phase === 'cut' ? S.t / RISE.cut : 1, shown = P.leaves ? 0.5 : S.phase === 'cut' ? ease(cutting * 1.5 - 0.4) * 0.8 : S.phase === 'flood' ? 0.8 * (1 - ease(S.t / RISE.flood)) : 0;
    if (S.phase === 'cut') map.cuts.forEach(({ a, b }, k) => { const u = clamp((cutting * 1.25 - k / map.cuts.length) * 5, 0, 1); if (u > 0) lines.put([a[0], TALL + 0.1, a[1]], [...mix2(a, b, ease(u)), 0].slice(0, 1).concat(TALL + 0.1, mix2(a, b, ease(u))[1]), 2, CYAN, 0.75 * (1 - ease((cutting - 0.6) * 2.5))); });
    if (shown > 0) for (const l of map.leaves) if (INDOORS[cellOf(l.at)]) for (const p of l.portals) if (p.to.id > l.id) lines.put([p.seg[0][0], 0.08, p.seg[0][1]], [p.seg[1][0], 0.08, p.seg[1][1]], 1.6, CYAN, shown);
    if (here && S.phase !== 'leak' && S.phase !== 'cut') here.poly.forEach((a, k) => { const b = here.poly[(k + 1) % here.poly.length]; lines.put([a[0], 0.1, a[1]], [b[0], 0.1, b[1]], 3, GOLD, 0.75); });

    // looking from opening to opening
    const place = s.sheet.attributes.position.array, tint = s.sheet.attributes.tint.array; let n = 0;
    if (S.phase === 'look' && S.steps) {
      const now = S.t / RISE.look * (S.steps.length + 4);
      S.steps.forEach(({ source, target, shut }, k) => {
        const age = now - k; if (age < 0 || age > 9) return; const a = Math.exp(-age * (shut ? 1.2 : 0.42)), color = shut ? SHUT : GOLD, y = 0.3; let [c, d] = target; const m = lineOf(mix2(...source, 0.5), mix2(c, d, 0.5));
        if (source !== target && side(m, source[0]) * side(m, c) < 0) [c, d] = [d, c];
        if (!shut && source !== target) for (const [p, near] of [[source[0], 1], [source[1], 1], [d, 0], [source[0], 1], [d, 0], [c, 0]]) { place.set([p[0], y, p[1]], n * 3); tint.set([color[0], color[1], color[2], a * (near ? 0.12 : 0.34)], n * 4); n++; }
        lines.put([target[0][0], y + 0.05, target[0][1]], [target[1][0], y + 0.05, target[1][1]], shut ? 4 : 5, color, a);
        if (!shut) { lines.put([source[0][0], y, source[0][1]], [c[0], y, c[1]], 1.6, color, a * 0.8); lines.put([source[1][0], y, source[1][1]], [d[0], y, d[1]], 1.6, color, a * 0.8); }
      });
    }
    s.sheet.setDrawRange(0, n); s.sheet.attributes.position.needsUpdate = s.sheet.attributes.tint.needsUpdate = true;
    // the trail from whoever was reached back to the hole
    if (S.phase === 'leak' && S.trail) {
      const y = TALL + 0.3, long = []; let total = 0; S.trail.forEach((p, k) => { if (k) total += Math.hypot(p[0] - S.trail[k - 1][0], p[1] - S.trail[k - 1][1]); long.push(total); });
      const at = (d) => { let k = 1; while (k < long.length - 1 && long[k] < d) k++; return mix2(S.trail[k - 1], S.trail[k], clamp((d - long[k - 1]) / (long[k] - long[k - 1] || 1), 0, 1)); }, drawn = Math.min(total, S.t * 11);
      for (let d = 0; d < drawn; d += 0.62) { const p = at(d), beat = Math.max(0, 1 - Math.abs(((d - t * 7) % 7 + 7) % 7 - 1)); dots.put(p[0], y, p[1], 0.15 + 0.08 * beat, HOT, 0.95, DOT.disc, { solid: 1 }); dots.put(p[0], y, p[1], 0.5, HOT, 0.22 + 0.4 * beat); }
    }
    lines.end(); dots.end();
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.42, expose: 1.05, time: t });

    const mine = S.mine; STONES.forEach((q, k) => { const open = S.open.has(k) && !S.closing.has(k), [x, y] = spotOf(k, open), hot = S.hover === k, r = hot ? 13 : 10.5; ctx.globalAlpha = mine || hot ? 1 : 0.8; U.circle(ctx, x, y, r, hot ? C.ink : C.bg + 'd8'); ctx.strokeStyle = hot ? C.bg : open ? C.bad : C.yellow; ctx.lineWidth = 2.6; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); const d = open ? -1 : 1; ctx.moveTo(x - 4.5, y - 2 * d); ctx.lineTo(x, y + 2.8 * d); ctx.lineTo(x + 4.5, y - 2 * d); ctx.stroke(); ctx.lineWidth = 1; ctx.lineCap = 'butt'; ctx.globalAlpha = 1; });
  }

  function panel(ctx, S) {
    const top = VIEW, n = S.work?.inside.length || 0, order = ['cut', 'flood', 'look', 'done'], now = S.phase === 'leak' ? 1 : order.indexOf(S.phase), leak = S.phase === 'leak', sealed = now > 1;
    ctx.fillStyle = C.bg; ctx.fillRect(0, top, W, PANEL);
    const inside = S.map.leaves.filter((l) => INDOORS[cellOf(l.at)]).length, facts = [`${inside} leaves`, leak ? 'leak' : sealed ? 'sealed' : S.caught && now === 1 ? 'coming in' : '', sealed ? `${S.work.order.length / 2} openings` : '', S.phase === 'done' ? `${S.packed} bytes` : ''], names = ['Cut', 'Flood', 'Look', 'List'];
    names.forEach((name, k) => { const x = 8 + k * 127, on = k === now, done = k < now, color = leak && k === 1 ? C.bad : on ? C.yellow : done ? C.good : C.line; ctx.fillStyle = on || done ? C.bg2 : C.bg; ctx.beginPath(); ctx.roundRect(x, top + 8, 121, 42, 9); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1; U.text(ctx, name, x + 11, top + (facts[k] ? 26 : 34), on || done ? C.ink : C.mute, 15); if (facts[k]) U.text(ctx, facts[k], x + 11, top + 43, leak && k === 1 ? C.bad : C.mute, 13); });
    const here = leafOf(S), row = sealed && here ? S.work.rows[here.row] : null, ready = row && (S.phase === 'done' || S.t / RISE.look * S.order.length > S.finished[here.row]);
    if (!row) U.text(ctx, leak ? 'No list can be made. The game draws every leaf.' : 'The list of what this leaf might see comes last.', 12, top + 82, leak ? C.bad : C.mute, 15);
    else {
      const { bytes } = pack(row, n), size = 7, gap = 9, x0 = 12, wide = size * 8 + gap; let count = 0; for (let k = 0; k < n; k++) count += has(row, k);
      for (let k = 0; k < n; k++) { const x = x0 + Math.floor(k / 8) * wide + (k % 8) * size, on = has(row, k) && (ready || S.see[S.work.inside[k].id] > 0.6); ctx.fillStyle = k === here.row ? C.ink : on ? C.yellow : C.line; ctx.fillRect(x, top + 80, size - 1.5, 12); }
      if (ready) { for (let k = 0; k < bytes.length; k++) { const x = x0 + k * wide; if (bytes[k]) { U.text(ctx, String(bytes[k]), x, top + 111, C.ink, 14, 'left', U.MONO); continue; } let run = 1; while (bytes[k + run] === 0) run++; ctx.fillStyle = C.info + '30'; ctx.fillRect(x - 3, top + 96, wide * run - 3, 20); U.text(ctx, `0 ${run}`, x, top + 111, C.info, 14, 'left', U.MONO); k += run - 1; } }
      U.text(ctx, S.phase === 'done' ? `This leaf might see ${count} of ${n}. The knight sees ${Math.min(count, seenFrom(here, [S.x, S.z]).size)}.` : 'Looking through one opening after another', 12, top + 71, C.ink, 14.5);
    }
    // the whole table, one row for each leaf
    const box = 110, x = W - box - 8, y = top + 8, cell = n ? Math.floor(box / n * 2) / 2 : 0, off = (box - cell * n) / 2; ctx.fillStyle = C.bg2; ctx.fillRect(x, y, box, box);
    if (sealed) for (let r = 0; r < n; r++) { if (S.phase !== 'done' && S.t / RISE.look * S.order.length <= S.finished[r]) continue; const mine = r === here?.row; for (let k = 0; k < n; k++) if (has(S.work.rows[r], k)) { ctx.fillStyle = mine ? C.yellow : C.teal + (S.phase === 'done' ? '88' : 'cc'); ctx.fillRect(x + off + k * cell, y + off + r * cell, cell - 0.4, cell - 0.4); } }
    else U.text(ctx, 'no table', x + box / 2, y + box / 2 + 5, leak ? C.bad : C.mute, 13, 'center');
  }

  define('quake-pvs-build', {
    h: H, fidelity: 'playable',
    modelNote: 'Both tools run here for real, on a flat plan with walls of one height, while Quake\'s work on 3D brushes. Finding the leaves, the flood, the walk through openings, its narrowing lines and the squeezed rows follow the released source. The picture replays the look slowly: this plan takes your browser a few milliseconds. The slime also runs on after the first person is reached, where the tool stops. A list this short does not shrink, because its rows hold few whole bytes of zeros.',
    play: { controls: 'tap a stone, drag the knight', tap: 'Tap' },
    hint: 'Tap one of the round marks to sink or raise a stone. A hole in the outer wall lets the slime in. That is the flood of qbsp: when it reaches somebody, the build stops, and a trail leads from there back to the hole. Close the hole, and vis looks from opening to opening. Lit floors are on the list of the leaf the knight stands in, and the lantern shows what can be seen from that one spot. Dark floors are not drawn. Then open a stone inside and watch the list grow. Keys: the arrows move the knight, 1 to 9 move the stones.',
    params: [{ k: 'fast', label: 'Fast build: rough pass only', type: 'bool', v: false }, { k: 'leaves', label: 'Show the leaves', type: 'bool', v: false }],
    init() {
      const S = { clock: 0, open: new Set(), closing: new Set(), sunk: STONES.map(() => 0), x: 4.6, z: 9.6, turn: 1, way: 1, stride: 0, wet: new Float32Array(CELLS), soft: new Float32Array(CELLS), softer: new Float32Array(CELLS), see: new Float32Array(128), reach: new Float32Array(RAYS), stop: 0, rest: 0, mine: false, drag: false, hover: -1 };
      rebuild(S); for (const k of S.outdoors) S.wet[k] = 1; return S;
    },
    update(S, dt, P, I) {
      S.clock += dt; S.t += dt; const m = I.mouse;
      if (S.mine && I.auto) { S.stop = 0; S.rest = 0; for (const k of S.open) openStone(S, k, false); } S.mine = !I.auto; S.hover = -1;
      if (stage && m.inside && m.y < VIEW && !S.drag) { let best = 30; STONES.forEach((_, k) => { const [x, y] = spotOf(k, S.open.has(k)), d = Math.hypot(m.x - x, m.y - y); if (d < best) { best = d; S.hover = k; } }); }
      if (S.mine) {
        I.pinned = true; if (m.clicked && m.y < VIEW) { if (S.hover >= 0) openStone(S, S.hover, S.closing.has(S.hover) || !S.open.has(S.hover)); else S.drag = true; } if (!m.down) S.drag = false;
        STONES.forEach((_, k) => { if (I.pressed.has(`Digit${k + 1}`)) openStone(S, k, S.closing.has(k) || !S.open.has(k)); });
        const dx = I.keys.has('ArrowRight') - I.keys.has('ArrowLeft'), dz = I.keys.has('ArrowDown') - I.keys.has('ArrowUp'); if (S.drag && stage) S.aim = under(m.x, m.y); if (dx || dz) { S.aim = null; walkTo(S, [S.x + dx * 0.9, S.z + dz * 0.9], 6, dt); } else if (S.aim && walkTo(S, S.aim, 8, dt)) S.aim = null;
      } else { S.aim = null; direct(S, dt); }
      S.turn += (((S.way - S.turn + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * (1 - Math.exp(-10 * dt));
      for (let k = 0; k < STONES.length; k++) { const down = S.open.has(k) && !S.closing.has(k); S.sunk[k] = clamp(S.sunk[k] + (down ? 1.6 : -1.9) * dt, 0, 1); if (S.closing.has(k) && S.sunk[k] === 0) { S.closing.delete(k); S.open.delete(k); rebuild(S); } }
      flow(S, dt);
      if (S.phase === 'cut' && S.t > RISE.cut) { S.phase = 'flood'; S.t = 0; }
      if (S.phase === 'flood') { if (S.caught) { if (S.edge >= S.caught.far) { S.phase = 'leak'; S.t = 0; } } else if (S.t > RISE.flood) { beginLook(S, P.fast); S.phase = 'look'; S.t = 0; } }
      if (S.phase === 'look' && S.t > RISE.look) { S.phase = 'done'; S.t = 0; }
      if (S.phase === 'done' && S.fast !== P.fast) { beginLook(S, P.fast); S.phase = 'look'; S.t = 0; }
      const here = leafOf(S), row = S.work && here && !here.wet ? S.work.rows[here.row] : null, seen = new Set([here?.id]); if (S.phase === 'look') { const now = S.t / RISE.look * (S.steps.length + 4); S.steps.forEach((q, k) => { if (k < now && !q.shut) seen.add(q.leaf.id); }); }
      for (const l of S.map.leaves) { const goal = S.phase === 'leak' ? 0.75 : S.phase === 'look' ? (seen.has(l.id) || (S.fast && S.t > RISE.look * 0.8 && row && has(row, l.row)) ? 1 : 0) : S.phase === 'done' ? (row && has(row, l.row) ? 1 : 0) : 0.3; S.see[l.id] = toward(S.see[l.id], goal, 9, dt); }
    },
    draw(ctx, S, P) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S, P); panel(ctx, S);
      const { phase } = S, inner = [...S.open].some((k) => !STONES[k].outer), say = phase === 'leak' ? `Leak. The slime reached ${S.caught.name}.` : phase === 'cut' ? 'qbsp cuts the plan into leaves' : phase === 'flood' ? (S.caught ? 'The flood comes in through a hole' : 'The flood from outside finds no way in') : phase === 'look' ? 'vis looks through every opening' : S.fast ? 'Fast build. Rough lists, never too short.' : 'Lit floors are on the list. Dark ones are not drawn.';
      pill(ctx, 12, 12, say, { size: 17, color: phase === 'leak' ? C.bad : phase === 'done' ? C.good : C.yellow });
      U.captions = [{ color: C.ink, caption: phase === 'leak' ? 'The build stops here. The trail runs from whoever was reached to the hole. Until it is closed there is no list, and the game draws everything.' : phase === 'cut' || phase === 'flood' ? 'A wall moved, so the lists are out of date and both tools have to run again.' : phase === 'look' ? 'Each gold fan runs from one opening to what is left of a later one. A pink bar is an opening that nothing can be seen through.' : inner ? 'With a stone gone inside, views run through several rooms, and the lists get longer.' : 'The list holds for the whole leaf, so it has more on it than the lantern can show from one spot.' }];
    },
  });
})();
