// needs: levels
// A fork is a copy. Three codebases hold the same line for a flickering lamp, and each draws the same basement the way its time
// did. Draw on one line and only that copy changes. Fork your own, then take an update from the original: a three-way merge that
// stops where both sides changed the same letter. The basement comes from media/demo-art/engines.py.
(() => {
  const { U, GL, define, Levels } = window.Demo;
  const { T } = GL;
  const { C, clamp, lerp } = U;
  const { soft, near } = Levels;
  const W = U.W, VIEW = 276, H = 556, LINE = 'mmnmmommommnonmmonqnmmo', N = LINE.length, BAR = { x: 21, step: 26, top: 362, bottom: 458 };
  const level = (c) => c.charCodeAt(0) - 97, letter = (v) => String.fromCharCode(97 + clamp(Math.round(v), 0, 25)), bright = (c) => level(c) * 22 / 264;

  const HOUSES = [
    { name: 'Quake', year: '1996', file: 'world.qc', code: ['lightstyle(1, "', '");'], tone: '#f0a35a', terms: 'Quake code, GPL: you may sell your game if you publish its source. The art stays id\'s.' },
    { name: 'Half-Life', year: '1998', file: 'world.cpp', code: ['LIGHT_STYLE(1, "', '");'], tone: '#9ad06a', terms: 'Half-Life SDK: changes to Valve\'s own games only, and not for business.' },
    { name: 'Source', year: 'SDK 2013', file: 'world.cpp', code: ['"', '",'], tone: '#6fc3ff', terms: 'Source SDK: you may share a game made with it if the game is free.' },
    { name: 'Yours', year: 'today', file: 'yours', code: ['lamp("', '")'], tone: '#ff8fc7', terms: '' },
  ];

  // ---------------------------------------------------------------- copies and the three-way merge
  // base is the line at the moment of the copy. A letter that only one side changed since then is safe to take.
  const copy = (line, parent) => ({ line: [...line], parent, base: [...line], fights: [] });
  function merge(copies, k) {
    const me = copies[k], from = copies[me.parent]; let taken = 0; me.fights = [];
    for (let i = 0; i < N; i++) { const a = me.line[i], b = from.line[i], was = me.base[i]; if (b === was || a === b) continue; if (a === was) { me.line[i] = b; taken++; } else me.fights.push({ i, mine: a, theirs: b }); }
    me.base = [...from.line]; return taken;
  }
  const news = (copies, k) => { const me = copies[k]; return me?.parent == null ? 0 : me.base.reduce((n, c, i) => n + (c !== copies[me.parent].line[i]), 0); };
  const apart = (copies, k) => { const me = copies[k]; return me?.parent == null ? 0 : me.line.reduce((n, c, i) => n + (c !== copies[me.parent].line[i]), 0); };

  function init() {
    return { t: 0, clock: 0, step: 0, mine: false, last: -99, on: 0, wide: [2.1, 1, 1, 0.62], copies: [copy(LINE, null), copy(LINE, 0), copy(LINE, 1), null], look: HOUSES.map(() => ({ lift: 0, tilt: 0, shade: 0, hop: 0, dark: 0, L: 1, sway: 0, push: 0 })), stroke: null, note: '', told: 0, lit: -1 };
  }
  const place = (S) => { const sum = S.wide.reduce((a, b) => a + b), out = []; let x = 0; for (const w of S.wide) { const wide = w / sum * (W + 4) - 4; out.push([x, wide]); x += wide + 4; } return out; };
  const column = (x) => clamp(Math.floor((x - BAR.x) / BAR.step), 0, N - 1);
  function paint(S, m) {
    const me = S.copies[S.on], i = column(m.x), v = (BAR.bottom - m.y) / (BAR.bottom - BAR.top) * 25, from = S.stroke || { i, v }, far = Math.abs(i - from.i);
    for (let k = 0; k <= far; k++) { const j = from.i + Math.sign(i - from.i) * k; me.line[j] = letter(lerp(from.v, v, far ? k / far : 1)); me.fights = me.fights.filter((f) => f.i !== j); }
    S.stroke = { i, v };
  }
  function fork(S, k) { S.copies[3] = copy(S.copies[k].line, k); S.on = 3; S.look[3].push = 1; S.note = `Yours starts with everything ${HOUSES[k].name} had: ${N} letters, and its terms.`; S.told = S.t; }
  function update3(S) { const k = S.on, from = HOUSES[S.copies[k].parent].name, taken = merge(S.copies, k), n = S.copies[k].fights.length; S.told = S.t; S.note = n ? `${taken} ${taken === 1 ? 'letter' : 'letters'} came over from ${from}. ${n} ${n === 1 ? 'was' : 'were'} changed on both sides, so you have to choose.` : `${taken} ${taken === 1 ? 'letter' : 'letters'} came over from ${from}, and nothing was in the way.`; }
  const BUTTONS = [[14, 512, 236, 36], [258, 512, 180, 36], [446, 512, 180, 36]], inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  function tap(S, m) {
    if (m.y < VIEW + 44) { const k = place(S).findIndex(([x, w]) => m.x >= x && m.x <= x + w + 4); if (k === 3 && !S.copies[3]) fork(S, S.on); else if (k >= 0) S.on = k; return; }
    if (S.copies[S.on].fights.length && m.x < BUTTONS[2][0]) { const f = S.copies[S.on].fights[0], side = inside(BUTTONS[0], m) ? 0.25 : inside(BUTTONS[1], m) ? 0.75 : 0; if (side) settle(S, { x: BAR.x + (f.i + side) * BAR.step }); return; }
    if (inside(BUTTONS[0], m)) { if (news(S.copies, S.on) && !S.copies[S.on].fights.length) update3(S); return; }
    if (inside(BUTTONS[1], m)) { if (S.on === 3) { S.copies[3] = null; S.on = 0; } else fork(S, S.on); return; }
    if (inside(BUTTONS[2], m)) { const me = S.copies[S.on]; me.line = [...LINE]; me.fights = []; if (me.parent === null) return; me.base = [...LINE]; }
  }
  const onBars = (m) => m.y > BAR.top - 12 && m.y < BAR.bottom + 24 && m.x > BAR.x - 6 && m.x < BAR.x + N * BAR.step + 6;
  function settle(S, m) { const me = S.copies[S.on], f = me.fights.find((q) => q.i === column(m.x)); if (!f) return false; const mine = m.x < BAR.x + (f.i + 0.5) * BAR.step; me.line[f.i] = mine ? f.mine : f.theirs; me.fights = me.fights.filter((q) => q !== f); return true; }

  // The autoplay: a list of what the hand does and when. A stroke is a row of points to drag through.
  const spot = (i, c) => ({ x: BAR.x + (i + 0.5) * BAR.step, y: BAR.bottom - level(c) / 25 * (BAR.bottom - BAR.top) });
  const wave = (from, to, f) => Array.from({ length: to - from + 1 }, (_, k) => spot(from + k, letter(f(from + k))));
  const paneOf = (k) => (S) => { const [x, w] = place(S)[k]; return { x: x + w / 2, y: 150 }; }, buttonAt = (k) => () => ({ x: BUTTONS[k][0] + BUTTONS[k][2] / 2, y: BUTTONS[k][1] + 18 });
  const TOUR = [
    [5, 'tap', paneOf(1)], [7, 'draw', wave(2, 20, (i) => 12.5 + 12.5 * Math.sin(i * 0.95))],
    [15, 'tap', paneOf(0)], [17.5, 'draw', wave(0, 5, () => 1)],
    [23, 'tap', paneOf(1)], [25.5, 'tap', buttonAt(0)], [30, 'fight'], [31.2, 'fight'], [32.4, 'fight'], [33.6, 'fight'],
    [39, 'tap', buttonAt(1)], [43, 'draw', wave(8, 22, (i) => (i % 4 < 2 ? 25 : 0))], [54, 'end'],
  ];
  function tour(S, dt) {
    S.clock += dt; const [when, kind, what] = TOUR[S.step], since = S.clock - when; if (since < -1.1) return;
    const me = S.copies[S.on], goal = kind === 'draw' ? what[0] : kind === 'tap' ? what(S) : kind === 'fight' ? (me.fights[0] ? buttonAt(me.fights[0].i % 2)() : null) : null;
    if (goal) { S.at ||= { x: 330, y: H + 20 }; S.hand = { x: near(S.at.x, goal.x, 7, dt), y: near(S.at.y, goal.y, 7, dt) }; }
    if (kind === 'draw' && since > 0) { const u = Math.min(since / 3.4, 1) * (what.length - 1), a = what[Math.floor(u)], b = what[Math.min(Math.floor(u) + 1, what.length - 1)]; S.hand = { x: lerp(a.x, b.x, u % 1), y: lerp(a.y, b.y, u % 1) }; paint(S, S.hand); if (since > 3.4) { S.stroke = null; S.step++; } }
    else if (since > 0) { if (kind === 'tap') tap(S, goal); if (kind === 'fight' && goal) tap(S, goal); if (kind === 'end') { const keep = S.t; Object.assign(S, init(), { t: keep }); return; } S.step++; }
    S.at = S.hand || S.at;
  }

  function update(S, dt, P, I) {
    S.t += dt; const m = I.mouse; S.hand = null;
    if (!I.auto) { S.mine = true; S.last = S.t; } else if (S.mine && S.t - S.last > 45) Object.assign(S, init(), { t: S.t });
    if (!S.mine) tour(S, dt);
    else if (m.down && (S.stroke || (m.clicked && onBars(m)))) { if (m.clicked && settle(S, m)) S.stroke = null; else paint(S, m); }
    else { S.stroke = null; if (m.clicked) tap(S, m); }
    const beat = Math.floor(S.t * P.rate) % N, sum = S.wide; S.beat = beat;
    for (let k = 0; k < 4; k++) {
      sum[k] = near(sum[k], k === S.on ? 2.1 : k === 3 && !S.copies[3] ? 0.62 : 1, 9, dt); const me = S.copies[k], q = S.look[k]; if (!me) continue;
      const L = me.fights.length ? 0 : bright(me.line[beat]); q.L = L; q.dark = L < 0.35 ? q.dark + dt : 0; if (q.dark > 0.09 && q.dark - dt <= 0.09) q.hop = 1; q.hop = Math.max(0, q.hop - dt * 2.6);
      q.mean = near(q.mean ?? 1, L, 2.5, dt); q.shade = near(q.shade, L > 1.55 ? 1 : 0, L > 1.55 ? 14 : 2.2, dt); q.tilt = near(q.tilt, L < 0.35 ? 0.25 : 1, 6, dt); q.push = Math.max(0, q.push - dt * 0.12);
      q.sway = k === 3 ? Math.sin(S.t * 2.1) * (0.10 + q.push * 0.35) : 0;
    }
  }

  // ---------------------------------------------------------------- four ways to draw one basement
  const VERTEX = `attribute float light, kind; attribute vec3 paint; uniform float uFlip; varying vec3 vAt, vOwn, vN, vOwnN, vPaint; varying float vLight, vKind;
    void main() { vec4 p = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal); vAt = p.xyz * vec3(1.0, uFlip, 1.0); vN = n * vec3(1.0, uFlip, 1.0); vOwn = position; vOwnN = normal; vPaint = paint; vLight = light; vKind = kind; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const SHADE = `${Levels.NOISE} ${Levels.BUMP}
    uniform sampler2D uShadow, uMirror; uniform mat4 uSee; uniform vec3 uLamp, uAim, uTint, uFill; uniform float uL, uFlip; uniform vec2 uSize;
    varying vec3 vAt, vOwn, vN, vOwnN, vPaint; varying float vLight, vKind;
    float lit(vec3 p) { vec4 q = uSee * vec4(p, 1.0); if (q.w < 0.05) return 1.0; vec3 s = q.xyz / q.w * 0.5 + 0.5; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return 1.0; float z = texture2D(uShadow, s.xy).r * 2.0 - 1.0, near = 0.2, far = 9.0; return step(q.w - 0.035, 2.0 * near * far / (far + near - z * (far - near))); }
    vec3 lift(vec2 g, vec3 n) { return n.y > 0.6 || n.y < -0.6 ? vec3(g.x, vAt.y, g.y) : abs(n.x) > 0.6 ? vec3(vAt.x, g.y, g.x) : vec3(g.x, g.y, vAt.z); }
    float baked(vec3 n, vec2 q, float grid) { vec2 g = q / grid - 0.5, i = floor(g), f = g - i; vec3 off = n * 0.05; return mix(mix(lit(lift((i + 0.5) * grid, n) + off), lit(lift((i + vec2(1.5, 0.5)) * grid, n) + off), f.x), mix(lit(lift((i + vec2(0.5, 1.5)) * grid, n) + off), lit(lift((i + 1.5) * grid, n) + off), f.x), f.y); }
    float mottle(vec2 q, float s) { return ERA == 0 ? hash(floor(q * 24.0) + 3.0) : ERA == 1 ? noise(q * 24.0) * 0.7 + noise(q * 9.0) * 0.3 : cloudy(q * s); }
    // color in rgb, height in a
    vec4 skin(vec2 q, float k) {
      float n = mottle(q, 7.0); vec3 c = vPaint; float h = n * 0.3;
      if (k > 9.5) { float row = floor(q.y / 0.42); vec2 b = vec2(q.x / 0.84 + mod(row, 2.0) * 0.5, q.y / 0.42), f = fract(b), e = min(f, 1.0 - f) * vec2(0.84, 0.42); float gap = smoothstep(0.012, 0.030, min(e.x, e.y)); c *= mix(0.42, 0.78 + 0.34 * hash(floor(b)) + 0.28 * (n - 0.5), gap); h += gap * 1.4; float wet = smoothstep(0.52, 0.7, noise(q * 1.3 + 4.0) + (0.4 - q.y) * 0.25); c = mix(c, c * vec3(0.62, 0.72, 0.60), wet * 0.7); }
      else if (k > 8.5) { vec2 b = q / 0.52, f = fract(b), e = min(f, 1.0 - f) * 0.52; float gap = smoothstep(0.008, 0.022, min(e.x, e.y)); c *= mix(0.40, 0.72 + 0.30 * mod(floor(b.x) + floor(b.y), 2.0) + 0.16 * hash(floor(b)) + 0.24 * (n - 0.5), gap); h += gap * 0.9; }
      else if (k > 7.5) c *= 0.85 + 0.3 * n;
      else if (k > 6.5) { float g = ERA == 0 ? hash(floor(q * vec2(24.0, 5.0))) : noise(q * vec2(46.0, 3.5)); c *= 0.70 + 0.55 * g; h += g * 0.5; }
      else if (k > 4.5) { c *= 0.74 + 0.5 * n; h += n * 0.8; }
      else if (k > 0.5) { float w = smoothstep(0.60, 0.72, mottle(q + 9.0, 3.0)); c *= 0.90 + 0.22 * n; if (BODY == 0) c = mix(c, vec3(0.16, 0.075, 0.035), w * 0.55); h *= 0.35; }
      return vec4(c, h); }
    void main() {
      vec3 n = normalize(vN), own = normalize(vOwnN), eye = normalize(cameraPosition * vec3(1.0, 1.0, 1.0) - vAt); vec2 q = abs(own.y) > 0.6 ? vOwn.xz : abs(own.x) > 0.6 ? vOwn.zy : vOwn.xy, w = abs(n.y) > 0.6 ? vAt.xz : abs(n.x) > 0.6 ? vAt.zy : vAt.xy;
      if (vKind > 1.5 && vKind < 2.5) { float blue = step(vPaint.r, vPaint.b); vec3 g = BODY == 1 ? vPaint * (1.0 + 0.9 * (1.0 - min(uL, 1.0))) : mix(vPaint * uTint * (0.05 + 1.9 * uL), vPaint * 0.30, blue); gl_FragColor = vec4(g, 1.0); return; }
      vec2 texel = ERA == 0 ? (floor(q * 24.0) + 0.5) / 24.0 : q; vec4 s = skin(texel, vKind); vec3 c = s.rgb; bool metal = vKind > 0.5 && vKind < 1.5;
      #if ERA > 1
        n = bump(vAt, n, s.a, metal ? 0.006 : 0.020);
      #endif
      vec3 to = uLamp - vAt; float d = length(to); to /= d; float cone = smoothstep(0.02, 0.22, dot(-to, uAim)), sh;
      #if ERA < 2
        #if BODY == 1
          sh = 1.0;
        #else
          sh = baked(normalize(vN), w, 0.22);
        #endif
      #else
        float spin = hash(gl_FragCoord.xy) * 6.2832; sh = 0.0; vec3 a = normalize(cross(to, vec3(0.0, 1.0, 0.3))), b = cross(to, a); for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + 0.5) / 6.0) * (ERA == 3 ? 0.030 : 0.018) * d, g = spin + float(i) * 2.4; sh += lit(vAt + normalize(vN) * 0.03 + (a * cos(g) + b * sin(g)) * r); } sh /= 6.0;
      #endif
      float key = max(dot(n, to), 0.0) * cone * sh * (ERA == 2 ? 5.2 : ERA == 3 ? 6.0 : 6.4) / (0.9 + d * d), ao = 0.25 + 0.75 * vLight, l = key * uL;
      #if ERA == 0
        l = floor(l * 9.0 + 0.5) / 9.0;
      #endif
      vec3 color = c * (uTint * l + uTint * uL * (ERA < 2 ? 0.15 : 0.075) * ao + uFill * ao * (0.55 + 0.45 * n.y) + uFill * 1.6 * pow(1.0 - max(dot(n, eye), 0.0), 3.0) * float(ERA > 1));
      #if ERA > 1
        vec3 half_ = normalize(to + eye); float shine = metal ? 60.0 : vKind > 8.5 && vKind < 9.5 ? 46.0 : 18.0, gloss = metal ? 0.75 : vKind > 8.5 && vKind < 9.5 ? 0.55 : 0.06; color += uTint * uL * sh * cone * pow(max(dot(n, half_), 0.0), shine) * gloss * 5.0 / (0.9 + d * d) * 2.0;
      #endif
      #if ERA == 3
        if (vKind > 8.5 && vKind < 9.5) { vec2 at = gl_FragCoord.xy / uSize; vec3 m = texture2D(uMirror, at + n.xz * vec2(0.035, 0.06)).rgb; color = color * 0.72 + m * (0.10 + 0.75 * pow(1.0 - max(dot(normalize(vN), eye), 0.0), 2.5)) * (0.55 + 0.45 * smoothstep(0.35, 0.65, noise(vAt.xz * 1.4))); }
      #endif
      gl_FragColor = vec4(color, 1.0); }`;
  const FILM = `${Levels.NOISE} uniform sampler2D uColor; uniform vec2 uBulb, uCell; uniform vec3 uTint; uniform float uL, uEra, uAspect, uTime, uLean; varying vec2 vUv;
    float bayer(vec2 p) { vec2 q = mod(floor(p), 4.0); float v = 0.0; q = floor(q); vec2 lo = mod(q, 2.0), hi = floor(q / 2.0); v = mod(lo.x * 2.0 + lo.y * 3.0, 4.0) * 4.0 + mod(hi.x * 2.0 + hi.y * 3.0, 4.0); return v / 16.0; }
    void main() { vec2 v = vUv; vec3 c = texture2D(uColor, v).rgb; vec2 b = (v - uBulb) * vec2(uAspect, 1.0); float r = length(b), halo = exp(-r * r * 90.0) * 0.42 + exp(-r * 9.0) * (uEra < 1.5 ? 0.20 : 0.12); b.x += b.y * uLean; float down = -b.y, cone = smoothstep(0.0, 0.05, down) * smoothstep(1.0, 0.55, abs(b.x) / (0.09 + down * 0.95)) * exp(-down * 1.9);
      if (uEra > 0.5) c += uTint * uL * halo * (uEra < 1.5 ? 0.8 : 1.0);
      if (uEra > 1.5) c += uTint * uL * cone * (uEra > 2.5 ? 0.11 * (0.6 + 0.8 * noise(b * 7.0 + vec2(uTime * 0.25, uTime * 0.1))) : 0.030);
      if (uEra > 2.5) { vec2 g = v * vec2(uAspect, 1.0) * 26.0 + vec2(sin(uTime * 0.3 + v.y * 5.0), -uTime * 0.35), i = floor(g); float mote = smoothstep(0.13, 0.0, length(fract(g) - 0.25 - 0.5 * vec2(hash(i), hash(i + 7.0)))) * step(0.72, hash(i + 3.0)); c += uTint * uL * mote * (cone + halo * 0.3) * 1.6; }
      c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); float g = dot(c, vec3(0.3, 0.59, 0.11));
      if (uEra < 0.5) { c = mix(c, g * vec3(1.18, 0.96, 0.70), 0.42); c = floor(c * 15.0 + 0.5) / 15.0; }
      else if (uEra < 1.5) { c = mix(c, g * vec3(0.98, 1.05, 0.92), 0.30); c = floor(c * vec3(21.0, 28.0, 21.0) + bayer(v * uCell)) / vec3(21.0, 28.0, 21.0); }
      else { c = mix(vec3(g), c, uEra < 2.5 ? 1.08 : 1.22); c = mix(c, c * c * (3.0 - 2.0 * c), 0.45); }
      vec2 e = v - 0.5; if (uEra > 1.5) c *= 1.0 - dot(e, e) * 0.55; gl_FragColor = vec4(c, 1.0); }`;
  const LOOKS = [ // pixels: size of a drawn pixel on the page
    { pixels: 2.3, tint: [1.0, 0.70, 0.40], fill: [0.050, 0.046, 0.044] }, { pixels: 1.5, tint: [1.0, 0.90, 0.68], fill: [0.040, 0.050, 0.048] }, { pixels: 0, tint: [1.0, 0.86, 0.62], fill: [0.034, 0.050, 0.075] }, { pixels: 0, tint: [1.0, 0.66, 0.42], fill: [0.060, 0.034, 0.110] },
  ];

  let world = null, flat, quad, film;
  const v3 = (a) => new T.Vector3(...a);
  function build(parts) {
    world = HOUSES.map((_, k) => {
      const look = LOOKS[k], scene = new T.Scene(), root = new T.Group(), filter = k ? T.LinearFilter : T.NearestFilter; scene.background = new T.Color(0, 0, 0); scene.add(root);
      const shadow = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: true, samples: 0 }); shadow.depthTexture = new T.DepthTexture(1024, 1024, T.UnsignedIntType);
      const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: filter, magFilter: filter, samples: k > 1 ? 4 : 0 }), mirror = k === 3 ? new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }) : null;
      const uniforms = { uShadow: { value: shadow.depthTexture }, uMirror: { value: mirror?.texture || null }, uSee: { value: new T.Matrix4() }, uLamp: { value: new T.Vector3(0, 2.42, 0) }, uAim: { value: new T.Vector3(0, -1, 0) }, uTint: { value: v3(look.tint) }, uFill: { value: v3(look.fill) }, uL: { value: 1 }, uFlip: { value: 1 }, uSize: { value: new T.Vector2(1, 1) } };
      const material = (body) => new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: `#define ERA ${k}\n#define BODY ${body}\n${SHADE}`, uniforms });
      const room = material(0), skin = material(1), put = (name, parent, mat, away = [0, 0, 0]) => { const { geo, joint } = parts[name + k], o = new T.Mesh(geo, mat); o.frustumCulled = false; o.position.set(joint[0] - away[0], joint[1] - away[1], joint[2] - away[2]); parent.add(o); return o; };
      const it = { k, scene, root, shadow, target, mirror, uniforms, ready: false, eye: new T.PerspectiveCamera(28, 1, 0.5, 30), sun: new T.PerspectiveCamera(150, 1, 0.2, 9), bot: new T.Group(), head: new T.Group() };
      put('room', root, room); it.lamp = put('lamp', root, room); root.add(it.bot); it.body = put('body', it.bot, skin); const neck = parts[`head${k}`].joint; it.head.position.set(...neck); it.bot.add(it.head); put('head', it.head, skin, neck); it.eyes = put('eyes', it.head, skin, neck); it.right = put('right', it.bot, skin); it.left = put('left', it.bot, skin); return it;
    });
    flat = Object.assign(new T.Scene(), { eye: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) }); quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; flat.add(quad);
    film = new T.ShaderMaterial({ vertexShader: Levels.FULL, fragmentShader: FILM, depthTest: false, depthWrite: false, uniforms: { uColor: { value: null }, uBulb: { value: new T.Vector2() }, uCell: { value: new T.Vector2() }, uTint: { value: new T.Vector3() }, uL: { value: 1 }, uEra: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uLean: { value: 0 } } }); quad.material = film;
  }
  const spotted = new T.Vector3();
  function render(ctx, S) {
    const parts = Levels.load('caretaker'), r = GL.get(); if (!parts || !r) return false; if (!world) build(parts);
    const scale = Math.min(ctx.getTransform().a || 1, 2.2), panes = place(S), auto = r.autoClear, pw = Math.round(W * scale), ph = Math.round(VIEW * scale); r.autoClear = true;
    for (const it of world) {
      const { k, uniforms: u } = it, me = S.copies[k], q = S.look[k]; if (!me) continue; const look = LOOKS[k], wide = panes[k][1], t = k ? S.t : Math.floor(S.t * 10) / 10, jump = soft(q.hop) * Math.sin(q.hop * Math.PI);
      u.uL.value = q.L; it.lamp.rotation.z = q.sway; u.uLamp.value.set(Math.sin(q.sway) * 1.03, 3.45 - Math.cos(q.sway) * 1.03, 0); u.uAim.value.set(Math.sin(q.sway), -Math.cos(q.sway), 0);
      it.bot.position.set(-0.12, jump * 0.16, 0.22); it.bot.rotation.y = 0.22 + Math.sin(t * 0.7 + k) * 0.10; it.body.scale.y = 1 + Math.sin(t * 3 + k) * 0.008 - jump * 0.05; it.head.rotation.set(-0.30 * q.tilt + Math.sin(t * 1.7 + k * 2) * 0.03 + q.shade * 0.34, Math.sin(t * 0.9 + k) * 0.16, Math.sin(t * 1.1 + k) * 0.05); it.right.rotation.set(-0.35 - 0.12 * Math.sin(t * 1.3 + k) - jump * 1.2, 0, 0.05 + jump * 0.5); it.left.rotation.set(-0.15 - q.shade * 2.25 - jump * 1.3 + Math.sin(t * 1.9) * 0.04, 0, -0.05 + q.shade * 0.55 - jump * 0.5); it.eyes.scale.y = (S.t + k * 0.9) % 3.7 < 0.12 ? 0.12 : 1;
      if ((!it.ready || k > 1) && !window.Demo.art.patient()) { it.ready = true; it.sun.position.copy(u.uLamp.value); it.sun.up.set(0, 0, 1); it.sun.lookAt(spotted.copy(u.uLamp.value).add(u.uAim.value)); it.sun.updateMatrixWorld(); u.uSee.value.multiplyMatrices(it.sun.projectionMatrix, it.sun.matrixWorldInverse); it.lamp.visible = false; it.bot.visible = k > 1; u.uShadow.value = null; r.setRenderTarget(it.shadow); r.render(it.scene, it.sun); u.uShadow.value = it.shadow.depthTexture; it.lamp.visible = it.bot.visible = true; }
      const cell = look.pixels ? 1 / look.pixels : scale, tw = Math.max(8, Math.round(wide * cell)), th = Math.round(VIEW * cell); if (it.target.width !== tw || it.target.height !== th) it.target.setSize(tw, th); it.eye.aspect = wide / VIEW; it.eye.position.set(0.25 + Math.sin(S.t * 0.13) * 0.18, 1.62, 6.5); it.eye.lookAt(0, 1.40, 0); it.eye.updateProjectionMatrix(); it.eye.updateMatrixWorld();
      if (it.mirror) { const mw = Math.round(tw / 2), mh = Math.round(th / 2); if (it.mirror.width !== mw || it.mirror.height !== mh) it.mirror.setSize(mw, mh); u.uSize.value.set(tw, th); it.root.scale.y = -1; u.uFlip.value = -1; u.uMirror.value = null; r.setRenderTarget(it.mirror); r.render(it.scene, it.eye); it.root.scale.y = 1; u.uFlip.value = 1; u.uMirror.value = it.mirror.texture; }
      r.setRenderTarget(it.target); r.render(it.scene, it.eye);
    }
    r.setRenderTarget(null); r.setSize(pw, ph, false); r.autoClear = false; r.setScissorTest(true);
    for (const it of world) { if (!S.copies[it.k]) continue; const f = film.uniforms, [x, wide] = panes[it.k], px = Math.round(x * scale), pw2 = Math.round(wide * scale); spotted.copy(it.uniforms.uLamp.value).project(it.eye); f.uColor.value = it.target.texture; f.uBulb.value.set(spotted.x * 0.5 + 0.5, spotted.y * 0.5 + 0.5); f.uCell.value.set(it.target.width, it.target.height); f.uTint.value.copy(it.uniforms.uTint.value); f.uL.value = S.look[it.k].L; f.uEra.value = it.k; f.uAspect.value = wide / VIEW; f.uTime.value = S.t; f.uLean.value = Math.tan(S.look[it.k].sway); r.setViewport(px, 0, pw2, ph); r.setScissor(px, 0, pw2, ph); r.render(flat, flat.eye); }
    r.setScissorTest(false); r.setViewport(0, 0, pw, ph); r.autoClear = auto; ctx.drawImage(r.domElement, 0, 0, W, VIEW); return true;
  }

  // ---------------------------------------------------------------- the page
  const box = (ctx, [x, y, w, h], fill, line, r = 8, wide = 1.5) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = line; ctx.lineWidth = wide; ctx.stroke(); } };
  function draw(ctx, S, P, w, h) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h); const shown = render(ctx, S), panes = place(S), me = S.copies[S.on], house = HOUSES[S.on]; if (!shown) U.text(ctx, 'Lighting the basement', W / 2, 140, C.mute, 14, 'center');
    HOUSES.forEach((o, k) => {
      const [x, wide] = panes[k], c = S.copies[k], mid = x + wide / 2, on = k === S.on; ctx.fillStyle = C.bg; if (k) ctx.fillRect(x - 4, 0, 4, VIEW);
      if (!c) { box(ctx, [x + 3, 4, wide - 6, VIEW - 8], '#15171a', o.tone, 8, 1.2); U.text(ctx, '+', mid, 136, o.tone, 34, 'center'); U.text(ctx, 'Fork it', mid, 160, o.tone, 13.5, 'center'); return; }
      if (c.fights.length) { ctx.fillStyle = '#1a0f14a8'; ctx.fillRect(x, 0, wide, VIEW); U.text(ctx, 'Does not build', mid, 128, C.bad, wide > 180 ? 17 : 13.5, 'center'); U.text(ctx, `${c.fights.length} to settle`, mid, 149, C.ink, 13, 'center'); }
      if (on) { ctx.fillStyle = o.tone; ctx.fillRect(x, VIEW - 3, wide, 3); } U.text(ctx, o.name, mid, VIEW + 18, on ? o.tone : C.ink, 14.5, 'center'); U.text(ctx, o.year, mid, VIEW + 34, C.mute, 12.5, 'center');
    });
    // who was copied from whom
    S.copies.forEach((c, k) => { if (c?.parent == null) return; const a = panes[c.parent][0] + panes[c.parent][1] / 2, b = panes[k][0] + panes[k][1] / 2, far = k - c.parent > 1, y = far ? VIEW + 45 : VIEW + 13, x0 = far ? a : a + 40, x1 = far ? b : b - 40; ctx.strokeStyle = HOUSES[k].tone; ctx.lineWidth = 1.6; ctx.beginPath(); if (far) { ctx.moveTo(x0, y - 6); ctx.lineTo(x0, y); ctx.lineTo(x1, y); ctx.lineTo(x1, y - 5); } else { ctx.moveTo(x0, y); ctx.lineTo(x1, y); } ctx.stroke(); ctx.fillStyle = HOUSES[k].tone; ctx.beginPath(); if (far) { ctx.moveTo(x1, y - 9); ctx.lineTo(x1 - 4, y - 3); ctx.lineTo(x1 + 4, y - 3); } else { ctx.moveTo(x1 + 5, y); ctx.lineTo(x1 - 3, y - 4); ctx.lineTo(x1 - 3, y + 4); } ctx.fill(); });
    // the line of code
    const y = 344; ctx.fillStyle = C.bg2; ctx.fillRect(0, 326, W, 150); U.text(ctx, house.file, 14, y, C.mute, 13); let x = 92; for (const [part, tone] of [[house.code[0], C.ink], ...me.line.map((c, i) => [c, i === S.beat ? '#ffffff' : c === LINE[i] ? house.tone : C.yellow]), [house.code[1], C.ink]]) { U.text(ctx, part, x, y, tone, 13, 'left', U.MONO); ctx.font = U.font(13 * 1.06, 600, U.MONO); x += ctx.measureText(part).width; }
    const off = apart(S.copies, S.on); if (me.parent !== null) U.text(ctx, off ? `${off} not like ${HOUSES[me.parent].name}` : `same as ${HOUSES[me.parent].name}`, W - 14, y, off ? C.yellow : C.mute, 13, 'right');
    // a bar for each letter
    const tall = BAR.bottom - BAR.top, rise = (c) => Math.max(2, level(c) / 25 * tall); ctx.fillStyle = '#ffffff22'; ctx.fillRect(BAR.x, BAR.bottom - 12 / 25 * tall, N * BAR.step, 1);
    for (let i = 0; i < N; i++) {
      const c = me.line[i], left = BAR.x + i * BAR.step, live = i === S.beat, f = me.fights.find((o) => o.i === i), next = f && f === me.fights[0]; if (live) { ctx.fillStyle = '#ffffff14'; ctx.fillRect(left, BAR.top - 6, BAR.step, tall + 26); }
      if (f) { box(ctx, [left - 1, BAR.top - 6, BAR.step + 2, tall + 26], next ? '#5a2030' : '#2a1319', next ? '#ffffff' : C.bad, 5, next ? 2 : 1.2); for (const [v, dx, tone] of [[f.mine, 3, house.tone], [f.theirs, 14, HOUSES[me.parent].tone]]) { const up = rise(v); ctx.fillStyle = tone; ctx.fillRect(left + dx, BAR.bottom - up, 9, up); U.text(ctx, v, left + dx + 4.5, BAR.bottom + 15, tone, 12.5, 'center', U.MONO); } continue; }
      const up = rise(c), changed = c !== LINE[i]; ctx.globalAlpha = live ? 1 : 0.72; box(ctx, [left + 3, BAR.bottom - up, BAR.step - 6, up], live ? '#fff6dc' : changed ? C.yellow : house.tone, null, 3); ctx.globalAlpha = 1; U.text(ctx, c, left + BAR.step / 2, BAR.bottom + 15, live ? '#ffffff' : changed ? C.yellow : C.mute, 13, 'center', U.MONO);
    }
    // terms and buttons
    let root = S.on; if (root === 3) root = me.parent; U.text(ctx, S.on === 3 ? `Yours came from ${HOUSES[root].name}, so its terms came too.` : house.terms, 14, 497, C.mute, 13);
    const fresh = news(S.copies, S.on), can = fresh && !me.fights.length, parent = me.parent === null ? null : HOUSES[me.parent];
    const label = parent ? (fresh ? `Take ${fresh} from ${parent.name}` : `Nothing new in ${parent.name}`) : 'The original';
    const f = me.fights[0], row = f ? [[`Keep ${f.mine} from ${house.name}`, true, house.tone], [`Take ${f.theirs} from ${parent.name}`, true, parent.tone]] : [[label, can, parent?.tone || C.line], [S.on === 3 ? 'Delete your fork' : `Fork ${house.name}`, true, HOUSES[3].tone]];
    [...row, ['Put the line back', me.line.join('') !== LINE, C.ink]].forEach(([say, active, tone], k) => { const b = BUTTONS[k], main = (k === 0 && can) || (f && k < 2); box(ctx, b, main ? tone : C.bg2, active ? tone : C.line); U.text(ctx, say, b[0] + b[2] / 2, b[1] + 23, main ? C.bg : active ? C.ink : C.mute, 13.5, 'center'); });
    if (S.hand) U.pointer(ctx, S.hand.x, S.hand.y);
    const differ = S.copies.filter((c, k) => c && k && c.line.join('') !== S.copies[c.parent].line.join('')).length, note = S.note && S.t - S.told < 9 ? S.note : null;
    U.captions = me.fights.length ? [{ color: C.bad, caption: `Red pairs: ${house.name} and ${parent.name} both changed that letter after the copy. No tool can know which one you want, and until somebody chooses, the game does not build.` }] : [{ color: house.tone, caption: note || (differ ? `A fork is a copy, so a change to one lamp stays in one place. The more you change, the more there is to settle when the original moves on.` : 'The same 23 letters are in the published code of all three, so the lamps flicker together. a is dark, m is normal, z is about twice as bright, and the games play ten letters every second.') }];
  }

  define('engine-family-trees', {
    h: H, fidelity: 'playable', play: { controls: 'draw on the bars, tap a room', tap: 'Draw' },
    params: [{ k: 'rate', label: 'Letters per second', min: 2, max: 20, step: 1, v: 10 }],
    hint: 'Pick a room and draw on its bars. Only that lamp changes, because each codebase has its own copy of the line. Now change some letters in Quake, go to Half-Life and take them. Letters that only Quake changed come over by themselves. Where both changed the same letter, you have to choose. Then fork any of the three, and see whose terms come with it.',
    modelNote: 'The line of letters is the real one, and it is the same in the code id published for Quake and in the code Valve published for Half-Life and Source. The basement and the caretaker are made for this page and are in none of those games. Each room imitates the look of its time and runs none of the old code. Valve did not take updates from Quake letter by letter: the merge uses the rule that version control uses, on one line. The terms are shortened. Read the license itself before you build on one.',
    init, update, draw,
  });
})();
