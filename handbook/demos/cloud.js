// needs: glow
// Onboarding: you are a small cloud, and a garden has to bloom before the sun goes down. First the game hands you a
// manual and measures how long you look at it. Then it teaches the same rules in four tiny levels, each arranged so
// that the first thing you try is right, and gives you the same garden again. A hint appears only when you are stuck.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, H = 520, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  const INK = '#2b2440', CREAM = '#fff8ea', CORAL = '#f0593e', BLUE = '#5f6fe0', SOFT = '#7b7190', GREEN = '#1f7a5c';

  // ---------------------------------------------------------------- the game
  const SPEED = 4.6, THIRST = 0.24, DRINK = 0.62, NEAR = 0.72, WET = 1.15, SHADE = 1.5, DAY = 24;
  // x and z on the island. A red flower opens after enough rain, a blue one after enough shade without a break.
  const LEVELS = [
    { size: [1.55, 1.35], start: [0, 0.1], water: 0.85, flowers: [['red', 0, 0.1]], hint: 'Press and hold', why: 'The cloud began right above the flower, so any press was the right one.' },
    { size: [2.7, 1.5], start: [-1.35, 0.1], water: 0.95, flowers: [['red', -1.35, 0.1], ['red', 1.45, 0.1]], hint: 'Press the other flower', why: 'You could already make rain. The only new thing was a flower too far away for it.' },
    { size: [3.3, 1.55], start: [-2.3, 0.15], water: 0.06, pond: [0, 0.1], flowers: [['red', 2.3, 0.15]], hint: 'Stop above the pond', why: 'You began nearly empty, and the way to the flower led over the pond. You could not miss that it fills you up.' },
    { size: [2.8, 1.55], start: [-1.45, 0.1], water: 0.9, flowers: [['blue', -1.45, 0.1], ['blue', 1.5, 0.1]], hint: 'Blue wants shade, not rain', why: 'The blue flower opened before you did anything. Your first guess about it was right.' },
    { size: [4.3, 2.35], start: [0, 1.35], water: 0.34, pond: [0.15, -0.15], flowers: [['red', -3.1, 0.35], ['blue', -1.75, 1.25], ['red', -1.5, -1.05], ['blue', 2.1, -1.0], ['red', 2.95, 0.65]], exam: true },
  ];
  const EXAM = 4;
  const MANUAL = [
    ['General', 'You are the cloud. The cloud is moved by pressing the place on the island above which it should be, after which it travels to that place at its own speed.'],
    ['Rain', 'While the pointer is held down on the cloud, or on the ground below it, the cloud rains. Rain uses up water. The amount of water that is left can be read from the size of the cloud.'],
    ['Water', 'A cloud without water cannot rain. Water is taken in by staying above a pond.'],
    ['Red flowers', 'A red flower opens after it has received enough rain. The rain does not have to come all at once.'],
    ['Blue flowers', 'A blue flower does not want rain. It opens when it has stood in the shade of the cloud for long enough without a break. Rain closes it again.'],
    ['Time', 'All flowers must be open before the sun has gone down. Please read all of the rules with care before you begin.'],
  ];
  const count = (text) => text.split(/\s+/).length, WORDS = MANUAL.reduce((n, [a, b]) => n + count(a) + count(b), 0);

  function begin(S, k) {
    const level = LEVELS[k]; S.level = k; S.cloud = { x: level.start[0], z: level.start[1], vx: 0, vz: 0, tx: level.start[0], tz: level.start[1] }; S.water = level.water; S.flowers = level.flowers.map(([kind, x, z], i) => ({ kind, x, z, i, got: 0, open: 0, done: false, jolt: 0 }));
    S.phase = 'rise'; S.clock = 0; S.time = 0; S.idle = 0; S.wrong = 0; S.hint = ''; S.raining = false; S.drinking = false; S.held = false; S.step = 0; S.stepAt = 0; S.moved = false;
  }
  const opened = (S) => S.flowers.filter((f) => f.done).length;
  function play(S, dt, hand) {
    const level = LEVELS[S.level], c = S.cloud; S.time += dt; S.idle += dt;
    // The place under the pointer, or the flower or the pond next to it.
    const over = hand.down && (S.level === 0 || inColumn(S, hand)); const wet = over || hand.rain; S.raining = Boolean(wet) && S.water > 0.01; S.dry = Boolean(wet) && S.water <= 0.01;
    if (hand.down && !over) { const [x, z] = aim(S, hand); if (Math.hypot(x - c.tx, z - c.tz) > 0.3) S.moved = true; c.tx = x; c.tz = z; }
    if (hand.keys) { const [kx, kz] = hand.keys; if (kx || kz) { c.tx = clamp(c.x + kx * 0.6, -level.size[0], level.size[0]); c.tz = clamp(c.z + kz * 0.6, -level.size[1], level.size[1]); } }
    const dx = c.tx - c.x, dz = c.tz - c.z, far = Math.hypot(dx, dz), pace = Math.min(SPEED, far * 5.5) / (far || 1); c.vx = toward(c.vx, dx * pace, 11, dt); c.vz = toward(c.vz, dz * pace, 11, dt); c.x += c.vx * dt; c.z += c.vz * dt;
    if (S.raining) S.water = Math.max(0, S.water - THIRST * dt);
    S.drinking = Boolean(level.pond) && Math.hypot(c.x - level.pond[0], (c.z - level.pond[1]) * 1.15) < 0.95 && S.water < 1 && !S.raining; if (S.drinking) { S.water = Math.min(1, S.water + DRINK * dt); S.idle = 0; }
    for (const f of S.flowers) {
      if (f.done) continue; const under = Math.hypot(c.x - f.x, c.z - f.z) < NEAR;
      if (f.kind === 'red') { if (under && S.raining) { f.got += dt / WET; S.idle = 0; } }
      else if (under && S.raining) { if (f.got > 0.02 || !f.wet) { S.wrong++; f.jolt = 1; } f.wet = true; f.got = Math.max(0, f.got - dt * 4); }
      else { if (!under || !S.raining) f.wet = false; if (under) { f.got += dt / SHADE; S.idle = 0; } else f.got = Math.max(0, f.got - dt * 0.7); }
      if (f.got >= 1) { f.done = true; f.jolt = 1; S.news.push({ x: f.x, z: f.z, kind: f.kind, t: 0 }); }
    }
    // A hint is for whoever shows the problem it solves: a long time without progress, or rain on a blue flower.
    if (!S.hint && !(level.exam && !S.taught)) {
      const text = level.exam ? (S.wrong > 1 ? LEVELS[3].hint : S.water < 0.02 && S.idle > 3 ? LEVELS[2].hint : '') : S.idle > 6.5 || S.wrong > 1 ? level.hint : '';
      if (text) { S.hint = text; S.hints++; S.hintWords += count(text); }
    }
    if (opened(S) === S.flowers.length || (level.exam && S.time > DAY)) { S.phase = 'done'; S.clock = 0; S.raining = S.drinking = false; }
  }

  // ---------------------------------------------------------------- shapes
  const RGB = Object.fromEntries(Object.entries({ grass: '#7ab765', grass2: '#4a8f52', soil: '#a8694a', soil2: '#6d3f3a', rock: '#c9bfcf', rock2: '#9a8fa8', stem: '#4b9a4a', leaf: '#63b556', red: '#ff5a3d', red2: '#ffb199', gold: '#ffd257', blue: '#5b6cf0', blue2: '#aeb9ff', white: '#ffffff', ink: '#2a2038', blush: '#ff9d9d', wall: '#fff0d8', roof: '#e8734f', wood: '#9a6242', pine: '#3f8f72', pine2: '#2f7566' }).map(([k, v]) => [k, light(v)]));
  const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], clamp(k, 0, 1)));
  function finish(g, paint, glow = 0) { const p = g.attributes.position, n = p.count, color = new Float32Array(n * 3); for (let k = 0; k < n; k++) color.set(typeof paint === 'function' ? paint(p.getX(k), p.getY(k), p.getZ(k)) : paint, k * 3); g.computeVertexNormals(); g.setAttribute('color', new T.BufferAttribute(color, 3)); g.setAttribute('glow', new T.BufferAttribute(new Float32Array(n).fill(glow), 1)); return g; }
  function ball(x, y, z, a, b, c, paint, { n = 20, glow = 0 } = {}) { const g = new T.SphereGeometry(1, n, Math.round(n * 0.7)), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setXYZ(k, x + p.getX(k) * a, y + p.getY(k) * b, z + p.getZ(k) * c); return finish(g, paint, glow); }
  // Many balls melted into one skin: from the middle, each direction reaches to the far side of the outermost ball.
  function puffs(balls, paint, { n = 64, glow = 0, flat = -9, soft = 11 } = {}) {
    const g = new T.SphereGeometry(1, n, Math.round(n * 0.66)), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const d = [p.getX(k), p.getY(k), p.getZ(k)]; let sum = 0; for (const [x, y, z, r] of balls) { const b = x * d[0] + y * d[1] + z * d[2], q = b * b - (x * x + y * y + z * z) + r * r; if (q > 0) sum += Math.exp(soft * (b + Math.sqrt(q))); } const far = Math.log(sum + 1) / soft, y = d[1] * far; p.setXYZ(k, d[0] * far, y < flat ? flat + (y - flat) * 0.25 : y, d[2] * far); }
    return finish(g, paint, glow);
  }
  function island(level, k) {
    const s = new Glow.Solid(), [a, b] = level.size, n = 72, random = U.rng(k * 31 + 7), wave = (m) => 1 + 0.035 * Math.sin(m / n * TAU * 5 + k) + 0.03 * Math.sin(m / n * TAU * 9 + k * 2);
    const squash = (from) => { const p = s.data.position, q = s.data.normal; for (let i = from; i < p.length; i += 3) { p[i + 2] *= b / a; q[i + 2] *= a / b; const l = Math.hypot(q[i], q[i + 1], q[i + 2]); q[i] /= l; q[i + 1] /= l; q[i + 2] /= l; } };
    s.turned([[0, -a * 0.95 - 0.5], [a * 0.16, -a * 0.72 - 0.4], [a * 0.42, -a * 0.44 - 0.35], [a * 0.74, -a * 0.18 - 0.3], [a + 0.36, -0.24]], n, [RGB.soil2, RGB.soil2, RGB.soil, RGB.soil], { smooth: false, wobble: (m, i) => wave(m) * (i < 4 ? 0.88 + 0.26 * U.hash(m >> 1, i, k) : 1) });
    s.turned([[a + 0.34, -0.26], [a + 0.46, -0.16], [a + 0.42, -0.04], [a + 0.30, 0], [0, 0]], n, [RGB.grass2, RGB.grass, RGB.grass, RGB.grass], { wobble: wave }); squash(0);
    const free = (x, z, r) => (x / a) ** 2 + (z / b) ** 2 < 0.96 && level.flowers.every(([, u, v]) => Math.hypot(x - u, z - v) > r + 0.32) && (!level.pond || Math.hypot(x - level.pond[0], z - level.pond[1]) > r + 0.95) && Math.hypot(x - level.start[0], z - level.start[1]) > r;
    for (let q = 0; q < a * b * 52; q++) { const x = (random() * 2 - 1) * a, z = (random() * 2 - 1) * b; if (!free(x, z, 0.02)) continue; const tall = 0.07 + random() * 0.09; s.move(x, 0, z, random() * 6); s.middle = [0, 0, -1]; for (const d of [-0.5, 0, 0.5]) s.face([[d * 0.09 - 0.016, -0.01, 0], [d * 0.09 + 0.016, -0.01, 0], [d * 0.16, tall * (1 - Math.abs(d) * 0.5), 0.02]], random() < 0.5 ? RGB.grass2 : RGB.grass); s.middle = [0, 0, 0]; }
    for (let q = 0, left = Math.round(a * 1.6); q < 90 && left; q++) { const x = (random() * 2 - 1) * a * 0.94, z = (random() * 2 - 1) * b * 0.9, r = 0.09 + random() * 0.13; if (!free(x, z, r + 0.15)) continue; left--; s.move(x, 0, z, random() * 6).turned([[r, -0.05], [r * 1.1, r * 0.35], [r * 0.7, r * 0.9], [0, r * 1.05]], 7, [RGB.rock2, RGB.rock, RGB.rock], { smooth: false, wobble: (m, i) => 0.82 + 0.36 * U.hash(m, i, q) }); }
    if (level.pond) for (let q = 0; q < 17; q++) { const h = q / 17 * TAU, r = 0.94 + random() * 0.05, w = 0.10 + random() * 0.07; s.move(level.pond[0] + Math.cos(h) * r, 0, level.pond[1] + Math.sin(h) * r * 0.87, q).turned([[w, -0.06], [w * 1.1, 0.04], [w * 0.7, 0.10], [0, 0.12]], 7, [RGB.rock2, RGB.rock, RGB.rock], { smooth: false, wobble: (m, i) => 0.85 + 0.3 * U.hash(m, i, q) }); }
    const pine = (x, z, h) => { s.move(x, 0, z, x).turned([[0.06 * h, -0.05], [0.05 * h, 0.4 * h]], 8, RGB.wood); for (let q = 0; q < 3; q++) s.move(x, 0.26 * h + q * 0.33 * h, z, q).turned([[(0.40 - q * 0.10) * h, 0], [(0.36 - q * 0.10) * h, 0.05 * h], [0.03, 0.55 * h]], 9, q % 2 ? RGB.pine : RGB.pine2, { smooth: false }); };
    if (k === 1) pine(0.1, -1.0, 0.9); if (k === 2) { pine(-1.1, -1.05, 0.85); pine(1.15, -1.0, 1.05); } if (k === 3) pine(0.05, -1.05, 1.0);
    if (k === EXAM) {
      pine(-3.0, -1.0, 1.15); pine(-2.4, -1.6, 0.9); pine(3.35, -0.75, 1.0);
      s.move(0.55, 0, -1.75, 0.12).box(0, 0.36, 0, 1.05, 0.74, 0.72, RGB.wall, { bevel: 0.03 }); s.middle = [0, 0.8, 0]; s.face([[-0.62, 0.68, 0.46], [0.62, 0.68, 0.46], [0.56, 1.18, 0], [-0.56, 1.18, 0]], RGB.roof).face([[-0.62, 0.68, -0.46], [0.62, 0.68, -0.46], [0.56, 1.18, 0], [-0.56, 1.18, 0]], RGB.roof).face([[-0.53, 0.70, 0.36], [-0.53, 0.70, -0.36], [-0.52, 1.14, 0]], RGB.wall).face([[0.53, 0.70, 0.36], [0.53, 0.70, -0.36], [0.52, 1.14, 0]], RGB.wall); s.middle = [0, 0, 0]; s.box(0.33, 1.12, -0.14, 0.15, 0.40, 0.15, RGB.rock2, { bevel: 0.02 }).box(-0.22, 0.26, 0.37, 0.23, 0.50, 0.03, RGB.wood, { bevel: 0.01 }).box(0.24, 0.42, 0.37, 0.27, 0.25, 0.03, RGB.gold, { bevel: 0.01, glow: 0.7 });
    }
    return s.move().build();
  }
  const SKY = `uniform float uDusk, uTime, uSun; uniform vec2 uAt;
    void main() {
      vec2 p = vAt * vec2(1.23, 1.0);
      vec3 noon = mix(vec3(0.62, 0.80, 0.84), vec3(0.07, 0.33, 0.74), smoothstep(0.30, 1.0, vAt.y)), eve = mix(vec3(1.25, 0.42, 0.20), vec3(0.22, 0.13, 0.42), smoothstep(0.20, 0.92, vAt.y)), late = mix(vec3(0.16, 0.10, 0.30), vec3(0.020, 0.030, 0.12), smoothstep(0.1, 0.9, vAt.y));
      vec3 c = mix(mix(noon, eve, smoothstep(0.25, 0.85, uDusk)), late, smoothstep(0.97, 1.25, uDusk));
      float d = length(p - uAt * vec2(1.23, 1.0)); vec3 sun = mix(vec3(2.6, 2.1, 1.3), vec3(3.0, 0.95, 0.28), smoothstep(0.3, 0.9, uDusk)); c += (sun * smoothstep(0.062, 0.056, d) + sun * 0.16 * exp(-d * 5.0)) * uSun;
      c += step(0.9975, hash(floor(gl_FragCoord.xy / 1.8))) * smoothstep(0.98, 1.2, uDusk) * vec3(0.7);
      // a sea of clouds, nearer ones lower and larger
      for (int k = 0; k < 4; k++) { float f = float(k), y = 0.44 - f * 0.115, s = 2.2 + f * -0.25; float h = y + 0.11 * fbm(vec2(p.x * s + uTime * (0.006 + 0.004 * f) + f * 7.0, f * 3.0)) + 0.035 * abs(sin(p.x * (7.0 - f) + f * 2.0 + 2.0 * noise(vec2(p.x * 3.0, f)))); float m = smoothstep(h, h - 0.012, vAt.y); vec3 lit = mix(vec3(0.80, 0.92, 1.02), vec3(1.30, 1.06, 0.96), f / 3.0); vec3 low = mix(vec3(1.0, 0.44, 0.32), vec3(0.42, 0.24, 0.48), f / 3.0); vec3 dark = mix(vec3(0.15, 0.11, 0.27), vec3(0.06, 0.06, 0.16), f / 3.0); vec3 tint = mix(mix(lit, low, smoothstep(0.25, 0.85, uDusk)), dark, smoothstep(0.97, 1.25, uDusk)); float up = smoothstep(h - 0.20, h, vAt.y); c = mix(c, tint * mix(vec3(0.46, 0.66, 0.98), vec3(1.10), up), m); }
      gl_FragColor = vec4(c, 1.0); }`;
  const POND = `varying vec3 vSpot; uniform float uTime, uDusk, uPull; uniform vec2 uCloud; ${Glow.NOISE}
    void main() { vec2 p = vSpot.xz; float r = length(p); vec3 deep = mix(vec3(0.05, 0.36, 0.52), vec3(0.10, 0.10, 0.30), smoothstep(0.6, 1.1, uDusk)), pale = mix(vec3(0.42, 0.82, 0.86), vec3(0.95, 0.45, 0.35), smoothstep(0.4, 0.9, uDusk)); float w = noise(p * 5.0 + uTime * 0.6) * 0.5 + noise(p * 9.0 - uTime * 0.8) * 0.5; vec3 c = mix(deep, pale, 0.25 + 0.5 * w * w + 0.25 * smoothstep(0.55, 0.95, r)); c += smoothstep(0.70, 0.76, w) * 0.5; float ring = length(p - uCloud); c += uPull * smoothstep(0.85, 1.0, sin(ring * 26.0 + uTime * 13.0)) * exp(-ring * 2.2) * 0.8; gl_FragColor = vec4(c, 1.0); }`;

  // ---------------------------------------------------------------- stage
  let stage;
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - 0.5; c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.28)); return pow(c, vec3(1.06)) * (1.0 - dot(q, q) * 0.3); }' }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, W / H, 0.5, 60), sky = Glow.cover(SKY, { uDusk: { value: 0 }, uTime: { value: 0 }, uSun: { value: 1 }, uAt: { value: new T.Vector2(0.8, 0.8) } }); scene.add(sky);
    const fill = new T.HemisphereLight(0xdfeaff, 0xc79a86, 1.5), sun = new T.DirectionalLight(0xfff0d0, 2.7); sun.position.set(0.8, 12, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -5.4, right: 5.4, top: 4, bottom: -4, near: 2, far: 20 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5; const side = new T.DirectionalLight(0xffc9a0, 0.8); side.position.set(6, 3, 5); scene.add(fill, sun, side);
    const mesh = (geometry, options = {}, into = scene) => { const m = new T.Mesh(geometry, Glow.clay({ grain: 0.10, rough: 0.85, rim: [0.16, 0.14, 0.16], ...options })); m.castShadow = m.receiveShadow = true; into.add(m); return m; };
    const lands = LEVELS.map((level, k) => { const root = new T.Group(); scene.add(root); mesh(island(level, k), { grain: 0.16, scale: 3 }, root); let water = null; if (level.pond) { const g = new T.CircleGeometry(0.98, 40); g.rotateX(-Math.PI / 2); water = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: 'varying vec3 vSpot; void main() { vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: POND, uniforms: { uTime: sky.material.uniforms.uTime, uDusk: sky.material.uniforms.uDusk, uPull: { value: 0 }, uCloud: { value: new T.Vector2() } } })); water.scale.z = 0.87; water.position.set(level.pond[0], 0.03, level.pond[1]); root.add(water); } return { root, water }; });

    const petal = (tall, wide, tint, tip) => { const g = new T.SphereGeometry(1, 14, 10), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = (p.getY(k) + 1) / 2, w = Math.sin(Math.min(1, u * 0.92 + 0.08) * Math.PI) ** 0.7; p.setXYZ(k, p.getX(k) * wide * (0.3 + w), u * tall, p.getZ(k) * 0.022 + 0.05 * Math.sin(u * 2.6)); } return finish(g, (x, y) => mix3(tint, tip, (y / tall - 0.45) * 1.7)); };
    const shapes = { red: { petal: petal(0.36, 0.105, RGB.red, RGB.red2), count: 9, heart: ball(0, 0.03, 0, 0.13, 0.085, 0.13, RGB.gold, { glow: 0.15 }) }, blue: { petal: petal(0.44, 0.088, RGB.blue, RGB.blue2), count: 7, heart: ball(0, 0.05, 0, 0.075, 0.10, 0.075, RGB.white, { glow: 0.9 }) } }, leafShape = petal(0.34, 0.07, RGB.stem, RGB.leaf), stemShape = new Glow.Solid().turned([[0.036, 0], [0.026, 0.5], [0.030, 1]], 8, RGB.stem).build();
    const plants = LEVELS[EXAM].flowers.flatMap(() => ['red', 'blue'].map((kind) => { const root = new T.Group(), s = shapes[kind]; scene.add(root); const stem = mesh(stemShape, {}, root), leaves = [0.6, 3.5].map((a) => { const m = mesh(leafShape, {}, root); m.rotation.order = 'YXZ'; m.rotation.y = a; return m; }), head = new T.Group(); root.add(head); const heart = mesh(s.heart, { grain: 0 }, head), petals = Array.from({ length: s.count }, (_, k) => { const m = mesh(s.petal, { grain: 0.04, rough: 0.7, rim: kind === 'red' ? [0.5, 0.16, 0.1] : [0.2, 0.25, 0.7] }, head); m.rotation.order = 'YXZ'; m.rotation.y = k / s.count * TAU; return m; }); return { kind, root, stem, leaves, head, heart, petals }; }));

    const cloud = new T.Group(); scene.add(cloud); const body = mesh(puffs([[0, 0.10, 0, 0.62], [-0.46, 0.20, 0, 0.44], [0.44, 0.26, -0.02, 0.48], [-0.10, 0.50, -0.05, 0.42], [-0.86, -0.06, 0, 0.36], [0.90, -0.05, 0, 0.38], [-0.34, -0.02, 0.36, 0.42], [0.36, -0.02, 0.36, 0.42], [0, 0.0, 0.46, 0.42], [-0.62, -0.08, -0.3, 0.36], [0.62, -0.08, -0.3, 0.36]], (x, y) => mix3(light('#b9c8f0'), RGB.white, (y + 0.40) * 1.9), { flat: -0.32, soft: 26, n: 96, glow: 0.30 }), { grain: 0.03, scale: 2, rough: 1, rim: [0.32, 0.30, 0.34], shine: 1 }, cloud);
    const face = new T.Group(); cloud.add(face); face.scale.setScalar(1.4); face.position.set(0, 0.06, 0.86); const eyes = [-1, 1].map((d) => { const e = new T.Group(); e.position.set(d * 0.21, 0.05, -0.03); face.add(e); mesh(ball(0, 0, 0, 0.055, 0.082, 0.04, RGB.ink, { n: 14 }), { grain: 0, rough: 0.3, rim: [0, 0, 0] }, e); mesh(ball(0.018, 0.030, 0.034, 0.018, 0.022, 0.01, RGB.white, { n: 10, glow: 1 }), { grain: 0 }, e); return e; }), cheeks = [-1, 1].map((d) => mesh(ball(d * 0.35, -0.09, -0.09, 0.075, 0.045, 0.03, RGB.blush, { n: 12 }), { grain: 0, rim: [0, 0, 0] }, face)), mouth = mesh(ball(0, 0, 0, 0.062, 0.056, 0.03, light('#8a2f45'), { n: 14 }), { grain: 0, rim: [0, 0, 0] }, face); mouth.position.set(0, -0.09, 0.02); const arc = new T.TorusGeometry(0.055, 0.016, 8, 18, Math.PI); arc.rotateZ(Math.PI); const smile = mesh(finish(arc, light('#5a2440')), { grain: 0, rim: [0, 0, 0] }, face); smile.position.set(0, -0.055, 0.035); smile.castShadow = false; for (const m of [...cheeks, mouth]) m.castShadow = false;
    const dots = Glow.sprites(520); scene.add(dots);
    return (stage = { view, scene, camera, sky: sky.material.uniforms, fill, sun, side, lands, plants, cloud, body, face, eyes, mouth, smile, dots });
  }

  const HIGH = 1.95, frame = (k) => { const [a] = LEVELS[k].size; return { far: 7.2 + a * 2.35, y: 1.02 - a * 0.10 }; };
  function lens(camera, S) { const f = S.lens; camera.position.set(Math.sin(S.t * 0.25) * 0.15, f.far * 0.52 + f.y * 0.4, f.far * 0.86); camera.lookAt(0, f.y, 0); camera.updateMatrixWorld(); }
  const toScreen = (S, x, y, z) => { const s = open(); return s ? GL.toScreen([x, y, z], s.camera, 0, 0, W, H) : [W / 2 + x * 70, H / 2 + z * 40]; };
  function inColumn(S, hand) { const c = S.cloud, top = toScreen(S, c.x, HIGH + 0.2, c.z), foot = toScreen(S, c.x, 0.1, c.z), unit = Math.abs(toScreen(S, c.x + 0.8, 0, c.z)[0] - foot[0]); return Math.abs(hand.x - lerp(foot[0], top[0], 0.5)) < Math.max(34, unit) && hand.y > top[1] - unit && hand.y < foot[1] + unit * 0.55; }
  function aim(S, hand) {
    const level = LEVELS[S.level], spots = [...S.flowers.map((f) => [f.x, f.z, 0.4]), ...(level.pond ? [[...level.pond, 0]] : [])];
    const near = spots.map((p) => { const [x, y] = toScreen(S, p[0], p[2], p[1]); return { p, d: Math.hypot(x - hand.x, (y - hand.y) * 1.1) }; }).sort((a, b) => a.d - b.d)[0]; if (near && near.d < 46) return near.p;
    const s = open(); if (!s) return [0, 0]; const v = new T.Vector3(hand.x / W * 2 - 1, 1 - hand.y / H * 2, 0.5).unproject(s.camera), o = s.camera.position, k = -o.y / (v.y - o.y), x = o.x + (v.x - o.x) * k, z = o.z + (v.z - o.z) * k, r = Math.hypot(x / level.size[0], z / level.size[1]), q = Math.max(1, r); return [x / q, z / q];
  }

  function render(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, H / 2, C.bad, 12, 'center'); return; }
    const t = S.t, { dots } = s, sink = S.sink, c = S.cloud, level = LEVELS[S.level]; lens(s.camera, S); s.sky.uTime.value = t; s.sky.uDusk.value = S.dusk; const sunAt = clamp(S.dusk, 0, 1.2); s.sky.uAt.value.set(0.90 - 0.02 * sunAt, 0.92 - 0.62 * sunAt); s.sky.uSun.value = 1 - ease((S.dusk - 1.0) * 6);
    const night = ease((S.dusk - 0.95) * 4), glow = ease((S.dusk - 0.22) * 1.8); s.sun.intensity = lerp(2.7, 1.0, night) * lerp(1, 0.85, glow); s.sun.color.setRGB(lerp(1, 0.62, night), lerp(lerp(0.90, 0.66, glow), 0.66, night), lerp(lerp(0.74, 0.42, glow), 1, night)); s.fill.intensity = lerp(1.5, 0.75, Math.max(night, glow * 0.4)); s.fill.color.setRGB(lerp(0.80, 0.55, night), lerp(0.88, 0.58, night), 1); s.side.intensity = lerp(0.8, 1.7, glow) * (1 - night * 0.8); s.side.color.setRGB(1, lerp(0.72, 0.42, glow), lerp(0.5, 0.22, glow));
    s.lands.forEach(({ root, water }, k) => { root.visible = k === S.level; root.position.y = -sink; if (water && k === S.level) { water.material.uniforms.uPull.value = toward(water.material.uniforms.uPull.value, S.drinking ? 1 : 0, 6, S.dt); water.material.uniforms.uCloud.value.set(c.x - level.pond[0], (c.z - level.pond[1]) / 0.87); } });
    dots.begin();
    const used = {}; for (const f of S.flowers) used[`${f.i}${f.kind}`] = f;
    s.plants.forEach((p, k) => {
      const f = used[`${k >> 1}${p.kind}`]; p.root.visible = Boolean(f); if (!f) return; const o = f.open, sway = Math.sin(t * 1.6 + f.x * 2) * 0.05, jolt = f.jolt * Math.sin(t * 34) * 0.16, tall = 0.42 + 0.34 * o + 0.05 * Math.sin(Math.min(1, o) * Math.PI);
      p.root.position.set(f.x, -sink, f.z); p.root.scale.setScalar(level.exam ? 1.25 : 1); p.root.rotation.z = sway + jolt; p.stem.scale.set(1, tall, 1); p.leaves.forEach((m) => { m.position.y = 0.06; m.rotation.x = 1.25 - 0.45 * o; m.scale.setScalar(0.6 + 0.4 * o); });
      const droop = (1 - ease(o * 2)) * 0.75; p.head.position.set(0, tall, 0); p.head.rotation.set(lerp(0.42, 0.62, o), 0, droop); const size = 0.95 + 0.33 * o; p.head.scale.setScalar(size); p.heart.scale.setScalar(0.3 + 0.7 * o); p.petals.forEach((m, q) => { m.rotation.x = lerp(0.10, p.kind === 'red' ? 1.28 : 1.02, ease(o)) + (q % 2) * 0.10 * o; m.material.uniforms.uShine.value = 1; });
      if (o > 0.6 && p.kind === 'blue') dots.put(f.x, tall + 0.1 - sink, f.z, 0.55, [0.35, 0.45, 1.3], 0.28 * o, DOT.glow);
      // how far the flower is, as a ring of light round its foot
      if (f.got > 0.01 && !f.done && S.phase === 'play') for (let q = 0; q < 24; q++) { const a = q / 24 * TAU - Math.PI / 2, on = q / 24 < f.got; dots.put(f.x + Math.cos(a) * 0.46, 0.04, f.z + Math.sin(a) * 0.46, on ? 0.042 : 0.02, on ? (p.kind === 'red' ? [1.3, 0.5, 0.3] : [0.22, 0.34, 1.5]) : [1, 1, 1], on ? 1 : 0.5, DOT.disc, { solid: 1 }); }
    });
    const full = S.size, bob = Math.sin(t * 1.5) * 0.05, lean = clamp(c.vx * 0.05, -0.22, 0.22); s.cloud.position.set(c.x, HIGH + bob + S.sink * 0.0, c.z); s.cloud.rotation.set(0.10, clamp(c.vx * 0.06, -0.35, 0.35), -lean); const wring = S.raining ? Math.sin(t * 26) * 0.025 : 0; s.cloud.scale.set(full * (1 + Math.abs(c.vx) * 0.018 + wring), full * (1 - Math.abs(c.vx) * 0.014 - wring), full);
    const gray = S.gray; s.body.material.color.setRGB(1 - 0.30 * gray, 1 - 0.24 * gray, 1 - 0.12 * gray); const blink = Math.abs(((t * 0.29) % 1) - 0.5) < 0.012, happy = S.phase === 'done' && opened(S) === S.flowers.length; s.eyes.forEach((e, k) => { e.scale.y = blink ? 0.12 : happy ? 0.35 : S.raining ? 0.45 : S.water < 0.05 ? 0.8 : 1; e.rotation.z = (k ? -1 : 1) * (S.raining ? 0.5 : S.dry ? -0.5 : 0); }); s.mouth.scale.set(happy ? 1.7 : S.drinking ? 0.8 : 1, happy ? 1.4 : S.drinking ? 1.3 + 0.4 * Math.sin(t * 20) : S.raining ? 0.5 : S.water < 0.05 ? 0.35 : 0.6, 1); const calm = !happy && !S.drinking && !S.raining && S.water >= 0.05; s.smile.visible = calm; s.mouth.visible = !calm; s.face.position.x = clamp(c.vx * 0.03, -0.12, 0.12);
    if (S.raining) for (let k = 0; k < 70; k++) { const age = (t * (1.7 + 0.5 * U.hash(k, 3)) + U.hash(k, 4)) % 1, a = U.hash(k, 1) * TAU, r = Math.sqrt(U.hash(k, 2)) * 0.72 * full, y = lerp(HIGH - 0.32, 0.02, age); dots.put(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r * 0.8, 0.017, [0.20, 0.52, 1.05], 0.85, DOT.disc, { solid: 1, tall: 7 }); if (age > 0.86) dots.put(c.x + Math.cos(a) * r, 0.03, c.z + Math.sin(a) * r * 0.8, 0.03 + (age - 0.86) * 0.7, [0.75, 0.9, 1.2], (1 - age) * 5, DOT.ring, { solid: 1, tall: 0.45 }); }
    if (S.drinking) for (let k = 0; k < 46; k++) { const age = (t * 0.9 + U.hash(k, 5)) % 1, a = U.hash(k, 6) * TAU + age * 5, r = (0.55 - 0.3 * age) * (0.4 + U.hash(k, 7)); dots.put(c.x + Math.cos(a) * r, 0.06 + age * age * (HIGH - 0.45), c.z + Math.sin(a) * r, 0.045 * (1 - age * 0.4), [0.35, 0.75, 1.15], 0.95, DOT.disc, { solid: 1 }); }
    if (S.dry) for (let k = 0; k < 3; k++) { const age = (t * 0.8 + k / 3) % 1; dots.put(c.x + (k - 1) * 0.16, HIGH - 0.4 - age * 0.25, c.z + 0.2, 0.05, [0.9, 0.9, 1.0], (1 - age) * 0.6, DOT.puff, { solid: 1 }); }
    for (const n of S.news) { const age = n.t / 1.1, tint = n.kind === 'red' ? [1.6, 0.75, 0.3] : [0.7, 0.85, 1.8]; dots.put(n.x, 0.55 - sink, n.z, 0.3 + age * 1.0, tint, (1 - age) ** 2, DOT.ring, { solid: 0.5 }); for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, r = 0.25 + age * 0.9 * (0.6 + 0.5 * U.hash(k, 2)); dots.put(n.x + Math.cos(a) * r, 0.6 + age * 0.8 * U.hash(k, 3) - age * age * 0.5 - sink, n.z + Math.sin(a) * r, 0.05 * (1 - age), tint, 1, DOT.disc, { solid: 1 }); } }
    // butterflies come for open flowers
    for (const f of S.flowers) if (f.open > 0.9) for (let k = 0; k < 2; k++) { const a = t * (0.9 + 0.3 * k) + f.i * 2 + k * 3, x = f.x + Math.cos(a) * 0.5, y = 0.85 + Math.sin(a * 2.3) * 0.16 + k * 0.15 - sink, z = f.z + Math.sin(a) * 0.4, flap = Math.abs(Math.sin(t * 13 + k * 2 + f.i)); for (const d of [-1, 1]) dots.put(x + d * 0.045 * flap, y + 0.03 * (1 - flap), z, 0.055, f.kind === 'red' ? [1.3, 0.95, 0.35] : [1.1, 1.1, 1.3], 1, DOT.disc, { solid: 1, turn: d * 0.7, tall: 1.5 }); }
    if (S.dusk > 0.9) for (let k = 0; k < 24; k++) dots.put((U.hash(k, 1) - 0.5) * 8 + Math.sin(t * 0.5 + k) * 0.4, 0.3 + U.hash(k, 2) * 1.6 + Math.sin(t + k * 2) * 0.1 - sink, (U.hash(k, 3) - 0.5) * 4, 0.06, [1.8, 1.5, 0.5], (0.5 + 0.5 * Math.sin(t * 2 + k * 5)) * ease((S.dusk - 0.9) * 5), DOT.glow);
    dots.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, H], { glow: 0.22, time: t, expose: 0.86 });
  }

  // ---------------------------------------------------------------- paper on top of the picture
  const put = (ctx, text, x, y, size, color, align = 'left', weight = 600, family) => { ctx.font = U.font(size, weight, family); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); };
  const card = (ctx, x, y, w, h, fill = CREAM, r = 14) => { ctx.save(); ctx.shadowColor = '#1a103060'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); };
  const BUTTON = [220, 442, 200, 50];
  const button = (ctx, S, text) => { const hot = S.hover, [x, y, w, h] = BUTTON; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fillStyle = hot ? '#2a9370' : GREEN; ctx.fill(); put(ctx, text, x + w / 2, y + 32, 19, CREAM, 'center'); };
  function manual(ctx, S) {
    const drop = (1 - ease(S.clock * 2.2)) * 40; ctx.save(); ctx.translate(0, drop); ctx.globalAlpha = ease(S.clock * 3); card(ctx, 34, 14, W - 68, H - 28); put(ctx, 'Manual for Clouds', 60, 50, 22, INK, 'left', 700);
    let y = 74; for (const [head, body] of MANUAL) { ctx.font = U.font(15, 700); const indent = ctx.measureText(`${head}. `).width; put(ctx, `${head}.`, 60, y, 15, INK, 'left', 700); ctx.font = U.font(15, 500); let line = '', x = 60 + indent; for (const word of body.split(' ')) { const next = line ? `${line} ${word}` : word; if (x + ctx.measureText(next).width > W - 60) { put(ctx, line, x, y, 15, INK, 'left', 500); y += 20.6; x = 60; line = word; } else line = next; } put(ctx, line, x, y, 15, INK, 'left', 500); y += 28; }
    button(ctx, S, 'OK, start'); ctx.restore();
  }
  const seconds = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v)));
  function flowersRow(ctx, x, y, done, size = 13) { LEVELS[EXAM].flowers.forEach(([kind], k) => { const on = done[k], cx = x + k * size * 2.35; for (let q = 0; q < 6; q++) { const a = q / 6 * TAU - Math.PI / 2; U.circle(ctx, cx + Math.cos(a) * size * 0.52, y + Math.sin(a) * size * 0.52, size * 0.40, on ? (kind === 'red' ? CORAL : BLUE) : '#d9d0dc'); } U.circle(ctx, cx, y, size * 0.36, on ? '#ffd257' : '#f1ebf0'); }); }
  function verdict(ctx, S) {
    const grow = ease(S.clock * 2.4); ctx.save(); ctx.globalAlpha = grow; ctx.translate(0, (1 - grow) * 30); const two = S.taught, a = S.first, b = S.second;
    if (!two) { card(ctx, 90, 190, W - 180, 316); put(ctx, a.open === 5 ? 'All five. You needed no teaching.' : `The sun is down. ${a.open} of 5 are open.`, W / 2, 234, 22, INK, 'center', 700); flowersRow(ctx, W / 2 - 61, 264, a.done); put(ctx, `The manual has ${WORDS} words.`, W / 2, 318, 19, INK, 'center', 500); put(ctx, `You gave it ${seconds(S.read)} seconds.`, W / 2, 348, 19, CORAL, 'center', 700); put(ctx, 'Now the same rules, without the manual.', W / 2, 398, 17, SOFT, 'center', 500); button(ctx, S, 'Go'); }
    else {
      card(ctx, 50, 176, W - 100, 330); [['The manual', a, WORDS, `${seconds(S.read)} s of reading`], ['Four small levels', b, S.hintWords, S.hints ? `${S.hints} ${S.hints === 1 ? 'hint' : 'hints'}, when you were stuck` : b.open === 5 ? 'no hint, you were never stuck' : 'no hint']].filter(([, r]) => r).forEach(([name, r, words, note], k) => { const x = a ? 82 + k * 254 : 200; put(ctx, name, x, 216, 20, r === b ? GREEN : INK, 'left', 700); flowersRow(ctx, x + 12, 246, r.done); put(ctx, `${r.open} of 5 open`, x, 290, 18, INK, 'left', 600); put(ctx, r.open === 5 ? `in ${seconds(r.time)} seconds` : 'when the sun set', x, 314, 16, SOFT, 'left', 500); put(ctx, `${words} words`, x, 352, 18, INK, 'left', 600); put(ctx, note, x, 376, 14.5, SOFT, 'left', 500); });
      if (a) { ctx.fillStyle = '#d9d0dc'; ctx.fillRect(W / 2 - 1, 200, 2, 180); } put(ctx, S.hints ? 'You were told only what you were stuck on.' : a ? 'Nobody told you the rules the second time.' : 'Nobody told you a single rule.', W / 2, 420, 17, INK, 'center', 600); button(ctx, S, 'Play again');
    }
    ctx.restore();
  }
  function overlay(ctx, S) {
    if (S.phase === 'manual') return manual(ctx, S); if (S.phase === 'verdict') return verdict(ctx, S);
    const level = LEVELS[S.level]; if (S.phase === 'rise' && !S.taught && S.clock < 0.2) return;
    if (level.exam) { pill(ctx, 14, 14, `${opened(S)} of 5 open`, { size: 17, color: CORAL }); const left = clamp(1 - S.time / DAY, 0, 1), x = W - 164; ctx.fillStyle = C.bg + 'cc'; ctx.beginPath(); ctx.roundRect(x, 14, 150, 32, 16); ctx.fill(); ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.roundRect(x + 38, 26, 98, 8, 4); ctx.fill(); ctx.fillStyle = left < 0.25 ? CORAL : '#ffd257'; ctx.beginPath(); ctx.roundRect(x + 38, 26, Math.max(8, 98 * left), 8, 4); ctx.fill(); U.circle(ctx, x + 20, 30, 6.5, '#ffd257'); ctx.strokeStyle = '#ffd257'; ctx.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; ctx.beginPath(); ctx.moveTo(x + 20 + Math.cos(a) * 9, 30 + Math.sin(a) * 9); ctx.lineTo(x + 20 + Math.cos(a) * 11.5, 30 + Math.sin(a) * 11.5); ctx.stroke(); } ctx.lineWidth = 1; }
    else for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(30 + k * 25, 30, 8, 0, TAU); ctx.fillStyle = k < S.level || (k === S.level && S.phase === 'done') ? CORAL : CREAM + (k === S.level ? 'ff' : '70'); ctx.fill(); }
    if (S.hint && S.phase === 'play') pill(ctx, W / 2, 62, S.hint, { align: 'center', size: 20 });
  }

  // ---------------------------------------------------------------- running it
  // The visitor who plays by itself: in the first garden it has read nothing. Each entry is where, how long, and pressed or not.
  const PLANS = { first: [['f1', 1.9, 1], ['f1', 0.4, 0], ['f0', 2.6, 1], ['f2', 2.2, 1], ['f3', 2.8, 1], ['f3', 0.5, 0], ['f4', 3.2, 1], ['f3', 1.7, 1], ['f1', 1.5, 1], ['f0', 2.6, 1], ['f2', 9, 1]], 0: [['', 0.9, 0], ['f0', 3, 1]], 1: [['', 0.4, 0], ['f0', 1.35, 1], ['', 0.4, 0], ['f1', 9, 1]], 2: [['', 0.4, 0], ['f0', 0.5, 1], ['', 0.5, 0], ['p', 0.2, 1], ['', 1.5, 0], ['f0', 9, 1]], 3: [['', 2.3, 0], ['f1', 0.2, 1], ['', 9, 0]], 4: [['f1', 0.2, 1], ['', 2.3, 0], ['f0', 2.0, 1], ['p', 0.2, 1], ['', 2.0, 0], ['f2', 2.1, 1], ['f3', 0.2, 1], ['', 2.6, 0], ['f4', 9, 1]] };
  function robot(S, dt) {
    const h = S.hand, plan = PLANS[S.level === EXAM && !S.taught ? 'first' : S.level], [spot, long, down] = plan[Math.min(S.step, plan.length - 1)]; if (!down || h.down) S.stepAt += dt; h.show = toward(h.show, 1, 5, dt);
    if (spot) { const level = LEVELS[S.level], [x, z] = spot === 'p' ? level.pond : [S.flowers[+spot[1]].x, S.flowers[+spot[1]].z], [px, py] = toScreen(S, x, 0.35, z); h.x = toward(h.x, px, 13, dt); h.y = toward(h.y, py, 13, dt); h.down = Boolean(down) && Math.hypot(h.x - px, h.y - py) < 14; } else h.down = false;
    if (S.stepAt > long) { S.step++; S.stepAt = 0; }
  }
  function next(S) {
    if (S.phase === 'manual') { S.read = S.clock; begin(S, EXAM); S.sink = 0; }
    else if (S.phase === 'verdict' && !S.taught) { S.taught = true; S.to = 0; S.phase = 'sink'; S.clock = 0; }
    else if (S.phase === 'verdict') Object.assign(S, fresh(S.mine, S));
  }
  function fresh(mine = false, old = {}) {
    const S = { t: old.t || 0, dt: 0, mine, taught: false, read: 0, first: null, second: null, hints: 0, hintWords: 0, news: [], sink: 0, dusk: 0, size: 0.8, gray: 0, hover: false, hand: old.hand || { x: 330, y: 380, down: false, show: 0 }, lens: { ...frame(EXAM) }, to: 0 };
    begin(S, EXAM); S.phase = 'manual'; return S;
  }
  function update(S, dt, P, I) {
    if (!I.auto && !S.mine) { Object.assign(S, fresh(true, S)); S.swallow = true; }
    S.t += dt; S.dt = dt; S.clock += dt;
    if (P.start === 'the small levels' && S.phase === 'manual') { S.taught = true; S.read = 0; S.first = null; begin(S, 0); S.sink = 0; S.lens = frame(0); }
    const m = I.mouse, k = I.keys, inside = m.inside && m.x > BUTTON[0] && m.x < BUTTON[0] + BUTTON[2] && m.y > BUTTON[1] && m.y < BUTTON[1] + BUTTON[3], paper = S.phase === 'manual' || S.phase === 'verdict';
    if (S.swallow && !m.down) S.swallow = false;
    S.hover = S.mine && paper && inside; const keys = [(k.has('ArrowRight') || k.has('KeyD')) - (k.has('ArrowLeft') || k.has('KeyA')), (k.has('ArrowDown') || k.has('KeyS')) - (k.has('ArrowUp') || k.has('KeyW'))];
    if (paper) {
      if (S.mine) { if (!S.swallow && ((m.clicked && inside) || I.pressed.has('Enter') || I.pressed.has('Space')) && S.clock > 0.25) next(S); }
      else { const h = S.hand; h.show = toward(h.show, 1, 5, dt); h.down = false; const wait = S.phase === 'manual' ? 2.3 : S.taught ? 7 : 4.2; if (S.clock < wait - 0.9) { h.x = toward(h.x, 580, 4, dt); h.y = toward(h.y, 480, 4, dt); } else { h.x = toward(h.x, 330, 7, dt); h.y = toward(h.y, 470, 7, dt); } if (S.clock > wait) next(S); }
    }
    if (S.phase === 'rise') { S.sink = toward(S.sink, 0, 5, dt); if (S.clock > (S.sink > 0.02 ? 9 : 0.35)) { S.sink = 0; S.phase = 'play'; S.clock = 0; } }
    if (S.phase === 'play') { if (!S.mine) robot(S, dt); play(S, dt, S.mine ? { x: m.x, y: m.y, down: m.down && !S.swallow, keys, rain: k.has('Space') } : S.hand); }
    if (S.phase === 'done') {
      const exam = LEVELS[S.level].exam;
      if (S.clock > (exam ? 1.5 : 3.0)) {
        if (exam) { const r = { open: opened(S), time: S.time, done: S.flowers.map((f) => f.done) }; if (S.taught) S.second = r; else S.first = r; S.phase = 'verdict'; S.clock = 0; }
        else { S.to = S.level + 1; S.phase = 'sink'; S.clock = 0; }
      }
    }
    if (S.phase === 'sink') { S.sink += dt * (2 + S.sink * 6); if (S.clock > 0.75) { begin(S, S.to); S.sink = 8; } }
    const f = frame(S.level); if (S.phase !== 'sink') { S.lens.far = toward(S.lens.far, f.far, 5, dt); S.lens.y = toward(S.lens.y, f.y, 5, dt); }
    const exam = LEVELS[S.level].exam, dusk = exam && S.phase !== 'manual' ? (S.phase === 'done' || S.phase === 'verdict' ? (opened(S) === 5 ? S.time / DAY * 0.9 : 1.3) : S.time / DAY) : 0; S.dusk = toward(S.dusk, dusk, S.phase === 'play' ? 6 : 2, dt);
    S.size = toward(S.size, 0.52 + 0.56 * S.water, 7, dt); S.gray = toward(S.gray, S.raining ? 0.8 : S.water * 0.22, 6, dt);
    for (const p of S.flowers) { p.open += (((p.done ? 1.0 : p.got * 0.42) - p.open) * (p.done ? 7 : 9)) * dt; p.jolt = toward(p.jolt, 0, 5, dt); }
    S.news = S.news.filter((n) => (n.t += dt) < 1.1);
  }
  function reading(S) {
    const level = LEVELS[S.level];
    if (S.phase === 'manual') return `A manual of ${WORDS} words. Every rule of the game is in it, and none of them can be used yet.`;
    if (S.phase === 'verdict') return !S.first ? 'Each rule came right before you needed it, and one at a time.' : !S.taught ? 'A page like that is easy to skip, and easy to forget before you need it. That is not the player\'s fault.' : 'The same garden and the same rules. The second time, each rule came right before you needed it, and one at a time.';
    if (level.exam) return S.taught ? (S.first ? 'The garden from before. Nothing in it is new now.' : 'Every rule at once. You have met each of them before.') : 'Red and blue flowers, a pond, a setting sun. What did the manual say?';
    if (S.phase === 'done' || S.phase === 'sink') return level.why;
    return S.hint ? 'This hint is only for players who are stuck. Everybody else never sees it.' : `Level ${S.level + 1}. Not a word on the screen.`;
  }

  define('onboarding-tutorials', {
    h: H,
    params: [{ k: 'start', label: 'Start with', type: 'select', options: ['the manual', 'the small levels'], v: 'the manual', reset: true }],
    play: { controls: 'press a place to go there, hold to rain' },
    hint: 'You are the cloud. The game first gives you a manual, measures how long you look at it, and puts you in a garden with every rule at once. Then four tiny levels teach the same rules without words, and you get the garden again. After each level the line below says how it was arranged.',
    modelNote: 'This is not an experiment. The second garden is also your second try, so some of the difference is practice. While nobody plays, a script plays someone who did not read the manual.',
    init: () => fresh(),
    update,
    draw(ctx, S) {
      render(ctx, S); overlay(ctx, S); const h = S.hand;
      if (!S.mine && h.show > 0.02) { ctx.save(); ctx.globalAlpha = h.show; if (h.down) { ctx.lineWidth = 3; U.circle(ctx, h.x, h.y, 17 + 2 * Math.sin(S.t * 9), null, CREAM); } ctx.translate(h.x, h.y); ctx.scale(1.6, 1.6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.lineTo(3.6, 11.8); ctx.lineTo(6, 17); ctx.lineTo(8.6, 15.8); ctx.lineTo(6.2, 10.8); ctx.lineTo(11, 10.6); ctx.closePath(); ctx.fillStyle = CREAM; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); }
      U.captions = [{ color: S.taught ? C.good : C.yellow, caption: reading(S) }];
    },
  });
})();
