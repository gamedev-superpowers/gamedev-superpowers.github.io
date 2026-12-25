// A small rigid body engine for boxes, shared by the engine history demos. Finding contacts and answering them are two
// separate parts, so that a demo can switch either one off. Contacts: separating axes, then the overlap of the two faces.
// Answers: impulses at every contact, repeated, starting from those of the step before.
(() => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const MARGIN = 0.02, SLOP = 0.006;

  // columns of the rotation, one axis after the other
  function axes(q) {
    const [x, y, z, w] = q;
    return [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];
  }
  const spin = (body, v) => { // world inverse inertia times v
    const A = body.axes, i = body.invI, a = dot(A[0], v) * i[0], b = dot(A[1], v) * i[1], c = dot(A[2], v) * i[2];
    return [A[0][0] * a + A[1][0] * b + A[2][0] * c, A[0][1] * a + A[1][1] * b + A[2][1] * c, A[0][2] * a + A[1][2] * b + A[2][2] * c];
  };
  const speedAt = (b, r) => [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
  function push(b, r, n, j, side) {
    if (!b.im) return;
    const k = j * side * b.im, t = spin(b, cross(r, n)), s = j * side;
    b.v[0] += n[0] * k; b.v[1] += n[1] * k; b.v[2] += n[2] * k; b.w[0] += t[0] * s; b.w[1] += t[1] * s; b.w[2] += t[2] * s;
  }

  // Contact between two boxes: a normal from a to b and up to eight points with their gap (negative when they overlap).
  function touch(a, b) {
    const d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], reach = a.radius + b.radius + MARGIN; if (dot(d, d) > reach * reach) return null;
    const A = a.axes, B = b.axes, ha = a.half, hb = b.half;
    let fa = -1e9, ia = 0, fb = -1e9, ib = 0, fe = -1e9, edge = null;
    for (let i = 0; i < 3; i++) {
      const s = Math.abs(dot(d, A[i])) - ha[i] - hb[0] * Math.abs(dot(A[i], B[0])) - hb[1] * Math.abs(dot(A[i], B[1])) - hb[2] * Math.abs(dot(A[i], B[2]));
      if (s > MARGIN) return null; if (s > fa) { fa = s; ia = i; }
    }
    for (let i = 0; i < 3; i++) {
      const s = Math.abs(dot(d, B[i])) - hb[i] - ha[0] * Math.abs(dot(B[i], A[0])) - ha[1] * Math.abs(dot(B[i], A[1])) - ha[2] * Math.abs(dot(B[i], A[2]));
      if (s > MARGIN) return null; if (s > fb) { fb = s; ib = i; }
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const n = cross(A[i], B[j]), l = Math.hypot(...n); if (l < 0.05) continue; n[0] /= l; n[1] /= l; n[2] /= l;
      let s = Math.abs(dot(d, n)); for (let k = 0; k < 3; k++) s -= ha[k] * Math.abs(dot(A[k], n)) + hb[k] * Math.abs(dot(B[k], n));
      if (s > MARGIN) return null; if (s > fe) { fe = s; edge = [i, j, n]; }
    }
    const face = Math.max(fa, fb);
    if (edge && fe * 0.95 > face + 0.01) {
      const [i, j, n] = edge; if (dot(n, d) < 0) { n[0] *= -1; n[1] *= -1; n[2] *= -1; }
      const pa = [...a.p], pb = [...b.p];
      for (let k = 0; k < 3; k++) { if (k !== i) { const s = Math.sign(dot(A[k], n)) * ha[k]; for (let c = 0; c < 3; c++) pa[c] += A[k][c] * s; } if (k !== j) { const s = Math.sign(dot(B[k], n)) * hb[k]; for (let c = 0; c < 3; c++) pb[c] -= B[k][c] * s; } }
      const u = A[i], v = B[j], r = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], uv = dot(u, v), q = 1 - uv * uv, s = clamp((dot(r, u) - uv * dot(r, v)) / q, -ha[i], ha[i]), t = clamp((uv * dot(r, u) - dot(r, v)) / q, -hb[j], hb[j]);
      return { n, points: [{ p: [0, 1, 2].map((c) => (pa[c] + u[c] * s + pb[c] + v[c] * t) / 2), gap: fe }] };
    }
    const own = fb * 0.95 > fa + 0.004, ref = own ? b : a, other = own ? a : b, R = ref.axes, O = other.axes, i = own ? ib : ia, sign = (own ? -1 : 1) * dot(d, R[i]) < 0 ? -1 : 1, n = R[i].map((x) => x * sign);
    let k = 0, best = 0; for (let c = 0; c < 3; c++) { const x = dot(n, O[c]); if (Math.abs(x) > Math.abs(best)) { best = x; k = c; } }
    const u = (k + 1) % 3, v = (k + 2) % 3, s = best > 0 ? -1 : 1, at = [0, 1, 2].map((c) => other.p[c] + O[k][c] * other.half[k] * s);
    let shape = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => [0, 1, 2].map((c) => at[c] + O[u][c] * other.half[u] * x + O[v][c] * other.half[v] * y));
    for (const g of [(i + 1) % 3, (i + 2) % 3]) for (const side of [1, -1]) {
      const m = R[g], edgeAt = dot(ref.p, m) * side + ref.half[g], next = [];
      for (let e = 0; e < shape.length; e++) {
        const p = shape[e], q = shape[(e + 1) % shape.length], dp = dot(p, m) * side - edgeAt, dq = dot(q, m) * side - edgeAt;
        if (dp <= 0) next.push(p); if (dp * dq < 0) { const f = dp / (dp - dq); next.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]); }
      }
      shape = next; if (!shape.length) return null;
    }
    const plane = dot(ref.p, n) + ref.half[i], points = [];
    for (const p of shape) { const gap = dot(p, n) - plane; if (gap <= MARGIN) points.push({ p: [0, 1, 2].map((c) => p[c] - n[c] * gap * 0.5), gap }); }
    return points.length ? { n: own ? n.map((x) => -x) : n, points } : null;
  }

  class World {
    // mix: how the friction of two bodies becomes the friction between them.
    // rounds: how often the contacts are gone over in a step. stiff: how fast an overlap is pushed apart.
    constructor({ gravity = -9.8, rounds = 10, steps = 2, stiff = 0.2, grip = 1, bounce = 1, calm = 0.02, mix = (a, b) => Math.sqrt(a * b) } = {}) { Object.assign(this, { gravity, rounds, steps, stiff, grip, bounce, calm, mix, bodies: [], old: new Map(), touches: [], hits: [], next: 1, took: [0, 0] }); }
    // mass 0 is something that nothing can push: a floor, or a body that the game moves by its speed.
    add({ p = [0, 0, 0], q = [0, 0, 0, 1], half, mass = 0, friction = 0.6, restitution = 0, ghost = false, ...more }) {
      const [x, y, z] = half.map((h) => h * h * 4), im = mass ? 1 / mass : 0, k = 12 * im;
      const body = { id: this.next++, p: [...p], q: [...q], v: [0, 0, 0], w: [0, 0, 0], half: [...half], mass, im, invI: [k / (y + z), k / (x + z), k / (x + y)], friction, restitution, ghost, radius: Math.hypot(...half), axes: axes(q), still: 0, ...more };
      this.bodies.push(body); return body;
    }
    remove(body) { this.bodies = this.bodies.filter((b) => b !== body); }
    wake(body) { body.still = 0; }
    // collide false: nothing is found. answer false: contacts are found and reported, and nothing moves by itself.
    step(dt, { collide = true, answer = true } = {}) {
      this.hits.length = 0; const h = dt / this.steps; for (let k = 0; k < this.steps; k++) this.part(h, collide, answer);
    }
    // took: milliseconds spent on finding and on answering, added up until somebody sets them back
    part(h, collide, answer) {
      const { bodies } = this, t0 = performance.now(); let t1 = t0;
      if (answer) for (const b of bodies) if (b.im && b.still < 0.5) { b.v[1] += this.gravity * h; const f = 1 - 0.25 * h, g = 1 - 1.2 * h; for (let c = 0; c < 3; c++) { b.v[c] *= f; b.w[c] *= g; } }
      const found = [], was = this.old; this.old = new Map();
      if (collide) for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j]; if ((!a.im && !b.im) || a.ghost || b.ghost) continue;
        const rest = (x) => !x.im ? dot(x.v, x.v) + dot(x.w, x.w) < 1e-6 : x.still >= 0.5; const key = a.id * 4096 + b.id;
        if (rest(a) && rest(b)) { if (was.has(key)) this.old.set(key, was.get(key)); continue; }
        const m = touch(a, b); if (!m) continue;
        m.a = a; m.b = b; m.mu = this.mix(a.friction, b.friction) * this.grip; this.prepare(m, was.get(key), h); this.old.set(key, m); found.push(m);
        if (!was.has(key) && m.speed > 0.35) this.hits.push({ a, b, p: m.points[0].p, speed: m.speed });
        if (m.speed > 0.25) { a.still = b.still = 0; }
      }
      for (const [key, m] of was) if (!this.old.has(key)) m.a.still = m.b.still = 0; // what it leaned on has gone
      this.touches = found; t1 = performance.now(); this.took[0] += t1 - t0; if (!answer) return;
      for (const m of found) for (const c of m.points) if (c.jn) { this.give(m, c, m.n, c.jn); this.give(m, c, m.t, c.jt); this.give(m, c, m.s, c.js); }
      for (let r = 0; r < this.rounds; r++) for (const m of found) this.solve(m);
      for (const b of bodies) {
        const moving = dot(b.v, b.v) + dot(b.w, b.w) * 0.1;
        if (b.im) { b.still = moving < this.calm ? b.still + h : 0; if (b.still >= 0.5) { b.v.fill(0); b.w.fill(0); continue; } } else if (moving < 1e-9) continue;
        for (let c = 0; c < 3; c++) b.p[c] += b.v[c] * h;
        const [x, y, z, w] = b.q, [i, j, k] = b.w, e = h / 2, q = [x + e * (i * w + j * z - k * y), y + e * (j * w + k * x - i * z), z + e * (k * w + i * y - j * x), w - e * (i * x + j * y + k * z)], l = Math.hypot(...q);
        for (let c = 0; c < 4; c++) b.q[c] = q[c] / l; b.axes = axes(b.q);
      }
      this.took[1] += performance.now() - t1;
    }
    prepare(m, before, h) {
      const { a, b, n } = m, t = Math.abs(n[0]) > 0.6 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], l = Math.hypot(...t); m.t = t.map((x) => x / l); m.s = cross(n, m.t); m.speed = 0;
      for (const c of m.points) {
        c.ra = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]]; c.rb = [c.p[0] - b.p[0], c.p[1] - b.p[1], c.p[2] - b.p[2]];
        const heavy = (d) => { const x = cross(c.ra, d), y = cross(c.rb, d); return 1 / (a.im + b.im + (a.im ? dot(x, spin(a, x)) : 0) + (b.im ? dot(y, spin(b, y)) : 0)); };
        c.mn = heavy(n); c.mt = heavy(m.t); c.ms = heavy(m.s); c.jn = c.jt = c.js = 0;
        const va = speedAt(a, c.ra), vb = speedAt(b, c.rb), vn = (vb[0] - va[0]) * n[0] + (vb[1] - va[1]) * n[1] + (vb[2] - va[2]) * n[2]; m.speed = Math.max(m.speed, -vn);
        c.bias = c.gap > 0 ? c.gap / h : -Math.min(2.5, this.stiff * Math.max(0, -c.gap - SLOP) / h); if (vn < -1) c.bias = Math.min(c.bias, vn * Math.max(a.restitution, b.restitution) * this.bounce);
        if (before) for (const o of before.points) { const x = o.p[0] - c.p[0], y = o.p[1] - c.p[1], z = o.p[2] - c.p[2]; if (x * x + y * y + z * z < 0.0016) { c.jn = o.jn; c.jt = o.jt * dot(before.t, m.t) + o.js * dot(before.s, m.t); c.js = o.jt * dot(before.t, m.s) + o.js * dot(before.s, m.s); break; } }
      }
    }
    give(m, c, d, j) { push(m.a, c.ra, d, j, -1); push(m.b, c.rb, d, j, 1); }
    solve(m) {
      const { a, b, n, mu } = m;
      for (const c of m.points) {
        const along = (d) => { const va = speedAt(a, c.ra), vb = speedAt(b, c.rb); return (vb[0] - va[0]) * d[0] + (vb[1] - va[1]) * d[1] + (vb[2] - va[2]) * d[2]; };
        const hold = mu * c.jn, t = clamp(c.jt - along(m.t) * c.mt, -hold, hold); this.give(m, c, m.t, t - c.jt); c.jt = t;
        const s = clamp(c.js - along(m.s) * c.ms, -hold, hold); this.give(m, c, m.s, s - c.js); c.js = s;
        const j = Math.max(0, c.jn - (along(n) + c.bias) * c.mn); this.give(m, c, n, j - c.jn); c.jn = j;
      }
    }
  }
  window.Demo.Crates = { World, axes, touch };
})();
