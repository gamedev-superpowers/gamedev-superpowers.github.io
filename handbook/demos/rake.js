// Areas of rest and detail density. Maple leaves lie all over a temple yard and a wren stands somewhere on top of them.
// Raking takes no leaf away, it only gathers them, and that is enough to find the bird. The set comes from
// media/demo-art/studies.py.
// needs: levels
(() => {
  const { U, GL, Levels, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { NOISE, VERTEX, BUMP, SHADOW, soft, near, pill } = Levels;
  const W = U.W, H = 400, MOST = 2000;
  const EDGE = { x0: -7.3, x1: 7.3, z0: -4.9, z1: 4.0 }, RAKE = 0.66; // the gravel, in metres, and half the width of the rake
  const ROCKS = [['rock0', 3.7, -2.1, 1.1, 0.4, 0.95], ['rock1', 4.95, -1.35, 1.0, 1.2, 0.55], ['rock2', 2.55, -1.35, 1.0, 2.0, 0.36], ['rock3', -5.2, -3.6, 1.15, 0.2, 0.85], ['rock1', -3.7, 1.5, 0.95, 3.4, 0.55], ['lantern', 5.7, -3.7, 1.0, 0.3, 0.45]];
  const MOSS = [[3.9, -1.85, 1.95, 1.25], [-5.3, -3.7, 1.55, 1.05], [-3.7, 1.52, 0.92, 0.80]]; // middle and the two half axes

  // ---------------------------------------------------------------- shaders
  const SUN = `const vec3 SUN = normalize(vec3(-0.66, 0.50, -0.36)), DAY = vec3(1.0, 0.72, 0.42) * 2.75, SKY = vec3(0.26, 0.38, 0.66) * 0.66; uniform float uFlat, uTime;
    float shade(vec3 p) { vec2 q = p.xz + p.y * vec2(1.32, 0.72) + vec2(sin(uTime * 0.5), cos(uTime * 0.4)) * 0.06; float far = smoothstep(1.5, 7.5, length((q - vec2(-7.5, -5.0)) * vec2(0.8, 1.0))); return mix(smoothstep(0.40, 0.60, noise(q * 1.5) * 0.65 + noise(q * 3.7 + 4.0) * 0.35 + far * 0.55), 1.0, 0.18); }`;
  const SURFACE = `${NOISE} ${SHADOW} ${BUMP} ${SUN} varying vec3 vAt, vOwn, vNormal, vPaint, vTint; varying float vLight, vKind;
    void main() {
      if (uFlat > 0.5) { gl_FragColor = vec4(1.0); return; }
      vec3 N = normalize(vNormal), V = normalize(cameraPosition - vAt), base = vPaint; if (dot(N, V) < 0.0) N = -N; float kind = floor(vKind + 0.5), ao = clamp(vLight, 0.0, 1.0), thin = 0.0, gloss = 0.05;
      if (kind == 3.0) { bool crown = vAt.z < -5.2; if (crown) { base *= 0.75 + 0.5 * noise(vOwn.xz * 9.0); } base *= vTint * (0.78 + 0.35 * smoothstep(0.0, 0.5, length(vOwn.xz))); thin = 0.55; gloss = 0.16; ao = 0.65 + 0.35 * smoothstep(0.0, 0.30, vAt.y); }
      else if (kind == 5.0) { float s = cloudy(vOwn.xz * 2.2 + vOwn.y * 1.7), green = smoothstep(0.42, 0.62, cloudy(vAt.xz * 1.3 + vAt.y)) * smoothstep(0.55, 0.05, vAt.y); base *= 0.65 + 0.7 * s; base = mix(base, vec3(0.17, 0.25, 0.06), green * 0.8); N = bump(vAt, N, s * 0.10 + noise(vOwn.xz * 14.0 + vOwn.y * 9.0) * 0.012, 1.0); }
      else if (kind == 0.0) base *= 0.86 + 0.28 * noise(vOwn.xz * 16.0 + vOwn.y * 11.0);
      float on = sunlit(vAt, N) * shade(vAt), nl = dot(N, SUN); vec3 light = SKY * (0.45 + 0.55 * N.y) * (0.25 + 0.75 * ao) + DAY * on * (max(nl, 0.0) + thin * max(-nl * 0.8 + 0.35, 0.0)) + vec3(0.22, 0.17, 0.11) * max(0.35 - N.y, 0.0) * ao;
      vec3 c = base * light + DAY * on * gloss * pow(max(dot(N, normalize(SUN + V)), 0.0), 24.0); if (kind == 2.0) c = vPaint * 2.6;
      gl_FragColor = vec4(c, 1.0);
    }`;
  const GROUND = `${NOISE} ${SHADOW} ${SUN} uniform sampler2D uLines; uniform vec4 uMoss[3]; varying vec3 vAt;
    float moss(vec2 p) { float d = 1e3; for (int k = 0; k < 3; k++) { vec2 q = (p - uMoss[k].xy) / uMoss[k].zw; d = min(d, (length(q) - 1.0) * min(uMoss[k].z, uMoss[k].w)); } d = min(d, p.y + 5.05); return d + (noise(p * 2.6) - 0.5) * 0.24 + (noise(p * 9.0) - 0.5) * 0.06; }
    float dome(vec2 p) { float d = moss(p); return smoothstep(0.10, -0.55, d) * 0.26 + (noise(p * 7.0) * 0.05 + noise(p * 17.0) * 0.03) * step(d, 0.0); }
    void main() {
      vec2 p = vAt.xz, uv = (p - vec2(-8.0, -5.2)) / vec2(16.0, 10.0), e = vec2(1.0 / 1024.0, 1.0 / 640.0); float d = moss(p), green = smoothstep(0.03, -0.03, d);
      vec2 slope = uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ? vec2(0.0) : vec2(texture2D(uLines, uv + vec2(e.x, 0.0)).r - texture2D(uLines, uv - vec2(e.x, 0.0)).r, texture2D(uLines, uv + vec2(0.0, e.y)).r - texture2D(uLines, uv - vec2(0.0, e.y)).r);
      float grain = hash(floor(p * 62.0)); vec3 N = normalize(vec3(-slope.x * 0.95 + (grain - 0.5) * 0.10, 1.0, -slope.y * 0.95 + (fract(grain * 7.0) - 0.5) * 0.10)); vec3 base = vec3(0.365, 0.335, 0.29) * (0.90 + 0.16 * grain) * (0.93 + 0.14 * cloudy(p * 0.6));
      if (green > 0.0) { float h = dome(p); vec3 M = normalize(vec3(h - dome(p + vec2(0.03, 0.0)), 0.03, h - dome(p + vec2(0.0, 0.03)))); N = normalize(mix(N, M, green)); base = mix(base, mix(vec3(0.045, 0.095, 0.016), vec3(0.15, 0.20, 0.035), noise(p * 5.0) * 0.6 + noise(p * 30.0) * 0.4), green); }
      base *= mix(0.16, 1.0, step(-6.7, p.y)); base *= 1.0 - 0.45 * smoothstep(0.12, 0.0, abs(d - 0.03)); float on = sunlit(vAt, vec3(0.0, 1.0, 0.0)) * shade(vAt);
      gl_FragColor = vec4(base * (SKY * (0.55 + 0.45 * N.y) + DAY * on * max(dot(N, SUN), 0.0)), 1.0);
    }`;

  // ---------------------------------------------------------------- the lines in the gravel: a drawing of heights
  const SCALE = 64, px = (x) => (x + 8) * SCALE, pz = (z) => (z + 5.2) * SCALE;
  function groove(c, path, off = 0) { for (const [shift, tone] of [[-2, '#d8d8d8'], [2, '#d8d8d8'], [0, '#2c2c2c']]) { c.strokeStyle = tone; c.lineWidth = shift ? 2.4 : 3.2; path(c, off * SCALE + shift); c.stroke(); } }
  function lines(c) {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 1024, 640); c.lineCap = 'butt';
    for (let z = -5.1; z < 4.8; z += 0.15) groove(c, (g, s) => { g.beginPath(); for (let k = 0; k <= 40; k++) g.lineTo(k * 26, pz(z + 0.05 * Math.sin(k * 0.35)) + s); });
    for (const [x, z, a, b] of MOSS) { const n = a > 1.5 ? 6 : 4; c.fillStyle = '#808080'; c.beginPath(); c.ellipse(px(x), pz(z), (a + 0.15 * n + 0.06) * SCALE, (b + 0.15 * n + 0.06) * SCALE, 0, 0, 7); c.fill(); for (let k = 0; k < n; k++) groove(c, (g, s) => { g.beginPath(); g.ellipse(px(x), pz(z), (a + 0.11 + k * 0.15) * SCALE + s, (b + 0.11 + k * 0.15) * SCALE + s, 0, 0, 7); }); }
  }
  function comb(c, x0, z0, x1, z1) {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, dx = (x1 - x0) / l, dz = (z1 - z0) / l, seg = (g, s, more = 0) => { g.beginPath(); g.moveTo(px(x0 - dx * 0.03) - dz * s, pz(z0 - dz * 0.03) + dx * s); g.lineTo(px(x1 + dx * more) - dz * s, pz(z1 + dz * more) + dx * s); };
    c.lineCap = 'butt'; c.strokeStyle = '#808080'; c.lineWidth = RAKE * 2 * SCALE; seg(c, 0, 0.03); c.stroke(); for (let k = -4; k <= 4; k++) groove(c, (g, s) => seg(g, s), k * 0.146);
  }

  // ---------------------------------------------------------------- the yard, built once
  const LOOK_W = 320, LOOK_H = 200, TX = 16, TY = 9;
  let stage = null;
  function build(art) {
    const film = Levels.studio({ shadow: matchMedia('(pointer: coarse)').matches ? 1024 : 2048 }), eye = Levels.studio({ shadow: 0 }), dummy = new T.Object3D(), scene = new T.Scene();
    const sheet = document.createElement('canvas'); sheet.width = 1024; sheet.height = 640; const pen = sheet.getContext('2d'); lines(pen); const drawing = new T.CanvasTexture(sheet); drawing.flipY = false; drawing.generateMipmaps = false; drawing.minFilter = T.LinearFilter;
    const u = { uTime: { value: 0 }, uWind: { value: 0 }, uFlat: { value: 0 }, uShadow: { value: null }, uShadowView: { value: new T.Matrix4() }, uShadowSize: { value: film.shadowSize }, uLines: { value: drawing }, uMoss: { value: MOSS.map((m) => ({ x: m[0], y: m[1], z: m[2], w: m[3] })) } };
    u.uMoss.value = new Float32Array(MOSS.flat());
    const skin = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SURFACE, side: T.DoubleSide, uniforms: u }), add = (m) => { m.frustumCulled = false; scene.add(m); return m; }, one = (part) => add(new T.Mesh(art[part].geo, skin));
    for (const [part, x, z, s, turn] of ROCKS) { const m = one(part); m.position.set(x, 0.02, z); m.rotation.y = turn; m.scale.setScalar(s); }
    { const m = one('wall'); m.position.set(0, 0, -6.6); m.scale.set(1.25, 0.9, 1); for (const [x, z, s, turn] of [[-1.6, -7.6, 1.0, 0.3], [8.1, -5.9, 1.0, 2.6]]) { const tree = one('maple'); tree.position.set(x, 0, z); tree.scale.setScalar(s); tree.rotation.y = turn; } }
    const leaves = add(new T.InstancedMesh(art.leaf.geo, skin, MOST)), tones = ['#b8331c', '#cf5a1f', '#d98028', '#9c4222', '#cf9a3a', '#86371f', '#b5622a', '#7a4226']; for (let i = 0; i < MOST; i++) leaves.setColorAt(i, new T.Color(tones[Math.floor(U.hash(i, 5) * tones.length)]));
    const bird = one('bird'), rake = one('rake');
    const ground = add(new T.Mesh(new T.PlaneGeometry(30, 22).rotateX(-Math.PI / 2), new T.ShaderMaterial({ vertexShader: 'varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: GROUND, uniforms: u })));
    const lamp = new T.OrthographicCamera(-9.5, 9.5, 7.5, -7.5, 1, 40); lamp.position.set(-0.66, 0.50, -0.36).multiplyScalar(20); lamp.lookAt(0, 0, 0); lamp.updateMatrixWorld(); lamp.updateProjectionMatrix(); u.uShadowView.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
    return { film, eye, scene, u, leaves, bird, rake, ground, lamp, pen, drawing, dummy, gauge: new T.WebGLRenderTarget(LOOK_W, LOOK_H, { depthBuffer: false }), bytes: new Uint8Array(LOOK_W * LOOK_H * 4) };
  }
  const art = () => Levels.load('yard'), camera = new T.PerspectiveCamera(41, W / H, 1, 40); camera.position.set(0, 11.2, 8.6); camera.lookAt(0, 0, -0.75); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const screen = (x, y, z) => GL.toScreen([x, y, z], camera, 0, 0, W, H) || [-99, -99];
  function ground(mx, my) { const v = new T.Vector3((mx / W) * 2 - 1, 1 - (my / H) * 2, 0.5).unproject(camera).sub(camera.position), k = -camera.position.y / v.y; return [clamp(camera.position.x + v.x * k, EDGE.x0, EDGE.x1), clamp(camera.position.z + v.z * k, EDGE.z0, EDGE.z1)]; }

  // ---------------------------------------------------------------- leaves
  const CELL = 0.24, GX = Math.ceil(15 / CELL), GZ = Math.ceil(9.4 / CELL), cellOf = (x, z) => clamp(Math.floor((z + 5.1) / CELL), 0, GZ - 1) * GX + clamp(Math.floor((x + 7.5) / CELL), 0, GX - 1);
  function scatter(S, n) { // a place for every leaf, about evenly spread
    const r = S.random, side = Math.sqrt(((EDGE.x1 - EDGE.x0) * (EDGE.z1 - EDGE.z0)) / n), spots = []; for (let z = EDGE.z0; z < EDGE.z1; z += side) for (let x = EDGE.x0; x < EDGE.x1; x += side) spots.push([x + r() * side, z + r() * side]);
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; } return spots;
  }
  function clearRocks(l) { for (const [, x, z, s, , r0] of ROCKS) { const r = r0 * s + 0.05, dx = l.x - x, dz = (l.z - z) * 1.2, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { l.x = x + (dx / d) * r; l.z = z + (dz / d / 1.2) * r; } } l.x = clamp(l.x, EDGE.x0, EDGE.x1); l.z = clamp(l.z, EDGE.z0, EDGE.z1); }
  function seedLeaves(S, n) { const spots = scatter(S, n); S.leaves = Array.from({ length: n }, (_, i) => { const [x, z] = spots[i % spots.length], l = { x, z, y: 0.02, up: 0, vx: 0, vz: 0, turn: S.random() * 6.28, a: (S.random() - 0.5) * 0.7, b: (S.random() - 0.5) * 0.7, s: 0.27 + S.random() * 0.17, fly: null, flutter: 0 }; clearRocks(l); return l; }); S.count = n; S.stir = 0.5; S.dirty = true; }
  function gust(S) { const spots = scatter(S, S.leaves.length); S.leaves.forEach((l, i) => { const goal = { x: spots[i % spots.length][0], z: spots[i % spots.length][1] }; clearRocks(goal); l.fly = { x: l.x, z: l.z, y: l.y, goal, t: -S.random() * 0.5, long: 1.1 + S.random() * 0.8, high: 0.6 + S.random() * 1.8, spin: (S.random() - 0.5) * 14 }; }); S.stir = 3; S.wipe = true; }
  function moveLeaves(S, dt) {
    if (S.stir <= 0) return; S.stir -= dt; const count = S.grid, drag = Math.exp(-7 * dt); count.fill(0);
    for (const l of S.leaves) {
      if (l.fly) { const f = l.fly; f.t += dt; const v = soft(f.t / f.long); l.x = lerp(f.x, f.goal.x, v) + Math.sin(v * 3.14) * Math.sin(f.t * 5 + f.spin) * 0.4; l.z = lerp(f.z, f.goal.z, v); l.y = lerp(f.y, 0.02, v) + Math.sin(v * Math.PI) * f.high; if (f.t > 0) l.turn += f.spin * dt * (1 - v); if (v >= 1) l.fly = null; continue; }
      if (l.vx || l.vz) { l.x += l.vx * dt; l.z += l.vz * dt; l.turn += (l.vx - l.vz) * dt * 1.4; l.vx *= drag; l.vz *= drag; if (Math.abs(l.vx) + Math.abs(l.vz) < 0.03) l.vx = l.vz = 0; clearRocks(l); }
      l.flutter = Math.max(0, l.flutter - dt * 2); const c = cellOf(l.x, l.z), level = count[c]++, high = 0.02 + Math.min(level, 34) * 0.013;
      if (level > 14) { const w = count[c - 1] ?? 99, e = count[c + 1] ?? 99, n = count[c - GX] ?? 99, s = count[c + GX] ?? 99; l.x += clamp(w - e, -8, 8) * 0.012 * dt * 8; l.z += clamp(n - s, -8, 8) * 0.012 * dt * 8; clearRocks(l); } // a heap slides
      l.up -= 9 * dt; l.y += l.up * dt; if (l.y < high) { l.y = near(l.y, high, 14, dt); l.up = 0; }
    }
    S.dirty = true;
  }
  function sweep(S, x, z, dt) {
    const b = S.broom, dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz); if (l < 0.02) return; const ux = dx / l, uz = dz / l, v = Math.min(l / Math.max(dt, 0.008), 9);
    for (const f of S.leaves) { if (f.fly) continue; const rx = f.x - b.x, rz = f.z - b.z, along = rx * ux + rz * uz, side = -rx * uz + rz * ux; if (Math.abs(side) > RAKE || along < -0.12 || along > l + 0.20) continue; const slip = U.hash(Math.floor(f.turn * 50), S.tick) < 0.012 ? 0 : 1; if (!slip) continue; const push = l + 0.20 - along; f.x += ux * push; f.z += uz * push; f.vx = ux * v * 0.35 + (S.random() - 0.5) * 0.5; f.vz = uz * v * 0.35 + (S.random() - 0.5) * 0.5; if (f.y < 0.1) f.up = 0.4 + S.random() * 0.9; f.turn += (S.random() - 0.5) * 1.2; clearRocks(f); }
    S.strokes.push([b.x, b.z, x, z]); b.turn = Math.atan2(ux, uz); b.x = x; b.z = z; S.stir = Math.max(S.stir, 1.4); S.swept += l;
  }

  // ---------------------------------------------------------------- how busy each tile of the picture is
  const ROOM = Array.from({ length: TX * TY }, () => 0);
  function busy(S, bytes) {
    const g = new Float32Array(LOOK_W * LOOK_H); for (let k = 0; k < g.length; k++) g[k] = (bytes[k * 4] * 0.30 + bytes[k * 4 + 1] * 0.59 + bytes[k * 4 + 2] * 0.11) / 255; const sum = ROOM.map(() => 0), n = ROOM.map(() => 0);
    for (let y = 1; y < LOOK_H - 1; y++) for (let x = 1; x < LOOK_W - 1; x++) { const k = y * LOOK_W + x, gx = g[k - LOOK_W + 1] + 2 * g[k + 1] + g[k + LOOK_W + 1] - g[k - LOOK_W - 1] - 2 * g[k - 1] - g[k + LOOK_W - 1], gy = g[k + LOOK_W - 1] + 2 * g[k + LOOK_W] + g[k + LOOK_W + 1] - g[k - LOOK_W - 1] - 2 * g[k - LOOK_W] - g[k - LOOK_W + 1], tile = Math.floor(((LOOK_H - 1 - y) / LOOK_H) * TY) * TX + Math.floor((x / LOOK_W) * TX); n[tile]++; if (gx * gx + gy * gy > 0.62 * 0.62) sum[tile]++; }
    S.tiles = sum.map((v, k) => v / n[k]); const order = [...S.tiles].sort((a, b) => b - a), all = order.reduce((a, b) => a + b, 0) || 1; S.share = order.slice(0, Math.round(order.length * 0.3)).reduce((a, b) => a + b, 0) / all;
  }

  // ---------------------------------------------------------------- the wren and the visitor
  const around = (S, b) => S.leaves.filter((l) => Math.hypot(l.x - b.x, l.z - b.z) < 0.75).length;
  function land(S, calm) { // somewhere on the gravel, away from the rocks and from the words on the picture
    let x, z, tries = 0; do { x = lerp(-6.3, 6.3, S.random()); z = lerp(-3.7, 3.0, S.random()); tries++; } while (tries < 200 && (ROCKS.some(([, a, b, s, , r]) => Math.hypot(a - x, b - z) < r * s + 0.75) || (x < -1 && z > 2) || (z < -2.4 && (x < -2.2 || x > 2.2)) || (calm && tries < 150 && around(S, { x, z }) > 0)));
    S.bird = { x, z, turn: (S.random() - 0.5) * 2.4, t: 0, state: 'in', y: 2.6, at: screen(x, 0.25, z) }; for (const l of S.leaves) if (!l.fly) { l.flutter = 1; l.up = Math.max(l.up, 0.5 + S.random() * 0.7); } S.stir = Math.max(S.stir, 1);
  }
  const ROWS = [3.55, 2.45, 1.35, 0.25, -0.85, -1.95, -3.05, -4.1].flatMap((z) => [[-7.2, z], [z > -0.4 || z < -3.5 ? 5.2 : 1.5, z]]), PATH = [...ROWS, [6.5, 3.9], [6.5, -1.6], [5.3, 3.9], [5.3, 0.4], [1.75, 0.3], [1.75, -4.3]];
  function init() { const S = { t: 0, tick: 0, random: U.rng(7), grid: new Int32Array(GX * GZ), broom: { x: 4.4, z: 3.6, turn: 0, down: 0 }, strokes: [], swept: 0, stir: 1, bird: null, wait: 0.6, log: [], share: 0, tiles: ROOM, measured: -9, mine: false, last: -99, phase: 'look', clock: 0, leg: 0, wipe: true, notes: [] }; seedLeaves(S, S.count || 1400); return S; }
  function found(S, time, own) { S.bird.state = 'found'; S.bird.t = 0; S.bird.time = time; S.bird.around = around(S, S.bird); if (own) { S.log.push({ time, calm: S.bird.around < 3 }); if (S.log.length > 9) S.log.shift(); } }
  function leave(S) { if (S.bird && S.bird.state !== 'off') { S.bird.state = 'off'; S.bird.t = 0; } }
  function update(S, dt, P, I) {
    S.t += dt; S.clock += dt; S.tick++; const m = I.mouse, b = S.broom; if (S.count !== P.leaves) seedLeaves(S, P.leaves);
    if (!I.auto) { if (!S.mine) { S.mine = true; S.log = []; S.swept = 0; S.raking = false; S.wait = 0.5; leave(S); if (!S.fresh) { gust(S); S.wait = 2.2; } S.skip = m.down; } S.last = S.t; } else if (S.mine && S.t - S.last > 25) { S.mine = false; S.phase = 'look'; S.clock = 0; S.leg = 0; leave(S); gust(S); S.wait = 2.4; }
    const bird = S.bird; if (bird) { bird.t += dt; if (bird.state === 'in') { bird.y = Math.max(0, bird.y - dt * 9); if (bird.y <= 0 && bird.t > 0.4) { bird.state = 'sit'; bird.t = 0; } } else if (bird.state === 'off') { bird.y += dt * 7; bird.x += dt * 3; if (bird.t > 0.8) S.bird = null; } else if (bird.state === 'found' && bird.t > (S.mine ? 1.7 : 3.4)) leave(S); }
    if (S.mine) {
      if (!m.down) S.skip = false; const [x, z] = ground(m.x, m.y);
      if (m.clicked && !S.skip) { const [bx, by] = bird?.at || [-99, -99]; if (bird?.state === 'sit' && Math.hypot(bx - m.x, by - m.y) < 25) { found(S, bird.t, true); S.held = false; } else { S.held = true; b.x = x; b.z = z; } }
      if (!m.down) S.held = false; if (S.held) { const was = S.swept; sweep(S, x, z, dt); if (S.swept > was) { S.raking = true; S.wait = 1.1; if (bird && bird.state !== 'off' && S.swept - (S.sat || 0) > 0.5) leave(S); } } else S.sat = S.swept;
      b.down = near(b.down, S.held ? 1 : 0, 16, dt); if (!S.held && m.inside) { b.x = near(b.x, x, 20, dt); b.z = near(b.z, z, 20, dt); }
      if (!S.bird && !S.held && (S.wait -= dt) < 0) { land(S); S.raking = false; }
    } else if (S.phase === 'look') { b.down = near(b.down, 0, 8, dt); if (!bird && !S.seen && (S.wait -= dt) < 0) land(S); if (bird?.state === 'sit' && bird.t > 3.2) { found(S, 0, false); S.seen = true; } if (S.seen && !S.bird) { S.seen = false; S.phase = 'rake'; S.clock = 0; S.leg = 0; } }
    else if (S.phase === 'rake') {
      const [x, z] = PATH[S.leg], d = Math.hypot(x - b.x, z - b.z), work = S.leg % 2 === 1, step = Math.min(d, (work ? 11 : 19) * dt), nx = d ? b.x + ((x - b.x) / d) * step : x, nz = d ? b.z + ((z - b.z) / d) * step : z; b.down = near(b.down, work ? 1 : 0, 18, dt);
      if (work) sweep(S, nx, nz, dt); else { b.x = nx; b.z = nz; } if (d <= step + 0.02) S.leg++; if (S.leg >= PATH.length) { S.phase = 'rest'; S.clock = 0; S.times = 0; S.wait = 1.0; }
    } else { b.down = near(b.down, 0, 8, dt); b.x = near(b.x, 6.6, 2, dt); b.z = near(b.z, 3.2, 2, dt); if (!bird && S.times < 2 && (S.wait -= dt) < 0) { land(S, true); S.times++; S.wait = 0.5; } if (bird?.state === 'sit' && bird.t > 1.1) found(S, 0, false); if (S.times >= 2 && !S.bird) { gust(S); S.phase = 'look'; S.clock = 0; S.wait = 2.6; } }
    moveLeaves(S, dt); S.fresh = false;
  }

  // ---------------------------------------------------------------- picture
  function pose(G, S) {
    const { u, dummy, leaves, pen } = G; u.uTime.value = S.t;
    if (S.owner !== G) { S.owner = G; S.wipe = true; } if (S.wipe) { S.wipe = false; S.strokes.length = 0; lines(pen); G.drawing.needsUpdate = true; } if (S.strokes.length) { for (const s of S.strokes) comb(pen, ...s); S.strokes.length = 0; G.drawing.needsUpdate = true; }
    if (S.dirty || G.owner !== S) { S.dirty = false; G.owner = S; leaves.count = S.leaves.length; S.leaves.forEach((l, i) => { const w = l.fly ? Math.sin(l.fly.t * 9 + i) : l.flutter * Math.sin(S.t * 22 + i) * 0.4; dummy.position.set(l.x, l.y, l.z); dummy.rotation.set(l.a + w, l.turn, l.b + w * 0.7); dummy.scale.setScalar(l.s); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); }); leaves.instanceMatrix.needsUpdate = true; S.changed = true; }
    const b = S.bird; G.bird.visible = Boolean(b); if (b) { const hop = b.state === 'found' ? Math.abs(Math.sin(b.t * 9)) * 0.12 * soft(1.4 - b.t) : 0; G.bird.position.set(b.x, 0.05 + b.y + hop, b.z); G.bird.rotation.set(0, b.turn, 0); G.bird.scale.setScalar(0.47); }
    const k = S.broom; G.rake.visible = S.mine ? Boolean(S.held) : S.phase === 'rake' || S.phase === 'rest'; G.rake.position.set(k.x, 0.02 + 0.55 * (1 - k.down), k.z); G.rake.rotation.set(0, near(G.rake.rotation.y, 0.35 * Math.sin(k.turn), 8, 0.016), 0);
  }
  function render(ctx, G, S, P) {
    const { u, film } = G, r = GL.get(), cast = (hide) => { u.uFlat.value = 1; u.uShadow.value = null; G.ground.visible = false; const was = [G.bird.visible, G.rake.visible]; if (hide) G.bird.visible = G.rake.visible = false; r.setRenderTarget(film.shadow); r.clear(); r.render(G.scene, G.lamp); [G.bird.visible, G.rake.visible] = was; G.ground.visible = true; u.uFlat.value = 0; u.uShadow.value = film.shadow.depthTexture; }, auto = r.autoClear; r.autoClear = true;
    const look = { glow: 0.28, cut: 1.1, light: 1.0, edge: 0.7 };
    if (S.changed && S.t - S.measured > 0.4) { S.changed = false; S.measured = S.t; const was = [G.bird.visible, G.rake.visible]; cast(true); G.bird.visible = G.rake.visible = false; G.eye.develop(r, G.scene, camera, LOOK_W, LOOK_H, G.gauge, look); r.readRenderTargetPixels(G.gauge, 0, 0, LOOK_W, LOOK_H, G.bytes); busy(S, G.bytes); [G.bird.visible, G.rake.visible] = was; }
    cast(false); r.autoClear = auto; film.shoot(ctx, G.scene, camera, 0, 0, W, H, { ...look, gray: P.gray ? 1 : 0 });
  }
  function draw(ctx, S, P, w, h, I) {
    ctx.fillStyle = '#3a3a2c'; ctx.fillRect(0, 0, w, h); const set = art();
    if (!set || !GL.ok()) { U.text(ctx, GL.ok() ? 'The leaves are still falling' : 'WebGL is not available in this browser', W / 2, H / 2, C.ink, 14, 'center'); return; }
    stage ||= build(set); pose(stage, S); render(ctx, stage, S, P);
    if (P.map) S.tiles.forEach((v, k) => { const x = (k % TX) * (W / TX), y = Math.floor(k / TX) * (H / TY), t = clamp(v / 0.5, 0, 1); ctx.fillStyle = `rgba(${Math.round(lerp(30, 255, t))},${Math.round(lerp(60, 60, t))},${Math.round(lerp(120, 90, t))},${0.18 + 0.5 * t})`; ctx.fillRect(x + 1, y + 1, W / TX - 2, H / TY - 2); });
    // the share of the detail that the busiest 30% of the picture holds
    const share = S.share, good = share >= 0.6; ctx.beginPath(); ctx.roundRect(12, 12, 236, 56, 12); ctx.fillStyle = '#101112d9'; ctx.fill(); U.text(ctx, `30% of the picture holds ${Math.round(share * 100)}%`, 24, 33, C.ink, 13); ctx.font = U.font(12, 500); U.text(ctx, 'of the detail', 24, 57, C.mute, 12);
    { const x = 108, y = 47, long = 126; ctx.fillStyle = C.line; ctx.beginPath(); ctx.roundRect(x, y, long, 9, 4.5); ctx.fill(); ctx.fillStyle = good ? C.good : C.yellow; ctx.beginPath(); ctx.roundRect(x, y, Math.max(9, long * share), 9, 4.5); ctx.fill(); ctx.fillStyle = C.ink; ctx.fillRect(x + long * 0.7 - 1, y - 3, 2, 15); }
    const b = S.bird;
    if (b?.state === 'found') { const [x, y] = screen(b.x, 0.25, b.z), k = soft(b.t * 4); ctx.lineWidth = 3.5; U.circle(ctx, x, y, lerp(60, 25, k), null, C.ink); const words = S.mine ? `${b.time.toFixed(1)} s` : b.around ? `${b.around} leaves around it` : 'no leaves around it'; pill(ctx, words, clamp(x, 90, W - 90), y + (y > H - 70 ? -58 : 32), S.mine || !b.around ? C.good : C.bad, { align: 'center', size: 16 }); }
    const ask = !S.mine ? (b?.state === 'sit' ? 'Where is the wren?' : S.phase === 'rake' ? 'The same leaves, gathered' : '') : S.held || S.raking ? '' : b?.state === 'sit' ? `Tap the wren  ${b.t.toFixed(1)} s` : S.log.length && b?.state === 'found' ? (S.swept < 3 ? 'Now drag to rake the leaves together' : '') : '';
    if (ask) pill(ctx, ask, W / 2, S.mine ? 78 : H - 40, C.ink, { align: 'center', dot: false, size: 17 });
    if (S.mine && S.log.length) { const n = S.log.length, x0 = W - 12 - 9 * 17 - 16, last = S.log[n - 1]; ctx.beginPath(); ctx.roundRect(x0, 12, 9 * 17 + 16, 66, 12); ctx.fillStyle = '#101112d9'; ctx.fill(); U.text(ctx, 'seconds to find it', x0 + 10, 28, C.mute, 11.5); S.log.forEach((l, k) => { const hh = clamp(l.time / 8, 0.08, 1) * 28; ctx.fillStyle = l.calm ? C.good : C.yellow; ctx.beginPath(); ctx.roundRect(x0 + 10 + k * 17, 71 - hh, 11, hh, 3); ctx.fill(); }); U.text(ctx, last.time.toFixed(1), W - 22, 28, last.calm ? C.good : C.yellow, 12.5, 'right'); }
    const mean = (calm) => { const l = S.log.filter((q) => q.calm === calm); return l.length ? (l.reduce((a, q) => a + q.time, 0) / l.length).toFixed(1) : null; }, before = mean(false), after = mean(true);
    U.captions = [{ color: C.ink, caption: S.mine && before && after ? `You needed ${before} s among leaves and ${after} s where the gravel around the bird was quiet.` : `${S.leaves.length} leaves lie in the yard before and after. Raking only decides where. The white mark is the 70% that one artist’s rule of thumb asks for.` }];
  }

  define('areas-of-rest-and-detail-density', {
    h: H, fidelity: 'playable', play: { controls: 'tap the wren, drag to rake', tap: 'Tap' },
    params: [{ k: 'leaves', label: 'Leaves', min: 300, max: MOST, step: 50, v: 1400 }, { k: 'map', label: 'Show how busy each tile is', type: 'bool', v: false }, { k: 'gray', label: 'See it in gray', type: 'bool', v: false }],
    hint: 'A wren lands in the yard, always on top of the leaves and never under them. Tap it and see how long you needed. Then rake: no leaf disappears, but a heap reads as one thing and the raked gravel around it is quiet. Look for the wren again. Now rake everything around the stones and the lantern, where you want people to look anyway. The map colors each tile by how many hard edges it has, which is a check you can run on your own screenshots.',
    modelNote: 'The number is measured in the picture on your screen, without the bird and the rake: it is cut into 16 by 9 tiles, and the busiest 30% of the tiles are compared with all of them. The threshold for an edge is ours. Your times also get shorter because you learn what the wren looks like, so scatter the leaves again with Restart and compare.',
    init, update, draw,
  });
})();
