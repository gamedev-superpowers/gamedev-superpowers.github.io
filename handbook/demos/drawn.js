// A 2D look from 3D: one boxer, four switches between a plastic toy and a drawing.
// Drag to walk around a held pose and see how far the model was bent to look right from one side.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const TAU = Math.PI * 2, VIEW = 420, H = 572, STRIP = { y: VIEW + 6, h: 62 };
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wrap = (v, n) => ((v % n) + n) % n;
  const ease = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

  // every paint is a pair: the color in light and the color in shade, chosen by hand
  const DYE = Object.fromEntries(Object.entries({ skin: ['#ffdcb8', '#dc8a84'], red: ['#e5304a', '#841640'], dark: ['#3a3550', '#1b1730'], white: ['#fbf6ec', '#a99fcb'], gold: ['#ffc83e', '#c4691f'], hair: ['#4a5cb4', '#232357'], steel: ['#e6ebf4', '#8088b4'], ink: ['#1a1024', '#1a1024'], glow: ['#8ff3ff', '#46b8e8'], sclera: ['#ffffff', '#d9cfe6'], iris: ['#18a0a8', '#0f6a84'], mouth: ['#8c1f3a', '#6d1430'], paper: ['#f04a3c', '#94203e'], cream: ['#fff0cc', '#c9a08e'] }).map(([k, v]) => [k, v.map(rgb)]));
  // point: position, the normal of the model, the normal an artist would give it, two colors, and [shadow paint, line width, kind, gloss]
  class Model {
    data = { position: [], normal: [], soft: [], light: [], shade: [], look: [] }; index = [];
    vertex(p, n, soft, dye, look) { const d = this.data; d.position.push(...p); d.normal.push(...n); d.soft.push(...(soft || n)); d.light.push(...DYE[dye][0]); d.shade.push(...DYE[dye][1]); d.look.push(...look); return d.position.length / 3 - 1; }
    // a grid of points joined into a skin. at(i, j) gives { p, dye, soft, paint, line, gloss }
    skin(rows, cols, at, { closed = true, kind = 0 } = {}) {
      const g = [], wide = closed ? cols : cols - 1; for (let i = 0; i < rows; i++) { g.push([]); for (let j = 0; j < cols; j++) g[i].push(at(i, j)); }
      const normal = (i, j) => { const a = g[Math.max(0, i - 1)][j].p, b = g[Math.min(rows - 1, i + 1)][j].p, c = g[i][closed ? wrap(j - 1, cols) : Math.max(0, j - 1)].p, d = g[i][closed ? wrap(j + 1, cols) : Math.min(cols - 1, j + 1)].p; const n = cross(sub(d, c), sub(b, a)); return len(n) > 1e-9 ? unit(n) : unit(sub(i ? b : a, i ? a : b)); };
      const id = g.map((row, i) => row.map((v, j) => this.vertex(v.p, normal(i, j), v.soft, v.dye, [v.paint || 0, v.line ?? 1, kind, v.gloss || 0])));
      for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < wide; j++) { const k = (j + 1) % cols; this.index.push(id[i][j], id[i][k], id[i + 1][k], id[i][j], id[i + 1][k], id[i + 1][j]); }
    }
    // rings along y: [y, rx, rz, cx, cz, dye]. power 2 is an ellipse, 4 is nearly a box
    loft(rings, dye, o = {}) { const n = o.sides || 18, q = 2 / (o.power || 2); this.skin(rings.length, n, (i, j) => { const [y, rx, rz, cx = 0, cz = 0, own] = rings[i], a = (j / n) * TAU, s = Math.sin(a), c = Math.cos(a), x = Math.sign(s) * Math.abs(s) ** q * rx, z = Math.sign(c) * Math.abs(c) ** q * rz; return { p: [x + cx, y, z + cz], dye: own || dye, soft: o.soft && o.soft([x, y, z]), paint: o.paint ? o.paint(a, i / (rings.length - 1)) : 0, line: o.line ? (typeof o.line === 'function' ? o.line(i / (rings.length - 1), a) : o.line) : 1, gloss: o.gloss || 0 }; }); }
    // a lock of hair, a finger or a thumb: a tube along a curve
    tube(path, radius, dye, { sides = 8, flat = 1, up = [0, 0, 1], ...o } = {}) { this.skin(path.length, sides, (i, j) => { const t = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), x = unit(cross(up, t)), z = cross(x, t), a = (j / sides) * TAU, r = radius(i / (path.length - 1)); return { p: add(add(path[i], x, Math.sin(a) * r), z, Math.cos(a) * r * flat), dye, paint: o.paint || 0, line: o.line ?? 1, gloss: o.gloss || 0 }; }); }
    // flat shapes that lie on a surface: eyes, brows, seams. No outline of their own
    decal(points, place, dye, kind = 2) {
      const n = points.length, mid = points.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]), at = [mid, ...points].map(([x, y]) => place(x, y)), ids = at.map(({ p, n: q }) => this.vertex(p, q, q, dye, [0, 0, kind, 0]));
      let area = 0; for (let i = 1; i <= n; i++) area += dot(cross(sub(at[i].p, at[0].p), sub(at[(i % n) + 1].p, at[0].p)), at[0].n);
      for (let i = 1; i <= n; i++) { const a = ids[i], b = ids[(i % n) + 1]; this.index.push(ids[0], ...(area > 0 ? [a, b] : [b, a])); }
    }
    stroke(points, width, normal, dye = 'ink') { const ids = points.map((p, i) => { const t = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])), n = unit(normal(p)), s = unit(cross(t, n)), w = width * Math.sin(clamp((i + 0.25) / (points.length - 0.5), 0, 1) * Math.PI) ** 0.7; return [-1, 1].map((k) => this.vertex(add(add(p, s, k * w), n, 0.004), n, n, dye, [0, 0, 1, 0])); }); for (let i = 0; i + 1 < ids.length; i++) { const [a, b] = ids[i], [c, d] = ids[i + 1]; this.index.push(a, b, d, a, d, c, a, d, b, a, c, d); } }
    build() { const g = new T.BufferGeometry(); for (const [k, v] of Object.entries(this.data)) g.setAttribute(k, new T.Float32BufferAttribute(v, k === 'look' ? 4 : 3)); g.setIndex(this.index); return g; }
  }

  // ---------------------------------------------------------------- the boxer, one model per bone. Forward is +z, and limbs run along +y
  const HEAD = { x: 0.118, y: 0.15, z: 0.128 };
  const LIMB = { arm: [0.27, 0.25], leg: [0.45, 0.45] };
  function boxer() {
    const parts = {}, part = (name, make) => { const m = new Model(); make(m); parts[name] = m.build(); };
    part('hips', (m) => {
      m.loft([[-0.17, 0.05, 0.05], [-0.13, 0.13, 0.115], [-0.04, 0.172, 0.135], [0.06, 0.155, 0.12], [0.12, 0.13, 0.1]], 'white', { sides: 20, paint: (a) => (Math.abs(Math.sin(a)) > 0.8 ? -0.1 : 0) });
      m.loft([[0.015, 0.162, 0.128], [0.02, 0.178, 0.142], [0.095, 0.17, 0.134], [0.1, 0.15, 0.116]], 'gold', { sides: 20 });
      m.tube([[0.1, 0.05, 0.11], [0.1, 0.06, 0.155], [0.1, 0.05, 0.17]], (t) => 0.045 * Math.sin((0.2 + t * 0.75) * Math.PI), 'gold', { sides: 8, up: [1, 0, 0] });
    });
    part('chest', (m) => {
      const torso = [[-0.06, 0.125, 0.095], [0.04, 0.128, 0.098, 0, 0.004], [0.16, 0.16, 0.115, 0, 0.012], [0.27, 0.182, 0.12, 0, 0.012], [0.35, 0.165, 0.1], [0.4, 0.1, 0.075, 0, -0.008], [0.43, 0.055, 0.05, 0, -0.01]];
      m.loft(torso, 'dark', { sides: 22 }); m.loft([[0.38, 0.058, 0.054, 0, -0.008], [0.45, 0.05, 0.05], [0.52, 0.05, 0.052, 0, 0.006]], 'skin', { paint: () => -0.22 });
      // the jacket is open at the front and stands away from the body
      const shell = [[0.02, 0.17, 0.142], [0.1, 0.172, 0.14], [0.2, 0.192, 0.146], [0.3, 0.206, 0.144], [0.375, 0.182, 0.122], [0.42, 0.112, 0.096]], n = 24, open = (i) => 0.42 + (i / 5) * 0.16;
      for (const [grow, dye, back] of [[1, 'red', false], [0.955, 'gold', true]]) m.skin(shell.length, n, (i, j) => { const a = lerp(open(i), TAU - open(i), (back ? n - 1 - j : j) / (n - 1)), [y, rx, rz] = shell[i]; return { p: [Math.sin(a) * rx * grow, y, Math.cos(a) * rz * grow], dye, line: 1.15, paint: Math.sin(a) ** 2 * -0.05 }; }, { closed: false });
      for (const s of [-1, 1]) m.tube([[s * 0.075, 0.4, 0.075], [s * 0.105, 0.44, 0.03], [s * 0.1, 0.46, -0.05], [0, 0.465, -0.09]], (t) => 0.034 * (0.55 + 0.45 * Math.sin(t * Math.PI)), 'red', { flat: 0.55 });
      m.stroke([[0, 0.02, -0.146], [0, 0.12, -0.146], [0, 0.22, -0.15], [0, 0.32, -0.145]], 0.004, () => [0, 0, -1]);
      m.decal(Array.from({ length: 14 }, (_, k) => { const a = (k / 14) * TAU, r = k & 1 ? 0.036 : 0.074; return [Math.cos(a) * r, 0.23 + Math.sin(a) * r]; }), (x, y) => ({ p: [-x, y, -0.151 + Math.abs(x) * 0.06], n: [0, 0, -1] }), 'gold');
      for (const s of [-1, 1]) m.stroke([[s * 0.02, 0.14, 0.13], [s * 0.05, 0.128, 0.128], [s * 0.085, 0.15, 0.118]], 0.0035, () => [0, 0, 1]);
    });
    part('head', (m) => {
      const face = (x, y) => { const k = clamp(-y / HEAD.y, 0, 1), jaw = 1 - 0.5 * k ** 1.7, u = x / (HEAD.x * jaw), v = y / HEAD.y, z = Math.sqrt(Math.max(0.02, 1 - u * u - v * v)) ** 0.85 * HEAD.z * (1 - 0.1 * k) + 0.016 * k; return z; };
      const nose = (x, y) => 0.026 * Math.exp(-((x / 0.011) ** 2) - ((y + 0.045) / 0.018) ** 2);
      m.skin(19, 26, (i, j) => { const a = 0.02 + (i / 18) * (Math.PI - 0.04), b = (j / 26) * TAU, y = -Math.cos(a) * HEAD.y, r = Math.sin(a), k = clamp(-y / HEAD.y, 0, 1), jaw = 1 - 0.5 * k ** 1.7, x = Math.sin(b) * r * HEAD.x * jaw, front = Math.cos(b) >= 0; let z = Math.cos(b) * r * HEAD.z; if (front) z = Math.sign(z) * Math.abs(z / HEAD.z) ** 0.85 * HEAD.z * (1 - 0.1 * k) + 0.016 * k * r; else z *= 1 - 0.55 * k; z += front ? nose(x, y) : 0; return { p: [x, y, z], dye: 'skin', soft: unit([x * 6, 0.1 + y * 1.2, z * 9 + 0.35]), line: 0.75, paint: y < -0.115 ? -0.4 : 0.06 }; });
      const on = (lift) => (x, y) => ({ p: [x, y, face(x, y) + lift], n: unit([x * 6, y * 2, 1]) }), oval = (cx, cy, rx, ry, n = 14) => Array.from({ length: n }, (_, k) => { const a = -(k / n) * TAU; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
      for (const s of [-1, 1]) {
        const flip = (pts) => pts.map(([x, y]) => [x * s, y]);
        m.decal(flip([[0.02, -0.026], [0.024, -0.002], [0.045, 0.011], [0.07, 0.008], [0.078, -0.008], [0.068, -0.034], [0.04, -0.04]]), on(0.003), 'sclera');
        m.decal(flip(oval(0.046, -0.013, 0.0155, 0.024)), on(0.005), 'iris'); m.decal(flip(oval(0.046, -0.013, 0.0075, 0.013)), on(0.0062), 'ink'); m.decal(flip(oval(0.0525, -0.003, 0.0055, 0.0065, 8)), on(0.0075), 'sclera');
        m.decal(flip([[0.016, -0.012], [0.02, 0.005], [0.046, 0.02], [0.074, 0.017], [0.094, 0.01], [0.08, 0.002], [0.066, 0.009], [0.045, 0.01], [0.026, 0]]), on(0.0085), 'ink');
        m.decal(flip([[0.012, 0.022], [0.014, 0.034], [0.05, 0.05], [0.09, 0.043], [0.05, 0.04]]), on(0.006), 'hair');
        m.decal(flip([[0.034, -0.045], [0.054, -0.043], [0.068, -0.037], [0.054, -0.0455]]), on(0.004), 'ink');
        m.loft([[-0.035, 0.008, 0.012, s * 0.108, -0.01], [-0.01, 0.014, 0.024, s * 0.118, -0.012], [0.03, 0.012, 0.024, s * 0.124, -0.018], [0.042, 0.004, 0.01, s * 0.124, -0.02]], 'skin', { sides: 8, line: 0.7 });
      }
      m.decal([[0.05, -0.02], [0.058, -0.02], [0.05, -0.06], [0.042, -0.06]].map(([x, y]) => [x + 0.022, y - 0.012]), on(0.003), 'mouth'); // a scar
    });
    for (const [name, pts] of [['shut', [[-0.024, -0.084], [0, -0.081], [0.026, -0.078], [0.03, -0.0755], [0.003, -0.087]]], ['shout', [[-0.034, -0.066], [0, -0.07], [0.036, -0.064], [0.03, -0.098], [0.004, -0.113], [-0.026, -0.1]]]]) part(name, (m) => {
      const z = (x, y) => { const k = -y / HEAD.y, u = x / (HEAD.x * (1 - 0.5 * k ** 1.7)); return Math.sqrt(1 - u * u - k * k) ** 0.85 * HEAD.z * (1 - 0.1 * k) + 0.016 * k; }, on = (l) => (x, y) => ({ p: [x, y, z(x, y) + l], n: [0, 0, 1] });
      m.decal(pts, on(0.004), name === 'shut' ? 'ink' : 'mouth'); if (name === 'shout') m.decal([[-0.03, -0.069], [0, -0.0725], [0.032, -0.067], [0.026, -0.079], [-0.022, -0.081]], on(0.006), 'sclera');
    });
    part('hair', (m) => {
      m.skin(10, 24, (i, j) => { const b = (j / 24) * TAU, front = Math.cos(b), low = front > 0.35 ? 1.02 : front > -0.1 ? 1.45 : 2.25, a = 0.02 + (i / 9) * low; return { p: [Math.sin(a) * Math.sin(b) * 0.136, Math.cos(a) * 0.17 + 0.006, Math.sin(a) * front * 0.146 - 0.008], dye: 'hair', gloss: 1, line: 1 }; });
      // flip the cap's rows so that it faces outward
      const last = m.index.length; for (let i = 0; i < last; i += 3) { const t = m.index[i + 1]; m.index[i + 1] = m.index[i + 2]; m.index[i + 2] = t; } for (let i = 0; i < m.data.normal.length; i++) { m.data.normal[i] *= -1; m.data.soft[i] *= -1; }
      const lock = (from, mid, to, r, o) => m.tube(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return mix(mix(from, mid, t), mix(mid, to, t), t); }), (t) => r * (0.55 + 1.5 * t) * (1 - t) ** 0.8 + 0.0008, 'hair', { sides: 7, flat: 0.6, gloss: 1, ...o });
      [[-0.075, 0.1, 0.09, -0.15, 0.13, 0.15, -0.13, 0.0, 0.135, 0.036], [-0.03, 0.125, 0.1, -0.075, 0.14, 0.19, -0.072, 0.02, 0.15, 0.038], [0.02, 0.13, 0.1, 0.0, 0.16, 0.21, -0.016, 0.012, 0.165, 0.036], [0.06, 0.12, 0.095, 0.09, 0.15, 0.18, 0.055, 0.035, 0.155, 0.036], [0.09, 0.09, 0.07, 0.17, 0.11, 0.13, 0.13, -0.03, 0.115, 0.034], [-0.112, 0.05, 0.03, -0.16, -0.02, 0.06, -0.125, -0.15, 0.06, 0.028], [0.112, 0.05, 0.03, 0.16, -0.02, 0.06, 0.125, -0.15, 0.06, 0.028]].forEach(([a, b, c, d, e, f, g, h, i, r]) => lock([a, b, c], [d, e, f], [g, h, i], r, { up: [1, 0, 0.2], flat: 1.3 }));
      [[-0.08, 0.1, 0, -0.17, 0.2, -0.02, -0.24, 0.17, -0.1, 0.045], [0.08, 0.1, 0, 0.17, 0.2, -0.02, 0.24, 0.17, -0.1, 0.045], [-0.03, 0.14, 0.02, -0.07, 0.27, 0.0, -0.13, 0.31, -0.08, 0.045], [0.04, 0.14, 0.02, 0.08, 0.26, 0.02, 0.1, 0.33, -0.05, 0.045], [-0.09, 0.0, -0.07, -0.18, 0.0, -0.12, -0.25, -0.06, -0.17, 0.045], [0.09, 0.0, -0.07, 0.18, 0.0, -0.12, 0.25, -0.06, -0.17, 0.045], [0, -0.06, -0.1, 0, -0.12, -0.17, 0.02, -0.2, -0.2, 0.05]].forEach(([a, b, c, d, e, f, g, h, i, r]) => lock([a, b, c], [d, e, f], [g, h, i], r));
      m.loft([[0.05, 0.05, 0.05, 0, -0.13], [0.09, 0.058, 0.058, 0, -0.15], [0.13, 0.05, 0.05, 0, -0.165]], 'red', { sides: 10 });
    });
    for (const s of ['R', 'L']) {
      part('arm1' + s, (m) => { m.loft([[-0.05, 0.03, 0.03], [-0.03, 0.066, 0.066], [0.03, 0.078, 0.076], [0.12, 0.07, 0.068], [0.17, 0.072, 0.07], [0.172, 0.05, 0.05]], 'red', { sides: 14 }); m.loft([[0.1, 0.044, 0.044], [0.2, 0.048, 0.046], [LIMB.arm[0], 0.042, 0.042], [LIMB.arm[0] + 0.035, 0.02, 0.02]], 'skin', { sides: 12 }); m.stroke([[0.05, 0.04, 0.056], [0.03, 0.09, 0.064], [0.045, 0.14, 0.055]], 0.0035, (p) => [p[0], 0, p[2]]); });
      part('arm2' + s, (m) => m.loft([[-0.035, 0.022, 0.022], [0, 0.042, 0.043], [0.08, 0.051, 0.047], [LIMB.arm[1], 0.04, 0.038]], 'skin', { sides: 12 }));
      part('fist' + s, (m) => {
        m.loft([[-0.15, 0.05, 0.05], [-0.15, 0.092, 0.09], [-0.125, 0.105, 0.102], [-0.12, 0.088, 0.086], [-0.12, 0.088, 0.086], [-0.02, 0.078, 0.076], [0, 0.07, 0.07]].map((r, i) => [...r, 0, 0, i < 4 ? 'gold' : 'steel']), 'steel', { sides: 16, gloss: 1 });
        m.loft([[-0.03, 0.05, 0.05], [-0.01, 0.105, 0.095], [0.06, 0.13, 0.115], [0.15, 0.136, 0.118], [0.205, 0.125, 0.105], [0.222, 0.09, 0.07]], 'red', { sides: 24, power: 4.2, gloss: 1, line: 1.3 });
        for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.064; m.tube([[x, 0.1, 0.112], [x, 0.19, 0.12], [x, 0.243, 0.07], [x, 0.246, -0.02], [x, 0.205, -0.1], [x, 0.12, -0.12]], (t) => 0.036 * (0.8 + 0.2 * Math.sin(t * Math.PI)), 'red', { sides: 9, up: [1, 0, 0], gloss: 1 }); }
        const side = s === 'R' ? 1 : -1; m.tube([[side * 0.12, 0.02, -0.05], [side * 0.16, 0.09, -0.085], [side * 0.1, 0.16, -0.14], [0, 0.17, -0.155]], (t) => 0.042 * (0.75 + 0.25 * Math.sin(t * Math.PI)), 'red', { sides: 9, gloss: 1 });
        m.decal([[-0.07, 0.0], [-0.085, 0.09], [0, 0.125], [0.085, 0.09], [0.07, 0]], (x, y) => ({ p: [x, y, 0.121], n: [0, 0, 1] }), 'steel'); m.decal([[-0.02, 0.03], [-0.034, 0.075], [0, 0.098], [0.034, 0.075], [0.02, 0.03]], (x, y) => ({ p: [x, y, 0.124], n: [0, 0, 1] }), 'glow');
      });
      part('leg1' + s, (m) => { m.loft([[-0.07, 0.05, 0.05], [-0.02, 0.098, 0.1], [0.1, 0.112, 0.118, 0, 0.005], [0.25, 0.108, 0.115, 0, 0.005], [0.4, 0.1, 0.108], [LIMB.leg[0], 0.1, 0.105], [LIMB.leg[0] + 0.07, 0.05, 0.05]], 'white', { sides: 16 }); m.stroke([[0.05, 0.02, 0.105], [0.02, 0.12, 0.12], [0.03, 0.22, 0.12]], 0.004, () => [0, 0, 1]); m.stroke([[-0.04, 0.27, 0.115], [0, 0.31, 0.118], [0.05, 0.33, 0.1]], 0.004, () => [0, 0, 1]); });
      part('leg2' + s, (m) => { const out = s === 'R' ? -1 : 1; m.loft([[-0.07, 0.05, 0.05], [0, 0.102, 0.104], [0.1, 0.11, 0.118, 0, -0.012], [0.22, 0.128, 0.132, 0, -0.016], [0.31, 0.126, 0.128, 0, -0.01], [0.345, 0.075, 0.075]], 'white', { sides: 16, line: 1.1 }); m.loft([[0.31, 0.06, 0.06], [0.33, 0.074, 0.076], [0.4, 0.062, 0.066], [0.46, 0.058, 0.062]], 'dark', { sides: 12 }); m.stroke([[0.06, 0.24, 0.1], [0.02, 0.29, 0.118], [-0.05, 0.3, 0.108]], 0.0045, () => [0, 0, 1]); m.stroke([[-0.07, 0.1, 0.085], [-0.03, 0.17, 0.112], [-0.04, 0.24, 0.12]], 0.004, () => [0, 0, 1]); m.decal([[0, 0.02], [0.03, 0.1], [0.018, 0.1], [0.04, 0.2], [0, 0.13], [-0.03, 0.2], [-0.016, 0.1], [-0.03, 0.1]].map(([a, y]) => [a, 0.3 - y]), (a, y) => ({ p: [out * 0.128, y, a * 1.3 - 0.01], n: [out, 0, 0] }), 'red', 3); });
      part('foot' + s, (m) => { m.skin(9, 12, (i, j) => { const t = i / 8, a = (j / 12) * TAU, z = lerp(-0.08, 0.2, t), r = Math.sin(clamp(0.06 + t * 0.92, 0, 1) * Math.PI) ** 0.45, high = lerp(0.092, 0.045, t ** 0.8), x = Math.cos(a) * 0.056 * r * (1 + 0.15 * t), y = Math.sin(a) * high * r; return { p: [x, Math.max(-0.045, y - 0.005), z], dye: y < -0.03 ? 'gold' : 'dark', line: 1.1 }; }); });
    }
    return parts;
  }

  // the toy that gets hit: it always stands up again
  function daruma() {
    const m = new Model(), rings = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI, r = Math.sin(a) ** 0.8; return [0.62 - Math.cos(a) * 0.62, r * (0.62 - 0.07 * Math.cos(a) * -1), r * 0.58]; }); m.loft(rings, 'paper', { sides: 30, line: 1.4, gloss: 1 });
    const on = (lift) => (x, y) => { const v = (y - 0.62) / 0.62, r = Math.sqrt(Math.max(0, 1 - v * v)) ** 0.8, u = x / (0.62 * r + 1e-3), z = Math.sqrt(Math.max(0, 1 - u * u)) * 0.58 * r + lift; return { p: [x, y, z], n: unit([x, y - 0.62, z]) }; }, oval = (cx, cy, rx, ry, n = 22) => Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    m.decal(oval(0, 0.78, 0.4, 0.26), on(0.012), 'cream', 2); for (const s of [-1, 1]) { m.decal(oval(s * 0.17, 0.8, 0.115, 0.115), on(0.03), 'sclera'); m.decal(oval(s * 0.14, 0.8, 0.045, 0.05), on(0.042), 'ink'); const b = [[0.03, 0.9], [0.1, 0.97], [0.28, 0.98], [0.36, 0.9], [0.24, 0.93], [0.1, 0.92]].map(([x, y]) => [x * s, y]); m.decal(b, on(0.045), 'ink'); const w = [[0.05, 0.64], [0.2, 0.68], [0.3, 0.6], [0.18, 0.62]].map(([x, y]) => [x * s, y]); m.decal(w, on(0.04), 'ink'); }
    m.decal([[-0.08, 0.6], [0, 0.57], [0.08, 0.6], [0, 0.545]], on(0.04), 'mouth'); for (const [y, w] of [[0.4, 0.34], [0.3, 0.3], [0.2, 0.22]]) m.stroke(Array.from({ length: 13 }, (_, k) => { const x = lerp(-w, w, k / 12); return on(0.012)(x, y + Math.cos((k / 12 - 0.5) * Math.PI) * -0.05).p; }), 0.016, () => [0, 0, 1], 'gold');
    return m.build();
  }

  // ---------------------------------------------------------------- the drawings. Hands and feet are given as places, and the elbows and knees follow
  // turn = [yaw, lean forward, tilt]. big = how much a part is scaled in this drawing. hold = sixtieths of a second
  const BASE = { root: [0, 0.93, 0], hips: [1.0, 0.05, 0], chest: [0.75, 0.12, 0], head: [1.05, 0.02, 0], R: [0.12, 1.2, 0.34], L: [0.46, 1.26, 0.12], aimR: [0.6, 0.75, 0.1], aimL: [0.75, 0.6, 0], footR: [-0.34, 0.06, 0.13], footL: [0.32, 0.06, -0.1], toeR: 0.75, toeL: 1.35, big: {}, face: 'shut', light: [0.52, 0.65, 0.27], hold: 8 };
  const KEYS = [
    { name: 'guard', hold: 11 },
    { name: 'breathe', root: [0.01, 0.9, 0], chest: [0.72, 0.16, 0.02], R: [0.13, 1.14, 0.35], L: [0.47, 1.2, 0.13], hold: 11 },
    { name: 'coil', root: [-0.16, 0.74, 0], hips: [0.5, 0.2, 0], chest: [-0.05, 0.38, 0.1], head: [0.95, 0.1, 0], R: [-0.56, 0.98, 0.34], L: [0.34, 1.12, 0.3], aimR: [0.75, 0.05, 0.55], aimL: [0.5, 0.8, 0.2], footR: [-0.5, 0.06, 0.16], footL: [0.36, 0.06, -0.06], big: { R: 1.12 }, hold: 7, light: [0.23, 0.73, 0.29] },
    { name: 'coil more', root: [-0.26, 0.68, -0.02], hips: [0.35, 0.26, 0], chest: [-0.4, 0.46, 0.14], head: [0.95, 0.14, 0.05], R: [-0.82, 1.0, 0.2], L: [0.3, 1.06, 0.36], aimR: [0.8, -0.05, 0.6], aimL: [0.4, 0.85, 0.2], footR: [-0.56, 0.06, 0.16], footL: [0.3, 0.14, -0.02], big: { R: 1.3, arm2R: 1.1, head: 1.03 }, hold: 11, light: [0.23, 0.73, 0.29] },
    { name: 'smear', root: [0.22, 0.76, 0.05], hips: [1.2, 0.3, 0], chest: [1.15, 0.45, -0.1], head: [1.05, 0.05, 0], R: [0.62, 1.14, 0.62], L: [0.02, 1.02, -0.2], aimR: [0.85, 0.02, 0.5], aimL: [-0.2, 0.9, 0], footR: [-0.6, 0.1, 0.12], footL: [0.62, 0.06, -0.05], big: { R: [1.35, 2.1, 1.35], arm2R: 1.3 }, face: 'shout', hold: 3, arc: 'cross', light: [0.69, 0.47, 0.25] },
    { name: 'STRIKE', root: [0.42, 0.72, 0.1], hips: [1.35, 0.3, 0], chest: [1.75, 0.42, -0.16], head: [1.0, 0.08, 0.06], R: [1.06, 1.12, 0.74], L: [-0.12, 1.0, -0.28], aimR: [0.72, 0.06, 0.66], aimL: [-0.3, 0.85, 0.3], footR: [-0.66, 0.08, 0.02], footL: [0.86, 0.06, 0.02], toeR: 1.1, big: { R: 2.15, arm2R: 1.55, arm1R: 1.15, L: 0.8, head: 1.05, leg2R: 0.9, footR: 0.85 }, face: 'shout', hold: 16, hit: 1, arc: 'cross', light: [0.71, 0.53, 0.23] },
    { name: 'settle', root: [0.4, 0.74, 0.08], hips: [1.3, 0.26, 0], chest: [1.6, 0.36, -0.1], head: [1.0, 0.05, 0.04], R: [1.0, 1.12, 0.66], L: [-0.1, 1.02, -0.24], aimR: [0.74, 0.05, 0.62], aimL: [-0.2, 0.9, 0.3], footR: [-0.62, 0.07, 0.02], footL: [0.84, 0.06, 0.02], toeR: 1.1, big: { R: 1.8, arm2R: 1.35, L: 0.85 }, face: 'shout', hold: 9, light: [0.71, 0.53, 0.23] },
    { name: 'duck', root: [0.34, 0.52, 0], hips: [1.15, 0.45, 0], chest: [1.5, 0.75, 0.05], head: [1.15, 0.1, 0], R: [0.6, 0.94, 0.36], L: [0.06, 0.4, -0.02], aimR: [0.3, 0.9, 0.1], aimL: [0.3, -0.75, 0.3], footR: [-0.26, 0.06, 0.2], footL: [0.74, 0.06, -0.08], big: { L: 1.25, arm2L: 1.1 }, hold: 11, light: [-0.11, 0.89, 0.21] },
    { name: 'smear up', high: 1, root: [0.54, 0.98, 0.04], hips: [0.9, 0.0, 0], chest: [0.35, -0.1, 0], head: [1.1, -0.3, 0], R: [0.2, 1.05, 0.38], L: [0.98, 1.4, 0.24], aimR: [0.1, 0.9, 0.3], aimL: [0.35, 0.95, 0.1], footR: [0.1, 0.24, 0.1], footL: [0.62, 0.1, -0.08], big: { L: [1.35, 2.3, 1.35], arm2L: 1.25 }, face: 'shout', hold: 3, arc: 'rise', light: [0.34, 0.84, 0.21] },
    { name: 'UPPERCUT', high: 1, root: [0.6, 1.3, 0.05], hips: [0.8, -0.15, 0.1], chest: [0.1, -0.34, -0.12], head: [1.05, -0.45, -0.1], R: [0.22, 1.18, 0.42], L: [0.92, 2.14, 0.26], aimR: [0.1, 0.75, 0.6], aimL: [0.12, 1, 0.12], footR: [0.12, 0.5, 0.02], footL: [0.74, 0.86, 0.36], toeR: 0.6, toeL: 0.8, big: { L: 1.95, arm2L: 1.5, arm1L: 1.2, R: 0.85, footR: 0.8, leg2R: 0.9 }, face: 'shout', hold: 20, hit: 2, arc: 'rise', light: [0.40, 0.79, 0.23] },
    { name: 'hang', high: 0.75, root: [0.5, 1.46, 0.04], hips: [0.7, 0.1, 0.1], chest: [0.3, 0.05, -0.05], head: [1.0, 0.1, 0], R: [0.14, 1.5, 0.42], L: [0.92, 2.06, 0.22], aimR: [0, 0.8, 0.5], aimL: [0.4, 0.9, 0.1], footR: [0.22, 0.78, 0.06], footL: [0.74, 0.96, 0.26], toeR: 0.7, toeL: 0.9, big: { L: 1.35 }, hold: 11, light: [0.46, 0.73, 0.25] },
    { name: 'fall', high: 0.4, root: [0.32, 1.12, 0], hips: [0.9, 0.0, 0], chest: [0.6, 0.1, 0.05], head: [1.0, 0.2, 0], R: [-0.16, 1.62, 0.4], L: [0.86, 1.62, 0.1], aimR: [-0.4, 0.8, 0.2], aimL: [0.6, 0.75, 0], footR: [0.04, 0.32, 0.08], footL: [0.52, 0.42, -0.06], hold: 7 },
    { name: 'land', root: [0.12, 0.54, 0], hips: [1.0, 0.4, 0], chest: [0.8, 0.62, 0], head: [1.0, 0.02, 0], R: [-0.24, 0.82, 0.46], L: [0.66, 0.84, 0.08], aimR: [-0.2, 0.7, 0.3], aimL: [0.7, 0.6, 0], footR: [-0.32, 0.06, 0.2], footL: [0.5, 0.06, -0.1], hold: 9 },
    { name: 'rise', root: [0.02, 0.86, 0], chest: [0.75, 0.24, 0], R: [0.06, 1.08, 0.36], L: [0.46, 1.16, 0.12], hold: 7 },
  ].map((k) => ({ ...BASE, ...k }));
  const STARTS = []; { let at = 0; for (const k of KEYS) { STARTS.push(at); at += k.hold; } } const LOOP = STARTS.at(-1) + KEYS.at(-1).hold;
  const three = (v) => (Array.isArray(v) ? v : [v ?? 1, v ?? 1, v ?? 1]);
  const between = (a, b, k) => { const out = { ...(k < 0.5 ? a : b) }; for (const f of ['root', 'hips', 'chest', 'head', 'R', 'L', 'aimR', 'aimL', 'footR', 'footL', 'light']) out[f] = mix(a[f], b[f], k); for (const f of ['toeR', 'toeL']) out[f] = lerp(a[f], b[f], k); out.big = {}; for (const f of new Set([...Object.keys(a.big), ...Object.keys(b.big)])) out.big[f] = mix(three(a.big[f]), three(b.big[f]), k); return out; };

  // ---------------------------------------------------------------- the paint of a drawing: two tones with a hard edge, and ink around them
  const HEADER = 'attribute vec3 soft, light, shade; attribute vec4 look; uniform float edited, drawn;';
  const TONE = { vertex: `${HEADER} varying vec3 vN, vL, vS; varying vec4 vK; void main() { vL = light; vS = shade; vK = look; vN = normalize(normalMatrix * mix(normal, soft, edited)); vec4 p = modelViewMatrix * vec4(position, 1.0); if (look.z > 0.5 && look.z < 1.5 && drawn < 0.5) p = vec4(0.0, 0.0, 9.0, 1.0); gl_Position = projectionMatrix * p; if (look.z > 0.5) gl_Position.z -= 0.0006 * gl_Position.w; }`,
    fragment: `varying vec3 vN, vL, vS; varying vec4 vK; uniform vec3 sun, gleam; uniform float edited, flash; void main() { vec3 n = normalize(vN); float d = dot(n, sun) * 0.5 + 0.5 + vK.x * edited; float w = fwidth(d) * 0.7 + 0.001, lit = smoothstep(0.47 - w, 0.47 + w, d); if (vK.z > 1.5) lit = max(lit, 0.75 * edited); vec3 c = mix(vS, vL, lit); float h = dot(n, normalize(sun + vec3(0.0, 0.25, 1.0))), hw = fwidth(h) + 0.0005; c = mix(c, min(vec3(1.0), vL * 1.25 + 0.28), smoothstep(0.972 - hw, 0.972 + hw, h) * vK.w); float r = 1.0 - abs(n.z); c = mix(c, gleam, smoothstep(0.7 - w, 0.7 + w, r) * step(0.25, -dot(n.xy, normalize(sun.xy + 0.001))) * edited * 0.55 * step(vK.z, 0.5)); if (flash > 0.5) c = vec3(vK.z > 1.5 ? step(0.45, dot(vL, vec3(0.33))) : lit * 0.95 + 0.02); gl_FragColor = vec4(c, 1.0); }` };
  const HULL = { vertex: `${HEADER} uniform float thick, aspect; varying float vK; void main() { vK = look.z; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vec2 o = normalize(n.xy + 0.00001) * vec2(1.0 / aspect, 1.0); float side = mix(1.0, look.y * (0.55 + 0.75 * clamp(0.5 - n.y * 0.5 + n.x * 0.15, 0.0, 1.0)), drawn); p.xy += o * thick * side * p.w; p.z += 0.0012 * p.w; gl_Position = p; }`, fragment: 'varying float vK; uniform float flash; void main() { if (vK > 0.5) discard; gl_FragColor = vec4(flash > 0.5 ? vec3(0.95, 0.1, 0.2) : vec3(0.085, 0.04, 0.12), 1.0); }' };

  function init() {
    const S = { t: 0, frame: 0, key: 0, orbit: { yaw: 0, pitch: 0 }, tour: 0, press: [0, 0, 0, 0], tilt: 0, spin: 0, sun: 0, leaves: [], jolt: 0, flash: 0, finger: null, wait: 0, seenKey: -1 };
    if (!GL.get()) return S;
    const scene = S.scene = new T.Scene(); S.cam = new T.PerspectiveCamera(31, U.W / VIEW, 0.05, 80);
    S.uniforms = { sun: { value: new T.Vector3(0.4, 0.6, 0.6) }, gleam: { value: new T.Vector3(1, 0.62, 0.5) }, edited: { value: 1 }, drawn: { value: 1 }, flash: { value: 0 }, thick: { value: 0.008 }, aspect: { value: U.W / VIEW } };
    S.toySun = { value: new T.Vector3(0.4, 0.6, 0.6) };
    S.fill = new T.ShaderMaterial({ vertexShader: TONE.vertex, fragmentShader: TONE.fragment, uniforms: S.uniforms }); S.hull = new T.ShaderMaterial({ vertexShader: HULL.vertex, fragmentShader: HULL.fragment, uniforms: S.uniforms, side: T.BackSide });
    S.toy = new T.ShaderMaterial({ vertexShader: TONE.vertex, fragmentShader: TONE.fragment, uniforms: { ...S.uniforms, sun: S.toySun } });
    const pair = (geometry, fill = S.fill) => { const g = new T.Group(), a = new T.Mesh(geometry, fill), b = new T.Mesh(geometry, S.hull); a.frustumCulled = b.frustumCulled = false; g.add(b, a); g.matrixAutoUpdate = false; scene.add(g); return g; };
    S.bones = Object.fromEntries(Object.entries(boxer()).map(([k, g]) => [k, pair(g)])); S.doll = pair(daruma(), S.toy);
    // cloth and hair that follow: strips rebuilt for every drawing
    S.tails = [['tail', 'hair', 9, 0.085], ['sash1', 'gold', 8, 0.05], ['sash2', 'gold', 8, 0.045]].map(([name, dye, n, wide]) => { const m = new Model(); m.skin(n, 7, () => ({ p: [0, 0, 0], dye, gloss: dye === 'hair' ? 1 : 0, line: 1 })); const g = m.build(); return { name, n, wide, geometry: g, group: pair(g), pts: Array.from({ length: n }, () => [0, 1, 0]), old: Array.from({ length: n }, () => [0, 1, 0]), shown: null }; });
    // arcs of fire behind a fist
    const fire = (path, wide) => { const g = new T.BufferGeometry(), pos = [], tone = [], n = 26; for (const [k, c] of [[1, [1, 0.32, 0.16]], [0.66, [1, 0.72, 0.2]], [0.32, [1, 0.98, 0.82]]]) for (let i = 0; i < n; i++) { const q = (u, s) => { const t = clamp(u, 0, 1), p = path(t), d = unit(sub(path(Math.min(1, t + 0.01)), path(Math.max(0, t - 0.01)))), side = unit(cross(d, [0.25, 0.25, 0.93])), jag = 1 + 0.3 * Math.sin(t * 26 + s * 2) * (1 - t); return add(p, side, s * wide * k * Math.sin(t ** 1.6 * Math.PI * 0.93 + 0.02) * jag * (s < 0 ? 0.45 : 1)); }, a = i / n, b = (i + 1) / n, v = [q(a, -1), q(b, -1), q(b, 1), q(a, 1)].map((p) => [p[0], p[1], p[2] + (1 - k) * 0.02]); for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...v[j]); tone.push(...c); } } g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('light', new T.Float32BufferAttribute(tone, 3)); const m = new T.Mesh(g, S.flame ||= new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'attribute vec3 light; varying vec3 vL; void main() { vL = light; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vL; void main() { gl_FragColor = vec4(vL, 1.0); }' })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; };
    S.arcs = { cross: fire((t) => { const a = lerp(3.6, 0.35, t); return [0.2 + Math.cos(a) * 0.95, 1.08 - 0.1 * Math.sin(a), 0.05 + Math.sin(a) * 0.85 * -1 + t * 1.1]; }, 0.2), rise: fire((t) => { const a = lerp(-2.1, 0.75, t); return [0.38 + Math.cos(a) * 0.72, 1.15 + Math.sin(a) * 1.05, 0.12 + t * 0.12]; }, 0.24) };
    setting(S); S.leaves = Array.from({ length: 26 }, (_, k) => ({ x: U.hash(k, 1, 4) * 8 - 4, y: U.hash(k, 2, 4) * 4, z: U.hash(k, 3, 4) * 5 - 3, a: U.hash(k, 4, 4) * TAU }));
    pose(S, KEYS[0], true); for (let i = 0; i < 90; i++) follow(S, 1 / 60); redraw(S); return S;
  }

  // a temple yard at dusk, painted on a wall that goes all the way round
  function setting(S) {
    const w = 2048, h = 512, wall = GL.canvasTex(w, h, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.8); [['#152a52', 0], ['#2c4f86', 0.35], ['#7a78ae', 0.62], ['#e59a98', 0.86], ['#ffd0a0', 1]].forEach(([c, t]) => sky.addColorStop(t, c)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 130; k++) { g.fillStyle = `rgba(255,250,230,${0.3 + U.hash(k, 3, 1) * 0.6})`; const s = U.hash(k, 4, 1) > 0.85 ? 3 : 1.6; g.fillRect(U.hash(k, 1, 1) * w, U.hash(k, 2, 1) * h * 0.4, s, s); }
      const mx = w * 0.555, my = h * 0.4, halo = g.createRadialGradient(mx, my, 60, mx, my, 260); halo.addColorStop(0, 'rgba(255,240,190,0.55)'); halo.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = halo; g.fillRect(0, 0, w, h); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(mx, my, 92, 0, TAU); g.fill(); g.fillStyle = '#f3dba8'; for (const [x, y, r] of [[-30, -20, 22], [24, 26, 30], [38, -38, 12], [-46, 34, 13]]) { g.beginPath(); g.arc(mx + x, my + y, r, 0, TAU); g.fill(); }
      for (let k = 0; k < 16; k++) { const x = U.hash(k, 6, 2) * w, y = h * (0.3 + U.hash(k, 7, 2) * 0.32), s = 50 + U.hash(k, 8, 2) * 90; g.fillStyle = `rgba(${230 - k * 3},${170 + k * 2},190,0.32)`; for (const off of [-w, 0, w]) for (let q = 0; q < 5; q++) { g.beginPath(); g.ellipse(x + off + (q - 2) * s * 0.55, y + Math.abs(q - 2) * 5, s * 0.6, 9 + (2 - Math.abs(q - 2)) * 6, 0, 0, TAU); g.fill(); } }
      const ridge = (base, tall, c, seed, f) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const u = (x / w) * f, a = Math.floor(u) % f, b = (a + 1) % f, t = ease(u % 1); g.lineTo(x, base - tall * lerp(U.hash(a, 0, seed), U.hash(b, 0, seed), t) - 6 * U.vnoise((x % w) * 0.05, 1, seed)); } g.lineTo(w, h); g.fill(); };
      ridge(h * 0.8, 120, '#7b75a8', 3, 16); ridge(h * 0.83, 80, '#55568e', 5, 22);
      const temple = (x, y, s, c, lit) => { g.fillStyle = c; for (let k = 0; k < 4; k++) { const ww = (92 - k * 15) * s, yy = y - k * 46 * s; g.fillRect(x - ww * 0.36, yy - 30 * s, ww * 0.72, 32 * s); g.beginPath(); g.moveTo(x - ww * 0.78, yy - 22 * s); g.quadraticCurveTo(x - ww * 0.4, yy - 32 * s, x - ww * 0.26, yy - 48 * s); g.lineTo(x + ww * 0.26, yy - 48 * s); g.quadraticCurveTo(x + ww * 0.4, yy - 32 * s, x + ww * 0.78, yy - 22 * s); g.fill(); g.fillStyle = lit; for (let q = -1; q < 2; q++) g.fillRect(x + q * ww * 0.2 - 4 * s, yy - 17 * s, 8 * s, 13 * s); g.fillStyle = c; } g.fillRect(x - 2 * s, y - 230 * s, 4 * s, 50 * s); };
      temple(w * 0.44, h * 0.85, 1.12, '#363765', '#ffc764'); temple(w * 0.93, h * 0.85, 0.9, '#3e4070', '#ffc764'); temple(w * 0.2, h * 0.85, 1, '#363765', '#ffc764'); ridge(h * 0.86, 34, '#2b2c58', 8, 40);
      for (let k = 0; k < 46; k++) { const x = (k / 46) * w + U.hash(k, 1, 9) * 20, s = 0.7 + U.hash(k, 2, 9) * 0.8; if (Math.abs(x - w * 0.52) < 150) continue; g.fillStyle = k % 3 ? '#b8334d' : '#e2583f'; for (let q = 0; q < 7; q++) { g.beginPath(); g.arc(x + (U.hash(k, q, 10) - 0.5) * 60 * s, h * 0.84 - U.hash(k, q, 11) * 46 * s, 17 * s, 0, TAU); g.fill(); } }
      g.fillStyle = '#20204a'; g.fillRect(0, h * 0.87, w, h); g.fillStyle = '#3a3a6c'; g.fillRect(0, h * 0.87, w, 5); for (let k = 0; k < 64; k++) g.fillRect((k / 64) * w, h * 0.87, 6, 60);
    }, { mips: false }); wall.wrapS = T.RepeatWrapping;
    const back = new T.Mesh(new T.CylinderGeometry(16, 16, 11, 48, 1, true), new T.MeshBasicMaterial({ map: wall, side: T.BackSide })); back.position.y = 4.1; back.rotation.y = 0.09; S.scene.add(back);
    const floor = GL.canvasTex(1024, 1024, (g, n) => { g.fillStyle = '#5b4a78'; g.fillRect(0, 0, n, n); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const v = U.hash(i, j, 12), x = i * 64 + ((j & 1) * 32), y = j * 64; g.fillStyle = `rgb(${128 + v * 26},${104 + v * 22},${142 + v * 16})`; g.fillRect(wrap(x, n) + 2, y + 2, 60, 60); if (x + 64 > n) g.fillRect(2, y + 2, 30, 60); g.fillStyle = 'rgba(255,214,190,0.22)'; g.fillRect(wrap(x, n) + 2, y + 2, 60, 5); } const pool = g.createRadialGradient(512, 512, 40, 512, 512, 520); pool.addColorStop(0, 'rgba(255,200,150,0.42)'); pool.addColorStop(0.5, 'rgba(120,80,140,0.1)'); pool.addColorStop(1, 'rgba(32,32,74,1)'); g.fillStyle = pool; g.fillRect(0, 0, n, n); });
    const ground = new T.Mesh(new T.CircleGeometry(15.9, 48), new T.MeshBasicMaterial({ map: floor })); ground.rotation.x = -Math.PI / 2; S.scene.add(ground); S.stage = { back, ground };
    const blob = new T.MeshBasicMaterial({ color: '#2a1c4a', transparent: true, opacity: 0.55, depthWrite: false }); S.shadows = [0.52, 0.66].map((r) => { const m = new T.Mesh(new T.CircleGeometry(r, 28), blob); m.rotation.x = -Math.PI / 2; m.position.y = 0.006; S.scene.add(m); return m; });
  }

  // ---------------------------------------------------------------- from a drawing to bones
  const M = () => new T.Matrix4();
  const frameOf = (at, y, z, s = [1, 1, 1]) => { const Y = unit(y), X = unit(cross(Y, z)), Z = cross(X, Y); return M().set(X[0] * s[0], Y[0] * s[1], Z[0] * s[2], at[0], X[1] * s[0], Y[1] * s[1], Z[1] * s[2], at[1], X[2] * s[0], Y[2] * s[1], Z[2] * s[2], at[2], 0, 0, 0, 1); };
  const turned = ([yaw, lean, tilt]) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), f = [sy * Math.cos(lean), -Math.sin(lean), cy * Math.cos(lean)], up0 = [sy * Math.sin(lean), Math.cos(lean), cy * Math.sin(lean)], right = cross(up0, f), up = add(up0.map((v) => v * Math.cos(tilt)), right, Math.sin(tilt)); return { up, forward: f, right: cross(up, f) }; };
  function pose(S, k, bent) {
    const { bones } = S, put = (name, m) => bones[name].matrix.copy(m), big = (name) => (bent ? three(k.big[name]) : [1, 1, 1]);
    const h = turned(k.hips), c = turned(k.chest), e = turned(k.head), waist = add(k.root, h.up, 0.09);
    put('hips', frameOf(k.root, h.up, h.forward)); put('chest', frameOf(waist, c.up, c.forward));
    const neck = add(add(waist, c.up, 0.47), c.forward, 0.01), skull = add(add(neck, e.up, 0.13 * big('head')[1]), e.forward, 0.02), head = frameOf(skull, e.up, e.forward, big('head')); for (const n of ['head', 'hair', 'shut', 'shout']) put(n, head); bones.shut.visible = k.face === 'shut'; bones.shout.visible = k.face === 'shout';
    // two bones that reach for a place. Bent drawings may stretch them, the plain model stops at its real length
    const reach = (from, to, [a, b], pole) => { let d = sub(to, from), l = len(d); const full = (a + b) * 0.995; let grow = 1; if (l > full) { if (bent) grow = l / full; else { d = d.map((v) => (v * full) / l); l = full; } } const A = a * grow, B = b * grow, n = unit(d), x = (A * A - B * B + l * l) / (2 * l), y = Math.sqrt(Math.max(0, A * A - x * x)), side = unit(sub(pole, n.map((v) => v * dot(pole, n)))); return { mid: add(add(from, n, x), side, y), end: add(from, d), grow }; };
    for (const [s, sign] of [['R', -1], ['L', 1]]) {
      const shoulder = add(add(waist, c.up, 0.335), c.right, sign * 0.185), aim = unit(k['aim' + s]), scale = big(s), wrist = add(k[s], aim, 0), r = reach(shoulder, wrist, LIMB.arm, add(add([0, -0.8, 0], c.right, sign * 0.7), c.forward, -0.4)), w1 = big('arm1' + s), w2 = big('arm2' + s);
      put('arm1' + s, frameOf(shoulder, sub(r.mid, shoulder), c.forward, [w1[0], r.grow, w1[2]])); put('arm2' + s, frameOf(r.mid, sub(r.end, r.mid), c.forward, [w2[0], r.grow, w2[2]]));
      const flat = Math.abs(aim[1]) > 0.85 ? c.forward.map((v) => -v) : [0, 1, 0]; put('fist' + s, frameOf(add(r.end, aim, 0.1 * scale[1]), aim, flat, scale));
      const hip = add(add(k.root, h.right, sign * 0.092), h.up, -0.07), foot = k['foot' + s], toe = k['toe' + s], ahead = [Math.sin(toe), 0, Math.cos(toe)], q = reach(hip, add(foot, [0, 0.05, 0]), LIMB.leg, add(ahead, [0, 0.25, 0])), l1 = big('leg1' + s), l2 = big('leg2' + s), fs = big('foot' + s);
      put('leg1' + s, frameOf(hip, sub(q.mid, hip), ahead, [l1[0], q.grow, l1[2]])); put('leg2' + s, frameOf(q.mid, sub(q.end, q.mid), ahead, [l2[0], q.grow, l2[2]])); const droop = clamp((foot[1] - 0.1) * 1.4, 0, 0.9); put('foot' + s, frameOf(q.end, add([0, Math.cos(droop), 0], ahead, Math.sin(droop)), add(ahead.map((v) => v * Math.cos(droop)), [0, -Math.sin(droop), 0]), fs));
    }
    S.anchor = { tail: [add(add(skull, e.up, 0.1), e.forward, -0.17), add(e.up.map((v) => v * 0.5), e.forward, -1)], sash1: [add(add(k.root, h.forward, 0.16), h.right, 0.1), add(h.forward, h.up, -1)], sash2: [add(add(k.root, h.forward, 0.15), h.right, 0.13), add(h.forward, h.right, 0.8)] }; S.sway = c.right; S.root = k.root;
  }
  // the ponytail and the sash swing all the time, and a drawing takes them as they are at that moment
  function follow(S, dt) {
    for (const tail of S.tails) {
      const [at, way] = S.anchor[tail.name], gap = tail.name === 'tail' ? 0.105 : 0.075, { pts, old } = tail, out = unit(way);
      pts.forEach((p, i) => { if (!i) return; const v = sub(p, old[i]).map((q) => clamp(q * 0.9, -0.12, 0.12)); old[i] = [...p]; const wind = Math.sin(S.t * 3.1 + i * 0.7) * 0.5 - 1.5; pts[i] = [p[0] + v[0] + wind * dt * dt * 3, p[1] + v[1] - (tail.name === 'tail' ? 5.5 : 7) * dt * dt, p[2] + v[2] + Math.sin(S.t * 2.3 + i) * dt * dt * 0.8]; });
      pts[0] = [...at]; pts[1] = mix(pts[1], add(at, out, gap), 0.5); for (let r = 0; r < 4; r++) for (let i = 1; i < pts.length; i++) { const d = sub(pts[i], pts[i - 1]), l = len(d) || 1; pts[i] = add(pts[i - 1], d, gap / l); if (pts[i][1] < 0.03) pts[i][1] = 0.03; }
    }
  }
  // after a jump to another pose, hair and sash start again from where they are tied
  function hang(S) { for (const { name, pts, old } of S.tails) { const [at, way] = S.anchor[name], d = unit(add(unit(way), [-0.5, -0.45, 0])); pts.forEach((_, i) => { pts[i] = add(at, d, i * 0.09); old[i] = [...pts[i]]; }); } }
  function redraw(S) {
    for (const { pts, geometry, n, wide, name } of S.tails) {
      const p = geometry.attributes.position, q = geometry.attributes.normal, s = geometry.attributes.soft; let v = 0;
      for (let i = 0; i < n; i++) { const t = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), x = unit(cross([0.15, 0.2, 0.97], t)), z = cross(x, t), u = i / (n - 1), r = name === 'tail' ? wide * (0.45 + 1.5 * u) * (1 - u) ** 0.62 * (i % 2 ? 1.14 : 0.92) + 0.001 : wide * (0.5 + 0.7 * u) * (i === n - 1 ? 0.6 : 1), flat = name === 'tail' ? 0.75 : 0.16; for (let j = 0; j < 7; j++, v++) { const a = (j / 7) * TAU, d = add(x.map((w) => w * Math.sin(a) * r), z, Math.cos(a) * r * flat); p.setXYZ(v, ...add(pts[i], d)); const m = unit(add(x.map((w) => w * Math.sin(a) * flat), z, Math.cos(a))); q.setXYZ(v, ...m); s.setXYZ(v, ...m); } }
      p.needsUpdate = q.needsUpdate = s.needsUpdate = true;
    }
  }

  const SWITCH = [['hold', 'Held poses', 'smooth'], ['bend', 'Bent limbs', 'rigid'], ['paint', 'Own light', 'world light'], ['ink', 'Drawn lines', 'even outline']];
  const button = (i) => ({ x: 8 + i * 157, y: H - 74, w: 153, h: 66 });
  function flip(S, P, key, value = !P[key]) { if (P[key] === value) return; P[key] = value; const field = S.canvas?.closest?.('.demo')?.querySelector(`[data-k="${key}"]`); if (field) field.checked = value; }
  const keyAt = (f) => { let i = 0; while (i + 1 < KEYS.length && STARTS[i + 1] <= f) i++; return i; };

  function update(S, dt, P, I) {
    if (!S.scene) return; const { mouse } = I, play = !I.auto, o = S.orbit; S.finger = null; S.press = S.press.map((v) => Math.max(0, v - dt * 4));
    const was = S.key; let run = true;
    if (play) {
      S.tour = -1; S.walk = 0; const slot = mouse.y >= STRIP.y && mouse.y < STRIP.y + STRIP.h;
      if (mouse.clicked) {
        S.grab = null; SWITCH.forEach(([key], i) => { const b = button(i); if (mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y - 3) { flip(S, P, key); S.press[i] = 1; } });
        if (mouse.y < VIEW) S.grab = { x: mouse.x, y: mouse.y, yaw: o.yaw, pitch: o.pitch }; else if (slot) S.scrub = true;
      }
      if (!mouse.down) { S.grab = null; S.scrub = false; }
      if (S.grab) { o.yaw = clamp(S.grab.yaw - (mouse.x - S.grab.x) * 0.009, -2.6, 2.6); o.pitch = clamp(S.grab.pitch + (mouse.y - S.grab.y) * 0.006, -0.25, 0.9); S.wait = 1.1; }
      if (S.scrub) { const i = clamp(Math.floor((mouse.x / U.W) * KEYS.length), 0, KEYS.length - 1), u = clamp((mouse.x / U.W) * KEYS.length - i, 0, 0.99); S.frame = STARTS[i] + u * KEYS[i].hold; S.wait = 1.1; S.settle = 24; }
      const turn = I.keys.has('ArrowRight') - I.keys.has('ArrowLeft'); if (turn) { o.yaw = clamp(o.yaw + turn * dt * 1.8, -2.6, 2.6); S.wait = 1.1; } if (I.pressed.has('Space')) S.wait = S.wait > 5 ? 0 : 1e9;
      ['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((code, i) => { if (I.pressed.has(code)) { flip(S, P, SWITCH[i][0]); S.press[i] = 1; } });
      if (S.wait > 0) { S.wait -= dt; run = false; }
    } else {
      if (S.tour < 0) { S.tour = 0; S.wait = 0; } const last = S.tour; S.tour += dt;
      // the tour shows the finished drawing, takes everything away, adds it back one switch at a time and walks around the held punch
      const steps = [...[0, 1, 2, 3].flatMap((i) => [[0.02, i, true], [4.6, i, false]]), [8.4, 2, true], [10.8, 3, true], [13.4, 0, true], [16, 1, true]];
      for (const [at, i, value] of steps) { const b = button(i); if (at > 5 && S.tour > at - 0.9 && S.tour < at + 0.4) S.finger = { x: b.x + b.w / 2, y: b.y + 40, press: S.tour > at - 0.1 && S.tour < at + 0.15 }; if (last < at && S.tour >= at) { flip(S, P, SWITCH[i][0], value); if (at > 1) S.press[i] = 1; } }
      const look = S.tour - 18.6; if (look > 0) { if (!S.walk && KEYS[S.key].hit === 1 && S.frame - STARTS[S.key] > 5) S.walk = 0.001; if (S.walk) { S.walk += dt; run = false; const u = S.walk; o.yaw = -1.5 * Math.sin(ease(u / 5) * Math.PI); o.pitch = 0.3 * Math.sin(ease(u / 5) * Math.PI); if (u < 5) S.finger = { x: U.W * 0.5 - o.yaw * 110, y: VIEW * 0.62, press: true }; if (u > 5) { S.walk = 0; S.tour = 9e3; run = true; } } }
      if (S.tour > 9004.5) S.tour = 0.01;
    }
    if (S.wait <= 0 && !S.walk) { o.yaw *= Math.exp(-dt * 5); o.pitch *= Math.exp(-dt * 5); }
    S.t += dt; S.sun += dt * 0.9; S.halt = !run;
    if (run) S.frame = (S.frame + dt * 60 * P.speed) % LOOP;
    S.key = keyAt(S.frame); const k = KEYS[S.key], next = KEYS[(S.key + 1) % KEYS.length], u = (S.frame - STARTS[S.key]) / k.hold, k3 = P.hold ? k : between(k, next, ease(u));
    S.pose = k3; pose(S, k3, P.bend); if (run) follow(S, dt); else if (S.settle) { if (S.key !== was) { hang(S); for (; S.settle > 0; S.settle--) follow(S, 1 / 60); } S.settle = 0; }
    if (!P.hold || S.key !== S.seenKey || S.bent !== P.bend) { redraw(S); S.seenKey = S.key; S.bent = P.bend; }
    // the toy rolls away from a hit and comes back
    if (run && S.key !== was && k.hit) { S.spin = k.hit === 1 ? 6.5 : 8; S.jolt = 1; S.flash = calm ? 0 : 0.07; }
    if (run) { S.flash = Math.max(0, S.flash - dt); S.spin += (-S.tilt * 46 - S.spin * 2.6) * dt; S.tilt = clamp(S.tilt + S.spin * dt, -0.9, 0.9); S.jolt *= Math.exp(-dt * 7); for (const l of S.leaves) { l.y -= dt * 0.35; l.x -= dt * (0.5 + 0.3 * Math.sin(S.t + l.a)); l.a += dt * 1.7; if (l.y < 0) { l.y = 4; } if (l.x < -4.5) l.x = 4.5; } }
  }

  function camera(S, P) {
    const { cam, orbit: o } = S;
    // the camera is always smooth, unless it is told to step with the boxer
    const at = P.step ? STARTS[S.key] : S.frame, i = keyAt(at), k = KEYS[i], n = KEYS[(i + 1) % KEYS.length], u = ease((at - STARTS[i]) / k.hold), near = lerp(k.hit ? 1 : 0, n.hit ? 1 : 0, u), x = lerp(k.root[0], n.root[0], u), y = lerp(k.root[1], n.root[1], u);
    const high = lerp(k.high || 0, n.high || 0, u), mid = new T.Vector3(0.66 + x * 0.36, 0.62 + y * 0.42 + high * 0.42, 0.1), r = 4.05 - near * 0.35 + high * 1.35, drift = Math.sin((at / LOOP) * TAU) * 0.09, yaw = 0.05 + drift + o.yaw, pitch = clamp(0.03 - near * 0.05 + o.pitch, -0.08, 1.2);
    const jolt = S.jolt * 0.03 * Math.sin(S.t * 90); cam.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * r + jolt, Math.max(0.12, mid.y + Math.sin(pitch) * r + jolt * 0.6), mid.z + Math.cos(yaw) * Math.cos(pitch) * r); cam.lookAt(mid); cam.updateMatrixWorld();
  }

  function light(S, P) {
    const { uniforms: u, cam } = S, view = new T.Matrix4().copy(cam.matrixWorldInverse), own = unit(S.pose.light), world = unit([Math.sin(S.sun) * 0.9, 0.42, Math.cos(S.sun) * 0.9]), set = (v, d) => { v.set(d[0], d[1], d[2]).transformDirection(view); };
    set(S.toySun.value, world); set(u.sun.value, P.paint ? own : world); u.edited.value = P.paint ? 1 : 0; u.drawn.value = P.ink ? 1 : 0; u.thick.value = P.ink ? 0.0072 : 0.0085; u.flash.value = S.flash > 0 ? 1 : 0;
  }

  // small pictures of every drawing, for the strip
  function contact(S) {
    const c = document.createElement('canvas'); c.width = 72 * KEYS.length; c.height = 100; const g = c.getContext('2d'), hide = [S.doll, S.stage.back, S.stage.ground, ...S.shadows, ...Object.values(S.arcs)], seen = hide.map((m) => m.visible); hide.forEach((m) => { m.visible = false; });
    const tails = S.tails.map((t) => t.group.visible); S.tails.forEach((t) => { t.group.visible = false; }); S.scene.background = new T.Color('#2a2440'); const keep = [S.uniforms.thick.value, S.uniforms.flash.value, S.uniforms.edited.value, S.uniforms.drawn.value]; S.uniforms.thick.value = 0.016; S.uniforms.flash.value = 0; S.uniforms.edited.value = S.uniforms.drawn.value = 1; S.uniforms.aspect.value = 0.72;
    const eye = new T.PerspectiveCamera(27, 0.72, 0.1, 50); KEYS.forEach((k, i) => { pose(S, k, true); eye.position.set(k.root[0] + 0.25, 1.1 + (k.root[1] - 0.8) * 0.8, 4.9); eye.lookAt(k.root[0] + 0.16, 0.98 + (k.root[1] - 0.8) * 0.8, 0); eye.updateMatrixWorld(); S.uniforms.sun.value.set(...unit(k.light)); g.save(); GL.render(g, S.scene, eye, i * 72, 0, 72, 100); g.restore(); });
    [S.uniforms.thick.value, S.uniforms.flash.value, S.uniforms.edited.value, S.uniforms.drawn.value] = keep; S.uniforms.aspect.value = U.W / VIEW; S.scene.background = null; hide.forEach((m, i) => { m.visible = seen[i]; }); S.tails.forEach((t, i) => { t.group.visible = tails[i]; }); return c;
  }

  function draw(ctx, S, P) {
    S.canvas = ctx.canvas; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, U.W, H);
    if (!S.scene) { U.text(ctx, 'WebGL is not available in this browser', U.W / 2, H / 2, C.bad, 14, 'center'); return; }
    S.pose ||= KEYS[0]; if (!S.thumbs) S.thumbs = contact(S); pose(S, S.pose, P.bend); camera(S, P); light(S, P);
    const k = KEYS[S.key]; for (const [name, m] of Object.entries(S.arcs)) m.visible = k.arc === name && Math.abs(S.orbit.yaw) < 0.25 && S.flash <= 0 && S.frame - STARTS[S.key] < 9;
    // the toy steps aside when the camera walks behind it
    const out = 0.86 * (1 - ease((S.orbit.yaw - 0.55) / 0.35)) + 0.001; S.doll.visible = S.shadows[1].visible = out > 0.05;
    S.doll.matrix.copy(M().makeTranslation(1.68 + S.tilt * 0.35, 0, 0.34).multiply(M().makeRotationZ(-S.tilt)).multiply(M().makeRotationY(-0.62)).multiply(M().makeScale(out, out, out))); S.shadows[1].scale.setScalar(out); S.shadows[0].position.set(S.root[0], 0.006, S.root[2]); S.shadows[0].scale.setScalar(clamp(1.35 - S.root[1] * 0.45, 0.5, 1.2)); S.shadows[1].position.set(1.68 + S.tilt * 0.35, 0.006, 0.34);
    const hot = S.flash > 0; S.stage.back.visible = S.stage.ground.visible = !hot; S.scene.background = hot ? new T.Color('#d91f3c') : null;
    GL.render(ctx, S.scene, S.cam, 0, 0, U.W, VIEW);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, U.W, VIEW); ctx.clip();
    for (const l of S.leaves) { const p = GL.toScreen([l.x, l.y, l.z], S.cam, 0, 0, U.W, VIEW); if (!p || hot) continue; const s = 5 + (l.z + 3) * 0.9; ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(l.a); ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.sin(l.a * 1.3))); ctx.fillStyle = l.z > 0 ? '#e2583f' : '#a83a52'; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s, s, 0); ctx.quadraticCurveTo(0, s, -s, 0); ctx.fill(); ctx.restore(); }
    // the burst of a hit, a drawing of its own
    const age = S.frame - STARTS[S.key], at = k.hit && age < 9 && Math.abs(S.orbit.yaw) < 0.25 && GL.toScreen(k.hit === 1 ? [1.62, 1.0, 1.0] : [1.05, 2.45, 0.3], S.cam, 0, 0, U.W, VIEW), step = Math.floor(age / 3);
    if (at && step < 2) for (const [r, c] of [[150 + step * 34, hot ? '#120a18' : '#ff5a2e'], [108 + step * 26, '#ffd24a'], [62 + step * 16, '#ffffff']]) { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + k.hit, q = i & 1 ? r * 0.46 : r * (0.62 + 0.6 * U.hash(i, k.hit + step, 3)); ctx.lineTo(at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q); } ctx.fill(); }
    else if (at) for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU + U.hash(i, 5, 3) * 0.15; if (Math.cos(a - (k.hit === 1 ? 2.9 : 2)) > 0.35) continue; const q = 135 + U.hash(i, 6, 3) * 50, far = q + 40 + U.hash(i, 7, 3) * 90, w = 0.02 + U.hash(i, 8, 3) * 0.02; ctx.fillStyle = i % 3 ? '#ffd24a' : '#ffffff'; ctx.beginPath(); ctx.moveTo(at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q); ctx.lineTo(at[0] + Math.cos(a - w) * far, at[1] + Math.sin(a - w) * far); ctx.lineTo(at[0] + Math.cos(a + w) * far, at[1] + Math.sin(a + w) * far); ctx.fill(); }
    ctx.restore();
    if (S.halt && Math.abs(S.orbit.yaw) > 0.5) { ctx.fillStyle = 'rgba(16,14,24,0.78)'; ctx.fillRect(0, VIEW - 32, U.W, 32); U.text(ctx, P.bend ? 'One held pose, from a side it was not posed for' : 'One held pose, with every limb at its real size', U.W / 2, VIEW - 10, C.ink, 17, 'center'); }

    // the strip of drawings. The width of the bar below each one is how long it stays
    const w = U.W / KEYS.length; ctx.fillStyle = C.bg2; ctx.fillRect(0, VIEW, U.W, H - VIEW); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    KEYS.forEach((key, i) => { const on = i === S.key, blend = !P.hold && i === (S.key + 1) % KEYS.length; ctx.globalAlpha = on ? 1 : blend ? 0.9 : 0.68; ctx.drawImage(S.thumbs, i * 72, 6, 72, 88, i * w + 1, STRIP.y, w - 2, 54); ctx.globalAlpha = 1; ctx.fillStyle = on ? C.accent : C.line; ctx.fillRect(i * w + 1, STRIP.y + 57, (w - 2) * clamp(key.hold / 20, 0.1, 1), 5); });
    const u = (S.frame - STARTS[S.key]) / k.hold, x = P.hold ? S.key * w : (S.key + u) * w; ctx.strokeStyle = C.accent; ctx.lineWidth = 2.5; ctx.strokeRect(clamp(x, 1, U.W - w - 1) + 1, STRIP.y - 1, w - 2, 56);
    SWITCH.forEach(([key, on, off], i) => { const b = button(i), yes = P[key], sink = S.press[i] * 3; U.shape(ctx, b.x, b.y + sink, b.w, b.h, yes ? C.grid : C.bg, yes ? C.good : C.line); U.circle(ctx, b.x + 17, b.y + 24 + sink, 6, yes ? C.good : C.line); U.text(ctx, on, b.x + 31, b.y + 30 + sink, yes ? C.ink : C.mute, 17); U.text(ctx, yes ? 'on' : off, b.x + 31, b.y + 52 + sink, yes ? C.good : C.mute, 14.5); });
    if (S.finger) { ctx.lineWidth = 2.5; U.circle(ctx, S.finger.x, S.finger.y, S.finger.press ? 11 : 15, 'rgba(255,255,255,0.35)', C.ink); }
    const all = P.hold && P.bend && P.paint && P.ink; U.captions = [{ color: all ? C.good : C.ink, caption: P.step ? 'The camera now steps with the boxer. The whole stage stutters, which is why the camera stays smooth.' : all ? 'Every frame is a pose somebody chose, bent until it reads from this side. Drag to look behind it.' : !P.hold && !P.bend ? 'A cel shader on a smooth, rigid model. It still moves like a plastic toy.' : P.hold && !P.bend ? 'The poses are held, but every limb keeps its real size. Dropping frames alone does not make a drawing.' : !P.hold ? 'The shapes are bent, but the computer still fills in the frames between them.' : !P.paint ? 'The light of the stage moves the shadows wherever it likes.' : 'The outline has one width everywhere, and the lines inside the body are missing.' }];
  }

  define('xrd-2d-look-3d', {
    h: H,
    params: [
      { k: 'hold', label: 'Held poses', type: 'bool', v: true },
      { k: 'bend', label: 'Bent limbs', type: 'bool', v: true },
      { k: 'paint', label: 'Own light and painted shadows', type: 'bool', v: true },
      { k: 'ink', label: 'Drawn lines', type: 'bool', v: true },
      { k: 'step', label: 'Step the camera too', type: 'bool', v: false },
      { k: 'speed', label: 'Speed', min: 0.1, max: 1, step: 0.05, v: 1, unit: '×' },
    ],
    play: { controls: 'drag to walk around, or flip a switch' },
    fidelity: 'live-gpu',
    hint: 'Drag the picture to freeze the boxer and walk around. From the side you can see the giant fist that looks right from the front. The four switches take the tricks away one at a time. Slide over the strip to look at each pose.',
    modelNote: 'A real 3D model, drawn by your GPU with a two-tone shader and an inside-out copy for the outline. The boxer was made for this demo, with 14 poses and 15 parts, where the game used about 500 bones per character. The light of the stage circles faster than any real one, so that you can see shadows crawl. The ponytail and the sash are simulated and then frozen with each pose, while the game’s animators posed such parts by hand.',
    init, update, draw,
    dispose(S) { if (!S.scene) return; S.scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); },
  });
})();
