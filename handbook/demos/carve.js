// needs: glow
// Unreal and the editor that came first: a mole runs through a cave while you move its stones. In one mode the level is
// rebuilt while you drag. In the other every change waits for a build. The same cave can be seen as text characters.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 396, H = VIEW + 176, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the level: solid rock, with shapes cut out and put back
  const LEFT = 4, RIGHT = 16, FLOOR = 4, LAVA = 1.75, HALF = 0.8, FRONT = 1.3, BACK = -2.6;
  const EDGE = [[-6, -3], [26, -3], [26, 15], [-6, 15]];
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const stone = ({ x, y, hangs }) => (hangs ? box(x - HALF, y, x + HALF, 12.5) : box(x - HALF, 0.4, x + HALF, y));
  function brushes(cave, stones) {
    const r = cave.right;
    return [
      { cut: true, shape: box(LEFT, 0.6, RIGHT, 9.6) }, { cut: true, shape: [[LEFT + 1, 9.5], [RIGHT - 2, 9.5], [12.6, 11.0], [7.2, 11.3]] },
      { cut: true, shape: box(-6, FLOOR, LEFT, 7.1) }, { cut: true, shape: box(RIGHT, r, 26, r + 3.1) },
      { shape: [[-6, FLOOR], [-0.4, FLOOR], [-6, 7.2]] }, { cut: true, shape: [[0.3, 8.9], [2.5, 8.6], [2.9, 10.2], [1.1, 10.7]] }, { cut: true, shape: [[17.4, 1.0], [19.2, 0.7], [19.4, 2.1], [17.9, 2.4]] },
      ...stones.map((s, k) => ({ shape: stone(s), stone: k + 1 })),
    ];
  }

  // A binary space partition: one line splits the level in two, each half is split again, until every piece is all rock or all air.
  const sizeOf = (p) => { let a = 0; for (let k = 0; k < p.length; k++) { const q = p[(k + 1) % p.length]; a += p[k][0] * q[1] - q[0] * p[k][1]; } return Math.abs(a) / 2; };
  function slice(shape, [a, b, c]) {
    const front = [], back = [], line = [];
    shape.forEach((p, k) => {
      const q = shape[(k + 1) % shape.length], d = a * p[0] + b * p[1] - c, e = a * q[0] + b * q[1] - c;
      if (d >= -1e-6) front.push(p); if (d <= 1e-6) back.push(p); if (Math.abs(d) <= 1e-6) line.push(p);
      if ((d > 1e-6 && e < -1e-6) || (d < -1e-6 && e > 1e-6)) { const t = d / (d - e), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; front.push(m); back.push(m); line.push(m); }
    });
    return [front, back, line];
  }
  const linesOf = (shape) => shape.map((p, k) => { const q = shape[(k + 1) % shape.length], n = [q[1] - p[1], p[0] - q[0]], len = Math.hypot(...n); return [n[0] / len, n[1] / len, (n[0] * p[0] + n[1] * p[1]) / len]; });
  function partition(list) {
    const ready = list.map((b) => ({ ...b, lines: linesOf(b.shape) })), pieces = [], cuts = [];
    function split(region, near) {
      const here = near.filter((b) => { let p = region; for (const [a, d, c] of b.lines) { p = slice(p, [-a, -d, -c])[0]; if (p.length < 3 || sizeOf(p) < 1e-4) return false; } return true; });
      let best = null;
      for (const b of here) for (const l of b.lines) { const [f, g, line] = slice(region, l), one = f.length > 2 ? sizeOf(f) : 0, two = g.length > 2 ? sizeOf(g) : 0; if (one > 1e-4 && two > 1e-4) { const score = Math.abs(one - two); if (!best || score < best.score) best = { score, l, f, g, line }; } }
      if (!best) { const last = here.at(-1), leaf = { shape: region, solid: !last?.cut, stone: last?.stone || 0 }; pieces.push(leaf); return leaf; }
      cuts.push(best.line); return { line: best.l, front: split(best.f, here), back: split(best.g, here) };
    }
    return { root: split(EDGE, ready), pieces, cuts };
  }
  // The mole asks the same tree whether a point is rock.
  function rock(level, x, y) { let n = level.root; while (n.line) n = n.line[0] * x + n.line[1] * y >= n.line[2] ? n.front : n.back; return n.solid; }

  // ---------------------------------------------------------------- the mole: it runs, and jumps at every edge and step
  const SPEED = 4.1, FALL = 22, LEAP = 8.3, START = -1.4, HOME = 18.4;
  const newMole = () => ({ x: START, y: FLOOR + 0.6, vy: 0, ground: false, t: 0, still: 0, turn: 0 });
  function run(level, m, dt) {
    const solid = (x, y) => rock(level, x, y); m.t += dt; const was = m.x;
    if (!solid(m.x + 0.28, m.y + 0.32) && !solid(m.x + 0.28, m.y + 0.95)) m.x += SPEED * dt; else if (m.ground) { m.vy = LEAP; m.ground = false; }
    if (m.ground && !solid(m.x + 0.06, m.y - 0.25)) { m.vy = LEAP; m.ground = false; }
    m.vy -= FALL * dt; m.y += m.vy * dt; if (m.vy > 0 && solid(m.x, m.y + 1.12)) m.vy = 0;
    const feet = solid(m.x - 0.12, m.y) || solid(m.x + 0.12, m.y); m.ground = false;
    if (feet && m.vy <= 0) { for (let k = 0; k < 60 && (solid(m.x - 0.12, m.y) || solid(m.x + 0.12, m.y)); k++) m.y += 0.025; m.vy = 0; m.ground = true; } else if (m.vy <= 0 && (solid(m.x, m.y - 0.14))) { m.ground = true; m.vy = -1; }
    m.still = m.x - was < 1e-4 ? m.still + dt : 0;
    return m.y < LAVA - 0.1 ? 'lava' : m.still > 1.4 ? 'stuck' : m.x > HOME ? 'home' : null;
  }
  function crosses(cave, stones) { const level = partition(brushes(cave, stones)), m = newMole(); for (let k = 0; k < 900; k++) { const end = run(level, m, 1 / 60); if (end) return end === 'home'; } return false; }

  // A new cave: an answer that works, then stones pushed away from it until the mole falls.
  const FIRST = { right: 5, answer: [{ x: 6.7, y: 4.2 }, { x: 9.9, y: 5.0 }, { x: 13.1, y: 5.3 }, { x: 11.4, y: 8.6, hangs: true }], broken: [{ x: 6.2, y: 3.4 }, { x: 10.9, y: 6.7 }, { x: 13.6, y: 3.0 }, { x: 8.5, y: 6.0, hangs: true }] };
  function newCave(random) {
    for (let n = 0; n < 60; n++) {
      const right = 3.8 + random() * 2.6, answer = [0, 1, 2].map((k) => ({ x: 6.7 + k * 3.2 + (random() - 0.5) * 0.5, y: lerp(FLOOR, right, (k + 1) / 4) + (random() - 0.5) * 0.9 }));
      answer.push({ x: 7 + random() * 6, y: 8.8, hangs: true }); if (!crosses({ right }, answer)) continue;
      for (let j = 0; j < 20; j++) { const broken = answer.map((s) => ({ ...s, x: clamp(s.x + (random() - 0.5) * 2.4, 5.2, 14.8), y: s.hangs ? 5.6 + random() * 1.4 : clamp(s.y + (random() < 0.5 ? -1 : 1) * (1 + random() * 1.6), 2.4, 7.4) })); if (!crosses({ right }, broken)) return { right, answer, broken }; }
    }
    return FIRST;
  }

  // ---------------------------------------------------------------- a round: the same cave, fixed at once or with a build
  const WAIT = 7, MODES = [{ name: 'See it at once', sub: 'rebuilt while you drag' }, { name: 'Build, then play', sub: `${WAIT} s for every change` }];
  const copy = (stones) => stones.map((s) => ({ ...s }));
  function rebuild(S) { S.level = partition(brushes(S.cave, S.stones)); S.version++; S.flash = 1; }
  function begin(S, mode = S.mode) { S.mode = mode; S.stones = copy(S.cave.broken); S.plan = copy(S.stones); S.mole = newMole(); S.phase = 'run'; S.clock = 0; S.log[mode] = { t: 0, tests: [], won: false }; S.building = 0; S.dirty = false; S.grab = null; rebuild(S); say(S, 'Help the mole get home', null); }
  function say(S, text, tone) { S.line = { text, tone, t: 0 }; }
  function change(S, k, x, y) { const s = S.plan[k]; s.x = clamp(x, LEFT + 0.9, RIGHT - 0.9); s.y = clamp(y, s.hangs ? 4.6 : 1.2, s.hangs ? 9.4 : 7.8); if (S.mode === 0) { S.stones[k] = { ...s }; rebuild(S); } else S.dirty = true; }
  function finish(S, end) {
    const log = S.log[S.mode]; if (!log.won && !S.building) log.tests.push({ t: log.t, good: end === 'home' }); S.phase = end; S.clock = 0;
    if (end === 'home') { if (!log.won) log.won = log.t; say(S, `Home, after ${log.tests.length === 1 ? 'one try' : `${log.tests.length} tries`} and ${Math.round(log.won)} s`, C.good); } else say(S, end === 'lava' ? 'The mole landed in the lava' : 'The mole cannot get past', C.bad);
  }
  function step(S, dt) {
    const log = S.log[S.mode]; if (!log.won) log.t += dt; S.clock += dt;
    if (S.mode === 1 && S.dirty && S.grab === null) { S.dirty = false; S.building = WAIT; S.mole = null; S.phase = 'build'; }
    if (S.phase === 'build') { if (S.grab !== null) { S.building = WAIT; } S.building -= dt; if (S.building <= 0) { S.building = 0; S.stones = copy(S.plan); rebuild(S); S.mole = newMole(); S.phase = 'run'; S.line = null; } return; }
    if (S.phase === 'run') { let left = dt; while (left > 1e-5) { const h = Math.min(left, 1 / 60); left -= h; const end = run(S.level, S.mole, h); if (end) { finish(S, end); break; } } if (S.mole.ground && Math.random() < dt * 14) S.bits.push(bit(S.mole.x - 0.2, S.mole.y + 0.05, 'dust')); }
    else if (S.phase === 'lava' || S.phase === 'stuck') { S.mole.vy -= 3 * dt; if (S.clock > 0.6) { S.mole = newMole(); S.phase = 'run'; } }
    else if (S.phase === 'home' && S.clock > 1.1 && S.mine) { S.mole = newMole(); S.phase = 'run'; }
  }
  const bit = (x, y, kind) => ({ x, y, kind, t: 0, vx: (Math.random() - 0.5) * (kind === 'dust' ? 0.8 : 5), vy: kind === 'dust' ? 0.5 + Math.random() : 3 + Math.random() * 5, z: (Math.random() - 0.5) * 1.2 });

  // ---------------------------------------------------------------- pictures
  let stage;
  const L = T && ((hex, p) => light(hex, p));
  function moleParts() {
    const fur = L('#6a5a86'), dark = L('#4a3d66'), pink = L('#ff9aa8'), body = new Glow.Solid(), limb = new Glow.Solid(), foot = new Glow.Solid();
    body.turned([[0, 0.12], [0.3, 0.16], [0.4, 0.42], [0.36, 0.74], [0.24, 0.98], [0, 1.06]], 14, [dark, fur, fur, fur, fur]);
    body.tube([[0.1, 0.74, 0, 0.24, 0.24], [0.34, 0.7, 0, 0.19, 0.19], [0.54, 0.68, 0, 0.09, 0.09], [0.56, 0.68, 0, 0.001, 0.001]], 9, () => L('#8a78a8')); body.box(0.58, 0.69, 0, 0.13, 0.13, 0.15, pink, { bevel: 0.05, glow: 0.15 });
    for (const q of [-1, 1]) { body.box(0.31, 0.87, q * 0.13, 0.06, 0.1, 0.07, L('#120a18'), { bevel: 0.02 }); body.box(0.345, 0.895, q * 0.13 + 0.01, 0.02, 0.035, 0.03, [1, 1, 1], { bevel: 0, glow: 1 }); }
    body.turned([[0.43, 0.5], [0.46, 0.56], [0.41, 0.62]], 14, L('#e2453c')); body.box(-0.42, 0.5, 0.12, 0.3, 0.16, 0.06, L('#e2453c'), { bevel: 0.02 });
    body.turned([[0.37, 0.93], [0.34, 1.0], [0.28, 1.14], [0.14, 1.23], [0, 1.25]], 14, L('#ffc233')); body.turned([[0.43, 0.92], [0.43, 0.96], [0.3, 0.98]], 14, L('#e09a1c')); body.box(0.31, 1.07, 0, 0.12, 0.17, 0.2, L('#fff2c0'), { bevel: 0.03, glow: 5 });
    limb.box(0, -0.1, 0, 0.14, 0.24, 0.14, fur, { bevel: 0.04 }); limb.box(0.05, -0.25, 0, 0.24, 0.13, 0.2, pink, { bevel: 0.04 }); foot.box(0.04, -0.06, 0, 0.27, 0.13, 0.17, pink, { bevel: 0.04 }); return { body, limb, foot };
  }
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.48); return c * (1.0 - dot(q, q) * 1.0); }' }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(25, W / VIEW, 5, 60), time = { value: 0 }; camera.position.set(10, 8.6, 27.4); camera.lookAt(10, 5.75, 0); camera.updateMatrixWorld();
    scene.add(new T.HemisphereLight(0x8fa0c8, 0x5a2a20, 0.9));
    const sun = new T.DirectionalLight(0xdfe2ff, 2.2); sun.position.set(3, 17, 20); sun.target.position.set(10, 5, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 4, far: 40 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
    const embers = [6, 10, 14].map((x) => { const p = new T.PointLight(0xff5a1c, 26, 9, 1.6); p.position.set(x, LAVA + 0.7, 0.3); scene.add(p); return p; }), lamp = new T.PointLight(0xffd890, 12, 6, 1.6), door = new T.PointLight(0xffc060, 14, 6, 1.6); scene.add(lamp, door);
    const add = (geometry, options) => { const m = new T.Mesh(geometry, Glow.clay(options)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
    // rock: layers on the cut face, darker inside the cave
    const cliff = add(new T.BufferGeometry(), { grain: 0.35, scale: 2.2, rim: [0, 0, 0], color: `float face = smoothstep(${(FRONT - 0.05).toFixed(2)}, ${(FRONT - 0.01).toFixed(2)}, vSpot.z), wave = vSpot.y * 0.9 + 0.5 * noise2(vSpot.xy * vec2(0.35, 0.6)) + 0.12 * noise2(vSpot.xy * 2.1), own = step(0.6, diffuseColor.g * 3.0);
      vec3 seam = mix(vec3(0.62, 0.70, 1.0), vec3(1.25, 1.05, 1.15), smoothstep(0.44, 0.5, fract(wave))); seam *= 1.0 - 0.45 * smoothstep(0.93, 1.0, fract(wave)); diffuseColor.rgb *= mix(vec3(1.0), seam, face * (1.0 - own));
      float brick = own * (1.0 - smoothstep(0.03, 0.06, min(fract(vSpot.y * 1.25), 1.0 - fract(vSpot.y * 1.25)))); diffuseColor.rgb *= 1.0 - 0.5 * brick;` });
    const wall = add(new T.PlaneGeometry(40, 22, 1, 1), { grain: 0.7, scale: 0.9, rim: [0, 0, 0], color: 'diffuseColor.rgb = vec3(0.030, 0.034, 0.085) * (0.6 + 0.9 * noise2(vSpot.xy * 0.8)); diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.42, 0.5, noise2(vSpot.xy * vec2(1.3, 2.6)));' });
    wall.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(12).fill(1), 3)); wall.geometry.setAttribute('glow', new T.BufferAttribute(new Float32Array(4), 1)); wall.position.set(10, 6, BACK);
    const lava = new T.Mesh(new T.BoxGeometry(RIGHT - LEFT, LAVA + 0.2, FRONT - BACK, 1, 1, 1), new T.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: 'varying vec3 vAt; varying float vUp; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vUp = normal.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${Glow.NOISE} uniform float uTime; varying vec3 vAt; varying float vUp; void main() { vec2 p = vUp > 0.5 ? vAt.xz * vec2(0.9, 1.6) : vec2(vAt.x * 0.9, vAt.y * 1.8); float n = fbm(p + vec2(uTime * 0.12, uTime * 0.05) + fbm(p * 1.4 - uTime * 0.08)); float crust = smoothstep(0.46, 0.62, n); vec3 c = mix(vec3(3.6, 1.0, 0.10), vec3(0.55, 0.05, 0.02), crust); c += vec3(3.0, 1.8, 0.4) * smoothstep(0.40, 0.30, n); if (vUp < 0.5) c = mix(c * 0.55, vec3(4.0, 1.7, 0.4), smoothstep(${(LAVA - 0.14).toFixed(2)}, ${(LAVA - 0.03).toFixed(2)}, vAt.y)); gl_FragColor = vec4(c, 1.0); }` }));
    lava.position.set((LEFT + RIGHT) / 2, LAVA / 2 - 0.1, (FRONT + BACK) / 2 - 0.02); scene.add(lava);
    // crystals in the two small holes, mushrooms on the ledge
    const deco = new Glow.Solid(), spike = (x, y, z, h, r, lean, tint) => { const o = deco.at, a = [x + lean * h, y + h, z]; for (let k = 0; k < 5; k++) { const p = (q) => [x + Math.cos(q * TAU / 5) * r, y, z + Math.sin(q * TAU / 5) * r], m = (q) => [x + lean * h * 0.7 + Math.cos(q * TAU / 5) * r * 0.9, y + h * 0.7, z + Math.sin(q * TAU / 5) * r * 0.9]; deco.middle = [x, y + h * 0.4, z]; deco.face([p(k), p(k + 1), m(k + 1), m(k)], tint, 0.7); deco.face([m(k), m(k + 1), a], tint, 1.1); } deco.at = o; };
    [[1.0, 8.8, 0.3, 0.9, 0.2, 0.1, '#6fe3ff'], [1.5, 8.7, 0.5, 1.3, 0.24, -0.05, '#58b8ff'], [2.0, 8.65, 0.2, 0.8, 0.18, 0.25, '#9af0ff'], [18.0, 0.95, 0.4, 0.8, 0.2, -0.1, '#ff7ad8'], [18.5, 0.85, 0.5, 1.1, 0.22, 0.05, '#d86aff'], [18.95, 0.75, 0.3, 0.7, 0.16, 0.2, '#ff9ae0']].forEach(([x, y, z, h, r, lean, c]) => spike(x, y, z, h, r, lean, L(c)));
    for (const [x, z, h] of [[2.9, -1.6, 0.8], [3.3, -1.9, 0.5], [0.9, -1.9, 0.6]]) { deco.turned([[0.07, FLOOR], [0.05, FLOOR + h]], 6, L('#e8e0ff'), { x, z }); deco.turned([[0.3, FLOOR + h - 0.05], [0.24, FLOOR + h + 0.14], [0, FLOOR + h + 0.24]], 10, L('#4fe0c0'), { x, z, glow: 0.8 }); } add(deco.build(), { grain: 0.1, rim: [0.1, 0.12, 0.2] });
    const den = new Glow.Solid(); den.box(0, 0.95, 0, 1.5, 1.9, 0.3, L('#8a4f2c'), { bevel: 0.06 }); den.turned([[0.75, 1.88], [0.6, 2.2], [0, 2.42]], 12, L('#8a4f2c')); den.box(0, 0.8, 0.16, 1.05, 1.55, 0.12, L('#3f8f7a'), { bevel: 0.05 }); for (const q of [-0.26, 0, 0.26]) den.box(q, 0.8, 0.225, 0.03, 1.5, 0.02, L('#22594c'), { bevel: 0 }); den.turned([[0.2, 1.12], [0.2, 1.4]], 12, L('#ffdc80'), { glow: 0 }); den.box(0, 1.2, 0.24, 0.36, 0.36, 0.03, L('#ffe09a'), { bevel: 0.08, glow: 4 }); den.box(0.36, 0.72, 0.26, 0.09, 0.09, 0.09, L('#ffd050'), { bevel: 0.02, glow: 0.5 }); den.box(0, 0.05, 0.5, 1.4, 0.1, 0.7, L('#b06a3a'), { bevel: 0.03 }); const house = add(den.build(), { grain: 0.2 });
    const parts = moleParts(), mole = new T.Group(), build = (s) => { const m = add(s.build(), { grain: 0.12, scale: 9, rim: [0.35, 0.3, 0.5] }); mole.add(m); return m; }, body = build(parts.body), arms = [0, 1].map(() => build(parts.limb)), feet = [0, 1].map(() => build(parts.foot)); scene.add(mole);
    const lines = Glow.lines(400, W, VIEW), dots = Glow.sprites(400); scene.add(lines, dots);
    return (stage = { view, scene, camera, time, embers, lamp, door, cliff, house, mole, body, arms, feet, lines, dots, version: -1 });
  }
  const tmp = T && new T.Vector3();
  const screenOf = (x, y, z = FRONT) => { const { camera } = stage; tmp.set(x, y, z).project(camera); return [(tmp.x + 1) * W / 2, (1 - tmp.y) * VIEW / 2]; };
  function worldOf(px, py) { const { camera } = stage; tmp.set(px / W * 2 - 1, 1 - py / VIEW * 2, 0.5).unproject(camera).sub(camera.position); const k = (FRONT - camera.position.z) / tmp.z; return [camera.position.x + tmp.x * k, camera.position.y + tmp.y * k]; }

  // Every solid piece of the tree becomes a block. Faces between two pieces of rock are never seen.
  function carve(s, level) {
    const g = new Glow.Solid(), rockTint = L ? L('#6b6484') : 0, own = L('#ffb547'), own2 = L('#ffd98a');
    for (const { shape, solid, stone: mine } of level.pieces) {
      if (!solid) continue; const mid = shape.reduce((a, p) => [a[0] + p[0] / shape.length, a[1] + p[1] / shape.length], [0, 0]); g.middle = [...mid, (FRONT + BACK) / 2]; const tint = mine ? own : rockTint;
      g.face(shape.map(([x, y]) => [x, y, FRONT]), tint);
      shape.forEach((p, k) => { const q = shape[(k + 1) % shape.length]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5) g.face([[...p, FRONT], [...q, FRONT], [...q, BACK], [...p, BACK]], mine ? own2 : rockTint); });
    }
    s.cliff.geometry.dispose(); s.cliff.geometry = g.build();
  }
  const CUT = [0.25, 1.5, 2.2], GOLD = [2.6, 1.7, 0.5], PALE = [2.2, 1.9, 1.2], EMBER = [3.2, 1.0, 0.2];
  function cave3d(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    if (s.owner !== S || s.version !== S.version) { carve(s, S.level); s.owner = S; s.version = S.version; }
    const { t, mole: m } = S, { dots, lines } = s; s.time.value = t; dots.begin(); lines.begin();
    s.embers.forEach((e, k) => { e.intensity = 24 + 5 * Math.sin(t * 3.1 + k * 2) + 3 * Math.sin(t * 7.7 + k); }); s.house.position.set(HOME + 0.5, S.cave.right, -0.9); s.door.position.set(HOME + 0.4, S.cave.right + 1.3, 0.2); s.door.intensity = S.phase === 'home' ? 30 : 13;
    // the lines that split the level: all of them flash when the tree is built again
    const wave = S.building ? (1 - S.building / WAIT) * S.level.cuts.length : 1e9; S.level.cuts.forEach((c, k) => { if (c.length < 2) return; const now = S.building ? (k < wave ? 0.5 : 0) : 0.1 + 0.9 * S.flash; lines.put([...c[0], FRONT + 0.03], [...c.at(-1), FRONT + 0.03], 1.6, CUT, now * 0.7); });
    if (S.mode === 1) S.plan.forEach((q, k) => { const p = S.stones[k]; if (Math.hypot(p.x - q.x, p.y - q.y) < 0.02) return; const b = stone(q); b.forEach((a, i) => lines.put([...a, FRONT + 0.06], [...b[(i + 1) % 4], FRONT + 0.06], 3, GOLD, 0.6 + 0.3 * Math.sin(t * 6))); });
    s.mole.visible = Boolean(m) && S.phase !== 'home'; s.lamp.intensity = s.mole.visible ? 12 : 0;
    if (m) {
      const step = m.x * 5.2, air = !m.ground, dead = S.phase === 'lava'; s.mole.position.set(m.x, m.y + (air ? 0 : Math.abs(Math.sin(step)) * 0.08) - (dead ? S.clock * 1.2 : 0), 0.1); s.mole.rotation.set(0, -0.55, dead ? -S.clock * 3 : air ? clamp(m.vy * 0.03, -0.25, 0.25) : -0.06); s.mole.scale.set(1.3, 1.3 * (air ? 1.05 : 1 - 0.05 * Math.sin(step * 2)), 1.3);
      s.arms.forEach((a, k) => { const q = k ? 1 : -1; a.position.set(0.05, 0.6, q * 0.38); a.rotation.set(q * -0.4, 0, air ? 2.4 : Math.sin(step + k * Math.PI) * 0.9); }); s.feet.forEach((a, k) => { const v = step + k * Math.PI; a.position.set(air ? (k ? 0.2 : -0.22) : Math.cos(v) * 0.24, air ? 0.12 : 0.1 + Math.max(0, Math.sin(v)) * 0.16, (k ? 1 : -1) * 0.18); a.rotation.z = air ? -0.4 : Math.sin(v) * 0.4; });
      s.lamp.position.set(m.x + 1.1, m.y + 1.2, 0.8); if (s.mole.visible && !dead) { dots.put(m.x + 0.36, m.y + 1.18, 0.75, 0.6, PALE, 0.5); lines.put([m.x + 0.4, m.y + 1.18, 0.4], [m.x + 3.2, m.y + 0.8, 0.4], 26, [0.9, 0.7, 0.35], 0.22, 0); }
      if (S.phase === 'run' && m.x > START + 0.5) S.path.length > 60 || (S.path.length && Math.hypot(S.path.at(-1)[0] - m.x, S.path.at(-1)[1] - m.y) < 0.33) || S.path.push([m.x, m.y + 0.5]);
    }
    S.old.forEach(([x, y]) => dots.put(x, y, 0.4, 0.055, PALE, 0.55, DOT.disc));
    for (const b of S.bits) { const v = b.t / (b.kind === 'dust' ? 0.6 : 1.1); if (b.kind === 'dust') dots.put(b.x + b.vx * b.t, b.y + b.vy * b.t * 0.5, 0.3, 0.12 + v * 0.18, [0.5, 0.45, 0.6], 0.25 * (1 - v), DOT.puff, { solid: 0.6 }); else dots.put(b.x + b.vx * b.t, b.y + b.vy * b.t - 7 * b.t * b.t, b.z, b.kind === 'gold' ? 0.09 : 0.13, b.kind === 'gold' ? GOLD : EMBER, 1 - v, DOT.disc); }
    for (let k = 0; k < 26; k++) { const v = (U.hash(k, 1) + t * (0.05 + 0.06 * U.hash(k, 2))) % 1; dots.put(LEFT + 0.4 + U.hash(k, 3) * 11.2 + Math.sin(t + k) * 0.3, LAVA + v * 6.5, U.hash(k, 4) * 2 - 1.4, 0.045, EMBER, 0.9 * (1 - v) * Math.min(1, v * 8), DOT.disc); }
    dots.end(); lines.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.3, time: t });
  }

  // ---- the same level as text: 40 columns, so that the signs stay readable on a phone
  const COLS = 40, ROWS = 16, CW = W / COLS, CH = VIEW / ROWS, DOS = { black: '#0000a8', rock: '#a8a8a8', dark: '#545454', own: '#fcfc54', red: '#fc5454', deep: '#a80000', white: '#fcfcfc', green: '#54fc54', cyan: '#54fcfc' };
  const SIGNS = { mole: ['01111110', '10000001', '10100101', '10000001', '10100101', '10011001', '10000001', '01111110'], door: ['11111111', '10000001', '10111101', '10111101', '10111101', '10111001', '10111101', '11111111'], lava0: ['00000000', '00000000', '01100001', '10010010', '00001100', '00000000', '01100001', '10011110'], lava1: ['00000000', '01100001', '10011110', '00000000', '00110000', '01001001', '10000110', '00000000'], shade: ['10001000', '00100010', '10001000', '00100010', '10001000', '00100010', '10001000', '00100010'], gem: ['00011000', '00111100', '01111110', '11111111', '11111111', '01111110', '00111100', '00011000'] };
  function sign(ctx, name, col, row, ink, paper) { ctx.fillStyle = paper; ctx.fillRect(col * CW, row * CH, CW + 0.5, CH + 0.5); ctx.fillStyle = ink; SIGNS[name].forEach((line, y) => { for (let x = 0; x < 8; x++) if (line[x] === '1') ctx.fillRect(col * CW + x * CW / 8, row * CH + y * CH / 8, CW / 8 + 0.3, CH / 8 + 0.3); }); }
  const cellX = (x) => Math.floor((x + 0.2) / 20.4 * COLS), cellY = (y) => Math.floor((11.7 - y) / 12 * ROWS), worldX = (c) => (c + 0.5) / COLS * 20.4 - 0.2, worldY = (r) => 11.7 - (r + 0.5) / ROWS * 12;
  let sheet;
  function text91(ctx, S) {
    sheet ||= document.createElement('canvas'); const d = ctx.getTransform().a || 1; if (sheet.width !== Math.round(W * d)) { sheet.width = Math.round(W * d); sheet.height = Math.round(VIEW * d); sheet.version = -1; }
    if (sheet.version !== S.version || sheet.owner !== S) {
      const c = sheet.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = DOS.black; c.fillRect(0, 0, W, VIEW);
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { const x = worldX(q), y = worldY(r); let n = S.level.root; while (n.line) n = n.line[0] * x + n.line[1] * y >= n.line[2] ? n.front : n.back; if (n.stone) { c.fillStyle = DOS.own; c.fillRect(q * CW, r * CH, CW + 0.5, CH + 0.5); c.fillStyle = '#a85400'; c.fillRect(q * CW, r * CH, 1, CH); c.fillRect(q * CW, r * CH, CW, 1); } else if (n.solid) sign(c, 'shade', q, r, DOS.dark, DOS.rock); }
      for (const [x, y, ink] of [[1.2, 9.2, DOS.cyan], [2.1, 9.2, DOS.cyan], [18.1, 1.4, '#fc54fc'], [18.8, 1.4, '#fc54fc']]) sign(c, 'gem', cellX(x), cellY(y), ink, DOS.black); sheet.version = S.version; sheet.owner = S;
    }
    ctx.drawImage(sheet, 0, 0, W, VIEW); const beat = Math.floor(S.t * 3);
    for (let r = cellY(LAVA); r < ROWS; r++) for (let q = 0; q < COLS; q++) { const x = worldX(q); if (x > LEFT && x < RIGHT && worldY(r) > 0.55 && !rock(S.level, x, worldY(r))) sign(ctx, (q * 7 + r * 3 + beat) % 2 ? 'lava0' : 'lava1', q, r, DOS.red, DOS.deep); }
    for (const [x, y] of S.old) { ctx.fillStyle = DOS.white; ctx.fillRect(cellX(x) * CW + 4, cellY(y) * CH + 7, 3, 3); }
    for (let k = 0; k < 1; k++) sign(ctx, 'door', cellX(HOME + 0.4) + k, cellY(S.cave.right + 0.3), DOS.green, DOS.black);
    if (S.mole && S.phase !== 'home') sign(ctx, 'mole', cellX(S.mole.x), cellY(S.mole.y + 0.3), DOS.white, S.phase === 'lava' ? DOS.deep : DOS.black);
    if (S.mode === 1) S.plan.forEach((p, k) => { const o = S.stones[k]; if (Math.hypot(p.x - o.x, p.y - o.y) < 0.02) return; const b = stone(p); ctx.strokeStyle = DOS.own; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); const [x0, y1] = [cellX(b[0][0]) * CW, cellY(b[0][1]) * CH], [x1, y0] = [cellX(b[2][0]) * CW + CW, cellY(b[2][1]) * CH]; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.setLineDash([]); });
  }
  const placeOf = (S, x, y) => (S.text ? [(x + 0.2) / 20.4 * W, (11.7 - y) / 12 * VIEW] : stage ? screenOf(x, y) : [0, 0]);
  const pointAt = (S, px, py) => (S.text ? [px / W * 20.4 - 0.2, 11.7 - py / VIEW * 12] : stage ? worldOf(px, py) : [0, 0]);
  const knobOf = (S, k) => { const s = S.plan[k]; return placeOf(S, s.x, s.hangs ? s.y + 0.75 : s.y - 0.75); };

  // ---------------------------------------------------------------- the panel
  const ROW = MODES.map((_, k) => ({ x: 12, y: VIEW + 10 + k * 56, w: W - 24, h: 50 })), BW = (W - 24 - 8) / 2, BUTTONS = ['text', 'new'].map((k, i) => ({ k, x: 12 + i * (BW + 8), y: VIEW + 122, w: BW, h: 44 }));
  const SPAN = 60;
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, H - VIEW); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1);
    ROW.forEach(({ x, y, w, h }, k) => {
      const on = S.mode === k, log = S.log[k], x0 = 214, x1 = W - 84, tint = k ? C.pink : C.info; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fillStyle = on ? '#24292b' : C.bg2; ctx.fill(); ctx.strokeStyle = on ? tint : C.line; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1;
      U.text(ctx, MODES[k].name, x + 14, y + 22, on ? C.ink : C.mute, 17); U.text(ctx, MODES[k].sub, x + 14, y + 41, on ? tint : C.mute, 15);
      ctx.fillStyle = C.line; ctx.fillRect(x0, y + h / 2 - 1, x1 - x0, 2); for (let q = 0; q <= 6; q++) ctx.fillRect(x0 + (x1 - x0) * q / 6 - 0.5, y + h / 2 - 5, 1, 10);
      if (!log) { U.text(ctx, 'not tried yet', (x0 + x1) / 2, y + h / 2 - 9, C.mute, 15, 'center'); return; }
      const span = Math.max(SPAN, log.t), at = (t) => x0 + (x1 - x0) * t / span; ctx.fillStyle = tint; ctx.fillRect(x0, y + h / 2 - 1.5, at(log.t) - x0, 3); log.tests.forEach((q) => U.circle(ctx, at(q.t), y + h / 2, q.good ? 9 : 5.5, q.good ? C.good : C.bad)); const last = log.tests.at(-1); if (last?.good) { ctx.strokeStyle = C.bg; ctx.lineWidth = 2.4; const q = at(last.t); ctx.beginPath(); ctx.moveTo(q - 4, y + h / 2); ctx.lineTo(q - 1, y + h / 2 + 3.5); ctx.lineTo(q + 4.5, y + h / 2 - 3.5); ctx.stroke(); }
      U.text(ctx, `${Math.round(log.won || log.t)} s`, W - 26, y + 31, log.won ? C.good : C.ink, 19, 'right');
    });
    for (const { k, x, y, w, h } of BUTTONS) { const on = k === 'text' && S.text; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fillStyle = on ? '#0000a8' : C.bg2; ctx.fill(); ctx.strokeStyle = on ? DOS.cyan : C.line; ctx.lineWidth = on ? 2 : 1; ctx.stroke(); U.text(ctx, k === 'new' ? 'New cave' : on ? 'Back to 3D' : 'See it as text, 1991', x + w / 2, y + 28, on ? DOS.own : C.ink, 17, 'center'); } ctx.lineWidth = 1;
  }
  function overlay(ctx, S) {
    S.plan.forEach((s, k) => { const [x, y] = knobOf(S, k), on = S.grab === k; U.circle(ctx, x, y, on ? 19 : 16, on ? C.ink : `${C.bg}d9`); ctx.strokeStyle = C.yellow; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, on ? 19 : 16, 0, TAU); ctx.stroke(); ctx.fillStyle = on ? C.bg : C.yellow; for (let q = 0; q < 4; q++) { ctx.save(); ctx.translate(x, y); ctx.rotate(q * TAU / 4); ctx.beginPath(); ctx.moveTo(0, -11.5); ctx.lineTo(4, -6); ctx.lineTo(-4, -6); ctx.fill(); ctx.restore(); } }); ctx.lineWidth = 1;
    if (S.phase === 'build') { const v = 1 - S.building / WAIT, x = W / 2 - 150, y = VIEW / 2 - 78; ctx.fillStyle = `${C.bg}e6`; ctx.beginPath(); ctx.roundRect(x, y, 300, 72, 12); ctx.fill(); U.text(ctx, S.grab !== null ? 'Let go to build' : `Building the level: ${Math.ceil(S.building)} s`, W / 2, y + 30, C.ink, 18, 'center'); ctx.fillStyle = C.line; ctx.fillRect(x + 20, y + 46, 260, 9); ctx.fillStyle = C.pink; ctx.fillRect(x + 20, y + 46, 260 * v, 9); }
    if (S.line && S.phase !== 'build') { ctx.globalAlpha = ease(S.line.t * 6); pill(ctx, 12, 12, S.line.text, { color: S.line.tone, size: 17, fill: `${C.bg}e0` }); ctx.globalAlpha = 1; }
    if (S.hand) { const [x, y] = S.hand; ctx.save(); ctx.translate(x, y); ctx.scale(1.5, 1.5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.4, 13.2); ctx.lineTo(7.4, 19.6); ctx.lineTo(10.4, 18.2); ctx.lineTo(7.5, 12); ctx.lineTo(12.8, 12); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore(); }
  }

  // ---------------------------------------------------------------- nobody plays: a hand fixes the cave, first live, then with builds
  function pilot(S, dt) {
    const b = S.bot; b.t += dt; const order = [3, 1, 0, 2], log = S.log[S.mode];
    if (log.won) { S.grab = null; S.hand = null; if (b.rest === undefined) b.rest = S.mode ? 4 : 3; b.rest -= dt; if (b.rest < 0) { S.round++; if (S.mode === 0) begin(S, 1); else { S.cave = S.round % 4 === 0 ? FIRST : newCave(S.random); S.log = [null, null]; S.text = S.round % 4 === 2; begin(S, 0); } S.bot = { n: 0, t: 0 }; } return; }
    if (S.phase === 'build') { S.hand = null; b.t = 0; return; } if (b.n >= order.length) { S.hand = null; return; }
    const pause = S.mode ? 0.9 : 1.3, k = order[b.n], [hx, hy] = knobOf(S, k); if (b.t < pause) { const v = ease((b.t - pause + 0.6) / 0.6); S.hand = b.t > pause - 0.6 ? [lerp(b.from?.[0] ?? W * 0.6, hx, v), lerp(b.from?.[1] ?? VIEW, hy, v)] : null; if (S.mode && (S.phase !== 'run' || S.mole.x < 5) && b.t > pause - 0.7 && b.n > 0) b.t = pause - 0.7; b.start = null; return; }
    b.start ||= { ...S.plan[k] }; S.grab = k; const v = ease((b.t - pause) / 1.1), a = S.cave.answer[k]; change(S, k, lerp(b.start.x, a.x, v), lerp(b.start.y, a.y, v)); S.hand = knobOf(S, k); if (v >= 1) { S.grab = null; b.n++; b.t = 0; b.from = S.hand; b.start = null; }
  }

  define('unreal-engine-history', {
    h: H, fidelity: 'playable',
    modelNote: `The level really is cut again on every change: the blue lines are the splits of the BSP tree, and the mole asks that same tree where the rock is. The ${WAIT} seconds of the slow way are made up, and so is the cave. The text picture is drawn in the spirit of ZZT and is not taken from it.`,
    play: { controls: 'drag the stones', tap: 'Space' },
    hint: 'The mole runs and jumps by itself, always the same way. Drag the yellow stones until it gets home. With "See it at once" the level is rebuilt while you drag, even under its feet. Then fix the same cave with "Build, then play". Every dot on the two lines is one time you saw the answer.',
    watch: 'The mole always runs the same way, and somebody moves the stones until it gets home. First the level is rebuilt while a stone moves, and the cave is fixed in seconds. Then every change costs a build of seven seconds. Each dot on the two lines is one time the answer was seen. Compare how far apart they are.',
    params: [],
    init() { const S = { t: 0, random: U.rng(5), cave: FIRST, mode: 0, log: [null, null], version: 0, flash: 0, bits: [], old: [], path: [], mine: false, grab: null, round: 0, text: false, bot: { n: 0, t: 0 } }; begin(S, 0); return S; },
    update(S, dt, P, I) {
      const m = I.mouse; S.t += dt; S.flash = toward(S.flash, 0, 4, dt); if (S.line) S.line.t += dt; S.bits.forEach((b) => { b.t += dt; }); S.bits = S.bits.filter((b) => b.t < (b.kind === 'dust' ? 0.6 : 1.1));
      if (S.mine === I.auto) { S.mine = !I.auto; S.hand = null; S.bot = { n: 0, t: 0 }; S.grab = null; if (!S.mine) { S.log = [null, null]; S.text = false; S.cave = FIRST; begin(S, 0); } else if (S.log[S.mode].won) { S.log = [null, null]; begin(S, 0); } }
      if (S.mine) {
        I.pinned = performance.now() - (I.lastInput || 0) < 45000 || !I.lastInput;
        if (m.clicked && m.y > VIEW) { const row = ROW.findIndex((r) => m.y > r.y - 3 && m.y < r.y + r.h + 3), b = BUTTONS.find((q) => m.x > q.x && m.x < q.x + q.w && m.y > q.y - 3); if (row >= 0) begin(S, row); else if (b?.k === 'text') S.text = !S.text; else if (b) { S.cave = newCave(S.random); S.log = [null, null]; begin(S, S.mode); } }
        else if (m.clicked) { const [x, y] = pointAt(S, m.x, m.y), near = S.plan.map((s, k) => { const [a, b] = knobOf(S, k), inside = Math.abs(x - s.x) < HALF + 0.2 && (s.hangs ? y > s.y : y < s.y); return { k, d: inside ? 0 : Math.hypot(a - m.x, b - m.y) }; }).sort((a, b) => a.d - b.d)[0]; if (near.d < 48) { S.grab = near.k; S.hold = [S.plan[near.k].x - x, S.plan[near.k].y - y]; } }
        if (!m.down) S.grab = null; else if (S.grab !== null && !m.clicked) { const [x, y] = pointAt(S, m.x, m.y); change(S, S.grab, x + S.hold[0], y + S.hold[1]); }
      } else pilot(S, dt);
      const was = S.phase; step(S, dt);
      if (was === 'run' && S.phase !== 'run' && S.phase !== 'build') { S.old = S.path; S.path = []; for (let k = 0; k < 26; k++) S.bits.push(bit(S.mole.x, S.phase === 'home' ? S.mole.y + 0.8 : LAVA, S.phase === 'home' ? 'gold' : 'ember')); }
      if (S.phase === 'build') S.path = [];
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); open(); if (S.text) text91(ctx, S); else cave3d(ctx, S); overlay(ctx, S); panel(ctx, S);
      const [a, b] = S.log, both = a?.won && b?.won; U.captions = [{ color: S.text ? C.yellow : S.mode ? C.pink : C.info, caption: both ? `The same cave: ${Math.round(a.won)} s when every change shows at once, ${Math.round(b.won)} s with a build in between. The mole and the stones were no harder.` : S.text ? 'The same level, the same stones, in text characters. ZZT drew its boards in characters too. That was in 1991, and you could already change a board and play it a few keys later.' : S.mode ? 'You move a stone, wait, and find out whether you were right. Most of the time goes into waiting, so you try less.' : `The level is cut into ${S.level.pieces.length} pieces by a BSP tree, and cut again while you drag. The first Unreal editor did this in the 1990s.` }];
    },
  });
})();
