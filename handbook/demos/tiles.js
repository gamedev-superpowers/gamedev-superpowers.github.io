// A tile-based GPU as a machine you can look into: one picture, finished tile by tile, and every trip its bytes make.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const TAU = Math.PI * 2;
  const COLS = 20, ROWS = 12, TILE = 16, PW = COLS * TILE, PH = ROWS * TILE; // the picture: 320 by 192 pixels in tiles of 16 by 16
  const VIEW = 424, H = 566, CELL = 0.3, CHIP = 2.5, CARDS = 420;
  const SAMPLES = ['1 sample per pixel', '4 samples, averaged in the tile', '4 samples, averaged later'];
  const PHONE = 2400 * 1080 * 60;
  const wrap = (v, n) => ((v % n) + n) % n;
  const ease = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

  // ---------------------------------------------------------------- the picture: a turtle that carries its village through the sky
  class Soup {
    position = []; normal = []; color = [];
    tri(a, b, c, tint, normals) { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; [a, b, c].forEach((p, i) => { this.position.push(...p); this.normal.push(...(normals ? normals[i] : n.map((v) => v / l))); this.color.push(...(Array.isArray(tint[0]) ? tint[i] : tint)); }); }
    quad(a, b, c, d, tint) { this.tri(a, b, c, tint); this.tri(a, c, d, tint); }
    box(x, y, z, w, h, d, tint, turn = 0) { const s = Math.sin(turn), k = Math.cos(turn), p = (i, j, q) => { const a = (i * w) / 2, b = (q * d) / 2; return [x + a * k + b * s, y + j * h, z - a * s + b * k]; }; this.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), tint); this.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), tint); this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), tint); this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), tint); this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), tint); }
    // rows of [radius, height] turned around an axis
    lathe(x, y, z, rows, n, tint, turn = 0) { for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const at = (r, k) => { const a = (k / n) * TAU + turn; return [x + Math.cos(a) * rows[r][0], y + rows[r][1], z - Math.sin(a) * rows[r][0]]; }, c = rows[i][2] || tint; if (rows[i][0] > 0.001) this.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1), c); if (rows[i + 1][0] > 0.001) this.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j), c); } }
    ball(x, y, z, rx, ry, rz, tint, n = 12, m = 8, shape) { const p = (i, j) => { const a = (i / m) * Math.PI, b = (j / n) * TAU, q = [Math.sin(a) * Math.cos(b), Math.cos(a), -Math.sin(a) * Math.sin(b)], k = shape ? shape(q) : 1; return { v: [x + q[0] * rx * k, y + q[1] * ry * k, z + q[2] * rz * k], n: (() => { const e = [q[0] / rx, q[1] / ry, q[2] / rz], l = Math.hypot(...e); return e.map((v) => v / l); })(), c: typeof tint === 'function' ? tint(q) : tint }; }; for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const q = [p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j)]; for (const t of [[0, 1, 2], [0, 2, 3]]) this.tri(...t.map((k) => q[k].v), t.map((k) => q[k].c), t.map((k) => q[k].n)); } }
    mesh(material) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3)); return new T.Mesh(g, material); }
  }

  // Light, sky haze and nearness in one small material: alpha carries how near the surface is.
  const NEAR = 5, FAR = 46;
  const PAINT = { vertex: 'attribute vec3 color; varying vec3 vC, vN; varying float vZ; void main() { vC = color; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vZ = -p.z; gl_Position = projectionMatrix * p; }',
    fragment: `varying vec3 vC, vN; varying float vZ; uniform float glow; void main() { vec3 n = normalize(vN); float d = max(0.0, dot(n, normalize(vec3(0.55, 0.62, 0.5)))), up = 0.5 + 0.5 * n.y; vec3 c = vC * mix(vec3(0.42, 0.36, 0.66), vec3(0.62, 0.66, 0.86), up) + vC * d * vec3(1.0, 0.78, 0.5) + vC * glow; c = mix(c, vec3(1.0, 0.75, 0.62), clamp((vZ - 14.0) / 46.0, 0.0, 0.8)); gl_FragColor = vec4(c, clamp((${FAR}.0 - vZ) / ${FAR - NEAR}.0, 0.0, 1.0)); }` };

  function turtle(material) {
    const group = new T.Group(), skin = rgb('#3f9c8f'), pale = rgb('#f3d9a0'), spot = rgb('#1f6c74');
    const body = new Soup(), HEX = [];
    for (let j = -3; j < 4; j++) for (let i = -4; i < 5; i++) HEX.push([(i + (j & 1) * 0.5) * 0.92, j * 0.8]);
    const plates = (q) => { let a = 9, b = 9, id = 0; HEX.forEach(([x, z], k) => { const d = Math.hypot(q[0] * 2.7 - x, q[2] * 2.3 - z); if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; }); if (q[1] > 0.83) return rgb('#6fbf5a'); if (q[1] < 0.12) return rgb('#d98a4a'); return b - a < 0.13 ? rgb('#5a3440') : [rgb('#b4573f'), rgb('#c9704a'), rgb('#a2483f')][id % 3]; };
    body.ball(0, 0, 0, 2.9, 1.75, 2.4, (q) => (q[1] < -0.02 ? pale : plates(q)), 44, 22, (q) => (q[1] < 0 ? 0.92 : 1));
    // the village
    const top = (x, z) => 1.75 * Math.sqrt(Math.max(0, 1 - (x / 2.9) ** 2 - (z / 2.4) ** 2)) - 0.04;
    const house = (x, z, s, turn, roof) => { const y = top(x, z) - 0.05; body.box(x, y, z, 0.42 * s, 0.4 * s, 0.36 * s, rgb('#ffeccb'), turn); body.lathe(x, y + 0.38 * s, z, [[0.38 * s, 0], [0, 0.36 * s]], 4, rgb(roof), turn + Math.PI / 4); body.box(x + Math.sin(turn) * 0.17 * s, y, z + Math.cos(turn) * 0.17 * s, 0.1 * s, 0.2 * s, 0.05 * s, rgb('#7a3f3a'), turn); for (const k of [-1, 1]) body.box(x + Math.sin(turn) * 0.17 * s + Math.cos(turn) * 0.13 * k * s, y + 0.19 * s, z + Math.cos(turn) * 0.17 * s - Math.sin(turn) * 0.13 * k * s, 0.08 * s, 0.09 * s, 0.05 * s, [2.2, 1.6, 0.6], turn); };
    [[-1.1, 0.5, 1, 0.3, '#e0504f'], [-0.35, 0.95, 1.05, -0.1, '#3f7fd0'], [0.55, 0.85, 0.95, 0.2, '#e58a3a'], [1.25, 0.3, 1.05, 0.7, '#e0504f'], [0.9, -0.5, 1, 2.6, '#7a56c0'], [-0.8, -0.45, 1.1, 2.9, '#3f7fd0'], [-1.6, -0.1, 0.8, 1.2, '#e58a3a']].forEach((h) => house(...h));
    body.lathe(0.05, top(0, 0) - 0.05, 0.05, [[0.36, 0, rgb('#fff1d4')], [0.27, 1.25, rgb('#c94a55')], [0.4, 1.28, rgb('#c94a55')], [0, 1.85, rgb('#c94a55')]], 10, rgb('#fff1d4')); body.box(0.05, top(0, 0) + 0.62, 0.36, 0.13, 0.2, 0.05, [2.4, 1.7, 0.6]);
    for (let k = 0; k < 15; k++) { const a = U.hash(k, 1, 2) * TAU, r = 0.55 + U.hash(k, 2, 2) * 1.3, x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r * 0.92, y = top(x, z) - 0.05, s = 0.6 + U.hash(k, 3, 2) * 0.5; body.lathe(x, y, z, [[0.06 * s, 0, rgb('#6b4433')], [0.05 * s, 0.22 * s, rgb('#6b4433')]], 5, skin); body.lathe(x, y + 0.18 * s, z, [[0.2 * s, 0, rgb('#2f8f5a')], [0.09 * s, 0.26 * s, rgb('#2f8f5a')], [0.15 * s, 0.26 * s, rgb('#46ad62')], [0, 0.62 * s, rgb('#46ad62')]], 7, skin); }
    group.add(body.mesh(material));
    const head = new Soup(); head.ball(0, 0.1, 0, 0.72, 0.6, 0.62, (q) => (q[1] < -0.35 ? pale : Math.sin(q[0] * 9 + 2) * Math.sin(q[2] * 8) > 0.55 ? spot : skin), 16, 12); head.ball(-0.78, -0.14, 0, 0.62, 0.36, 0.42, (q) => (q[1] < -0.05 ? pale : skin), 12, 8); head.ball(0.75, -0.18, 0, 0.75, 0.4, 0.44, (q) => (q[1] < -0.35 ? pale : skin), 10, 8);
    for (const s of [-1, 1]) { head.ball(-0.38, 0.24, s * 0.5, 0.17, 0.2, 0.13, rgb('#ffffff'), 10, 8); head.ball(-0.43, 0.24, s * 0.6, 0.09, 0.12, 0.06, rgb('#1c1430'), 8, 6); head.ball(-0.34, 0.45, s * 0.5, 0.22, 0.08, 0.17, spot, 8, 5); }
    const neck = head.mesh(material); neck.position.set(-3.35, 0.35, 0); group.add(neck);
    const limbs = []; for (const [x, z, len, wide] of [[-1.7, 1.7, 2.6, 0.72], [-1.7, -1.7, 2.6, 0.72], [1.9, 1.5, 1.5, 0.55], [1.9, -1.5, 1.5, 0.55]]) { const f = new Soup(), s = Math.sign(z); f.ball(0.55 * (len / 2.6), 0, (s * len) / 2, wide, 0.17, len / 2, (q) => (q[1] < -0.2 ? pale : Math.sin(q[2] * 11) * Math.sin(q[0] * 7 + 1) > 0.35 ? spot : skin), 14, 8, (q) => 1 - 0.25 * Math.max(0, q[2] * s)); const m = f.mesh(material); m.position.set(x, -0.35, z * 0.86); m.userData = { s, back: x > 0 }; group.add(m); limbs.push(m); }
    const tail = new Soup(); tail.lathe(0, 0, 0, [[0.28, 0], [0, 1.1]], 7, skin); const t = tail.mesh(material); t.rotation.z = -1.75; t.position.set(2.6, -0.2, 0); group.add(t);
    return { group, neck, limbs };
  }

  function sky(S) {
    const scene = S.world = new T.Scene(), paint = S.paint = new T.ShaderMaterial({ vertexShader: PAINT.vertex, fragmentShader: PAINT.fragment, uniforms: { glow: { value: 0 } } });
    const dome = new T.Mesh(new T.SphereGeometry(90, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; void main() { vec3 d = normalize(vP); float h = d.y; vec3 c = mix(vec3(1.0, 0.76, 0.6), vec3(0.98, 0.5, 0.55), smoothstep(-0.02, 0.16, h)); c = mix(c, vec3(0.45, 0.33, 0.68), smoothstep(0.1, 0.42, h)); c = mix(c, vec3(0.17, 0.2, 0.48), smoothstep(0.35, 0.8, h)); c = mix(c, vec3(1.0, 0.84, 0.72), smoothstep(0.0, -0.3, h)); float s = distance(d, normalize(vec3(0.3, 0.13, -1.0))); c = mix(c, vec3(1.0, 0.95, 0.78), smoothstep(0.135, 0.125, s)); c += vec3(0.5, 0.25, 0.1) * smoothstep(0.6, 0.0, s) * 0.5; gl_FragColor = vec4(c, 0.0); }' })); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome); S.dome = dome;
    S.turtle = turtle(paint); scene.add(S.turtle.group);
    S.clouds = Array.from({ length: 22 }, (_, k) => { const s = new Soup(), n = 5 + (k % 3), low = k < 15; for (let i = 0; i < n; i++) { const a = U.hash(i, k, 1), b = U.hash(i, k, 2); s.ball((i - n / 2) * 1.25, a * 0.5, (b - 0.5) * 1.4, 1.15 + b * 0.8, 0.7 + a * 0.7, 1.05 + b * 0.4, (q) => (q[1] < -0.2 ? rgb('#c07f9c') : rgb('#dccbd0')), 10, 7); } const m = s.mesh(paint); m.userData = { x: U.hash(k, 1, 7) * 54, y: low ? -4.4 - U.hash(k, 2, 7) * 2 : -1 + U.hash(k, 2, 7) * 6, z: low ? 4 - U.hash(k, 3, 7) * 26 : -14 - U.hash(k, 3, 7) * 16, v: 1.1 }; m.scale.setScalar(low ? 1.25 : 0.95); scene.add(m); return m; });
    S.isles = Array.from({ length: 4 }, (_, k) => { const s = new Soup(); s.lathe(0, 0, 0, [[0, -2.4, rgb('#7a5068')], [0.9, -1.3, rgb('#8c5c70')], [1.6, -0.3, rgb('#a6705f')], [1.7, 0, rgb('#6fbf5a')], [0, 0.35, rgb('#6fbf5a')]], 9, rgb('#a6705f')); for (let i = 0; i < 5; i++) { const a = i * 1.3 + k, r = 0.4 + (i % 3) * 0.35; s.lathe(Math.cos(a) * r, 0.2, Math.sin(a) * r, [[0.3, 0, rgb('#2f8f5a')], [0, 1 + (i % 2) * 0.4, rgb('#46ad62')]], 7, rgb('#2f8f5a')); } const m = s.mesh(paint); m.userData = { x: k * 14 + 5, y: [2.6, 0.4, 3.6, 1.4][k], z: [-13, -9, -18, -11][k], v: 1.5 }; scene.add(m); return m; });
    S.birds = Array.from({ length: 7 }, () => { const s = new Soup(); for (const k of [-1, 1]) { s.tri([0, 0, k * 0.02], [0.24, 0, 0], [0.05, 0.16, k * 0.6], [1.1, 1.05, 1.05]); s.tri([0.24, 0, 0], [0, 0, k * 0.02], [0.05, 0.16, k * 0.6], [1.1, 1.05, 1.05]); } const m = s.mesh(paint); scene.add(m); return m; });
    S.eye = new T.PerspectiveCamera(40, PW / PH, 0.5, 200);
  }
  function stage(S, t) {
    const { group, neck, limbs } = S.turtle; group.position.set(Math.sin(t * 0.31) * 0.6 + 0.35, Math.sin(t * 0.9) * 0.28 - 0.3, 0); group.rotation.set(Math.sin(t * 0.5) * 0.07, 0.42 + Math.sin(t * 0.23) * 0.3, Math.sin(t * 0.9 + 1) * 0.06);
    neck.rotation.set(0, Math.sin(t * 0.4) * 0.3, Math.sin(t * 0.9 + 2) * 0.1); for (const m of limbs) { const { s, back } = m.userData, a = Math.sin(t * 1.8 - (back ? 1.4 : 0)); m.rotation.set(-s * a * (back ? 0.35 : 0.6), s * (back ? -0.5 : -0.15 + 0.2 * Math.cos(t * 1.8)), 0); }
    for (const m of [...S.clouds, ...S.isles]) { const u = m.userData; m.position.set(wrap(u.x + t * u.v * (1 + u.z * 0.006), 54) - 27, u.y, u.z); }
    S.birds.forEach((m, k) => { m.position.set(-2.4 + k * 0.7 + Math.sin(t * 0.5 + k) * 0.5, 2.7 + Math.sin(t * 0.8 + k * 1.3) * 0.35 + (k % 2) * 0.4, 1 - (k % 3) * 1.3); m.scale.set(1, Math.sin(t * 7 + k * 2) * 1.8, 1); });
    S.eye.position.set(-2.2 + Math.sin(t * 0.17) * 1.6, 2.7, 11); S.eye.lookAt(-0.35, 0.35, 0); S.dome.position.copy(S.eye.position);
  }

  // ---------------------------------------------------------------- the machine around it
  const TILE_GLSL = 'const vec2 GRID = vec2(20.0, 12.0); float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
  // fresh holds four samples per pixel: average them, or keep one
  const FRESH = 'uniform sampler2D fresh; uniform float average; vec4 pixel(vec2 uv) { vec2 s = vec2(640.0, 384.0), p = (floor(uv * vec2(320.0, 192.0)) + 0.5) / vec2(320.0, 192.0), e = 0.5 / s; vec4 a = texture2D(fresh, p - e); if (average < 0.5) return a; return (a + texture2D(fresh, p + e) + texture2D(fresh, p + vec2(e.x, -e.y)) + texture2D(fresh, p + vec2(-e.x, e.y))) * 0.25; }';
  const RELIEF = 'vec3 relief(float n) { return mix(mix(vec3(0.09, 0.12, 0.3), vec3(0.16, 0.42, 0.62), smoothstep(0.0, 0.5, n)), vec3(0.95, 0.93, 0.72), smoothstep(0.5, 0.95, n)); }';
  const plain = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  // where each slab lies, and the chip in front of them
  const LEAN = 0.62, SLAB = [{ x: -3.28, y: 1.05, z: -1.65 }, { x: 3.28, y: 1.05, z: -1.65 }], DOCK = { x: 0, y: -0.5, z: 2.1 };
  const onSlab = (k, tx, ty, up = 0) => { const s = SLAB[k], x = (tx + 0.5 - COLS / 2) * CELL, y = (ROWS / 2 - ty - 0.5) * CELL; return [s.x + x, s.y + y * Math.cos(Math.PI / 2 - LEAN) + up * Math.cos(LEAN) * 0 + up * 0.8, s.z - y * Math.sin(Math.PI / 2 - LEAN) + up * 0.6]; };

  function build(S) {
    const scene = S.scene = new T.Scene(); scene.background = new T.Color(C.bg);
    S.cam = new T.PerspectiveCamera(39, U.W / VIEW, 0.1, 60); S.cam.position.set(0, 7.3, 9.3); S.cam.lookAt(0, 0.42, -0.02);
    S.marks = new T.DataTexture(new Uint8Array(COLS * ROWS * 4), COLS, ROWS); S.marks.magFilter = S.marks.minFilter = T.NearestFilter;
    const shared = S.shared = { fresh: { value: S.fresh.texture }, average: { value: 0 }, memory: { value: S.memory[0].texture }, depths: { value: S.memory[1].texture }, marks: { value: S.marks }, time: { value: 0 }, focus: { value: new T.Vector2(-1, -1) } };
    // the board with its copper lines
    const board = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShaderMaterial({ uniforms: { time: shared.time, load: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float time, load; void main() { vec2 p = vP; vec3 c = vec3(0.066, 0.078, 0.086); float x = abs(p.x); float bend = clamp((p.y + 1.3) * 1.15, 0.0, 2.6); float lane = (x - 0.55 - bend) / 0.13; float bus = step(0.0, lane) * step(lane, 9.0) * step(-2.6, p.y) * step(p.y, 3.2); float wire = smoothstep(0.38, 0.28, abs(fract(lane) - 0.5)); vec3 heat = mix(vec3(0.2, 0.42, 0.42), vec3(1.0, 0.36, 0.28), load); c = mix(c, heat * (0.32 + 0.3 * load * sin(p.y * 7.0 + time * 9.0 + floor(lane))), bus * wire * 0.85); vec2 g = abs(fract(p * 1.6) - 0.5); c += vec3(0.02) * step(0.47, max(g.x, g.y)) * (1.0 - bus); c *= smoothstep(13.0, 4.0, length(p * vec2(0.8, 1.1))); gl_FragColor = vec4(c, 1.0); }` })); board.rotation.x = -Math.PI / 2; board.position.y = -0.85; scene.add(board); S.board = board;
    const frame = (w, h, d, color) => new T.Mesh(new T.BoxGeometry(w, h, d), new T.ShaderMaterial({ uniforms: { tint: { value: new T.Color(color) } }, vertexShader: 'varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vN; uniform vec3 tint; void main() { gl_FragColor = vec4(tint * (0.45 + 0.55 * max(0.0, vN.y) + 0.35 * max(0.0, vN.z)), 1.0); }' }));
    SLAB.forEach((s, k) => {
      const g = new T.Group(); g.position.set(s.x, s.y, s.z); g.rotation.x = -(Math.PI / 2 - LEAN) + 0; scene.add(g);
      const back = frame(COLS * CELL + 0.22, ROWS * CELL + 0.22, 0.2, '#3a4046'); back.position.z = -0.12; g.add(back);
      const mark = 'vec2 t = floor(vUv * GRID); vec4 m = texture2D(marks, (vec2(t.x, 11.0 - t.y) + 0.5) / GRID); vec2 f = abs(fract(vUv * GRID) - 0.5); float edge = step(0.47, max(f.x, f.y)); bool here = t.x == focus.x && 11.0 - t.y == focus.y;';
      const m = k === 0
        ? new T.Mesh(new T.PlaneGeometry(COLS * CELL, ROWS * CELL), new T.ShaderMaterial({ uniforms: shared, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vUv; uniform sampler2D memory, marks; uniform float time; uniform vec2 focus; ${TILE_GLSL} void main() { ${mark} vec3 c = texture2D(memory, vUv).rgb; vec2 q = floor(vUv * vec2(320.0, 192.0)); vec3 junk = vec3(hash(q), hash(q + 7.0), hash(q + 3.0)); junk = mix(vec3(0.1), junk, step(0.55, hash(floor(q / 4.0) + 1.0))) * 0.7; c = mix(junk, c, m.r); c = mix(c, vec3(1.0, 0.98, 0.9), m.b * 0.75); c *= 1.0 - edge * 0.18; if (here && edge > 0.5) c = vec3(1.0); gl_FragColor = vec4(c, 1.0); }` }))
        : new T.Mesh(new T.PlaneGeometry(COLS * CELL, ROWS * CELL, 160, 96), new T.ShaderMaterial({ uniforms: shared, vertexShader: `varying vec2 vUv; varying float vH; varying vec3 vN; uniform sampler2D depths, marks; ${TILE_GLSL} float high(vec2 p) { vec2 t = floor(clamp(p, 0.0, 0.9999) * GRID); float ok = texture2D(marks, (vec2(t.x, 11.0 - t.y) + 0.5) / GRID).g; return texture2D(depths, p).r * ok; } void main() { vUv = uv; vH = high(uv); vec2 e = vec2(1.0 / 160.0, 1.0 / 96.0); vN = normalize(vec3((high(uv - vec2(e.x, 0.0)) - high(uv + vec2(e.x, 0.0))) * 12.0, (high(uv - vec2(0.0, e.y)) - high(uv + vec2(0.0, e.y))) * 12.0, 1.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, 0.0, vH * vH * 1.15), 1.0); }`, fragmentShader: `varying vec2 vUv; varying float vH; varying vec3 vN; uniform sampler2D marks; uniform vec2 focus; uniform float time; ${TILE_GLSL} ${RELIEF} void main() { ${mark} vec3 c = relief(vH) * (0.45 + 0.75 * max(0.0, dot(normalize(vN), normalize(vec3(-0.5, 0.6, 0.7))))); vec3 none = vec3(0.075, 0.085, 0.1) + vec3(0.09, 0.1, 0.12) * edge; c = mix(none, c, m.g); c = mix(c, vec3(1.0, 0.98, 0.9), m.a * 0.7); if (here && edge > 0.5) c = vec3(1.0); gl_FragColor = vec4(c, 1.0); }` }));
      g.add(m); if (k) S.reliefMesh = m;
    });
    // the chip, with the tile it is working on as 16 by 16 towers, or 32 by 32 when there are four samples
    const chip = frame(CHIP + 0.55, 0.36, CHIP + 0.55, '#2c3238'); chip.position.set(DOCK.x, DOCK.y - 0.2, DOCK.z); scene.add(chip); const rim = frame(CHIP + 0.18, 0.1, CHIP + 0.18, '#74d6a0'); rim.position.set(DOCK.x, DOCK.y - 0.03, DOCK.z); scene.add(rim);
    for (let k = 0; k < 11; k++) for (const s of [-1, 1]) { const pin = frame(0.12, 0.08, 0.34, '#b9a36a'); pin.position.set(DOCK.x + (k - 5) * 0.25, DOCK.y - 0.2, DOCK.z + s * (CHIP / 2 + 0.4)); scene.add(pin); }
    const Each = new T.InstancedMesh(new T.BufferGeometry(), undefined, 1).instanceMatrix.constructor; // the vendored three.js does not export this class
    const cube = new T.BoxGeometry(1, 1, 1); cube.translate(0, 0.5, 0); const towers = new T.InstancedBufferGeometry(); towers.setIndex(cube.index); towers.setAttribute('position', cube.attributes.position); towers.setAttribute('normal', cube.attributes.normal); const spots = new Float32Array(1024 * 2); for (let i = 0; i < 1024; i++) { spots[i * 2] = i; } towers.setAttribute('spot', new Each(spots, 2)); towers.instanceCount = 256; S.towers = towers;
    const work = new T.Mesh(towers, new T.ShaderMaterial({ uniforms: { ...shared, side: { value: 16 }, tile: { value: new T.Vector2() }, stage: { value: 0 }, fetched: { value: new T.Vector2(1, 1) } }, vertexShader: `attribute vec2 spot; varying vec3 vC; uniform sampler2D memory, depths; uniform float side, stage, time; uniform vec2 tile, fetched; ${TILE_GLSL} ${FRESH} void main() { vec2 q = vec2(mod(spot.x, side), floor(spot.x / side)), uvq = (tile + (vec2(q.x, side - 1.0 - q.y) + 0.5) / side) / GRID; uvq.y = 1.0 - (tile.y + (q.y + 0.5) / side) / GRID.y; uvq.x = (tile.x + (q.x + 0.5) / side) / GRID.x; vec4 now = side > 20.0 ? texture2D(fresh, uvq) : pixel(uvq); vec4 old = vec4(texture2D(memory, uvq).rgb, texture2D(depths, uvq).r); vec3 start = mix(vec3(0.2, 0.25, 0.3), old.rgb, fetched.x); float low = mix(0.0, old.a, fetched.y); float when = hash(floor(q / side * 5.0) + tile) * 0.55 + 0.1, k = smoothstep(when, when + 0.22, stage); vec3 c = mix(start, now.rgb, k); float n = mix(low, now.a, k); float h = 0.07 + n * n * 1.35 + sin(k * 3.1416) * 0.18; vec3 p = position; p.xz *= 0.94; p.y *= h; p.xz += q - (side - 1.0) * 0.5; p.xz *= ${CHIP.toFixed(2)} / side; vC = c * (0.52 + 0.5 * normal.y + 0.26 * normal.z + 0.1 * abs(normal.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }' })); work.frustumCulled = false; work.position.set(DOCK.x, DOCK.y + 0.02, DOCK.z); scene.add(work); S.work = work;
    // cards: tiles on their way between the slabs and the chip
    const card = new T.PlaneGeometry(1, 1), deck = new T.InstancedBufferGeometry(); deck.setIndex(card.index); deck.setAttribute('position', card.attributes.position); deck.setAttribute('uv', card.attributes.uv);
    const inst = (n, name) => { const a = new Float32Array(CARDS * n), b = new Each(a, n); deck.setAttribute(name, b); return b; }; S.cards = { at: inst(4, 'at'), look: inst(4, 'look'), geometry: deck };
    const fly = new T.Mesh(deck, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: shared, vertexShader: 'attribute vec4 at, look; varying vec2 vUv; varying vec4 vL; void main() { vUv = uv; vL = look; float a = look.w; vec3 p = vec3(position.x, position.y * sin(a), -position.y * cos(a)) * at.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p + at.xyz, 1.0); }', fragmentShader: `varying vec2 vUv; varying vec4 vL; uniform sampler2D memory, depths; ${TILE_GLSL} ${FRESH} ${RELIEF} void main() { vec2 uv = (vL.xy + vec2(vUv.x, 1.0 - vUv.y)) / GRID; uv.y = 1.0 - uv.y; float kind = vL.z; bool back = kind > 1.5; if (back) kind -= 2.0; vec4 now = pixel(uv); vec3 c = kind < 0.5 ? (back ? now.rgb : texture2D(memory, uv).rgb) : relief(back ? now.a : texture2D(depths, uv).r); vec2 f = abs(vUv - 0.5); if (max(f.x, f.y) > 0.42) c = back ? vec3(0.45, 0.84, 0.63) : vec3(1.0, 0.36, 0.31); gl_FragColor = vec4(c, 1.0); }` })); fly.frustumCulled = false; scene.add(fly);
    // copies one tile from the chip's picture into main memory
    const quad = new T.PlaneGeometry(2, 2); S.copy = [`varying vec2 vUv; ${FRESH} void main() { gl_FragColor = vec4(pixel(vUv).rgb, 1.0); }`, `varying vec2 vUv; ${FRESH} void main() { gl_FragColor = vec4(vec3(pixel(vUv).a), 1.0); }`].map((fragmentShader) => { const s = new T.Scene(), m = new T.Mesh(quad, new T.ShaderMaterial({ uniforms: shared, vertexShader: plain, fragmentShader, depthTest: false, depthWrite: false })); m.frustumCulled = false; s.add(m); return s; }); S.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // ---------------------------------------------------------------- the plan of a frame: which passes, and what each one fetches and keeps
  function plan(P) {
    const many = P.samples !== SAMPLES[0], later = P.samples === SAMPLES[2], color = later ? 16 : 4, depth = many ? 16 : 4, passes = [];
    const start = [P.loadColor ? color : 0, P.loadDepth ? depth : 0], end = [P.keepColor ? color : 0, P.keepDepth ? depth : 0];
    const whole = many ? 16 : 4; // a pass that goes on later needs every sample back
    if (P.split) passes.push({ name: 'first half', in: start, out: [whole, depth] }, { name: 'second half', in: [whole, depth], out: end }); else passes.push({ name: 'one pass', in: start, out: end });
    if (later) passes.push({ name: 'averaging the samples', in: [P.keepColor ? 16 : 0, 0], out: [P.keepColor ? 4 : 0, 0], flat: true });
    return { passes, bytes: passes.reduce((a, p) => a + p.in[0] + p.in[1] + p.out[0] + p.out[1], 0), many, color, depth };
  }

  function init(P) {
    const S = { t: 0, clock: 0, scene: null, jobs: [], next: 0, pass: 0, owed: 0, flash: [new Float32Array(COLS * ROWS), new Float32Array(COLS * ROWS)], valid: [new Float32Array(COLS * ROWS).fill(1), new Float32Array(COLS * ROWS).fill(1)], held: null, wait: 0, tour: 0, stale: true, heat: 0, press: [0, 0, 0, 0], shown: null, finger: null };
    const r = GL.get(); if (!r) return S;
    S.fresh = new T.WebGLRenderTarget(PW * 2, PH * 2, { samples: 0 }); S.fresh.texture.minFilter = S.fresh.texture.magFilter = T.NearestFilter;
    S.memory = [0, 1].map(() => { const m = new T.WebGLRenderTarget(PW, PH, { depthBuffer: false }); m.texture.minFilter = m.texture.magFilter = T.NearestFilter; return m; });
    sky(S); build(S); S.first = true; return S;
  }
  // the next picture of the game, with all its samples
  function shoot(S, r) { S.t += 0.42; stage(S, S.t); r.setRenderTarget(S.fresh); r.setClearColor('#000000', 0); r.clear(); r.render(S.world, S.eye); r.setRenderTarget(null); }
  function put(S, r, k, tx, ty) {
    const m = S.memory[k]; if (tx === undefined) m.scissorTest = false; else { m.scissorTest = true; m.scissor.set(tx * TILE, (ROWS - 1 - ty) * TILE, TILE, TILE); }
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(m); r.render(S.copy[k], S.flat); r.setRenderTarget(null); r.autoClear = auto;
  }

  const SWITCH = [['loadColor', 'Old color', 0, 'in'], ['loadDepth', 'Old depth', 1, 'in'], ['keepColor', 'New color', 0, 'out'], ['keepDepth', 'New depth', 1, 'out']];
  const button = (i) => ({ x: 8 + i * 157, y: H - 76, w: 153, h: 68 });
  function flip(S, P, key, value = !P[key]) { if (P[key] === value) return; P[key] = value; const field = S.canvas?.closest?.('.demo')?.querySelector(`[data-k="${key}"]`); if (field) field.checked = value; }
  // the tile of either slab under the pointer
  function touch(S, m) {
    if (m.y >= VIEW) return null; const o = S.cam.position, d = new T.Vector3((m.x / U.W) * 2 - 1, 1 - (m.y / VIEW) * 2, 0.5).unproject(S.cam).sub(o);
    for (const k of [0, 1]) { const s = SLAB[k], a = Math.PI / 2 - LEAN, n = [0, Math.cos(a) * 0 + Math.sin(LEAN), Math.cos(LEAN)], den = d.y * n[1] + d.z * n[2], t = ((s.y - o.y) * n[1] + (s.z - o.z) * n[2]) / den, x = o.x + d.x * t - s.x, up = (o.y + d.y * t - s.y) * Math.cos(LEAN) - (o.z + d.z * t - s.z) * Math.sin(LEAN), tx = Math.floor(x / CELL + COLS / 2), ty = Math.floor(ROWS / 2 - up / CELL); if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) return { tx, ty }; }
    return null;
  }

  function update(S, dt, P, I) {
    if (!S.scene) return; const { mouse } = I, play = !I.auto; S.clock += dt; S.finger = null; const work = plan(P);
    S.press = S.press.map((v) => Math.max(0, v - dt * 4));
    let hold = null;
    if (play) {
      S.tour = 0;
      if (mouse.clicked) SWITCH.forEach(([key], i) => { const b = button(i); if (mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y - 4 && mouse.y < b.y + b.h + 8) { flip(S, P, key); S.press[i] = 1; } });
      ['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((code, i) => { if (I.pressed.has(code)) { flip(S, P, SWITCH[i][0]); S.press[i] = 1; } });
      if (mouse.down) hold = touch(S, mouse);
    } else {
      // the tour turns off, one by one, the trips that nobody needs, and starts over
      const last = S.tour; S.tour = (S.tour + dt) % 34;
      [[5, 1, false], [11, 0, false], [17, 3, false], [31, 0, true], [32, 1, true], [33, 3, true]].forEach(([at, i, value]) => { const b = button(i); if (S.tour > at - 1 && S.tour < at + 0.5) S.finger = { x: b.x + b.w / 2, y: b.y + 44, press: S.tour > at - 0.12 && S.tour < at + 0.2 }; if (last < at && S.tour >= at && P[SWITCH[i][0]] !== value) { flip(S, P, SWITCH[i][0], value); S.press[i] = 1; } });
    }
    // how many tiles a second. By hand it goes slowly, so that each step can be seen
    const slow = play ? P.speed : P.speed * (S.tour < 3.2 ? 0.14 : 1), total = COLS * ROWS;
    const life = clamp(9 / slow, 0.3, 1.1);
    const start = (tx, ty, pass, time) => S.jobs.push({ tx, ty, pass, t: 0, life: time, done: false });
    if (hold) { S.wait = 1.6; if (!S.held || S.held.tx !== hold.tx || S.held.ty !== hold.ty) { S.held = hold; start(hold.tx, hold.ty, work.passes[0], 0.8); } } else { S.wait = Math.max(0, S.wait - dt); if (!S.wait) S.held = null; }
    if (!S.wait) {
      S.owed += dt * slow; while (S.owed >= 1) { S.owed--; if (S.next >= total) { if (S.jobs.length) { S.owed = 0; break; } S.next = 0; S.pass++; if (S.pass >= work.passes.length) { S.pass = 0; S.stale = true; } } S.pass = Math.min(S.pass, work.passes.length - 1); start(S.next % COLS, Math.floor(S.next / COLS), work.passes[S.pass], life); S.next++; if (S.stale) break; }
    }
    S.landed = [];
    S.shown = S.jobs.find((j) => j.t > 1 && j.t < 2) || S.shown; // the one that is closest to done
    for (const j of S.jobs) {
      j.t += dt / j.life; const cell = j.ty * COLS + j.tx;
      if (!j.began) { j.began = true; j.pass.in.forEach((b, k) => { if (b) S.flash[k][cell] = 0.7; }); }
      if (j.t >= 2 && !j.left) { j.left = true; j.pass.out.forEach((b, k) => { if (!b) S.valid[k][cell] = 0; }); }
      if (j.t >= 3 && !j.done) { j.done = true; j.pass.out.forEach((b, k) => { if (b) { S.landed.push([k, j.tx, j.ty]); S.valid[k][cell] = 1; S.flash[k][cell] = 1; } }); }
    }
    S.jobs = S.jobs.filter((j) => !j.done);
    for (const f of S.flash) for (let i = 0; i < f.length; i++) f[i] *= Math.exp(-dt * 7);
    S.heat += (clamp((work.bytes - 4) / 20, 0, 1) - S.heat) * (1 - Math.exp(-dt * 3));
  }

  function cards(S) {
    const { at, look, geometry } = S.cards; let n = 0;
    const add = (j, k, bytes, back, t) => {
      const k1 = ease(t), from = onSlab(k, j.tx, j.ty), dock = [DOCK.x + (k ? 0.55 : -0.55), DOCK.y + 0.75, DOCK.z - 1.25], a = back ? dock : from, b = back ? from : dock;
      for (let c = 0; c < bytes / 4 && n < CARDS; c++) { // four samples travel as four cards
        const q = clamp(k1 - c * 0.035, 0, 1), arc = Math.sin(q * Math.PI) * (0.9 + 0.35 * k), s = lerp(back ? 0.62 : CELL, back ? CELL : 0.62, q) * (1 - 0.25 * Math.sin(q * Math.PI));
        at.array.set([lerp(a[0], b[0], q), lerp(a[1], b[1], q) + arc + c * 0.08, lerp(a[2], b[2], q), s], n * 4); look.array.set([j.tx, j.ty, k + (back ? 2 : 0), Math.PI / 2 - LEAN * (back ? q : 1 - q) - 0.3], n * 4); n++;
      }
    };
    for (const j of S.jobs) { if (j.t < 1) j.pass.in.forEach((b, k) => { if (b) add(j, k, b, false, j.t); }); else if (j.t >= 2) j.pass.out.forEach((b, k) => { if (b) add(j, k, b, true, j.t - 2); }); }
    geometry.instanceCount = n; at.needsUpdate = look.needsUpdate = true;
  }

  function draw(ctx, S, P) {
    S.canvas = ctx.canvas; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, U.W, H);
    const r = GL.get(); if (!S.scene || !r) { U.text(ctx, 'WebGL is not available in this browser', U.W / 2, H / 2, C.bad, 14, 'center'); return; }
    const work = plan(P), { shared } = S; shared.average.value = work.many ? 1 : 0; shared.time.value = S.clock;
    if (S.stale) { if (S.first) { shoot(S, r); put(S, r, 0); put(S, r, 1); S.first = false; } shoot(S, r); S.stale = false; }
    for (const [k, tx, ty] of S.landed || []) put(S, r, k, tx, ty); S.landed = [];
    const d = S.marks.image.data; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const i = y * COLS + x; d[i * 4] = S.valid[0][i] * 255; d[i * 4 + 1] = S.valid[1][i] * 255; d[i * 4 + 2] = S.flash[0][i] * 255; d[i * 4 + 3] = S.flash[1][i] * 255; } S.marks.needsUpdate = true;
    const j = S.shown, u = S.work.material.uniforms; if (j) { u.tile.value.set(j.tx, j.ty); u.stage.value = clamp(j.t - 1, 0, 1); u.fetched.value.set(j.pass.in[0] ? 1 : 0, j.pass.in[1] ? 1 : 0); if (j.pass.flat) u.stage.value = 1; shared.focus.value.set(j.tx, j.ty); }
    u.side.value = work.many ? 32 : 16; S.towers.instanceCount = work.many ? 1024 : 256; S.board.material.uniforms.load.value = S.heat;
    cards(S); GL.render(ctx, S.scene, S.cam, 0, 0, U.W, VIEW);

    const note = (s, p, color, dy = 0) => { const q = GL.toScreen(p, S.cam, 0, 0, U.W, VIEW); if (q) U.text(ctx, s, q[0], q[1] + dy, color, 15, 'center'); };
    note('Color, in main memory', [SLAB[0].x, SLAB[0].y + 1.35, SLAB[0].z - 1.75], C.ink, -8); note(P.keepDepth || P.split ? 'Depth, in main memory' : 'Depth, never written', [SLAB[1].x, SLAB[1].y + 1.35, SLAB[1].z - 1.75], P.keepDepth || P.split ? C.ink : C.mute, -8);
    U.text(ctx, 'Tile memory', U.W / 2 + 128, VIEW - 40, C.good, 15); U.text(ctx, work.many ? '16 × 16 pixels, 4 samples' : '16 × 16 pixels', U.W / 2 + 128, VIEW - 21, C.mute, 14);
    if (work.passes.length > 1) { U.text(ctx, `Pass ${S.pass + 1} of ${work.passes.length}`, U.W / 2 - 128, VIEW - 40, C.yellow, 15, 'right'); U.text(ctx, work.passes[S.pass]?.name || '', U.W / 2 - 128, VIEW - 21, C.mute, 14, 'right'); }

    // the bill
    const best = work.bytes <= 4 && P.keepColor, tone = !P.keepColor ? C.bad : best ? C.good : work.bytes > 8 ? C.accent : C.yellow, y = VIEW + 32; ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, U.W, H - VIEW);
    U.text(ctx, `${work.bytes} bytes travel for each pixel`, 12, y, tone, 21); U.text(ctx, `${((work.bytes * PHONE) / 1e9).toFixed(1)} GB a second on a phone`, U.W - 12, y, C.mute, 15, 'right');
    const unit = (U.W - 24) / Math.max(16, work.bytes); let x = 12; for (const p of work.passes) for (const [list, back] of [[p.in, false], [p.out, true]]) for (const b of list) { if (!b) continue; ctx.fillStyle = back ? C.good : C.accent; ctx.fillRect(x, y + 11, b * unit - 3, 9); x += b * unit; }
    SWITCH.forEach(([key, name, k, way], i) => {
      const b = button(i), on = P[key], back = way === 'out', color = back ? C.good : C.accent, sink = S.press[i] * 3; U.shape(ctx, b.x, b.y + sink, b.w, b.h, on ? C.grid : C.bg2, on ? color : C.line);
      const cx = b.x + 19, cy = b.y + 34 + sink; ctx.fillStyle = on ? color : C.line; const up = back ? -1 : 1; ctx.fillRect(cx - 2.5, cy - (back ? 2 : 14), 5, 16); ctx.beginPath(); ctx.moveTo(cx, cy + up * 15); ctx.lineTo(cx - 9, cy + up * 2); ctx.lineTo(cx + 9, cy + up * 2); ctx.fill(); U.text(ctx, name, b.x + 35, b.y + 29 + sink, on ? C.ink : C.mute, 18); U.text(ctx, on ? `${back ? 'kept' : 'fetched'}, ${k ? work.depth : work.color} B` : back ? 'thrown away' : 'not fetched', b.x + 35, b.y + 52 + sink, on ? color : C.mute, 15);
    });
    if (S.finger) { ctx.lineWidth = 2.5; U.circle(ctx, S.finger.x, S.finger.y, S.finger.press ? 11 : 15, 'rgba(255,255,255,0.35)', C.ink); }
    U.captions = [{ color: tone, caption: !P.keepColor ? 'Nobody kept the new color, so what is left in memory is whatever was there. This one was worth its bytes.' : P.split ? 'A copy in the middle of the frame ends the pass. Every tile is written out and fetched again.' : P.samples === SAMPLES[2] ? 'All four samples of every pixel go out to memory and come back, only to be averaged.' : best ? 'The same picture for the smallest bill: only the finished color leaves the chip.' : P.keepDepth && !P.loadDepth && !P.loadColor ? 'Depth is written out on every frame, and nothing here ever reads it.' : 'Red cards fetch the old picture, which is about to be painted over anyway.' }];
  }

  define('tile-based-gpus', {
    h: H,
    fidelity: 'model',
    params: [
      { k: 'loadColor', label: 'Fetch old color', type: 'bool', v: true },
      { k: 'loadDepth', label: 'Fetch old depth', type: 'bool', v: true },
      { k: 'keepColor', label: 'Keep new color', type: 'bool', v: true },
      { k: 'keepDepth', label: 'Keep new depth', type: 'bool', v: true },
      { k: 'samples', label: 'Anti-aliasing', type: 'select', options: SAMPLES, v: SAMPLES[0] },
      { k: 'split', label: 'Copy the screen halfway', type: 'bool', v: false },
      { k: 'speed', label: 'Speed', min: 2, max: 120, step: 1, v: 48, unit: ' tiles a second' },
    ],
    play: { controls: 'flip the four switches' },
    hint: 'Flip the four switches under the machine and watch the traffic. Three of the four trips can go and the turtle looks the same. Then keep only the depth and see what is left. Press a tile of the picture to send it through slowly: the towers show its pixels, and the taller ones are nearer to you.',
    modelNote: 'A model in slow motion: a real chip works through a frame in a few milliseconds, and it has several cores. The picture is 320 by 192 pixels in tiles of 16 by 16, with 4 bytes of color and 4 of depth and stencil per sample. The bill is plain arithmetic for 2400 by 1080 pixels at 60 frames a second, without the compression that real chips add, and without the bytes of the copy itself.',
    init, update, draw,
    dispose(S) { if (!S.scene) return; for (const s of [S.world, S.scene, ...S.copy]) s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); S.fresh.dispose(); S.memory.forEach((m) => m.dispose()); S.marks.dispose(); },
  });
})();
