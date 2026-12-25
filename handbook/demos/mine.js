// A mine built from six-sided blocks, drawn the way Descent does it: from the block you are in, out through every opening.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, H = 616, TAU = Math.PI * 2;
  const VIEW = { w: W, h: 344 }, MAP = { x: 0, y: 352, w: 336, h: 264 }, LIST = { x: 352, y: 380, w: 52, h: 29, sx: 57, sy: 32.6, across: 5, rows: 5 };
  const SLOW = { x: 352, y: 548, w: 280, h: 38 }, SCRUB = { x: 362, y: 604, w: 260 }, DEEP = 16;
  const TALL = Math.tan(0.62), WIDE = TALL * (VIEW.w / VIEW.h), FULL = [-1, -1, 1, 1];
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const inside = (m, b) => m.x >= b.x && m.x < b.x + b.w && m.y >= b.y && m.y < b.y + b.h;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = (a) => Math.hypot(...a), unit = (a) => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const middle = (points) => points.reduce((s, p) => add(s, p, 1 / points.length), [0, 0, 0]);

  // ---------------------------------------------------------------- the mine: blocks on a grid, and then the grid is bent
  // Neighbors share their corners, so the bending never opens a gap between them. Each box: x, y, z, how many blocks each way, zone.
  const BOXES = [[0, 2, 0, 2, 2, 2, 0], [2, 2, 1, 4, 1, 1, 1], [6, 2, 0, 2, 2, 2, 2], [7, 2, 2, 1, 1, 3, 1], [6, 1, 5, 2, 2, 2, 3], [3, 1, 6, 3, 1, 1, 1], [1, 0, 5, 2, 2, 2, 2], [1, 2, 5, 1, 1, 1, 1], [1, 2, 2, 1, 1, 3, 1], [1, 4, 1, 1, 2, 1, 1], [2, 5, 1, 3, 1, 1, 1], [4, 5, 2, 1, 1, 2, 3], [4, 3, 3, 1, 2, 1, 3], [4, 1, 3, 1, 2, 1, 1], [4, 1, 4, 1, 1, 2, 1], [6, 4, 1, 1, 1, 1, 1], [5, 5, 1, 2, 1, 1, 1]];
  const SIDES = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
  const FACE = [[[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]];
  const EDGES = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  function bend(i, j, k) {
    const wob = (n) => (U.hash(i * 7 + n, j * 13 + n, k * 5 + 3) - 0.5) * 2.2;
    return [i * 11 + 4.2 * Math.sin(k * 0.85 + j * 0.6) + wob(1), j * 10 + 4.4 * Math.sin(i * 0.75 + k * 0.5) + wob(2), k * 11 + 3.8 * Math.sin(i * 0.8 + j * 1.1) + wob(3)];
  }
  function dig() {
    const at = new Map(), blocks = [], key = (i, j, k) => i + j * 20 + k * 400;
    for (const [x, y, z, w, h, d, zone] of BOXES) for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) if (!at.has(key(i, j, k))) {
      const corners = []; for (let q = 0; q < 8; q++) corners.push(bend(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))); at.set(key(i, j, k), blocks.length); blocks.push({ id: blocks.length, i, j, k, zone, corners, center: middle(corners) });
    }
    for (const b of blocks) b.sides = SIDES.map(([x, y, z], s) => {
      const points = FACE[s].map(([p, q, r]) => b.corners[p + q * 2 + r * 4]), center = middle(points); let normal = unit(cross(sub(points[2], points[0]), sub(points[3], points[1]))); if (dot(normal, sub(b.center, center)) < 0) normal = normal.map((v) => -v);
      return { points, center, normal, next: at.get(key(b.i + x, b.j + y, b.k + z)) ?? -1 };
    });
    return blocks;
  }
  const BLOCKS = dig();
  function path(from, to) { const prev = new Map([[from, -1]]), queue = [from]; for (const at of queue) { if (at === to) break; for (const s of BLOCKS[at].sides) if (s.next >= 0 && !prev.has(s.next)) { prev.set(s.next, at); queue.push(s.next); } } const list = []; for (let at = to; at !== from && prev.has(at); at = prev.get(at)) list.unshift(at); return list; }

  // ---------------------------------------------------------------- the walk
  // A window is a rectangle on the screen: left, bottom, right, top, from -1 to 1.
  const cut = (a, b) => { const w = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; return w[2] - w[0] > 1e-4 && w[3] - w[1] > 1e-4 ? w : null; };
  const around = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  function outline(eye, points) { // the part of an opening in front of the eye, on the screen
    const seen = points.map((p) => { const d = sub(p, eye.at); return [dot(d, eye.right), dot(d, eye.up), dot(d, eye.ahead)]; }), out = [], near = 0.02;
    seen.forEach((a, i) => { const b = seen[(i + 1) % seen.length]; if (a[2] >= near) out.push(a); if (a[2] >= near !== b[2] >= near) { const t = (near - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), near]); } });
    return out.map(([x, y, z]) => [x / z / WIDE, y / z / TALL]);
  }
  function walk(eye, deepest, merge) {
    const list = [{ block: eye.block, window: FULL, deep: 0, open: false }], entry = new Map([[eye.block, list[0]]]), waiting = [list[0]], steps = [{ kind: 'start', block: eye.block, window: FULL, count: 1 }]; let tested = 0;
    while (waiting.length && steps.length < 600) {
      const here = waiting.shift(); here.open = true; if (here.deep >= deepest) continue;
      for (const side of BLOCKS[here.block].sides) {
        if (side.next < 0) continue; const height = dot(sub(eye.at, side.center), side.normal); tested++;
        if (height < 0 && here.deep) continue; // this opening faces away
        let shape = null, window = here.window;
        if (height > 0.7 || here.deep) { shape = outline(eye, side.points); if (shape.length < 3) continue; const xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]); window = cut(here.window, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]); if (!window) continue; }
        const known = entry.get(side.next);
        if (!known) { const fresh = { block: side.next, window, deep: here.deep + 1, open: false }; list.push(fresh); entry.set(side.next, fresh); waiting.push(fresh); steps.push({ kind: 'new', block: side.next, window, from: here.window, shape, count: list.length }); continue; }
        if (!merge) continue; const wider = around(known.window, window); if (wider.every((v, i) => Math.abs(v - known.window[i]) < 1e-3)) continue;
        steps.push({ kind: 'wider', block: side.next, window: wider, old: known.window, from: here.window, shape, count: list.length }); known.window = wider; if (known.open) { known.open = false; waiting.push(known); }
      }
    }
    return { list, entry, steps, tested };
  }

  // ---------------------------------------------------------------- what the walls look like
  const SIZE = 64, rock = (x, y, s) => { const wrap = (v, n) => ((v % n) + n) % n, n = (u, v, f, q) => { const i = Math.floor(u * f), j = Math.floor(v * f), a = smooth(u * f - i), b = smooth(v * f - j), h = (p, r) => U.hash(wrap(p, f), wrap(r, f), q); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }; const u = x / SIZE, v = y / SIZE; return n(u, v, 4, s) * 0.5 + n(u, v, 9, s + 1) * 0.3 + n(u, v, 24, s + 2) * 0.2; };
  const bump = (h, x, y) => clamp(0.5 + (h(x, y) - h(x - 1, y - 1)) * 3.4 + (h(x, y) - 0.5) * 0.7, 0, 1.25), rim = (x, y, w, h) => (x === 0 || y === 0 ? 0.25 : x === 1 || y === 1 ? 1.25 : x === w - 1 || y === h - 1 ? 0.5 : 0);
  const STUFF = [ // red, green, blue, and how much it shines by itself
    (x, y) => { const v = bump((p, q) => rock(p, q, 3), x, y); return [v, v * 0.94, v * 0.88, 0]; },
    (x, y) => { const px = x % 32, py = y % 32, r = rim(px, py, 32, 32), rivet = [5, 26].some((a) => [5, 26].some((b) => Math.hypot(px - a, py - b) < 1.8)), v = r || (rivet ? 1.2 : 0.72 + (rock(x, y, 9) - 0.5) * 0.35 + ((x + y * 3) % 7 === 0 ? 0.04 : 0)); return [v * 0.94, v, v * 1.06, 0]; },
    (x, y) => { if (y > 22 && y < 42) { if (y === 23 || y === 41) return [0.1, 0.1, 0.1, 0]; const on = (x + y) % 16 < 8, v = 0.9 + (rock(x, y, 5) - 0.5) * 0.5; return on ? [1.15 * v, 0.8 * v, 0.15 * v, 0.12] : [0.12, 0.12, 0.14, 0]; } const v = rim(x % 64, y < 32 ? y : y - 42, 64, 22) || 0.68 + (rock(x, y, 12) - 0.5) * 0.4; return [v, v, v, 0]; },
    (x, y) => { const dx = Math.abs(x - 31.5), dy = Math.abs(y - 31.5), m = Math.max(dx, dy); if (m > 26) { const v = 0.6 + (rock(x, y, 7) - 0.5) * 0.3; return [v, v, v, 0]; } if (m > 22) return [0.2, 0.2, 0.2, 0.1]; const v = 0.86 + 0.24 * (1 - m / 22) - (x % 11 === 0 ? 0.3 : 0); return [v, v, v, 1]; },
    (x, y) => { const h = (p, q) => rock(p, q, 21), v = bump(h, x, y); let near = 9, tone = 0; for (let k = 0; k < 9; k++) { const cx = U.hash(k, 1, 4) * 56 + 4, cy = U.hash(k, 2, 4) * 50 + 7, d = Math.abs(x - cx) * 0.95 + Math.abs(y - cy) * 0.5; if (d < 4.6 && d < near) { near = d; tone = x < cx ? 1.2 : 0.72; } } return near < 9 ? [tone * 0.7, tone * 1.15, tone * 1.25, 0.75] : [v * 0.95, v * 0.86, v, 0]; },
    (x, y) => { const p = x % 16, tube = Math.sin(((p + 0.5) / 16) * Math.PI), band = y % 32 < 5, v = 0.2 + tube * (band ? 1.05 : 0.8) + (rock(x, y, 15) - 0.5) * 0.18; return band ? [v * 1.1, v * 0.8, v * 0.5, 0] : [v * 0.86, v * 0.95, v, 0]; },
  ];
  const ZONES = [ // tint of the walls, color of the lamps, and which stuff goes where
    { tint: [0.62, 0.78, 1], lamp: [0.65, 0.85, 1], walls: [1, 1, 5, 2] }, { tint: [1, 0.66, 0.46], lamp: [1, 0.62, 0.3], walls: [0, 0, 0, 2, 5] },
    { tint: [0.5, 0.95, 0.78], lamp: [0.35, 1, 0.75], walls: [1, 0, 1, 5] }, { tint: [0.86, 0.6, 1], lamp: [0.9, 0.45, 1], walls: [4, 4, 0] },
  ];
  const VERTEX = `in vec3 aLight; in vec3 aUv; in float aBlock; uniform vec4 uWindow[${BLOCKS.length}]; uniform float uShow[${BLOCKS.length}]; out vec3 vLight, vUv, vAt, vNormal; out vec4 vClip; flat out vec4 vWindow; flat out float vShow;
    void main() { int b = int(aBlock + 0.5); vWindow = uWindow[b]; vShow = uShow[b]; vLight = aLight; vUv = aUv; vNormal = normal; vec4 p = viewMatrix * vec4(position, 1.0); vAt = p.xyz; vClip = projectionMatrix * p; gl_Position = vShow > 0.0 ? vClip : vec4(3.0, 3.0, 3.0, 1.0); }`;
  const WINDOWED = 'vec2 s = vClip.xy / vClip.w; if (s.x < vWindow.x || s.y < vWindow.y || s.x > vWindow.z || s.y > vWindow.w) discard;';
  const HEAD = 'float d = length(vAt); vec2 off = vAt.xy / max(0.01, -vAt.z); float beam = (0.35 + 0.65 * smoothstep(1.1, 0.15, length(off))) / (1.0 + d * d * 0.0042);';
  const FRAGMENT = `precision highp sampler2DArray; uniform sampler2DArray uStuff; in vec3 vLight, vUv, vAt, vNormal; in vec4 vClip; flat in vec4 vWindow; flat in float vShow; out vec4 color;
    void main() { ${WINDOWED} ${HEAD} vec4 t = texture(uStuff, vUv); vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt))); float square = 0.35 + 0.65 * abs(dot(face, normalize(vAt)));
      vec3 c = t.rgb * (vLight * (1.0 + t.a * 1.4) + vec3(1.0, 0.95, 0.84) * beam * square * 1.05) * mix(0.35, 1.0, exp(-d * 0.012)); color = vec4(pow(c, vec3(0.88)) * vShow, 1.0); }`;
  const MOLE_VERTEX = 'in vec3 aLight; uniform vec4 uAt; uniform float uShow; out vec3 vLight, vNormal, vAt; out vec4 vClip; flat out vec4 vWindow; flat out float vShow; void main() { vWindow = uAt; vShow = uShow; vLight = aLight; vNormal = normalize(mat3(modelViewMatrix) * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vAt = p.xyz; vClip = projectionMatrix * p; gl_Position = vClip; }';
  const MOLE = `in vec3 vLight, vNormal, vAt; in vec4 vClip; flat in vec4 vWindow; flat in float vShow; out vec4 color; void main() { ${WINDOWED} float l = 0.7 + 0.65 * max(0.0, dot(normalize(vNormal), normalize(vec3(0.3, 0.6, 0.7)))); color = vec4(vLight * l * exp(length(vAt) * -0.006) * vShow, 1.0); }`;
  const BUBBLE = `in vec3 vLight, vNormal, vAt; in vec4 vClip; flat in vec4 vWindow; flat in float vShow; out vec4 color; void main() { ${WINDOWED} vec3 n = normalize(vNormal); float r = 1.0 - abs(dot(n, normalize(vAt))), shine = smoothstep(0.93, 0.99, dot(n, normalize(vec3(-0.45, 0.6, 0.66)))); color = vec4((vec3(0.35, 0.85, 1.0) * pow(r, 2.2) * 0.9 + shine) * vShow, 1.0); }`;

  function wallMesh() {
    const layers = new Uint8Array(SIZE * SIZE * 4 * STUFF.length); STUFF.forEach((fn, l) => { for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) fn(x, y).forEach((v, c) => { layers[(l * SIZE * SIZE + y * SIZE + x) * 4 + c] = clamp(c < 3 ? v * 200 : v * 255, 0, 255); }); });
    const stuff = Object.assign(new T.Texture(), { isDataArrayTexture: true, image: { data: layers, width: SIZE, height: SIZE, depth: STUFF.length }, wrapR: T.ClampToEdgeWrapping, flipY: false, unpackAlignment: 1, layerUpdates: new Set(), magFilter: T.NearestFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true }); stuff.needsUpdate = true;
    const lamps = [], made = []; for (const b of BLOCKS) b.sides.forEach((s, i) => { if (s.next >= 0) return; const h = U.hash(b.id, i, 77), zone = ZONES[b.zone], lamp = i === 3 ? h < 0.62 : h < 0.09; if (lamp) lamps.push({ at: add(s.center, s.normal, 1.2), color: zone.lamp, block: b.id }); made.push({ b, s, zone, layer: lamp ? 3 : zone.walls[Math.floor(U.hash(b.id, i, 31) * zone.walls.length)] }); });
    const reach = BLOCKS.map((b) => { const far = new Map([[b.id, 0]]), queue = [b.id]; for (const q of queue) if (far.get(q) < 3) for (const s of BLOCKS[q].sides) if (s.next >= 0 && !far.has(s.next)) { far.set(s.next, far.get(q) + 1); queue.push(s.next); } return lamps.filter((l) => far.has(l.block)); });
    const data = { position: [], normal: [], aLight: [], aUv: [], aBlock: [] }, N = 4;
    for (const { b, s, zone, layer } of made) {
      const grid = []; for (let v = 0; v <= N; v++) for (let u = 0; u <= N; u++) {
        const p = s.points, at = [0, 1, 2].map((c) => lerp(lerp(p[0][c], p[1][c], u / N), lerp(p[3][c], p[2][c], u / N), v / N)), light = [0.1, 0.1, 0.12];
        for (const l of reach[b.id]) { const to = sub(l.at, at), d = long(to), k = (0.18 + 0.82 * Math.max(0, dot(to, s.normal) / (d || 1))) * 1.5 / (1 + d * d * 0.022); for (let c = 0; c < 3; c++) light[c] += l.color[c] * k; }
        grid.push({ at, light: light.map((v, c) => Math.min(1.5, v) * zone.tint[c]), uv: [u / N, v / N, layer] });
      }
      for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const a = v * (N + 1) + u; for (const q of [a, a + 1, a + N + 2, a, a + N + 2, a + N + 1]) { const g = grid[q]; data.position.push(...g.at); data.normal.push(...s.normal); data.aLight.push(...(layer === 3 ? ZONES[b.zone].lamp.map((c) => c * 0.75) : g.light)); data.aUv.push(...g.uv); data.aBlock.push(b.id); } }
    }
    const geometry = new T.BufferGeometry(); for (const [name, list] of Object.entries(data)) geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(list), name === 'aBlock' ? 1 : 3));
    const material = new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: VERTEX, fragmentShader: FRAGMENT, side: T.DoubleSide, uniforms: { uStuff: { value: stuff }, uWindow: { value: new Float32Array(BLOCKS.length * 4) }, uShow: { value: new Float32Array(BLOCKS.length) } } });
    const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false; return mesh;
  }
  function ball(data, at, r, color, steps = 10) { const point = (i, j) => { const a = (i / steps) * TAU, b = (j / steps) * Math.PI; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; }; for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) for (const [p, q] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { const n = point(i + p, j + q); data.position.push(at[0] + n[0] * r[0], at[1] + n[1] * r[1], at[2] + n[2] * r[2]); data.normal.push(...unit([n[0] / r[0], n[1] / r[1], n[2] / r[2]])); data.aLight.push(...color); } }
  const solid = (data) => { const g = new T.BufferGeometry(); for (const [name, list] of Object.entries(data)) g.setAttribute(name, new T.BufferAttribute(new Float32Array(list), 3)); return g; };
  function moleShapes() { // it looks along +z
    const d = { position: [], normal: [], aLight: [] }, fur = [0.5, 0.36, 0.34], pink = [1, 0.62, 0.62], hat = [1, 0.78, 0.12]; ball(d, [0, -0.15, 0], [0.72, 0.8, 0.66], fur, 14); ball(d, [0, -0.35, 0.28], [0.46, 0.5, 0.44], [0.86, 0.72, 0.62], 12); ball(d, [0, 0.12, 0.6], [0.27, 0.22, 0.34], [0.86, 0.72, 0.62]); ball(d, [0, 0.18, 0.93], [0.13, 0.11, 0.11], [1, 0.4, 0.5]);
    for (const s of [-1, 1]) { ball(d, [s * 0.27, 0.32, 0.56], [0.12, 0.15, 0.1], [0.06, 0.05, 0.1]); ball(d, [s * 0.24, 0.37, 0.655], [0.04, 0.05, 0.03], [1.6, 1.6, 1.6]); ball(d, [s * 0.8, -0.05 + s * 0.12, 0.25], [0.26, 0.2, 0.14], pink); ball(d, [s * 0.36, -0.92, 0.25], [0.2, 0.13, 0.3], pink); }
    ball(d, [0, 0.56, 0], [0.64, 0.42, 0.62], hat, 14); ball(d, [0, 0.5, 0.06], [0.78, 0.08, 0.8], [0.9, 0.62, 0.08], 14); ball(d, [0, 0.72, 0.56], [0.17, 0.17, 0.12], [1.9, 1.9, 1.5]);
    const b = { position: [], normal: [], aLight: [] }; ball(b, [0, 0, 0], [1.45, 1.45, 1.45], [1, 1, 1], 24); return [solid(d), solid(b)];
  }
  let world = null;
  function build() {
    if (world || !GL.ok()) return world; const scene = new T.Scene(), walls = wallMesh(), [shape, skin] = moleShapes(); scene.add(walls); scene.background = new T.Color(0);
    const moles = HOMES.map(() => { const uniforms = { uAt: { value: new Float32Array(4) }, uShow: { value: 0 } }, make = (g, fragmentShader, more) => { const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: MOLE_VERTEX, fragmentShader, uniforms, ...more })); m.frustumCulled = false; scene.add(m); return m; }; return { uniforms, body: make(shape, MOLE), bubble: make(skin, BUBBLE, { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 201 }) }; });
    const camera = new T.PerspectiveCamera((Math.atan(TALL) * 360) / Math.PI, VIEW.w / VIEW.h, 0.05, 400); return (world = { scene, walls, moles, camera });
  }

  // ---------------------------------------------------------------- the ship. Its attitude is three directions, and none of them is "up" for good
  const find = (i, j, k) => Math.max(0, BLOCKS.findIndex((b) => b.i === i && b.j === j && b.k === k)), HOMES = [[4, 2, 1], [7, 3, 0], [7, 1, 6], [2, 0, 6], [4, 4, 3], [1, 5, 1]].map((p) => find(...p));
  const spin = (a, b, t) => { const c = Math.cos(t), s = Math.sin(t); return [add(a.map((v) => v * c), b, s), add(b.map((v) => v * c), a, -s)]; };
  function turn(e, pitch, yaw, roll) { [e.ahead, e.up] = spin(e.ahead, e.up, pitch); [e.ahead, e.right] = spin(e.ahead, e.right, yaw); [e.right, e.up] = spin(e.right, e.up, roll); e.ahead = unit(e.ahead); e.right = unit(cross(e.ahead, e.up)); e.up = cross(e.right, e.ahead); }
  function nearest(p, a, b, c) { // the point of a triangle nearest to p
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a; const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)); const k = 1 / (va + vb + vc); return add(add(a, ab, vb * k), ac, vc * k);
  }
  function bounce(e, r = 2.6) { // keep the ship off the walls of its block and of the blocks next door
    const near = [e.block, ...BLOCKS[e.block].sides.map((s) => s.next).filter((n) => n >= 0)];
    const from = e.at; for (let k = 0; k < 2; k++) for (const n of near) for (const s of BLOCKS[n].sides) if (s.next < 0) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) { const q = nearest(e.at, s.points[a], s.points[b], s.points[c]), d = sub(e.at, q), l = long(d); if (l < r && l > 1e-6) e.at = add(e.at, d, (r - l) / l); }
    return long(sub(e.at, from));
  }
  function settle(e) { // step into the next block when an opening has been crossed
    for (let k = 0; k < 6; k++) { let to = -1; for (const s of BLOCKS[e.block].sides) if (s.next >= 0 && dot(sub(e.at, s.center), s.normal) < 0) to = s.next; if (to < 0 || to === e.before && k > 2) return; e.before = e.block; e.block = to; }
  }

  // ---------------------------------------------------------------- play
  const TOUR = [[0, {}], [7, { slow: true }], [24, {}], [30, { depth: 2, hold: true }], [35.5, { merge: false, hold: true, windows: true }], [42, {}]], ROUND = 48;
  function sync(S, P) { const host = S.canvas?.closest?.('.demo'); if (!host) return; for (const k of ['depth', 'merge', 'windows']) { const f = host.querySelector(`[data-k="${k}"]`); if (!f) continue; if (f.type === 'checkbox') f.checked = P[k]; else { f.value = P[k]; f.dataset.fill = `${((P[k] - 1) / (DEEP - 1)) * 100}%`; const b = f.closest('.dp')?.querySelector('b'); if (b) b.textContent = P[k]; } } }
  const area = (w) => (w[2] - w[0]) * (w[3] - w[1]);
  const freeze = (S, on) => { S.slow = on; S.q = 0; S.drag = false; };
  const length = (S) => { const n = S.seen.steps.length; return { listing: clamp(n * 0.5, 4, 12), drawing: 3 }; };
  function update(S, dt, P, I) {
    S.t += dt; const { mouse, keys } = I, play = !I.auto, e = S.eye; let hold = S.slow;
    if (play) {
      if (S.tour) { S.tour = false; if (S.set !== TOUR[0][1]) { Object.assign(P, { depth: DEEP, merge: true, windows: false }); sync(S, P); } S.set = TOUR[0][1]; } S.idle = 0;
      if (mouse.clicked) {
        if (inside(mouse, SLOW)) freeze(S, !S.slow); else if (S.slow && mouse.y < VIEW.h) freeze(S, false); if (S.slow && mouse.x > SCRUB.x - 14 && mouse.y > SCRUB.y - 16) S.drag = true;
        const i = Math.floor((mouse.x - LIST.x) / LIST.sx) + Math.floor((mouse.y - LIST.y) / LIST.sy) * LIST.across; if (mouse.x > LIST.x && mouse.y > LIST.y && mouse.y < LIST.y + LIST.sy * LIST.rows && S.seen.list[i]) S.pick = S.pick === S.seen.list[i].block ? -1 : S.seen.list[i].block;
        if (inside(mouse, MAP)) S.grab = [mouse.x, mouse.y];
      }
      if (S.slow && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space'].some((k) => keys.has(k))) freeze(S, false);
      if (!mouse.down) S.drag = S.grab = null; if (S.drag) S.q = clamp((mouse.x - SCRUB.x) / SCRUB.w, 0, 1); if (S.grab) { S.spin += (mouse.x - S.grab[0]) * 0.012; S.tilt = clamp(S.tilt + (mouse.y - S.grab[1]) * 0.01, -1.4, 1.4); S.grab = [mouse.x, mouse.y]; } hold = S.slow;
    } else if (S.tour) {
      S.lesson += dt; const at = S.lesson % ROUND; let set = TOUR[0][1]; for (const [when, change] of TOUR) if (at >= when) set = change;
      if (set !== S.set) { // wait for a view that shows the point
        const all = walk(e, DEEP, true), deep = (d) => all.list.reduce((n, x) => n + (x.deep === d ? area(x.window) : 0), 0), first = set.merge === false && walk(e, DEEP, false).entry, ask = 1 - S.wait / 16;
        const wide = first ? all.list.reduce((n, x) => n + area(x.window) - (first.has(x.block) ? area(first.get(x.block).window) : 0), 0) > 0.95 * ask : set.depth || set.slow ? (ask < 0.2 || BLOCKS[e.block].sides.filter((x) => x.next >= 0).length === 2) && deep(3) > 1.2 * ask && all.list.length >= 9 * ask && (ask < 0.4 || all.list.some((x) => x.deep === 3 && cut(x.window, [-0.15, -0.15, 0.15, 0.15]))) : true;
        S.wait += dt; if (wide) { S.wait = 0; S.set = set; freeze(S, Boolean(set.slow)); Object.assign(P, { depth: DEEP, merge: true, windows: false }, { ...(set.depth && { depth: set.depth }), ...(set.merge === false && { merge: false }), ...(set.windows && { windows: true }) }); sync(S, P); } else S.lesson -= dt;
      }
      hold = S.slow || S.set.hold;
    } else if (!S.slow && (S.idle += dt) > 16) { S.tour = true; S.lesson = 0; S.set = null; }

    let pitch = 0, yaw = 0, roll = 0, go = 0;
    if (play) {
      const k = (c) => (keys.has(c) ? 1 : 0); pitch = k('ArrowUp') - k('ArrowDown'); yaw = k('ArrowRight') - k('ArrowLeft'); roll = k('KeyA') - k('KeyD'); go = Math.max(k('KeyW'), k('Space')) - k('KeyS');
      if (mouse.down && mouse.y < VIEW.h && !S.slow) { const x = (mouse.x / VIEW.w) * 2 - 1, y = 1 - (mouse.y / VIEW.h) * 2, soft = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.1) * 1.5; yaw = clamp(soft(x), -1, 1) * 0.8; pitch = clamp(soft(y), -1, 1) * 0.8; go = 1 - Math.min(0.7, Math.hypot(x, y) * 0.6); }
      if (go > 0) { // a helping hand: the ship drifts toward the opening it is flying at
        let best = 0.35, aim = null; for (const s of BLOCKS[e.block].sides) if (s.next >= 0) { const d = unit(sub(add(s.center, s.normal, -2), e.at)), z = dot(d, e.ahead); if (z > best) { best = z; aim = d; } }
        if (aim) { const help = (input, side) => input * 0.9 + clamp(Math.atan2(dot(aim, side), dot(aim, e.ahead)) * 1.6, -0.55, 0.55) * (1 - Math.min(1, Math.abs(input) * 1.4)); yaw = help(yaw, e.right); pitch = help(pitch, e.up); }
      }
    } else if (!hold) {
      const goals = S.moles.map((m, i) => (m.home ? null : { i, way: path(e.block, HOMES[i]) })).filter(Boolean).sort((a, b) => a.way.length - b.way.length), goal = goals[0];
      if (goal) { const next = goal.way[0], side = next === undefined ? null : BLOCKS[e.block].sides.find((s) => s.next === next), aim = side ? add(side.center, side.normal, -2.5) : S.moles[goal.i].at, d = sub(aim, e.at), x = dot(d, e.right), y = dot(d, e.up), z = dot(d, e.ahead); yaw = clamp(Math.atan2(x, z) * 2.2, -1, 1); pitch = clamp(Math.atan2(y, Math.hypot(x, z)) * 2.2, -1, 1); go = Math.max(0.08, z / (long(d) || 1)) ** 2 * 0.85; } roll = 0.12 + yaw * 0.3;
    }
    const ease = 1 - Math.exp(-dt * 6); S.rate = [pitch * 1.5, yaw * 1.7, roll * 1.5].map((v, i) => lerp(S.rate[i], hold ? 0 : v, ease)); S.speed = lerp(S.speed, hold ? 0 : go * 17, 1 - Math.exp(-dt * 3));
    if (!hold) { turn(e, S.rate[0] * dt, S.rate[1] * dt, S.rate[2] * dt); e.at = add(e.at, e.ahead, S.speed * dt); settle(e); const hit = bounce(e); settle(e); if (hit > 0.001) S.speed *= Math.exp(-dt * 5); S.spin += dt * 0.12; }
    S.moles.forEach((m, i) => { m.at = add(BLOCKS[HOMES[i]].center, [Math.sin(S.t * 0.7 + i) * 0.7, Math.sin(S.t * 0.9 + i * 2) * 0.7, Math.cos(S.t * 0.6 + i) * 0.7]); if (!m.home && long(sub(m.at, e.at)) < 3.6) { m.home = S.t; S.saved.push(i); } });
    if (S.saved.length === S.moles.length && S.t - S.moles[S.saved.at(-1)].home > 3) { S.saved = []; S.moles.forEach((m) => { m.home = 0; }); }
    S.seen = walk(e, P.depth, P.merge); if (!S.seen.entry.has(S.pick)) S.pick = -1;
    if (S.slow && !S.drag && !(play && mouse.down)) { const { listing, drawing } = length(S); S.q = Math.min(1, S.q + dt / (listing + drawing)); }
  }

  // ---------------------------------------------------------------- the picture
  const hue = (deep, a = 1) => `hsla(${(8 + deep * 27) % 360}, 90%, 64%, ${a})`;
  const stage = (S) => { // where the slow drawing has got to
    const n = S.seen.steps.length, { listing, drawing } = length(S), t = S.q * (listing + drawing), at = Math.min(n - 1, Math.floor((t / listing) * n)); return { step: S.seen.steps[at], count: S.seen.steps[at].count, at, part: smooth(((t / listing) * n) % 1), drawn: t <= listing ? 0 : Math.ceil(((t - listing) / drawing) * 1.08 * S.seen.list.length) };
  };
  function show(ctx, S, P, now) {
    const w = build(); if (!w) return GL.render(ctx, null, null, 0, 0, VIEW.w, VIEW.h); const { list } = S.seen, e = S.eye, u = w.walls.material.uniforms, n = list.length, on = u.uShow.value.fill(0);
    const windows = new Map(); if (now && !now.drawn) S.seen.steps.slice(0, now.at + 1).forEach((s) => windows.set(s.block, s.window)); else list.forEach((x) => windows.set(x.block, x.window));
    list.forEach((x, i) => { const win = windows.get(x.block); if (!win) return; u.uWindow.value.set(win, x.block * 4); on[x.block] = !now || i >= n - now.drawn ? 1 : 0.24; });
    const m = new T.Matrix4(); m.makeBasis(new T.Vector3(...e.right), new T.Vector3(...e.up), new T.Vector3(...e.ahead.map((v) => -v))); w.camera.position.set(...e.at); w.camera.quaternion.setFromRotationMatrix(m);
    w.scene.background.set(!now && (P.depth < DEEP || !P.merge) ? '#6e0f2a' : '#000000');
    w.moles.forEach((mole, i) => { const block = HOMES[i], home = S.moles[i].home, visible = !home && on[block] > 0; mole.body.visible = mole.bubble.visible = visible; if (!visible) return; mole.uniforms.uAt.value.set(windows.get(block)); mole.uniforms.uShow.value = on[block]; for (const q of [mole.body, mole.bubble]) { q.position.set(...S.moles[i].at); q.scale.setScalar(1.15); } const front = unit(add(sub(e.at, S.moles[i].at), e.right, Math.sin(S.t * 0.8 + i) * 2.5)), [up] = spin(e.up, e.right, Math.sin(S.t * 0.6 + i * 2) * 0.7), side = unit(cross(up, front)); m.makeBasis(new T.Vector3(...side), new T.Vector3(...cross(front, side)), new T.Vector3(...front)); mole.body.quaternion.setFromRotationMatrix(m); });
    GL.render(ctx, w.scene, w.camera, 0, 0, VIEW.w, VIEW.h);
  }
  const px = (x) => ((x + 1) / 2) * VIEW.w, py = (y) => ((1 - y) / 2) * VIEW.h;
  function frame(ctx, w, color, width, fill) { const x = px(w[0]), y = py(w[3]), ww = px(w[2]) - x, hh = py(w[1]) - y, i = width / 2; if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, ww, hh); } ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(x + i, y + i, Math.max(1, ww - width), Math.max(1, hh - width)); }
  function face(ctx, x, y, s, on) { const oval = (c, a, b, r, q = r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x + a * s, y + b * s, r * s, q * s, 0, 0, TAU); ctx.fill(); }; ctx.globalAlpha = on ? 1 : 0.35; oval(on ? '#805c56' : '#50525c', 0, 0.2, 1, 0.95); oval(on ? '#dcb89e' : '#74767f', 0, 0.5, 0.55, 0.42); oval(on ? '#ff6680' : '#9a9ca4', 0, 0.3, 0.2, 0.15); for (const q of [-1, 1]) oval('#100d18', q * 0.42, 0.02, 0.15, 0.2); ctx.fillStyle = on ? '#ffc71f' : '#74767f'; ctx.beginPath(); ctx.ellipse(x, y - 0.25 * s, s, 0.85 * s, 0, Math.PI, TAU); ctx.fill(); ctx.fillRect(x - 1.15 * s, y - 0.3 * s, 2.3 * s, 0.2 * s); oval(on ? '#fffbe0' : '#a9abb3', 0, -0.62, 0.24); ctx.globalAlpha = 1; }
  function map(ctx, S, now) {
    const { x, y, w, h } = MAP, ca = Math.cos(S.spin), sa = Math.sin(S.spin), cb = Math.cos(S.tilt), sb = Math.sin(S.tilt), mid = S.mid, to = (p) => { const d = sub(p, mid), a = d[0] * ca - d[2] * sa, b = d[0] * sa + d[2] * ca, up = d[1] * cb - b * sb, z = d[1] * sb + b * cb, k = 420 / (240 + z); return [x + w / 2 + a * k * 1.26, y + h / 2 - up * k * 1.26, z]; };
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = C.bg2; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); for (const b of BLOCKS) { const p = b.corners.map(to); for (const [i, j] of EDGES) { ctx.moveTo(p[i][0], p[i][1]); ctx.lineTo(p[j][0], p[j][1]); } } ctx.stroke();
    const shown = S.seen.list.slice(0, now ? now.count : undefined).map((e) => ({ e, b: BLOCKS[e.block], z: to(BLOCKS[e.block].center)[2] })).sort((a, b) => b.z - a.z);
    for (const { e, b } of shown) { const hot = e.block === (now && !now.drawn ? now.step.block : S.pick), p = b.corners.map(to); ctx.fillStyle = hue(e.deep, hot ? 0.75 : 0.2); ctx.strokeStyle = hot ? C.ink : hue(e.deep, 0.95); ctx.lineWidth = hot ? 2.4 : 1.3; ctx.beginPath(); for (const f of FACE) { const q = f.map(([i, j, k]) => p[i + j * 2 + k * 4]), turnOf = (q[2][0] - q[0][0]) * (q[3][1] - q[1][1]) - (q[2][1] - q[0][1]) * (q[3][0] - q[1][0]); if (turnOf > 0) continue; q.forEach(([a, c], i) => (i ? ctx.lineTo(a, c) : ctx.moveTo(a, c))); ctx.closePath(); } ctx.fill(); ctx.stroke(); }
    S.moles.forEach((m) => { if (!m.home) { const [a, b] = to(m.at); face(ctx, a, b, 6, true); } });
    const e = S.eye, a = to(e.at), tip = to(add(e.at, e.ahead, 11)), l = to(add(add(e.at, e.ahead, -4), e.right, -5)), r = to(add(add(e.at, e.ahead, -4), e.right, 5)), fin = to(add(add(e.at, e.ahead, -4), e.up, 4)); ctx.fillStyle = C.ink; ctx.strokeStyle = C.bg; ctx.lineWidth = 1.2; for (const [p, q] of [[l, r], [a, fin]]) { ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  function draw(ctx, S, P) {
    S.canvas = ctx.canvas; if (!S.synced && S.tour) { sync(S, P); S.synced = true; }
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); const now = S.slow ? stage(S) : null, { list, tested } = S.seen; show(ctx, S, P, now);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VIEW.w, VIEW.h); ctx.clip();
    if (now) {
      if (!now.drawn) { const { step } = now; S.seen.steps.slice(1, now.at).forEach((s) => frame(ctx, s.window, hue(S.seen.entry.get(s.block).deep, 0.4), 1.2)); if (step.from) frame(ctx, step.from, C.ink, 2); if (step.shape) { ctx.strokeStyle = C.yellow; ctx.lineWidth = 2.5; ctx.beginPath(); step.shape.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y)))); ctx.closePath(); ctx.stroke(); } if (step.old) frame(ctx, step.old, C.info, 2.5); frame(ctx, step.window, C.accent, 4, area(step.window) < 2.4 && C.accent + '30'); }
      else if (now.drawn < list.length) frame(ctx, list[list.length - now.drawn].window, C.accent, 3);
    } else { if (P.windows) for (const e of list) if (e.deep) frame(ctx, e.window, hue(e.deep, 0.9), 1.6); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(VIEW.w / 2, VIEW.h / 2, 9, 0, TAU); ctx.moveTo(VIEW.w / 2 - 18, VIEW.h / 2); ctx.lineTo(VIEW.w / 2 - 12, VIEW.h / 2); ctx.moveTo(VIEW.w / 2 + 12, VIEW.h / 2); ctx.lineTo(VIEW.w / 2 + 18, VIEW.h / 2); ctx.stroke(); }
    const pick = S.pick >= 0 && S.seen.entry.get(S.pick); if (pick && !now) frame(ctx, pick.window, C.ink, 3, 'rgba(255,255,255,.12)');
    U.shape(ctx, VIEW.w - 176, 8, 168, 32, C.bg, C.line); S.moles.forEach((m, i) => { const at = S.saved.indexOf(i), hop = at >= 0 ? Math.max(0, 1 - (S.t - m.home) * 1.6) : 0; face(ctx, VIEW.w - 160 + i * 27, 25 - hop * 8, 9 + hop * 5, m.home); });
    ctx.restore(); map(ctx, S, now);
    const count = now ? now.count : list.length; U.text(ctx, now?.drawn ? 'Draw the list from its end' : `${count} of ${BLOCKS.length} blocks on the list`, LIST.x, 369, C.ink, 15.5);
    for (let i = list.length; i < LIST.across * LIST.rows; i++) { ctx.fillStyle = C.bg2; ctx.fillRect(LIST.x + (i % LIST.across) * LIST.sx, LIST.y + Math.floor(i / LIST.across) * LIST.sy, LIST.w, LIST.h); }
    list.slice(0, LIST.across * LIST.rows).forEach((e, i) => {
      const x = LIST.x + (i % LIST.across) * LIST.sx, y = LIST.y + Math.floor(i / LIST.across) * LIST.sy, there = !now || i < now.count, w = now && !now.drawn ? S.seen.steps.slice(0, now.at + 1).findLast((s) => s.block === e.block)?.window : e.window, done = !now || !now.drawn || i >= list.length - now.drawn; ctx.fillStyle = C.bg2; ctx.fillRect(x, y, LIST.w, LIST.h); if (!there || !w) return;
      ctx.fillStyle = hue(e.deep, done ? 1 : 0.28); ctx.fillRect(x + ((w[0] + 1) / 2) * LIST.w, y + ((1 - w[3]) / 2) * LIST.h, Math.max(1.5, ((w[2] - w[0]) / 2) * LIST.w), Math.max(1.5, ((w[3] - w[1]) / 2) * LIST.h)); const hot = e.block === (now ? (now.drawn ? list[Math.max(0, list.length - now.drawn)].block : now.step.block) : S.pick); ctx.strokeStyle = hot ? C.ink : C.line; ctx.lineWidth = hot ? 2.5 : 1; ctx.strokeRect(x + 0.5, y + 0.5, LIST.w - 1, LIST.h - 1);
    });
    U.shape(ctx, SLOW.x, SLOW.y, SLOW.w, SLOW.h, S.slow ? C.accent : C.bg2, S.slow ? null : C.line); U.text(ctx, S.slow ? 'Fly on' : 'Stop, and build it slowly', SLOW.x + SLOW.w / 2, SLOW.y + 25, S.slow ? C.bg : C.ink, 16, 'center');
    if (S.slow) { ctx.fillStyle = C.line; ctx.fillRect(SCRUB.x, SCRUB.y - 2, SCRUB.w, 4); ctx.fillStyle = C.accent; ctx.fillRect(SCRUB.x, SCRUB.y - 2, SCRUB.w * S.q, 4); U.circle(ctx, SCRUB.x + SCRUB.w * S.q, SCRUB.y, 9, C.ink); } else U.text(ctx, `${tested} openings tested`, SLOW.x, 607, C.mute, 14);
    const says = now
      ? now.drawn >= list.length ? [`${list.length} ${list.length === 1 ? 'block' : 'blocks'} drawn, each inside its own window. The other ${BLOCKS.length - list.length} were never looked at.`, C.good] : now.drawn ? ['The list is complete. Now draw it from the far end, each block only inside its window.', C.accent] : [{ start: 'Begin with the block you are in. Its window is the whole screen.', new: 'An opening (yellow), cut down to the window it is seen through (white). The rest (red) is the window of the next block.', wider: 'This block is already on the list, seen through another opening. Its window (blue) grows to cover both.' }[now.step.kind], now.step.kind === 'wider' ? C.info : C.accent]
      : !P.merge ? ['Each block keeps only the first window it was seen through. What the second opening shows stays red: nothing is drawn there.', C.bad]
        : P.depth < DEEP ? [`The walk stops ${P.depth} ${P.depth === 1 ? 'opening' : 'openings'} from you. Where the mine goes on, nothing is drawn, so it shows red.`, C.bad]
          : ['Every block knows its six neighbors, so the mine can bend and climb and you can fly it any way up.', C.good];
    U.captions = [{ caption: says[0], color: says[1] }];
  }

  define('descent-portals', {
    h: H,
    fidelity: 'model',
    params: [
      { k: 'depth', label: 'How many openings deep the walk goes', min: 1, max: DEEP, step: 1, v: DEEP },
      { k: 'merge', label: 'Widen a window when a block is seen twice', type: 'bool', v: true },
      { k: 'windows', label: 'Show the windows while flying', type: 'bool', v: false },
    ],
    play: { controls: 'arrows to steer, W and S to fly, A and D to roll, or press in the view', tap: 'Pointer' },
    hint: 'Fly through the mine and pick up the lost moles. Press in the view to fly that way, or steer with the arrows, fly with W and S and roll with A and D. “Stop, and build it slowly” shows how the list of blocks grows, opening by opening. Tap a small screen in the list to see which part of the view belongs to that block, and drag the map to turn it.',
    modelNote: 'The walk is our own code, written from the method Descent uses: start in the block of the viewer, cut every opening down to the window it is seen through, widen the window of a block met twice, and stop at a fixed depth of 16. The list is drawn from its end in the slow view. While you fly, the graphics chip draws all blocks at once with a depth buffer, which gives the same picture. Descent leaves missing parts unpainted and has no red. The mine, the wall pictures and the moles are ours.',
    init() {
      const at = find(0, 2, 0), ahead = unit(sub(BLOCKS[find(2, 2, 1)].center, BLOCKS[at].center)), right = unit(cross(ahead, [0, 1, 0])), eye = { at: BLOCKS[at].center, block: at, before: -1, ahead, right, up: cross(right, ahead) };
      return { t: 0, tour: true, lesson: 0, idle: 0, wait: 0, set: TOUR[0][1], slow: false, q: 0, drag: null, grab: null, pick: -1, eye, rate: [0, 0, 0], speed: 0, spin: 0.5, tilt: 0.55, mid: middle(BLOCKS.map((b) => b.center)), moles: HOMES.map((b) => ({ home: 0, at: BLOCKS[b].center })), saved: [], seen: walk(eye, DEEP, true) };
    },
    update, draw,
  });
})();
