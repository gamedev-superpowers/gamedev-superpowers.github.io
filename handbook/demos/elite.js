// Elite's galaxy from six bytes: 256 stars, their names and their people come out of one repeated addition.
// The arithmetic follows the BBC Micro game. The planets and portraits are drawn here from the same bits.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const TAU = Math.PI * 2, W = U.W, H = 574;
  const CHART = { w: W, h: 320 }, K = W / 256;
  const BOARD = { x: 8, y: 356, w: 23, gap: 10, h: 34, row: 38 }, SLOTS = { x: 8, y: 478, w: 60, h: 36 };
  const NEXT = { x: 8, y: 526, w: 214, h: 40 }, JUMP = { x: 230, y: 526, w: 158, h: 40 }, CARD = { x: 400, y: 328, w: 240, h: 246 };
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const surface = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  // ---------------------------------------------------------------- the arithmetic of the game
  // The letter pairs and the three start numbers are data of the original game (David Braben and Ian Bell, 1984).
  const PAIRS = 'ALLEXEGEZACEBISOUSESARMAINDIREA ERATENBERALAVETIEDORQUANTEISRION'.match(/../g);
  const FIRST = [0x5a4a, 0x0248, 0xb753], TWISTS = 4;
  const twist = ([a, b, c]) => [b, c, (a + b + c) & 0xffff];
  const untwist = ([a, b, c]) => [(c - a - b) & 0xffff, a, b];
  const again = (fn, seeds, n) => { for (let i = 0; i < n; i++) seeds = fn(seeds); return seeds; };
  const roll = (v) => ((v << 1) & 0xfefe) | ((v >> 7) & 0x0101); // each byte turns one place to the left
  const pairOf = (seeds) => { const n = (seeds[2] >> 8) & 31; return n ? PAIRS[n].trim() : ''; };
  const pairsOf = (seeds) => { const n = seeds[0] & 64 ? 4 : 3, list = []; for (let i = 0; i < n; i++) { list.push(pairOf(seeds)); seeds = twist(seeds); } return list; };
  const ECONOMY = ['Rich Industrial', 'Average Industrial', 'Poor Industrial', 'Mainly Industrial', 'Mainly Agricultural', 'Rich Agricultural', 'Average Agricultural', 'Poor Agricultural'];
  const GOVERNMENT = ['Anarchy', 'Feudal', 'Multi-government', 'Dictatorship', 'Communist', 'Confederacy', 'Democracy', 'Corporate State'];
  const SIZES = ['Large', 'Fierce', 'Small'], TINTS = ['Green', 'Red', 'Yellow', 'Blue', 'Black', 'Harmless'], TRAITS = ['Slimy', 'Bug-Eyed', 'Horned', 'Bony', 'Fat', 'Furry'], KINDS = ['Rodents', 'Frogs', 'Lizards', 'Lobsters', 'Birds', 'Humanoids', 'Felines', 'Insects'];
  function record(seeds, index) {
    const [s0, s1, s2] = seeds, pairs = pairsOf(seeds), name = pairs.join('').toLowerCase().replace(/^./, (c) => c.toUpperCase());
    const government = (s1 >> 3) & 7; let economy = (s0 >> 8) & 7; if (government < 2) economy |= 2;
    const tech = (economy ^ 7) + ((s1 >> 8) & 3) + ((government + 1) >> 1), people = tech * 4 + economy + government + 1, human = !(s2 & 128), trait = ((s0 ^ s1) >> 8) & 7, kind = (trait + ((s2 >> 8) & 3)) & 7, size = (s2 >> 10) & 7, tint = (s2 >> 13) & 7;
    const species = human ? 'Human Colonials' : [SIZES[size], TINTS[tint], TRAITS[trait], KINDS[kind]].filter(Boolean).join(' ');
    return { index, seeds, pairs, name, x: s1 >> 8, y: s0 >> 9, big: (s2 & 0xff | 0x50) < 144, government, economy, tech, people, human, trait, kind, size, tint, species, radius: (((s2 >> 8) & 15) + 11) * 256 + (s1 >> 8) };
  }
  const galaxy = (seeds) => Array.from({ length: 256 }, (_, i) => { const r = record(seeds, i); seeds = again(twist, seeds, TWISTS); return r; });
  const REACH = 18; // chart units: the game cuts the distance to whole units of 0.4 light years, and a full tank is 7
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Which bits make which fact: [row, highest bit, lowest bit]
  const FACTS = {
    name: { color: C.accent, bits: [[2, 12, 8], [0, 6, 6]] },
    place: { color: C.good, bits: [[1, 15, 8], [0, 15, 9]] },
    species: { color: C.violet, bits: [[2, 15, 8], [2, 7, 7], [0, 10, 8], [1, 10, 8]] },
    economy: { color: C.yellow, bits: [[0, 10, 8]] },
    government: { color: C.info, bits: [[1, 5, 3]] },
    tech: { color: C.blue, bits: [[1, 9, 8], [0, 10, 8], [1, 5, 3]] },
  };
  const ORDER = Object.keys(FACTS);
  const feeds = (fact, row, bit) => FACTS[fact].bits.some(([r, high, low]) => r === row && bit <= high && bit >= low);

  // ---------------------------------------------------------------- the sky
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const ramp = (stops, t) => { const k = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)); return stops[i].map((v, q) => lerp(v, stops[i + 1][q], k - i)); };
  const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
  const COLORS = {
    Government: { of: (r) => r.government / 7, stops: ['#ff4d5e', '#ff9a52', '#ffe08a', '#a8f0d0', '#6cc6ff'].map(hex), ends: ['Anarchy', 'Corporate State'] },
    Economy: { of: (r) => 1 - r.economy / 7, stops: ['#5fe07a', '#c8f07a', '#ffd27a', '#ff8a5e', '#e06cff'].map(hex), ends: ['Poor farms', 'Rich industry'] },
    'Tech level': { of: (r) => r.tech / 14, stops: ['#7a4a34', '#e0803c', '#ffe08a', '#d8fff4', '#7ad8ff'].map(hex), ends: ['Level 1', 'Level 15'] },
  };
  const DUST = [['#0b0d1e', '#3a2a7a', '#c8508a', '#ffb27a'], ['#071318', '#0f5a66', '#3fb0a0', '#ffe0a0'], ['#150a12', '#6a1f3c', '#e0603c', '#ffd890'], ['#080c1c', '#2440a0', '#4aa0e8', '#d8f0ff'], ['#0c1210', '#2a6a3c', '#a0c04a', '#fff0b0'], ['#120a1c', '#5a2a90', '#a060e0', '#ffc8f0'], ['#120e08', '#7a4a1c', '#e0a040', '#fff0c8'], ['#0a1018', '#34506a', '#90b0c0', '#ffd8c8']].map((l) => l.map(hex));
  const skies = [], jobs = [];
  function* cloud(n) {
    const w = 240, h = 120, c = surface(w, h), g = c.getContext('2d'), image = g.createImageData(w, h), px = image.data, fbm = (x, y, s) => { let v = 0, a = 0.5; for (let i = 0; i < 5; i++) { v += a * U.vnoise(x, y, s + i); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= 0.5; } return v; };
    for (let y = 0; y < h; y++) { if (y & 1) yield; for (let x = 0; x < w; x++) {
      const u = x / 45 + 10, v = y / 45 + 10, bend = fbm(u * 0.8, v * 0.8, n * 31) * 2.4, fog = fbm(u + bend, v + bend * 0.6, n * 31 + 9), dark = fbm(u * 2 + bend, v * 2, n * 31 + 17), arm = 1 - Math.min(1, Math.abs((y / h - 0.5) * 1.5 + Math.sin(x / w * 3 + n) * 0.32));
      const k = clamp((fog - 0.34) * 1.9 * (0.35 + arm * 0.95) - Math.max(0, dark - 0.52) * 1.5, 0, 1), rgb = ramp(DUST[n], k * 0.86), i = (y * w + x) * 4; px[i] = rgb[0] * 0.72; px[i + 1] = rgb[1] * 0.72; px[i + 2] = rgb[2] * 0.76; px[i + 3] = 255;
    } }
    g.putImageData(image, 0, 0); return c;
  }
  function sky(n, slices = Infinity) { // whole when it is needed now, or a slice at a time for the galaxy after this one
    for (let i = 0; i < slices && !skies[n]; i++) { const { done, value } = (jobs[n] ||= cloud(n)).next(); if (done) skies[n] = value; }
    return skies[n];
  }
  function web(S) { const c = (S.web ||= surface(W * 2, CHART.h * 2)), g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.scale(2, 2); g.strokeStyle = C.ink; g.lineWidth = 0.8; g.stroke(S.links); }
  const GRAINS = Array.from({ length: 420 }, (_, i) => [U.hash(i, 1, 5) * CHART.w, U.hash(i, 2, 5) * CHART.h, U.hash(i, 3, 5)]);
  const glows = new Map();
  function glow(key, rgb) {
    if (glows.has(key)) return glows.get(key);
    const c = surface(64, 64), g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.09, css(rgb.map((v) => lerp(v, 255, 0.6)), 0.95)); f.addColorStop(0.24, css(rgb, 0.42)); f.addColorStop(0.55, css(rgb, 0.1)); f.addColorStop(1, css(rgb, 0));
    g.fillStyle = f; g.fillRect(0, 0, 64, 64); glows.set(key, c); return c;
  }

  // ---------------------------------------------------------------- a planet, turned from a flat map
  const GLOBE = 128, BALL = (() => { const list = new Float32Array(GLOBE * GLOBE * 4); for (let y = 0; y < GLOBE; y++) for (let x = 0; x < GLOBE; x++) { const u = (x + 0.5) / GLOBE * 2 - 1, v = (y + 0.5) / GLOBE * 2 - 1, d = u * u + v * v, z = Math.sqrt(Math.max(0, 1 - d)), i = (y * GLOBE + x) * 4; list[i] = d < 1 ? Math.atan2(u, z) / TAU : 9; list[i + 1] = Math.asin(clamp(v, -1, 1)) / Math.PI + 0.5; list[i + 2] = Math.max(0, -0.62 * u - 0.46 * v + 0.64 * z); list[i + 3] = Math.min(1, (1 - Math.sqrt(d)) * GLOBE * 0.4); } return list; })();
  const FARM = ['#2f7a3c', '#7fae4a', '#d8c878', '#f4f0dc'].map(hex), WORKS = ['#4a3a34', '#8a6a50', '#b89a78', '#e8dcc8'].map(hex), SEAS = ['#10306a', '#0f5a7a', '#5a2a6a', '#7a3a24', '#14504a'].map(hex);
  function mapOf(r) {
    const w = 256, h = 128, land = new Uint8Array(w * h * 3), city = new Uint8Array(w * h), [s0, s1, s2] = r.seeds, seed = (s0 ^ (s1 << 3) ^ s2) & 0xffff, sea = SEAS[(s0 ^ s2) % 5], level = 0.42 + ((s1 & 63) / 63) * 0.18, stops = r.economy > 3 ? FARM : WORKS;
    const field = (x, y, cells, s) => { const u = (x / w) * cells, i = Math.floor(u), j = Math.floor(y / h * cells * 0.5), f = u - i, g = y / h * cells * 0.5 - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), n = (i + 1) % cells; return lerp(lerp(U.hash(i, j, s), U.hash(n, j, s), a), lerp(U.hash(i, j + 1, s), U.hash(n, j + 1, s), a), b); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = field(x, y, 6, seed) * 0.5 + field(x, y, 13, seed + 1) * 0.26 + field(x, y, 29, seed + 2) * 0.15 + field(x, y, 61, seed + 3) * 0.09, cold = Math.abs(y / h - 0.5) * 2, cloud = field(x, y, 9, seed + 7) * 0.55 + field(x, y, 24, seed + 8) * 0.45, i = y * w + x;
      let c = v < level ? sea.map((q) => q * (0.7 + (v / level) * 0.7)) : ramp(stops, (v - level) * 4.2); if (cold + v * 0.25 > 0.98) c = [232, 240, 244];
      if (cloud > 0.6) c = c.map((q) => lerp(q, 250, Math.min(0.85, (cloud - 0.6) * 5)));
      land.set(c.map((q) => clamp(q, 0, 255)), i * 3); if (v > level && U.hash(x, y, seed) < (r.tech / 14) ** 1.6 * 0.4 * field(x, y, 29, seed + 5)) city[i] = 255;
    }
    return { land, city, w, h };
  }
  function planet(S, r) {
    if (S.map.of !== r.name + r.index + r.radius && (!S.map.of || (S.built === 256 && S.press <= 0.5))) { S.map = { ...mapOf(r), of: r.name + r.index + r.radius }; }
    const { land, city, w, h } = S.map, { g, image, c } = S.globe, px = image.data, spin = S.t * 0.014 + 2;
    for (let i = 0, k = 0; k < px.length; k += 4, i += 4) {
      if (BALL[i] > 5) { px[k + 3] = 0; continue; }
      const u = BALL[i] + spin, fx = (u - Math.floor(u)) * w, fy = clamp(BALL[i + 1] * h, 0, h - 1.01), x = Math.floor(fx), y = Math.floor(fy), a = fx - x, b = fy - y, x1 = (x + 1) % w, p = y * w + x % w, q = y * w + x1, sun = BALL[i + 2], day = Math.min(1, sun * 1.5) * 1.12 + 0.03;
      const wp = (1 - a) * (1 - b), wq = a * (1 - b), wr = (1 - a) * b, ws = a * b, mix = (m, n, o) => m[p * n + o] * wp + m[q * n + o] * wq + m[(p + w) * n + o] * wr + m[(q + w) * n + o] * ws, night = sun < 0.16 ? (mix(city, 1, 0) / 255) * (1 - sun * 6) * 1.5 : 0;
      px[k] = mix(land, 3, 0) * day + 255 * night; px[k + 1] = mix(land, 3, 1) * day + 190 * night; px[k + 2] = mix(land, 3, 2) * day + 90 * night + (1 - BALL[i + 3]) * 60 * sun; px[k + 3] = BALL[i + 3] * 255;
    }
    g.putImageData(image, 0, 0); return c;
  }

  // ---------------------------------------------------------------- portraits: a bust built from the words of the species
  const SKINS = { Green: ['#14432a', '#3f9a4c', '#a8e07a'], Red: ['#5a1420', '#d0403c', '#ff9a7a'], Yellow: ['#7a4a10', '#e8b030', '#fff0a0'], Blue: ['#142a66', '#3f78d8', '#a0d8ff'], Black: ['#07080c', '#262a34', '#6a7488'], Harmless: ['#7a4a78', '#e8a8d0', '#fff0f8'] };
  const PLAIN = [['#3a2a24', '#8a6a58', '#d8b89c'], ['#26442a', '#6a9048', '#c8d878'], ['#3a3a1c', '#8a8a40', '#d8d088'], ['#5a2014', '#c8582c', '#ffb070'], ['#3a3040', '#8a7a98', '#e0d0e8'], ['#2c3a40', '#7a949c', '#d0e8e8'], ['#4a2c14', '#c08040', '#ffd8a0'], ['#1c3a34', '#3f8a78', '#a0e8c8']];
  const PEOPLE = [['#4a2a1c', '#8a5638', '#c89068'], ['#5a3a28', '#b07c58', '#e8bc94'], ['#6a4634', '#d8a484', '#ffe0c8'], ['#2c1a14', '#5a3a2a', '#9a6a50']];
  function portrait(g, r, t) {
    const seed = r.seeds[0] ^ r.seeds[2], is = (word) => !r.human && (SIZES[r.size] === word || TINTS[r.tint] === word || TRAITS[r.trait] === word), kind = r.human ? 8 : r.kind;
    const [dark, mid, light] = r.human ? PEOPLE[seed & 3] : SKINS[TINTS[r.tint]] || PLAIN[kind], scale = is('Large') ? 1.16 : is('Small') ? 0.76 : 1, wide = is('Fat') ? 1.22 : is('Bony') ? 0.86 : 1, blink = (t * 0.31 + (seed % 7) / 7) % 1 > 0.965 ? 0.08 : 1, look = Math.sin(t * 0.5 + seed) * 2.2, eye = is('Bug-Eyed') ? 1.55 : 1;
    const both = (fn) => { fn(1); g.save(); g.scale(-1, 1); fn(-1); g.restore(); };
    const shade = (y0 = -46, y1 = 48) => { const f = g.createRadialGradient(-20, y0 * 0.55, 4, 0, 4, 78); f.addColorStop(0, light); f.addColorStop(0.42, mid); f.addColorStop(1, dark); return f; };
    const blob = (x, y, rx, ry, fill, turn = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, TAU); g.fill(); };
    const form = (fill, ...p) => { g.fillStyle = fill; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) p.length - i >= 4 ? g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]) : g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
    const line = (color, width, ...p) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(p[0], p[1]); if (p.length === 6) g.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const eyes = (x, y, s, iris, slit) => both((side) => { const q = s * eye; g.save(); g.translate(x, y); g.scale(1, blink); blob(0, 0, q, q * 0.94, '#fbfaf2'); blob(look * side * 0.5, 0, q * 0.68, q * 0.72, iris); blob(look * side * 0.5, 0, slit ? q * 0.16 : q * 0.36, q * (slit ? 0.62 : 0.38), '#08080c'); blob(look * side * 0.5 - q * 0.24 * side, -q * 0.28, q * 0.17, q * 0.17, '#fff'); g.restore(); if (is('Fierce')) line(dark, 5.5, x - q * 1.1, y - q * 0.25, x + q * 1.2, y - q * 1.25); });
    const furry = (list) => { if (!is('Furry')) return; g.lineCap = 'round'; for (const [x, y, rx, ry] of list) for (let i = 0; i < 46; i++) { const a = (i / 46) * TAU, l = 7 + 5 * U.hash(i, 1, 7), wave = Math.sin(t * 1.3 + i) * 0.05; line(i % 3 ? mid : light, 2.4, x + Math.cos(a) * rx * 0.94, y + Math.sin(a) * ry * 0.94, x + Math.cos(a + wave) * (rx + l), y + Math.sin(a + wave) * (ry + l) + 2); } };
    g.save(); g.lineCap = g.lineJoin = 'round'; g.translate(0, Math.sin(t * 1.4) * 1.4 + (1 - scale) * 34); g.scale(scale, scale);
    // shoulders in work clothes: overalls for industry, a shawl for farms
    const cloth = r.economy > 3 ? ['#234a34', '#5a9a5c', '#d8c070'] : ['#33333c', '#c06a30', '#ffd070'], thick = is('Fat') ? 1.2 : is('Bony') ? 0.8 : 1;
    g.save(); g.scale(thick, 1); form(cloth[0], -86, 124, -84, 66, -30, 54, 0, 40, 30, 54, 84, 66, 86, 124); form(cloth[1], -78, 124, -74, 72, -28, 60, 0, 86, 28, 60, 74, 72, 78, 124); line(cloth[2], 3.4, -30, 60, 0, 90, 30, 60); if (r.economy < 4) both(() => line(cloth[0], 7, 34, 64, 40, 124)); else both(() => { for (let i = 0; i < 3; i++) line(cloth[2], 2, 40 + i * 12, 70 + i * 3, 48 + i * 12, 122); }); g.restore();
    form(shade(), -17, 28, -15, 50, -22, 62, 0, 78, 22, 62, 15, 50, 17, 28);
    g.save(); g.scale(wide, 1);
    if (is('Horned')) both(() => { form('#e8dcc0', 16, -30, 34, -52, 30, -78, 48, -52, 32, -22); line('#a08a60', 2, 24, -40, 32, -43); line('#a08a60', 2, 29, -51, 37, -52); });
    if (kind === 0) { both(() => { blob(37, -36, 23, 25, dark); blob(37, -36, 19, 21, mid); blob(38, -34, 12, 14, '#e8a0a0'); }); furry([[0, 2, 40, 42]]); blob(0, 0, 40, 41, shade()); blob(0, 23, 23, 20, light); eyes(17, -8, 8.5, '#30201c'); blob(0, 11, 7, 5, '#d8607a'); line(dark, 2, 0, 16, 0, 25); g.fillStyle = '#fffbe8'; g.fillRect(-6, 27, 5.6, 11); g.fillRect(0.4, 27, 5.6, 11); both(() => { line('#fff8', 1.2, 13, 19, 48, 12); line('#fff8', 1.2, 13, 23, 48, 26); }); }
    if (kind === 1) { both(() => blob(31, -22, 20, 21, shade())); blob(0, 8, 58, 36, shade()); blob(0, 30, 42, 17 + Math.max(0, Math.sin(t * 2.2)) * 5, light); eyes(31, -25, 13, '#e8a020', false); line(dark, 3.6, -46, 13, 0, 38, 46, 13); both(() => blob(6, 2, 2, 1.6, dark)); for (const [x, y, s] of [[-36, -2, 5], [40, 2, 4], [-14, -14, 4], [10, -18, 5], [22, -6, 3]]) blob(x, y, s, s * 0.8, dark + '88'); }
    if (kind === 2) { both(() => { for (let i = 0; i < 5; i++) form(i & 1 ? mid : light, 26 - i * 2, -36 + i * 13, 50, -50 + i * 15, 60 - i * 3, -46 + i * 17, 40, -22 + i * 13, 28 - i * 2, -24 + i * 14); }); form(shade(), 0, -50, 34, -50, 37, -14, 36, 10, 21, 34, 12, 46, 0, 46, -12, 46, -21, 34, -36, 10, -37, -14, -34, -50, 0, -50); for (let i = 0; i < 4; i++) for (let j = -1; j < 2; j++) line(dark + '99', 1.8, j * 13 - 6, -40 + i * 8, j * 13, -34 + i * 8, j * 13 + 6, -40 + i * 8); eyes(21, -8, 9, '#ffd23c', true); both(() => blob(5, 27, 2, 3, dark)); line(dark, 3, -20, 34, 0, 42, 20, 34); if (Math.sin(t * 1.1) > 0.8) line('#ff5a7a', 3, 0, 40, 0, 54, 5, 60); }
    if (kind === 3) { both((side) => { line(mid, 3, 12, -34, 34, -84, 74, -70 + Math.sin(t * 1.7 + side) * 6); line(mid, 6, 17, -26, 23, -48); blob(23, -52, 10 * eye, 10 * eye, '#f8f4e8'); blob(23 + look * side * 0.5, -52, 5 * eye, 6 * eye * blink, '#0a0a10'); if (is('Fierce')) line(dark, 5, 12, -58, 34, -68); g.save(); g.translate(68, 44); g.rotate(0.2 + Math.sin(t * 1.5 + side) * 0.08); line(mid, 12, 4, 44, 0, 12); blob(0, -6, 17, 25, shade()); form(dark, 2, -34, 8, -18, 0, -4, -7, -20, 2, -34); g.restore(); }); form(shade(), 0, -42, 40, -38, 38, 6, 32, 36, 0, 46, -32, 36, -38, 6, -40, -38, 0, -42); for (let i = 0; i < 3; i++) line(dark, 2.4, -30 + i * 4, -8 + i * 14, 0, 4 + i * 14, 30 - i * 4, -8 + i * 14); both(() => { line(light, 3, 4, 30, 8, 46); line(light, 3, 11, 28, 18, 42); }); }
    if (kind === 4) { both(() => { form(light, 4, -38, 20, -76, 34, -80, 24, -56, 12, -34); }); form(mid, -6, -36, -6, -86, 2, -92, 10, -64, 8, -34); furry([[0, -2, 39, 40]]); blob(0, -2, 39, 41, shade()); both(() => { blob(18, -8, 15, 16, light); for (let i = 0; i < 4; i++) line(dark + '88', 2, 26 - i * 4, 20 + i * 6, 32 - i * 4, 27 + i * 6); }); eyes(18, -9, 9.5, '#e06a20'); form('#f0a030', -13, 2, 0, -8, 13, 2, 8, 26, 0, 38, -8, 26, -13, 2); form('#c86a18', -11, 9, 0, 17, 11, 9, 6, 26, 0, 38, -6, 26, -11, 9); }
    if (kind === 5) { form(shade(), 0, -62, 48, -60, 43, -14, 36, 22, 10, 44, 0, 48, -10, 44, -36, 22, -43, -14, -48, -60, 0, -62); both((side) => { g.save(); g.translate(18, -4); g.rotate(-0.42); g.scale(eye, eye * blink); blob(0, 0, 14, 8.5, '#0a0a14'); blob(-4 * side, -3, 3.4, 2, '#fff'); g.restore(); if (is('Fierce')) line(dark, 5, 7, -8, 32, -22); }); line(dark, 2.4, -8, 29, 0, 33, 8, 29); both(() => blob(2.6, 15, 1.4, 1.8, dark)); for (let i = 0; i < 3; i++) line(dark + '77', 1.8, -16 + i * 2, -36 - i * 7, 0, -41 - i * 7, 16 - i * 2, -36 - i * 7); }
    if (kind === 6) { both(() => { form(mid, 12, -32, 34, -72, 44, -66, 48, -40, 38, -12); form('#e89aa0', 20, -34, 34, -60, 39, -56, 42, -40, 36, -22); }); furry([[0, 3, 44, 37]]); blob(0, 3, 45, 38, shade()); both(() => { blob(9, 21, 12, 9.5, light); line('#fffa', 1.2, 16, 20, 54, 13); line('#fffa', 1.2, 16, 24, 54, 28); line(dark, 3.4, 42, 0, 30, 3); line(dark, 3.4, 40, 10, 30, 11); }); for (const x of [-9, 0, 9]) line(dark, 3.6, x, -33, x * 0.7, -21); eyes(19, -4, 10, '#9ae03c', true); form('#e0708a', -6, 11, 0, 9, 6, 11, 2, 16, 0, 17, -2, 16, -6, 11); line(dark, 2, -9, 24, -2, 27, 0, 18); line(dark, 2, 9, 24, 2, 27, 0, 18); }
    if (kind === 7) { both((side) => { line(mid, 3.4, 9, -34, 16, -74, 44, -78 + Math.sin(t * 2 + side) * 5); blob(45, -78 + Math.sin(t * 2 + side) * 5, 5, 5, light); }); form(shade(), 0, -42, 40, -40, 34, -4, 24, 28, 0, 44, -24, 28, -34, -4, -40, -40, 0, -42); both(() => { blob(28, -12, 17 * eye, 24 * eye, '#5a1030', -0.35); blob(26, -15, 14 * eye, 20 * eye, '#d8344c', -0.35); for (let i = 0; i < 9; i++) blob(20 + (i % 3) * 7, -28 + Math.floor(i / 3) * 12, 2.2, 2.2, '#ffb0a0'); form(dark, 6, 30, 26, 40, 9, 60, 14, 44, 3, 38); if (is('Fierce')) line(dark, 5, 8, -30, 40, -42); }); }
    if (kind === 8) { const hair = ['#1c1410', '#5a3418', '#c89040', '#b8b8c0', '#a03c1c'][seed % 5], long = seed & 8; if (long) form(hair, 0, -56, 58, -56, 46, 40, 0, 60, -46, 40, -58, -56, 0, -56); both(() => blob(37, 0, 6, 9, mid)); form(shade(), 0, -48, 40, -48, 36, 0, 32, 34, 0, 46, -32, 34, -36, 0, -40, -48, 0, -48); form(hair, -38, -8, -46, -62, 0, -60, 46, -62, 38, -8, 30, -34, long ? -6 : 0, -34, -30, -36, -38, -8); eyes(14, -4, 7, ['#3a6ac8', '#4a8a4a', '#6a4424'][seed % 3]); both(() => line(hair, 3, 7, -15, 21, -16)); line(dark, 2, 0, 0, 4, 11, -1, 12); line('#a8443c', 3, -10, 24, 0, 30, 10, 24); line('#cfd6dc', 4, -38, -8, 0, -76, 38, -8); blob(39, 2, 6, 9, '#cfd6dc'); line('#cfd6dc', 2.4, 38, 8, 32, 28, 16, 28); blob(15, 28, 3, 2.4, '#ff5a4e'); }
    if (is('Fierce') && ![0, 4, 7, 8, 3].includes(kind)) both(() => form('#fffbe8', 5, kind === 1 ? 24 : 27, 12, kind === 1 ? 24 : 27, 9, kind === 1 ? 37 : 40));
    if (is('Slimy')) { for (const [x, y, l] of [[-34, 14, 20], [-20, 30, 14], [30, 18, 24], [18, 34, 10]]) { const d = l + Math.sin(t * 1.2 + x) * 5; line(light + 'cc', 5, x, y, x, y + d); blob(x, y + d, 3.8, 4.6, light); } blob(-20, -22, 11, 6, '#ffffffb0', -0.6); }
    if (is('Bony')) both(() => { line(dark, 4, 32, 6, 20, 16, 18, 30); line(light, 2, 34, -2, 26, 4); });
    g.restore(); g.restore();
  }

  // ---------------------------------------------------------------- the state: the first star of a galaxy, a chosen star, and how far it is twisted
  const current = (S) => again(twist, S.base, S.at * TWISTS + S.step);
  function rebuild(S) { // the same rule, 256 times
    S.stars = galaxy(S.base); S.settle = 0; S.links = null;
    S.stars.forEach((r, i) => { const p = S.spots[i]; p.fx = p.x; p.fy = p.y; p.tx = r.x * K; p.ty = r.y * K; });
  }
  function connect(S) { // every jump a full tank can make, and who is out of reach
    const { stars } = S, near = stars.map((a) => stars.filter((b) => b !== a && Math.floor(far(a, b)) < REACH)), seen = new Set([S.at]), queue = [S.at];
    while (queue.length) for (const b of near[queue.pop()]) if (!seen.has(b.index)) { seen.add(b.index); queue.push(b.index); }
    const path = new Path2D(); stars.forEach((a, i) => near[i].forEach((b) => { if (b.index > i) { path.moveTo(a.x * K, a.y * K); path.lineTo(b.x * K, b.y * K); } }));
    S.links = path; web(S); S.lost = stars.filter((s) => !seen.has(s.index));
  }
  function choose(S, at) { if (at !== S.at) { S.from = { x: S.spots[S.at].x, y: S.spots[S.at].y }; S.trip = 0; S.links = null; } S.at = at; S.step = 0; S.anim = 1; S.left = 0; S.spelled = 0; S.spell = 0.5; S.note = 'star'; }
  function flip(S, row, bit) {
    const seeds = current(S); seeds[row] ^= 1 << bit; const before = S.stars, base = again(untwist, seeds, S.at * TWISTS + S.step); S.base = base; S.own = true;
    rebuild(S); S.moved = S.stars.filter((r, i) => i !== S.at && (r.x !== before[i].x || r.y !== before[i].y)).length; S.pop = { row, bit, t: 0 }; S.note = 'flip'; S.spelled = 4; S.spell = 0;
  }
  function leap(S) { S.old = S.galaxy; S.galaxy = (S.galaxy + 1) % 8; S.base = S.base.map(roll); S.fade = 0; S.step = 0; S.anim = 1; S.left = 0; rebuild(S); S.note = 'galaxy'; S.spelled = 0; S.spell = 0.9; }
  const advance = (S, quick) => { if (S.anim < 1) return; S.prior = current(S); S.step++; S.anim = 0; S.pace = quick ? 5.5 : 1.9; if (S.step === TWISTS) { S.from = { x: S.spots[S.at].x, y: S.spots[S.at].y }; S.trip = 0; S.links = null; S.step = 0; S.at = (S.at + 1) % 256; if (S.at === 0) S.base = again(untwist, S.prior, 255 * TWISTS + 3); S.spelled = 0; S.arrived = true; } };
  const inside = (m, b) => m.x >= b.x && m.x < b.x + b.w && m.y >= b.y && m.y < b.y + b.h;
  const bitX = (bit) => BOARD.x + (15 - bit) * BOARD.w + (bit < 8 ? BOARD.gap : 0);
  const FACTROWS = [['species', 0], ['economy', 1], ['government', 2], ['tech', 3], ['place', 4]].map(([k, i]) => [k, { x: CARD.x, y: CARD.y + 151 + i * 19, w: CARD.w, h: 19 }]);

  const LAVE = 7;
  const TOUR = [[0.1, (S) => choose(S, LAVE)], [6, (S) => { S.left = 4; }], [12, (S) => choose(S, 31)], [17, (S) => choose(S, 14)], [22, (S) => flip(S, 1, 14)], [26.5, (S) => flip(S, 2, 14)], [31, (S) => flip(S, 0, 9)], [36, (S) => { S.base = [...FIRST]; S.own = false; for (let i = 0; i < S.galaxy; i++) S.base = S.base.map(roll); rebuild(S); choose(S, 79); }], [41, (S) => leap(S)], [47, (S) => { S.left = 4; }], [53, (S) => leap(S)]];
  function update(S, dt, P, I) {
    S.t += dt; const { mouse } = I;
    if (S.built < 256) { // the whole galaxy, laid down in the order of the sums
      const k = S.t / 3.2, to = Math.min(256, Math.floor(256 * k * k) + 1); for (; S.built < to; S.built++) { const p = S.spots[S.built]; p.x = p.fx = p.tx; p.y = p.fy = p.ty; p.born = S.t; }
      S.at = Math.min(255, S.built - 1); S.step = 0; if (S.built === 256) S.lesson = 0;
      if (!I.auto && mouse.clicked) { S.spots.forEach((p) => { p.x = p.fx = p.tx; p.y = p.fy = p.ty; }); S.built = 256; choose(S, LAVE); }
      S.settle = 9; return;
    }
    S.hover = null;
    if (!I.auto) {
      S.idle = 0;
      const row = FACTROWS.find(([, box]) => inside(mouse, box)); if (row && mouse.inside) { S.focus = row[0]; S.hold = 2.4; }
      if (mouse.clicked) {
        S.tour = false; const b = { y: mouse.y - BOARD.y };
        if (mouse.y < CHART.h) { let best = null, least = 46; S.stars.forEach((r, i) => { const d = Math.hypot(S.spots[i].x - mouse.x, S.spots[i].y - mouse.y); if (d < least) { least = d; best = i; } }); if (best !== null) choose(S, best); }
        else if (b.y > -6 && b.y < BOARD.row * 3 && mouse.x < CARD.x) { if (S.anim >= 1) { const r = clamp(Math.floor(b.y / BOARD.row), 0, 2), x = mouse.x - BOARD.x, col = clamp(Math.floor((x > 8 * BOARD.w + BOARD.gap / 2 ? x - BOARD.gap : x) / BOARD.w), 0, 15); flip(S, r, 15 - col); } }
        else if (inside(mouse, NEXT)) S.left = TWISTS - S.step; else if (inside(mouse, JUMP)) leap(S);
      }
      if (mouse.down && inside(mouse, NEXT)) { S.press += dt; if (S.press > 0.5 && !S.left) S.left = 1; } else S.press = 0;
      if (I.pressed.has('Space')) S.left = TWISTS - S.step; if (I.pressed.has('ArrowRight')) S.left = Math.max(1, S.left);
    } else if (!S.tour && (S.idle += dt) > 14) { S.tour = true; S.lesson = 1; }
    else if (S.tour) { const was = S.lesson; S.lesson += dt; for (const [at, act] of TOUR) if (was <= at && S.lesson > at) act(S); if (S.lesson > 60) S.lesson = 1; }

    // twists, and the letters that fall out between them
    S.anim = Math.min(1, S.anim + dt * S.pace);
    if (S.left > 0 && S.anim >= 1) { S.wait -= dt; if (S.wait <= 0) { S.left--; S.wait = S.press > 0.5 ? 0 : 0.34; S.note = 'twist'; advance(S, S.press > 0.5); } }
    if (S.anim >= 1 && S.arrived) { S.arrived = false; S.spell = 0.2; S.note = 'star'; if (S.press <= 0.5) S.left = 0; }
    S.letters += dt; if (S.spelled < 4 && S.step === 0 && S.left === 0) { S.spell -= dt; if (S.spell < 0) { S.spelled++; S.spell = 0.5; S.letters = 0; } }
    S.hold -= dt; if (S.hold < 0) { S.hold = 1.9; S.focus = ORDER[(ORDER.indexOf(S.focus) + 1) % ORDER.length]; } if (S.note === 'twist' || S.spelled < 4) S.focus = 'name';
    S.trip = Math.min(1, S.trip + dt * 1.6); S.fade = Math.min(1, S.fade + dt * 0.9); if (S.pop) { S.pop.t += dt; if (S.pop.t > 1.4) S.pop = null; }

    S.settle += dt; let still = true;
    S.spots.forEach((p, i) => { const k = smooth((S.settle - U.hash(i, 9) * 0.5) / 1.1), bend = Math.sin(k * Math.PI) * 34 * (U.hash(i, 4) - 0.5), dx = p.tx - p.fx, dy = p.ty - p.fy, d = Math.hypot(dx, dy) || 1; if (k < 1) still = false; p.x = lerp(p.fx, p.tx, k) - (dy / d) * bend; p.y = lerp(p.fy, p.ty, k) + (dx / d) * bend; });
    if (S.settle > 2) sky((S.galaxy + 1) % 8, 1);
    if (still && !S.links && S.press <= 0.5) { connect(S); S.shown = 0; } S.shown = Math.min(1, S.shown + dt * 1.4);
  }

  // ---------------------------------------------------------------- the picture
  function chart(ctx, S, P) {
    const { w, h } = CHART, ink = COLORS[P.color];
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sky(S.fade < 1 ? S.old : S.galaxy), 0, 0, w, h); if (S.fade < 1) { ctx.globalAlpha = smooth(S.fade); ctx.drawImage(sky(S.galaxy), 0, 0, w, h); ctx.globalAlpha = 1; }
    for (const [x, y, k] of GRAINS) { ctx.fillStyle = `rgba(255,255,255,${0.08 + 0.3 * k * k})`; ctx.fillRect(x, y, 1, 1); }
    if (P.jumps && S.links && S.built === 256) { ctx.globalAlpha = 0.17 * S.shown; ctx.drawImage(S.web, 0, 0, w, h); ctx.globalAlpha = 1; }
    ctx.globalCompositeOperation = 'lighter';
    if (S.built < 256) { ctx.lineCap = 'round'; for (let i = Math.max(1, S.built - 22); i < S.built; i++) { const k = 1 - (S.built - i) / 22, a = S.spots[i - 1], b = S.spots[i]; ctx.strokeStyle = `rgba(255,170,130,${k * k * 0.8})`; ctx.lineWidth = 0.6 + k * 1.6; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } }
    for (let i = 0; i < S.built; i++) {
      const p = S.spots[i], r = S.stars[i], k = ink.of(r), new_ = Math.max(0, 1 - (S.t - p.born) * 2.2), size = (r.big ? 27 : 18) * (0.92 + 0.12 * Math.sin(S.t * (1.5 + U.hash(i, 2) * 2) + i)) * (1 + new_ * 2.2), level = Math.round(k * 14);
      ctx.drawImage(glow(P.color + level, ramp(ink.stops, level / 14)), p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (P.jumps && S.links && S.built === 256) for (const r of S.lost) { ctx.strokeStyle = C.bad; ctx.globalAlpha = S.shown; ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(r.x * K, r.y * K, 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (S.built === 256) {
      const p = S.spots[S.at], r = S.stars[S.at];
      if (S.trip < 1 && S.from) { const k = smooth(S.trip), tail = Math.max(0, k - 0.3), at = (q) => [lerp(S.from.x, p.x, q), lerp(S.from.y, p.y, q)], [ax, ay] = at(tail), [bx, by] = at(k), f = ctx.createLinearGradient(ax, ay, bx, by + 0.01); f.addColorStop(0, C.ink + '00'); f.addColorStop(1, C.ink); ctx.strokeStyle = f; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
      const pulse = 11 + Math.sin(S.t * 3) * 1.2; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, pulse, 0, TAU); ctx.stroke();
      const name = S.note === 'twist' || S.spelled < 4 ? r.pairs.slice(0, S.note === 'twist' ? 0 : S.spelled).join('') : r.name, label = name ? name[0] + name.slice(1).toLowerCase() : ''; if (label) { ctx.font = U.font(15, 600); const tw = ctx.measureText(label).width + 16, x = p.x > w - tw - 24 ? p.x - 18 - tw : p.x + 18, y = clamp(p.y - 12, 6, h - 30); U.shape(ctx, x, y, tw, 24, C.bg); ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(label, x + 8, y + 17); }
    }
    ctx.restore();
    const title = S.own ? 'A galaxy of your own' : `Galaxy ${S.galaxy + 1} of 8`; ctx.font = U.font(15, 600); const tw = ctx.measureText(title).width + 18; U.shape(ctx, w - tw - 8, 8, tw, 25, C.bg); ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(title, w - tw + 1, 25.5);
    ctx.font = U.font(13, 600); const [a, b] = ink.ends, la = ctx.measureText(a).width, lb = ctx.measureText(b).width, lw = la + lb + 84, x = w - lw - 8; U.shape(ctx, x, h - 31, lw, 23, C.bg); ctx.fillStyle = C.mute; ctx.fillText(a, x + 9, h - 15); ctx.fillText(b, x + lw - lb - 9, h - 15); ink.stops.forEach((c, i) => { ctx.fillStyle = css(c); ctx.beginPath(); ctx.arc(x + la + 20 + i * 11, h - 19.5, 3.6, 0, TAU); ctx.fill(); });
  }
  function board(ctx, S) {
    const now = S.built < 256 ? S.stars[S.at].seeds : current(S), moving = S.anim < 1 && S.built === 256, k = smooth(S.anim), { row: RH } = BOARD, focus = S.focus;
    U.text(ctx, S.note === 'twist' ? 'Add the three rows, keep 16 bits, move up' : `Star ${S.at} and its six bytes. Flip a bit.`, BOARD.x, BOARD.y - 12, C.ink, 15);
    const rowOf = (value, y, alpha, row, quiet) => { for (let bit = 15; bit >= 0; bit--) { const on = (value >> bit) & 1, x = bitX(bit), lit = !quiet && S.built === 256 && feeds(focus, row, bit), color = lit ? FACTS[focus].color : on ? C.ink : C.line, hop = S.pop && S.pop.row === row && S.pop.bit === bit && !quiet ? Math.max(0, 1 - S.pop.t * 2.5) * 5 : 0; ctx.globalAlpha = alpha; U.shape(ctx, x + 1 - hop / 2, y - hop / 2, BOARD.w - 3 + hop, BOARD.h + hop, on ? color : C.bg2, on ? null : lit ? color : C.grid); ctx.fillStyle = on ? C.bg : lit ? color : C.mute; ctx.font = U.font(15, 600, U.MONO); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(on, x + BOARD.w / 2 - 0.5, y + 23); } ctx.globalAlpha = 1; };
    ctx.save(); ctx.beginPath(); ctx.rect(0, BOARD.y - 5, CARD.x - 4, RH * 3 + 6); ctx.clip();
    if (!moving) now.forEach((v, i) => rowOf(v, BOARD.y + i * RH, 1, i));
    else { const old = S.prior; old.forEach((v, i) => { const y = BOARD.y + i * RH; rowOf(v, lerp(y, BOARD.y + 2 * RH, k), 0.4 * (1 - k), i, true); rowOf(v, y - k * RH, i ? 1 : 1 - k, i - 1, true); }); rowOf(now[2], BOARD.y + 2 * RH, k * k, 2, true); }
    ctx.restore();
  }
  function slots(ctx, S) {
    const r = S.stars[S.at], live = S.note === 'twist' && S.step > 0, count = S.built < 256 ? 0 : live ? Math.min(4, S.step + (S.anim >= 1 ? 1 : 0)) : S.spelled, { x, y, w, h } = SLOTS;
    for (let i = 0; i < 4; i++) { const left = x + i * (w + 6), used = i < r.pairs.length, fresh = !live && i === count - 1 ? Math.max(0, 1 - S.letters * 3) : 0; U.shape(ctx, left, y - fresh * 6, w, h, i < count && used && r.pairs[i] ? C.accent : C.bg2, C.line); if (i < count) { ctx.font = U.font(21, 600, U.MONO); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = used && r.pairs[i] ? C.bg : C.mute; ctx.fillText(used ? r.pairs[i] || '··' : '–', left + w / 2, y + 26 - fresh * 6); } }
    U.text(ctx, '5 bits pick', x + 4 * (w + 6) + 6, y + 15, C.accent, 13.5); U.text(ctx, '2 letters', x + 4 * (w + 6) + 6, y + 31, C.accent, 13.5);
  }
  function button(ctx, { x, y, w, h }, label, hot) { U.shape(ctx, x, y, w, h, hot ? C.accent : C.bg2, hot ? null : C.line); ctx.font = U.font(16, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = hot ? C.bg : C.ink; ctx.fillText(label, x + w / 2, y + h / 2 + 5.5); }
  function card(ctx, S, I) {
    const r = S.stars[S.at], { x, y, w } = CARD, h = 146;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = C.bg2; ctx.fillRect(x, y, w, h); ctx.drawImage(sky(S.galaxy), 30, 15, 90, 55, x, y, w, h); ctx.fillStyle = C.bg + '80'; ctx.fillRect(x, y, w, h);
    const size = lerp(150, 214, (r.radius - 2816) / 4095), cx = x + 76, cy = y + 80; ctx.globalCompositeOperation = 'lighter'; const f = ctx.createRadialGradient(cx, cy, size * 0.42, cx, cy, size * 0.6); f.addColorStop(0, css(ramp(COLORS.Government.stops, r.government / 7), 0.5)); f.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = f; ctx.fillRect(x, y, w, h); ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(planet(S, r), cx - size / 2, cy - size / 2, size, size);
    ctx.translate(x + 166, y + 72); ctx.scale(0.86, 0.86); portrait(ctx, r, S.t); ctx.restore();
    const lines = { species: r.species, economy: ECONOMY[r.economy], government: GOVERNMENT[r.government], tech: `Tech level ${r.tech + 1}, ${(r.people / 10).toFixed(1)} billion people`, place: `Column ${r.x}, row ${r.y} of the chart` };
    FACTROWS.forEach(([k, box]) => { const on = S.focus === k && S.built === 256; ctx.fillStyle = on ? FACTS[k].color : C.line; ctx.fillRect(x, box.y + 3, 4, 13); ctx.fillStyle = on ? FACTS[k].color : C.ink; let s = 14.5; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; do ctx.font = U.font(s, 600); while (ctx.measureText(lines[k]).width > w - 12 && (s -= 0.5) > 9); ctx.fillText(lines[k], x + 11, box.y + 14.5); });
  }
  function draw(ctx, S, P, w, h, I) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); chart(ctx, S, P); board(ctx, S); slots(ctx, S); card(ctx, S, I);
    button(ctx, NEXT, 'Next star: 4 twists', S.left > 0 || S.anim < 1); button(ctx, JUMP, 'Next galaxy', S.fade < 0.35);
    const r = S.stars[S.at], lost = S.links && P.jumps ? S.lost.length : 0;
    const says = S.built < 256 ? ['Three numbers, one addition, repeated: every star on this chart comes out of the one before it.', C.accent]
      : S.note === 'twist' ? ['The top row falls away and the sum of all three comes in below. After four twists, the rows are the next star.', C.accent]
        : S.note === 'flip' ? [`One bit changed, and ${S.moved === 255 ? 'all' : S.moved + ' of'} the other 255 stars moved. No star can be edited on its own.`, C.yellow]
          : S.note === 'galaxy' ? ['Every byte of the first star turned one place to the left. Eight of these turns lead back to the start.', C.info]
            : [`${r.name} is not saved anywhere. These 48 bits say all of it, and the next star is four additions away.`, C.good];
    U.captions = [{ caption: says[0], color: says[1] }]; if (lost && S.built === 256) U.captions.push({ caption: `${lost} ${lost === 1 ? 'star is' : 'stars are'} out of reach from ${r.name}, however many jumps of 7 light years you make. The recipe put them there.`, color: C.bad });
  }

  define('elite-procedural-galaxy', {
    h: H,
    params: [
      { k: 'color', label: 'Color the stars by', type: 'select', options: Object.keys(COLORS), v: 'Government' },
      { k: 'jumps', label: 'Show jumps of up to 7 light years', type: 'bool', v: true },
    ],
    play: { controls: 'touch a star, or flip one of its bits', tap: 'Pointer' },
    hint: 'Touch a star to see its six bytes, three rows of 16 bits. The colored bits are the ones that make the fact in the same color on the right. Flip any bit: the galaxy is rebuilt so that this star fits in it, and nearly every other star moves. Hold “Next star” to run through the galaxy one sum at a time. The stars in dashed circles cannot be reached from the chosen star.',
    modelNote: 'The seeds, twists, names, species, economy and distances follow the BBC Micro game as Mark Moxon documents it, starting from the same six bytes. The original has no planets like these and no portraits: we draw them from the same bits. The colors of the sky are ours too. In the original you could not edit the seeds.',
    init() {
      const S = { t: 0, base: [...FIRST], galaxy: 0, old: 0, fade: 1, at: 0, step: 0, prior: [...FIRST], anim: 1, pace: 1.9, left: 0, wait: 0, press: 0, spelled: 0, spell: 0, letters: 9, own: false, moved: 0, note: 'star', pop: null, focus: 'name', hold: 2, built: 0, settle: 9, shown: 0, links: null, lost: [], trip: 1, from: null, tour: true, lesson: 0, idle: 0, arrived: false, spots: Array.from({ length: 256 }, () => ({ x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, born: 0 })), map: { of: '' } };
      const c = surface(GLOBE, GLOBE), g = c.getContext('2d'); S.globe = { c, g, image: g.createImageData(GLOBE, GLOBE) }; rebuild(S); return S;
    },
    update, draw,
  });
})();
