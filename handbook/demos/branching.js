// A branching story as a tree of pages at dusk. Every choice in a time cave needs two new pages, so nine choices fill
// the sky with paper and one reader sees ten sheets of it. Change the shape and the same pages fold into each other.
// The lights are readers. With memory on they keep the color of what they chose after their paths meet.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, H = 540, MAX_DEPTH = 12, WIDE = 128, ROOM = 1 << (MAX_DEPTH + 1);
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  const count = (n) => n.toLocaleString('en');
  const linear = (hex) => [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2);

  const SHAPES = ['Time cave', 'Gauntlet', 'Branch and bottleneck', 'Sorting hat'], TOUR = 'one after another';
  const LEARN = [
    'Time cave: no two paths meet, so every choice doubles the pages of the next step.',
    'Gauntlet: one road runs to the end. Side pages end the story or lead back to the road.',
    'Branch and bottleneck: paths split and meet again at pages everyone reads.',
    'Sorting hat: the first two choices pick one of four long stories.',
  ];
  const BOLD = linear('#ffb03a'), CALM = linear('#35e0c8'), BLANK = linear('#f4f0ff');

  // ---------------------------------------------------------------- the story: a page, a bold answer and a careful one
  const STORY = [
    { page: 'The king’s map ends at a river.', a: 'Cross the bridge', b: 'Find a ford' },
    { page: 'Riders on the road behind you.', a: 'Stand and wait', b: 'Hide in the reeds' },
    { page: 'Scouts ask who leads.', a: 'I do', b: 'You know this land' },
    { page: 'The scouts are on the far bank.', bold: 'The scouts follow you without a word.', calm: 'The scouts wait to see what you do.', a: 'March all night', b: 'Light no fires' },
    { page: 'A village with its gate shut.', a: 'Break the gate', b: 'Trade for bread' },
    { page: 'A child has seen the dragon.', a: 'Where?', b: 'How big?' },
    { page: 'The mountain door is open.', bold: 'The door has heard of you. It opens.', calm: 'The door is quiet. So are you.', a: 'Go in first', b: 'Send a lantern in' },
    { page: 'Bones, and a warm wind.', a: 'Run into it', b: 'Let it pass' },
    { page: 'One eye opens.', a: 'Draw the sword', b: 'Say good evening' },
    { page: '“And who are you?” asks the dragon.', bold: '“So you are the loud one,” says the dragon.', calm: '“You took your time,” says the dragon.', a: 'Ask for the gold', b: 'Ask for a story' },
    { page: 'The roof begins to fall.', a: 'Carry the gold', b: 'Carry the child' },
    { page: 'Daylight, and smoke.', a: 'Look back', b: 'Keep walking' },
    { page: 'They sing about this now.', bold: 'They sing about this. Loudly.', calm: 'They sing about this. Slowly, and well.' },
  ];

  // ---------------------------------------------------------------- shapes: where every page of the full tree goes
  // Page k leads to pages 2k and 2k + 1. In a shape where paths meet, several k share one place and one `page` number.
  const depthOf = (k) => 31 - Math.clz32(k);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const spin = (v, axis, angle) => { const c = Math.cos(angle), s = Math.sin(angle), d = (v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]) * (1 - c), x = cross(axis, v); return v.map((n, k) => n * c + x[k] * s + axis[k] * d); };
  const safe = (depth) => (U.hash(depth, 4, 9) > 0.5 ? 1 : 0); // the answer that stays on the gauntlet's road
  const deadly = (depth) => depth % 2 === 1;

  const plans = new Map();
  function plan(shape, deep) {
    const key = shape * 100 + deep;
    if (plans.has(key)) return plans.get(key);
    const size = 1 << (deep + 1), at = new Float32Array(ROOM * 4), dir = new Float32Array(ROOM * 4), page = new Int32Array(size), edge = new Int32Array(size), stop = new Uint8Array(size), meet = new Uint8Array(size), where = new Map(), ways = new Map(), first = new Map();
    const put = (k, p, d, sheet, thick, name, end) => {
      at.set([p[0], p[1], p[2], end === 2 ? -sheet : sheet], k * 4); dir.set([d[0], d[1], d[2], thick], k * 4);
      if (!where.has(name)) where.set(name, where.size);
      page[k] = where.get(name); stop[k] = end ? 1 : 0;
    };
    dir.set([0, 1, 0, shape ? 0.05 : 0.15], 0);
    if (shape === 0) {
      const side = new Map(), length = Array.from({ length: deep + 1 }, (_, d) => 0.80 ** d), tall = 3.35 / length.reduce((a, b) => a + b, 0);
      put(1, [0, 1.0, 0], [0, 1, 0], 0.16, 0.115, 1); side.set(1, [0, 0, 1]);
      for (let k = 2; k < size; k++) {
        const up = k >> 1, d = depthOf(k), from = [...dir.subarray(up * 4, up * 4 + 3)], axis = side.get(up), turn = (k & 1 ? 1 : -1) * (0.60 + 0.16 * U.hash(k, 1) - (d === 1 ? 0.08 : 0));
        let to = spin(from, axis, turn);
        to[1] += 0.10 + 0.05 * U.hash(k, 2); if (to[1] < -0.12) to[1] *= 0.3;
        to = unit(to);
        const step = tall * length[d - 1] * (0.88 + 0.35 * U.hash(k, 3)), p = [0, 1, 2].map((n) => at[up * 4 + n] + (to[n] * 0.75 + from[n] * 0.25) * step);
        put(k, p, to, 0.085 + 0.24 * 0.70 ** d + 0.02 * Math.max(0, 9 - deep), 0.115 * 0.70 ** d + 0.003, k);
        side.set(k, unit(spin(cross(to, cross(axis, to)), to, 1.35 + 0.5 * U.hash(k, 5))));
      }
    } else {
      const rise = 4.0 / deep, base = 0.72, y = (d) => base + d * rise, state = new Array(size), sheet = clamp(rise * 0.62, 0.23, 0.36);
      for (let k = 1; k < size; k++) {
        const d = depthOf(k), bit = k & 1, up = state[k >> 1];
        if (shape === 1) {
          const road = (n) => [Math.sin(n * 0.85) * 0.42, y(n), Math.cos(n * 0.85) * 0.3 - 0.3], s = d === 0 ? { on: true } : up.end ? up : up.on ? (bit === safe(d) ? { on: true } : { on: false, end: deadly(d) ? 2 : 0, d }) : { on: true };
          state[k] = s;
          const n = s.end ? s.d : d, hand = safe(n) ? -1 : 1, mid = road(n), p = s.on ? mid : [mid[0] + hand * (0.92 + 0.12 * U.hash(n, 6)), mid[1] - (s.end ? 0.10 : -0.05), mid[2] + 0.2];
          put(k, p, s.on ? [Math.cos(n * 0.85) * 0.35, 1, 0] : s.end ? [hand, -0.25, 0] : [hand * 0.2, 1, 0], sheet, s.on ? 0.03 : 0.018, s.on ? n : -n, s.end || (d === deep ? 1 : 0));
        } else if (shape === 2) {
          const m = d % 3, right = m ? (m === 1 ? bit : up + bit) : 0; state[k] = right;
          const out = m === 1 ? (right - 0.5) * 1.15 : m === 2 ? (right - 1) * 1.05 : 0, a = Math.floor(d / 3) * 0.55 - 0.45;
          put(k, [out * Math.cos(a), y(d), -out * Math.sin(a) - 0.2], [out * (m === 1 ? 0.35 : -0.25) * Math.cos(a), 1, 0], sheet * (m ? 1 : 1.25), 0.022, d * 8 + right, d === deep ? 1 : 0);
        } else {
          const hat = d === 0 ? 0 : d === 1 ? bit : d === 2 ? (up.hat * 2 + bit) : up.hat, fork = d > 2 && d % 2 === 1 ? bit : -1; state[k] = { hat };
          const x = d === 0 ? 0 : d === 1 ? (hat - 0.5) * 1.6 : (hat - 1.5) * (0.92 + 0.06 * (d - 2) / deep * 4) + (fork < 0 ? 0 : (fork - 0.5) * 0.50), z = d < 2 ? 0 : (hat % 2 ? -0.3 : 0.25);
          put(k, [x, y(d), z], [d === 1 ? (hat - 0.5) : d === 2 ? (hat - 1.5) * 0.3 : 0, 1, 0], sheet * (fork < 0 ? 1 : 0.86), d < 2 ? 0.045 : 0.02, d * 64 + hat * 4 + fork, d === deep ? 1 : 0);
        }
      }
    }
    for (let k = 1; k < size; k++) {
      if (depthOf(k) === deep) stop[k] = 1;
      const way = k === 1 ? 'root' : `${page[k >> 1]}:${page[k]}`;
      if (!ways.has(way)) ways.set(way, ways.size);
      edge[k] = ways.get(way);
      if (k > 1 && page[k >> 1] !== page[k]) { const parent = first.get(page[k]); if (parent === undefined) first.set(page[k], page[k >> 1]); else if (parent !== page[k >> 1]) meet[k] = 2; }
    }
    const same = new Float32Array(size), sheets = [], roads = [], seen = new Map(), used = new Set();
    for (let k = 1; k < size; k++) { if (!seen.has(page[k])) { seen.set(page[k], k); sheets.push(k); } same[k] = seen.get(page[k]); if (!used.has(edge[k])) { used.add(edge[k]); roads.push(k); } }
    const shared = new Set(); for (let k = 1; k < size; k++) if (meet[k]) shared.add(page[k]);
    for (let k = 1; k < size; k++) meet[k] = shared.has(page[k]) ? 1 : 0;
    const made = { shape, deep, size, at, dir, page, edge, stop, meet, same, sheets, roads, written: where.size, ways: ways.size, face: shape ? 0.82 : 0.12 };
    plans.set(key, made);
    return made;
  }

  // ---------------------------------------------------------------- shaders
  const NODES = `
    uniform sampler2D uAtA, uAtB, uDirA, uDirB, uHeat, uWarm, uSame;
    uniform float uMix, uDeep, uGrow, uTime, uFlip, uClose; uniform vec2 uFace; uniform vec3 uEye;
    ivec2 cell(float id) { int k = int(id + 0.5); return ivec2(k & 127, k >> 7); }
    float luck(float id) { return fract(id * 0.618034); }
    float same(float id, float m) { vec2 k = texelFetch(uSame, cell(id), 0).xy; return mix(luck(k.x), luck(k.y), m); }
    float part(float depth) { return smoothstep(0.0, 1.0, clamp(uMix * 1.7 - depth / uDeep * 0.7, 0.0, 1.0)); }
    vec3 sway(vec3 p) { return vec3(sin(uTime * 0.9 + p.y * 1.3 + p.x * 0.7), 0.0, cos(uTime * 0.7 + p.x * 1.1)) * 0.016 * p.y; }
    void node(float id, float depth, out vec4 p, out vec4 d, out float dead) {
      float m = part(depth); vec4 a = texelFetch(uAtA, cell(id), 0), b = texelFetch(uAtB, cell(id), 0);
      dead = mix(step(a.w, 0.0), step(b.w, 0.0), m);
      p = mix(vec4(a.xyz, abs(a.w)), vec4(b.xyz, abs(b.w)), m); d = mix(texelFetch(uDirA, cell(id), 0), texelFetch(uDirB, cell(id), 0), m);
      float fly = sin(m * 3.14159), turn = fly * (luck(id) - 0.5) * 2.6, c = cos(turn), s = sin(turn);
      p.xz = mat2(c, s, -s, c) * p.xz * (1.0 + fly * 0.35); p.xyz += sway(p.xyz);
    }
    vec4 place(vec3 p) { p.y *= uFlip; return projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
  const LIGHT = `
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 finish(vec3 c) { c = max(c, 0.0); c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; }
    // The sun went down behind the hills on the far side, so light comes from there and from the sky above.
    const vec3 SUN = vec3(-0.28, 0.02, -0.96);
    vec3 dusk(vec3 n) { float s = max(dot(n, SUN), 0.0), up = n.y * 0.5 + 0.5; return mix(vec3(0.040, 0.038, 0.090), vec3(0.110, 0.150, 0.330), up) + vec3(1.00, 0.36, 0.18) * s; }`;

  const BRANCH_VERT = `${NODES}
    attribute vec2 aNode; varying vec3 vNormal, vWorld; varying vec4 vWarm; varying vec2 vOn;
    void main() {
      vec4 p0, d0, p1, d1; float dead, depth = aNode.y;
      node(floor(aNode.x * 0.5 + 0.01), max(depth - 1.0, 0.0), p0, d0, dead); node(aNode.x, depth, p1, d1, dead);
      float grown = clamp(uGrow - depth, 0.0, 1.0), t = position.y * grown, h = distance(p0.xyz, p1.xyz) * 0.42;
      vec3 b = p0.xyz + normalize(d0.xyz + 1e-4) * h, c = p1.xyz - normalize(d1.xyz + 1e-4) * h; float s = 1.0 - t;
      vec3 p = s*s*s*p0.xyz + 3.0*s*s*t*b + 3.0*s*t*t*c + t*t*t*p1.xyz, along = normalize(3.0*s*s*(b - p0.xyz) + 6.0*s*t*(c - b) + 3.0*t*t*(p1.xyz - c) + 1e-5);
      vec3 view = normalize(uEye - p), across = normalize(cross(along, view)), front = cross(across, along);
      float flare = depth < 0.5 ? 1.0 + 1.6 * pow(1.0 - t, 5.0) : 1.0;
      float thin = max(smoothstep(uClose * 0.50, uClose * 0.82, distance(uEye, p)), step(0.8, texelFetch(uWarm, cell(aNode.x), 0).a));
      p += across * position.x * thin * mix(d0.w, d1.w, t) * flare * (grown < 1.0 ? 1.0 - 0.7 * position.y : 1.0) * step(0.001, grown);
      vNormal = normalize(across * position.x + front * sqrt(max(0.0, 1.0 - position.x * position.x)) * sign(dot(front, view)));
      vWarm = texelFetch(uWarm, cell(aNode.x), 0); vWorld = p; vOn = vec2(position.x, t * h * 2.4 + depth * 1.7); gl_Position = place(p);
    }`;
  const BRANCH_FRAG = `${LIGHT}
    uniform float uTime; varying vec3 vNormal, vWorld; varying vec4 vWarm; varying vec2 vOn;
    void main() {
      if (vWorld.y < 0.0) discard;
      vec3 bark = vec3(0.34, 0.25, 0.30) * (0.7 + 0.6 * noise(vec2(vWorld.x * 40.0 + vWorld.z * 40.0, vWorld.y * 9.0)));
      vec3 c = bark * dusk(normalize(vNormal)) + bark * vec3(0.9, 0.3, 0.16) * pow(1.0 - abs(vNormal.z), 3.0) * 0.5;
      float core = 1.0 - abs(vOn.x), vein = noise(vec2(vOn.x * 2.6 + 4.0, vOn.y * 5.0 - uTime * 1.6)), sap = pow(core, 1.6) * (0.25 + 1.5 * vein * vein) + 0.10;
      gl_FragColor = vec4(finish(c + vWarm.rgb * vWarm.rgb * vWarm.a * sap * 1.9), 1.0);
    }`;

  const PAGE_VERT = `${NODES}
    attribute vec2 aNode; varying vec3 vNormal, vWorld; varying vec4 vWarm; varying vec2 vUv; varying float vDead, vId;
    void main() {
      vec4 p, d; float id = aNode.x, depth = aNode.y; node(id, depth, p, d, vDead);
      float open = clamp((uGrow - depth - 0.75) * 3.0, 0.0, 1.0), face = mix(uFace.x, uFace.y, part(depth)), r = same(id, part(depth)), r2 = luck(r * 977.0 + 0.3), size = p.w * open * (1.0 + 0.5 * open * (1.0 - open));
      size *= smoothstep(uClose * 0.45, uClose * 0.8, distance(uEye, p.xyz));
      vec3 out3 = normalize(vec3(cos(r * 6.283), r2 * 1.6 - 0.5, sin(r * 6.283)) + d.xyz * 0.4), view = normalize(uEye - p.xyz);
      vec3 n = normalize(mix(out3, view + vec3(r - 0.5, 0.10, r2 - 0.5) * 0.35, face));
      float beat = sin(uTime * (1.6 + r) + r2 * 40.0) * 0.16 * (1.0 - 0.7 * face); n = normalize(n + vec3(beat, beat * 0.5, -beat));
      vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), n) + 1e-4), up = cross(n, side); float a = (r2 - 0.5) * mix(1.5, 0.22, face); vec3 s2 = side * cos(a) + up * sin(a), u2 = up * cos(a) - side * sin(a);
      vec2 q = position.xy; float bow = q.x * q.x * 0.55 + (q.y + 0.6) * (q.y + 0.6) * 0.10 + beat * q.y * 0.5;
      vec3 at = p.xyz + (s2 * q.x + u2 * q.y + n * (bow + 0.05)) * size;
      vNormal = normalize(n - s2 * q.x * 1.1 - u2 * (q.y + 0.6) * 0.20); vUv = q + vec2(0.5, 0.66); vWarm = texelFetch(uHeat, cell(id), 0); vWorld = at; vId = floor(r * 1000.0); gl_Position = place(at);
    }`;
  const PAGE_FRAG = `${LIGHT}
    varying vec3 vNormal, vWorld; varying vec4 vWarm; varying vec2 vUv; varying float vDead, vId;
    void main() {
      if (vWorld.y < 0.0) discard;
      vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld); if (dot(N, V) < 0.0) N = -N;
      vec2 q = vec2(vUv.x, vUv.y / 1.32); float rows = 10.0, y = (q.y - 0.09) * rows / 0.80, row = floor(y), soft = clamp(1.6 - fwidth(y) * 2.2, 0.0, 1.0);
      float word = noise(vec2(q.x * 17.0 + hash(vec2(row, vId)) * 90.0, row * 3.1 + vId)), stop = row < 1.0 ? 0.55 : 0.90, ink = smoothstep(0.26, 0.36, word) * step(0.11, q.x) * step(q.x, stop) * step(0.0, y) * step(y, rows) * smoothstep(0.30, 0.36, abs(fract(y) - 0.5) * -1.0 + 0.62);
      if (row > rows - 2.5) ink = row > rows - 1.5 ? step(abs(q.x - 0.5), 0.2) * smoothstep(0.62, 0.50, abs(fract(y) - 0.5) + 0.2) : 0.0;
      vec3 paper = mix(vec3(0.86, 0.80, 0.70), vec3(0.70, 0.16, 0.14), vDead * 0.85) * (0.92 + 0.12 * noise(vUv * 60.0));
      paper *= 1.0 - 0.72 * mix(0.22 * step(0.11, q.x) * step(q.x, 0.9), ink, soft);
      // paper is thin: the evening behind it shines through
      vec3 light = dusk(N) * 0.95 + dusk(-N) * 0.55; float edge = smoothstep(0.05, 0.0, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
      vec3 warm = vWarm.rgb * vWarm.rgb;
      gl_FragColor = vec4(finish(paper * light * (1.0 + 0.35 * edge) + (paper * 0.8 + 0.2) * warm * vWarm.a * 1.9), 1.0);
    }`;

  const HALO_VERT = `${NODES}
    attribute vec2 aNode; varying vec2 vUv; varying vec4 vWarm;
    void main() {
      vec4 p, d; float dead; node(aNode.x, aNode.y, p, d, dead); vWarm = texelFetch(uHeat, cell(aNode.x), 0); vUv = position.xy;
      if (vWarm.a < 0.06 || uGrow < aNode.y + 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec4 at = viewMatrix * vec4(p.x, p.y * uFlip, p.z, 1.0); at.xy += position.xy * p.w * (1.6 + vWarm.a * 1.5) * smoothstep(uClose * 0.45, uClose * 0.8, -at.z); gl_Position = projectionMatrix * at;
    }`;
  const HALO_FRAG = `varying vec2 vUv; varying vec4 vWarm; void main() { float d = 1.0 - min(1.0, length(vUv)); gl_FragColor = vec4(vWarm.rgb * vWarm.a * d * d * d * 0.42, 0.0); }`;
  const SPARK_VERT = `uniform float uFlip; attribute vec4 aAt, aTint; varying vec2 vUv; varying vec4 vTint;
    void main() { vUv = position.xy; vTint = aTint; vec4 at = viewMatrix * vec4(aAt.x, aAt.y * uFlip, aAt.z, 1.0); at.xy += position.xy * aAt.w; gl_Position = projectionMatrix * at; }`;
  const SPARK_FRAG = `varying vec2 vUv; varying vec4 vTint; void main() { float r = length(vUv), d = 1.0 - min(1.0, r); gl_FragColor = vec4((pow(vTint.rgb, vec3(0.5)) * d * d * d + smoothstep(0.26, 0.12, r)) * vTint.a, 0.0); }`;

  const SCENE_VERT = `varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.999, 1.0); }`;
  const SCENE_FRAG = `${LIGHT}
    uniform sampler2D uMirror; uniform vec3 uEye, uRight, uUp, uFront; uniform vec2 uLens; uniform float uTime, uGlow; varying vec2 vUv;
    vec3 heaven(vec3 d) {
      float up = max(d.y, 0.0), near = dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(SUN.x, 0.0, SUN.z))) * 0.5 + 0.5;
      vec3 c = mix(vec3(0.060, 0.050, 0.150), vec3(0.006, 0.010, 0.040), smoothstep(0.0, 0.60, up));
      c += mix(vec3(0.09, 0.05, 0.14), vec3(1.15, 0.34, 0.12), near * near * near) * exp(-up * mix(9.0, 9.5, near)) * (0.30 + near * 0.55);
      c += vec3(0.16, 0.035, 0.13) * exp(-up * 3.6) * near * near * 0.60;
      vec2 q = vec2(atan(d.x, -d.z) * 3.0, up * 14.0); float cloud = smoothstep(0.52, 0.85, noise(q * vec2(0.9, 1.0) + uTime * 0.01) * 0.6 + noise(q * vec2(2.3, 2.6) + 7.0) * 0.4);
      c = mix(c, c * 0.55 + vec3(0.40, 0.10, 0.09) * near * exp(-up * 4.0), cloud * exp(-up * 3.2) * 0.8);
      vec2 sky = vec2(atan(d.x, -d.z) * 34.0, up * 44.0), own = floor(sky); float star = hash(own), far = length(fract(sky) - 0.2 - 0.6 * vec2(hash(own + 9.0), hash(own + 5.0))); c += vec3(0.8, 0.88, 1.0) * step(0.80, star) * smoothstep(0.10, 0.0, far) * smoothstep(0.10, 0.45, up) * (0.6 + 0.4 * sin(uTime * 2.0 + star * 900.0)) * (star - 0.75) * 5.0;
      float a = atan(d.x, -d.z);
      for (int k = 0; k < 3; k++) { float n = float(k), ridge = 0.075 - n * 0.022 + 0.055 * noise(vec2(a * (3.0 + n * 2.5) + n * 11.0, n)) + 0.018 * noise(vec2(a * (17.0 + n * 9.0), n + 4.0)); c = mix(c, mix(vec3(0.095, 0.045, 0.110), vec3(0.008, 0.008, 0.026), n * 0.5) + vec3(0.22, 0.06, 0.03) * near * near * (1.0 - n * 0.45), smoothstep(0.004, -0.004, d.y - ridge)); }
      return c;
    }
    void main() {
      vec3 d = normalize(uFront + uRight * vUv.x * uLens.x + uUp * vUv.y * uLens.y), c;
      if (d.y > -0.0005) c = heaven(d);
      else {
        float far = uEye.y / -d.y; vec2 p = uEye.xz + d.xz * far; float calm = 1.0 / (1.0 + far * 0.10);
        vec2 w = vec2(noise(p * vec2(2.2, 7.0) + uTime * vec2(0.10, 0.35)) - 0.5, noise(p * vec2(5.0, 17.0) - uTime * vec2(0.2, 0.5)) - 0.5);
        float ring = length(p); w += p / (ring + 0.01) * sin(ring * 16.0 - uTime * 2.2) * exp(-ring * 1.1) * 0.35;
        vec3 r = normalize(vec3(d.x + w.x * 0.05 * calm, -d.y + abs(w.y) * 0.03 * calm, d.z)); float gleam = pow(1.0 - max(-d.y, 0.0), 4.0);
        c = heaven(r) * (0.25 + 0.65 * gleam) + vec3(0.004, 0.010, 0.024);
        vec2 uv = vUv * 0.5 + 0.5 + w * vec2(0.014, 0.034) * calm; vec4 m = texture2D(uMirror, uv) * 0.5 + texture2D(uMirror, uv + vec2(0.0015, 0.005)) * 0.25 + texture2D(uMirror, uv - vec2(0.0015, 0.005)) * 0.25;
        c = mix(c, m.rgb * m.rgb * 0.9 / max(m.a, 0.3), m.a * 0.85) + m.rgb * (1.0 - m.a) * 0.6;
        c += vec3(1.0, 0.75, 0.5) * uGlow * 0.10 / (1.0 + ring * ring * 1.6);
        c = mix(c, vec3(0.30, 0.13, 0.17), smoothstep(10.0, 60.0, far) * 0.35);
      }
      c *= 1.0 - 0.30 * dot(vUv, vUv) * 0.6;
      gl_FragColor = vec4(finish(c), 1.0);
    }`;

  // ---------------------------------------------------------------- stage: built once for the page
  const SPARKS = 900;
  let stage;
  function open() {
    if (stage) return stage;
    if (!T || !GL.ok()) return null;
    const data = (float) => { const texture = new T.DataTexture(float ? new Float32Array(ROOM * 4) : new Uint8Array(ROOM * 4), WIDE, ROOM / WIDE, T.RGBAFormat, float ? T.FloatType : undefined); texture.minFilter = texture.magFilter = T.NearestFilter; texture.needsUpdate = true; return texture; };
    const v = (value) => ({ value });
    const shared = { uAtA: v(data(true)), uAtB: v(data(true)), uDirA: v(data(true)), uDirB: v(data(true)), uHeat: v(data(false)), uWarm: v(data(false)), uSame: v(data(true)), uMix: v(1), uDeep: v(9), uGrow: v(0), uTime: v(0), uFlip: v(1), uClose: v(0), uFace: v(new T.Vector2()), uEye: v(new T.Vector3()) };
    const scene = new T.Scene();
    const each = (array, size) => Object.assign(new T.BufferAttribute(array, size), { isInstancedBufferAttribute: true, meshPerAttribute: 1 }), perHalo = each(new Float32Array(ROOM * 2), 2), perSheet = each(new Float32Array(ROOM * 2), 2), perRoad = each(new Float32Array(ROOM * 2), 2);
    const many = (base, attributes) => { const g = new T.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); for (const [name, attribute] of Object.entries(attributes)) g.setAttribute(name, attribute); return g; };
    const add = (geometry, vertexShader, fragmentShader, more, order) => { const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: shared, side: T.DoubleSide, ...more })); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); return mesh; };
    const strip = new T.PlaneGeometry(2, 1, 2, 7); strip.translate(0, 0.5, 0);
    const branches = add(many(strip, { aNode: perRoad }), BRANCH_VERT, BRANCH_FRAG, {}, 1);
    const pages = add(many(new T.PlaneGeometry(1, 1.32, 4, 3), { aNode: perSheet }), PAGE_VERT, PAGE_FRAG, {}, 2);
    const light = { transparent: true, premultipliedAlpha: true, depthWrite: false }; // light adds up: these shaders write no alpha
    const halos = add(many(new T.PlaneGeometry(2, 2), { aNode: perHalo }), HALO_VERT, HALO_FRAG, light, 3);
    const aAt = each(new Float32Array(SPARKS * 4), 4), aTint = each(new Float32Array(SPARKS * 4), 4);
    const sparks = add(many(new T.PlaneGeometry(2, 2), { aAt, aTint }), SPARK_VERT, SPARK_FRAG, light, 4);
    const mirror = new T.WebGLRenderTarget(4, 4, { depthBuffer: true, samples: 0 });
    const around = { ...shared, uMirror: v(mirror.texture), uRight: v(new T.Vector3()), uUp: v(new T.Vector3()), uFront: v(new T.Vector3()), uLens: v(new T.Vector2()), uGlow: v(0) };
    const world = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: SCENE_VERT, fragmentShader: SCENE_FRAG, uniforms: around, depthTest: false, depthWrite: false })); world.frustumCulled = false; world.renderOrder = 0; scene.add(world);
    const lists = (to, folding) => {
      const fill = (buffer, list) => { list.forEach((k, i) => buffer.array.set([k, depthOf(k)], i * 2)); buffer.needsUpdate = true; return list.length; }, all = folding ? Array.from({ length: to.size - 1 }, (_, i) => i + 1) : null;
      halos.geometry.instanceCount = fill(perHalo, to.sheets); pages.geometry.instanceCount = fill(perSheet, all || to.sheets); branches.geometry.instanceCount = fill(perRoad, all || to.roads);
    };
    return (stage = { lists, shared, around, scene, world, branches, pages, halos, sparks, aAt, aTint, mirror, camera: new T.PerspectiveCamera(LENS, W / H, 0.05, 90), sharp: 2, slow: 0, last: 0, showing: '' });
  }
  const LENS = 34;

  // ---------------------------------------------------------------- the same places in JavaScript, for readers and labels
  const p0 = new Float32Array(7), p1 = new Float32Array(7);
  function nodeAt(S, k, depth, out) {
    const { from, to } = S, m = ease(S.mix * 1.7 - Math.max(0, depth) / to.deep * 0.7), i = k * 4;
    for (let n = 0; n < 3; n++) { out[n] = lerp(from.at[i + n], to.at[i + n], m); out[n + 3] = lerp(from.dir[i + n], to.dir[i + n], m); }
    out[6] = lerp(Math.abs(from.at[i + 3]), Math.abs(to.at[i + 3]), m);
    const fly = Math.sin(m * Math.PI);
    if (fly > 1e-3) { const turn = fly * ((k * 0.618034) % 1 - 0.5) * 2.6, c = Math.cos(turn), s = Math.sin(turn), big = 1 + fly * 0.35, x = out[0], z = out[2]; out[0] = (c * x - s * z) * big; out[2] = (s * x + c * z) * big; }
    const y = out[1], x = out[0]; out[0] += Math.sin(S.t * 0.9 + y * 1.3 + x * 0.7) * 0.016 * y; out[2] += Math.cos(S.t * 0.7 + x * 1.1) * 0.016 * y;
    return out;
  }
  function along(S, k, t) {
    const depth = depthOf(k); nodeAt(S, k >> 1, depth - 1, p0); nodeAt(S, k, depth, p1);
    const h = Math.hypot(p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]) * 0.42, l0 = Math.hypot(p0[3], p0[4], p0[5]) || 1, l1 = Math.hypot(p1[3], p1[4], p1[5]) || 1, s = 1 - t;
    return [0, 1, 2].map((n) => s * s * s * p0[n] + 3 * s * s * t * (p0[n] + p0[n + 3] / l0 * h) + 3 * s * t * t * (p1[n] - p1[n + 3] / l1 * h) + t * t * t * p1[n]);
  }
  function project(S, p) {
    const { eye, right, up, front } = S.cam, d = [0, 1, 2].map((k) => p[k] - eye[k]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(front), f = H / 2 / Math.tan(LENS / 2 * Math.PI / 180);
    return [W / 2 + dot(right) / z * f, H / 2 - dot(up) / z * f, z];
  }

  // ---------------------------------------------------------------- readers
  const READERS = 130, TAIL = 6;
  const tintOf = (r) => { const m = r.n ? r.bold / r.n : -1; return m < 0 ? BLANK : [0, 1, 2].map((k) => lerp(CALM[k], BOLD[k], m)); };
  const remembers = (S, P) => S.to.shape === 0 || P.memory;
  // Moves a reader to page k and says whether the story goes on from there.
  function arrive(S, P, r, k, strong) {
    const { page, edge, stop, meet } = S.to;
    if (meet[k] && !remembers(S, P)) { r.bold = 0; r.n = 0; }
    const tint = tintOf(r), i = page[k];
    if (!S.seen[i]) { S.seen[i] = 1; S.seenCount++; }
    S.heat[i] = strong; S.tint.set(tint, i * 3); S.warm[edge[k]] = strong; S.warmTint.set(tint, edge[k] * 3);
    return !stop[k];
  }
  function walk(r, k, bit) { r.n++; r.bold += bit ? 0 : 1; return k * 2 + bit; }

  function stepReaders(S, P, dt) {
    if (S.grow < S.to.deep || S.mix < 1) return;
    for (const r of S.readers) {
      r.wait -= dt;
      if (r.wait > 0) continue;
      if (!r.k) { r.k = 1; r.u = 0; r.bold = r.n = 0; r.done = false; if (S.solo > 0.5) { r.wait = 1; r.k = 0; continue; } }
      r.u += dt * r.pace;
      if (r.done) { if (r.u > 1.4) { r.k = 0; r.wait = Math.random() * 0.6; S.finished++; } continue; }
      if (r.u >= 1) { r.u = 0; if (arrive(S, P, r, r.k, 1)) r.k = walk(r, r.k, Math.random() < r.nerve ? 0 : 1); else r.done = true; }
    }
  }

  // ---------------------------------------------------------------- the show: shapes, then one reader, then the count
  const shapeOf = (S, P) => (P.shape === TOUR ? S.turn % 4 : SHAPES.indexOf(P.shape));
  function show(S, P, first) {
    const next = plan(shapeOf(S, P), P.choices);
    if (!first && next === S.to) { S.phase = 'swarm'; S.clock = 0; S.run = null; return; }
    const same = !first && next.deep === S.to.deep;
    S.from = same ? S.to : next; S.to = next; S.mix = same ? 0 : 1; S.grow = same ? next.deep + 1.5 : 0;
    S.seen = new Uint8Array(ROOM); S.seenCount = 0; S.finished = 0; S.heat = new Float32Array(ROOM); S.tint = new Float32Array(ROOM * 3); S.warm = new Float32Array(ROOM); S.warmTint = new Float32Array(ROOM * 3);
    S.readers.forEach((r, i) => { r.k = 0; r.wait = i * 0.03 + Math.random() * 0.2; });
    S.phase = 'fold'; S.clock = 0; S.run = null; S.fresh = true;
  }
  function begin(S, P) {
    S.run = { k: 1, bold: 0, n: 0, u: 0, path: [], ended: false, pause: 0.25, mind: Math.random() < 0.5 ? 0.85 : 0.2 }; S.phase = 'run'; S.clock = 0; S.mix = 1; S.grow = S.to.deep + 1.5;
  }
  function answer(S, P, bit) {
    const run = S.run;
    if (!run || run.ended || run.u < 1) return;
    run.k = walk(run, run.k, bit); run.u = 0; run.pause = 0;
  }
  function stepRun(S, P, dt, playing) {
    const run = S.run;
    if (run.u < 1) {
      run.u = Math.min(1, run.u + dt * (playing ? 2.6 : 2.2));
      if (run.u >= 1) { run.path.push(run.k); run.ended = !arrive(S, P, run, run.k, 1); if (run.ended) { S.phase = 'end'; S.clock = 0; } }
      return;
    }
    run.pause += dt;
    if (!playing && run.pause > (run.path.length < 3 ? 1.0 : 0.55)) answer(S, P, S.to.shape === 1 && Math.random() < 0.7 ? safe(depthOf(run.k) + 1) : Math.random() < run.mind ? 0 : 1);
  }

  // Which of the next two pages is on the left of the picture.
  function fork(S) {
    const run = S.run, d = depthOf(run.k) + 1, a = project(S, nodeAt(S, run.k * 2, d, p0)), b = project(S, nodeAt(S, run.k * 2 + 1, d, p1));
    if (S.to.page[run.k * 2] === S.to.page[run.k * 2 + 1] || Math.abs(a[0] - b[0]) < 1) return { left: 0, a, b };
    return { left: a[0] <= b[0] ? 0 : 1, a, b };
  }

  function aim(S, dt) {
    const run = S.run, close = S.phase === 'run', cam = S.cam;
    let to = [0, 1.72, 0], far = 10.2, yaw = Math.sin(S.t * 0.16) * 0.42, high = 0.62;
    if (close) {
      const k = run.k, here = along(S, k, run.u), d = depthOf(k), kid = Math.min(k * 2, S.to.size - 2), last = S.to.stop[k];
      nodeAt(S, kid, d + 1, p0); nodeAt(S, kid + 1, d + 1, p1);
      const apart = [p1[0] - p0[0], p1[2] - p0[2]], wide = Math.hypot(...apart);
      to = here.map((v, n) => v + (last ? 0 : ((p0[n] + p1[n]) / 2 - v) * 0.55)); far = clamp(Math.max(wide * 3.4, S.to.shape ? 4.2 : 2.5 - d * 0.1), 1.7, 5.4);
      yaw = cam.yaw;
      if (wide > 0.05 && !last) { const side = Math.cos(cam.yaw) * apart[0] - Math.sin(cam.yaw) * apart[1] < 0 ? -1 : 1; yaw = Math.atan2(-apart[1] * side, apart[0] * side); if (S.to.shape) yaw = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -0.6, 0.6); }
      high = to[1] - 0.1;
    } else if (S.phase === 'end') yaw = S.to.shape ? 0.3 : cam.yaw + 0.10;
    const rate = close ? 3.2 : S.phase === 'end' ? 1.5 : 1.8;
    cam.yaw += Math.atan2(Math.sin(yaw - cam.yaw), Math.cos(yaw - cam.yaw)) * (1 - Math.exp(-rate * dt));
    cam.to = cam.to.map((v, n) => toward(v, to[n], rate, dt)); cam.far = toward(cam.far, far, rate, dt); cam.high = toward(cam.high, high, rate, dt); cam.near = toward(cam.near, close ? 1 : 0, rate, dt);
    const flat = Math.sqrt(Math.max(0.2, cam.far ** 2 - (cam.high - cam.to[1]) ** 2)); cam.eye = [cam.to[0] + Math.sin(cam.yaw) * flat, Math.max(0.12, cam.high), cam.to[2] + Math.cos(cam.yaw) * flat];
    cam.front = unit(cam.to.map((v, n) => v - cam.eye[n])); cam.right = unit(cross(cam.front, [0, 1, 0])); cam.up = cross(cam.right, cam.front);
  }

  // ---------------------------------------------------------------- the picture
  function render(ctx, S) {
    const s = open();
    if (!s) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, H / 2, C.bad, 14, 'center'); return; }
    const r = GL.get(), now = performance.now(), gap = now - s.last, { shared, around, camera } = s, { to, from, cam } = S; s.last = now;
    // A slow computer gets a softer picture instead of a slower one.
    if (gap < 200) s.slow = toward(s.slow, gap > 21 ? 1 : 0, 1, 0.02);
    if (s.slow > 0.75 && s.sharp > 0.9) { s.sharp *= 0.8; s.slow = 0; }
    const folding = S.mix < 1, showing = `${from.shape}/${to.shape}/${to.deep}/${folding}`;
    if (s.showing !== showing) {
      for (const [name, source] of [['uAtA', from.at], ['uAtB', to.at], ['uDirA', from.dir], ['uDirB', to.dir]]) { shared[name].value.image.data.set(source); shared[name].value.needsUpdate = true; }
      const same = shared.uSame.value.image.data; for (let k = 1; k < to.size; k++) { same[k * 4] = from.same[k]; same[k * 4 + 1] = to.same[k]; } shared.uSame.value.needsUpdate = true;
      s.lists(to, folding); s.showing = showing;
    }
    const heat = shared.uHeat.value.image.data, warm = shared.uWarm.value.image.data, byte = (v) => 255 * Math.sqrt(v), mine = new Set(), roads = new Set();
    if (S.run) for (const k of S.run.path) { mine.add(to.page[k]); roads.add(to.edge[k]); }
    if (S.run && S.phase === 'run') roads.add(to.edge[S.run.k]);
    for (let k = 1; k < to.size; k++) {
      const i = to.page[k], e = to.edge[k], a = k * 4, own = mine.has(i), road = roads.has(e), quiet = 1 - S.solo * 0.86;
      const glow = own ? 1 : S.heat[i] * quiet, flow = road ? 0.85 : S.warm[e] * quiet * 0.55;
      heat[a] = byte(S.tint[i * 3]); heat[a + 1] = byte(S.tint[i * 3 + 1]); heat[a + 2] = byte(S.tint[i * 3 + 2]); heat[a + 3] = glow * 255;
      warm[a] = byte(S.warmTint[e * 3]); warm[a + 1] = byte(S.warmTint[e * 3 + 1]); warm[a + 2] = byte(S.warmTint[e * 3 + 2]); warm[a + 3] = flow * 255;
    }
    shared.uHeat.value.needsUpdate = shared.uWarm.value.needsUpdate = true;
    shared.uMix.value = S.mix; shared.uDeep.value = to.deep; shared.uGrow.value = S.grow; shared.uTime.value = S.t; shared.uFace.value.set(from.face, to.face); shared.uClose.value = cam.near * cam.far; shared.uEye.value.set(...cam.eye);

    // readers and their tails
    let n = 0;
    const spark = (p, size, tint, alpha) => { if (n < SPARKS && alpha > 0.01) { s.aAt.array.set([p[0], p[1], p[2], size], n * 4); s.aTint.array.set([tint[0], tint[1], tint[2], alpha], n * 4); n++; } };
    const small = lerp(0.12, 0.17, to.shape ? 1 : 0), dim = 1 - S.solo * 0.9;
    if (dim > 0.05) for (const q of S.readers) {
      if (!q.k || q.wait > 0) continue;
      const tint = tintOf(q), out = q.done ? clamp(1 - q.u / 1.4, 0, 1) : 1;
      for (let j = 0; j < (q.done ? 1 : TAIL); j++) { const u = (q.done ? 1 : q.u) - j * 0.09; if (u < 0) break; const p = along(S, q.k, Math.min(u, 1)); if (q.done) p[1] += q.u * 0.35; spark(p, small * (1 - j * 0.13), tint, (1 - j / TAIL) * 0.55 * out * dim); }
    }
    if (S.run) {
      const run = S.run, tint = tintOf(run), p = along(S, run.k, run.u), size = 0.05 * cam.far + 0.05;
      for (let j = 0; j < 10; j++) if (run.u < 1 && run.u - j * 0.06 > 0) spark(along(S, run.k, run.u - j * 0.06), size * (1 - j * 0.07), tint, 0.5 * (1 - j / 10));
      spark(p, size * (1.25 + 0.12 * Math.sin(S.t * 6)), tint, 1);
    }
    for (let k = 0; k < 40; k++) { const age = (S.t * 0.05 + U.hash(k, 31)) % 1, a = U.hash(k, 32) * 6.283 + S.t * 0.05, far = 0.6 + 2.6 * U.hash(k, 33); spark([Math.cos(a) * far, 0.1 + age * 3.4, Math.sin(a) * far], 0.030, BOLD, 0.35 * Math.sin(age * Math.PI)); }
    s.sparks.geometry.instanceCount = n; s.aAt.needsUpdate = s.aTint.needsUpdate = true;

    const d = Math.min(ctx.getTransform().a || 1, s.sharp), pw = Math.round(W * d), ph = Math.round(H * d), tall = Math.tan(LENS / 2 * Math.PI / 180);
    camera.position.set(...cam.eye); camera.up.set(0, 1, 0); camera.lookAt(...cam.to); camera.updateMatrixWorld();
    around.uRight.value.set(...cam.right); around.uUp.value.set(...cam.up); around.uFront.value.set(...cam.front); around.uLens.value.set(tall * W / H, tall); around.uGlow.value = 0.6 + 0.4 * (1 - S.solo);
    const half = [Math.max(4, pw >> 1), Math.max(4, ph >> 1)]; if (s.mirror.width !== half[0] || s.mirror.height !== half[1]) s.mirror.setSize(...half);
    s.world.visible = false; shared.uFlip.value = -1; r.setClearColor(0x000000, 0); r.setRenderTarget(s.mirror); r.clear(); r.render(s.scene, camera); r.setRenderTarget(null);
    s.world.visible = true; shared.uFlip.value = 1; r.setSize(pw, ph, false); r.setViewport(0, 0, pw, ph); r.setClearColor(0x000000, 1); r.render(s.scene, camera);
    ctx.drawImage(r.domElement, 0, 0, W, H);
  }

  // ---------------------------------------------------------------- words on top
  function shade(ctx, y0, y1, a0, a1) { const g = ctx.createLinearGradient(0, y0, 0, y1), hex = (a) => Math.round(a * 255).toString(16).padStart(2, '0'); g.addColorStop(0, C.bg + hex(a0)); g.addColorStop(1, C.bg + hex(a1)); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
  function say(ctx, words, x, y, size, color, align = 'left', family = U.SANS, weight = 600) { ctx.font = U.font(size, weight, family); ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color; ctx.fillText(words, x, y); return ctx.measureText(words).width; }
  const hexOf = (tint) => `rgb(${tint.map((v) => Math.round(255 * v ** (1 / 2.2))).join(',')})`;

  function overlay(ctx, S, P) {
    const { to } = S, run = S.run;
    shade(ctx, 0, 150, 0.80, 0); shade(ctx, H, H - 190, 0.85, 0);
    if (S.cam.near > 0.02) { ctx.globalAlpha = S.cam.near; ctx.fillStyle = C.bg + 'c0'; ctx.beginPath(); ctx.roundRect(W - 154, 8, 146, 130, 12); ctx.fill(); ctx.globalAlpha = 1; }
    say(ctx, SHAPES[to.shape], 18, 38, 25, C.ink);
    const pages = Math.round(S.shown);
    say(ctx, count(Math.abs(pages - to.written) < 2 ? to.written : pages), W - 18, 42, 34, C.ink, 'right', U.MONO, 400); say(ctx, 'pages to write', W - 18, 64, 17, C.mute, 'right');
    const read = run ? new Set(run.path.map((k) => to.page[k])).size : 0;
    if (run) { say(ctx, count(read), W - 18, 106, 34, hexOf(tintOf(run)), 'right', U.MONO, 400); say(ctx, read === 1 ? 'page read' : 'pages read', W - 18, 128, 17, C.mute, 'right'); }
    else if (S.finished > 4) say(ctx, `${count(S.finished)} readers so far`, 18, 64, 17, C.mute);

    if (S.phase === 'run' && run.u >= 1 && !run.ended) {
      const { left, a, b } = fork(S), step = STORY[depthOf(run.k)], spots = left ? [b, a] : [a, b], one = to.page[run.k * 2] === to.page[run.k * 2 + 1];
      [0, 1].forEach((side) => {
        const bit = side ^ left, words = bit ? step.b : step.a, tint = hexOf(bit ? CALM : BOLD), grow = ease(run.pause * 5);
        ctx.font = U.font(21, 600); const w = ctx.measureText(words).width + 36, x = clamp(side ? W * 0.75 : W * 0.25, w / 2 + 10, W - w / 2 - 10), y = clamp(Math.min(spots[0][1], spots[1][1]) - 6, 176, H - 226) + (1 - grow) * 14;
        ctx.globalAlpha = grow; ctx.strokeStyle = tint; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 19); ctx.quadraticCurveTo(x, (y + spots[side][1]) / 2 + 20, clamp(spots[side][0], 20, W - 20), clamp(spots[side][1], y + 24, H - 150)); if (!one || side === 0) ctx.stroke();
        ctx.fillStyle = C.bg + 'e6'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 21, w, 42, 21); ctx.fill(); ctx.strokeStyle = tint; ctx.stroke();
        say(ctx, words, x, y + 7, 21, C.ink, 'center'); ctx.globalAlpha = 1; ctx.lineWidth = 1;
      });
    }
    if (S.phase === 'run' || (S.phase === 'end' && S.clock < 1.6)) {
      const k = run.u >= 1 ? run.k : run.k >> 1, step = STORY[depthOf(k)];
      if (k) {
        const dead = to.at[k * 4 + 3] < 0, side = to.shape === 1 && to.dir[k * 4 + 3] < 0.02 && !dead, knows = step.bold && (to.shape === 0 || to.shape === 3 || P.memory) && run.n;
        const words = dead ? 'The road ends here, and so do you.' : side ? 'A dead end. You find your way back.' : knows ? (run.bold * 2 > run.n ? step.bold : step.calm) : step.page;
        ctx.globalAlpha = run.u >= 1 ? 1 : clamp(1 - run.u * 3, 0, 1);
        ctx.font = U.font(25, 600); const w = ctx.measureText(words).width + 40; ctx.fillStyle = C.bg + 'd8'; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 137, w, 50, 12); ctx.fill();
        say(ctx, words, W / 2, H - 104, 25, dead ? C.bad : knows ? hexOf(tintOf(run)) : C.ink, 'center'); ctx.globalAlpha = 1;
      }
    } else if (S.phase === 'end') { ctx.globalAlpha = ease((S.clock - 1.6) * 2); say(ctx, `This reader saw ${count(read)} of ${count(to.written)} pages.`, W / 2, H - 104, 25, C.ink, 'center'); ctx.globalAlpha = 1; }
    else if (S.phase === 'swarm' && S.finished > 4) say(ctx, `Together they have seen ${count(S.seenCount)} of ${count(to.written)} pages.`, W / 2, H - 104, 23, C.ink, 'center');
    const memory = to.shape === 0 ? null : P.memory ? { color: C.good, caption: 'Memory is on: a light keeps the color of its choices after paths meet, and later pages answer to it.' } : { color: C.bad, caption: 'Memory is off: every light turns white where paths meet. From there on, all readers get the same page.' };
    U.captions = [{ color: C.ink, caption: LEARN[to.shape] }, ...(memory ? [memory] : [])];
  }

  define('branching-structures', {
    h: H, fidelity: 'playable',
    play: { controls: 'pick the left or the right page', tap: 'Tap' },
    hint: 'Each sheet of paper is a page somebody has to write, and each light is a reader who climbs from choice to choice. In a time cave nothing meets, so one more choice doubles the paper. Change the shape and the same pages fold into each other. Then switch the memory off and read what the dragon says to you.',
    modelNote: 'The pages are counted from the graph on screen. Real stories mix these shapes. The answers of the readers are random, and only the lines you see while you play are written.',
    params: [
      { k: 'shape', label: 'Shape', type: 'select', options: [TOUR, ...SHAPES], v: TOUR },
      { k: 'choices', label: 'Choices in one run', min: 3, max: MAX_DEPTH, step: 1, v: 9 },
      { k: 'memory', label: 'Later pages remember', type: 'bool', v: true },
    ],
    init(P) {
      const S = { t: 0, turn: 0, clock: 0, solo: 0, readers: Array.from({ length: READERS }, (_, i) => ({ k: 0, u: 0, wait: 0, bold: 0, n: 0, pace: 2.1 + U.hash(i, 41) * 1.3, nerve: U.hash(i, 42) < 0.5 ? 0.82 : 0.18 })), cam: { yaw: 0, to: [0, 1.72, 0], far: 10.2, high: 0.62, near: 0 } };
      show(S, P, true); aim(S, 0); S.shown = S.to.written;
      return S;
    },
    update(S, dt, P, I) {
      S.t += dt; S.clock += dt; S.shown = toward(S.shown, S.to.written, 2.4, dt);
      const playing = !I.auto;
      if (S.to.deep !== P.choices || S.asked !== P.shape) { const first = S.asked === undefined; S.asked = P.shape; if (!first) show(S, P); }
      S.grow = Math.min(S.to.deep + 1.5, S.grow + dt * (S.to.deep + 1.5) / 2.3); S.mix = Math.min(1, S.mix + dt / 2.3);
      const left = I.pressed.has('ArrowLeft') || (I.mouse.clicked && I.mouse.x < W / 2), right = I.pressed.has('ArrowRight') || (I.mouse.clicked && I.mouse.x >= W / 2);
      if (playing && (left || right || I.pressed.has('Space'))) {
        if (S.phase !== 'run') begin(S, P); else if (S.run.u >= 1 && (left || right)) { const bit = fork(S).left ^ (right ? 1 : 0); answer(S, P, bit); }
      } else if (playing && S.phase === 'swarm') begin(S, P);
      if (S.phase === 'fold' && S.mix >= 1 && S.grow >= S.to.deep + 1.4) { S.phase = 'swarm'; S.clock = 0; }
      if (S.phase === 'swarm' && !playing && S.clock > 5.5) begin(S, P);
      if (S.phase === 'end' && S.clock > (playing ? 7 : 5)) { S.turn++; show(S, P); }
      if (S.phase === 'run') stepRun(S, P, dt, playing);
      S.solo = toward(S.solo, S.phase === 'run' || S.phase === 'end' ? 1 : 0, 3, dt);
      stepReaders(S, P, dt);
      for (let i = 0; i < S.to.written; i++) if (S.heat[i]) S.heat[i] = Math.max(0.34, S.heat[i] - dt * 0.9);
      for (let i = 0; i < S.to.ways; i++) if (S.warm[i]) S.warm[i] = Math.max(0.22, S.warm[i] - dt * 0.9);
      aim(S, dt);
    },
    draw(ctx, S, P) { render(ctx, S); if (stage) overlay(ctx, S, P); },
  });
})();
