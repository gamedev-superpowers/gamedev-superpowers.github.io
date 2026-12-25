// Two stone heads who comment on the world. Whatever you change becomes a fact, every line they know is a rule with
// tests on those facts, and the rule that passes with the most tests speaks. The answer is looked up when a line ends,
// so if the bird leaves while Grum complains about it, Pip asks what bird.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, VIEW = 372, BAR = 58, LIST = VIEW + BAR, H = 640, WIDE = 1280, TALL = 744;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- facts and rules
  const FACTS = ['night', 'rain', 'bird', 'boat', 'sheep'];
  const LINES = [], rule = (who, hears, tests, about, ...lines) => lines.forEach((line) => LINES.push({ who, hears, tests, about, line, size: 2 + Object.keys(tests).length }));
  const on = (...names) => Object.fromEntries(names.map((n) => [n, 1]));
  // Grum starts
  rule('Grum', 'idle', {}, 'still', 'Still here.', 'Nothing moves. Good.', 'I was a mountain once.');
  rule('Grum', 'idle', on('night'), 'stars', 'Stars again. The same ones.');
  rule('Grum', 'idle', on('rain'), 'rain', 'Rain. It gets in the ears.');
  rule('Grum', 'idle', on('bird'), 'bird', 'There is a bird on me.', 'It has feet. I can feel them.');
  rule('Grum', 'idle', on('boat'), 'boat', 'A boat. They never stop.');
  rule('Grum', 'idle', on('sheep'), 'sheep', 'That sheep is looking at my beard.');
  rule('Grum', 'idle', on('night', 'rain'), 'rain', 'Dark and wet. My favorite nothing.');
  rule('Grum', 'idle', on('night', 'bird'), 'bird', 'The bird sleeps. Nobody breathe.');
  rule('Grum', 'idle', on('rain', 'bird'), 'bird', 'At last. A hat.');
  rule('Grum', 'idle', on('night', 'boat'), 'boat', 'A light at sea. Somebody is awake.');
  rule('Grum', 'idle', on('rain', 'boat'), 'boat', 'They will sink. Shall we wave?');
  rule('Grum', 'idle', on('rain', 'sheep'), 'sheep', 'Wet wool. I smell it from here.');
  rule('Grum', 'idle', on('bird', 'sheep'), 'sheep', 'One above, one below. I am an inn.');
  rule('Grum', 'idle', on('bird', 'boat'), 'bird', 'The bird came off that boat. A spy.');
  rule('Grum', 'idle', on('night', 'rain', 'bird'), 'bird', 'Cold bird. Wet bird. My bird.');
  rule('Grum', 'idle', on('night', 'rain', 'boat'), 'boat', 'That light goes the wrong way.');
  rule('Grum', 'idle', on('night', 'rain', 'bird', 'boat', 'sheep'), 'still', 'Everything is happening. Make it stop.');
  // Pip starts
  rule('Pip', 'idle', {}, 'still', 'A thousand years. You never blinked.', 'Lovely moss today. Mine, I mean.', 'Tell me the mountain story again.');
  rule('Pip', 'idle', on('night'), 'stars', 'I count them. I am at nine thousand.');
  rule('Pip', 'idle', on('rain'), 'rain', 'Free bath!');
  rule('Pip', 'idle', on('bird'), 'bird', 'You have a bird.');
  rule('Pip', 'idle', on('boat'), 'boat', 'Ahoy! They never say it back.');
  rule('Pip', 'idle', on('sheep'), 'sheep', 'Hello, little cloud.');
  rule('Pip', 'idle', on('night', 'sheep'), 'sheep', 'It is counting us, to fall asleep.');
  rule('Pip', 'idle', on('rain', 'sheep'), 'sheep', 'Come under my chin, little one.');
  rule('Pip', 'idle', on('rain', 'bird'), 'bird', 'Nice hat, Grum.');
  rule('Pip', 'idle', on('night', 'boat'), 'boat', 'A star fell in the sea and swims.');
  rule('Pip', 'idle', on('night', 'rain', 'sheep'), 'sheep', 'The sheep is afraid. Sing something.');
  // Pip answers. The first one of each pair needs the thing to still be there
  rule('Pip', 'still', {}, null, 'Where else would you be?', 'You say that every year.');
  rule('Pip', 'stars', on('night'), null, 'Nine thousand and one.');
  rule('Pip', 'stars', {}, null, 'What stars? It is morning, Grum.');
  rule('Pip', 'rain', on('rain'), null, 'Drink. You are cracking.');
  rule('Pip', 'rain', on('rain', 'night'), null, 'I like it. The stars get washed.');
  rule('Pip', 'rain', {}, null, 'What rain? It stopped.');
  rule('Pip', 'bird', on('bird'), null, 'Do not move. It likes you.');
  rule('Pip', 'bird', on('bird', 'night'), null, 'Shh. It is dreaming of fish.');
  rule('Pip', 'bird', {}, null, 'What bird?');
  rule('Pip', 'boat', on('boat'), null, 'Wave! Oh. No arms.');
  rule('Pip', 'boat', on('boat', 'rain'), null, 'They have a roof. We do not.');
  rule('Pip', 'boat', {}, null, 'What boat? You dreamed it.');
  rule('Pip', 'sheep', on('sheep'), null, 'It thinks you are lunch.');
  rule('Pip', 'sheep', {}, null, 'It left. You scared it.');
  // Grum answers
  rule('Grum', 'still', {}, null, 'Hm.', 'You talk a lot for a rock.');
  rule('Grum', 'stars', on('night'), null, 'You missed one.');
  rule('Grum', 'stars', {}, null, 'Too late. The sun ate them.');
  rule('Grum', 'rain', on('rain'), null, 'I am rusting. Can stone rust?');
  rule('Grum', 'rain', {}, null, 'It is dry, Pip.');
  rule('Grum', 'bird', on('bird'), null, 'I know. I am being brave.');
  rule('Grum', 'bird', on('bird', 'rain'), null, 'It is not a hat. It has opinions.');
  rule('Grum', 'bird', {}, null, 'Not anymore.');
  rule('Grum', 'boat', on('boat'), null, 'Do not encourage them.');
  rule('Grum', 'boat', {}, null, 'There is no boat. Drink less rain.');
  rule('Grum', 'sheep', on('sheep'), null, 'Clouds do not chew.');
  rule('Grum', 'sheep', {}, null, 'You are talking to grass.');
  const NEEDS = { stars: 'night', rain: 'rain', bird: 'bird', boat: 'boat', sheep: 'sheep' };

  // Every test of a rule with its result. The first two are who speaks and what was heard.
  const REST = 26;
  function judge(S, P, q) {
    const list = LINES.filter((l) => l.who === q.who && l.hears === q.hears).map((l) => {
      const tests = [{ name: l.who, ok: true }, { name: q.hears === 'idle' ? 'idle' : `heard ${q.hears}`, ok: true }, ...Object.keys(l.tests).map((name) => ({ name, ok: S.world[name] === l.tests[name] }))];
      const rested = !P.memory || S.t - (S.said.get(l) ?? -1e9) > REST;
      return { l, tests, fails: tests.filter((t) => !t.ok).length, rested, pass: tests.every((t) => t.ok) && rested };
    });
    if (!list.some((r) => r.pass)) list.forEach((r) => { if (!r.fails) { r.pass = true; r.rested = true; } }); // everything said lately: start over
    const top = Math.max(...list.filter((r) => r.pass).map((r) => r.l.size)), best = list.filter((r) => r.pass && r.l.size === top), win = best[Math.floor(S.random() * best.length)];
    const near = list.filter((r) => !r.pass && r.l.size >= top && r.fails <= 1).sort((a, b) => b.l.size - a.l.size || a.fails - b.fails)[0] || list.filter((r) => !r.pass).sort((a, b) => a.fails - b.fails || b.l.size - a.l.size)[0], next = list.filter((r) => r.pass && r !== win).sort((a, b) => b.l.size - a.l.size)[0];
    const more = list.filter((r) => ![win, near, next].includes(r)).sort((a, b) => a.fails - b.fails || b.l.size - a.l.size);
    const rows = [win, near, next, ...more].filter(Boolean).slice(0, 3).sort((a, b) => b.l.size - a.l.size || a.fails - b.fails || (b === win) - (a === win));
    return { q, win, rows, all: list.length, passed: list.filter((r) => r.pass).length };
  }

  // ---------------------------------------------------------------- shaders. The heads, the gull and the sheep were traced
  // once by media/demo-art/stones.py and kept as color, normal, shadow and depth. Each frame lights those pictures again.
  const BASE = `
    precision highp float;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0, 1);
      return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }
    float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
    const vec3 EYE = vec3(0.0, 0.05, 7.4), LOOK = vec3(0.0, 0.42, 0.0); const float LENS = 0.2588;
    vec3 ray(vec2 uv) { vec3 f = normalize(LOOK - EYE), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f); return normalize(f + (r * uv.x * ${(W / VIEW).toFixed(5)} + u * uv.y) * LENS); }
    mat3 yaw(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
    const vec3 GRUM = vec3(-1.62, 0.10, 0.0), PIP = vec3(1.62, -0.18, 0.15);
    vec3 turnGrum(vec3 p) { p.xy = mat2(0.9985, 0.0547, -0.0547, 0.9985) * p.xy; return yaw(-0.50) * p; }
    vec3 turnPip(vec3 p) { p.xy = mat2(0.9968, -0.0799, 0.0799, 0.9968) * p.xy; return yaw(0.46) * p; }`;
  const FLAT_VERT = `varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const SUN = 'normalize(vec3(-0.62, 0.62, 0.62))', MOON = 'normalize(vec3(0.42, 0.52, -0.72))';

  const LIGHT = `
    uniform float uTime, uNight, uRain, uFlash; uniform vec4 uGlow; uniform vec3 uSheep;
    vec3 sunTint() { return vec3(2.05, 1.38, 0.72) * (1.0 - uNight) * (1.0 - 0.88 * uRain); }
    vec3 moonTint() { return vec3(0.55, 0.85, 1.55) * uNight * (1.0 - 0.72 * uRain); }
    vec3 skyTint(float up) { vec3 day = mix(mix(vec3(0.17, 0.17, 0.15), vec3(0.24, 0.38, 0.60), up), mix(vec3(0.13, 0.15, 0.16), vec3(0.33, 0.38, 0.45), up), uRain); return mix(day, mix(vec3(0.020, 0.030, 0.060), vec3(0.055, 0.085, 0.190), up), uNight); }
    // the eyes of the two stones light the ground a little at night
    vec3 eyeshine(vec3 p, vec3 n) { vec3 a = vec3(-1.15, 0.45, 1.25) - p, b = vec3(1.20, 0.05, 1.35) - p; return vec3(1.0, 0.55, 0.20) * uGlow.x * max(dot(n, normalize(a)) * 0.6 + 0.4, 0.0) / (1.0 + 3.0 * dot(a, a)) + vec3(0.25, 0.95, 0.75) * uGlow.y * max(dot(n, normalize(b)) * 0.6 + 0.4, 0.0) / (1.0 + 3.0 * dot(b, b)); }
    vec3 lit(vec3 p, vec3 n, float ao, float sun, float moon) { return sunTint() * max(dot(n, ${SUN}), 0.0) * sun + moonTint() * (max(dot(n, ${MOON}), 0.0) * 1.6 + 0.05) * moon + skyTint(n.y * 0.5 + 0.5) * ao + eyeshine(p, n) * (uNight * 0.8 + 0.25) * ao; }`;
  const FINISH = `
    vec3 finish(vec3 c) { c = max(c, 0.0); c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; }`;
  const VIEW_FRAG = `${BASE} ${LIGHT} ${FINISH}
    uniform sampler2D uColor, uNormal, uLight, uMask, uColor1, uNormal1, uLight1, uMask1; uniform vec2 uOpen, uTalk, uLookAt[2], uBlink; uniform vec4 uBoat; varying vec2 vUv;
    float clouds(vec2 p) { return fbm(p + vec2(uTime * 0.012, 0.0)) + 0.25 * fbm(p * 2.3 - uTime * 0.02); }
    vec3 heaven(vec3 d) {
      float up = max(d.y, 0.0); vec3 day = mix(vec3(0.95, 0.62, 0.36), vec3(0.055, 0.235, 0.46), pow(clamp(up * 3.6, 0.0, 1.0), 0.55)), night = mix(vec3(0.060, 0.120, 0.210), vec3(0.006, 0.014, 0.055), smoothstep(0.0, 0.32, up));
      day = mix(day, mix(vec3(0.42, 0.47, 0.50), vec3(0.20, 0.25, 0.30), smoothstep(0.0, 0.3, up)), uRain); vec3 c = mix(day, night, uNight); vec2 q = vec2(d.x / (up + 0.16) * 0.55, 0.60 / (up + 0.16));
      if (uNight > 0.01) { vec2 g = vec2(d.x * 95.0, d.y * 95.0), own = floor(g); float s = hash(own), far = length(fract(g) - 0.25 - 0.5 * vec2(hash(own + 7.0), hash(own + 3.0))); c += vec3(0.85, 0.92, 1.0) * step(0.86, s) * smoothstep(0.13, 0.0, far) * (s - 0.80) * 8.0 * uNight * (1.0 - uRain) * smoothstep(0.02, 0.15, up) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 700.0));
        vec2 m = (d.xy - vec2(0.036, 0.138)) / 0.024; float r = length(m), disc = smoothstep(1.03, 0.97, r); c += (vec3(0.42, 0.60, 0.95) * exp(-r * 0.42) * 0.55 + vec3(0.9, 0.85, 0.7) * exp(-r * 1.5) * 0.5) * uNight * (1.0 - 0.8 * uRain); c = mix(c, vec3(1.35, 1.30, 1.12) * (0.80 + 0.30 * noise(m * 2.6 + 3.0)), disc * uNight * (1.0 - uRain)); }
      float n = clouds(q), cover = mix(smoothstep(0.66, 1.02, n), smoothstep(0.15, 0.75, n) * 0.92 + 0.08, uRain), high = clouds(q + vec2(0.10, -0.12));
      vec3 puff = mix(vec3(0.42, 0.46, 0.58), vec3(1.45, 0.98, 0.66), smoothstep(0.12, -0.10, high - n)); puff = mix(puff, mix(vec3(0.13, 0.16, 0.20), vec3(0.36, 0.41, 0.46), n), uRain); puff = mix(puff, puff * vec3(0.050, 0.080, 0.150), uNight);
      return mix(c, puff, cover * smoothstep(0.0, 0.07, up)) + uFlash * vec3(0.5, 0.6, 0.9) * (0.4 + n);
    }
    vec3 eyeball(vec3 q, vec3 c, float r, vec2 look, vec3 tint, float glow, float shut) {
      vec3 e = (q - c) / r; e.x = q.x > 0.0 ? (q.x - c.x) / r : (q.x + c.x) / r; vec2 g = e.xy - look * 0.55; float d = length(g), iris = smoothstep(0.52, 0.44, d), pupil = smoothstep(0.23, 0.17, d), ring = smoothstep(0.10, 0.0, abs(d - 0.46)), lid = smoothstep(-0.05, 0.05, e.y - mix(0.80, -0.95, shut));
      vec3 white = mix(vec3(0.06, 0.055, 0.05), tint * 0.24, 0.5), c2 = mix(white, tint * (0.5 + 1.5 * smoothstep(0.1, 0.5, d)) * glow, iris); c2 = mix(c2, vec3(0.01), pupil * 0.95) + tint * ring * glow * 0.4 + smoothstep(0.13, 0.05, length(g - vec2(-0.14, 0.17))) * vec3(1.2);
      return mix(c2, vec3(-1.0), lid);
    }
    vec3 ship(vec2 p, vec3 c) {
      float s = uBoat.z; vec2 q = (p - uBoat.xy) / s; q.y -= 0.02 * sin(uTime * 1.4); q = mat2(1.0, 0.03 * sin(uTime), -0.03 * sin(uTime), 1.0) * q; float hull = max(max(-q.y - 0.02, q.y - 0.20 - 0.10 * q.x * q.x), abs(q.x) - 0.62 - 0.55 * q.y), aa = 0.02;
      float mast = min(max(abs(q.x + 0.12) - 0.018, abs(q.y - 0.7) - 0.6), max(abs(q.x - 0.30) - 0.016, abs(q.y - 0.6) - 0.5)), sail = min(max(max(q.x + 0.07, -q.x - 0.62 + q.y * 0.35), abs(q.y - 0.70) - 0.42), max(max(-q.x + 0.33 - 0.30, q.x - 0.27 + 0.0 * q.y), abs(q.y - 0.64) - 0.34)); sail = min(sail, max(max(-q.x + 0.34, q.x - 0.72 + (q.y - 0.3) * 0.42), 0.28 - q.y));
      float a = uBoat.w; vec3 night3 = vec3(0.05, 0.07, 0.12); vec3 cloth = mix(mix(vec3(1.10, 0.95, 0.76), vec3(0.62, 0.62, 0.62), uRain), night3 * 2.2, uNight) * (0.85 + 0.15 * sin(q.y * 30.0)), wood = mix(vec3(0.36, 0.13, 0.08), night3, uNight * 0.9);
      c = mix(c, cloth, smoothstep(aa, -aa, sail) * a); c = mix(c, wood, smoothstep(aa, -aa, min(hull, mast)) * a); float lamp = length((q - vec2(-0.56, 0.42)) * vec2(1.0, 1.0)); c += vec3(1.6, 0.85, 0.30) * (exp(-lamp * 5.0) + 0.35 * exp(-lamp * 1.5)) * a * (uNight + uRain * 0.35); return c;
    }
    // Where the ray meets the eye, in units of the head.
    vec3 onEye(vec3 o, vec3 d, vec3 c, float r) { vec3 best = vec3(0.0); float near = 1e3; for (int k = 0; k < 2; k++) { vec3 v = o - vec3(k == 0 ? c.x : -c.x, c.yz); float b = dot(v, d), h = b * b - dot(v, v) + r * r, t = -b - sqrt(max(h, 0.0)); if (h > -0.004 && t < near) { near = t; best = o + d * t; } } return best; }
    vec4 surface(sampler2D colors, sampler2D normals, sampler2D lights, sampler2D masks, vec2 uv, vec3 d) {
      vec3 mask = texture2D(masks, uv).rgb; if (mask.g < 0.01) return vec4(0.0);
      vec3 c = texture2D(colors, uv).rgb, nn = texture2D(normals, uv).rgb, sh = texture2D(lights, uv).rgb, p = EYE + d * (4.0 + 9.0 * mask.r), n = vec3(nn.xy * 2.0 - 1.0, 0.0), V = -d, glow = vec3(0.0); c *= c;
      n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0)); n = normalize(n); float ao = nn.z, gloss = 0.0, grass = smoothstep(0.86, 0.96, sh.z), wet = mix(1.0 - sh.z, 0.3, grass);
      if (mask.b > 0.02) {
        vec3 e = vUv.x < 0.0 ? eyeball(onEye(turnGrum(EYE - GRUM), turnGrum(d), vec3(0.275, 0.355, 0.385), 0.135), vec3(0.275, 0.355, 0.385), 0.135, uLookAt[0], vec3(1.0, 0.55, 0.16), uGlow.x, uBlink.x) : eyeball(onEye(turnPip(EYE - PIP), turnPip(d), vec3(0.33, 0.165, 0.395), 0.170), vec3(0.33, 0.165, 0.395), 0.170, uLookAt[1], vec3(0.22, 0.95, 0.72), uGlow.y, uBlink.y);
        if (e.x > -0.5) { glow = e * (0.55 + 1.1 * uNight) * mask.b; c = mix(c, e * 0.8, mask.b); gloss = 0.6 * mask.b; }
      }
      if (grass > 0.01) {
        float gust = smoothstep(0.35, 0.75, noise(p.xz * 0.8 - vec2(uTime * 0.55, 0.0))); c *= 1.0 + 0.30 * gust * grass; vec2 w = (p.xz - uSheep.xy) * vec2(1.4, 2.6); ao *= 1.0 - 0.65 * grass * uSheep.z * exp(-dot(w, w) * 5.0);
      }
      c *= mix(1.0, 0.52, uRain * wet); vec3 light = lit(p, n, ao, sh.x, sh.y);
      vec3 r = reflect(d, n); float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0), shine = uRain * wet * 0.55 + gloss * 0.4; vec3 o = c * light + glow + skyTint(clamp(r.y * 0.5 + 0.5, 0.0, 1.0)) * shine * (0.06 + 0.9 * fres) * ao;
      o += (sunTint() * sh.x * pow(max(dot(r, ${SUN}), 0.0), 40.0) + moonTint() * sh.y * pow(max(dot(r, ${MOON}), 0.0), 18.0) * 2.0) * (0.05 + shine) * (1.0 - grass);
      o += moonTint() * fres * sh.y * 0.5 * max(n.y * 0.5 + 0.5, 0.0) + sunTint() * fres * 0.06; // light that grazes the edge
      o += uRain * wet * step(0.35, n.y) * smoothstep(0.93, 1.0, hash(floor(gl_FragCoord.xy * 0.4) + floor(uTime * 11.0))) * skyTint(1.0) * 0.6; // splashes
      return vec4(mix(o, skyTint(0.8), clamp((-p.z - 0.5) * 0.10, 0.0, 0.5) * (0.4 + uRain * 0.6)), mask.g);
    }
    void main() {
      vec3 d = ray(vUv), c; vec2 uv = vUv * 0.5 + 0.5; float line = -0.0015;
      if (d.y > line) c = heaven(d);
      else {
        float far = 1.75 / max(-d.y, 0.001); vec2 p = EYE.xz + d.xz * far; float calm = 1.0 / (1.0 + far * 0.03), choppy = 0.6 + uRain;
        vec2 w = vec2(noise(p * vec2(0.8, 2.4) + uTime * vec2(0.3, 0.7)) - 0.5, noise(p * vec2(1.9, 5.5) - uTime * vec2(0.5, 0.9)) - 0.5) * choppy; vec3 n = normalize(vec3(w.x * 0.32, 1.0, w.y * 0.42 + 0.02)), r = reflect(d, n); r.y = abs(r.y); float f = 0.04 + 0.80 * pow(1.0 - max(dot(n, -d), 0.0), 4.0);
        vec3 deep = mix(mix(vec3(0.015, 0.21, 0.27), vec3(0.09, 0.17, 0.19), uRain), vec3(0.004, 0.016, 0.040), uNight); c = mix(deep, heaven(r), f * 0.8); c += moonTint() * 1.3 * pow(max(dot(r, normalize(vec3(0.036, 0.138, -0.99))), 0.0), 130.0 * calm + 26.0); c += sunTint() * 0.30 * step(0.965, noise(p * vec2(5.0, 15.0) + uTime * 1.5)) * calm; c += vec3(0.8, 0.9, 0.9) * (1.0 - uNight * 0.85) * smoothstep(0.80, 0.90, noise(p * vec2(0.9, 3.2) - uTime * 0.25)) * 0.25 * uRain; c = mix(c, heaven(vec3(d.x, 0.02, d.z)), smoothstep(40.0, 260.0, far) * 0.75);
      }
      if (uBoat.w > 0.01) c = ship(vec2(vUv.x * ${(W / VIEW).toFixed(5)}, vUv.y), c);
      float talk = vUv.x < 0.0 ? uTalk.x : uTalk.y; vec4 a = surface(uColor, uNormal, uLight, uMask, uv, d); vec2 low = vec2(uv.x, (1.0 - uv.y - uOpen.x) / (uOpen.y - uOpen.x)); low.y = 1.0 - low.y;
      if (talk > 0.01 && low.y > 0.0 && low.y < 1.0) a = mix(a, surface(uColor1, uNormal1, uLight1, uMask1, low, d), talk); c = mix(c, a.rgb, a.a);
      gl_FragColor = vec4(finish(c), 1.0);
    }`;

  // The bird and the sheep: two cells of the sheet, faded into each other.
  const BEAST_VERT = `uniform vec4 uRect; uniform vec3 uCell; uniform float uFlip; varying vec2 vA, vB;
    vec2 cell(float k) { return (vec2(mod(k, 8.0), 1.0 - floor(k / 8.0)) + vec2(position.x * uFlip, position.y) * 0.49 + 0.5) / vec2(8.0, 2.0); }
    void main() { vA = cell(uCell.x); vB = cell(uCell.y); gl_Position = vec4(uRect.xy + position.xy * uRect.zw, 0.0, 1.0); }`;
  const BEAST_FRAG = `${BASE} ${LIGHT} ${FINISH} uniform sampler2D uSheet, uBumps; uniform vec3 uCell, uPlace; uniform float uFlip; varying vec2 vA, vB;
    void main() {
      vec4 c = mix(texture2D(uSheet, vA), texture2D(uSheet, vB), uCell.z); if (c.a < 0.01) discard; vec3 b = mix(texture2D(uBumps, vA), texture2D(uBumps, vB), uCell.z).rgb, n = vec3((b.x * 2.0 - 1.0) * uFlip, b.y * 2.0 - 1.0, 0.0); n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0)); c.rgb *= c.rgb;
      vec3 o = c.rgb * mix(1.0, 0.72, uRain) * lit(uPlace, n, b.z, 1.0, 1.0); o += (moonTint() * 0.8 + sunTint() * 0.10 + skyTint(1.0) * 0.25) * pow(1.0 - n.z, 3.0) * c.rgb; gl_FragColor = vec4(finish(o) * c.a, c.a);
    }`;
  // Real blades in front of the stones, so the meadow moves.
  const GRASS_VERT = `${BASE} ${LIGHT} attribute vec4 aRoot; attribute vec4 aKind; varying vec3 vTint;
    void main() {
      vec3 f = normalize(LOOK - EYE), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f); float y = position.y, tall = aRoot.w, gust = noise(aRoot.xz * 0.8 - vec2(uTime * 0.55, 0.0)), bend = (aKind.x - 0.5) * 0.8 + (gust - 0.35) * 0.9 + 0.12 * sin(uTime * 3.0 + aKind.y * 40.0) * (0.4 + gust + uRain);
      vec3 p = aRoot.xyz + vec3(position.x * 0.011 * (1.0 - y * 0.85) + bend * tall * y * y, y * tall * (1.0 - 0.25 * bend * bend * y), 0.0); vec3 e = p - EYE; float z = dot(e, f); gl_Position = vec4(dot(e, r) / LENS / ${(W / VIEW).toFixed(5)}, dot(e, u) / LENS, 0.0, z);
      vec3 c = mix(vec3(0.045, 0.110, 0.022), mix(vec3(0.20, 0.36, 0.06), vec3(0.42, 0.42, 0.12), aKind.z), y) * (0.8 + 0.4 * aKind.y); if (aKind.w > 0.5 && y > 0.8) c = aKind.w > 1.5 ? vec3(1.0, 0.72, 0.15) : vec3(0.95, 0.93, 1.0); float near = clamp(length((aRoot.xz - uSheep.xy) * vec2(1.0, 1.6)) * 3.0, 0.45, 1.0); near = mix(1.0, near, uSheep.z);
      vec3 light = sunTint() * (0.25 + 0.45 * y) + moonTint() * (0.10 + 0.55 * y * y) + skyTint(0.4 + 0.6 * y) * (0.45 + 0.55 * y) + eyeshine(p, vec3(0, 0.7, 0.7)) * uNight; vTint = c * light * near * mix(1.0, 0.75, uRain);
    }`;
  const GRASS_FRAG = `${BASE} ${LIGHT} ${FINISH} varying vec3 vTint; void main() { gl_FragColor = vec4(finish(vTint), 1.0); }`;
  const RAIN_FRAG = `${BASE} ${LIGHT} ${FINISH} varying vec2 vUv;
    void main() { float a = 0.0; for (int k = 0; k < 4; k++) { float n = float(k), s = 13.0 + n * 9.0; vec2 p = vec2(vUv.x * 1.72 + vUv.y * 0.14, vUv.y) * vec2(s, s * 0.10); p.x += n * 7.3; float col = floor(p.x), v = 1.5 + 0.5 * hash(vec2(col, n)); p.y += uTime * v * (2.7 - n * 0.3) + hash(vec2(col, n + 5.0)) * 9.0; float row = floor(p.y), on = step(0.55, hash(vec2(col, row + n * 31.0))); a += on * smoothstep(0.055, 0.0, abs(fract(p.x) - 0.5) - 0.012) * smoothstep(0.0, 0.7, fract(p.y)) * smoothstep(1.0, 0.92, fract(p.y)) * (0.34 - n * 0.05); }
      vec3 c = mix(vec3(0.72, 0.80, 0.88), vec3(0.24, 0.34, 0.52), uNight); gl_FragColor = vec4(c * a * uRain, a * uRain * 0.6); }`;

  // ---------------------------------------------------------------- stage: built once for the page
  const meadow = (() => { const fr = (x) => x - Math.floor(x), h = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }, n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g); }; return (x, z) => -1.2 + 0.16 * n(x * 0.55 + 2, z * 0.55 + 2) + 0.05 * n(x * 1.9, z * 1.9) - 0.9 * ease((-z - 0.6) / 2.8) + 0.1 * ease((Math.abs(x) - 1) / 3); })();
  const home = new URL('../assets/stones/', document.currentScript?.src || location.href).href;
  const PICTURES = ['color', 'normal', 'light', 'mask', 'color-open', 'normal-open', 'light-open', 'mask-open', 'beasts', 'beasts-normal'];
  let stage;
  function open() {
    if (stage) return stage;
    if (!T || !GL.ok()) return null;
    stage = { ready: false };
    const picture = async (name) => { const image = new Image(); image.crossOrigin = 'anonymous'; image.src = `${home}${name}.webp`; await image.decode(); const t = new T.CanvasTexture(image); t.premultiplyAlpha = false; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; return t; };
    window.Demo.art.wait('dialogue-rules', Promise.all([fetch(`${home}info.json`).then((r) => r.json()), ...PICTURES.map(picture)]).then(([info, ...pictures]) => build(info, Object.fromEntries(PICTURES.map((name, k) => [name, pictures[k]])))).catch((error) => console.error('dialogue-rules', error)));
    return stage;
  }
  function build(info, art) {
    const v = (value) => ({ value }), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), flat = { depthTest: false, depthWrite: false, side: T.DoubleSide };
    const mesh = (geometry, vertexShader, fragmentShader, uniforms, more) => { const scene = new T.Scene(), m = new T.Mesh(geometry, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...flat, ...more })); m.frustumCulled = false; scene.add(m); return { scene, u: uniforms, m }; };
    const quad = new T.PlaneGeometry(2, 2);
    const light = { uTime: v(0), uNight: v(0), uRain: v(0), uFlash: v(0), uGlow: v(new Float32Array(4)), uSheep: v(new Float32Array(3)) };
    const view = mesh(quad, FLAT_VERT, VIEW_FRAG, { ...light, uColor: v(art.color), uNormal: v(art.normal), uLight: v(art.light), uMask: v(art.mask), uColor1: v(art['color-open']), uNormal1: v(art['normal-open']), uLight1: v(art['light-open']), uMask1: v(art['mask-open']), uOpen: v(new T.Vector2(...info.open)), uTalk: v(new T.Vector2()), uBlink: v(new T.Vector2()), uLookAt: v([new T.Vector2(), new T.Vector2()]), uBoat: v(new Float32Array(4)) });
    const over = { transparent: true, premultipliedAlpha: true }, beast = () => mesh(quad, BEAST_VERT, BEAST_FRAG, { ...light, uSheet: v(art.beasts), uBumps: v(art['beasts-normal']), uRect: v(new Float32Array(4)), uPlace: v(new Float32Array(3)), uCell: v(new Float32Array(3)), uFlip: v(1) }, over);
    const BLADES = 5200, roots = new Float32Array(BLADES * 4), kinds = new Float32Array(BLADES * 4), random = U.rng(5), spots = [];
    while (spots.length < BLADES) { const z = 0.45 + 3.1 * random() ** 0.8, x = (random() - 0.5) * (7.2 - z * 0.62), clump = U.vnoise(x * 2.2, z * 2.2, 3); if (random() < 0.25 + clump) spots.push([x, z, clump]); }
    spots.sort((a, b) => a[1] - b[1]).forEach(([x, z, clump], k) => { roots.set([x, meadow(x, z) - 0.02, z, 0.07 + 0.13 * clump * random() + 0.05 * random()], k * 4); kinds.set([random(), random(), random(), random() > 0.972 ? 1 + (random() > 0.5) : 0], k * 4); });
    const each = (array) => Object.assign(new T.BufferAttribute(array, 4), { isInstancedBufferAttribute: true, meshPerAttribute: 1 }), blade = new T.InstancedBufferGeometry(); blade.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0]), 3)); blade.index = new T.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3, 2, 3, 4]), 1); blade.setAttribute('aRoot', each(roots)); blade.setAttribute('aKind', each(kinds)); blade.instanceCount = BLADES;
    Object.assign(stage, { ready: true, light, view, gull: beast(), lamb: beast(), grass: mesh(blade, GRASS_VERT, GRASS_FRAG, light), rain: mesh(quad, FLAT_VERT, RAIN_FRAG, light, over), camera, sharp: 1, slow: 0, last: 0 });
  }
  const SHEEP_Z = 1.1;

  // world point to canvas pixel
  const LENS = 0.2588, cam = (() => { const e = [0, 0.05, 7.4], f = [0, 0.37, -7.4], l = Math.hypot(...f); return { e, fy: f[1] / l, fz: f[2] / l }; })();
  function project(x, y, z) { const dy = y - cam.e[1], dz = z - cam.e[2], depth = dy * cam.fy + dz * cam.fz, up = -dy * cam.fz + dz * cam.fy, k = VIEW / 2 / LENS / depth; return [W / 2 + x * k, VIEW / 2 - up * k, k]; }

  // ---------------------------------------------------------------- the conversation
  const other = (who) => (who === 'Grum' ? 'Pip' : 'Grum');
  const lasts = (line) => 1.5 + line.length * 0.052;
  function ask(S, P, who, hears) {
    const found = judge(S, P, { who, hears }); S.found = found; S.said.set(found.win.l, S.t);
    S.now = { who, line: found.win.l.line, about: found.win.l.about, start: S.t, end: S.t + lasts(found.win.l.line), reply: hears !== 'idle' }; S.stale = null;
    if (!S.now.reply) S.early = P.when === WHEN[1] ? judge(S, P, { who: other(who), hears: S.now.about }) : null;
  }
  function endLine(S, P) {
    const { who, about, reply } = S.now;
    if (reply) { S.now = null; S.wait = 1.1; S.next = who; return; }
    if (S.early) {
      const found = S.early, l = found.win.l, missing = Object.keys(l.tests).find((name) => S.world[name] !== l.tests[name]), late = missing || (Object.keys(l.tests).length === 0 && NEEDS[about] && S.world[NEEDS[about]] ? NEEDS[about] : null);
      S.found = found; S.said.set(l, S.t); S.now = { who: other(who), line: l.line, about: null, start: S.t, end: S.t + lasts(l.line), reply: true }; S.stale = late; S.early = null; return;
    }
    ask(S, P, other(who), about);
  }
  function flip(S, name) { S.world[name] = 1 - S.world[name]; S.turned = name; S.pop = { name, t: 1 }; if (!S.now) S.wait = Math.min(S.wait, 0.45); }

  const WHEN = ['when the line ends', 'when it starts'];
  const PILL = { w: 121, h: 46, y: VIEW + 7 }, pillAt = (k) => 8 + k * 126;
  function touched(S, m) {
    const k = Math.floor((m.x - 8) / 126);
    if (m.y > PILL.y - 6 && m.y < LIST) return FACTS[clamp(k, 0, 4)];
    if (m.y > VIEW) return null;
    if (S.world.bird && Math.hypot(m.x - S.birdAt[0], m.y - S.birdAt[1]) < 40) return 'bird';
    if (S.world.sheep && Math.hypot(m.x - S.sheepAt[0], m.y - S.sheepAt[1]) < 50) return 'sheep';
    if (S.world.boat && Math.hypot(m.x - S.boatAt[0], m.y - S.boatAt[1]) < 36) return 'boat';
    if (Math.hypot(m.x - project(-1.62, 0.3, 0.4)[0], m.y - 170) < 95) return 'bird';
    return m.y < 130 && m.x > W * 0.6 ? 'night' : m.y < 130 ? 'rain' : null;
  }
  // A hand that changes something before a line, and sometimes in the middle of one.
  const TOUR = ['bird', '-', 'night', 'bird!', 'rain', 'bird', 'boat', '-', 'sheep', 'night', 'boat!', 'bird!', 'rain!', 'sheep', 'boat', 'night', 'rain', 'sheep', '-', 'night', 'boat', 'rain'];
  function selfPlay(S, dt) {
    S.hand ||= { x: W * 0.7, y: H + 40 };
    if (!S.goal) {
      const step = TOUR[S.step % TOUR.length], name = step.replace('!', '');
      if (step === '-') { if (S.now?.reply && S.seen !== S.now) { S.seen = S.now; S.step++; } }
      else if (step.endsWith('!')) { if (S.now && !S.now.reply && S.now.about && NEEDS[S.now.about] === name && S.t > S.now.start + 1.0) S.goal = { name, at: S.t + 0.5 }; else if (S.now?.reply && S.t > S.now.end - 0.9 && S.seen !== S.now) { S.seen = S.now; if (++S.skips > 1) { S.skips = 0; S.step++; } } }
      else if (S.now?.reply && S.t > S.now.end - 0.9) S.goal = { name, at: S.t + 1.0 };
      else if (!S.now && S.wait > 0.3) S.goal = { name, at: S.t + 0.7 };
    }
    const k = S.goal ? FACTS.indexOf(S.goal.name) : -1; S.hand.x = toward(S.hand.x, k < 0 ? W * 0.62 : pillAt(k) + 80, 7, dt); S.hand.y = toward(S.hand.y, k < 0 ? H + 40 : PILL.y + 30, 7, dt);
    if (S.goal && S.t > S.goal.at) { flip(S, S.goal.name); S.goal = null; S.step++; S.skips = 0; }
  }

  // ---------------------------------------------------------------- the picture
  const PERCH = [-1.56, 1.56, 0.12];
  function render(ctx, S) {
    const s = open();
    if (!s) { ctx.fillStyle = '#28506a'; ctx.fillRect(0, 0, W, VIEW); U.text(ctx, 'This demo draws its scene with WebGL, which is not available in this browser', W / 2, VIEW / 2, C.ink, 14, 'center'); return; }
    if (!s.ready) { ctx.fillStyle = '#5f9fb8'; ctx.fillRect(0, 0, W, VIEW); return; }
    const r = GL.get(), now = performance.now(), gap = now - s.last, { light, view, gull, lamb } = s; s.last = now;
    // A slow computer gets a softer picture instead of a slower one.
    if (gap < 200) s.slow = toward(s.slow, gap > 21 ? 1 : 0, 1, 0.02);
    if (s.slow > 0.75 && s.sharp > 0.55) { s.sharp *= 0.82; s.slow = 0; }
    const { show } = S; light.uTime.value = S.t; light.uNight.value = show.night; light.uRain.value = show.rain;
    const speaks = (who) => (S.now?.who === who && S.t < S.now.end - 0.5 ? 1 : 0), syllable = (who) => (speaks(who) ? ease(0.5 + 0.75 * Math.sin((S.t - S.now.start) * 15) * Math.sin((S.t - S.now.start) * 6.1 + 1)) : 0);
    light.uGlow.value.set([0.75 + 0.5 * S.wake[0], 0.75 + 0.5 * S.wake[1], 0, 0]); view.u.uTalk.value.set(S.mouth[0] = lerp(S.mouth[0], syllable('Grum'), 0.6), S.mouth[1] = lerp(S.mouth[1], syllable('Pip'), 0.6));
    const blink = (k) => { const u = (S.t * 0.23 + k * 0.37) % 1; return u < 0.03 ? Math.sin(u / 0.03 * Math.PI) : 0; }; view.u.uBlink.value.set(Math.max(blink(0), 0.18), blink(1.3)); S.look.forEach((l, k) => view.u.uLookAt.value[k].set(l[0], l[1]));
    // boat
    const bx = -1.95 + ((S.sail * 0.030) % 1) * 3.9; view.u.uBoat.value.set([bx, -0.128, 0.17 * (0.7 + 0.3 * show.boat), show.boat]); S.boatAt = [W / 2 + bx * VIEW / 2, VIEW / 2 + 0.05 * VIEW];
    // sheep
    const walk = ease(show.sheep), sx = lerp(4.2, 0.42 + 0.22 * Math.sin(S.t * 0.13), walk), moving = show.sheep > 0.01 && show.sheep < 0.97 ? 1 : 0, sy = meadow(sx, SHEEP_Z) + 0.25; light.uSheep.value.set([sx, SHEEP_Z, clamp(show.sheep * 4, 0, 1)]); S.sheepAt = project(sx, sy, SHEEP_Z);
    S.graze = toward(S.graze ?? 0, moving || S.now?.about === 'sheep' || Math.sin(S.t * 0.7) < -0.2 ? 0 : 1, 9, 1 / 60); const trot = S.t * 9 % 4; lamb.u.uFlip.value = S.world.sheep ? -1 : 1;
    lamb.u.uPlace.value.set([sx, sy, SHEEP_Z]); lamb.u.uCell.value.set(moving ? [12 + Math.floor(trot), 12 + Math.floor(trot), 0] : [8, 10, ease(S.graze * 1.6 - 0.3)]);
    // bird: it comes in from the right and leaves to the left
    const b = show.bird, fly = b < 0.985 ? 1 : 0, u = ease(b), home = PERCH; const gx = S.world.bird ? lerp(4.2, home[0], u) : lerp(-4.6, home[0], u), gy = home[1] + (1 - u) * (S.world.bird ? 0.75 : 0.9) + Math.sin(u * Math.PI) * 0.12, gz = home[2] + (1 - u) * 0.6; S.birdAt = project(gx, gy, gz);
    const beat = Math.floor(S.t * 13) % 6, peek = Math.sin(S.t * 1.3) > 0.2 ? 1 : 0; gull.u.uFlip.value = -1; gull.u.uPlace.value.set([gx, gy, gz]); gull.u.uCell.value.set(fly ? [2 + beat, 2 + beat, 0] : [peek, peek, 0]);
    const place = (beast, at, size, hop) => beast.u.uRect.value.set([at[0] / W * 2 - 1, 1 - (at[1] - hop) / VIEW * 2, 0.42 * size * at[2] * 2 / W, 0.35 * size * at[2] * 2 / VIEW]); place(gull, S.birdAt, 1, fly ? Math.sin(S.t * 11) * 2 : 0); place(lamb, S.sheepAt, 1, moving * Math.abs(Math.sin(S.t * 9)) * 4);

    const d = s.sharp, pw = Math.round(WIDE * d), ph = Math.round(TALL * d); r.setSize(pw, ph, false); r.setViewport(0, 0, pw, ph); r.autoClear = false; r.clear(); r.render(view.scene, s.camera);
    if (show.bird > 0.005) r.render(gull.scene, s.camera);
    r.render(s.grass.scene, s.camera);
    if (show.sheep > 0.005) r.render(lamb.scene, s.camera);
    if (show.rain > 0.01) r.render(s.rain.scene, s.camera);
    r.autoClear = true; ctx.drawImage(r.domElement, 0, 0, W, VIEW);
  }

  // ---------------------------------------------------------------- words on top
  const write = (ctx, words, x, y, size, color, align = 'left', weight = 600) => { ctx.font = U.font(size, weight); ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color; ctx.fillText(words, x, y); };
  const box = (ctx, x, y, w, h, r, fill, edge) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1; } };
  const TINT = { Grum: '#ffb35c', Pip: '#6fe6bf' };
  function icon(ctx, name, x, y, color) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
    if (name === 'night') { ctx.arc(-1, 0, 8.5, 0.3 * Math.PI, 1.7 * Math.PI); ctx.arc(3.4, 0, 7.4, 1.62 * Math.PI, 0.38 * Math.PI, true); ctx.closePath(); ctx.fill(); }
    if (name === 'rain') { ctx.arc(-4, -2, 4.5, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(1, -4, 5, Math.PI * 1.1, Math.PI * 1.9); ctx.arc(6, -1, 3.6, Math.PI * 1.5, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.beginPath(); for (const k of [-5, 0.5, 6]) { ctx.moveTo(k, 5.5); ctx.lineTo(k - 2, 10); } ctx.stroke(); }
    if (name === 'bird') { ctx.moveTo(-10, -1); ctx.quadraticCurveTo(-5, -8, 0, 0); ctx.quadraticCurveTo(5, -8, 10, -1); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 1.5, 2, 0, 7); ctx.fill(); }
    if (name === 'boat') { ctx.moveTo(-10, 4); ctx.lineTo(10, 4); ctx.lineTo(6, 9); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 1); ctx.lineTo(8, 1); ctx.closePath(); ctx.fill(); }
    if (name === 'sheep') { for (const [a, b, c] of [[-4, -1, 5], [1, -3, 5], [3, 1, 5], [-2, 2, 5]]) { ctx.moveTo(a + c, b); ctx.arc(a, b, c, 0, 7); } ctx.fill(); ctx.beginPath(); ctx.ellipse(10, -1, 2.6, 3.6, 0.3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3, 10); ctx.moveTo(3, 6); ctx.lineTo(3, 10); ctx.stroke(); }
    ctx.restore();
  }
  function overlay(ctx, S, P) {
    const now = S.now;
    if (now) {
      const age = S.t - now.start, left = now.who === 'Grum', full = now.line, shown = full.slice(0, Math.ceil(age * 34)), a = clamp(age * 8, 0, 1) * clamp((now.end - S.t) * 6, 0, 1); ctx.font = U.font(23, 600);
      const w = ctx.measureText(full).width + 44, tip = left ? 238 : 470, x = clamp(left ? 216 : W - 20 - w, 12, W - 12 - w), y = 14; ctx.globalAlpha = a; box(ctx, x, y, w, 50, 16, C.bg + 'ec'); ctx.beginPath(); const foot = clamp(tip, x + 28, x + w - 40); ctx.moveTo(foot - 11, y + 49); ctx.lineTo(foot + (left ? -20 : -4), y + 68); ctx.lineTo(foot + 11, y + 49); ctx.fill();
      write(ctx, shown, x + 22, y + 33, 23, TINT[now.who]); if (!now.reply) { ctx.fillStyle = TINT[now.who] + '60'; ctx.fillRect(x + 22, y + 42, (w - 44) * clamp(age / (now.end - now.start), 0, 1), 2.5); } ctx.globalAlpha = 1;
      if (S.stale && age > 0.4) { ctx.font = U.font(17, 600); const words = 'Chosen too early: the world has changed', q = ctx.measureText(words).width + 28; box(ctx, W / 2 - q / 2, 88, q, 32, 16, C.bg + 'ec'); write(ctx, words, W / 2, 110, 17, C.bad, 'center'); }
    }
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, H - VIEW);
    FACTS.forEach((name, k) => { const x = pillAt(k), yes = S.world[name], pop = S.pop?.name === name ? S.pop.t : 0; box(ctx, x - pop * 3, PILL.y - pop * 3, PILL.w + pop * 6, PILL.h + pop * 6, 23, yes ? '#f6f4ec' : C.bg2, yes ? null : C.ink + '50'); icon(ctx, name, x + 25, PILL.y + 22, yes ? C.bg : C.ink); write(ctx, name, x + 45, PILL.y + 30, 19, yes ? C.bg : C.ink); });

    const { q, rows, win, all, passed } = S.found, y0 = LIST + 25;
    write(ctx, q.who, 14, y0, 19, TINT[q.who], 'left', 700); const nw = ctx.measureText(q.who).width; write(ctx, q.hears === 'idle' ? `looks for something to say` : 'looks for an answer', 14 + nw + 7, y0, 18, C.ink); write(ctx, `${passed} of ${all} rules pass`, W - 14, y0, 18, C.mute, 'right');
    rows.forEach((row, k) => {
      const y = LIST + 38 + k * 36, won = row === win; box(ctx, 8, y, W - 16, 32, 8, won ? C.good + '2e' : C.bg2); U.circle(ctx, 27, y + 16, 12, won ? C.good : C.grid); write(ctx, String(row.l.size), 27, y + 22, 17, won ? C.bg : C.mute, 'center', 700); let x = 47;
      const chips = row.rested ? row.tests : [...row.tests, { name: 'said lately', ok: false }];
      for (const t of chips) { ctx.font = U.font(17, 600); const w = ctx.measureText(t.name).width; write(ctx, t.name, x, y + 22, 17, t.ok ? (won ? C.good : C.ink) : C.bad); if (!t.ok) { ctx.fillStyle = C.bad; ctx.fillRect(x - 1, y + 16, w + 2, 2); } x += w + 14; }
      const room = W - 22 - x - 6; if (room > 90) { ctx.font = U.font(15.5, 500); let words = `“${row.l.line}”`; if (ctx.measureText(words).width > room) { while (words.length > 4 && ctx.measureText(`${words}…`).width > room) words = words.slice(0, -1); words = `${words.trimEnd()}…`; } write(ctx, words, W - 20, y + 21.5, 15.5, won ? C.ink : C.mute, 'right', 500); }
    });
    if (S.hand && S.hand.y < H + 20) U.pointer(ctx, S.hand.x, S.hand.y);
    U.captions = [{ color: C.good, caption: 'The number is how many tests a rule has. The highest number that passes every test speaks. A rule with one failed test is out.' }, P.when === WHEN[0] ? { color: C.ink, caption: 'The other stone looks for its answer when the line ends, so the answer fits the world of that moment.' } : { color: C.bad, caption: 'The answer is picked together with the first line. Change something in between and it no longer fits.' }];
  }

  define('dynamic-dialogue-rules', {
    h: H, fidelity: 'playable',
    play: { controls: 'change the world while they talk', tap: 'Tap' },
    hint: 'Turn on night, rain, a bird, a boat or a sheep. Each is a fact, and each line is a rule that tests facts. Try them all at once. Then take the bird away while Grum is talking about it and listen to the answer. Pick the answers too early, or switch the memory off, to hear what goes wrong.',
    modelNote: `The two stones know ${LINES.length} lines, all matched by the rules you see. A shipped game has thousands, with many more facts in each query, and sorts the rules into groups so that it only tests a few.`,
    params: [
      { k: 'when', label: 'The answer is picked', type: 'select', options: WHEN, v: WHEN[0] },
      { k: 'memory', label: 'They remember what they said', type: 'bool', v: true },
    ],
    init(P) {
      const S = { t: 0, world: { night: 0, rain: 0, bird: 0, boat: 0, sheep: 0 }, show: { night: 0, rain: 0, bird: 0, boat: 0, sheep: 0 }, said: new Map(), random: U.rng(4), wait: 0, next: 'Grum', step: 0, skips: 0, sail: 9, quiet: 0, look: [[0.4, 0], [-0.4, 0]], wake: [0, 0], mouth: [0, 0], birdAt: [0, 0], sheepAt: [0, 0], boatAt: [0, 0], hand: null };
      ask(S, P, 'Grum', 'idle');
      return S;
    },
    update(S, dt, P, I) {
      S.t += dt; S.sail += dt;
      if (I.auto) { if (S.t > S.quiet) selfPlay(S, dt); } // a visitor who listens is not in a hurry
      else { S.hand = null; S.goal = null; S.quiet = S.t + 14; if (I.mouse.clicked) { const name = touched(S, I.mouse); if (name) flip(S, name); } FACTS.forEach((name, k) => { if (I.pressed.has(`Digit${k + 1}`)) flip(S, name); }); }
      if (S.now && S.t >= S.now.end) endLine(S, P);
      if (!S.now && (S.wait -= dt) <= 0) ask(S, P, S.next, 'idle');
      if (S.pop && (S.pop.t -= dt * 3) <= 0) S.pop = null;
      const { show, world } = S; for (const name of ['night', 'rain', 'boat']) show[name] = toward(show[name], world[name], name === 'night' ? 2.2 : 2.6, dt);
      show.bird = clamp(show.bird + (world.bird ? dt / 1.15 : -dt / 1.1), 0, 1); show.sheep = clamp(show.sheep + (world.sheep ? dt / 2.6 : -dt / 2.2), 0, 1);
      // eyes: to the other stone, or to what is being talked about
      const about = S.now?.about || (S.now?.reply ? S.lastAbout : null); if (S.now?.about) S.lastAbout = S.now.about; const spot = { bird: [[0.25, 0.75], [-0.85, 0.65]], sheep: [[0.75, -0.65], [-0.35, -0.7]], stars: [[0.5, 0.7], [-0.2, 0.75]], rain: [[0.1, 0.7], [-0.1, 0.7]], boat: [[0.65, -0.05], [-0.65, 0.05]] }[about] || [[0.55, -0.05], [-0.60, 0.12]];
      S.look.forEach((l, k) => { l[0] = toward(l[0], spot[k][0] + 0.06 * Math.sin(S.t * 0.7 + k), 5, dt); l[1] = toward(l[1], spot[k][1], 5, dt); S.wake[k] = toward(S.wake[k], S.now?.who === (k ? 'Pip' : 'Grum') ? 1 : 0, 6, dt); });
    },
    draw(ctx, S, P) { render(ctx, S); overlay(ctx, S, P); },
  });
})();
