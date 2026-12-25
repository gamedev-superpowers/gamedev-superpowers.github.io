// needs: glow
// Narrative pacing: a storm in a bottle, and a child who listens. You draw how wild the sea gets, the ship sails along
// your line, and the story is told in between. Too much storm dulls the storm and blows the words away. Too little, and
// the listener falls asleep.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT, NOISE } = Glow;
  const W = U.W, VIEW = 424, PANEL = 178, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the story and the listener
  const TALE = ['Captain Plum was scared of water.', 'So the ship was named The Bathtub.', 'There was a crew of one, and a hen.', 'The hen had seen this storm before.', '“Tie yourself to something,” she said.', '“I chose you,” said Captain Plum.', 'They never did untie that knot.'];
  const LONG = 34, SPAN = 3.1, N = 137, LOUD = 0.5, HOLD = 3; // seconds of voyage, of one line; storm above LOUD drowns words; HOLD at full storm sinks the ship
  const STARTS = [1.2, 5.0, 8.8, 15.6, 19.4, 26.6, 30.4];
  const curve = (f) => Array.from({ length: N }, (_, k) => clamp(f(k / (N - 1) * LONG), 0, 1));
  const bump = (t, at, wide) => Math.exp(-(((t - at) / wide) ** 2));
  const SHAPES = {
    storm: curve((t) => 0.86 + 0.05 * Math.sin(t * 1.3) + 0.03 * Math.sin(t * 3.1)),
    calm: curve((t) => 0.1 + 0.03 * Math.sin(t * 0.9)),
    waves: curve((t) => 0.12 + 0.56 * bump(t, 13.6, 1.35) + 0.88 * bump(t, 24.6, 1.45) + 0.02 * Math.sin(t * 2)),
  };

  // ---------------------------------------------------------------- bottle and sea, the same numbers here and in the shaders
  const R = 1.55, LEVEL = -0.42;
  const radius = (x) => (x < -3.05 ? R * Math.sqrt(Math.max(0, 1 - ((-3.05 - x) / 0.27) ** 2)) : x < 1.7 ? R : lerp(R, 0.5, ease((x - 1.7) / 1.1)));
  const amp = (s) => 0.03 + 0.62 * s ** 1.35;
  const sea = (x, z, t, s) => LEVEL + amp(s) * (0.52 * Math.sin(1.25 * x + 0.3 * z + 2.0 * t) + 0.27 * Math.sin(2.3 * x - 0.8 * z + 2.9 * t + 1) + 0.2 * Math.sin(1.1 * x + 1.9 * z + 2.3 * t + 2) + 0.1 * Math.sin(4.1 * x + 1.3 * z + 4.1 * t));
  const SEA = `uniform float uTime, uStorm, uFlash;
    float radius(float x) { return x < -3.05 ? ${R} * sqrt(max(0.0, 1.0 - pow((-3.05 - x) / 0.27, 2.0))) : mix(${R}, 0.5, smoothstep(1.7, 2.8, x)); }
    float sea(vec2 p) { float a = 0.03 + 0.62 * pow(uStorm, 1.35), t = uTime; return ${LEVEL} + a * (0.52 * sin(1.25 * p.x + 0.3 * p.y + 2.0 * t) + 0.27 * sin(2.3 * p.x - 0.8 * p.y + 2.9 * t + 1.0) + 0.2 * sin(1.1 * p.x + 1.9 * p.y + 2.3 * t + 2.0) + 0.1 * sin(4.1 * p.x + 1.3 * p.y + 4.1 * t)); }`;
  const SURFACE_VERT = `${SEA} varying vec3 vSpot; void main() { float r = radius(position.x) * 0.985, y = sea(vec2(position.x, position.z * r)); for (int k = 0; k < 3; k++) y = sea(vec2(position.x, position.z * sqrt(max(0.0, r * r - y * y)))); vSpot = vec3(position.x, y, position.z * sqrt(max(0.0, r * r - y * y))); gl_Position = projectionMatrix * modelViewMatrix * vec4(vSpot, 1.0); }`;
  const SURFACE_FRAG = `${NOISE} ${SEA} varying vec3 vSpot; uniform vec3 uLamp;
    void main() {
      vec2 p = vSpot.xz; float e = 0.03, fine = 0.05 + 0.11 * uStorm; vec2 q = p * vec2(5.0, 7.0) + vec2(uTime * 1.7, uTime * 0.4);
      float ripple = fbm(q); vec2 slope = vec2(sea(p + vec2(e, 0.0)) - sea(p - vec2(e, 0.0)), sea(p + vec2(0.0, e)) - sea(p - vec2(0.0, e))) / (2.0 * e) + fine * vec2(fbm(q + vec2(0.3, 0.0)) - ripple, fbm(q + vec2(0.0, 0.3)) - ripple) * 8.0;
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), eye = normalize(cameraPosition - vSpot), way = reflect(-eye, n);
      float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, eye), 0.0), 4.0), a = 0.03 + 0.62 * pow(uStorm, 1.35), crest = (vSpot.y - (${LEVEL})) / a;
      vec3 deep = mix(vec3(0.010, 0.085, 0.13), vec3(0.008, 0.045, 0.065), uStorm), glow = mix(vec3(0.03, 0.30, 0.36), vec3(0.022, 0.17, 0.17), uStorm), sky = mix(mix(vec3(0.10, 0.17, 0.36), vec3(0.42, 0.55, 0.85), smoothstep(0.1, 0.9, way.y)), vec3(0.10, 0.125, 0.17), uStorm) + uFlash * vec3(0.9, 1.0, 1.4);
      vec3 c = mix(deep, glow, smoothstep(-0.2, 0.75, crest) * (0.35 + 0.65 * uStorm) + 0.18); c = mix(c, sky, clamp(f * 0.9 + 0.05, 0.0, 1.0));
      vec3 moon = normalize(vec3(-0.55, 0.62, -0.75)); c += vec3(1.5, 1.4, 1.1) * pow(max(dot(way, moon), 0.0), 140.0) * 3.0 * (1.0 - uStorm);
      vec3 lamp = uLamp - vSpot; c += vec3(2.4, 1.15, 0.35) * pow(max(dot(way, normalize(lamp)), 0.0), 26.0) / (1.0 + dot(lamp, lamp) * 0.9);
      float foam = smoothstep(0.52, 0.95, crest + 0.55 * (fbm(p * vec2(3.0, 5.0) + vec2(uTime * 2.2, 0.0)) - 0.42)) * smoothstep(0.22, 0.62, uStorm); foam *= 0.55 + 0.7 * noise(p * 21.0 + vec2(uTime * 3.0, 0.0));
      float edge = smoothstep(0.93, 1.0, abs(vSpot.z) / sqrt(max(0.01, pow(radius(p.x), 2.0) - vSpot.y * vSpot.y))); c = mix(c, vec3(0.62, 0.80, 0.86) * (0.6 + uFlash), clamp(foam + edge * 0.35, 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`;
  const LATHE_VERT = 'varying vec3 vSpot, vOut; varying vec4 vClip; void main() { vSpot = position; vOut = normal; vClip = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vClip; }';
  // The water behind the front glass.
  const SKIN_FRAG = `${NOISE} ${SEA} varying vec3 vSpot, vOut;
    void main() {
      float top = sea(vSpot.xz), d = top - vSpot.y; if (d < 0.0) discard;
      float ray = fbm(vec2(vSpot.x * 2.4 + vSpot.y * 0.8 + uTime * 0.25, uTime * 0.18)), murk = fbm(vSpot.xy * vec2(1.5, 2.2) + vec2(uTime * (0.3 + uStorm), 0.0));
      vec3 c = mix(mix(vec3(0.04, 0.34, 0.42), vec3(0.018, 0.115, 0.14), uStorm), mix(vec3(0.004, 0.035, 0.075), vec3(0.002, 0.009, 0.016), uStorm), 1.0 - exp(-d * 1.9)); c *= 0.75 + 0.5 * murk; c += vec3(0.05, 0.22, 0.26) * smoothstep(0.5, 0.8, ray) * exp(-d * 1.6) * (1.0 - uStorm * 0.7) + uFlash * vec3(0.10, 0.22, 0.30) * exp(-d * 1.2);
      vec2 cell = vSpot.xy * 7.0 + vec2(uTime * 2.0, -uTime * 0.7), at = fract(cell) - 0.5; c += vec3(0.4, 0.65, 0.7) * step(0.93, hash(floor(cell))) * smoothstep(0.10, 0.04, abs(length(at) - 0.13)) * exp(-d * 2.2) * smoothstep(0.35, 0.8, uStorm);
      c = mix(c, vec3(0.75, 0.90, 0.95), smoothstep(0.045 + 0.09 * uStorm * noise(vSpot.xz * 9.0 + uTime * 2.0), 0.0, d) * (0.45 + 0.4 * uStorm)); gl_FragColor = vec4(c, 1.0);
    }`;
  // The far wall of the bottle: the room bent by the glass, and the weather in front of it.
  const BACK_FRAG = `${NOISE} ${SEA} uniform sampler2D uRoom; varying vec3 vSpot, vOut; varying vec4 vClip;
    void main() {
      vec2 at = vClip.xy / vClip.w * 0.5 + 0.5; vec2 bend = vec2(vOut.x * 0.05, 0.0) + vec2(0.0, -0.05 * vSpot.y * abs(vSpot.y) / 2.4); vec3 room = texture2D(uRoom, clamp(at + bend, 0.002, 0.998)).rgb * vec3(0.80, 0.92, 0.95) * (0.92 - 0.35 * uStorm);
      vec2 p = vec2(vSpot.x, vSpot.y); float drift = uTime * (0.05 + 0.5 * uStorm); vec2 q = vec2(p.x * 0.75 + drift, p.y * 1.5 - uTime * 0.03); float a = fbm(q), b = fbm(q * 2.3 + a * 1.8 + vec2(drift, 0.0));
      float full = smoothstep(0.62 - 0.72 * uStorm, 1.0 - 0.62 * uStorm, a * 0.6 + b * 0.4 + 0.16 * p.y); vec3 cloud = mix(vec3(0.42, 0.50, 0.70), vec3(0.026, 0.032, 0.052), uStorm) * (0.3 + 1.5 * b * b * 1.6) + uFlash * vec3(1.6, 1.8, 2.6) * smoothstep(0.35, 0.75, b);
      vec2 m = p - vec2(-2.05, 0.72); float moon = smoothstep(0.215, 0.195, length(m)); room = mix(room, vec3(1.7, 1.55, 1.15) * (0.86 + 0.2 * noise(m * 13.0)), moon) + vec3(0.55, 0.50, 0.36) * exp(-length(m) * 3.6) * (1.0 - uStorm);
      vec2 cell = p * 6.5; float star = hash(floor(cell)); room += vec3(1.0, 0.95, 0.8) * step(0.93, star) * smoothstep(0.13, 0.02, length(fract(cell) - 0.5)) * (0.5 + 0.5 * sin(uTime * 2.0 + star * 90.0)) * step(-0.2, p.y) * (1.0 - uStorm);
      gl_FragColor = vec4(mix(room, cloud, clamp(full, 0.0, 1.0) * (0.35 + 0.63 * uStorm)), 1.0);
    }`;
  const GLASS_FRAG = `${NOISE} uniform float uTime, uFlash; varying vec3 vSpot, vOut;
    void main() {
      vec3 n = normalize(vOut), eye = normalize(cameraPosition - vSpot); float f = pow(1.0 - abs(dot(n, eye)), 3.0); vec3 way = reflect(-eye, n);
      float pane = smoothstep(0.30, 0.34, way.y) * smoothstep(0.86, 0.82, way.y) * smoothstep(-0.62, -0.58, way.x) * smoothstep(-0.10, -0.14, way.x); pane *= smoothstep(0.012, 0.03, abs(way.x + 0.36)) * smoothstep(0.012, 0.03, abs(way.y - 0.58));
      float lamp = pow(max(dot(way, normalize(vec3(0.75, 0.55, 0.5))), 0.0), 60.0), line = smoothstep(0.035, 0.0, abs(n.y - 0.80 - 0.01 * sin(vSpot.x * 2.0))) * smoothstep(-3.1, -2.2, vSpot.x) * smoothstep(2.0, 1.2, vSpot.x);
      vec3 c = vec3(0.45, 0.72, 0.75) * f * 0.75 + vec3(0.65, 0.78, 1.0) * pane * 0.09 + vec3(1.6, 1.0, 0.5) * lamp * 0.8 + vec3(0.8, 0.9, 1.0) * line * 0.26 + uFlash * vec3(0.4, 0.5, 0.7) * f; gl_FragColor = vec4(c, f * 0.35);
    }`;

  // ---------------------------------------------------------------- shapes
  const P = Object.fromEntries(Object.entries({ skin: '#b5805c', skin2: '#9c684a', hair: '#2b1a17', white: '#fff8ee', dark: '#1c1016', lip: '#7a3b30', wood: '#8a5630', wood2: '#5f3820', red: '#c33b35', gold: '#f0b53c', sail: '#f6e6c6', stripe: '#d9523f', rope: '#c9a878', plum: '#7d4aa8', hen: '#fffaf0', cork: '#c99a63', cork2: '#a97945', night: '#2c3f7a', star: '#f2cf7a', pajama: '#e8a13f' }).map(([k, v]) => [k, light(v)]));
  function lathe(scale, from = -3.32, to = 3.5) {
    const rings = 84, n = 72, p = [], q = [], id = [], xs = Array.from({ length: rings }, (_, k) => { const u = k / (rings - 1); return u < 0.14 ? from + (1 - Math.cos(u / 0.14 * Math.PI / 2)) * 0.29 : lerp(from + 0.29, to, (u - 0.14) / 0.86); });
    for (const x of xs) { const r = radius(x) * scale + (x > 3.32 ? 0.07 * scale : 0), e = 0.012, slope = (radius(Math.min(x + e, 3.3)) - radius(Math.max(x - e, -3.32))) / (2 * e), l = Math.hypot(1, slope); for (let k = 0; k <= n; k++) { const a = k / n * TAU; p.push(x, Math.sin(a) * r, Math.cos(a) * r); q.push(-slope / l, Math.sin(a) / l, Math.cos(a) / l); } }
    for (let j = 0; j + 1 < rings; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, b = a + n + 1; id.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(q), 3)); g.setIndex(id); return g;
  }
  function boat() {
    const s = new Glow.Solid(), n = 14, at = (k) => { const u = k / n * 2 - 1, w = 0.255 * Math.max(0.02, 1 - Math.abs(u) ** (u > 0 ? 2.2 : 5)) ** 0.7; return { x: u * 0.74 + (u > 0 ? u * u * 0.1 : 0), w, top: 0.20 + (u > 0 ? 0.15 * u ** 3 : 0.15 * u * u), low: -0.20 + 0.16 * Math.abs(u) ** 3 }; };
    for (let k = 0; k < n; k++) for (const z of [1, -1]) { const a = at(k), b = at(k + 1); s.middle = [a.x, 0.1, 0]; const row = (q) => [[a.low, 0.12], [0.0, 0.78], [0.10, 0.94], [a.top, 1]][q], rowB = (q) => [[b.low, 0.12], [0.0, 0.78], [0.10, 0.94], [b.top, 1]][q];
      for (let q = 0; q < 3; q++) s.face([[a.x, row(q)[0], z * a.w * row(q)[1]], [b.x, rowB(q)[0], z * b.w * rowB(q)[1]], [b.x, rowB(q + 1)[0], z * b.w * rowB(q + 1)[1]], [a.x, row(q + 1)[0], z * a.w * row(q + 1)[1]]], [P.wood2, P.red, P.wood][q]);
      s.middle = [a.x, -9, 0]; s.face([[a.x, a.top - 0.07, 0], [b.x, b.top - 0.07, 0], [b.x, b.top - 0.07, z * b.w * 0.95], [a.x, a.top - 0.07, z * a.w * 0.95]], P.rope); s.middle = [a.x, a.top - 0.2, 0]; s.face([[a.x, a.top, z * a.w * 1.05], [b.x, b.top, z * b.w * 1.05], [b.x, b.top + 0.025, z * b.w * 0.9], [a.x, a.top + 0.025, z * a.w * 0.9]], P.gold); }
    s.middle = [0, 0, 0]; s.box(-0.55, 0.36, 0, 0.34, 0.24, 0.36, P.wood, { bevel: 0.02 }).box(-0.55, 0.50, 0, 0.42, 0.045, 0.44, P.red, { bevel: 0.012 });
    for (const x of [-0.64, -0.5]) for (const z of [0.185, -0.185]) s.box(x, 0.37, z, 0.07, 0.09, 0.02, P.gold, { bevel: 0.004, glow: 2.2 });
    s.box(-0.02, 0.72, 0, 0.042, 1.25, 0.042, P.wood2, { bevel: 0.01 }).box(0.44, 0.60, 0, 0.034, 0.92, 0.034, P.wood2, { bevel: 0.01 }).box(0.92, 0.42, 0, 0.36, 0.03, 0.03, P.wood2, { bevel: 0.008 });
    s.box(-0.02, 1.36, 0, 0.13, 0.08, 0.13, P.wood, { bevel: 0.02 });
    return s.build();
  }
  // Sails bulge toward the bow and shake in the wind.
  function canvas() {
    const s = new Glow.Solid(), sheet = (x, low, high, wide, belly) => { const at = (i, j) => { const u = i / 8, v = j / 6, w = wide * (1 - v * 0.22) / 2; return [x + belly * Math.sin(u * Math.PI) ** 0.7 * Math.sin((v * 0.86 + 0.07) * Math.PI) ** 0.7, lerp(low, high, v), (u * 2 - 1) * w]; }; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { s.middle = [x - 3, (low + high) / 2, 0]; s.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], i === 2 || i === 5 ? P.stripe : P.sail); } s.middle = [0, 0, 0]; s.box(x, high + 0.01, 0, 0.03, 0.03, wide * 0.82, P.wood2, { bevel: 0.006 }).box(x, low - 0.01, 0, 0.03, 0.03, wide * 1.04, P.wood2, { bevel: 0.006 }); };
    sheet(0.01, 0.46, 0.88, 0.86, 0.19); sheet(0.01, 0.94, 1.26, 0.64, 0.15); sheet(0.465, 0.48, 0.92, 0.66, 0.16);
    return s.build();
  }
  function crew() {
    const s = new Glow.Solid(); s.turned([[0, 0], [0.055, 0.01], [0.075, 0.06], [0.06, 0.13], [0, 0.15]], 12, P.plum, { x: -0.22, z: 0.1 }); s.turned([[0, 0.13], [0.04, 0.14], [0.048, 0.18], [0.03, 0.22], [0, 0.225]], 10, light('#ffd6ae'), { x: -0.22, z: 0.1 }); s.box(-0.22, 0.222, 0.1, 0.13, 0.02, 0.13, P.night, { bevel: 0.006 }).box(-0.22, 0.25, 0.1, 0.075, 0.05, 0.075, P.night, { bevel: 0.01 });
    s.turned([[0, 0], [0.04, 0.012], [0.048, 0.04], [0.025, 0.075], [0, 0.08]], 10, P.hen, { x: 0.2, z: 0.1 }); s.box(0.225, 0.095, 0.1, 0.038, 0.05, 0.032, P.hen, { bevel: 0.01 }).box(0.252, 0.095, 0.1, 0.022, 0.014, 0.014, P.gold, { bevel: 0.003 }).box(0.222, 0.128, 0.1, 0.024, 0.022, 0.01, P.red, { bevel: 0.003 }).box(0.15, 0.065, 0.1, 0.03, 0.05, 0.02, P.hen, { bevel: 0.006 });
    s.box(0, 0.07, 0.115, 0.36, 0.01, 0.01, P.rope, { bevel: 0.002 }); return s.build();
  }
  function ball(s, x, y, z, r, tint, squash = 1, n = 14) {
    const m = Math.ceil(n * 0.6), at = (i, j) => { const a = -Math.PI / 2 + i / m * Math.PI, b = j / n * TAU; return [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)]; };
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) for (const three of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) for (const v of three) { const [a, b, c] = at(...v), l = Math.hypot(a, b / squash, c); s.push([x + a * r, y + b * r * squash, z + c * r], [a / l, b / squash / l, c / l], tint, 0); }
  }

  // ---------------------------------------------------------------- stage
  const LENS = 27.5, EYE = [0.3, 3.0, 12.4], LOOK = [0.3, 0.70, 0], HEAD = [0.1, 1.98, -3.5];
  let stage;
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ levels: 6, shadows: false, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.5); return pow(c, vec3(1.06)) * (1.0 - dot(q, q) * 0.8); }' });
    if (!view) return (stage = null);
    const room = new T.Scene(), scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 0.5, 60); camera.position.set(...EYE); camera.lookAt(...LOOK); camera.updateMatrixWorld();
    const time = { value: 0 }, storm = { value: 0 }, flash = { value: 0 }, lampAt = { value: new T.Vector3() }, all = { uTime: time, uStorm: storm, uFlash: flash };
    const picture = new T.WebGLRenderTarget(960, 636, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, samples: 4 });
    const clay = (g, o = {}) => { const mesh = new T.Mesh(g.build ? g.build() : g, Glow.clay({ grain: 0.06, scale: 7, rim: [0.05, 0.05, 0.09], ...o })); mesh.frustumCulled = false; return mesh; };

    // the room: a dark bedroom with a lamp and paper stars, out of focus
    room.add(Glow.cover(`void main() { vec2 p = vec2((vAt.x - 0.5) * ${(W / VIEW).toFixed(3)}, vAt.y); vec3 c = mix(vec3(0.060, 0.034, 0.075), vec3(0.018, 0.018, 0.055), vAt.y) + vec3(0.30, 0.115, 0.04) * exp(-length((p - vec2(0.80, 0.50)) * vec2(1.0, 0.8)) * 2.5);
      for (int k = 0; k < 9; k++) { float f = float(k); vec2 q = p - vec2(-0.74 + f * 0.19, 0.90 - 0.10 * sin(f * 0.8 + 0.5)); float r = length(q); c += mix(vec3(1.0, 0.55, 0.20), vec3(0.95, 0.35, 0.45), mod(f, 3.0) * 0.5) * (smoothstep(0.030, 0.024, r) * 0.42 + exp(-r * 22.0) * 0.12); } gl_FragColor = vec4(c, 1.0); }`));
    const warm = new T.PointLight(0xffc08a, 88, 0, 2), cool = new T.PointLight(0x6fb8ff, 9, 0, 2), sky = new T.HemisphereLight(0x8a90c8, 0x4a2a30, 0.8); warm.position.set(6.4, 3.4, 2.4); cool.position.set(-0.6, 0.4, -0.9); room.add(warm, cool, sky);
    const child = new T.Group(); child.position.set(...HEAD); room.add(child);
    const face = new Glow.Solid(); ball(face, 0, 0, 0, 1.75, P.skin, 0.94, 40); for (const x of [-1, 1]) ball(face, x * 1.72, -0.12, -0.1, 0.36, P.skin2, 1.2); ball(face, 0, -0.36, 1.72, 0.21, P.skin, 0.8);
    child.add(clay(face, { grain: 0.03, rough: 0.65, rim: [0.10, 0.06, 0.05], color: 'for (int k = 0; k < 2; k++) { vec3 q = vOwn - vec3(k == 0 ? -0.98 : 0.98, -0.52, 1.28); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.17, 0.12), 0.42 * exp(-dot(q, q) * 5.0)); }' }));
    const curls = new Glow.Solid(), random = U.rng(4); for (let k = 0; k < 120; k++) { const a = random() * TAU, up = random() ** 0.8, r = 1.75, y = lerp(0.55, 1, up) * 1.62, w = Math.sqrt(Math.max(0, r * r - y * y)) * 1.02, front = Math.sin(a) > 0.35; if (front && y < 1.18) continue; ball(curls, Math.cos(a) * w, y * 0.93 + random() * 0.12, Math.sin(a) * w, 0.24 + random() * 0.18, P.hair, 1, 9); } for (let k = 0; k < 40; k++) { const side = k % 2 ? 1 : -1, y = 1.1 - random() * 1.5; ball(curls, side * (1.62 + random() * 0.22), y, -0.35 - random() * 0.7, 0.26 + random() * 0.15, P.hair, 1, 9); } child.add(clay(curls, { grain: 0.5, scale: 12, rough: 0.5, rim: [0.11, 0.07, 0.10] }));
    const bulb = new Glow.Solid(); ball(bulb, 0, 0, 0, 0.44, P.white, 1.08, 30); const gaze = { value: new T.Vector2() }, wide = { value: 1 };
    const eyes = [-1, 1].map((x) => { const g = new T.Group(), white = clay(bulb, { grain: 0, rough: 0.12, rim: [0.02, 0.02, 0.03], uniforms: { uGaze: gaze, uWide: wide }, color: `vec2 q = vOwn.xy - uGaze; float r = length(q); if (vOwn.z > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.26, 0.10, 0.03), vec3(0.09, 0.03, 0.012), smoothstep(0.13, 0.23, r)), smoothstep(0.245, 0.23, r)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.004), smoothstep(0.13 * uWide + 0.012, 0.13 * uWide, r)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(2.6), smoothstep(0.062, 0.05, length(q - vec2(-0.08, 0.10))) + 0.6 * smoothstep(0.035, 0.028, length(q - vec2(0.09, -0.08)))); }` });
      const lid = new Glow.Solid(), rings = Array.from({ length: 7 }, (_, k) => { const a = k / 6 * Math.PI / 2; return [Math.cos(a) * 0.475, Math.sin(a) * 0.51]; }); lid.turned(rings, 26, P.skin2); const shell = clay(lid, { grain: 0.02, rough: 0.6, side: T.DoubleSide, rim: [0.05, 0.03, 0.03] }), under = clay(lid, { grain: 0.02, rough: 0.6, side: T.DoubleSide, rim: [0.05, 0.03, 0.03] }); g.add(white, shell, under); g.position.set(x * 0.66, 0.16, 1.32); g.rotation.y = x * 0.2; child.add(g); return { g, shell, under }; });
    const browShape = new Glow.Solid(); for (let k = 0; k <= 8; k++) { const u = k / 4 - 1; ball(browShape, u * 0.36, -0.07 * u * u, 0, 0.085 * (1 - 0.3 * u * u), P.hair, 1, 8); } const brows = [-1, 1].map((x) => { const b = clay(browShape, { grain: 0.3 }); b.position.set(x * 0.68, 0.85, 1.5); child.add(b); return b; });
    const gape = new Glow.Solid(); ball(gape, 0, 0, 0, 1, P.dark, 1, 24); const mouth = clay(gape, { grain: 0, rough: 0.4 }), rim = new Glow.Solid(); ball(rim, 0, 0, 0, 1, P.lip, 1, 24); const lips = clay(rim, { grain: 0 }); child.add(lips, mouth);

    // the bottle on a blanket
    const behind = Glow.cover('uniform sampler2D uRoom; void main() { gl_FragColor = vec4(texture2D(uRoom, vAt).rgb, 1.0); }', { uRoom: { value: picture.texture } }); scene.add(behind);
    const flat = new T.PlaneGeometry(26, 12, 120, 50); flat.rotateX(-Math.PI / 2); { const p = flat.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); p.setY(k, -1.66 + 0.34 * U.noise1(x * 0.5 + z * 0.22, 5) * U.vnoise(x * 0.3, z * 0.5, 2) + 0.24 * (U.vnoise(x * 0.75 + z * 0.3, z * 0.9, 7) - 0.5) * Math.min(1, Math.abs(z) * 0.5 + Math.max(0, Math.abs(x) - 3)) - Math.max(0, -z - 2) * 0.5); } flat.computeVertexNormals(); flat.setAttribute('color', new T.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); flat.setAttribute('glow', new T.BufferAttribute(new Float32Array(p.count), 1)); }
    scene.add(clay(flat, { grain: 0.5, scale: 16, rim: [0.02, 0.02, 0.05], color: `vec2 cell = floor(vSpot.xz / 1.5), at = fract(vSpot.xz / 1.5) - 0.5; float pick = hash2(cell); vec3 cloth = pick < 0.33 ? vec3(0.055, 0.075, 0.24) : pick < 0.66 ? vec3(0.30, 0.055, 0.075) : vec3(0.08, 0.16, 0.22); float a = atan(at.y, at.x), star = smoothstep(0.012, 0.0, length(at) - 0.22 - 0.07 * cos(a * 5.0 + pick * 6.0)); cloth = mix(cloth, vec3(0.62, 0.42, 0.14), star * step(0.4, fract(pick * 7.0))); cloth *= 0.6 + 0.4 * smoothstep(0.5, 0.46, max(abs(at.x), abs(at.y))); diffuseColor.rgb = cloth * (1.0 - 0.75 * exp(-pow(vSpot.z * 0.75, 2.0)) * smoothstep(4.3, 3.0, abs(vSpot.x)));` }));
    const near = new T.PointLight(0xffa45a, 46, 0, 2), fill = new T.HemisphereLight(0x9aa6e0, 0x3a2430, 1.0), key = new T.DirectionalLight(0xbfd4ff, 1.2), bolt = new T.PointLight(0xcfe0ff, 0, 0, 2), lantern = new T.PointLight(0xffb04a, 1.1, 3.4, 2); near.position.set(6.2, 3.4, 4.4); key.position.set(-4, 6, 6); bolt.position.set(0, 1.2, 0.3); scene.add(near, fill, key, bolt, lantern);
    const shell = lathe(1), inner = lathe(0.984), tube = (fragmentShader, side, more = {}) => new T.ShaderMaterial({ vertexShader: LATHE_VERT, fragmentShader, uniforms: { ...all, uRoom: { value: picture.texture } }, side, ...more }), add = (g, m, order) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); return mesh; };
    add(shell, tube(BACK_FRAG, T.BackSide), -5); add(inner, tube(SKIN_FRAG, T.FrontSide), 2);
    const water = new T.PlaneGeometry(6.8, 2, 200, 44); water.rotateX(-Math.PI / 2); water.translate(0.12, 0, 0); add(water, new T.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG, uniforms: { ...all, uLamp: lampAt }, side: T.DoubleSide }), 1);
    add(shell, tube(GLASS_FRAG, T.FrontSide, { transparent: true, premultipliedAlpha: true, depthWrite: false }), 14);
    const cork = new Glow.Solid(); cork.tube([[3.2, 0, 0, 0.45, 0.45], [3.5, 0, 0, 0.47, 0.47], [3.98, 0, 0, 0.53, 0.53], [4.02, 0, 0, 0.47, 0.47], [4.021, 0, 0, 0.01, 0.01]], 22, () => P.cork); scene.add(clay(cork, { grain: 0.8, scale: 15 }));
    // fingers that hold the bottle from behind
    const hand = new Glow.Solid(); for (const side of [-1, 1]) for (let k = 0; k < 4; k++) { const x = side < 0 ? -2.62 + k * 0.33 : 0.95 + k * 0.33, r = 0.155 - (k === (side < 0 ? 0 : 3) ? 0.025 : 0), reach = [0.62, 0.86, 0.9, 0.74][side < 0 ? k : 3 - k]; for (let j = 0; j <= 11; j++) { const a = Math.PI * 0.80 - j / 11 * reach; ball(hand, x + side * -0.02 * j, Math.sin(a) * (R + 0.13), Math.cos(a) * (R + 0.13), r * (j === 11 ? 0.94 : 1), P.skin, 1, 10); } } scene.add(clay(hand, { grain: 0.03, rough: 0.65, rim: [0.10, 0.06, 0.05] }));
    const ship = new T.Group(), sails = clay(canvas(), { grain: 0.1, side: T.DoubleSide, rim: [0.06, 0.06, 0.08], uniforms: { uTime: time, uStorm: storm }, vertex: 'transformed.x += (0.012 + 0.05 * uStorm) * sin(uTime * (5.0 + 9.0 * uStorm) + position.y * 7.0 + position.z * 5.0) * smoothstep(0.0, 0.12, position.x - (position.x > 0.4 ? 0.465 : 0.01));' }), people = clay(crew(), { grain: 0.04 }), flagShape = new Glow.Solid(); for (let k = 0; k < 8; k++) { flagShape.middle = [0, 1.45, -9]; flagShape.face([[-0.02 - k * 0.045, 1.40, 0], [-0.02 - (k + 1) * 0.045, 1.40, 0], [-0.02 - (k + 1) * 0.045, 1.53 - k * 0.004, 0], [-0.02 - k * 0.045, 1.53 - k * 0.004, 0]], k % 2 ? P.gold : P.stripe); } const flag = clay(flagShape, { side: T.DoubleSide, uniforms: { uTime: time }, vertex: 'transformed.z += 0.06 * sin(uTime * 11.0 + position.x * 16.0) * smoothstep(0.0, 0.3, -position.x);' });
    people.position.y = 0.17; ship.add(clay(boat(), { grain: 0.12, scale: 14 }), sails, people, flag); ship.scale.setScalar(1.12); scene.add(ship);
    const dots = Glow.sprites(620), strokes = Glow.lines(60, W, VIEW); scene.add(dots, strokes);
    return (stage = { view, room, scene, camera, picture, time, storm, flash, lampAt, child, eyes, brows, mouth, lips, gaze, wide, cool, warm, bolt, lantern, ship, people, dots, strokes });
  }

  // ---------------------------------------------------------------- the voyage
  const drawn = (S, t) => { const k = clamp(t / LONG, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(k)); return lerp(S.line[i], S.line[i + 1], k - i); };
  function sail(S) { Object.assign(S, { at: 0, tired: 0, bored: 0, felt: 0, best: 0, trace: [], fate: TALE.map(() => null), loud: 0, now: -1, words: 0, end: 0, over: 0, wreck: 0, sunk: false, say: null }); }
  // How a line of storm feels. The dull feeling grows while it is loud and wears off while it is quiet.
  function feel(S, x, dt) {
    S.tired = clamp(S.tired + (x > 0.45 ? x / 7 : -(1 - x) / 6) * dt, 0, 1);
    const told = S.now >= 0 && S.fate[S.now] !== 'lost'; S.bored = clamp(S.bored + (x < 0.3 ? (told ? 0.045 : 0.11) : -0.9 * x) * dt, 0, 1);
    S.felt = x * (1 - 0.82 * S.tired); S.best = Math.max(S.best, S.felt);
  }
  function verdict(S) {
    const heard = S.fate.filter((f) => f === 'heard').length;
    if (S.bored > 0.8 && S.best < 0.4) return { mood: 'asleep', say: 'Zzz', heard };
    if (heard < 5) return { mood: 'lost', say: heard < 2 ? 'Was there a story?' : 'Wait. What hen?', heard };
    if (S.best < 0.55) return { mood: 'flat', say: 'That was nice, I think.', heard };
    return { mood: 'happy', say: 'Again! Again!', heard };
  }
  function step(S, dt) {
    if (S.end > 0) { S.end += dt; S.sea = toward(S.sea, 0.06, 1.6, dt); if (S.end > (S.mine ? 6 : 4.4)) { if (!S.mine) nextShape(S); sail(S); } return; }
    const x = drawn(S, S.at); S.sea = toward(S.sea, x, 5, dt);
    if (S.sunk) { S.wreck += dt; if (S.wreck > 3.4) { S.sunk = false; S.wreck = 0; S.over = -4; if (S.restart) { const mine = S.at; sail(S); S.lost = mine; S.note = 3.2; } } return; }
    S.at += dt; S.over = x > 0.95 ? S.over + dt : Math.max(Math.min(0, S.over + dt), S.over - dt * 2); if (S.over > HOLD) { S.sunk = true; S.wreck = 0; S.over = 0; }
    const now = S.starts.findIndex((s) => S.at >= s && S.at < s + SPAN); if (now !== S.now) { if (S.now >= 0) S.fate[S.now] ||= 'heard'; S.now = now; S.loud = 0; S.words = 0; }
    if (now >= 0) { S.words += dt; if (x > LOUD) S.loud += dt; if (S.loud > 0.55) S.fate[now] = 'lost'; }
    feel(S, x, dt); const k = Math.floor(S.at / LONG * (N - 1)); for (let j = S.trace.length; j <= k; j++) S.trace.push(S.felt);
    if (S.at >= LONG) { if (S.now >= 0) S.fate[S.now] ||= 'heard'; S.now = -1; S.end = 0.01; S.result = verdict(S); }
  }
  const PLAN = ['storm', 'waves', 'calm'];
  function nextShape(S) { S.act = (S.act + 1) % PLAN.length; S.goal = SHAPES[PLAN[S.act]]; S.pen = 0; }

  // ---------------------------------------------------------------- the picture
  const room1 = (s, S) => { // the child's face
    const t = S.t, end = S.end > 0.4 ? S.result.mood : null, numb = S.tired * clamp(S.sea * 1.6, 0, 1), scare = end ? 0 : clamp(S.felt * 1.25, 0, 1), told = S.now >= 0 && S.fate[S.now] !== 'lost' && !end, f = S.face;
    const sleepy = end === 'asleep' ? 1 : end ? 0 : clamp((S.bored - 0.35) * 1.5, 0, 0.9), dt = S.dt, blink = (t % 3.3) < 0.13 || (t % 7.1) < 0.12 ? 1 : 0, yawn = !end && S.bored > 0.5 ? Math.max(0, Math.sin(t * 0.8)) ** 6 : 0;
    f.open = toward(f.open, end === 'happy' ? 0.92 : end === 'lost' ? 0.72 : lerp(lerp(0.78, 1.15, scare), 0.46, Math.max(numb * 0.95, sleepy)) - (end === 'asleep' ? 0.6 : 0) - yawn * 0.4, 8, dt); f.brow = toward(f.brow, end === 'happy' ? 0.8 : end === 'lost' ? 0.3 : scare * 1.1 - numb * 0.5 - sleepy * 0.4 + (told ? 0.25 : 0), 7, dt); f.skew = toward(f.skew, end === 'lost' ? 1 : 0, 6, dt); f.gape = toward(f.gape, end === 'happy' ? 0.75 : yawn > 0.02 ? yawn : scare > 0.45 ? (scare - 0.35) * 0.9 : 0.0, 9, dt); f.grin = toward(f.grin, end === 'happy' ? 1 : told && scare < 0.4 ? 0.7 : numb > 0.4 || end === 'lost' ? -0.3 : 0.15, 6, dt);
    f.x = toward(f.x, clamp(s.ship.position.x * 0.07 + Math.sin(t * 0.6) * 0.03 * (1 - scare), -0.12, 0.12), 5, dt); f.y = toward(f.y, end ? 0.02 : -0.15 + s.ship.position.y * 0.09, 9, dt); f.lean = toward(f.lean, end === 'asleep' ? 0.28 : sleepy * 0.12, 2, dt);
    s.child.position.set(HEAD[0] + Math.sin(t * 34) * 0.02 * scare, HEAD[1] - f.lean * 1.0 - sleepy * 0.12 + Math.sin(t * 1.4) * 0.025 + (end === 'happy' ? Math.abs(Math.sin(t * 7)) * 0.16 : 0) - scare * 0.12, HEAD[2]); s.child.rotation.set(0.08 + f.lean * 0.4, s.ship.position.x * 0.02, f.lean + Math.sin(t * 0.7) * 0.02 + f.skew * 0.1);
    s.gaze.value.set(f.x, f.y); s.wide.value = lerp(1, 0.62, scare) + 0.25 * numb; const open = blink && !end && scare < 0.6 ? 0 : clamp(f.open, 0, 1.15);
    for (const e of s.eyes) { e.shell.rotation.x = lerp(1.5, -0.80, open); e.under.rotation.x = Math.PI + lerp(0.0, 0.85 - 0.35 * Math.max(0, f.grin), open); e.g.scale.setScalar(1 + 0.07 * scare); }
    s.brows.forEach((b, k) => { b.position.y = 0.80 + f.brow * 0.17 + (k ? f.skew * 0.14 : -f.skew * 0.1); b.rotation.z = (k ? -1 : 1) * (0.10 + 0.22 * scare - numb * 0.05); });
    const g = Math.max(0, f.gape), w = lerp(0.36, 0.30, g) + f.grin * 0.08, h = 0.035 + g * 0.36; s.mouth.position.set(0, -0.88 - g * 0.12, 1.44); s.mouth.scale.set(w, h, 0.12); s.lips.position.set(0, -0.88 - g * 0.12, 1.41); s.lips.scale.set(w + 0.055, h + 0.06, 0.12); s.lips.visible = true;
    s.cool.intensity = 7 + 5 * (1 - S.sea) + S.flash * 90; s.warm.intensity = 95 - 25 * S.sea;
  };
  function render(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.tide, x = S.boat.x; s.time.value = t; s.storm.value = S.sea; s.flash.value = S.flash;
    const down = S.sunk ? ease(clamp(S.wreck / 1.4, 0, 1)) * (1 - ease(clamp((S.wreck - 2.2) / 1.1, 0, 1))) : 0; s.ship.position.set(x, S.boat.y - down * 0.8, 0.12); s.ship.visible = down < 0.93; s.ship.rotation.set(S.boat.roll + down * 0.9, 0.1 + 0.08 * Math.sin(t * 0.5), S.boat.pitch - down * 0.5, 'YZX'); s.people.position.y = 0.17 + S.sea * 0.05 * Math.abs(Math.sin(t * 9));
    s.lampAt.value.set(x - 0.1, S.boat.y + 0.55, 0.3); s.lantern.position.copy(s.lampAt.value); s.lantern.intensity = 1.0 + 0.2 * Math.sin(t * 13) * S.sea; s.bolt.intensity = S.flash * 26;
    room1(s, S); s.view.r.setClearColor(0, 1); const r = s.view.r; r.toneMapping = T.NoToneMapping; r.setRenderTarget(s.picture); r.render(s.room, s.camera); r.setRenderTarget(null);
    s.dots.begin(); s.strokes.begin(); const wild = S.sea;
    const rain = Math.floor(230 * clamp((wild - 0.3) * 1.6, 0, 1)); for (let k = 0; k < rain; k++) { const u = (S.t * (1.5 + U.hash(k, 1)) + U.hash(k, 2)) % 1, px = -3 + U.hash(k, 3) * 5.4 - u * 0.7, pz = (U.hash(k, 4) - 0.5) * 1.9, top = Math.sqrt(Math.max(0, radius(px) ** 2 - pz * pz)) * 0.94, py = lerp(top, LEVEL - 0.2, u); if (px > -3.1 && py < top && top > 0.2) s.dots.put(px, py, pz, 0.11, [0.62, 0.74, 0.9], 0.42 * wild + S.flash * 0.5, DOT.square, { tall: 0.055, turn: 1.25 }); }
    for (const b of S.spray) { const u = b.t / b.long; s.dots.put(b.x, b.y, b.z, 0.035 + u * 0.09, [0.72, 0.86, 0.92], (1 - u) * 0.7, DOT.puff, { solid: 0.5, turn: b.turn }); }
    s.dots.put(x - 0.09 - 0.02, S.boat.y + 0.62 - down * 1.3, 0.28, 0.42, [1.5, 0.75, 0.22], 0.34, DOT.glow);
    if (S.boltAge < 0.22) for (let k = 0; k + 1 < S.bolt.length; k++) { const [a, b, w] = [S.bolt[k], S.bolt[k + 1], S.bolt[k].w]; if (!b.start) s.strokes.put([a.x, a.y, a.z], [b.x, b.y, b.z], w, [3.4, 3.8, 5.4], clamp(1.4 - S.boltAge * 6, 0, 1) * (0.55 + 0.45 * Math.sin(S.t * 90))); }
    s.dots.end(); s.strokes.end();
    const jolt = wild * wild * 0.018 * (0.3 + S.felt) + S.flash * 0.012; s.camera.position.set(EYE[0] + Math.sin(S.t * 47) * jolt + Math.sin(S.t * 0.24) * 0.10, EYE[1] + Math.cos(S.t * 41) * jolt, EYE[2]);
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.34, expose: 1.02, time: S.t });
  }

  // ---------------------------------------------------------------- words, line and bars
  const X0 = 16, X1 = W - 16, TOP = VIEW + 34, BASE = VIEW + 134, BARS = VIEW + 142, TALL = 26;
  const px = (t) => lerp(X0, X1, t / LONG), py = (v) => lerp(BASE, TOP, v);
  function speak(ctx, S) {
    const line = S.note > 0 ? 'The ship sank, and the story starts over.' : S.sunk ? (S.restart ? 'The ship went down.' : 'The sea took them, and gave them back.') : S.now >= 0 ? TALE[S.now] : null; if (!line) return;
    const told = S.sunk || S.note > 0, age = told ? 9 : S.words, fly = told ? 0 : S.loud; ctx.font = U.font(24, 600); const wide = ctx.measureText(line).width; let x = W / 2 - wide / 2; const y = VIEW - 24;
    ctx.fillStyle = C.bg; ctx.globalAlpha = 0.62 * (1 - clamp(fly * 1.3, 0, 1)) * clamp(age * 5, 0, 1); ctx.beginPath(); ctx.roundRect(x - 18, y - 30, wide + 36, 44, 22); ctx.fill(); ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    [...line].forEach((letter, k) => {
      const w = ctx.measureText(letter).width, in1 = clamp(age * 26 - k, 0, 1), go = Math.max(0, fly - 0.12 - U.hash(k, S.now) * 0.42), a = in1 * clamp(1 - go * 0.75, 0, 1);
      if (a > 0.01 && letter !== ' ') { ctx.save(); ctx.translate(x + w / 2 - go * go * (190 + 160 * U.hash(k, 2)), y - go * (20 + 80 * U.hash(k, 3)) + Math.sin(go * 9 + k) * 12 * Math.min(1, go)); ctx.rotate(-go * (1 + 3 * U.hash(k, 4))); ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.fillText(letter, -w / 2, 0); ctx.restore(); } x += w;
    }); ctx.globalAlpha = 1;
  }
  function bubble(ctx, S) {
    if (S.end < 0.5) return; const pop = Math.min(1, (S.end - 0.5) * 6), text = S.result.say; ctx.font = U.font(24, 700); const w = ctx.measureText(text).width + 36, x = clamp(478 - w / 2, 8, W - w - 10), y = 34;
    ctx.save(); ctx.translate(400, 110); ctx.scale(pop, pop); ctx.translate(-400, -110); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect(x, y, w, 48, 24); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 40, y + 44); ctx.lineTo(x + 20, y + 68); ctx.lineTo(x + 66, y + 46); ctx.fill(); ctx.fillStyle = C.bg; ctx.textAlign = 'center'; ctx.fillText(text, x + w / 2, y + 33); ctx.restore();
  }
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1);
    const heard = S.fate.filter((f) => f === 'heard').length, past = S.fate.filter(Boolean).length; U.circle(ctx, 22, VIEW + 17, 5, C.info); U.text(ctx, 'The storm you draw', 33, VIEW + 22, C.ink, 14.5); U.circle(ctx, 190, VIEW + 17, 5, C.yellow); U.text(ctx, 'How much of it is felt', 201, VIEW + 22, C.yellow, 14.5);
    U.text(ctx, `Lines heard: ${heard} of ${TALE.length}`, X1, VIEW + 22, past && heard < past ? C.bad : C.good, 15.5, 'right');
    ctx.save(); ctx.beginPath(); ctx.roundRect(X0 - 4, TOP - 4, X1 - X0 + 8, BASE - TOP + 8, 8); ctx.fillStyle = C.bg2; ctx.fill(); ctx.clip();
    ctx.fillStyle = C.rule; ctx.fillRect(X0, py(LOUD), X1 - X0, 1); U.text(ctx, 'words drown above this', X0 + 4, py(LOUD) - 5, C.mute, 12.5);
    const g = ctx.createLinearGradient(0, TOP, 0, BASE); g.addColorStop(0, C.accent); g.addColorStop(0.45, C.violet); g.addColorStop(1, C.info); const path = () => { ctx.beginPath(); S.line.forEach((v, k) => ctx.lineTo(px(k / (N - 1) * LONG), py(v))); };
    path(); ctx.lineTo(X1, BASE + 4); ctx.lineTo(X0, BASE + 4); ctx.closePath(); ctx.globalAlpha = 0.26; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1; path(); ctx.strokeStyle = g; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
    if (S.trace.length > 1) { ctx.beginPath(); S.trace.forEach((v, k) => ctx.lineTo(px(k / (N - 1) * LONG), py(v))); ctx.strokeStyle = C.yellow; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.lineWidth = 1; ctx.restore(); if (S.end <= 0) { const x = px(S.at); ctx.fillStyle = C.ink; ctx.fillRect(x - 1, TOP - 4, 2, BARS + TALL - TOP + 4); U.circle(ctx, x, py(S.felt), 5, C.yellow); }
    S.starts.forEach((s, k) => { const x = px(s), w = px(SPAN) - px(0), f = S.fate[k], on = S.now === k, hot = S.grab?.bar === k || S.hover === k; ctx.beginPath(); ctx.roundRect(x, BARS, w, TALL, 7); ctx.fillStyle = f === 'heard' ? C.good : f === 'lost' ? C.bg2 : on ? C.ink : hot ? C.line : C.grid; ctx.fill(); if (f === 'lost' || hot) { ctx.strokeStyle = f === 'lost' ? C.bad : C.ink; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1; } U.text(ctx, f === 'lost' ? 'lost' : `line ${k + 1}`, x + w / 2, BARS + 18, f === 'lost' ? C.bad : f === 'heard' || on ? C.bg : C.ink, 13.5, 'center'); });
    if (S.hand) { const [hx, hy] = S.hand; ctx.save(); ctx.translate(hx, hy); ctx.fillStyle = C.ink; ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(5.5, 17); ctx.lineTo(9, 25); ctx.lineTo(13, 23); ctx.lineTo(9.5, 15.5); ctx.lineTo(16, 15); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.lineWidth = 1; }
  }
  function caption(S) {
    if (S.end > 0) { const { mood, heard } = S.result; return mood === 'happy' ? [C.good, `Loud, then quiet: the biggest wave was felt at ${Math.round(S.best * 100)}%, and ${heard} of ${TALE.length} lines were heard.`] : mood === 'asleep' ? [C.bad, `Every line could be heard, and nothing ever happened. The strongest moment reached ${Math.round(S.best * 100)}%.`] : mood === 'lost' ? [C.bad, `${TALE.length - heard} of ${TALE.length} lines were blown away. Move them to a quiet stretch, or make one for them.`] : [C.yellow, 'All the words, and hardly a wave. Give the story one moment that stands above the rest.']; }
    if (S.sunk) return S.restart ? [C.bad, 'The ship sinks and everything so far is thrown away. Would you want to try that again?'] : [C.good, 'The ship sinks, and the story has something to say about it, so the voyage goes on.'];
    if (S.now >= 0 && S.fate[S.now] === 'lost') return [C.bad, 'The storm is louder than the words. That line is gone.'];
    if (S.tired > 0.6 && S.sea > 0.5) return [C.bad, `The sea is as wild as it was, and only ${Math.round(S.felt * 100)}% of it is felt. A storm that never stops turns into noise.`];
    if (S.bored > 0.55) return [C.yellow, 'Nothing has happened for a while. Look at those eyes.'];
    if (S.felt > 0.5) return [C.good, 'After a quiet stretch, a wave counts in full.'];
    return [C.info, 'Quiet water. This is where words are heard, and where the next storm gets its strength.'];
  }

  define('narrative-pacing-and-framing', {
    h: H, fidelity: 'playable',
    modelNote: 'A teaching model of the listener. In it a storm dulls after about seven seconds and the feeling comes back in about six, and nobody measured those numbers. The idea behind them is measured often: constant action tires players, and long quiet bores them. In a game, test with your own players.',
    play: { controls: 'draw the storm with your finger', tap: 'Tap' },
    hint: 'Draw the line to say how wild the sea gets, and watch the ship and the child. The yellow line shows how much of the storm is really felt: it sinks when the storm goes on and comes back after a rest. The bars are the lines of the story. Drag them to where they can be heard. Hold the line at the very top for three seconds and the ship goes down: the switch below decides what the story does then.',
    params: [{ k: 'restart', label: 'A shipwreck starts the story over', type: 'bool', v: false }],
    init() { const S = { t: 0, tide: 0, dt: 0, line: [...SHAPES.storm], goal: null, pen: 0, act: 0, starts: [...STARTS], sea: 0.8, flash: 0, boltAge: 9, bolt: [], nextBolt: 0.6, spray: [], boat: { x: -0.35, y: 0, pitch: 0, roll: 0 }, face: { open: 0.8, brow: 0, gape: 0, grin: 0, x: 0, y: 0, lean: 0, skew: 0 }, mine: false, grab: null, hover: -1, hand: null, note: 0, restart: false, random: U.rng(9) }; sail(S); return S; },
    update(S, dt, P, I) {
      S.dt = dt; S.t += dt; S.restart = P.restart; S.note -= dt; const m = I.mouse;
      if (S.mine === I.auto) { S.mine = !I.auto; S.grab = null; S.hand = null; S.hover = -1; S.goal = null; if (!S.mine) { S.act = 0; S.goal = SHAPES.storm; S.pen = 0; S.starts = [...STARTS]; } }
      if (S.mine) {
        I.pinned = true; const over = m.inside && m.y > BARS - 3 ? S.starts.findIndex((s) => m.x > px(s) - 4 && m.x < px(s + SPAN) + 4) : -1; S.hover = over;
        if (m.clicked && over >= 0) S.grab = { bar: over, off: m.x - px(S.starts[over]) }; else if (m.clicked && m.y > VIEW + 24) S.grab = { pen: true, x: m.x, y: m.y };
        if (!m.down && !m.clicked) S.grab = null;
        if (S.grab?.pen) { const g = S.grab, a = Math.round(clamp((g.x - X0) / (X1 - X0), 0, 1) * (N - 1)), b = Math.round(clamp((m.x - X0) / (X1 - X0), 0, 1) * (N - 1)), v = (y) => clamp((BASE - y) / (BASE - TOP), 0, 1), n = Math.abs(b - a); for (let k = 0; k <= n; k++) { const i = a + Math.sign(b - a) * k, y = v(lerp(g.y, m.y, n ? k / n : 1)); for (let j = -2; j <= 2; j++) if (S.line[i + j] != null) S.line[i + j] = lerp(S.line[i + j], y, j ? 0.35 : 1); } g.x = m.x; g.y = m.y; }
        else if (S.grab) { const k = S.grab.bar, lo = k ? S.starts[k - 1] + SPAN + 0.1 : 0, hi = k < 6 ? S.starts[k + 1] - SPAN - 0.1 : LONG - SPAN; S.starts[k] = clamp((m.x - S.grab.off - X0) / (X1 - X0) * LONG, lo, hi); }
      } else if (S.goal) { const was = Math.floor(S.pen * (N - 1)); S.pen = Math.min(1, S.pen + dt / 1.7); const is = Math.floor(S.pen * (N - 1)); for (let k = was; k <= is; k++) S.line[k] = S.goal[k]; S.hand = [px(S.pen * LONG), py(S.goal[is])]; if (S.pen >= 1) { S.goal = null; S.hand = null; } }
      step(S, S.goal ? dt * 0.25 : dt);

      // the boat rides the water it is on
      S.tide += dt * (0.55 + 0.75 * S.sea); const b = S.boat, t = S.tide; b.x = toward(b.x, -0.35 + Math.sin(S.t * 0.45) * 0.3 - S.sea * 0.15, 1.5, dt); const at = (x, z) => sea(x, z, t, S.sea), y = (at(b.x - 0.45, 0.1) + at(b.x, 0.1) + at(b.x + 0.5, 0.1)) / 3; const old = b.y; b.y = toward(b.y, y + 0.07, 14, dt); b.pitch = toward(b.pitch, Math.atan2(at(b.x + 0.55, 0.1) - at(b.x - 0.5, 0.1), 1.05) * 0.95, 10, dt); b.roll = toward(b.roll, Math.atan2(at(b.x, 0.5) - at(b.x, -0.3), 0.8) * -0.8 + Math.sin(S.t * 1.1) * 0.04, 8, dt);
      if (S.sea > 0.35 && (b.y - old) / dt < -0.25 && S.random() < S.sea * 0.8) for (let k = 0; k < 3; k++) S.spray.push({ x: b.x + 0.75, y: b.y + 0.02, z: (S.random() - 0.3) * 0.5, vx: (S.random() - 0.35) * 1.4, vy: 0.9 + S.random() * 1.5 * S.sea, vz: (S.random() - 0.5) * 0.8, t: 0, long: 0.5 + S.random() * 0.3, turn: S.random() * 6 });
      if (S.sea > 0.4 && S.random() < S.sea * 0.5) { const x = -3 + S.random() * 5, z = (S.random() - 0.5) * 1.6, yy = at(x, z); if (yy > LEVEL + amp(S.sea) * 0.45) S.spray.push({ x, y: yy, z, vx: -0.9, vy: 0.5, vz: 0, t: 0, long: 0.5, turn: S.random() * 6 }); }
      for (const p of S.spray) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 4.2 * dt; } S.spray = S.spray.filter((p) => p.t < p.long && Math.hypot(p.y, p.z) < R * 0.94).slice(-150);
      S.flash = toward(S.flash, 0, 7, dt); S.boltAge += dt; S.nextBolt -= dt;
      if (S.nextBolt < 0) { S.nextBolt = lerp(4, 0.9, S.sea) * (0.5 + S.random()); if (S.sea > 0.52) { S.boltAge = 0; S.flash = 0.75 + S.random() * 0.4; S.bolt = []; let x = -2.4 + S.random() * 4, yy = 1.36, z = -0.45; const walk = (x0, y0, w, low) => { let a = x0, c = y0; S.bolt.push({ x: a, y: c, z, w, start: true }); while (c > low) { a += (S.random() - 0.5) * 0.34; c -= 0.09 + S.random() * 0.13; S.bolt.push({ x: a, y: c, z, w }); if (w > 2 && S.random() < 0.14) S.fork = [a, c]; } }; walk(x, yy, 3, LEVEL + 0.1); if (S.fork) walk(...S.fork, 1.4, S.fork[1] - 0.6); S.fork = null; } }
    },
    draw(ctx, S) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); speak(ctx, S); bubble(ctx, S); panel(ctx, S); const [color, text] = caption(S); U.captions = [{ color, caption: text }]; },
  });
})();
