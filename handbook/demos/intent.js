// Showing what the enemy will do. Pirates in paper boats have already chosen where to shoot and in what order. You are
// the wind: one push, one boat, one tile, and no weapon. With the lamp lit their plan lies on the water and the push can
// bend it, so they sink each other. With the lamp out it is the same night with the same boats, and you guess.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, H = 470, VIEW = 440; // the camera is set for VIEW, the rest is more water below
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- rules
  const COLS = 7, ROWS = 5, MAX = 6, HOME = { x: 3, y: 2 };
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const isHome = (x, y) => x === HOME.x && y === HOME.y;

  // Every boat fires once, in order, straight ahead, and hits the first thing in the way. A sunk boat never fires.
  function play(night, push, order = night.boats.keys()) {
    const at = night.boats.map((b, i) => (push && push.boat === i ? { ...b, x: b.x + DIRS[push.dir][0], y: b.y + DIRS[push.dir][1] } : b));
    const sunk = at.map(() => false), shots = [];
    let lost = 0;
    for (const boat of order) {
      const b = at[boat], [dx, dy] = DIRS[b.dir];
      let { x, y } = b, n = 0, hit = '', who = -1;
      while (!hit) {
        x += dx; y += dy; n++;
        who = at.findIndex((o, j) => j !== boat && !sunk[j] && o.x === x && o.y === y);
        hit = !inside(x, y) ? 'sea' : isHome(x, y) ? 'light' : who >= 0 ? 'boat' : night.rocks.some((r) => r.x === x && r.y === y) ? 'rock' : '';
      }
      shots.push({ boat, n, hit, who, stopped: sunk[boat] });
      if (sunk[boat]) continue;
      if (hit === 'boat') sunk[who] = true;
      if (hit === 'light') lost++;
    }
    return { at, shots, lost, sunk: sunk.filter(Boolean).length };
  }

  function canPush(night, { boat, dir }) {
    const x = night.boats[boat].x + DIRS[dir][0], y = night.boats[boat].y + DIRS[dir][1];
    return inside(x, y) && !isHome(x, y) && ![...night.rocks, ...night.boats].some((o) => o.x === x && o.y === y);
  }

  // Random boards, kept when doing nothing loses and every push that saves the light also makes a pirate sink a pirate.
  function makeNight(number, count) {
    const threats = number === 1 ? 1 : 2, boats = number === 1 ? Math.min(3, count) : count, random = U.rng(number * 77 + count);
    for (;;) {
      const used = new Set([HOME.y * COLS + HOME.x, (HOME.y - 1) * COLS + HOME.x]); // the tower hides the tile behind it
      const spot = () => { for (;;) { const k = Math.floor(random() * COLS * ROWS); if (!used.has(k)) { used.add(k); return { x: k % COLS, y: Math.floor(k / COLS) }; } } };
      const night = { boats: Array.from({ length: boats }, () => ({ ...spot(), dir: Math.floor(random() * 4) })), rocks: [spot(), spot()] };
      if (night.boats.some((b) => !inside(b.x + DIRS[b.dir][0], b.y + DIRS[b.dir][1]))) continue;
      // beside the lighthouse a line is too short to read, so no boat starts there on the first night and only one after that
      if (night.boats.filter((b) => Math.abs(b.x - HOME.x) + Math.abs(b.y - HOME.y) === 1).length >= threats) continue;
      const still = play(night);
      if (still.lost !== threats) continue;
      const pushes = night.boats.flatMap((_, boat) => DIRS.map((_, dir) => ({ boat, dir }))).filter((p) => canPush(night, p));
      const good = pushes.filter((p) => !play(night, p).lost), tricks = good.filter((p) => play(night, p).sunk > still.sunk);
      if (tricks.length && (threats === 1 || (good.length <= 2 && tricks.length === good.length))) return { ...night, number, pushes, good, tricks };
    }
  }

  // ---------------------------------------------------------------- one take: everything after the push is a function of its time, so it can run backwards
  const HOP = 0.12;
  function film(night, push, lit) {
    const take = play(night, push);
    take.push = push; take.lit = lit; take.fall = Infinity; take.burn = night.boats.map(() => Infinity);
    let t = 0.55;
    for (const shot of take.shots) {
      if (shot.stopped || take.fall < Infinity) { shot.turn = shot.fire = shot.land = Infinity; continue; }
      shot.turn = t; shot.fire = t += lit ? 0.1 : 0.34; shot.land = t += shot.n * HOP;
      if (shot.hit === 'boat') take.burn[shot.who] = t;
      if (shot.hit === 'light') take.fall = t;
      t += shot.hit === 'boat' ? 0.6 : 0.25;
    }
    take.end = t + (take.fall < Infinity ? 1.2 : 0.5);
    return take;
  }

  // ---------------------------------------------------------------- shaders
  const COMMON = `
    uniform float uTime, uDawn, uFlip, uBeam, uExpose; uniform vec4 uLamp; uniform vec3 uLampTint;
    uniform vec4 uFlash[4]; uniform vec3 uFlashTint[4];
    const vec3 MOON = vec3(0.30, 0.50, -0.81);
    // The sea falls away behind the board, so a camera that looks down still sees a horizon.
    vec3 bend(vec3 p) { float far = max(0.0, -p.z - 1.8); p.y -= far * far * 0.062; return p; }
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 heaven(float h) {
      vec3 night = mix(vec3(0.050, 0.120, 0.200), vec3(0.008, 0.016, 0.052), smoothstep(0.0, 0.7, h));
      vec3 dawn = mix(mix(vec3(1.15, 0.52, 0.26), vec3(0.62, 0.30, 0.36), smoothstep(0.0, 0.35, h)), vec3(0.12, 0.17, 0.36), smoothstep(0.25, 1.0, h));
      return mix(night, dawn, uDawn);
    }
    float sweep(vec2 d) { return smoothstep(0.950, 0.996, abs(dot(normalize(d + 1e-4), vec2(cos(uBeam), sin(uBeam))))); }
    vec3 lamplight(vec3 p) { vec2 d = p.xz - uLamp.xz; float far = length(d); return uLampTint * uLamp.w * (0.42 / (0.5 + far * far) + 0.05 + sweep(d) * 1.25 / (1.0 + far * 0.30)); }`;
  const FRAG = `${COMMON}
    vec3 finish(vec3 c) { c = max(c, 0.0) * uExpose; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; }`;

  const PAPER_VERT = `${COMMON}
    attribute vec3 tint, fold; attribute vec2 more;
    uniform vec3 uPlace, uTurn; uniform vec3 uFall;
    varying vec3 vWorld, vNormal, vTint, vFold, vOwn; varying float vGlow;
    void main() {
      vec3 p = position, n = normal; vOwn = position;
      if (more.y > 1.5) { p.z += sin(p.x * 16.0 + uTime * 9.0) * 0.035 * smoothstep(0.0, -0.25, p.x); }
      else if (more.y > 0.5) {
        float c = cos(uFall.z), s = sin(uFall.z); vec2 d = uFall.xy; vec3 q = p - vec3(0.0, 0.52, 0.0);
        float along = dot(q.xz, d), up = q.y, na = dot(n.xz, d), nu = n.y;
        q.xz += d * (along * c + up * s - along); q.y = up * c - along * s; p = q + vec3(0.0, 0.52, 0.0) + vec3(d.x, -0.7, d.y) * 0.22 * smoothstep(0.6, 1.9, uFall.z);
        n.xz += d * (na * c + nu * s - na); n.y = nu * c - na * s;
      }
      float c = cos(uTurn.z), s = sin(uTurn.z); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
      c = cos(uTurn.y); s = sin(uTurn.y); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
      c = cos(uTurn.x); s = sin(uTurn.x); p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
      p += uPlace; vWorld = p; vNormal = n; vTint = tint; vFold = fold; vGlow = more.x;
      p.y *= uFlip;
      gl_Position = projectionMatrix * viewMatrix * vec4(bend(p), 1.0);
    }`;
  const PAPER_FRAG = `${FRAG}
    uniform float uBurn, uShine; uniform vec3 uGlow;
    varying vec3 vWorld, vNormal, vTint, vFold, vOwn; varying float vGlow;
    void main() {
      if (uFlip < 0.0 && vWorld.y < 0.0) discard;
      float eaten = noise(vOwn.xy * 9.0 + vOwn.z * 7.0) * 0.55 + noise(vOwn.xy * 26.0 + 3.0) * 0.20 + (vOwn.x + 0.5) * 0.35 - uBurn;
      if (eaten < 0.0) discard;
      vec3 V = normalize(vec3(cameraPosition.x, cameraPosition.y * uFlip, cameraPosition.z) - vWorld), N = normalize(vNormal);
      if (dot(N, V) < 0.0) N = -N;
      vec3 color = vTint * (0.86 + 0.28 * noise(vOwn.xy * 70.0 + vOwn.z * 53.0));
      float edge = min(vFold.x, min(vFold.y, vFold.z)), crease = 1.0 - smoothstep(0.0, 1.3 * fwidth(edge) + 1e-4, edge);
      color = mix(color, color * 1.7 + 0.03, crease * 0.45);
      float up = N.y * 0.5 + 0.5;
      vec3 light = mix(mix(vec3(0.050, 0.075, 0.130), vec3(0.130, 0.210, 0.360), up), mix(vec3(0.50, 0.32, 0.30), vec3(0.75, 0.62, 0.66), up), uDawn);
      // paper is thin: light from behind comes through
      float moon = dot(N, MOON); light += mix(vec3(0.42, 0.62, 0.95), vec3(2.2, 1.15, 0.62), uDawn) * (max(moon, 0.0) + 0.30 * max(-moon, 0.0));
      vec3 L = normalize(uLamp.xyz - vWorld); float lamp = dot(N, L); light += lamplight(vWorld) * (max(lamp, 0.0) + 0.35 * max(-lamp, 0.0) + 0.25);
      for (int k = 0; k < 4; k++) { vec3 d = uFlash[k].xyz - vWorld; light += uFlashTint[k] * uFlash[k].w * (0.35 + 0.65 * abs(dot(N, normalize(d)))) / (0.10 + dot(d, d)); }
      vec3 lit = color * light + color * uGlow * vGlow * uShine;
      float hot = 1.0 - smoothstep(0.0, 0.10, eaten), burnt = 1.0 - smoothstep(0.02, 0.34, eaten);
      if (uBurn > 0.0) lit = mix(lit, lit * 0.12, burnt) + vec3(4.2, 1.15, 0.18) * hot;
      gl_FragColor = vec4(finish(lit * smoothstep(-0.10, 0.10, vWorld.y + 0.06)), 1.0);
    }`;

  const SEA_VERT = `${COMMON} varying vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(bend(position), 1.0); }`;
  const SEA_FRAG = `${FRAG}
    varying vec3 vWorld;
    uniform sampler2D uRipple, uMirror; uniform vec2 uSize; uniform vec4 uPath[${MAX}], uPathTint[${MAX}], uRing[8], uSolid[9]; uniform float uGrid, uEnd[${MAX}];
    void main() {
      vec2 p = vWorld.xz;
      vec4 a = texture2D(uRipple, p * 0.23 + uTime * vec2(0.010, 0.016)), b = texture2D(uRipple, p.yx * 0.61 + uTime * vec2(-0.024, 0.015));
      vec2 slope = (a.xy - 0.5) * 0.45 + (b.yx - 0.5) * 0.42; float crest = a.z * 0.55 + b.z * 0.45, foam = 0.0;
      for (int k = 0; k < 8; k++) { vec2 d = p - uRing[k].xy; float far = length(d), age = uRing[k].z, wave = exp(-pow((far - age * 0.85) * 9.0, 2.0)) * uRing[k].w; slope += d / (far + 1e-3) * wave * 0.8; foam += wave * 0.55; }
      for (int k = 0; k < 9; k++) if (uSolid[k].w > 0.0) {
        vec2 d = p - uSolid[k].xy; float far = length(d) - uSolid[k].z;
        slope += d / (length(d) + 1e-3) * sin(far * 34.0 - uTime * 4.0) * exp(-max(far, 0.0) * 7.0) * 0.22 * uSolid[k].w;
        foam += smoothstep(0.05 + 0.05 * crest, 0.0, abs(far - 0.03 - 0.05 * sin(uTime * 1.3 + float(k)) * crest)) * 0.55 * uSolid[k].w;
      }
      vec3 V = normalize(cameraPosition - bend(vWorld)); float back = max(0.0, -p.y - 1.8);
      vec3 N = normalize(vec3(-slope.x * 0.55, 1.0, -slope.y * 0.55 - back * 0.124));
      float facing = max(dot(N, V), 0.0), shine = 0.07 + 0.80 * pow(1.0 - facing, 3.2);
      vec3 R = reflect(-V, N);
      vec3 deep = mix(vec3(0.004, 0.022, 0.044), vec3(0.030, 0.062, 0.115), uDawn), sheen = mix(vec3(0.006, 0.036, 0.062), vec3(0.20, 0.115, 0.125), uDawn);
      vec3 color = mix(deep, sheen, smoothstep(0.30, 0.80, crest)) + heaven(clamp(R.y * 0.9, 0.0, 1.0)) * shine;
      float glint = texture2D(uRipple, p * 1.35 + uTime * vec2(0.05, -0.03)).z * 0.5 + b.z * 0.5;
      // the path the moon draws on the water
      float aside = (p.x - cameraPosition.x) / (cameraPosition.z - p.y) - 0.118;
      color += mix(vec3(0.62, 0.86, 1.15), vec3(2.6, 1.2, 0.50), uDawn) * exp(-aside * aside * 900.0) * smoothstep(0.52, 0.72, glint) * smoothstep(0.2, 6.0, -p.y) * 0.9;
      color += lamplight(vWorld) * (0.040 + 0.05 * smoothstep(0.40, 0.75, crest) + 0.42 * smoothstep(0.56, 0.74, glint));
      for (int k = 0; k < 4; k++) { vec2 d = uFlash[k].xz - p; color += uFlashTint[k] * uFlash[k].w * (0.05 + 0.40 * crest) / (0.16 + dot(d, d) * 1.6); }
      vec4 m = texture2D(uMirror, gl_FragCoord.xy / uSize + slope * vec2(0.030, 0.055)); vec3 seen = pow(m.rgb, vec3(2.2));
      color = mix(color, color * 0.35 + seen * 0.62, m.a * 0.85);
      // their plan, painted on the water
      vec2 q = p + slope * 0.06;
      for (int k = 0; k < ${MAX}; k++) if (uPathTint[k].a > 0.0) {
        vec2 from = uPath[k].xy, run = uPath[k].zw - from; float len = length(run) + 1e-3, t = clamp(dot(q - from, run) / (len * len), 0.0, 1.0), d = length(q - from - run * t);
        float flow = 0.65 + 0.35 * sin(t * len * 6.283 - uTime * 7.0);
        color += uPathTint[k].rgb * uPathTint[k].a * (exp(-d * d * 420.0) * 0.95 * flow + exp(-d * d * 30.0) * 0.20);
        float ring = length(q - uPath[k].zw) - 0.34 - 0.03 * sin(uTime * 6.0); color += uPathTint[k].rgb * uPathTint[k].a * exp(-ring * ring * 900.0) * 0.8 * uEnd[k];
      }
      vec2 g = abs(fract(q) - 0.5); float line = max(fwidth(q.x), 0.012), mark = max(smoothstep(line, 0.0, g.x) * step(g.y, 0.085), smoothstep(line, 0.0, g.y) * step(g.x, 0.085));
      color += vec3(0.20, 0.42, 0.50) * mark * uGrid * step(abs(p.x), 3.6) * step(abs(p.y), 2.6);
      color = mix(color, mix(vec3(0.40, 0.55, 0.66), vec3(0.95, 0.78, 0.68), uDawn) * (0.30 + 0.5 * uDawn) + lamplight(vWorld) * 0.4, clamp(foam, 0.0, 1.0) * 0.75);
      color = mix(color, heaven(0.0) * 0.9, smoothstep(5.0, 11.0, -p.y) * 0.85);
      gl_FragColor = vec4(finish(color), 1.0);
    }`;

  const SKY_VERT = `varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.999, 1.0); }`;
  const SKY_FRAG = `${FRAG} varying vec2 vAt; uniform float uHorizon;
    void main() {
      vec2 px = vec2(vAt.x * ${W}.0, (vAt.y - uHorizon) * ${H}.0); float h = clamp(px.y / 74.0, 0.0, 1.0);
      vec3 color = heaven(h);
      float star = hash(floor(px / 1.4)); color += step(0.9965, star) * (0.65 + 0.35 * sin(uTime * 2.0 + star * 4000.0)) * vec3(0.55, 0.62, 0.75) * (1.0 - uDawn) * smoothstep(0.05, 0.4, h);
      float bank = noise(px * vec2(0.016, 0.075) + uTime * vec2(0.02, 0.0)) * 0.65 + noise(px * vec2(0.045, 0.19) + 9.0) * 0.35;
      color = mix(color, mix(vec3(0.075, 0.135, 0.215), vec3(1.25, 0.62, 0.42), uDawn), smoothstep(0.50, 0.72, bank) * 0.7 * (1.0 - h * 0.4));
      vec2 m = px - vec2(${(W * 0.655).toFixed(1)}, 41.0); float r = length(m), wane = length(m - vec2(-6.5, 3.5));
      color += mix(vec3(0.22, 0.34, 0.52), vec3(0.9, 0.42, 0.2), uDawn) * exp(-max(r - 17.0, 0.0) * 0.055) * 0.55;
      // a paper moon on a thread
      vec3 face = mix(vec3(0.95, 0.90, 0.74), vec3(1.6, 0.95, 0.62), uDawn) * (0.80 + 0.30 * noise(m * 0.35 + 3.0));
      color = mix(color, face, smoothstep(17.6, 16.4, r) * smoothstep(14.4, 15.6, wane)); color = mix(color, face * 0.4, smoothstep(0.9, 0.3, abs(m.x - 7.0)) * step(15.0, m.y) * 0.6);
      gl_FragColor = vec4(finish(color), 1.0);
    }`;

  const BEAM_VERT = `${COMMON} varying vec2 vAt;
    void main() {
      float a = uBeam + position.z * 3.14159, s = position.x; vec3 dir = normalize(vec3(cos(a), -0.115, sin(a))), p = uLamp.xyz + dir * s * 7.5;
      p += normalize(cross(dir, normalize(cameraPosition - uLamp.xyz))) * position.y * (0.05 + s * 0.52); vAt = vec2(s, position.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(bend(p), 1.0);
    }`;
  const BEAM_FRAG = `${FRAG} varying vec2 vAt;
    void main() { float across = 1.0 - vAt.y * vAt.y, dust = 0.75 + 0.5 * noise(vec2(vAt.x * 16.0 - uTime * 0.6, vAt.y * 2.5 + uTime * 0.2));
      gl_FragColor = vec4(uLampTint * uLamp.w * across * across * dust * pow(1.0 - vAt.x, 1.5) * 0.62, 0.0); }`;

  // One quad per sprite. The matrix of each instance holds place + size, color + alpha, and kind, turn, solidity.
  const SPRITE_VERT = `${COMMON} varying vec2 vAt; varying vec4 vTint; varying vec2 vKind;
    void main() {
      vec4 a = instanceMatrix[0], k = instanceMatrix[2]; vTint = instanceMatrix[1]; vKind = k.xz; vAt = position.xy;
      vec3 p = a.xyz; p.y *= uFlip; vec4 v = viewMatrix * vec4(bend(p), 1.0);
      float c = cos(k.y), s = sin(k.y); vec2 q = position.xy * vec2(1.0, k.w); v.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * a.w;
      if (k.x < 0.5) v.xyz *= 1.0 - (a.w * 0.8 + 0.1) / length(v.xyz);
      gl_Position = projectionMatrix * v;
    }`;
  const SPRITE_FRAG = `${FRAG} varying vec2 vAt; varying vec4 vTint; varying vec2 vKind;
    void main() {
      float r = length(vAt), a = vKind.x < 0.5 ? pow(max(1.0 - r, 0.0), 2.2) : vKind.x < 1.5 ? smoothstep(1.0, 0.72, r) : vKind.x < 2.5 ? 1.0 : smoothstep(1.0, 0.25, r + 0.45 * (noise(vAt * 2.3 + vTint.a * 7.0 + vKind.y * 5.0) - 0.5));
      a *= vTint.a; if (a < 0.004) discard;
      gl_FragColor = vec4(vTint.rgb * a, a * min(vKind.y, 1.0));
    }`;

  // ---------------------------------------------------------------- folded paper
  const linear = (hex) => [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2);
  const TINT = Object.fromEntries(Object.entries({ red: '#c93a2c', wine: '#8c2230', inner: '#f08a4a', black: '#1d1a24', cream: '#f4ead2', teal: '#2c7d86', deep: '#1d4f5c', stone: '#66707f', slate: '#454d5e', moss: '#4f8a62', amber: '#ffb950', wood: '#6a4636' }).map(([k, v]) => [k, linear(v)]));

  class Fold {
    data = { position: [], normal: [], tint: [], fold: [], more: [] };
    // glow = one number, or one for each corner. open = corners whose opposite edge has no crease
    tri(a, b, c, tint, { glow = 0, part = 0, open = [] } = {}) {
      const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n) || 1;
      [a, b, c].forEach((p, k) => {
        this.data.position.push(...p); this.data.normal.push(n[0] / len, n[1] / len, n[2] / len); this.data.tint.push(...tint);
        this.data.fold.push(...[0, 1, 2].map((e) => (open.includes(e) || e === k ? 1 : 0))); this.data.more.push(glow[k] ?? glow, part);
      });
      return this;
    }
    quad(a, b, c, d, tint, { glow = 0, part } = {}) {
      const g = Array.isArray(glow) ? glow : [glow, glow, glow, glow];
      return this.tri(a, b, c, tint, { glow: [g[0], g[1], g[2]], part, open: [1] }).tri(a, c, d, tint, { glow: [g[0], g[2], g[3]], part, open: [2] });
    }
    // A ring of folded faces round the vertical axis.
    ring(n, r0, y0, r1, y1, tint, o = {}, wobble = () => 1) {
      const at = (k, r, y, row) => { const a = (k % n) / n * Math.PI * 2 + 0.2, s = r * wobble(k % n, row); return [Math.cos(a) * s, y, Math.sin(a) * s]; };
      for (let k = 0; k < n; k++) { const t = Array.isArray(tint[0]) ? tint[k % tint.length] : tint; if (r1 < 1e-3) this.tri(at(k, r0, y0, 0), at(k + 1, r0, y0, 0), [0, y1, 0], t, o); else this.quad(at(k, r0, y0, 0), at(k + 1, r0, y0, 0), at(k + 1, r1, y1, 1), at(k, r1, y1, 1), t, o); }
      return this;
    }
    build() {
      const geometry = new T.BufferGeometry();
      for (const [name, list] of Object.entries(this.data)) geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(list), name === 'more' ? 2 : 3));
      return geometry;
    }
  }

  function boatPaper() {
    const f = new Fold(), { red, wine, inner, black, cream } = TINT, bow = [0.47, 0.31, 0], stern = [-0.43, 0.28, 0], floor = [0, 0.09, 0], top = [0, 0.60, 0];
    for (const s of [1, -1]) {
      const rim = [0, 0.185, 0.205 * s], keel = [0, -0.03, 0.11 * s], fore = [0.31, -0.03, 0], aft = [-0.29, -0.03, 0], fin = [0, 0.10, 0.085 * s];
      f.quad(fore, bow, rim, keel, red, { glow: [0, 0.05, 0.26, 0.05] }).quad(aft, stern, rim, keel, wine, { glow: [0, 0.05, 0.26, 0.05] });
      f.tri(bow, rim, floor, inner, { glow: [0.1, 0.45, 1.5] }).tri(stern, rim, floor, inner, { glow: [0.1, 0.45, 1.5] });
      f.tri([0.24, 0.17, 0], top, fin, red, { glow: [0.25, 0.02, 1.1] }).tri([-0.24, 0.17, 0], top, fin, wine, { glow: [0.25, 0.02, 1.1] });
      // an eye on each side of the bow
      const eye = (x, y, r, tint, out) => { const at = (dx, dy) => [x + dx, y + dy, (0.205 - 0.205 * (x + dx) / 0.47 + out - 0.055 * (0.2 - y - dy)) * s]; f.quad(at(-r, -r * 0.2), at(0, -r), at(r, r * 0.35), at(-r * 0.5, r * 0.75), tint, { glow: out > 0.012 ? 0 : 0.5 }); };
      eye(0.225, 0.155, 0.062, cream, 0.012); eye(0.238, 0.15, 0.03, black, 0.018);
    }
    const tube = (x0, x1, r, tint) => { for (let k = 0; k < 6; k++) { const at = (j, x) => { const a = j / 6 * Math.PI * 2; return [x, 0.275 + (x - 0.3) * 0.12 + Math.sin(a) * r, Math.cos(a) * r]; }; f.quad(at(k, x0), at(k + 1, x0), at(k + 1, x1), at(k, x1), tint); } };
    tube(0.27, 0.58, 0.044, black); tube(0.55, 0.60, 0.056, cream);
    f.quad([-0.007, 0.56, 0], [0.007, 0.56, 0], [0.007, 0.90, 0], [-0.007, 0.90, 0], TINT.wood);
    const flag = { part: 2 };
    f.quad([0, 0.70, 0], [0, 0.89, 0], [-0.27, 0.86, 0], [-0.22, 0.72, 0], black, flag);
    for (const z of [0.004, -0.004]) f.quad([-0.075, 0.765, z], [-0.075, 0.845, z], [-0.15, 0.84, z], [-0.15, 0.765, z], cream, flag).quad([-0.09, 0.742, z], [-0.09, 0.765, z], [-0.135, 0.765, z], [-0.135, 0.742, z], cream, flag).quad([-0.088, 0.79, z * 2], [-0.088, 0.812, z * 2], [-0.108, 0.812, z * 2], [-0.108, 0.79, z * 2], black, flag).quad([-0.118, 0.79, z * 2], [-0.118, 0.812, z * 2], [-0.138, 0.812, z * 2], [-0.138, 0.79, z * 2], black, flag);
    return f.build();
  }

  const crumple = (seed, amount) => (k, row) => 1 - amount / 2 + amount * U.hash(k, row, seed);
  function lighthousePaper() {
    const f = new Fold(), { stone, slate, moss, cream, teal, deep, amber, black, wood } = TINT, n = 12, up = { part: 1 };
    f.ring(9, 0.50, -0.2, 0.45, 0.09, [stone, slate], {}, crumple(4, 0.24)).ring(9, 0.45, 0.09, 0.30, 0.19, [moss, stone, moss], {}, (k, row) => crumple(4, 0.24)(k, row + 1)).ring(9, 0.30, 0.19, 0, 0.21, moss, {}, (k) => crumple(4, 0.24)(k, 2));
    const r = (y) => 0.205 - 0.075 * (y - 0.18);
    f.ring(n, r(0.18) + 0.03, 0.17, r(0.24) + 0.02, 0.24, slate).ring(n, r(0.24), 0.24, r(0.52), 0.52, cream);
    [[0.52, 0.72, teal], [0.72, 0.94, cream], [0.94, 1.12, teal], [1.12, 1.26, cream]].forEach(([a, b, tint]) => f.ring(n, r(a), a, r(b), b, tint, up));
    f.ring(n, 0.13, 1.26, 0.215, 1.29, deep, up).ring(n, 0.215, 1.29, 0.215, 1.325, black, up).ring(n, 0.215, 1.325, 0, 1.33, deep, up);
    f.ring(8, 0.108, 1.33, 0.108, 1.52, amber, { ...up, glow: 7 }).ring(8, 0.17, 1.52, 0.05, 1.67, teal, up).ring(8, 0.05, 1.67, 0, 1.76, deep, up);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), at = (w, y) => [c * 0.112 - s * w, y, s * 0.112 + c * w]; f.quad(at(-0.009, 1.33), at(0.009, 1.33), at(0.009, 1.52), at(-0.009, 1.52), black, up); }
    const pane = (y, w, h, tint, o) => f.quad([-w, y, r(y) + 0.004], [w, y, r(y) + 0.004], [w, y + h, r(y + h) + 0.004], [-w, y + h, r(y + h) + 0.004], tint, o);
    pane(0.24, 0.045, 0.14, wood); pane(0.60, 0.024, 0.07, amber, { ...up, glow: 3 }); pane(0.99, 0.022, 0.06, amber, { ...up, glow: 3 });
    // the keeper's hut
    const x0 = -0.40, x1 = -0.17, z0 = 0.02, z1 = 0.20, y0 = 0.10, y1 = 0.29, ym = 0.39, zm = 0.11;
    f.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cream).quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], cream).tri([x0, y1, z0], [x0, y1, z1], [x0, ym, zm], cream).tri([x1, y1, z0], [x1, y1, z1], [x1, ym, zm], cream).quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], cream);
    f.quad([x0 - 0.02, y1 - 0.02, z1 + 0.02], [x1 + 0.02, y1 - 0.02, z1 + 0.02], [x1 + 0.02, ym, zm], [x0 - 0.02, ym, zm], teal).quad([x0 - 0.02, y1 - 0.02, z0 - 0.02], [x1 + 0.02, y1 - 0.02, z0 - 0.02], [x1 + 0.02, ym, zm], [x0 - 0.02, ym, zm], deep);
    f.quad([x0 + 0.07, y0 + 0.07, z1 + 0.003], [x0 + 0.13, y0 + 0.07, z1 + 0.003], [x0 + 0.13, y0 + 0.13, z1 + 0.003], [x0 + 0.07, y0 + 0.13, z1 + 0.003], amber, { glow: 3 });
    return f.build();
  }
  function rockPaper(seed) {
    const f = new Fold(), { stone, slate } = TINT, w = (row) => (k, r) => crumple(seed, 0.42)(k, r + row);
    return f.ring(7, 0.40, -0.2, 0.36, 0.10, [stone, slate], {}, w(0)).ring(7, 0.36, 0.10, 0.20, 0.36, [slate, stone, stone], {}, w(1)).ring(7, 0.20, 0.36, 0, 0.44, stone, {}, w(2)).build();
  }

  // Waves that repeat at the edges: a sum of sines with whole numbers of periods. Slope in red and green, height in blue.
  function ripples() {
    const n = 128, data = new Uint8Array(n * n * 4), random = U.rng(11), waves = Array.from({ length: 34 }, () => { const a = (random() - 0.5) * 2.3 + 0.5, k = 2 + random() * 11; return [Math.round(Math.sin(a) * k), Math.round(Math.cos(a) * k), random() * 6.28, 1 / (1 + k * 0.42)]; });
    for (let y = 0, at = 0; y < n; y++) for (let x = 0; x < n; x++, at += 4) {
      let h = 0, dx = 0, dy = 0;
      for (const [kx, ky, phase, tall] of waves) { const u = (kx * x + ky * y) / n * Math.PI * 2 + phase, c = Math.cos(u) * tall * 0.09; h += Math.sin(u) * tall; dx += c * kx; dy += c * ky; }
      data[at] = clamp(128 + dx * 62, 0, 255); data[at + 1] = clamp(128 + dy * 62, 0, 255); data[at + 2] = clamp(128 + h * 48, 0, 255); data[at + 3] = 255;
    }
    const texture = new T.DataTexture(data, n, n);
    texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true;
    return texture;
  }

  // ---------------------------------------------------------------- stage: one set of meshes for every run
  const SPRITES = 900, LAMP = [0, 1.43, 0];
  const across = (x) => x - HOME.x, down = (y) => y - HOME.y;
  let stage;
  function open() {
    if (stage) return stage;
    if (!T || !GL.ok()) return null;
    const shared = { uTime: { value: 0 }, uDawn: { value: 0 }, uFlip: { value: 1 }, uBeam: { value: 0 }, uExpose: { value: 1 }, uLamp: { value: new Float32Array([...LAMP, 1]) }, uLampTint: { value: new Float32Array(3) }, uFlash: { value: new Float32Array(16) }, uFlashTint: { value: new Float32Array(12) } };
    const paper = () => new T.ShaderMaterial({ vertexShader: PAPER_VERT, fragmentShader: PAPER_FRAG, side: T.DoubleSide, uniforms: { ...shared, uPlace: { value: new Float32Array(3) }, uTurn: { value: new Float32Array(3) }, uFall: { value: new Float32Array(3) }, uBurn: { value: 0 }, uShine: { value: 1 }, uGlow: { value: new Float32Array([1.5, 0.72, 0.26]) } } });
    const scene = new T.Scene(), add = (geometry, material, order = 0) => { const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); return mesh; };
    const ground = new T.PlaneGeometry(44, 32, 1, 96); ground.rotateX(-Math.PI / 2); ground.translate(0, 0, -7);
    const mirror = new T.WebGLRenderTarget(4, 4, { depthBuffer: true, samples: 0 });
    const water = { ...shared, uRipple: { value: ripples() }, uMirror: { value: mirror.texture }, uSize: { value: new Float32Array(2) }, uPath: { value: new Float32Array(MAX * 4) }, uPathTint: { value: new Float32Array(MAX * 4) }, uEnd: { value: new Float32Array(MAX) }, uRing: { value: new Float32Array(32) }, uSolid: { value: new Float32Array(36) }, uGrid: { value: 1 } };
    const dome = { ...shared, uHorizon: { value: 0.85 } };
    const sky = add(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: dome, depthTest: false, depthWrite: false }), -2);
    const sea = add(ground, new T.ShaderMaterial({ vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, uniforms: water }), 1);
    const hull = boatPaper(), tower = add(lighthousePaper(), paper()), rocks = [3, 8].map((seed) => add(rockPaper(seed), paper())), boats = Array.from({ length: MAX }, () => add(hull, paper()));
    const ray = new T.BufferGeometry(), strip = [];
    for (const side of [0, 1]) for (let k = 0; k < 16; k++) { const a = k / 16, b = (k + 1) / 16; for (const [s, v] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]]) strip.push(s, v, side); }
    ray.setAttribute('position', new T.BufferAttribute(new Float32Array(strip), 3));
    const glass = { transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide };
    const beam = add(ray, new T.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: shared, ...glass }), 3);
    const sprites = new T.InstancedMesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: shared, ...glass }), SPRITES);
    sprites.frustumCulled = false; sprites.renderOrder = 4; scene.add(sprites);
    const camera = new T.PerspectiveCamera(LENS, W / VIEW, 0.5, 60); camera.setViewOffset(W, VIEW, 0, 0, W, H);
    return (stage = { shared, water, dome, scene, mirror, sky, sea, tower, rocks, boats, beam, sprites, camera, sharp: 1.6, slow: 0, last: 0 });
  }

  const LENS = 26.5, EYE = [0, 9.6, 9.4], LOOK = [0, 0, -0.52];
  const drop = (z) => { const far = Math.max(0, -z - 1.8); return far * far * 0.062; };
  // Without WebGL there is still a camera, so that the rules and the pointer work the same.
  const basis = (() => { const f = LOOK.map((v, k) => v - EYE[k]), len = Math.hypot(...f), [, fy, fz] = f.map((v) => v / len); return { fy, fz, zoom: 1 / Math.tan((LENS / 2) * Math.PI / 180) }; })();
  // World point to canvas pixel.
  function project(x, y, z) {
    const dy = y - drop(z) - EYE[1], dz = z - EYE[2], depth = dy * basis.fy + dz * basis.fz, up = -dy * basis.fz + dz * basis.fy, k = basis.zoom * VIEW / 2 / depth;
    return [W / 2 + (x - EYE[0]) * k, VIEW / 2 - up * k];
  }
  const HORIZON = Math.min(...Array.from({ length: 80 }, (_, k) => project(0, 0, -k * 0.25)[1]));

  // ---------------------------------------------------------------- sprites and effects, all from their age
  let count = 0;
  function sprite(x, y, z, size, tint, alpha, kind = 0, turn = 0, solid = 0, tall = 1) {
    if (count >= SPRITES || alpha <= 0.004 || size <= 0) return;
    stage.sprites.instanceMatrix.array.set([x, y, z, size, tint[0], tint[1], tint[2], alpha, kind, turn, solid, tall, 0, 0, 0, 1], count++ * 16);
  }
  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  const GOLD = [1, 0.70, 0.30], DREAD = [1, 0.13, 0.07], FIRE = [1, 0.62, 0.22], HOT = [1, 0.9, 0.62], SMOKE = [0.10, 0.11, 0.15], SPRAY = [0.72, 0.86, 0.95];
  const SCRAPS = { boat: ['#d8402f', '#8c2230', '#f08a4a', '#1d1a24'], light: ['#f4ead2', '#2c7d86', '#f4ead2', '#ffb950'], rock: ['#66707f', '#454d5e'] };
  let lightCount = 0;
  function flash(x, y, z, power, tint) {
    if (lightCount >= 4 || power <= 0.002) return;
    const { uFlash, uFlashTint } = stage.shared;
    uFlash.value.set([x, y, z, power], lightCount * 4); uFlashTint.value.set(tint, lightCount * 3); lightCount++;
  }
  function blast(x, z, age, kind, seed) {
    if (age < 0 || age > 3) return;
    const big = kind === 'light' ? 1.7 : kind === 'boat' ? 1 : 0.55, y = kind === 'light' ? 0.7 : 0.25;
    const fade = Math.exp(-age * 7);
    flash(x, y + 0.35, z, 1.5 * big * fade, [1, 0.55, 0.2]);
    sprite(x, y, z, 1.25 * big * (0.6 + age), FIRE, fade); sprite(x, y, z, 0.55 * big, HOT, Math.exp(-age * 14));
    const colors = (SCRAPS[kind] || []).map(rgb), bits = { light: 34, boat: 18, rock: 9, sea: 0 }[kind];
    for (let k = 0; k < bits; k++) {
      const a = U.hash(k, 1, seed) * 6.283, out = (0.5 + 1.5 * U.hash(k, 2, seed)) * big ** 0.5, rise = (1.6 + 2.4 * U.hash(k, 3, seed)) * big ** 0.4, drag = (1 - Math.exp(-age * 2.2)) / 2.2;
      const fall = y + rise * drag - 1.15 * age * age * 0.55, wet = fall < 0.02;
      sprite(x + Math.cos(a) * out * drag, Math.max(0.02, fall), z + Math.sin(a) * out * drag, 0.03 + 0.035 * U.hash(k, 4, seed), colors[k % colors.length].map((v) => v * (0.5 + 0.8 * fade)), clamp((wet ? 1.6 : 2.4) - age, 0, 1), 2, wet ? k : age * (3 + 7 * U.hash(k, 5, seed)), 1, 0.35 + 0.65 * Math.abs(Math.sin(age * 9 + k)));
    }
    if (kind === 'sea') for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, v = 0.35 + 0.35 * U.hash(k, 6, seed), h = (1.5 + U.hash(k, 7, seed)) * age - 3.4 * age * age; if (h > 0) sprite(x + Math.cos(a) * v * age, h, z + Math.sin(a) * v * age, 0.035, SPRAY, 0.8 - age, 1, 0, 1); }
    else for (let k = 0; k < 11; k++) { const late = age - k * 0.05; if (late > 0) sprite(x + (U.hash(k, 8, seed) - 0.5) * 0.5 * big + late * 0.12, y + late * (0.35 + 0.35 * U.hash(k, 9, seed)), z + (U.hash(k, 10, seed) - 0.5) * 0.3, (0.12 + late * 0.22) * big, SMOKE, 0.5 * clamp(1.5 - late, 0, 1) * clamp(late * 6, 0, 1), 3, k, 1 + U.hash(k, 11, seed)); }
  }

  // ---------------------------------------------------------------- the picture
  const PATH_TINT = { light: C.accent, boat: C.good, rock: C.mute, sea: C.mute, plain: C.yellow };
  const yawOf = (dir) => dir * Math.PI / 2;
  const turnTo = (from, to, u) => { const d = ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return from + d * ease(u); };

  function render(ctx, S) {
    const s = open();
    if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, H / 2, C.bad, 12, 'center'); return; }
    const r = GL.get(), now = performance.now(), gap = now - s.last; s.last = now;
    // A slow computer gets a softer picture instead of a slower one.
    if (gap < 200) s.slow = toward(s.slow, gap > 21 ? 1 : 0, 1, 0.02);
    if (s.slow > 0.75 && s.sharp > 0.9) { s.sharp *= 0.8; s.slow = 0; }
    const { shared, water } = s, t = S.t, take = S.take, tau = take ? S.tau : -1;
    count = 0; lightCount = 0; shared.uFlash.value.fill(0);
    shared.uTime.value = t; shared.uDawn.value = S.dawn; shared.uBeam.value = S.beam;
    const broken = take ? tau - take.fall : -1, flicker = 0.94 + 0.06 * Math.sin(t * 23) * Math.sin(t * 7.3);
    const lamp = S.lamp * (broken > 0 ? Math.exp(-broken * 9) : flicker);
    shared.uLamp.value[3] = lamp;
    const glow = GOLD.map((v, k) => lerp(v, DREAD[k], S.dread)); shared.uLampTint.value.set(glow); shared.uExpose.value = lerp(0.58, 1, Math.max(S.lamp, S.dawn));

    // the tower
    const tower = s.tower.material.uniforms, struck = take && take.fall < Infinity ? take.shots.find((q) => q.hit === 'light' && q.land === take.fall) : null, way = struck ? DIRS[take.at[struck.boat].dir] : [1, 0];
    const lean = broken > 0 ? Math.min(1.95, 0.25 * ease(broken / 0.15) + 1.7 * clamp((broken - 0.12) / 0.75, 0, 1) ** 2) : 0;
    tower.uFall.value.set([way[0], way[1], lean]); tower.uShine.value = Math.max(lamp, broken > 0 ? 0 : 0.22); tower.uGlow.value.set([1.5, glow[1] * 1.2, glow[2] * 1.2]);
    if (broken > 0) {
      const embers = clamp(1 - broken / 1.7, 0, 1) * (0.8 + 0.2 * Math.sin(t * 27) * Math.sin(t * 11));
      blast(0, 0, broken, 'light', 5); flash(0, 0.75, 0.1, 0.42 * embers, FIRE); sprite(0, 0.56, 0, 0.6, FIRE, embers * 0.7);
      for (let k = 0; k < 14; k++) { const age = (broken * 0.9 + U.hash(k, 21)) % 1; sprite((U.hash(k, 22) - 0.5) * 0.3 + age * 0.2, 0.55 + age * 1.1, (U.hash(k, 23) - 0.5) * 0.2, 0.022, HOT, (1 - age) * embers, 1); }
    }
    sprite(...LAMP, 0.95, [1, glow[1] * 1.05, glow[2] * 1.2], lamp * 0.95); sprite(...LAMP, 0.26, HOT, lamp);

    s.rocks.forEach((mesh, k) => { const at = S.night.rocks[k]; mesh.material.uniforms.uPlace.value.set([across(at.x), 0, down(at.y)]); water.uSolid.value.set([across(at.x), down(at.y), 0.37, 1], (k + 1) * 4); });
    water.uSolid.value.set([0, 0, 0.47, 1], 0);

    // boats
    let rings = 0;
    water.uRing.value.fill(0);
    const ring = (x, z, age, power = 1) => { if (rings < 8 && age > 0 && age < 1.1) water.uRing.value.set([x, z, age, power * (1.1 - age)], rings++ * 4); };
    s.boats.forEach((mesh, i) => {
      const b = S.night.boats[i], show = S.look[i];
      mesh.visible = Boolean(b) && show.away < 1;
      water.uSolid.value.fill(0, (i + 3) * 4, (i + 4) * 4);
      if (!mesh.visible) return;
      const shot = take && take.shots.find((q) => q.boat === i), kick = shot && tau > shot.fire ? Math.exp(-(tau - shot.fire) * 7) * 0.13 : 0, dir = DIRS[b.dir];
      const aimed = turnTo(show.idle, yawOf(b.dir), shot && !take.lit ? (tau - shot.turn) / 0.3 : show.known), yaw = S.phase === 'won' ? turnTo(aimed, Math.atan2(show.sail[1], show.sail[0]), S.clock / 0.9) : aimed, bob = Math.sin(t * 1.7 + i * 2.1);
      const burn = take ? tau - take.burn[i] : -1, gone = clamp(burn / 1.25, 0, 1);
      const x = across(b.x) + show.x - dir[0] * kick + show.sail[0] * show.away, z = down(b.y) + show.z - dir[1] * kick + show.sail[1] * show.away;
      const u = mesh.material.uniforms;
      u.uPlace.value.set([x, 0.02 + bob * 0.022 + show.lift * 0.06 - gone * gone * 0.30, z]);
      u.uTurn.value.set([yaw + Math.sin(t * 0.8 + i) * 0.05, Math.sin(t * 1.3 + i * 1.7) * 0.05 + kick * 1.6 + gone * 0.35, Math.sin(t * 1.9 + i) * 0.07 + gone * 0.5 + show.tilt]);
      u.uBurn.value = burn > 0 ? 0.02 + gone * 1.25 : 0; u.uShine.value = (0.75 + 0.18 * Math.sin(t * 8 + i * 9) * Math.sin(t * 5.1 + i)) * (1 - gone);
      water.uSolid.value.set([x, z, 0.24, 0.5 * (1 - gone)], (i + 3) * 4);
      sprite(x, 0.22, z, 0.46, [1, 0.42, 0.14], 0.42 * (1 - gone));
      if (burn > 0) { blast(x, z, burn, 'boat', i + 20); flash(x, 0.4, z, 0.30 * Math.max(0, 1 - burn / 1.3) * (0.8 + 0.2 * Math.sin(t * 30)), [1, 0.5, 0.15]); ring(x, z, burn); }
    });

    // shots skip over the water like stones, one hop for each tile
    if (take) for (const q of take.shots) {
      if (q.stopped || tau < q.fire) continue;
      const from = take.at[q.boat], [dx, dy] = DIRS[from.dir], x0 = across(from.x), z0 = down(from.y), reach = q.n - (q.hit === 'sea' ? 0 : 0.3), s1 = (tau - q.fire) / (q.land - q.fire) * reach, spent = tau - q.land, start = tau - q.fire;
      const hop = (v) => [x0 + dx * v, 0.13 + 0.34 * Math.abs(Math.sin(v * Math.PI)), z0 + dy * v];
      flash(x0 + dx * 0.6, 0.4, z0 + dy * 0.6, 0.8 * Math.exp(-start * 12), [1, 0.6, 0.25]); sprite(x0 + dx * 0.62, 0.32, z0 + dy * 0.62, 0.5, FIRE, Math.exp(-start * 11));
      for (let k = 0; k < 5; k++) sprite(x0 + dx * (0.65 + start * (0.2 + k * 0.08)), 0.32 + start * 0.25, z0 + dy * (0.65 + start * (0.2 + k * 0.08)), 0.07 + start * 0.16, [0.5, 0.52, 0.58], 0.28 * clamp(1 - start * 1.4, 0, 1), 3, k, 1);
      for (let k = 1; k < q.n; k++) ring(x0 + dx * k, z0 + dy * k, tau - q.fire - k * HOP, 0.9);
      if (spent < 0) { const at = hop(Math.max(0.5, s1)); flash(at[0], at[1] + 0.1, at[2], 0.30, [1, 0.5, 0.18]); sprite(...at, 0.5, FIRE, 0.9); sprite(...at, 0.10, HOT, 1, 1, 0, 0.4); }
      for (let k = 1; k < 16; k++) { const v = Math.min(s1, reach) - k * 0.075; if (v > 0.5 && spent < 0.3) sprite(...hop(v), 0.10 * (1 - k / 17), FIRE, (1 - k / 16) * (0.8 - Math.max(0, spent) * 2.6)); }
      if (spent > 0 && (q.hit === 'sea' || q.hit === 'rock')) { const at = hop(reach); blast(at[0], at[2], spent, q.hit, q.boat + 40); if (q.hit === 'sea') ring(at[0], at[2], spent, 1.3); }
    }

    // the plan: light on the water and hops above it
    S.lines.forEach((line, i) => {
      const tint = linear(line.tint).map((v) => v * 1.5), fade = line.alpha, [x0, z0, x1, z1] = line.at, len = Math.hypot(x1 - x0, z1 - z0);
      water.uPath.value.set([x0 + (x1 - x0) / (len || 1) * 0.4, z0 + (z1 - z0) / (len || 1) * 0.4, x1, z1], i * 4); water.uPathTint.value.set([...tint, fade], i * 4); water.uEnd.value[i] = line.end;
      if (fade < 0.02) return;
      const dot = rgb(line.tint), flow = (t * 1.5) % 0.125;
      for (let v = 0.62 + flow; v < len - 0.12; v += 0.125) { const u = v / len, near = clamp((v - 0.6) * 6, 0, 1) * clamp((len - v) * 5, 0, 1), y = 0.10 + 0.34 * Math.abs(Math.sin(v * Math.PI)); sprite(lerp(x0, x1, u), y, lerp(z0, z1, u), 0.045, dot, fade * near, 1, 0, 0.85); sprite(lerp(x0, x1, u), y, lerp(z0, z1, u), 0.16, dot, fade * near * 0.45); }
    });
    water.uGrid.value = S.grid;

    // two passes: everything upside down for the water, then the view
    const d = Math.min(ctx.getTransform().a || 1, s.sharp), pw = Math.round(W * d), ph = Math.round(H * d);
    const shake = broken > 0 ? 0.16 * Math.exp(-broken * 5) : take ? 0.05 * Math.max(0, ...take.burn.map((b) => (tau > b ? Math.exp(-(tau - b) * 8) : 0))) : 0;
    s.camera.position.set(EYE[0] + shake * Math.sin(t * 71), EYE[1] + shake * Math.sin(t * 93), EYE[2]); s.camera.up.set(0, 1, 0); s.camera.lookAt(LOOK[0], LOOK[1], LOOK[2]);
    s.sprites.count = count; s.sprites.instanceMatrix.needsUpdate = true;
    s.dome.uHorizon.value = 1 - HORIZON / H; water.uSize.value.set([pw, ph]);
    if (s.mirror.width !== pw >> 1 || s.mirror.height !== ph >> 1) s.mirror.setSize(pw >> 1, ph >> 1);
    s.sky.visible = s.sea.visible = s.beam.visible = false; shared.uFlip.value = -1;
    r.setClearColor(0x000000, 0); r.setRenderTarget(s.mirror); r.clear(); r.render(s.scene, s.camera); r.setRenderTarget(null);
    s.sky.visible = s.sea.visible = true; s.beam.visible = lamp > 0.01; shared.uFlip.value = 1;
    r.setSize(pw, ph, false); r.setViewport(0, 0, pw, ph); r.setClearColor(0x000000, 1); r.render(s.scene, s.camera);
    ctx.drawImage(r.domElement, 0, 0, W, H);
  }

  // ---------------------------------------------------------------- words, tags and the hand on top
  function pill(ctx, x, y, text, color, align = 'left') {
    ctx.font = U.font(14, 600);
    const w = ctx.measureText(text).width + 34, left = align === 'right' ? x - w : x;
    ctx.fillStyle = C.bg + 'cc'; ctx.beginPath(); ctx.roundRect(left, y, w, 28, 14); ctx.fill();
    U.circle(ctx, left + 15, y + 14, 4.5, color);
    ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, left + 26, y + 19);
    return w;
  }
  function overlay(ctx, S, P) {
        // who fires first, second, third
    if (S.lit && P.shows !== SHOWS[2] && S.phase !== 'rewind') S.night.boats.forEach((b, i) => {
      const look = S.look[i], line = S.lines[i], done = S.take && (S.tau > S.take.shots[i].fire || S.tau > S.take.burn[i]);
      if (look.known < 0.5 || done || look.away > 0) return;
      const [x, y] = project(across(b.x) + look.x, 1.02, down(b.y) + look.z), stopped = P.shows === SHOWS[0] && S.future.shots[i].stopped;
      ctx.globalAlpha = (look.known - 0.5) * 2 * (stopped ? 0.55 : 1);
      U.circle(ctx, x, y, 12.5, C.bg, null); ctx.lineWidth = 2; U.circle(ctx, x, y, 12.5, null, stopped ? C.mute : line.tint);
      U.text(ctx, String(i + 1), x, y + 6, stopped ? C.mute : C.ink, 16, 'center');
      if (stopped) { ctx.strokeStyle = C.good; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 8, y + 8); ctx.lineTo(x + 8, y - 8); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    });
    // where the chosen boat can go
    if (S.phase === 'plan' && S.pick >= 0 && !S.aim) DIRS.forEach(([dx, dy], dir) => {
      if (!canPush(S.night, { boat: S.pick, dir })) return;
      const b = S.night.boats[S.pick];
      const at = (along, side) => project(across(b.x) + dx * along - dy * side, 0.03, down(b.y) + dy * along + dx * side);
      ctx.strokeStyle = C.ink + 'd0'; ctx.lineWidth = 4; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath(); [at(0.62, -0.17), at(0.80, 0), at(0.62, 0.17)].forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.lineCap = ctx.lineJoin = 'miter'; ctx.lineWidth = 1;
    });
    wind(ctx, S);
    if (S.hand) U.pointer(ctx, S.hand.x, S.hand.y);
    if (S.phase === 'rewind') { ctx.fillStyle = C.ink + '10'; for (let y = (S.t * 240) % 9; y < H; y += 9) ctx.fillRect(0, y, W, 2); ctx.fillStyle = C.ink; for (const x of [W / 2 - 24, W / 2]) { ctx.beginPath(); ctx.moveTo(x + 22, H / 2 - 18); ctx.lineTo(x, H / 2); ctx.lineTo(x + 22, H / 2 + 18); ctx.fill(); } }

    const sank = S.take ? S.take.sunk : 0;
    const say = S.phase === 'won' ? [sank ? `Saved. The pirates sank ${sank} of their own` : 'Saved', C.good] : S.phase === 'lost' ? ['The light is out', C.bad] : S.phase === 'rewind' ? [S.relit ? 'The same night, with the lamp lit' : 'The same night again', C.yellow] : S.lit ? ['Lamp lit: you see their plan', C.good] : ['Lamp out: you guess', C.bad];
    pill(ctx, 12, 12, ...say);
    const { lit, dark } = S.score;
    let right = W - 12;
    if (lit.all) right -= pill(ctx, right, H - 40, `seeing ${lit.won}/${lit.all}`, C.good, 'right') + 6;
    if (dark.all) pill(ctx, right, H - 40, `guessing ${dark.won}/${dark.all}`, C.bad, 'right');
  }
  // Curls of wind behind the boat that is being pushed.
  function wind(ctx, S) {
    const push = S.phase === 'act' && S.tau < 0.7 ? S.take.push : S.phase === 'plan' && S.aim && canPush(S.night, S.aim) ? S.aim : null;
    if (!push) return;
    const b = S.night.boats[push.boat], look = S.look[push.boat], [dx, dy] = DIRS[push.dir], strong = S.phase === 'act' ? 1 - S.tau / 0.7 : 0.6;
    ctx.lineCap = 'round'; ctx.lineWidth = 2.5;
    for (let j = 0; j < 5; j++) {
      const u = (S.t * (S.phase === 'act' ? 1.9 : 1.1) + j * 0.37) % 1, side = (j - 2) * 0.17 + 0.05, tall = 0.18 + 0.13 * (j % 3), head = -1.25 + u * 1.3;
      ctx.strokeStyle = C.ink; ctx.globalAlpha = Math.sin(u * Math.PI) * strong * 0.8; ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const v = k / 16, curl = Math.max(0, v - 0.6) / 0.4, a = curl * 4.6, along = head - 0.75 * (1 - v) + Math.sin(a) * 0.09 - curl * 0.10, y = tall + Math.sin(v * 5 + j) * 0.03 + (1 - Math.cos(a)) * 0.075;
        const [px, py] = project(across(b.x) + look.x + dx * along - dy * side, y, down(b.y) + look.z + dy * along + dx * side);
        if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineWidth = 1;
  }

  // ---------------------------------------------------------------- the game
  const SHOWS = ['aim, order and result', 'aim and order', 'their aim'];
  const LAMPS = ['out every other night', 'always lit', 'always out'];
  const blank = () => ({ lit: { won: 0, all: 0 }, dark: { won: 0, all: 0 } });
  const startsDark = (number, P) => (P.lamp === LAMPS[2] ? true : P.lamp === LAMPS[1] ? false : number % 2 === 0);

  function deal(S, P, number) {
    S.night = makeNight(number, P.boats); S.lit = !startsDark(number, P);
    S.look = S.night.boats.map((b, i) => ({ x: 0, z: 0, away: 1, known: 0, lift: 0, tilt: 0, idle: (U.hash(i, number, 5) > 0.5 ? 0 : Math.PI) + (U.hash(i, number, 6) - 0.5) * 0.9, sail: Math.abs(across(b.x)) >= Math.abs(down(b.y)) ? [Math.sign(across(b.x)) * 5, 0] : [0, Math.sign(down(b.y)) * 5] }));
    while (S.look.length < MAX) S.look.push({ away: 1 });
    S.lines = Array.from({ length: MAX }, () => ({ at: [0, 0, 0, 0], tint: C.yellow, alpha: 0, end: 0, fresh: true }));
    S.take = null; S.tau = 0; S.pick = -1; S.aim = null; S.drag = null; S.future = play(S.night);
    enter(S, 'arrive');
  }
  function enter(S, phase) { S.phase = phase; S.clock = 0; S.hand = null; S.bot = null; }

  function choose(S, aim) {
    if (aim?.boat === S.aim?.boat && aim?.dir === S.aim?.dir) return;
    S.aim = aim; S.future = play(S.night, aim && canPush(S.night, aim) ? aim : null);
  }
  function commit(S) {
    if (!S.aim || !canPush(S.night, S.aim)) { choose(S, null); return; }
    S.take = film(S.night, S.aim, S.lit); S.tau = 0; S.pick = -1; S.drag = null; enter(S, 'act');
  }

  // What the self-playing hand does. It knows only what the lamp shows.
  function plot(S, P) {
    const { pushes, good, tricks } = S.night, random = U.rng(S.night.number * 47 + S.score.lit.all + S.score.dark.all), any = (list) => list[Math.floor(random() * list.length)];
    if (!S.lit) return [any(pushes)];
    let answer = any(tricks);
    if (P.shows === SHOWS[2]) {
      // without the order, take the push that works for most orders
      const orders = Array.from({ length: 24 }, () => S.night.boats.map((_, i) => [random(), i]).sort((a, b) => a[0] - b[0]).map((o) => o[1])), wins = (p) => orders.filter((o) => !play(S.night, p, o).lost).length;
      answer = pushes.reduce((best, p) => (wins(p) > wins(best) ? p : best));
    }
    const wrong = pushes.filter((p) => p.boat === answer.boat && !good.includes(p));
    return wrong.length ? [any(wrong), answer] : [answer];
  }
  function selfPlay(S, P) {
    const bot = (S.bot ||= { moves: plot(S, P) }), start = S.lit ? 0.7 : 0.5, each = S.lit ? 1.25 : 0.95, step = Math.floor((S.clock - start) / each), move = bot.moves[clamp(step, 0, bot.moves.length - 1)], b = S.night.boats[move.boat];
    const home = project(across(b.x), 0.25, down(b.y)), pull = step < 0 ? 0 : 1, goal = project(across(b.x) + DIRS[move.dir][0] * pull, 0.25, down(b.y) + DIRS[move.dir][1] * pull);
    S.hand ||= { x: W * 0.55, y: H + 20 };
    S.pick = S.clock > start - 0.15 ? move.boat : -1;
    const to = step < 0 ? home : goal; S.hand.x = toward(S.hand.x, to[0], 11, S.dt); S.hand.y = toward(S.hand.y, to[1], 11, S.dt);
    choose(S, step >= 0 ? move : null);
    if (step >= bot.moves.length) commit(S);
  }

  function yourTurn(S, I) {
    const m = I.mouse, near = () => { let best = -1, far = 44; S.night.boats.forEach((b, i) => { const [x, y] = project(across(b.x) + S.look[i].x, 0.28, down(b.y) + S.look[i].z), d = Math.hypot(m.x - x, (m.y - y) * 1.15); if (d < far) { far = d; best = i; } }); return best; };
    // the free tile beside the chosen boat that the pointer is on
    const beside = () => {
      let best = -1, far = 40;
      if (S.pick >= 0) DIRS.forEach(([dx, dy], dir) => { const b = S.night.boats[S.pick], [x, y] = project(across(b.x) + dx * 0.95, 0.05, down(b.y) + dy * 0.95), d = Math.hypot(m.x - x, (m.y - y) * 1.15); if (d < far && canPush(S.night, { boat: S.pick, dir })) { far = d; best = dir; } });
      return best;
    };
    S.hover = m.inside && !m.down ? near() : -1;
    if (m.clicked) {
      const dir = beside(), boat = near();
      if (dir >= 0) { choose(S, { boat: S.pick, dir }); commit(S); return; }
      S.pick = boat; S.drag = boat >= 0 ? { x: m.x, y: m.y } : null; S.keyed = false; choose(S, null);
    }
    if (S.drag) {
      const dx = m.x - S.drag.x, dy = (m.y - S.drag.y) * 1.35, edge = !m.inside && (m.x < 10 || m.y < 10 || m.x > W - 10 || m.y > H - 10);
      choose(S, !edge && Math.hypot(dx, dy) > 24 ? { boat: S.pick, dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3 } : null);
      if (!m.down) { S.drag = null; if (S.aim) { commit(S); return; } }
    } else if (!S.keyed && S.pick >= 0) { const dir = m.inside ? beside() : -1; choose(S, dir >= 0 ? { boat: S.pick, dir } : null); }
    if (I.pressed.has('Space')) { S.pick = (S.pick + 1) % S.night.boats.length; S.keyed = true; choose(S, null); }
    const key = KEYS.findIndex((k) => I.pressed.has(k));
    if (key >= 0) { S.keyed = true; if (S.pick < 0) S.pick = 0; if (S.aim?.boat === S.pick && S.aim.dir === key) { commit(S); return; } choose(S, { boat: S.pick, dir: key }); }
    if (I.pressed.has('Enter')) commit(S);
  }

  // Lines and boats slide to where the current push would put them.
  function settle(S, P, dt) {
    const aim = S.phase === 'plan' ? S.aim : S.take?.push, legal = aim && canPush(S.night, aim);
    const full = P.shows === SHOWS[0], swept = S.phase === 'arrive' ? 0 : S.phase === 'reveal' ? S.clock / 1.15 : 1;
    S.night.boats.forEach((b, i) => {
      const look = S.look[i], mine = aim?.boat === i, reach = mine ? (legal ? 1 : 0.14) : 0, line = S.lines[i], [dx, dy] = DIRS[b.dir];
      look.x = toward(look.x, mine ? DIRS[aim.dir][0] * reach : 0, 13, dt); look.z = toward(look.z, mine ? DIRS[aim.dir][1] * reach : 0, 13, dt);
      look.lift = toward(look.lift, S.phase === 'plan' && (S.pick === i || S.hover === i) ? 1 : 0, 14, dt); look.tilt = toward(look.tilt, mine && legal && Math.hypot(look.x, look.z) < 0.9 ? 0.3 : 0, 10, dt);
      const angle = (Math.atan2(down(b.y), across(b.x)) + Math.PI * 2) % (Math.PI * 2);
      look.known = toward(look.known, S.lit && swept > angle / (Math.PI * 2) * 0.85 + 0.1 ? 1 : 0, 9, dt);
      const shot = (S.take || S.future).shots[i], end = shot.n - (shot.hit === 'sea' ? 0.35 : 0), x = across(b.x) + look.x, z = down(b.y) + look.z, spent = S.take && (S.tau > shot.fire || shot.stopped || S.tau > S.take.fall);
      const goal = [x, z, x + dx * end, z + dy * end];
      line.at = line.fresh ? goal : line.at.map((v, k) => (k < 2 ? goal[k] : toward(v, goal[k], 16, dt))); line.fresh = false; line.end = toward(line.end, shot.hit === 'light' || shot.hit === 'boat' ? 1 : 0, 14, dt);
      line.tint = full ? PATH_TINT[shot.hit] : PATH_TINT.plain;
      const quiet = spent || !['reveal', 'plan', 'act'].includes(S.phase);
      line.alpha = toward(line.alpha, quiet ? 0 : look.known * (full && shot.stopped ? 0.10 : full && shot.hit !== 'light' && shot.hit !== 'boat' ? 0.30 : 1) * (S.hover >= 0 && S.hover !== i ? 0.4 : 1), 12, dt);
    });
  }

  define('showing-enemy-intent', {
    h: H, fidelity: 'playable',
    modelNote: 'Each night is a random board that the page checked by trying every push on it. The counts in the line below the picture are those results.',
    play: { controls: 'drag a boat one tile', tap: 'Tap' },
    hint: 'Paper pirates fire one after another, straight ahead, and hit the first thing in the way. You are the wind: once a night you push one boat one tile, and you have no weapon. Red light on the water will hit the lighthouse, green will hit another pirate, and a crossed-out number sinks before its turn. Every other night the lamp is out and you push blind. If you lose, the same night comes back with the lamp lit. Keys: Space picks a boat, an arrow aims the wind and the same arrow again blows.',
    params: [
      { k: 'lamp', label: 'The lamp is', type: 'select', options: LAMPS, v: LAMPS[0], reset: true },
      { k: 'shows', label: 'Its light shows', type: 'select', options: SHOWS, v: SHOWS[0] },
      { k: 'boats', label: 'Boats', min: 3, max: MAX, step: 1, v: 4, reset: true },
    ],
    init(P) {
      const S = { t: 0, dt: 0, lamp: 0, dawn: 0, dread: 0, beam: 2.4, grid: 1, hover: -1, mine: false, score: blank() };
      deal(S, P, 1);
      S.clock = 0.55; S.lamp = S.lit ? 1 : 0;
      return S;
    },
    update(S, dt, P, I) {
      S.dt = dt; S.t += dt; S.clock += dt;
      // The hand changes: the numbers on the picture always belong to whoever is playing.
      if (S.mine === I.auto) { S.mine = !I.auto; S.score = blank(); S.hand = S.bot = S.drag = null; S.keyed = false; if (S.phase === 'plan') { S.clock = 0; S.pick = -1; choose(S, null); } }
      if (S.mine && S.pick >= 0) I.pinned = true; // whoever picked a boat may think for as long as they like
      const { phase, clock } = S;
      if (phase === 'arrive') {
        S.night.boats.forEach((b, i) => { S.look[i].away = (1 - ease((clock - i * 0.08) / 0.95)) ** 1.5; });
        if (clock > 0.95 + S.night.boats.length * 0.08) enter(S, 'reveal');
      } else if (phase === 'reveal') { if (clock > (S.lit ? 1.15 : 0.5)) enter(S, 'plan'); }
      else if (phase === 'plan') { if (S.mine) yourTurn(S, I); else selfPlay(S, P); }
      else if (phase === 'act') {
        S.tau += dt;
        if (S.tau >= S.take.end) {
          const saved = !S.take.lost, tally = S.lit ? S.score.lit : S.score.dark;
          tally.all++; tally.won += saved; enter(S, saved ? 'won' : 'lost');
        }
      } else if (phase === 'won') {
        S.tau += dt;
        S.night.boats.forEach((b, i) => { const look = S.look[i]; if (S.take.burn[i] < Infinity) { if (S.tau - S.take.burn[i] > 1.4) look.away = 1; return; } look.away = clamp((clock - 0.35) / 1.95, 0, 1) ** 2; });
        if (clock > 2.3) deal(S, P, S.night.number + 1);
      } else if (phase === 'lost') { S.tau += dt; if (clock > 0.5) { S.relit = !S.lit && P.lamp !== LAMPS[2]; enter(S, 'rewind'); } }
      else if (phase === 'rewind') {
        S.tau -= dt * Math.max(2.4, (S.take.end + 0.5) / 1.1);
        if (S.tau <= 0) { S.take = null; S.tau = 0; S.aim = null; S.future = play(S.night); S.lit ||= S.relit; enter(S, 'reveal'); }
      }
      const doomed = S.lit && P.shows === SHOWS[0] && ((S.phase === 'plan' && S.future.lost) || (S.phase === 'act' && S.take.lost)) ? 1 : 0;
      S.dread = toward(S.dread, doomed, 7, dt);
      S.lamp = toward(S.lamp, S.lit && S.phase !== 'rewind' ? 1 : 0, 6, dt);
      S.dawn = toward(S.dawn, S.phase === 'won' && clock > 0.2 ? 1 : 0, S.phase === 'won' ? 2.4 : 3.2, dt);
      S.beam += dt * (S.phase === 'reveal' && S.lit ? Math.PI * 2 / 1.15 : 0.42);
      S.grid = toward(S.grid, S.phase === 'plan' ? 1 : 0.45, 5, dt);
      settle(S, P, dt);
    },
    draw(ctx, S, P) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
      render(ctx, S);
      overlay(ctx, S, P);
      const { pushes, good } = S.night, few = good.length === 1 ? 'Only 1' : good.length;
      U.captions = [{ color: S.lit ? C.good : C.bad, caption: `${few} of the ${pushes.length} possible pushes ${good.length === 1 ? 'saves' : 'save'} the light tonight. ${S.lit ? 'You can see which before you push.' : 'Nothing on the water tells you which.'}` }];
    },
  });
})();
