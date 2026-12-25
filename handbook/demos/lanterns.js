// needs: glow
// Loops and arcs: skipping stones on a lake is the loop, and paper lanterns that each tell one line are the arcs. A
// throw shows its result and sends you back with a better idea of the next one. A line is new once. The chart puts both
// side by side, throw by throw, and "Write 3 more" is the content treadmill.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 396, PANEL = 158, H = VIEW + PANEL, TAU = Math.PI * 2, DEG = Math.PI / 180;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the lines
  const STORY = [
    'Every autumn, somebody sets lanterns on this lake.', 'Nobody in the village has ever seen a boat.', 'Mira stayed up one night to catch them at it.',
    'At midnight the lake was dark. At one, it was not.', 'She found wet footprints on the jetty. Small ones.', 'They led out of the water, and up to her own door.',
    'Her mother\'s old lantern was gone from its hook.', 'So the next night, she tied a bell to her own foot.', 'It rang at one. Mira had been walking in her sleep.',
  ];
  const MORE = [
    ['The village liked it, and wanted another by Friday.', 'This time, the heron walked in his sleep.', 'He set no lanterns. He is a heron.'],
    ['Another one, said the village. A short one will do.', 'There was a lantern. It was quite yellow.', 'The writer has gone to bed.'],
  ];
  // What the heron says about a throw. Each remark waits for its moment and is said once.
  const HERON = [
    { when: (r) => r.told, line: 'So now you know about Mira. I heard the bell.' },
    { when: (r) => r.known, line: 'You have heard that one. So have I.' },
    { when: (r) => r.n >= 11, line: 'Eleven. Nobody will believe either of us.' },
    { when: (r) => r.n >= 9, line: 'Nine! I dropped my fish.' },
    { when: (r) => r.n >= 7, line: 'Seven. My mother stopped counting at seven.' },
    { when: (r) => r.n >= 5, line: 'Five. Now you are listening to the water.' },
    { when: (r) => r.n <= 1 && r.tilt > 28, line: 'Too steep. That is a wall, and water hits walls.' },
    { when: (r) => r.n <= 1 && r.tilt < 7, line: 'Too flat. Lift the front edge a little.' },
    { when: (r) => r.n === 0, line: 'We call that sinking.' },
    { when: (r) => r.n > 1 && r.n === r.before, line: `The same again. On purpose?` },
    { when: (r) => r.n > 1 && r.n < r.before - 2, line: 'The last one was better. You felt it too.' },
    { when: (r) => r.lit, line: 'You woke one. They only speak once, you know.' },
  ];

  // ---------------------------------------------------------------- the stone
  // While the stone touches the lake, the water pushes on the part that is under, along the face of the stone. The number
  // of skips comes out of that: nothing here counts or scripts them.
  const MASS = 0.1, RADIUS = 0.055, TICK = 1 / 4000, G = 9.81;
  function release(speed, tilt, aim) { return { d: 0, y: 0.62, vx: speed, vy: 0, tilt, aim, wet: false, done: false, sunk: false, hops: [], t: 0 }; }
  function fly(p, dt, touch) {
    const a = p.tilt * DEG, sin = Math.max(0.03, Math.sin(a)), cos = Math.cos(a);
    for (let k = Math.round(dt / TICK); k > 0 && !p.done; k--) {
      const low = p.y - RADIUS * sin; let ax = 0, ay = -G;
      if (low < 0) {
        if (!p.wet) { p.wet = true; touch('in', p); }
        const q = 1 - Math.min(2 * RADIUS, -low / sin) / RADIUS, area = RADIUS * RADIUS * (Math.acos(q) - q * Math.sqrt(Math.max(0, 1 - q * q))), v2 = p.vx * p.vx + p.vy * p.vy, push = 500 * v2 * area / MASS, face = push * Math.sin(a + Math.atan2(-p.vy, p.vx));
        ax = -face * Math.sin(a) - push * 0.05; ay += face * cos;
      } else if (p.wet) { p.wet = false; if (p.vy > 0.12) { p.hops.push(p.d); touch('skip', p); } }
      p.vx += ax * TICK; p.vy += ay * TICK; p.d += p.vx * TICK; p.y += p.vy * TICK; p.t += TICK;
      if (p.y < -RADIUS * 1.2 || p.vx < 0.6) { p.done = true; p.sunk = true; touch('sink', p); }
    }
  }
  const placeOf = (p) => [Math.sin(p.aim) * p.d, p.y, START - Math.cos(p.aim) * p.d];
  const START = 0.6, REACH = 1.15, FAST = 16, SLOW = 6;
  const SPOTS = [[-0.9, -4.6], [1.6, -6.6], [-2.4, -8.6], [0.7, -10.6], [3.6, -12.4], [-3.6, -14.0], [1.8, -16.4], [-1.2, -19.2], [4.6, -21.0]];

  // ---------------------------------------------------------------- shapes
  const TINT = Object.fromEntries(Object.entries({ wood: '#6b4a3a', wood2: '#513527', frame: '#5a2f22', heron: '#8fa3b8', heron2: '#dfe7ee', dark: '#28303e', beak: '#f0a63c', reed: '#2f4a42', stone: '#8d93a3', stone2: '#aab0bf' }).map(([k, v]) => [k, light(v)]));
  function jetty() {
    const s = new Glow.Solid(); for (let k = 0; k < 9; k++) s.box((U.hash(k, 3) - 0.5) * 0.08, 0.2, 0.55 + k * 0.33, 2.3, 0.06, 0.29, k % 3 ? TINT.wood : TINT.wood2, { bevel: 0.012 });
    for (const x of [-1.02, 1.02]) for (const z of [0.55, 2.2]) s.box(x, 0.2, z, 0.14, 0.75, 0.14, TINT.wood2, { bevel: 0.02 });
    s.box(-1.72, 0.32, -0.7, 0.2, 0.9, 0.2, TINT.wood2, { bevel: 0.03 }).box(1.9, 0.2, -1.4, 0.18, 0.7, 0.18, TINT.wood2, { bevel: 0.03 });
    return s.build();
  }
  function heron() {
    const s = new Glow.Solid(), back = (h) => (h > 0.1 ? TINT.heron : TINT.heron2), sticks = (z) => s.box(0, 0.22, z, 0.025, 0.46, 0.025, TINT.beak, { bevel: 0.004 }).box(0.05, 0.0, z, 0.14, 0.02, 0.07, TINT.beak, { bevel: 0.005 });
    sticks(0.05); sticks(-0.05);
    s.tube([[-0.42, 0.42, 0, 0.02, 0.03], [-0.26, 0.5, 0, 0.09, 0.09], [-0.04, 0.58, 0, 0.16, 0.14], [0.14, 0.66, 0, 0.12, 0.10], [0.24, 0.73, 0, 0.05, 0.05]], 14, back);
    // the neck: beads along an S
    for (let k = 0; k <= 16; k++) { const u = k / 16, fat = lerp(0.15, 0.075, Math.min(1, u * 2.2)); s.box(0.17 + 0.085 * Math.sin(u * TAU * 0.95) - 0.02 * u, 0.70 + u * 0.47, 0, fat, 0.075, fat * 0.86, u < 0.2 ? TINT.heron : TINT.heron2, { bevel: fat * 0.32 }); }
    return s.build();
  }
  function heronHead() { const s = new Glow.Solid(); s.tube([[-0.07, 0, 0, 0.03, 0.03], [0.0, 0.015, 0, 0.058, 0.05], [0.08, 0.005, 0, 0.045, 0.036], [0.12, 0, 0, 0.022, 0.02]], 8, (h) => (h > 0.45 ? TINT.dark : TINT.heron2)); s.tube([[0.11, 0, 0, 0.02, 0.018], [0.42, -0.02, 0, 0.004, 0.004]], 5, () => TINT.beak); s.tube([[-0.05, 0.04, 0, 0.012, 0.012], [-0.24, 0.01, 0, 0.003, 0.003]], 4, () => TINT.dark); for (const z of [1, -1]) s.box(0.06, 0.018, z * 0.043, 0.02, 0.022, 0.012, TINT.dark, { bevel: 0.003 }); return s.build(); }
  function lantern() {
    const s = new Glow.Solid(); s.box(0, 0.03, 0, 0.44, 0.06, 0.44, TINT.frame, { bevel: 0.02 }); [['#ffb648', 1.5], ['#ffb03e', 1.7], ['#ff9c30', 1.25], ['#ff8526', 0.9], ['#f56c1f', 0.65], ['#e25a1c', 0.5]].forEach(([tint, glow], k) => { const w = 0.31 + k * 0.006; s.box(0, 0.105 + k * 0.077, 0, w, 0.08, w, light(tint), { bevel: 0.008, glow }); });
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * 0.172, 0.3, z * 0.172, 0.022, 0.48, 0.022, TINT.frame, { bevel: 0.004 }); for (const [w, d, x, z] of [[0.38, 0.022, 0, 0.185], [0.38, 0.022, 0, -0.185], [0.022, 0.38, 0.185, 0], [0.022, 0.38, -0.185, 0]]) s.box(x, 0.53, z, w, 0.03, d, TINT.frame, { bevel: 0.004 }).box(x * 0.93, 0.3, z * 0.93, w * 0.9, 0.012, d, TINT.frame, { bevel: 0.003 });
    return s.build();
  }
  function pebble() { const s = new Glow.Solid(); s.turned([[0, -0.018], [0.7, -0.013], [1, 0], [0.75, 0.014], [0, 0.02]].map(([r, y]) => [r * RADIUS * 1.5, y * 1.5]), 14, [TINT.stone, TINT.stone, TINT.stone2, TINT.stone2], { wobble: (k) => 1 + 0.12 * Math.sin(k * 1.3) }); return s.build(); }
  // A line of hills or of pines, seen from far away.
  function ridge(z, base, tall, seed, pines) {
    const wide = Math.abs(z) * 3.2, n = pines ? 900 : 320, s = [], heights = []; let h = 0;
    for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * wide, hill = base + tall * (0.65 * U.noise1(x * 3 / Math.abs(z) * 2.2 + seed, seed) + 0.35 * U.noise1(x * 11 / Math.abs(z) + seed, seed + 4)); h = pines ? hill + (k % 2 ? 0.1 : pines * (0.5 + U.hash(k, seed))) : hill; heights.push([x, h]); }
    for (let k = 0; k < n; k++) { const [a, p] = heights[k], [b, q] = heights[k + 1]; s.push(a, 0, 0, b, 0, 0, b, q, 0, a, 0, 0, b, q, 0, a, p, 0); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(s), 3)); return g;
  }

  // ---------------------------------------------------------------- light, sky and water
  const SKYLIGHT = `uniform float uTime, uNight;
    vec3 heaven(vec3 d) {
      float up = max(d.y, 0.0), side = dot(normalize(d.xz + 1e-4), normalize(vec2(-0.30, -1.0)));
      vec3 low = mix(vec3(1.35, 0.56, 0.26), vec3(0.30, 0.20, 0.34), uNight), mid = mix(vec3(0.62, 0.30, 0.42), vec3(0.075, 0.09, 0.24), uNight), top = mix(vec3(0.10, 0.17, 0.40), vec3(0.010, 0.020, 0.075), uNight);
      vec3 c = mix(low, mid, smoothstep(0.0, 0.17, up)); c = mix(c, top, smoothstep(0.10, 0.52, up)); c *= 0.75 + 0.35 * smoothstep(0.2, 1.0, side);
      vec2 q = vec2(d.x / (up + 0.12) * 1.1 + uTime * 0.006, 1.0 / (up + 0.12) * 1.3); float veil = fbm(q * vec2(0.8, 1.5)), streak = smoothstep(0.50, 0.78, veil) * smoothstep(0.02, 0.10, up) * smoothstep(0.60, 0.25, up);
      c = mix(c, mix(vec3(1.7, 0.62, 0.36), vec3(0.20, 0.14, 0.28), uNight) * (0.6 + 0.6 * veil), streak * 0.65);
      vec3 sun = normalize(vec3(-0.30, 0.050 - uNight * 0.10, -1.0)); float s = max(dot(d, sun), 0.0);
      c += vec3(1.8, 0.72, 0.22) * (pow(s, 260.0) * 0.8 + pow(s, 30.0) * 0.22) * (1.0 - uNight * 0.8) + vec3(9.0, 4.2, 1.5) * smoothstep(0.99955, 0.99970, s);
      return c;
    }`;
  const SKY_VERT = 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }';
  const SKY_FRAG = `varying vec3 vWay; ${Glow.NOISE} ${SKYLIGHT}
    void main() { vec3 d = normalize(vWay); vec3 c = heaven(d); vec2 cell = vec2(atan(d.x, -d.z), d.y) * 90.0; float star = hash(floor(cell)); vec2 q = fract(cell) - 0.5; c += vec3(1.1, 1.2, 1.5) * step(0.955, star) * smoothstep(0.13, 0.02, length(q)) * (0.3 + 0.9 * fract(star * 77.0)) * smoothstep(0.12, 0.4, d.y) * (0.12 + uNight * 0.9) * (0.75 + 0.25 * sin(uTime * 2.0 + star * 900.0)); gl_FragColor = vec4(c, 1.0); }`;
  const RINGS = 20;
  const WATER_VERT = 'varying vec3 vSpot; varying vec4 vClip; void main() { vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vClip = projectionMatrix * viewMatrix * vec4(vSpot, 1.0); gl_Position = vClip; }';
  const WATER_FRAG = `varying vec3 vSpot; varying vec4 vClip; uniform sampler2D uMirror; uniform vec3 uRing[${RINGS}]; ${Glow.NOISE} ${SKYLIGHT}
    void main() {
      vec2 p = vSpot.xz; vec3 eye = cameraPosition - vSpot; float far = length(eye); eye /= far;
      float e = 0.06, calm = 1.0 / (1.0 + far * 0.10); vec2 w = p * vec2(1.3, 2.6); float t = uTime * 0.55;
      vec2 slope = vec2(noise(w + vec2(e, t)) - noise(w - vec2(e, -t)), noise(w + vec2(t, e)) - noise(w + vec2(t, -e))) / (2.0 * e) * 0.020;
      w = p * vec2(4.0, 8.0) - t * 1.3; slope += vec2(noise(w + vec2(e, 0.0)) - noise(w - vec2(e, 0.0)), noise(w + vec2(0.0, e)) - noise(w - vec2(0.0, e))) / (2.0 * e) * 0.010 * calm;
      float crest = 0.0;
      for (int k = 0; k < ${RINGS}; k++) { float age = uTime - uRing[k].z; if (age < 0.0 || age > 7.0) continue; vec2 q = p - uRing[k].xy; float r = length(q), x = (r - age * 0.62) * 7.0, wave = exp(-x * x * 0.10) * exp(-age * 0.55) * smoothstep(0.0, 0.12, age); slope += q / max(r, 0.02) * sin(x * 1.7) * wave * 0.26; crest += wave * max(0.0, cos(x * 1.7)); }
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)); float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, eye), 0.0), 4.0);
      vec2 at = vClip.xy / vClip.w * 0.5 + 0.5; at.y = 1.0 - at.y; vec2 shift = vec2(slope.x * 0.9, slope.y * 1.5) * (0.35 + 0.65 * calm); vec3 mirror = vec3(0.0);
      for (int k = 0; k < 5; k++) mirror += texture2D(uMirror, clamp(at + shift + vec2(0.0, float(k - 2) * 0.006), 0.002, 0.998)).rgb * 0.2;
      vec3 deep = mix(vec3(0.030, 0.050, 0.085), vec3(0.006, 0.014, 0.035), uNight);
      vec3 c = mix(deep, mirror, clamp(f * 1.35 + 0.16, 0.0, 1.0)) + mix(vec3(0.9, 0.5, 0.4), vec3(0.35, 0.45, 0.7), uNight) * crest * 0.10;
      float mist = 1.0 - exp(-max(far - 12.0, 0.0) * 0.020); c = mix(c, heaven(normalize(vec3(-eye.x, 0.03, -eye.z))) * 0.75, mist * 0.75);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const RIDGE_FRAG = `varying vec3 vSpot; uniform vec3 uTint; uniform float uTop; ${Glow.NOISE} ${SKYLIGHT} void main() { vec3 d = normalize(vec3(vSpot.x - cameraPosition.x, 0.04 * length(vSpot.xz - cameraPosition.xz), vSpot.z - cameraPosition.z)); float mist = exp(-vSpot.y / uTop * 2.2); gl_FragColor = vec4(mix(uTint * mix(1.0, 0.35, uNight), heaven(d) * 0.72, mist * 0.75), 1.0); }`;

  // ---------------------------------------------------------------- stage
  const LENS = 40, HERON_AT = [-1.72, 0.77, -0.7], MANY = 15;
  let stage;
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - 0.5; return pow(c, vec3(1.08)) * (1.0 - dot(q, q) * 0.7); }' });
    if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 0.1, 400), under = new T.PerspectiveCamera(LENS, W / VIEW, 0.1, 400), time = { value: 0 }, night = { value: 0 };
    const mirror = new T.WebGLRenderTarget(640, 396, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false });
    const sky = new T.Mesh(new T.SphereGeometry(200, 32, 20), new T.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { uTime: time, uNight: night }, side: T.DoubleSide, depthWrite: false })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    const vert = 'varying vec3 vSpot; void main() { vSpot = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vSpot, 1.0); }';
    for (const [z, base, tall, seed, pines, tint] of [[-150, 6, 26, 3, 0, [0.20, 0.13, 0.26]], [-105, 3, 14, 11, 0, [0.11, 0.09, 0.19]], [-68, 1.2, 5.5, 23, 1.7, [0.040, 0.050, 0.095]]]) { const mesh = new T.Mesh(ridge(z, base, tall, seed, pines), new T.ShaderMaterial({ vertexShader: vert, fragmentShader: RIDGE_FRAG, uniforms: { uTime: time, uNight: night, uTint: { value: new T.Vector3(...tint) }, uTop: { value: base + tall * 0.6 } }, side: T.DoubleSide })); mesh.position.z = z; mesh.frustumCulled = false; scene.add(mesh); }
    const flat = new T.PlaneGeometry(500, 260); flat.rotateX(-Math.PI / 2); flat.translate(0, 0, -110);
    const rings = Array.from({ length: RINGS }, () => new T.Vector3(0, 0, -99)), water = new T.Mesh(flat, new T.ShaderMaterial({ vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, uniforms: { uTime: time, uNight: night, uMirror: { value: mirror.texture }, uRing: { value: rings } } })); water.frustumCulled = false; scene.add(water);
    const dome = new T.HemisphereLight(0x8a86c0, 0x4a3440, 1.5), sun = new T.DirectionalLight(0xff9a5a, 2.4), glow = new T.PointLight(0xffa850, 0, 5, 1.4), lamp = new T.PointLight(0xffc890, 1.6, 4, 1.4); sun.position.set(-3, 2.2, -7); lamp.position.set(0.6, 1.7, 1.9); scene.add(dome, sun, glow, lamp);
    const solid = (geometry, options = {}) => { const mesh = new T.Mesh(geometry, Glow.clay({ grain: 0.2, scale: 7, rim: [0.40, 0.18, 0.12], ...options })); mesh.frustumCulled = false; return mesh; };
    scene.add(solid(jetty(), { rim: [0.10, 0.05, 0.05] }));
    const bird = new T.Group(), head = solid(heronHead()); bird.add(solid(heron()), head); bird.position.set(...HERON_AT); scene.add(bird);
    const reed = new Glow.Solid(); for (let k = 0; k < 5; k++) { const x = (U.hash(k, 1) - 0.5) * 0.3, z = (U.hash(k, 2) - 0.5) * 0.3, tall = 0.7 + U.hash(k, 3) * 0.9, lean = (U.hash(k, 4) - 0.5) * 0.4; reed.middle = [x, 0, z - 1]; reed.face([[x - 0.014, 0, z], [x + 0.014, 0, z], [x + lean * 0.4 + 0.012, tall * 0.6, z], [x + lean, tall, z], [x + lean * 0.4 - 0.012, tall * 0.6, z]], TINT.reed); if (k % 2) reed.box(x + lean * 0.86, tall * 0.92, z, 0.035, 0.18, 0.035, light('#5a3524'), { bevel: 0.01 }); }
    const bank = new T.InstancedMesh(reed.build(), Glow.clay({ rim: [0.25, 0.12, 0.10], side: T.DoubleSide, uniforms: { uTime: time }, vertex: 'transformed.x += sin(uTime * 1.1 + instanceMatrix[3].x * 2.0 + instanceMatrix[3].z) * 0.05 * position.y * position.y;' }), 90), m = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), random = U.rng(8); bank.frustumCulled = false;
    for (let k = 0; k < 90; k++) { const side = k % 2 ? 1 : -1, z = -1 - random() * 17, x = side * (3.0 - z * 0.42 + random() * 2.2); bank.setMatrixAt(k, m.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(Y, (random() - 0.5) * 0.8), new T.Vector3(1, 1, 1).multiplyScalar(0.7 + random() * 0.6))); } scene.add(bank);
    const pad = new Glow.Solid(); pad.middle = [0, -1, 0]; pad.face(Array.from({ length: 13 }, (_, k) => { const a = 0.25 + k / 12 * (TAU - 0.5); return [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]; }).concat([[0, 0, 0]]), light('#3f7a5c')); const pads = new T.InstancedMesh(pad.build(), Glow.clay({ rim: [0.2, 0.12, 0.12], side: T.DoubleSide }), 40); pads.frustumCulled = false; for (let k = 0; k < 40; k++) { const side = k % 2 ? 1 : -1, z = -1.5 - random() * 12, x = side * (2.3 - z * 0.36 + random() * 1.6); pads.setMatrixAt(k, m.compose(new T.Vector3(x, 0.012, z), q.setFromAxisAngle(Y, random() * 6), new T.Vector3(1, 1, 1).multiplyScalar(0.6 + random() * 0.9))); } scene.add(pads);
    const lamps = new T.InstancedMesh(lantern(), Glow.clay({ grain: 0.05, rim: [0.25, 0.12, 0.05] }), MANY); lamps.frustumCulled = false; for (let k = 0; k < MANY; k++) lamps.setColorAt(k, new T.Color(1, 1, 1)); scene.add(lamps);
    const stone = solid(pebble(), { rough: 0.35, rim: [0.8, 0.4, 0.22] }); scene.add(stone);
    const lines = Glow.lines(260, W, VIEW), dots = Glow.sprites(700); scene.add(lines, dots);
    return (stage = { view, scene, camera, under, mirror, time, night, water, rings, dome, sun, glow, bird, head, lamps, stone, lines, dots });
  }

  // ---------------------------------------------------------------- the picture
  const m4 = T && new T.Matrix4(), quat = T && new T.Quaternion(), quat2 = T && new T.Quaternion(), va = T && new T.Vector3(), vb = T && new T.Vector3(), AY = T && new T.Vector3(0, 1, 0), AX = T && new T.Vector3(1, 0, 0), tone = T && new T.Color();
  const WARM = [2.6, 1.25, 0.38], PALE = [1.0, 0.75, 0.62], DROP = [0.95, 0.80, 0.85], FLY = [1.6, 2.0, 0.5], GUIDE = [1.5, 1.1, 0.8];
  function projector(cam) { const f = cam.at.map((v, k) => v - cam.eye[k]), len = Math.hypot(...f), F = f.map((v) => v / len), r = Math.hypot(F[0], F[2]), R = [-F[2] / r, 0, F[0] / r], up = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], zoom = VIEW / 2 / Math.tan(LENS / 2 * DEG); return (p) => { const d = p.map((v, k) => v - cam.eye[k]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(F); return z < 0.1 ? null : [W / 2 + dot(R) / z * zoom, VIEW / 2 - dot(up) / z * zoom, z]; }; }

  const swayAt = (t) => 3 + 42 * (0.5 - 0.5 * Math.cos(t * TAU / 3.0));
  function render(ctx, S) {
    const s = open();
    if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const { dots, lines } = s, t = S.t, k = ease(S.night);
    dots.begin(); lines.begin(); s.time.value = t; s.night.value = k; s.sun.intensity = lerp(2.4, 0.25, k); s.dome.intensity = lerp(1.5, 0.8, k);
    s.rings.forEach((v, j) => { const r = S.rings[j]; v.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : -99); });

    // lanterns: afloat, on their way up, or among the stars
    let near = null, nearD = 9;
    for (let j = 0; j < MANY; j++) {
      const l = S.lamps[j]; if (!l) { s.lamps.setMatrixAt(j, m4.makeScale(0, 0, 0)); continue; }
      const bob = l.rise > 0 ? 0 : Math.sin(t * 1.3 + j * 2) * 0.02, [x, y, z] = lampAt(l, t, j), size = l.show * (1 + 0.25 * l.flash), glow = (l.known ? 0.32 : 1) * (0.88 + 0.12 * U.noise1(t * 5, j)) * (1 + l.flash * 1.5) * (1 - 0.5 * ease(l.rise / 9));
      s.lamps.setMatrixAt(j, m4.compose(va.set(x, y + bob, z), quat.setFromAxisAngle(AY, j * 1.3 + t * 0.08 + l.rise * 0.25), vb.setScalar(size * (l.rise > 0 ? 1 + 2.2 * ease(l.rise / 9) : 1.15)))); s.lamps.setColorAt(j, tone.setRGB(glow, glow, glow));
      dots.put(x, y + 0.32, z, 0.95 * size * (1 + 2.6 * ease(l.rise / 9)), WARM, 0.20 * glow, DOT.glow);
      if (l.rise > 0 && l.rise < 3) for (let q = 0; q < 6; q++) { const age = (l.rise * 0.7 + q / 6) % 1; dots.put(x + Math.sin(q * 4 + t * 2) * 0.25, y - age * 0.9, z + Math.cos(q * 5) * 0.2, 0.025, WARM, (1 - age) * (1 - l.rise / 3), DOT.disc); }
      const d = Math.hypot(x - S.cam.eye[0], z - S.cam.eye[2]); if (y < 3 && d < nearD) { nearD = d; near = [x, y + 0.5, z, glow]; }
    }
    s.lamps.instanceMatrix.needsUpdate = true; if (s.lamps.instanceColor) s.lamps.instanceColor.needsUpdate = true;
    if (near) { s.glow.position.set(near[0], near[1], near[2]); s.glow.intensity = 3 * near[3]; } else s.glow.intensity = 0;

    // the stone, in the hand or on its way
    const p = S.fly, tilt = (p ? p.tilt : S.tilt) * DEG, hand = S.phase === 'aim', at = p && !hand ? placeOf(p) : [Math.sin(S.aim) * -S.pull * 0.16, 0.88, 1.05 + S.pull * 0.28], big = hand ? 1.7 : 1.25;
    s.stone.visible = hand || !!(p && !p.sunk);
    s.stone.position.set(...at); s.stone.quaternion.setFromAxisAngle(AY, -(p && !hand ? p.aim : S.aim)).multiply(quat.setFromAxisAngle(AX, tilt)).multiply(quat2.setFromAxisAngle(AY, hand ? 0.4 : t * 38)); s.stone.scale.setScalar(big);
    if (hand) { const reach = 1.5 + S.pull * 9, x = Math.sin(S.aim), z = -Math.cos(S.aim); for (let q = 0; q < 14; q++) { const a = (q + (t * 2) % 1) / 14 * reach, b = a + reach / 34; lines.put([x * a, 0.03, START - 0.9 + z * a], [x * b, 0.03, START - 0.9 + z * b], 2.2, GUIDE, (S.mine || S.pull > 0.02 ? 0.55 : 0.2) * (1 - q / 14)); } }
    for (let q = 1; q < S.trail.length; q++) { const a = S.trail[q - 1], b = S.trail[q], old = S.trailAge; lines.put(a, b, 2.6, a[3] ? WARM : PALE, clamp(0.75 - old * 0.4, 0, 1)); }
    for (const f of S.splash) { const age = f.t; for (let q = 0; q < f.n; q++) { const a = U.hash(q, f.seed) * TAU, v = f.big * (0.3 + U.hash(q, f.seed, 1)), up = f.big * (1.0 + 1.6 * U.hash(q, f.seed, 2)), y = up * age - 4.9 * age * age; if (y > 0) dots.put(f.x + Math.cos(a) * v * age + Math.sin(f.aim) * f.big * age, y, f.z + Math.sin(a) * v * age - Math.cos(f.aim) * f.big * age, 0.016 + 0.012 * U.hash(q, f.seed, 3), DROP, 0.9, DOT.disc); } if (age < 0.22) dots.put(f.x, 0.05, f.z, 0.12 + age * 1.2, DROP, (0.22 - age) * 2.2 * f.big, DOT.puff, { tall: 0.5 }); }
    for (let q = 0; q < 26; q++) { const a = t * (0.13 + 0.1 * U.hash(q, 5)) + q * 2.4, side = q % 2 ? 1 : -1, z = -2 - U.hash(q, 6) * 11, blink = Math.max(0, Math.sin(t * (1.1 + U.hash(q, 7)) + q * 3)) ** 3; dots.put(side * (2.6 - z * 0.38 + Math.sin(a) * 0.8), 0.35 + 0.5 * U.hash(q, 8) + 0.25 * Math.sin(a * 2.3), z + Math.cos(a) * 0.6, 0.035, FLY, blink * (0.3 + 0.7 * k), DOT.glow); }
    s.bird.rotation.y = lerp(1.1, 0.35, S.look) + Math.sin(t * 0.4) * 0.04; const nod = S.said.left > 0 ? Math.sin(t * 9) * 0.10 * clamp(S.said.left, 0, 1) : 0; s.head.position.set(0.16, 1.19 + Math.sin(t * 0.9) * 0.006, 0); s.head.rotation.set(0, Math.sin(t * 0.33) * 0.3, nod - 0.05);
    dots.end(); lines.end();

    const { eye, at: to } = S.cam; s.camera.position.set(...eye); s.camera.lookAt(...to); s.under.position.set(eye[0], -eye[1], eye[2]); s.under.lookAt(to[0], -to[1], to[2]);
    const r = s.view.r; r.shadowMap.enabled = false; r.toneMapping = T.NoToneMapping; r.autoClear = true; s.water.visible = false; r.setRenderTarget(s.mirror); r.render(s.scene, s.under); s.water.visible = true;
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.42, expose: 0.86, time: t });
  }
  function lampAt(l, t, j) { if (!(l.rise > 0)) return [l.x + Math.sin(t * 0.31 + j) * 0.06, 0, l.z + Math.cos(t * 0.27 + j) * 0.05]; const u = l.rise, up = ease(u / 9); return [lerp(l.x, l.home[0], up) + Math.sin(u * 0.9 + j) * 0.18, u * u * 0.10 / (1 + u * 0.06) * (1 - up) + l.home[1] * up, lerp(l.z, l.home[2], up)]; }

  // ---------------------------------------------------------------- words and chart
  function wrap(ctx, text, wide) { const rows = ['']; for (const word of text.split(' ')) { const row = rows[rows.length - 1], next = row ? `${row} ${word}` : word; if (ctx.measureText(next).width > wide && row) rows.push(word); else rows[rows.length - 1] = next; } return rows; }
  function overlay(ctx, S) {
    const spot = projector(S.cam);
    if (S.phase === 'aim') {
      // how the stone is tilted, and how hard it will go
      const at = spot([Math.sin(S.aim) * -S.pull * 0.16, 0.88, 1.05 + S.pull * 0.28]);
      if (at) {
        const [x, y] = at, r = 58, a = S.tilt * DEG; ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = C.ink + '40'; ctx.beginPath(); ctx.arc(x, y, r, -45 * DEG, 0); ctx.stroke(); ctx.strokeStyle = C.yellow; ctx.beginPath(); ctx.arc(x, y, r, -a, 0); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 36, y - Math.sin(a) * 36); ctx.lineTo(x + Math.cos(a) * (r + 6), y - Math.sin(a) * (r + 6)); ctx.stroke();
        pill(ctx, x + r + 14, y - 34, `Tilt ${Math.round(S.tilt)}°`, { size: 15, ink: C.yellow }); if (S.pull > 0.02) { ctx.fillStyle = C.bg + 'aa'; ctx.beginPath(); ctx.roundRect(x - r - 24, y - 42, 12, 64, 6); ctx.fill(); ctx.fillStyle = C.yellow; const h = 60 * S.pull; ctx.beginPath(); ctx.roundRect(x - r - 22, y + 20 - h, 8, h, 4); ctx.fill(); } ctx.lineWidth = 1; ctx.lineCap = 'butt';
      }
    }
    if (S.fly && S.phase !== 'aim') S.fly.hops.forEach((d, k) => { const at = spot([Math.sin(S.fly.aim) * d, 0.12, START - Math.cos(S.fly.aim) * d]); if (at && at[2] < 16) U.text(ctx, String(k + 1), at[0], at[1] - 10, C.ink, clamp(70 / at[2], 12, 22), 'center'); });
    const last = S.log[S.log.length - 1];
    pill(ctx, 12, 12, S.phase === 'fly' ? `${S.fly.hops.length} skip${S.fly.hops.length === 1 ? '' : 's'}` : last ? `${last.n} skip${last.n === 1 ? '' : 's'} at ${last.tilt}°` : 'First throw', { size: 17, color: last && S.phase !== 'fly' && last.best ? C.good : null });
    // the heron
    if (S.said.left > 0) {
      const at = spot([HERON_AT[0], HERON_AT[1] + 1.38, HERON_AT[2]]), a = clamp(S.said.left * 4, 0, 1) * clamp((3.6 - S.said.left) * 6, 0, 1); ctx.font = U.font(17, 600);
      const rows = wrap(ctx, S.said.line, 230), w = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 26, h = rows.length * 22 + 14, tx = at ? clamp(at[0], 0, W - w - 60) : 40, x = tx + 44, y = clamp((at ? at[1] : 120) - h / 2 + 14, 92, VIEW - h - 60);
      ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 1, y + h / 2 - 9); ctx.lineTo(x + 1, y + h / 2 + 9); ctx.lineTo(x - 13, y + h / 2 + 3); ctx.fill(); ctx.font = U.font(17, 600); ctx.textAlign = 'left'; ctx.fillStyle = C.bg; rows.forEach((r, k) => ctx.fillText(r, x + 13, y + 24 + k * 22)); ctx.globalAlpha = 1;
    }
    // the line a lantern tells
    if (S.tell.left > 0) {
      const { line, known } = S.tell, a = clamp(S.tell.left * 2.5, 0, 1) * clamp(S.tell.t * 3, 0, 1); ctx.globalAlpha = a; ctx.font = U.font(23, 600); const long = ctx.measureText(line).width, rows = wrap(ctx, line, long > W - 110 ? long * 0.6 : W), h = rows.length * 29 + 22, y = lerp(VIEW - h - 14, 92, ease(S.lift)), w = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 48;
      ctx.fillStyle = C.bg + 'c8'; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y, w, h, 14); ctx.fill(); ctx.font = U.font(23, 600); ctx.textAlign = 'center'; ctx.fillStyle = known ? C.mute : C.yellow; rows.forEach((r, k) => ctx.fillText(r, W / 2, y + 34 + k * 29)); if (known) pill(ctx, W / 2, y - 24, 'You know this one', { align: 'center', size: 14, ink: C.bad, fill: C.bg }); ctx.globalAlpha = 1;
    }
    panel(ctx, S);
  }

  const BUTTONS = [{ k: 'again', x: 494, y: VIEW + 82, w: 134, h: 62 }, { k: 'write', x: 494, y: VIEW + 12, w: 134, h: 62 }];
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1);
    const left = S.pool.length - S.heard, best = S.log.reduce((m, r) => Math.max(m, r.n), 0), shown = S.log.slice(-18), X = 152, step = 18;
    for (const [k, title, value, note] of [[0, 'Stones', best ? `Best: ${best} skips` : 'Best: none yet', 'the loop'], [1, 'Lanterns', left ? `${left} line${left === 1 ? '' : 's'} left` : 'Nothing new', 'the arc']]) {
      const y = VIEW + 12 + k * 70; ctx.fillStyle = C.bg2; ctx.beginPath(); ctx.roundRect(12, y, 472, 62, 10); ctx.fill();
      U.text(ctx, title, 24, y + 22, C.ink, 16.5); U.text(ctx, note, 24 + (k ? 74 : 60), y + 22, C.mute, 13.5); U.text(ctx, value, 24, y + 46, k ? (left ? C.yellow : C.bad) : C.good, 16.5);
    }
    shown.forEach((r, k) => {
      const x = X + k * step, y = VIEW + 12, tall = Math.min(46, 4 + r.n * 4.2), now = r === S.log[S.log.length - 1];
      ctx.fillStyle = r.best ? C.good : C.good + (now ? 'b0' : '66'); ctx.beginPath(); ctx.roundRect(x, y + 54 - tall, 12, tall, 3); ctx.fill();
      for (let q = 0; q < Math.min(3, r.lines.length); q++) { const cy = y + 70 + 46 - q * 15; if (r.lines[q]) { ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.roundRect(x, cy - 6, 12, 12, 3); ctx.fill(); } else { ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x + 1, cy - 5, 10, 10, 3); ctx.stroke(); ctx.lineWidth = 1; } }
    });
    if (!shown.length) { U.text(ctx, 'a bar for each throw', X, VIEW + 48, C.dim, 14); U.text(ctx, 'a mark for each new line', X, VIEW + 118, C.dim, 14); }
    for (const b of BUTTONS) {
      const on = b.k === 'write' ? S.batch < MORE.length : left === 0, hot = S.hover === b.k && on; ctx.fillStyle = on ? (hot ? C.yellow : C.bg2) : C.bg; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = on ? C.yellow : C.line; ctx.stroke(); ctx.lineWidth = 1;
      const rows = b.k === 'write' ? (on ? ['Write three', 'more lines'] : ['The writer has', 'gone to bed']) : ['Light the same', 'ones again']; rows.forEach((row, k) => U.text(ctx, row, b.x + b.w / 2, b.y + 27 + k * 20, on ? (hot ? C.bg : C.yellow) : C.dim, 15.5, 'center'));
    }
  }

  // ---------------------------------------------------------------- running it
  const REST = { eye: [0, 1.62, 3.15], at: [0, 0.72, -5.5] };
  const homeOf = (j) => [((j * 0.618) % 1 - 0.5) * 46, 8 + U.hash(j, 42) * 5.5, -48 - U.hash(j, 43) * 8];
  function lightRest(S, from) { S.lamps = S.lamps.filter((l) => l.rise > 0 && !l.known); const n = S.pool.length - from; const seats = SPOTS.slice(0, n); seats.forEach(([x, z], k) => S.lamps.push({ x, z, rise: 0, show: 0, flash: 0, known: from < S.heard, home: homeOf(S.lamps.length + 1), wait: k * 0.12 })); while (S.lamps.length > MANY) S.lamps.shift(); }
  function writeMore(S) { if (S.batch >= MORE.length) return; const from = S.pool.length, rest = S.lamps.filter((l) => !(l.rise > 0)).length; S.pool.push(...MORE[S.batch++]); if (S.next === from || rest === 0) { S.next = from; lightRest(S, from); } else MORE[0].forEach((_, k) => { const [x, z] = SPOTS[(k * 3 + 1) % 9]; S.lamps.push({ x: x + 0.9, z: z - 0.9, rise: 0, show: 0, flash: 0, known: false, home: homeOf(20 + S.pool.length + k), wait: k * 0.12 }); }); while (S.lamps.length > MANY) S.lamps.splice(S.lamps.findIndex((l) => l.rise > 0), 1); }
  function relight(S) { if (S.heard < S.pool.length) return; S.next = 0; S.lamps = S.lamps.filter((l) => l.rise > 0).slice(-6); SPOTS.forEach(([x, z], k) => S.lamps.push({ x, z, rise: 0, show: 0, flash: 0, known: true, home: homeOf(k + 60), wait: k * 0.12 })); }

  function touchAt(S, kind, p) {
    const [x, , z] = placeOf(p), big = kind === 'sink' ? 1.5 : clamp(p.vx / 11, 0.35, 1.2);
    if (kind !== 'skip') { S.rings[S.ringAt++ % RINGS] = [x, z, S.t]; S.splash.push({ x, z, t: 0, n: kind === 'sink' ? 22 : 14, big: kind === 'sink' ? 1.3 : big, seed: S.ringAt, aim: kind === 'sink' ? 0 : p.aim }); }
  }
  function wake(S, p) {
    const [x, y, z] = placeOf(p); if (y > 1.1) return;
    for (const l of S.lamps) {
      if (l.rise > 0 || l.show < 0.5 || Math.hypot(l.x - x, l.z - z) > REACH) continue;
      l.rise = 0.01; l.flash = 1; S.rings[S.ringAt++ % RINGS] = [l.x, l.z, S.t];
      const line = S.pool[S.next % S.pool.length], known = S.next < S.heard; S.tell = { line, known, left: known ? 2.2 : 4.2, t: 0 }; p.lines.push(!known); S.next++; S.heard = Math.max(S.heard, S.next); if (S.heard === STORY.length && !known) p.told = true;
    }
  }
  function toss(S) { S.fly = Object.assign(release(lerp(SLOW, FAST, S.pull), S.tilt, S.aim), { lines: [], told: false }); S.phase = 'fly'; S.trail = []; S.trailAge = 0; S.clock = 0; S.said.left = Math.min(S.said.left, 0.2); }
  function judge(S) {
    const p = S.fly, before = S.log[S.log.length - 1]?.n ?? -1, best = S.log.reduce((m, r) => Math.max(m, r.n), 0), r = { n: p.hops.length, tilt: Math.round(p.tilt), lines: p.lines, best: p.hops.length > best, before, lit: p.lines.some((v) => v), known: p.lines.some((v) => !v), told: p.told }; S.log.push(r);
    if (S.watch) { const k = HERON.findIndex((h, j) => !S.used.has(j) && h.when(r)); if (k >= 0) { S.used.add(k); S.next2 = HERON[k].line; } }
    // the bot keeps the tilt that worked and looks around it, less far each time
    const b = S.bot; if (r.n > b.best || (r.n === b.best && S.random() < 0.4)) { b.best = r.n; b.tilt = p.tilt; } b.tries++; const spread = Math.max(4.5, 22 / (1 + b.tries * 0.55)); b.want = clamp(b.tilt + (S.random() - 0.5) * 2 * spread - (b.tries < 4 ? 7 : 0), 5, 42); b.pick = null;
  }
  function botAim(S, dt) {
    const b = S.bot; if (!b.pick) { const open = S.lamps.filter((l) => !(l.rise > 0) && l.show > 0.4).sort((p, q) => q.z - p.z)[0]; b.pick = open ? { aim: Math.atan2(open.x, START - open.z), pull: clamp(0.30 + -open.z * 0.045, 0.45, 1) } : { aim: (S.random() - 0.5) * 0.3, pull: 1 }; b.hold = 0; }
    b.hold += dt; S.aim = toward(S.aim, b.pick.aim, 5, dt); S.pull = b.pick.pull * ease(b.hold / 0.8);
    if (b.hold > (b.tries ? 0.9 : 1.6) && Math.abs(S.tilt - b.want) < 2.2 + b.hold * 0.4) toss(S);
  }
  function yourAim(S, I, dt) {
    const m = I.mouse, held = I.keys.has('Space');
    if (I.keys.has('ArrowLeft') || I.keys.has('KeyA')) S.aim = clamp(S.aim - dt * 0.35, -0.42, 0.42); if (I.keys.has('ArrowRight') || I.keys.has('KeyD')) S.aim = clamp(S.aim + dt * 0.35, -0.42, 0.42);
    if (m.clicked && m.y < VIEW) S.grab = { x: m.x, y: m.y, aim: S.aim, t: 0 };
    if (S.grab) { S.grab.t += dt; const dx = m.x - S.grab.x, dy = m.y - S.grab.y; S.aim = clamp(-dx / 420, -0.42, 0.42); S.pull = clamp(Math.max(0, dy) / 95, 0, 1); if (!m.down) { S.grab = null; if (S.pull > 0.08) toss(S); else { S.aim = clamp(Math.atan2(m.x - W / 2, 620), -0.42, 0.42); S.pull = 0.75; toss(S); } } }
    else if (held) { S.charge += dt; S.pull = clamp(S.charge / 1.1, 0, 1); } else if (S.charge > 0) { S.charge = 0; toss(S); } else S.pull = toward(S.pull, 0, 9, dt);
  }

  define('loops-and-arcs', {
    h: H, fidelity: 'playable',
    modelNote: 'The skips come from a small physics model: while the stone touches the lake, the water pushes on the part that is under, along the face of the stone, and drags a little. The numbers for the stone are ordinary ones, a round stone of 100 grams and 11 centimeters. The model leaves out spin, wind and waves, so the same throw gives the same skips. In autoplay, a bot keeps the tilt that worked best so far and looks around it. The story and the heron are made up.',
    play: { controls: 'drag back, let go to throw', tap: 'Tap' },
    hint: 'Pull the stone back, aim, and let go while it is tilted the way you want: the tilt sways as you hold it. Every throw gives you an idea for the next one, and that is the loop. A stone that passes close to a lantern wakes it, and it tells its line once, and that is the arc. When the lines run out you can light the same ones again, or have more written, and see how long that lasts. Keys: left and right aim, hold Space and let go to throw.',
    params: [{ k: 'watch', label: 'The heron comments on your throws', type: 'bool', v: true }],
    init(P) {
      const S = { t: 0, dt: 0, random: U.rng(21), phase: 'aim', clock: 0, tilt: 3, sway: 0, aim: 0, pull: 0, charge: 0, grab: null, fly: null, trail: [], trailAge: 9, splash: [], rings: [], ringAt: 0, lamps: [], pool: [...STORY], heard: 0, next: 0, batch: 0, log: [], used: new Set(), tell: { left: 0, t: 0 }, said: { left: 0, line: '' }, next2: null, watch: P.watch, night: 0, look: 0, lift: 0, hover: null, mine: false, over: 0, cam: { eye: [...REST.eye], at: [...REST.at] }, bot: { best: -1, tilt: 38, want: 38, tries: 0, pick: null, hold: 0 } };
      SPOTS.forEach(([x, z], k) => S.lamps.push({ x, z, rise: 0, show: 1, flash: 0, known: false, home: homeOf(k + 1), wait: 0 }));
      return S;
    },
    update(S, dt, P, I) {
      S.dt = dt; S.t += dt; S.clock += dt; S.watch = P.watch;
      if (S.mine === I.auto) { const fresh = this.init(P), t = S.t, cam = S.cam; Object.assign(S, fresh, { t, cam, mine: !I.auto }); if (S.mine && I.mouse.clicked && I.mouse.y < VIEW) S.grab = null; }
      if (S.mine) {
        I.pinned = true; const m = I.mouse, b = m.inside ? BUTTONS.find((q) => m.x > q.x && m.x < q.x + q.w && m.y > q.y && m.y < q.y + q.h) : null; S.hover = b?.k ?? null;
        if (m.clicked && b) { if (b.k === 'write') writeMore(S); else relight(S); }
      }
      S.sway += dt; if (S.phase === 'aim') S.tilt = swayAt(S.sway);
      if (S.phase === 'aim') { if (S.mine) yourAim(S, I, dt); else botAim(S, dt); }
      else if (S.phase === 'fly') {
        const p = S.fly, slow = Math.min(dt, 1 / 30); fly(p, slow, (kind, q) => touchAt(S, kind, q)); if (!p.sunk) wake(S, p);
        const at = placeOf(p); S.trail.push([at[0], Math.max(0.02, at[1]), at[2], p.lines.length > 0]); if (S.trail.length > 230) S.trail.shift();
        if (p.done) { judge(S); S.phase = 'end'; S.clock = 0; }
      } else if (S.phase === 'end') { S.trailAge += dt; if (S.clock > (S.fly.lines.length ? 1.5 : 0.8) || (S.mine && I.mouse.clicked && S.clock > 0.25)) { S.phase = 'aim'; S.clock = 0; S.sway = 0; S.pull = 0; S.charge = 0; } }
      if (S.phase === 'aim') S.trailAge += dt;
      if (S.next2 && S.phase === 'aim' && S.tell.left <= 0) { S.said = { line: S.next2, left: 3.6 }; S.next2 = null; }
      S.lift = toward(S.lift, S.phase === 'aim' ? 1 : 0, 7, dt);

      if (!S.mine && S.phase === 'aim' && S.heard === S.pool.length && S.next >= S.pool.length && S.clock < dt * 1.5) { S.over++; if (S.over === 3) relight(S); if (S.over > 3) writeMore(S); }
      for (const l of S.lamps) { l.wait -= dt; if (l.wait <= 0) l.show = toward(l.show, 1, 6, dt); l.flash = toward(l.flash, 0, 2.2, dt); if (l.rise > 0) l.rise += dt; }
      S.splash = S.splash.filter((f) => (f.t += dt) < 0.9); S.tell.left -= dt; S.tell.t += dt; S.said.left -= dt; S.look = toward(S.look, S.phase === 'aim' ? 1 : 0, 3, dt);
      S.night = toward(S.night, clamp(S.heard / STORY.length, 0, 1) * 0.95, 0.8, dt);

      // the camera runs after the stone and comes back to the hand
      const p = S.fly, far = p && S.phase !== 'aim', at = far ? placeOf(p) : null, rate = far ? 4.2 : 3.6;
      const eye = far ? [at[0] * 0.9 + 2.0, 1.15, Math.min(3.15, at[2] + 3.3)] : [0, REST.eye[1], REST.eye[2]], look = far ? [at[0] - 0.35, 0.34, at[2] - 2.0] : [Math.sin(S.aim) * 3, REST.at[1], REST.at[2]];
      for (let k = 0; k < 3; k++) { S.cam.eye[k] = toward(S.cam.eye[k], eye[k], rate, dt); S.cam.at[k] = toward(S.cam.at[k], look[k], rate * 1.15, dt); }
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
      render(ctx, S); overlay(ctx, S);
      const n = S.log.length, best = S.log.reduce((m, r) => Math.max(m, r.n), 0), left = S.pool.length - S.heard, since = n - 1 - S.log.findLastIndex((r) => r.lines.some((v) => v));
      const text = !n ? 'Throw a stone. The water shows you how it went, and you throw the next one knowing more.' : left ? `${left} line${left === 1 ? ' has' : 's have'} not been told yet, and each is new only once. A throw never runs out: change the tilt a little and see.` : S.lamps.some((l) => l.known && !(l.rise > 0)) ? 'The same lanterns again: you know every line. The stones still have something to teach.' : `The lines ran out${since > 0 ? ` ${since} throw${since === 1 ? '' : 's'} ago` : ''}. The stones did not: ${best} skips is your best, and the next throw can beat it.`;
      U.captions = [{ color: left ? C.yellow : C.good, caption: text }];
    },
  });
})();
