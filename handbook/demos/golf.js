// needs: glow
// Information and randomness: night golf over the clouds. The wind is one of 100 equally likely winds, and every arc on
// screen is one of them. The rules, the islands and the winds never change, only when the wind is rolled and when the
// player sees it: before the aim, hidden until the first ball lands, or rolled after the swing.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 424, PANEL = 170, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the rules
  const MODES = ['first', 'hidden', 'last'], BALLS = 3, DRIFT = 0.15, LOFT = 0.37;
  const WINDS = Array.from({ length: 100 }, (_, k) => { const p = (k + 0.5) / 100; return 0.5513 * Math.log(p / (1 - p)); });
  const ISLES = [
    { x: -11, z: -24, r: 5.5, worth: 1, tone: '#8fd0ff' },
    { x: 11, z: -38, r: 4.05, worth: 2, tone: '#7df0b0' },
    { x: -2, z: -54, r: 2.5, worth: 4, tone: '#ffd45e' },
  ];
  const TEE = [0, 2.2, 0];
  // Where a ball aimed at (x, z) comes down in a wind. A longer flight gives the wind more time.
  const landing = (aim, wind, gust) => [aim.x + wind * gust * DRIFT * Math.hypot(aim.x, aim.z), aim.z];
  const isleAt = ([x, z]) => ISLES.findIndex((i) => Math.hypot(x - i.x, z - i.z) <= i.r);
  function odds(aim, winds, gust) { const n = [0, 0, 0]; for (const w of winds) { const k = isleAt(landing(aim, w, gust)); if (k >= 0) n[k]++; } return n.map((v) => v * 100 / winds.length); }
  const worth = (n) => n.reduce((s, v, k) => s + v / 100 * ISLES[k].worth, 0);
  const aimAt = (isle, wind, gust) => { const aim = { x: isle.x, z: isle.z }; for (let k = 0; k < 9; k++) aim.x = isle.x - wind * gust * DRIFT * Math.hypot(aim.x, aim.z); return aim; };
  // The best a player can average over a hole: with the wind known, the far island every time.
  function best(gust) { const sure = Math.max(...ISLES.map((i) => i.worth)), blind = Math.max(...ISLES.map((i) => worth(odds(i, WINDS, gust)))); return { first: sure * BALLS, hidden: blind + sure * (BALLS - 1), last: blind * BALLS }; }

  // ---------------------------------------------------------------- the camera
  const LENS = 35, EYE = [0, 15, 29], AIM = [0, 7.2, -25];
  const cam = (() => { const f = AIM.map((v, k) => v - EYE[k]), n = Math.hypot(...f), fwd = f.map((v) => v / n), up = [0, -fwd[2], fwd[1]]; return { fwd, up, zoom: VIEW / 2 / Math.tan(LENS / 2 * Math.PI / 180) }; })();
  function project([x, y, z]) { const d = [x - EYE[0], y - EYE[1], z - EYE[2]], far = d[1] * cam.fwd[1] + d[2] * cam.fwd[2], k = cam.zoom / far; return [W / 2 + d[0] * k, VIEW / 2 - (d[1] * cam.up[1] + d[2] * cam.up[2]) * k, k]; }
  function ground(px, py) { const a = (px - W / 2) / cam.zoom, b = (VIEW / 2 - py) / cam.zoom, d = [a, cam.fwd[1] + b * cam.up[1], cam.fwd[2] + b * cam.up[2]], k = d[1] < -0.02 ? -EYE[1] / d[1] : 200; return { x: clamp(EYE[0] + d[0] * k, -27, 27), z: clamp(EYE[2] + d[2] * k, -62, -14) }; }

  // ---------------------------------------------------------------- shapes
  const TINT = Object.fromEntries(Object.entries({ grass: '#4fae6e', grass2: '#3c9468', edge: '#8fd98a', rock: '#5b5f94', rock2: '#3b3d6e', rock3: '#7f7fb4', fur: '#f3f1ff', fur2: '#cfd0ee', nose: '#1c1a30', scarf: '#ff5a4e', wood: '#7b5a52', metal: '#c8d4f2', wall: '#e9e2f4', roof: '#e2546a', window: '#ffc56b', pink: '#ff9fd0', pink2: '#d76bb4', trunk: '#54407a', flag: '#ffd45e', white: '#ffffff', tee: '#fff0c0' }).map(([k, v]) => [k, light(v)]));
  function isleShape(r, seed, deep = 1.5) {
    const s = new Glow.Solid(), n = 30, wob = (k, i) => 1 + (U.hash(k, i, seed) - 0.5) * (i > 3 ? 0.03 : 0.22);
    s.turned([[0, -r * deep], [r * 0.22, -r * deep * 0.72], [r * 0.52, -r * deep * 0.42], [r * 0.86, -r * 0.34], [r * 1.0, -0.35], [r * 1.0, -0.04]], n, [TINT.rock2, TINT.rock2, TINT.rock, TINT.rock3, TINT.rock3], { smooth: false, wobble: wob });
    s.turned([[r * 1.0, -0.05], [r * 0.985, 0.0], [r * 0.8, 0.02], [0, 0.03]], n, [TINT.edge, TINT.grass, TINT.grass2]);
    for (let k = 0; k < 6; k++) { const a = U.hash(k, 3, seed) * TAU, q = r * (0.3 + 0.45 * U.hash(k, 4, seed)), l = r * (0.25 + 0.4 * U.hash(k, 5, seed)); s.move(Math.cos(a) * q, -r * 0.34, Math.sin(a) * q).turned([[0, -l], [r * 0.1, -l * 0.3], [r * 0.14, 0]], 6, TINT.rock2, { smooth: false }); }
    return s.move();
  }
  const blob = (s, x, y, z, r, tint, seed) => s.move(x, y, z).turned([[0, -r * 0.8], [r * 0.75, -r * 0.55], [r, 0], [r * 0.8, r * 0.55], [0, r * 0.85]], 9, tint, { smooth: false, glow: 0.16, wobble: (k, i) => 0.88 + 0.24 * U.hash(k, i, seed) }).move();
  function tree(s, x, z, h, seed) { s.move(x, 0, z).turned([[0.16 * h, 0], [0.08 * h, h * 0.55], [0.06 * h, h]], 7, TINT.trunk).move(); blob(s, x, h * 1.05, z, h * 0.52, TINT.pink, seed); blob(s, x - h * 0.42, h * 0.84, z + 0.1, h * 0.36, TINT.pink2, seed + 1); blob(s, x + h * 0.4, h * 0.88, z - 0.1, h * 0.38, TINT.pink, seed + 2); }
  function isles() {
    const list = ISLES.map((i, k) => isleShape(i.r, k + 3));
    list[0].box(-2.6, 0.75, -3.0, 2.3, 1.5, 1.7, TINT.wall, { bevel: 0.06 }).box(-2.6, 0.62, -2.13, 0.5, 1.0, 0.05, TINT.wood).box(-3.3, 0.9, -2.13, 0.45, 0.45, 0.05, TINT.window, { glow: 2.6 }).box(-1.9, 0.9, -2.13, 0.45, 0.45, 0.05, TINT.window, { glow: 2.6 });
    const roof = list[0]; roof.middle = [-2.6, 1.6, -3]; for (const q of [1, -1]) roof.face([[-3.95, 1.45, -3 + q * 1.1], [-1.25, 1.45, -3 + q * 1.1], [-1.25, 2.5, -3], [-3.95, 2.5, -3]], TINT.roof); for (const x of [-3.85, -1.35]) roof.face([[x, 1.45, -4.0], [x, 1.45, -2.0], [x, 2.45, -3]], TINT.wall); roof.middle = [0, 0, 0];
    list[0].box(-1.7, 2.5, -3.3, 0.35, 0.9, 0.35, TINT.rock3); tree(list[0], 2.2, -3.8, 1.7, 5); tree(list[0], -4.4, -0.9, 1.2, 9);
    tree(list[1], -2.1, -2.5, 1.9, 12); tree(list[1], 1.6, -3.0, 1.4, 15); tree(list[1], 3.2, -1.3, 1.0, 18);
    list[2].turned([[0.07, 0], [0.05, 4.4], [0, 4.45]], 8, TINT.white); list[2].move(-1.5, 0, -1.3).turned([[0.45, -0.1], [0.4, 0.3], [0, 0.5]], 7, TINT.rock3, { smooth: false }).move();
    return list.map((s) => s.build());
  }
  const ball = (r, n = 9, y = 0, tall = 1) => Array.from({ length: n + 1 }, (_, k) => { const a = -Math.PI / 2 + k / n * Math.PI; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * tall]; });
  // A bear cub that faces +z.
  function bearShape() {
    const s = new Glow.Solid();
    for (const q of [-1, 1]) { s.move(q * 0.36, 0, 0.05).turned([[0, 0], [0.33, 0.02], [0.34, 0.3], [0.28, 0.6], [0, 0.7]], 14, TINT.fur2).move(q * 0.36, 0.14, 0.28).turned(ball(0.2), 12, TINT.fur).move(); }
    s.turned([[0, 0.35], [0.5, 0.42], [0.72, 0.8], [0.66, 1.35], [0.42, 1.8], [0, 1.95]], 20, TINT.fur); s.move(0, 0.75, -0.72).turned(ball(0.17), 10, TINT.fur2).move();
    s.move(0, 2.1, 0.08).turned(ball(0.56, 10, 0, 0.92), 20, TINT.fur).move(0, 1.98, 0.55).turned(ball(0.25, 8, 0, 0.8), 14, TINT.fur2).move(0, 2.06, 0.78).turned(ball(0.085), 10, TINT.nose).move();
    for (const q of [-1, 1]) s.move(q * 0.4, 2.55, 0).turned(ball(0.19), 12, TINT.fur).move(q * 0.4, 2.55, 0.1).turned(ball(0.12), 10, TINT.pink).move(q * 0.24, 2.2, 0.55).turned(ball(0.065), 8, TINT.nose).move();
    s.turned([[0.44, 1.62], [0.53, 1.66], [0.53, 1.82], [0.42, 1.86]], 18, TINT.scarf); return s.build();
  }
  // Both arms and the club turn round the chest, which is the origin here.
  function clubShape() { const s = new Glow.Solid(), rod = (a, b, r, tint) => { const n = 9; for (let k = 0; k < n; k++) { const at = (p, q) => { const w = q / n * TAU; return [p[0] + Math.cos(w) * r, p[1] + Math.sin(w) * r * 0.55, p[2] + Math.sin(w) * r * 0.85]; }; s.middle = a.map((v, i) => (v + b[i]) / 2); s.face([at(a, k), at(a, k + 1), at(b, k + 1), at(b, k)], tint); } }; for (const q of [-1, 1]) rod([q * 0.5, 0.1, 0.1], [q * 0.06, -0.42, 0.78], 0.17, TINT.fur); s.middle = [0, 0, 0]; s.move(0, -0.45, 0.8).turned(ball(0.2), 10, TINT.fur).move(); rod([0, -0.3, 0.72], [0, -1.42, 1.42], 0.05, TINT.metal); s.middle = [0, 0, 0]; s.box(0, -1.42, 1.5, 0.22, 0.2, 0.42, TINT.scarf, { bevel: 0.05 }); return s.build(); }
  function flagShape() { const g = new T.PlaneGeometry(2.4, 1.3, 12, 4); g.translate(1.2, 0, 0); const n = g.attributes.position.count; g.setAttribute('color', new T.BufferAttribute(new Float32Array(Array.from({ length: n }, () => TINT.flag).flat()), 3)); g.setAttribute('glow', new T.BufferAttribute(new Float32Array(n).fill(0.5), 1)); return g; }

  const SKY_FRAG = `uniform float uTime, uWind; uniform vec2 uLens; uniform vec3 uEye, uFwd, uUp;
    void main() {
      vec2 q = (vAt * 2.0 - 1.0) * uLens; vec3 d = normalize(uFwd + vec3(q.x, 0.0, 0.0) + uUp * q.y); vec2 p = vec2(d.x / -d.z, d.y / -d.z); vec3 c;
      float m = distance(p, vec2(0.185, 0.095)), haze = exp(-abs(d.y) * 9.0);
      vec3 rim = vec3(0.022, 0.095, 0.15) + vec3(0.12, 0.18, 0.24) * exp(-m * 4.5);
      if (d.y > 0.0) {
        c = mix(vec3(0.020, 0.055, 0.13), vec3(0.006, 0.012, 0.05), smoothstep(0.0, 0.3, p.y)) + rim * haze * 0.9;
        vec2 cell = floor(p * 230.0); float s = hash(cell); c += step(0.988, s) * (0.6 + 0.4 * sin(uTime * 1.5 + s * 3000.0)) * vec3(0.8, 0.9, 1.2) * (1.0 - haze) * 1.3 * smoothstep(0.5, 0.2, length(fract(p * 230.0) - 0.5));
        for (int k = 0; k < 3; k++) { float f = float(k), x = p.x * (1.6 + f * 0.5) + f * 3.1 + 0.35 * noise(vec2(p.x * 3.0 + f, uTime * 0.10 + f)), base = 0.020 + f * 0.018 + 0.045 * noise(vec2(x * 1.7, uTime * 0.05 + f * 9.0)), ray = 0.45 + 0.75 * noise(vec2(x * 26.0, uTime * 0.35 + f * 4.0)), up = (p.y - base) / (0.085 + 0.03 * f); float veil = smoothstep(0.0, 0.08, up) * exp(-up * 2.6) * ray * smoothstep(0.30, 0.62, noise(vec2(x * 1.3 - uTime * 0.03, f * 5.0))); c += veil * mix(vec3(0.06, 0.95, 0.55), vec3(0.45, 0.18, 0.95), clamp(up * 0.9, 0.0, 1.0)) * 0.9; }
        c += vec3(5.0, 5.2, 5.6) * smoothstep(0.034, 0.031, m) * (0.75 + 0.35 * noise(p * 60.0)) + vec3(0.30, 0.42, 0.55) * exp(-m * 9.0);
      } else {
        // the sea of clouds, two layers deep
        vec3 deep = vec3(0.005, 0.014, 0.050), top = vec3(0.150, 0.235, 0.380); c = deep; float dist = 0.0;
        for (int k = 0; k < 4; k++) { float f = float(k), t = (uEye.y + 15.0 - f * 1.9) / -d.y; vec2 g = uEye.xz + d.xz * t; g.x -= uTime * (0.35 + f * 0.12); float v = fbm(g * 0.027 + f * 0.7), lit = v - fbm((g + vec2(2.4, -5.0)) * 0.027 + f * 0.7), cover = smoothstep(0.42 + f * 0.045, 0.56 + f * 0.05, v); dist = t; c = mix(c, mix(deep * 2.2, top, 0.12 + f * 0.24 + lit * 5.0), cover); }
        c = max(c, 0.0); float shine = exp(-abs(p.x - 0.185) * 5.0); c += vec3(0.20, 0.30, 0.38) * shine * smoothstep(-0.45, 0.0, p.y) * dot(c, vec3(2.2)); c = mix(rim * 0.95 + vec3(0.006, 0.012, 0.03), c, exp(-dist * 0.0036));
      }
      // banks of cloud along the horizon
      for (int k = 0; k < 3; k++) { float f = float(k), puff = fbm(vec2(p.x * (9.0 - f * 1.5) - uTime * 0.006 * (f + 1.0) + f * 5.0, f)), h = 0.012 - f * 0.024 + 0.030 * (puff - 0.4) + 0.012 * abs(sin(p.x * (31.0 - f * 7.0) + puff * 9.0 + f)), body = fbm(vec2(p.x * 26.0 + f, p.y * 90.0 + f)); float on = smoothstep(h + 0.003, h - 0.007, p.y) * smoothstep(h - 0.07, h - 0.012, p.y); c = mix(c, (rim * 1.35 + vec3(0.02, 0.035, 0.07)) * (0.55 + 0.75 * body + 0.35 * smoothstep(h - 0.02, h, p.y)), on * 0.8); }
      gl_FragColor = vec4(c, 1.0);
    }`;

  let stage;
  function build() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.55); return c * (1.0 - dot(q, q) * 0.75); }' });
    if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 1, 140), time = { value: 0 }; camera.position.set(...EYE); camera.lookAt(...AIM);
    const tall = Math.tan(LENS / 2 * Math.PI / 180), sky = Glow.cover(SKY_FRAG, { uTime: time, uWind: { value: 0 }, uLens: { value: new T.Vector2(tall * W / VIEW, tall) }, uEye: { value: new T.Vector3(...EYE) }, uFwd: { value: new T.Vector3(...cam.fwd) }, uUp: { value: new T.Vector3(...cam.up) } });
    scene.add(sky, new T.HemisphereLight(0x86c4ff, 0x3a2f7a, 0.85));
    const moon = new T.DirectionalLight(0xcfe6ff, 2.2); moon.position.set(26, 34, -34); moon.target.position.set(0, 0, -26); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 5, far: 110 }); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.06; moon.shadow.radius = 3; scene.add(moon, moon.target);
    const lamp = new T.PointLight(0xffc98a, 26, 14, 1.6); lamp.position.set(1.5, 6.4, 3.6); scene.add(lamp);
    const put = (geometry, material, parent = scene) => { const mesh = new T.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; parent.add(mesh); return mesh; };
    const rock = Glow.clay({ grain: 0.3, scale: 2.2, rim: [0.10, 0.24, 0.34] }), fur = Glow.clay({ grain: 0.12, rough: 0.95, rim: [0.30, 0.42, 0.55] });
    const lands = isles().map((g, k) => { const mesh = put(g, rock); mesh.position.set(ISLES[k].x, 0, ISLES[k].z); return mesh; });
    const home = isleShape(3.3, 31, 1.3); home.box(0, 0.05, 0, 1.5, 0.1, 1.9, TINT.edge, { bevel: 0.03 }).move(0, 0.1, 0).turned([[0.09, 0], [0.05, 0.16], [0.11, 0.24]], 8, TINT.tee).move(); tree(home, -2.55, -0.3, 1.3, 40); put(home.build(), rock).position.set(0, TEE[1] - 0.35, 0);
    const bear = new T.Object3D(); bear.position.set(-1.46, TEE[1] - 0.35, 0.05); scene.add(bear); put(bearShape(), fur, bear); const arms = put(clubShape(), fur, bear); arms.position.set(0, 1.5, 0);
    const scarf = Array.from({ length: 6 }, (_, k) => put(new Glow.Solid().box(0.16, 0, 0, 0.36, 0.26 - k * 0.018, 0.07, TINT.scarf, { bevel: 0.03 }).build(), fur));
    const flag = put(flagShape(), Glow.clay({ grain: 0.04, side: T.DoubleSide, vertex: 'transformed.z += sin(position.x * 2.6 - uTime * 6.0) * 0.12 * position.x; transformed.y -= (1.0 - uBlow) * position.x * position.x * 0.28; transformed.x *= 0.35 + 0.65 * uBlow;', uniforms: { uTime: time, uBlow: { value: 0 } } })); flag.position.set(ISLES[2].x, 3.72, ISLES[2].z);
    const lines = Glow.lines(4200, W, VIEW), dots = Glow.sprites(2200); scene.add(lines, dots);
    return (stage = { view, scene, camera, time, lands, bear, arms, scarf, flag, lines, dots });
  }

  // ---------------------------------------------------------------- the game
  const roll = (S) => WINDS[Math.floor(S.random() * 100)];
  const soft = (S, w) => (S.tilt ? w * 0.6 : w);
  const belief = (S) => (S.known === null ? WINDS : [S.known]);
  const flight = (aim) => 0.95 + Math.hypot(aim.x, aim.z) * 0.013;
  function hole(S, mode = S.mode) {
    S.mode = mode; S.ball = 0; S.points = 0; S.phase = 'aim'; S.clock = 0; S.rest = []; S.shot = null; S.wind = mode === 'first' ? roll(S) : mode === 'hidden' ? soft(S, roll(S)) : null; S.known = mode === 'first' ? S.wind : null; S.note = null; S.rain = null;
  }
  function swing(S) {
    if (S.phase !== 'aim') return; S.rain = null; S.aim = { ...S.want }; if (S.mode === 'last') S.wind = soft(S, roll(S));
    const n = odds(S.aim, belief(S), S.gust); S.phase = 'fly'; S.clock = 0; S.shot = { aim: { ...S.aim }, wind: S.wind, t: -0.42, chance: n[0] + n[1] + n[2] };
  }
  function pour(S) {
    if (S.phase !== 'aim' && S.phase !== 'rain') return; const list = S.known === null ? WINDS.map((w) => soft(S, w)) : WINDS.map(() => S.known); S.phase = 'rain'; S.clock = 0; S.aim = { ...S.want };
    S.rain = list.map((wind, k) => ({ aim: { ...S.aim }, wind, t: -0.42 - ((k * 37) % 100) * 0.016, done: false })); S.fell = 0; S.kept = [0, 0, 0]; S.note = null;
  }
  // A ball from the tee down through the height of the islands, and on into the clouds if it finds no island.
  function where(S, shot) {
    const u = shot.t / flight(shot.aim), [x] = landing(shot.aim, shot.wind, S.gust), v = Math.max(u, 0), d = Math.hypot(shot.aim.x, shot.aim.z), y = TEE[1] * (1 - v) + 4 * d * LOFT * v * (1 - v);
    if (u >= 1) { const isle = isleAt([x, shot.aim.z]); if (isle >= 0) { const s = shot.t - flight(shot.aim), hop = s < 0.42 ? Math.sin(s / 0.42 * Math.PI) * 1.3 : s < 0.68 ? Math.sin((s - 0.42) / 0.26 * Math.PI) * 0.45 : 0; return { p: [x, 0.28 + hop, shot.aim.z], isle, u }; } }
    return { p: [lerp(TEE[0], shot.aim.x, v) + (x - shot.aim.x) * v * v, y + 0.28 * (1 - v), lerp(TEE[2], shot.aim.z, v)], isle: -1, u };
  }
  function burst(S, p, isle) { S.sparks.push({ p, isle, t: 0 }); if (S.sparks.length > 60) S.sparks.shift(); }
  function land(S) {
    const { p, isle } = where(S, { ...S.shot, t: flight(S.shot.aim) }), hit = isle >= 0; S.phase = 'rest'; S.clock = 0; if (hit) { S.points += ISLES[isle].worth; burst(S, p, isle); }
    S.log.push({ chance: S.shot.chance, hit, mode: S.mode, t: 0 }); if (S.log.length > 60) S.log.shift(); S.note = { hit, isle, t: 0 }; S.total[S.mode] = S.total[S.mode] || { holes: 0, points: 0 }; if (S.mode === 'hidden') S.known = S.wind;
  }

  // ---------------------------------------------------------------- hands on the controls
  const TAB = { x: (k) => 10 + k * 209, y: VIEW + 9, w: 202, h: 47 }, GO = { x: 406, y: VIEW + 68, w: 224, h: 44 }, ALL = { x: 406, y: VIEW + 119, w: 224, h: 40 };
  const inside = (m, b) => m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;
  function yourTurn(S, I, dt) {
    const m = I.mouse;
    if (m.clicked) { MODES.forEach((mode, k) => { if (inside(m, { ...TAB, x: TAB.x(k) })) hole(S, mode); }); if (inside(m, GO)) { S.press = 1; swing(S); } if (inside(m, ALL)) { S.press2 = 1; pour(S); } }
    if (I.pressed.has('Space')) { S.press = 1; swing(S); }
    MODES.forEach((mode, k) => { if (I.pressed.has(`Digit${k + 1}`)) hole(S, mode); });
    const grab = (m.down || m.clicked) && m.y < VIEW && m.inside, dx = (I.keys.has('ArrowRight') ? 1 : 0) - (I.keys.has('ArrowLeft') ? 1 : 0), dz = (I.keys.has('ArrowDown') ? 1 : 0) - (I.keys.has('ArrowUp') ? 1 : 0);
    if (S.phase === 'aim' || S.phase === 'rain') { if (grab || dx || dz) { S.phase = 'aim'; S.rain = null; } if (grab) S.want = ground(m.x, m.y); else { S.want.x = clamp(S.want.x + dx * dt * 14, -27, 27); S.want.z = clamp(S.want.z + dz * dt * 18, -62, -14); } }
  }
  // The visit that plays itself: which island to go for, ball by ball.
  const VISIT = [['first', [1, 2]], ['hidden', [2, 2, 2]], ['last', [1, 1, 'all']]];
  function direct(S) {
    const [mode, plan] = VISIT[S.act % VISIT.length]; if (S.mode !== mode || S.begun !== S.act) { S.begun = S.act; hole(S, mode); S.step = 0; }
    const goal = plan[Math.min(S.step, plan.length - 1)];
    if (S.phase === 'aim') { const isle = ISLES[goal === 'all' ? 0 : goal]; S.want = aimAt(isle, S.known ?? 0, S.gust); if (S.clock > (S.step ? 1.15 : 1.7)) { if (goal === 'all') pour(S); else swing(S); S.step++; } }
  }

  // ---------------------------------------------------------------- the picture
  const TONES = ISLES.map((i) => light(i.tone, 1.5)), LOST = light('#ff5f9c', 0.9), WHITE = [2.6, 2.6, 2.9];
  const arc = (aim, land, d, v) => [aim.x * v + land * v * v, TEE[1] * (1 - v) + 4 * d * LOFT * v * (1 - v), aim.z * v];
  function render(ctx, S) {
    const s = build();
    if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, { lines, dots } = s; s.time.value = t; lines.begin(); dots.begin();
    s.lands.forEach((mesh, k) => { mesh.position.y = -S.dip[k] * 0.5; });
    // the bear: a waggle while it aims, then back and through
    const strike = S.phase === 'fly' ? S.clock : S.phase === 'rain' ? Math.min(S.clock, 2.2) : 9, turn = strike < 0.3 ? -2.3 * ease(strike / 0.3) : strike < 0.52 ? lerp(-2.3, 2.5, ease((strike - 0.3) / 0.22)) : strike < 9 ? lerp(2.5, 0, ease((strike - 1.1) / 0.6)) : Math.sin(t * 2.6) * 0.09;
    s.arms.rotation.z = turn; s.bear.rotation.y = Math.PI / 2 - clamp(S.aim.x * 0.012, -0.4, 0.4) + turn * 0.08; const joy = S.note?.hit && S.phase === 'rest' ? Math.abs(Math.sin(S.clock * 9)) * 0.35 : 0; s.bear.position.y = TEE[1] - 0.35 + joy; s.bear.scale.set(1, 1 + Math.sin(t * 2.2) * 0.012, 1);
    const blow = S.flow, puff = clamp(Math.abs(blow) / 1.4, 0, 1); let hx = -1.5 + Math.sign(blow || 1) * 0.2, hy = s.bear.position.y + 1.72, a = 0; s.scarf.forEach((mesh, k) => { a = lerp(-1.45, -0.12, puff) + Math.sin(t * (3 + puff * 7) - k * 0.9) * (0.06 + puff * 0.22); const q = blow < 0 ? -1 : 1; mesh.position.set(hx, hy, 0.42); mesh.rotation.set(0, q < 0 ? Math.PI : 0, a); hx += Math.cos(a) * 0.3 * q; hy += Math.sin(a) * 0.3; });
    s.flag.material.uniforms.uBlow.value = puff; s.flag.rotation.y = blow < 0 ? Math.PI : 0;
    // rims, lit when some arc comes down inside
    ISLES.forEach((i, k) => { const n = 40, on = 0.35 + 0.65 * clamp(S.shown[k] / 30, 0, 1) + S.dip[k] * 2; for (let q = 0; q < n; q++) { const w = q / n * TAU; dots.put(i.x + Math.cos(w) * i.r, 0.12 - S.dip[k] * 0.5, i.z + Math.sin(w) * i.r, 0.2 + 0.05 * Math.sin(t * 3 + q), TONES[k], 0.75 * on, DOT.glow); } dots.put(i.x, 0.3, i.z, i.r * 1.5, TONES[k], 0.05 * on, DOT.glow, { tall: 0.3 }); });
    // every wind that may come, as an arc
    const aim = S.aim, d = Math.hypot(aim.x, aim.z), fade = S.fan, steps = 18, wide = clamp((S.ghost[99] - S.ghost[0]) / 5, 0, 1);
    if (fade > 0.01) for (let k = wide < 0.02 ? 99 : 0; k < 100; k++) {
      const drift = S.ghost[k] * S.gust * DRIFT * d, x = aim.x + drift, isle = isleAt([x, aim.z]), tint = isle < 0 ? LOST : TONES[isle], thin = (wide < 0.02 ? 0.95 : lerp(0.05, 0.3, wide) * clamp(d / 50, 0.4, 1)) * fade * (isle < 0 ? 0.9 : 1); let from = arc(aim, drift, d, 0.02);
      for (let q = 1; q <= steps; q++) { const to = arc(aim, drift, d, q / steps); lines.put(from, to, 1.3, tint, thin * (wide < 0.02 ? 1 : 0.05 + 0.95 * Math.min(1, q / 8))); from = to; }
      if (isle < 0) { const to = arc(aim, drift, d, 1.13); lines.put(from, to, 1.3, tint, thin * 0.8, 0); } else dots.put(x, 0.16, aim.z, 0.2, tint, (wide < 0.02 ? 0.9 : lerp(0.1, 0.8, wide)) * fade, DOT.disc, { tall: 0.5 });
    }
    // the point aimed at
    const ring = 1.0 + 0.08 * Math.sin(t * 5); for (let q = 0; q < 28; q++) { if (S.phase === 'fly' && S.shot.t > 0) break; const a0 = q / 28 * TAU, a1 = (q + 0.62) / 28 * TAU; lines.put([aim.x + Math.cos(a0) * ring, 0.2, aim.z + Math.sin(a0) * ring], [aim.x + Math.cos(a1) * ring, 0.2, aim.z + Math.sin(a1) * ring], 2.2, WHITE, 0.8); }
    // balls
    const show = (shot, size, tail) => { const now = where(S, shot); if (shot.t < 0) return; const deep = clamp((now.p[1] + 13) / 6, 0, 1); if (deep <= 0) return; dots.put(...now.p, size, [1, 1, 1], deep, DOT.disc, { solid: 1 }); dots.put(...now.p, size * 3.4, now.isle >= 0 ? TONES[now.isle] : WHITE, (now.isle >= 0 && size < 0.3 ? 0.1 : 0.4) * deep, DOT.glow); if (tail && now.isle < 0) { let from = now.p; for (let q = 1; q < tail; q++) { const back = shot.t - q * 0.028; if (back < 0) break; const to = where(S, { ...shot, t: back }).p; lines.put(from, to, 4.5 * (1 - q / tail), WHITE, 0.8 * (1 - q / tail) * deep); from = to; } } };
    S.rest.forEach((shot) => show(shot, 0.3, 0)); if (S.shot && (S.phase === 'fly' || S.phase === 'rest')) show(S.shot, 0.34, 18); if (S.rain) S.rain.forEach((shot) => show(shot, 0.27, 7)); if (S.phase === 'aim' || (S.shot && S.phase === 'fly' && S.shot.t < 0)) { dots.put(0, TEE[1] + 0.15, 0, 0.26, [1, 1, 1], 1, DOT.disc, { solid: 1 }); dots.put(0, TEE[1] + 0.15, 0, 0.8, WHITE, 0.3, DOT.glow); }
    for (const f of S.sparks) { const u = f.t, tint = f.isle < 0 ? light('#9fd0ff', 1.1) : TONES[f.isle], k = 1 - u / 1.1; if (f.isle < 0) { dots.put(f.p[0], -11, f.p[2], 2 + u * 3, tint, k * 0.35, DOT.glow, { tall: 0.5 }); continue; } for (let q = 0; q < 26; q++) { const w = q * 2.4, v = 2 + 4 * U.hash(q, 8), y = 5.5 * U.hash(q, 9) * u - 6 * u * u; dots.put(f.p[0] + Math.cos(w) * v * u, 0.3 + Math.max(0, y), f.p[2] + Math.sin(w) * v * u, 0.13, tint, k, DOT.glow); } const r = ISLES[f.isle].r * ease(u * 1.6); for (let q = 0; q < 30; q++) { const a0 = q / 30 * TAU, a1 = (q + 1) / 30 * TAU; lines.put([f.p[0] + Math.cos(a0) * r, 0.2, f.p[2] + Math.sin(a0) * r], [f.p[0] + Math.cos(a1) * r, 0.2, f.p[2] + Math.sin(a1) * r], 2.6, tint, k * 0.6); } }
    // the wind, for as long as somebody can see it
    if (S.seen > 0.02) for (let k = 0; k < 90; k++) { const speed = blow * (5 + 5 * U.hash(k, 1)), z = -4 - 58 * U.hash(k, 2), y = -2 + 15 * U.hash(k, 3), wide = 60, x = ((U.hash(k, 4) * wide + S.blown * (0.7 + 0.6 * U.hash(k, 5))) % wide + wide) % wide - wide / 2, long = blow * (0.9 + U.hash(k, 6)), bend = (q) => y + Math.sin((x + q) * 0.35 + k) * 0.5, side = Math.min(1, (wide / 2 - Math.abs(x)) / 6); let from = [x, bend(0), z]; for (let q = 1; q < 5; q++) { const to = [x - long * q * 0.55, bend(-long * q * 0.55), z]; lines.put(from, to, 1.6, [0.6, 1.3, 1.5], 0.42 * S.seen * side * (1 - q / 5) * clamp(Math.abs(speed) / 3, 0, 1)); from = to; } }
    lines.end(); dots.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.42, time: t });
  }

  const TITLE = { first: 'Wind, then swing', hidden: 'Hidden wind', last: 'Swing, then wind' };
  const ORDER = { first: ['wind', 'see', 'aim', 'land'], hidden: ['wind', 'aim', 'land', 'see'], last: ['aim', 'wind', 'land'] }, WORDS = { wind: 'wind rolled', see: 'you see it', aim: 'you aim', land: 'it lands' };
  const button = (ctx, b, label, fill, ink, press) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(b.x, b.y + press * 2, b.w, b.h, 12); ctx.fill(); if (fill === C.bg2) { ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.stroke(); } U.text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 6 + press * 2, ink, 17, 'center'); };
  function windPill(ctx, S) {
    const open = S.known !== null || ((S.phase === 'fly' && S.shot.t > 0 || S.phase === 'rest') && S.mode === 'last'), w = open ? (S.known ?? S.wind) : 0, n = Math.round(Math.abs(w) * 4), text = open ? `Wind ${n}` : S.mode === 'last' ? 'Wind not rolled yet' : 'Wind hidden'; ctx.font = U.font(16, 600); const wide = ctx.measureText(text).width + (open ? 86 : 24), x = W - 12 - wide;
    ctx.fillStyle = C.bg + 'cc'; ctx.beginPath(); ctx.roundRect(x, 12, wide, 31, 15.5); ctx.fill(); ctx.textAlign = 'left'; ctx.fillStyle = C.ink; ctx.fillText(text, x + 12, 33.5);
    if (open) { const q = w < 0 ? -1 : 1, l = clamp(n * 2.2, 5, 22), cx = W - 48, cy = 27.5; ctx.strokeStyle = ctx.fillStyle = C.info; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - q * l, cy); ctx.lineTo(cx + q * (l - 4), cy); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + q * (l + 4), cy); ctx.lineTo(cx + q * (l - 6), cy - 6.5); ctx.lineTo(cx + q * (l - 6), cy + 6.5); ctx.fill(); ctx.lineWidth = 1; }
  }
  function overlay(ctx, S) {
    pill(ctx, 12, 12, S.rain ? `${S.kept[0] + S.kept[1] + S.kept[2]} landed, ${S.fell} in the clouds` : `Ball ${Math.min(S.ball + 1, BALLS)} of ${BALLS}, ${S.points} ${S.points === 1 ? 'point' : 'points'}`, { color: S.rain ? C.yellow : S.points ? C.good : C.info, size: 16 }); windPill(ctx, S);
    // over each island: how many of the 100 arcs come down on it
    const n = S.counts; ISLES.forEach((i, k) => { const [x, y] = project([i.x, 0, i.z + i.r]), lit = n[k] > 0, w = lit ? (n[k] > 99.5 ? 142 : 128) : 82; ctx.fillStyle = C.bg + (lit ? 'e0' : '90'); ctx.beginPath(); ctx.roundRect(x - w / 2, y + 7, w, 25, 12.5); ctx.fill(); U.text(ctx, lit ? `${Math.round(n[k])} in 100` : `${i.worth} ${i.worth > 1 ? 'points' : 'point'}`, lit ? x - w / 2 + 12 : x, y + 25, lit ? i.tone : C.ink, 15, lit ? 'left' : 'center'); if (lit) U.text(ctx, `+${i.worth}`, x + w / 2 - 11, y + 25, C.ink, 15, 'right'); });
    if (S.note && S.phase === 'rest') { const isle = S.note.isle, [x, y] = isle >= 0 ? project([ISLES[isle].x, 3.4, ISLES[isle].z]) : [W / 2, 96], u = ease(S.note.t * 5); U.text(ctx, isle >= 0 ? `+${ISLES[isle].worth}` : 'Lost in the clouds', x, y - u * 12, isle >= 0 ? ISLES[isle].tone : C.bad, isle >= 0 ? 30 : 22, 'center'); }
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL);
    MODES.forEach((mode, k) => { const x = TAB.x(k), on = S.mode === mode; ctx.fillStyle = on ? C.bg2 : C.bg; ctx.beginPath(); ctx.roundRect(x, TAB.y, TAB.w, TAB.h, 12); ctx.fill(); ctx.strokeStyle = on ? C.yellow : C.line; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); U.text(ctx, TITLE[mode], x + TAB.w / 2, TAB.y + 21, on ? C.ink : C.mute, 16.5, 'center'); U.text(ctx, `best plan: ${S.best[mode].toFixed(1).replace('.0', '')} a hole`, x + TAB.w / 2, TAB.y + 39, on ? C.yellow : C.mute, 14, 'center'); });
    // the order of events, with the place where luck enters
    const order = ORDER[S.mode], y = VIEW + 82, gap = 372 / order.length, now = S.phase === 'aim' ? order.indexOf('aim') : S.phase === 'fly' ? (S.mode === 'last' && S.shot.t < 0.25 ? 1 : order.indexOf('land')) : S.phase === 'rest' ? (S.mode === 'hidden' ? 3 : order.indexOf('land')) : order.indexOf('land');
    order.forEach((step, k) => { const x = 10 + gap * (k + 0.5), on = k === now, luck = step === 'wind', tone = luck ? C.bad : step === 'see' ? C.info : C.ink; if (k) { ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - gap + 14, y); ctx.lineTo(x - 14, y); ctx.stroke(); } if (on) U.circle(ctx, x, y, 11 + Math.sin(S.t * 5), tone + '44'); U.circle(ctx, x, y, 6.5, on ? tone : tone + 'aa'); U.text(ctx, WORDS[step], x, y + 27, on ? tone : C.mute, 14.5, 'center'); });
    // the chance taken with every ball, and what came of it
    const base = H - 10, x0 = 12, list = S.log.slice(-13), tall = 34; let sum = 0; S.log.forEach((b) => { sum += b.chance / 100; }); ctx.fillStyle = C.line; ctx.fillRect(x0, base, 160, 1);
    list.forEach((b, k) => { const h = Math.max(3, b.chance / 100 * tall) * ease(b.t * 5), x = x0 + k * 12.2; ctx.fillStyle = C.line; ctx.fillRect(x, base - tall, 9.5, tall); ctx.fillStyle = b.hit ? C.good : C.bad; ctx.fillRect(x, base - h, 9.5, h); });
    const hits = S.log.filter((b) => b.hit).length; U.text(ctx, S.log.length ? `${sum.toFixed(1)} of ${S.log.length} should land` : 'The chance of each ball', S.log.length ? 184 : 12, base - (S.log.length ? 20 : 12), C.mute, 14.5); if (S.log.length) U.text(ctx, `${hits} did`, 184, base - 1, C.ink, 14.5);
    button(ctx, GO, 'Swing', S.phase === 'aim' ? C.good : C.line, S.phase === 'aim' ? C.bg : C.mute, S.press); button(ctx, ALL, 'Hit all 100 balls', C.bg2, C.ink, S.press2);
  }

  const SAY = {
    first: 'The luck came before your choice. Every hole asks a new question, and a good answer always works.',
    hidden: 'The wind is already there and you cannot see it. Your first ball shows it, so the fan becomes one line.',
    last: 'The luck comes after your choice. No plan is safe, and the last ball tells you nothing about the next.',
  };
  define('information-uncertainty-and-randomness', {
    h: H, fidelity: 'playable',
    modelNote: 'The game rolls one of 100 equally likely winds, and mild ones are closer together, so they come up more. Each arc is one of them, and every number on screen is a count of those arcs. The wind only blows across and pushes a ball aside in proportion to the distance. The points, the islands and the strength of the wind are made up. "Best plan" is worked out from the same 100 winds, aiming at the middle of an island.',
    play: { controls: 'drag to aim', tap: 'Tap' },
    hint: 'Aim at an island and swing. Each arc is one wind the game could roll, so the number under an island is your true chance. Play a hole with the wind shown first: every ball can land. Then hide the wind, and use your first ball to find it. Then let the game roll the wind after you swing, and see what is left of your plan. Hit all 100 balls at once to meet the chance you were shown. Over the big island it is about 86 in 100, and that still loses one ball in seven. Keys: arrows to aim, Space to swing, 1 to 3 for the order.',
    params: [{ k: 'gust', label: 'Strength of the wind', min: 0.5, max: 1.5, step: 0.1, v: 1 }, { k: 'tilt', label: 'Help the player in secret', type: 'bool', v: false }],
    init(P) { const S = { t: 0, dt: 0, random: U.rng(1288), aim: { x: 0, z: -34 }, want: { x: 0, z: -34 }, ghost: [...WINDS], fan: 1, flow: 0, seen: 0, blown: 0, sparks: [], dip: [0, 0, 0], shown: [0, 0, 0], counts: [0, 0, 0], log: [], total: {}, act: 0, begun: -1, step: 0, mine: false, press: 0, press2: 0, kept: [0, 0, 0], fell: 0, gust: P.gust, tilt: P.tilt, best: best(P.gust) }; hole(S, 'first'); return S; },
    update(S, dt, P, I) {
      S.dt = dt; S.t += dt; S.clock += dt; S.tilt = P.tilt; if (S.gust !== P.gust) { S.gust = P.gust; S.best = best(P.gust); }
      if (S.mine === I.auto) { S.mine = !I.auto; S.log = []; if (S.mine) hole(S, S.mode); else { S.act = 0; S.begun = -1; S.random = U.rng(1288); S.random(); } }
      if (S.mine) { I.pinned = true; yourTurn(S, I, dt); } else direct(S);
      S.aim.x = toward(S.aim.x, S.want.x, S.mine ? 16 : 5, dt); S.aim.z = toward(S.aim.z, S.want.z, S.mine ? 16 : 5, dt);
      if (S.phase === 'fly') { S.shot.t += dt; if (S.shot.t >= flight(S.shot.aim)) land(S); }
      else if (S.phase === 'rest') { S.shot.t += dt; if (S.clock > (S.ball === BALLS - 1 ? 1.7 : 1.05)) { S.ball++; if (S.note.hit) S.rest.push(S.shot); if (S.mode === 'last') S.wind = null; S.phase = 'aim'; S.clock = 0; S.note = null; if (S.ball >= BALLS) { const { act, step } = S; if (S.mine) hole(S); else if (step < VISIT[act % VISIT.length][1].length) S.ball = BALLS - 1; else S.act++; } else if (!S.mine && S.step >= VISIT[S.act % VISIT.length][1].length) S.act++; } }
      if (S.rain) { for (const b of S.rain) { b.t += dt; if (!b.done && b.t >= flight(b.aim)) { b.done = true; const { p, isle } = where(S, b); if (isle < 0) S.fell++; else { S.kept[isle]++; S.dip[isle] = Math.min(0.5, S.dip[isle] + 0.12); if (S.kept[isle] % 6 === 1) burst(S, p, isle); } } } if (S.phase === 'rain' && S.fell + S.kept[0] + S.kept[1] + S.kept[2] === 100) { if (S.mine) { S.phase = 'aim'; S.clock = 0; } else if (S.clock > 6) { S.act++; S.rain = null; S.phase = 'aim'; S.clock = 0; } } }
      for (const list of [S.sparks, S.rest]) list.forEach((f) => { f.t += dt; }); S.sparks = S.sparks.filter((f) => f.t < 1.1); S.log.forEach((b) => { b.t += dt; }); if (S.note) S.note.t += dt;
      if (S.phase === 'rest' && S.note.hit && S.clock < dt * 1.5) S.dip[S.note.isle] = 0.5;
      const list = belief(S), one = S.known !== null; S.ghost.forEach((g, k) => { S.ghost[k] = toward(g, one ? list[0] : WINDS[k], 7, dt); }); S.counts = odds(S.aim, list, S.gust); S.shown = S.shown.map((v, k) => toward(v, S.counts[k], 8, dt)); S.dip = S.dip.map((v) => toward(v, 0, 5, dt));
      S.fan = toward(S.fan, S.phase === 'aim' ? 1 : S.phase === 'rest' ? 0.45 : 0.22, 6, dt);
      const open = one || (S.mode === 'last' && (S.phase === 'fly' && S.shot.t > 0 || S.phase === 'rest')), w = open ? (S.known ?? S.wind) : 0; S.flow = toward(S.flow, w, 6, dt); S.seen = toward(S.seen, open ? 1 : 0, 6, dt); S.blown += S.flow * 9 * dt; S.press = toward(S.press, 0, 9, dt); S.press2 = toward(S.press2, 0, 9, dt);
    },
    draw(ctx, S, P) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); overlay(ctx, S);
      const lie = P.tilt && S.mode !== 'first'; U.captions = [{ color: S.mode === 'last' ? C.bad : C.good, caption: SAY[S.mode] }, ...(lie ? [{ color: C.bad, caption: 'The game now weakens the wind behind your back, so the numbers on screen are too low. Hit all 100 balls to catch it.' }] : [])];
    },
  });
})();
