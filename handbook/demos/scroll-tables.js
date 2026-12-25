// Line and column scroll: two pictures that never change, read through a table with one offset per line.
// The strip under the screen lights exactly the pixels of each picture that this frame has read.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const TAU = Math.PI * 2;
  const SW = 320, SH = 224, PW = 512, PH = 256; // the screen and one background plane, in pixels
  const H = 544, VIEW = { w: 512, h: 358 }, TABLE = { x: 520, w: 120 }, STRIP = { y: 382, w: 314, h: 157 };
  const PERIOD = 192, HOME = (PW - SW) / 2; // two floor tiles on the bottom line, and the offset that centers a plane
  const FOOT = 196; // the line the rider stands on
  const wrap = (v, n) => ((v % n) + n) % n;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------- color: three bits for each of red, green and blue
  const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];
  const rgb = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  const ink = (code) => rgb(LEVEL[code[0]], LEVEL[code[1]], LEVEL[code[2]]);
  const inks = (codes) => codes.split(' ').map(ink);
  const step = (v) => { let best = 0; for (let i = 1; i < 8; i++) if (Math.abs(LEVEL[i] - v) < Math.abs(LEVEL[best] - v)) best = i; return LEVEL[best]; };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const grain = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const tone = (list, v, x, y, soft = 1) => list[clamp(Math.floor(clamp(v, 0, 1) * (list.length - 1) + 0.5 + (grain(x, y) - 0.5) * soft), 0, list.length - 1)];

  // noise that repeats across a plane, so that its two edges meet
  const around = (x, y, cells, seed) => {
    const u = wrap((x / PW) * cells, cells), i = Math.floor(u), j = Math.floor(y), f = u - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), n = (i + 1) % cells;
    return lerp(lerp(U.hash(i, j, seed), U.hash(n, j, seed), a), lerp(U.hash(i, j + 1, seed), U.hash(n, j + 1, seed), a), b);
  };
  const ridge = (x, cells, seed) => around(x, 0, cells, seed) * 0.55 + around(x, 0, cells * 2, seed + 1) * 0.27 + around(x, 0, cells * 5, seed + 2) * 0.13 + around(x, 0, cells * 13, seed + 3) * 0.05;
  const peaks = (x, cells, seed) => { const v = ridge(x, cells, seed); return 1 - Math.abs(v * 2 - 1) * 1.7; };
  // light on a slope that falls away from its ridge
  const slope = (line, x, down) => line(x + 2 + down * 0.45) - line(x - 2 + down * 0.45);

  // Flat-bottomed clouds that stay inside a strip of lines, because the whole strip moves as one.
  function cloud(x, y, top, tall, cells, seed, cover) {
    const v = (y - top) / tall, puff = around(x, 0, cells, seed) * 0.6 + around(x, 0, cells * 3, seed + 1) * 0.28 + around(x, y / 3, cells * 7, seed + 2) * 0.12;
    const high = (puff - cover) * 2.6; // how far up the strip the cloud reaches
    return high > 0 && 1 - v < high && v < 0.94 ? clamp((1 - v) / high * 0.65 + (high > 0.5 ? 0.2 : 0) + around(x, y / 4, cells * 5, seed + 4) * 0.25, 0, 1) : -1;
  }

  // ---------------------------------------------------------------- four places: two pictures each, and the rule that fills the table
  const near = (y, line) => clamp((y - line) / (SH - line), 0, 1.3); // 0 at the horizon, 1 on the bottom line
  const loop = (cam) => wrap(cam, PERIOD);
  const floor = (cam, depth) => HOME + (loop(cam) - HOME) * depth;
  const ripple = (y, line, t) => { const d = near(y, line); return Math.sin(5.2 / (d + 0.16) - t * 3.4) * (0.25 + d) + 0.35 * Math.sin(y * 0.9 + t * 5.1) * d; };

  const NIGHT = inks('001 002 012 113 124 235 346'), WATER = inks('001 001 002 012 013 024 135'), SNOW = inks('013 124 235 457 677'), HILL = inks('001 002 012 023'), MOON = inks('443 665 776 777');
  const MOONX = 330, MOONY = 66, range = (x) => 118 - 34 * Math.max(0, peaks(x, 5, 31)), wood = (x) => 121 - 13 * ridge(x, 11, 77) - 3 * U.hash(x >> 1, 4);
  function lakeSky(x, y) {
    const lunar = Math.hypot(x - MOONX, y - MOONY);
    if (y > wood(x)) return tone(HILL, 0.15 + 0.9 * smooth(0, 9, y - wood(x)) * U.hash(x >> 1, y >> 1, 5), x, y, 0.6);
    const top = range(x);
    if (y > top) { const light = 0.52 + slope(range, x, y - top) * -0.17 - (y - top) * 0.012; return tone(SNOW, light, x, y, 0.8); }
    if (lunar < 27) { const pit = around(x * 6, y / 6, 60, 8) * 0.5 + around(x * 2, y / 11, 34, 9) * 0.6; return tone(MOON, 1.12 - pit * 0.75 - smooth(12, 28, Math.hypot(x - MOONX + 9, y - MOONY + 9)) * 0.45, x, y, 0.5); }
    for (const [from, tall, cells, seed, cover] of [[0, 15, 5, 11, 0.42], [15, 13, 7, 21, 0.47], [28, 10, 9, 41, 0.53]]) if (y >= from && y < from + tall) { const v = cloud(x, y, from, tall, cells, seed, cover); if (v >= 0) return tone(SNOW, 0.1 + v * 0.62, x, y, 0.8); }
    if (y > 2 && U.hash(x, y, 3) > 0.9965 && lunar > 44) return MOON[3];
    return tone(NIGHT, 0.1 + (y / 124) * 0.72 + 0.32 * (1 - smooth(26, 74, lunar)), x, y);
  }
  // Lines that hold one wave share one offset, or the wave would tear apart as the camera moves on.
  const glint = (y) => Math.floor(Math.log(near(y, 128) + 0.05) * 13), glintTop = (row) => 128 + (Math.exp(row / 13) - 0.05) * 96;
  const lake = {
    name: 'Moonlit lake', line: 128, wave: 4, columns: false,
    note: 'Every line of the water slides by its own small sine. The reflection in memory is straight.',
    flat: 'One offset for the whole plane: the moon and the lake move like a sheet of card.',
    b(x, y) {
      if (y < 128) return lakeSky(x, y);
      const d = y - 128, up = 127 - d * 0.98, c = up > 0 ? lakeSky(x, Math.floor(up)) : NIGHT[1];
      const glade = Math.abs(x - MOONX) < 13 + d * 0.2 && U.hash(Math.floor(x / 9), y, 6) > 0.32 + d * 0.0035;
      if (glade && d > 2) return tone(MOON, 0.95 - d * 0.005 - Math.abs(x - MOONX) * 0.012, x, y, 0.7);
      const light = ((c & 255) * 0.3 + ((c >> 8) & 255) * 0.5 + ((c >> 16) & 255) * 0.2) / 255;
      return tone(WATER, 0.12 + light * 1.05 - (y & 3 ? 0 : 0.12), x, y, 0.8);
    },
    a(x, y) {
      const d = near(y, 128); if (d <= 0.02) return 0;
      const wide = 5 + d * 30, row = glint(y), shift = U.hash(row, 1, 3) * 90;
      const crest = around(x + shift, row, Math.max(8, Math.round(PW / wide)), 19), fine = (y - glintTop(row)) / (1 + d * 5);
      return crest > 0.7 && fine >= 0 && fine < (crest - 0.7) * 4 ? (crest > 0.84 ? ink('467') : ink('246')) : 0;
    },
    scrollA: (y, cam) => (y < 128 ? HOME : HOME + cam * near(glintTop(glint(y) + 0.5), 128)),
    scrollB: (y, cam) => (y < 15 ? cam * 0.16 : y < 28 ? cam * 0.11 : y < 39 ? cam * 0.075 : 0) + HOME + 60,
    wet: (y) => y >= 128,
    lanes: [['gate'], ['lantern', 'gate', 'lantern'], ['lantern']],
  };

  const DAY = inks('026 036 137 247 357 467'), PUFF = inks('356 467 577 777'), STONE = inks('321 432 543 654 765 776'), CLAY = inks('300 410 521 632'), CREAM = inks('543 654 765 776'), LEAF = inks('021 131 242 452');
  const hall = {
    name: 'Palace floor', line: 104, wave: 0, columns: false,
    note: 'Lines near the bottom slide farther than lines near the horizon, so a flat picture turns into a floor.',
    flat: 'One offset for the whole plane: the floor slides like a poster, and the rider skates on it.',
    b(x, y) {
      for (const [from, tall, cells, seed, cover] of [[0, 24, 4, 14, 0.37], [24, 20, 6, 24, 0.4], [44, 15, 8, 34, 0.45], [59, 11, 11, 44, 0.48]]) if (y >= from && y < from + tall) { const v = cloud(x, y, from, tall, cells, seed, cover); if (v >= 0) return tone(PUFF, 0.12 + v * 0.95, x, y, 0.7); }
      // a far city of domes
      if (y > 106) return tone(LEAF, 0.1, x, y, 0.3);
      const u = wrap(x, 128), dome = (cx, base, r, h) => { const e = (u - cx) / r; return Math.abs(e) < 1 && y > base - h * Math.sqrt(1 - e * e) * (1 - 0.22 * Math.abs(e)) ? e : null; };
      const towers = [[14, 96, 7, 12, 4], [40, 88, 15, 20, 11], [66, 97, 8, 11, 5], [92, 84, 5, 11, 4], [111, 94, 11, 15, 8]];
      for (const [cx, base, r, h, wall] of towers) {
        const e = y < base ? dome(cx, base, r, h) : null;
        if (e !== null) return tone(CLAY, 0.8 - (e + 0.35) ** 2 * 0.7, x, y, 0.6);
        if (Math.abs(u - cx) < 1 && y > base - h - 6 && y < base) return CLAY[3];
        if (y >= base && Math.abs(u - cx) <= wall) return tone(CREAM, 0.95 - (u - cx + wall) / (wall * 2.4) - (y === base ? 0.5 : 0), x, y, 0.5);
      }
      if (y > 98 - 9 * ridge(x, 14, 9)) return tone(LEAF, 0.25 + around(x, y / 2, 90, 3) * 0.6, x, y, 0.6);
      return tone(DAY, (y / 104) ** 1.2, x, y);
    },
    a(x, y) {
      if (y < 118) { // a wall of arches at the back of the terrace
        const u = wrap(x, 128) - 64, side = Math.abs(u), arch = side < 50 && y > 62 - Math.sqrt(1 - (side / 50) ** 2) * 40;
        if (arch) { if (y > 106) return tone(STONE, 0.75 - ((y - 106) / 12) * 0.3 + (y === 106 ? 0.4 : 0) - (wrap(u, 10) < 4 && y > 109 && y < 116 ? 0.55 : 0), x, y, 0.4); return 0; }
        if (y < 7) return tone(STONE, 0.55 - (y % 7 === 6 ? 0.45 : 0), x, y, 0.4);
        const rim = side < 55 && y > 62 - Math.sqrt(Math.max(0, 1 - (side / 55) ** 2)) * 46;
        const vine = around(x, 2, 32, 71) * 26 + around(x, 5, 128, 72) * 9; if (y < 6 + vine && U.hash(x >> 1, y >> 1, 6) > 0.22) return tone(LEAF, 0.2 + U.hash(x, y, 4) * 0.8 - (y / (vine + 7)) * 0.2, x, y, 0.5);
        if (rim) return tone(STONE, 0.95 - (u > 0 ? 0.3 : 0), x, y, 0.4);
        if (side > 57) return tone(STONE, 0.85 - (wrap(u + 64, 128) > 64 ? wrap(u, 128) - 57 : 7 + wrap(u + 64, 128)) * 0.045 - (y === 66 || y === 104 ? 0.3 : 0), x, y, 0.5);
        const block = (Math.floor(y / 9) & 1) * 8; return tone(STONE, 0.6 - (y % 9 === 8 || wrap(x + block, 16) === 0 ? 0.25 : 0) - 0.1 * U.hash(x >> 4, y >> 3, 2), x, y, 0.4);
      }
      const d = near(y, 104), across = (x - PW / 2) / (96 * d), back = 3.1 / d, light = Math.round(across) + Math.floor(back) & 1;
      const joint = Math.min(Math.abs(wrap(across + 0.5, 1)) * 96 * d, 99) < 0.9 || back - Math.floor(back) < 0.035 / d * 0.35;
      // the arches throw their light on the floor
      return tone(light ? CREAM : CLAY, 0.42 + d * 0.42 - (joint ? 0.4 : 0) + (around(x, y / 7, 40, 6) - 0.5) * 0.2 + (y < 122 ? -0.4 : 0), x, y, 0.7);
    },
    scrollA: (y, cam) => (y < 118 ? floor(cam, near(118, 104)) : floor(cam, near(y, 104))),
    scrollB: (y, cam) => cam * (y < 24 ? 0.1 : y < 44 ? 0.075 : y < 59 ? 0.055 : y < 70 ? 0.04 : 0.028),
    wet: (y) => y >= 118,
    lanes: [['column', 'pot'], ['pot', 'column'], ['pot']],
  };

  const STEEL = inks('101 102 213 324 436 557'), PINK = inks('302 503 705 736'), CYAN = inks('023 145 367 577'), SPACE = inks('001 101 202 303 414 625');
  const tunnel = {
    name: 'Reactor tunnel', line: 112, wave: 0, columns: false,
    note: 'The same rule runs above and below the horizon, so one flat picture closes into a tunnel.',
    flat: 'One offset for the whole plane: the ceiling, the wall and the floor lose their depth.',
    b(x, y) {
      const px = x - 210, py = y - 104, r = Math.hypot(px, py), ring = Math.hypot(px * 0.36 + py * 0.12, py - px * 0.13);
      if (ring < 21 && ring > 14 && Math.abs(py - px * 0.13) < 24 && (r > 24 || py > px * 0.13)) return tone(CYAN, 0.35 + (ring - 14) * 0.09, x, y, 0.6);
      if (r < 24) return tone(PINK, 1.05 - Math.hypot(px + 9, py + 9) / 34 + 0.16 * Math.sin(py * 0.6 + px * 0.05), x, y, 0.9);
      if (U.hash(x, y, 9) > 0.988) return U.hash(y, x, 2) > 0.5 ? CYAN[3] : PINK[3];
      const fog = around(x, y / 26, 9, 5) * 0.6 + around(x, y / 11, 22, 6) * 0.4; return tone(SPACE, (fog - 0.3) * 1.5, x, y);
    },
    a(x, y) {
      const off = y - 112, d = Math.abs(off) / 112, up = off < 0;
      if (d < 0.25) { // the wall at the far side, with windows
        const u = wrap(x - PW / 2 + 32, 64) - 32, wide = Math.abs(u), tall = Math.abs(off);
        if (wide + Math.max(0, tall - 8) * 0.9 < 25 && tall < 19) return 0;
        if (wide + Math.max(0, tall - 8) * 0.9 < 27 && tall < 21) return CYAN[up ? 2 : 1];
        if (tall > 25) return PINK[up ? 1 : 2];
        return tone(STEEL, 0.36 - tall * 0.005 + (wide > 30 ? 0.3 : 0) + (tall === 22 ? 0.2 : 0), x, y, 0.5);
      }
      const across = (x - PW / 2) / (96 * d), back = 2.6 / d, u = wrap(across + 0.5, 1) - 0.5, v = back - Math.floor(back), edge = 1 / (96 * d), odd = (Math.round(across) + Math.floor(back)) & 1;
      if (Math.abs(u) > 0.5 - Math.max(0.028, edge * 0.8)) return tone(up ? PINK : CYAN, 0.35 + d * 0.5, x, y, 0.6);
      if (v < 0.06) return tone(up ? PINK : CYAN, 0.1 + d * 0.3, x, y, 0.6);
      const vent = odd && Math.abs(u) < 0.32 && v > 0.25 && v < 0.8;
      return tone(STEEL, 0.14 + d * 0.42 + (odd ? 0.1 : 0) + (vent ? (wrap(u * 14, 1) < 0.45 ? -0.35 : 0.12) : 0) + (Math.abs(u) > 0.43 ? 0.14 : 0), x, y, 0.7);
    },
    scrollA: (y, cam) => floor(cam, Math.max(0.25, Math.abs(y - 112) / 112)),
    scrollB: (y, cam) => cam * 0.04 + 50,
    wet: () => true,
    lanes: [['pylon'], ['crate', 'pylon'], ['crate']],
  };

  const GOLD = inks('203 313 424 534 644 754 765'), STORM = inks('202 213 323 534 755'), DEEP = inks('012 013 023 034 145 256'), FOAM = inks('256 467 677 777');
  const ROWS = [[137, 5, 17], [146, 6, 13], [158, 8, 10], [174, 11, 8], [195, 15, 6], [222, 20, 5]]; // line, height and count of the waves in each row
  const rowAt = (y) => { let i = 0; while (i < ROWS.length - 1 && y >= ROWS[i + 1][0] - ROWS[i + 1][1]) i++; return i; };
  const sea = {
    name: 'Rolling sea', line: 112, wave: 1, columns: true,
    note: 'Strips 16 pixels wide move up and down, so the sea rolls. Look for the steps between strips.',
    flat: 'No columns and one offset: the sea is a still picture that slides.',
    b(x, y) {
      for (const [from, tall, cells, seed, cover] of [[0, 30, 4, 54, 0.3], [30, 24, 5, 64, 0.36], [54, 17, 8, 74, 0.42], [71, 12, 11, 84, 0.47]]) if (y >= from && y < from + tall) { const v = cloud(x, y, from, tall, cells, seed, cover); if (v >= 0) return tone(STORM, 0.05 + (1 - v) * 0.5 + v * v * 0.5, x, y, 0.9); }
      const sun = Math.hypot(x - 250, (y - 98));
      if (y < 106) return sun < 17 ? GOLD[6] : tone(GOLD, 0.12 + (y / 106) * 0.7 + 0.35 * (1 - smooth(16, 70, sun)), x, y);
      const d = y - 106; if (Math.abs(x - 250) < 9 + d * 0.7 && U.hash(x >> 3, y, 7) > 0.35 + d * 0.012) return GOLD[5];
      return tone(DEEP, 0.75 - d * 0.02 + 0.2 * around(x, y / 1.5, 40, 3), x, y, 0.9);
    },
    a(x, y) {
      let c = 0; // rows of swell, each drawn over the one behind it
      for (let i = 0; i < ROWS.length; i++) {
        const [base, tall, cells] = ROWS[i], d = i / (ROWS.length - 1);
        if (y < base - tall) break;
        const crest = (px) => { const u = wrap((px / PW) * cells + i * 0.37, 1), rise = u < 0.62 ? (u / 0.62) ** 2.4 : ((1 - u) / 0.38) ** 1.5, high = 0.6 + 0.4 * U.hash(Math.floor(wrap((px / PW) * cells + i * 0.37, cells)), i, 12); return base - tall * rise * high; };
        const e = y - crest(x); if (e < 0) continue;
        const face = crest(x - 4) - crest(x + 4), lace = around(x + i * 40, y / (2 + d * 2), 64 - i * 7, 40 + i);
        c = e < 1.3 + d * 2 + Math.max(0, face) * 0.35 + (lace - 0.5) * 5 * d ? tone(FOAM, 0.4 + d * 0.45 + lace * 0.3, x, y, 0.5)
          : lace > 0.86 - d * 0.05 && e > 4 ? tone(FOAM, 0.1, x, y, 0.4) : tone(DEEP, 0.86 - (e / (tall * 1.7 + 5)) * 0.62 - face * 0.045 + (lace - 0.5) * 0.14, x, y, 0.8);
      }
      return c;
    },
    scrollA: (y, cam) => cam * near(ROWS[rowAt(y)][0], 112),
    scrollB: (y, cam) => cam * (y < 30 ? 0.14 : y < 54 ? 0.1 : y < 71 ? 0.07 : y < 83 ? 0.05 : 0),
    wet: (y) => y >= 106,
    lanes: [['buoy'], ['lantern', 'buoy'], ['buoy']],
  };
  const PLACES = [hall, lake, tunnel, sea];
  const heave = (place, x, t) => (place === sea ? 9 : 5) * Math.sin(x * 0.0262 + t * 1.5) + (place === sea ? 3 : 1) * Math.sin(x * 0.047 - t * 1.1);

  // ---------------------------------------------------------------- the pictures, painted a few lines at a time
  const TILED = [ink('112'), ink('223')], dim = (c) => rgb(((c & 255) * 0.26 + 11) | 0, (((c >> 8) & 255) * 0.26 + 12) | 0, (((c >> 16) & 255) * 0.26 + 13) | 0);
  function* paint(place) {
    const make = () => ({ px: new Uint32Array(PW * PH), full: new Uint32Array(PW * PH), dark: new Uint32Array(PW * PH), seen: new Uint32Array(PW * PH) });
    const planes = [make(), make()];
    for (let y = 0; y < PH; y++) {
      planes.forEach((plane, k) => {
        for (let x = 0, i = y * PW; x < PW; x++, i++) { const c = k ? place.b(x, y) : place.a(x, y); plane.px[i] = c; plane.full[i] = c || TILED[((x >> 3) + (y >> 3)) & 1]; plane.dark[i] = dim(plane.full[i]); }
      });
      if (y % 6 === 5) yield;
    }
    return planes;
  }
  const ready = [], jobs = [];
  function planesOf(index, slices = Infinity) {
    if (ready[index]) return ready[index];
    const job = (jobs[index] ||= paint(PLACES[index]));
    for (let i = 0; i < slices; i++) { const { done, value } = job.next(); if (done) { ready[index] = value; jobs[index] = null; return value; } }
    return null;
  }

  // ---------------------------------------------------------------- sprites: drawn large, then cut down to whole pixels
  const surface = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const big = surface(1, 1), FINE = 4, sheets = new Map();
  const hex = (code) => `rgb(${LEVEL[code[0]]},${LEVEL[code[1]]},${LEVEL[code[2]]})`;
  function sprite(key, w, h, draw, outline = '001') {
    if (sheets.has(key)) return sheets.get(key);
    big.width = w * FINE; big.height = h * FINE;
    const g = big.getContext('2d', { willReadFrequently: true }); g.scale(FINE, FINE); g.lineCap = g.lineJoin = 'round'; draw(g);
    const from = new Uint32Array(g.getImageData(0, 0, w * FINE, h * FINE).data.buffer), c = surface(w, h), q = c.getContext('2d'), out = q.createImageData(w, h), to = new Uint32Array(out.data.buffer), line = ink(outline);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // the color that fills most of the pixel wins
      const votes = new Map(); let best = 0, most = 0;
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) { const v = from[(y * FINE + j) * w * FINE + x * FINE + i]; if (v >>> 24 < 200) continue; const n = (votes.get(v) || 0) + 1; votes.set(v, n); if (n > most) { most = n; best = v; } }
      let count = 0; for (const n of votes.values()) count += n;
      if (count > 6) to[y * w + x] = rgb(step(best & 255), step((best >> 8) & 255), step((best >> 16) & 255));
    }
    const solid = to.slice(), at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? solid[y * w + x] : 0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) to[y * w + x] = line;
    q.putImageData(out, 0, 0); sheets.set(key, c); return c;
  }
  const shape = (g, color, ...points) => { g.fillStyle = hex(color); g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const oval = (g, color, x, y, rx, ry = rx, turn = 0) => { g.fillStyle = hex(color); g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, TAU); g.fill(); };
  const limb = (g, color, width, ...points) => { g.strokeStyle = hex(color); g.lineWidth = width; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const box = (g, color, x, y, w, h) => { g.fillStyle = hex(color); g.fillRect(x, y, w, h); };

  // Things that stand on the ground, 1 unit wide at the bottom line: [width, height, foot from the bottom, drawing]
  const PROPS = {
    column: [40, 150, 5, (g) => { box(g, '432', 4, 141, 32, 8); box(g, '654', 4, 141, 22, 4); box(g, '543', 9, 14, 22, 128); box(g, '776', 11, 14, 7, 128); box(g, '432', 26, 14, 5, 128); for (const x of [18, 23]) box(g, '432', x, 18, 1.4, 120); box(g, '654', 4, 6, 32, 9); box(g, '776', 4, 6, 24, 4); box(g, '432', 7, 0, 26, 6); shape(g, '131', [9, 40], [15, 46], [12, 66], [18, 82], [11, 74], [8, 56]); shape(g, '242', [8, 15], [31, 15], [27, 27], [22, 20], [17, 34], [13, 22]); }],
    pot: [34, 52, 3, (g) => { oval(g, '131', 17, 17, 14, 13); oval(g, '242', 13, 13, 9, 8); oval(g, '452', 11, 10, 4, 4); for (const [x, y] of [[8, 19], [21, 9], [25, 20], [15, 23]]) oval(g, '724', x, y, 2.6); shape(g, '410', [6, 29], [28, 29], [24, 50], [10, 50]); shape(g, '632', [8, 30], [14, 30], [15, 49], [11, 49]); box(g, '521', 5, 27, 24, 5); }],
    gate: [104, 112, 6, (g) => { for (const x of [18, 78]) { box(g, '400', x, 22, 9, 88); box(g, '611', x + 1, 22, 4, 88); box(g, '112', x - 1, 98, 11, 12); } shape(g, '112', [0, 4], [52, 9], [104, 4], [101, 13], [52, 17], [3, 13]); shape(g, '500', [5, 13], [52, 17], [99, 13], [98, 21], [52, 24], [6, 21]); box(g, '611', 8, 35, 88, 7); box(g, '400', 8, 40, 88, 3); box(g, '112', 46, 21, 12, 17); box(g, '653', 48, 23, 8, 13); }],
    lantern: [24, 40, 5, (g) => { limb(g, '321', 1.6, [12, 1], [12, 8]); shape(g, '321', [4, 11], [12, 5], [20, 11]); box(g, '742', 6, 11, 12, 15); box(g, '775', 9, 13, 6, 11); box(g, '521', 6, 11, 1.6, 15); box(g, '521', 16.4, 11, 1.6, 15); box(g, '321', 4, 26, 16, 3); shape(g, '432', [2, 30], [22, 30], [18, 38], [6, 38]); }],
    buoy: [32, 58, 7, (g) => { limb(g, '223', 2, [16, 20], [16, 3]); oval(g, '775', 16, 5, 4.5); shape(g, '611', [10, 20], [22, 20], [27, 46], [5, 46]); shape(g, '777', [8.6, 28], [23.4, 28], [25, 36], [7, 36]); shape(g, '400', [19, 20], [22, 20], [27, 46], [22, 46]); shape(g, '223', [1, 45], [31, 45], [25, 56], [7, 56]); }],
    pylon: [30, 224, 0, (g) => { box(g, '213', 4, 0, 22, 224); box(g, '436', 6, 0, 5, 224); box(g, '101', 20, 0, 6, 224); box(g, '705', 13, 22, 3.4, 180); box(g, '757', 14, 22, 1.2, 180); for (const y of [0, 206]) { box(g, '324', 0, y, 30, 18); box(g, '557', 2, y + 2, 24, 4); } for (const y of [70, 146]) { box(g, '324', 2, y, 26, 8); box(g, '367', 5, y + 3, 7, 2.4); } }],
    crate: [40, 38, 3, (g) => { box(g, '213', 2, 6, 36, 30); shape(g, '436', [2, 6], [8, 0], [40, 0], [38, 6]); box(g, '324', 5, 9, 30, 24); limb(g, '213', 3, [6, 11], [34, 31]); limb(g, '213', 3, [34, 11], [6, 31]); box(g, '367', 15, 17, 10, 8); }],
  };
  function propAt(kind, scale) {
    const s = clamp(Math.round(scale * 16) / 16, 0.125, 1.25), [w, h, foot, draw] = PROPS[kind];
    const c = sprite(`${kind}${s}`, Math.ceil(w * s) + 2, Math.ceil(h * s) + 2, (g) => { g.translate(1, 1); g.scale(s, s); draw(g); });
    return { c, foot: foot * s + 1 };
  }

  // The rider: a fox on a floating board, facing right.
  function rider(lean, beat, air) {
    const p = (beat / 8) * TAU, w1 = Math.sin(p) * 2.4, w2 = Math.sin(p - 1.2) * 3.4, crouch = air ? -1.5 : 1.2 * Math.max(0, Math.sin(p));
    return sprite(`fox${lean},${beat},${air}`, 68, 62, (g) => {
      g.translate(34, 56); g.rotate(lean * 0.09 + (air ? -0.14 : 0));
      oval(g, '367', -9, 1.5, 4, 1.6); oval(g, '367', 11, 1.5, 4, 1.6);
      shape(g, '134', [-25, -5], [-19, -2.6], [21, -2.6], [28, -6], [21, 0.8], [-18, 0.8]); shape(g, '367', [-25, -5.4], [-19, -3.8], [21, -3.8], [28, -7], [21, -1.6], [-18, -1.6]);
      g.save(); g.translate(0, crouch); g.rotate(lean * 0.05);
      // the tail follows late
      g.fillStyle = hex('620'); g.beginPath(); g.moveTo(-3, -17); g.bezierCurveTo(-12, -12, -17, -14 + w1, -26, -23 + w2); g.bezierCurveTo(-28, -30 + w2, -17, -30 + w1, -11, -24); g.bezierCurveTo(-7, -21, -4, -22, -2, -22); g.fill();
      g.fillStyle = hex('776'); g.beginPath(); g.moveTo(-20, -19 + w1 * 0.8 + w2 * 0.2); g.lineTo(-27, -24 + w2); g.bezierCurveTo(-28, -30 + w2, -22, -30 + w1, -18, -28 + w1); g.lineTo(-21, -24 + w1); g.fill();
      limb(g, '410', 4.6, [-2, -16], [-7, -10], [-9, -5 - crouch]); limb(g, '620', 4.8, [2, -16], [8, -11], [8, -5 - crouch]);
      limb(g, '112', 3.6, [-10.5, -4.6 - crouch], [-6.5, -4.6 - crouch]); limb(g, '112', 3.6, [7, -4.6 - crouch], [11.5, -4.6 - crouch]);
      limb(g, '410', 3.6, [-1, -26], [-8, -23], [-13, -26 + w1 * 0.4]);
      oval(g, '620', 1, -22, 6.2, 8.6, 0.16); oval(g, '775', 4, -20.5, 3.2, 6, 0.16);
      limb(g, '731', 3.6, [2, -26], [9, -22.5], [15, -25 - w1 * 0.4]); oval(g, '112', 15.5, -25.2 - w1 * 0.4, 1.9);
      g.fillStyle = hex('036'); g.beginPath(); g.moveTo(-1, -31); g.bezierCurveTo(-9, -31 + w1, -13, -35 + w2, -22, -33 - w1); g.lineTo(-23, -37 - w1); g.bezierCurveTo(-14, -39 + w2, -9, -35 + w1, 0, -34); g.fill();
      shape(g, '620', [-1, -42], [-3.4, -53], [5, -46]); shape(g, '112', [-2.2, -48], [-3.4, -53], [0.6, -49.6]); shape(g, '731', [5, -45], [7.4, -54], [11, -43]); shape(g, '112', [6.6, -50], [7.4, -54], [9, -49.4]);
      oval(g, '731', 4.4, -39, 8, 7); shape(g, '731', [8, -44], [19, -37], [8, -33]); shape(g, '776', [4, -35.4], [18.6, -36.6], [9, -31.8], [3, -32]); oval(g, '112', 18.4, -37.4, 1.7); oval(g, '112', 8.6, -40.4, 1.25, 1.9);
      limb(g, '047', 4.4, [-1, -31.4], [6.6, -30]);
      g.restore();
    });
  }
  const star = (beat) => sprite(`star${beat}`, 17, 17, (g) => { const wide = [1, 0.72, 0.28, 0.72][beat]; g.translate(8.5, 8.5); g.scale(wide, 1); const p = [], q = []; for (let i = 0; i < 10; i++) { const r = i & 1 ? 3.3 : 7, a = (i / 10) * TAU - TAU / 4; p.push([Math.cos(a) * r, Math.sin(a) * r]); q.push([Math.cos(a) * r * 0.5 - 0.6, Math.sin(a) * r * 0.5 - 0.6]); } shape(g, '751', ...p); shape(g, '776', ...q); }, '310');

  // ---------------------------------------------------------------- the scroll table
  const MODES = ['One for the plane', 'One for 8 lines', 'One for every line'];
  const pull = (S, y) => S.drawn[wrap(Math.floor(y + S.roll), SH)] * S.hold;
  function fill(S, P) {
    const place = PLACES[S.at], mode = MODES.indexOf(P.mode), burst = 1 - smooth(0, 0.8, S.dwell);
    const offset = (k, y) => {
      const wet = place.wet(y) ? P.wave * ripple(y, place === tunnel || y < place.line ? 40 : place.line, S.t) : 0;
      return (k ? place.scrollB(y, S.cam) : place.scrollA(y, S.cam)) + wet + pull(S, y) + (burst ? (y & 1 ? 1 : -1) * burst * burst * 170 : 0);
    };
    for (let k = 0; k < 2; k++) {
      const still = HOME + S.cam * (k ? 0.1 : 0.5) + pull(S, 0);
      for (let y = 0; y < SH; y++) S.rows[k][y] = Math.round(mode === 0 ? still : offset(k, mode === 1 ? y & ~7 : y));
      for (let i = 0; i < 20; i++) S.cols[k][i] = Math.round(P.columns ? (k ? 0.35 : 1) * heave(place, i * 16 + 8, S.t) : 0);
    }
  }

  // Read both planes through the table, one line after another, and remember which pixels were read.
  function scan(S, planes) {
    const [A, B] = planes, frame = ++S.frame, out = S.pixels, [ra, rb] = S.rows, [ca, cb] = S.cols, a = A.px, b = B.px, sa = A.seen, sb = B.seen;
    for (let y = 0, o = 0; y < SH; y++) {
      const ha = ra[y], hb = rb[y];
      for (let i = 0; i < 20; i++) {
        const la = ((y + ca[i]) & 255) << 9, lb = ((y + cb[i]) & 255) << 9;
        for (let x = i << 4, end = x + 16; x < end; x++, o++) { const ia = la | ((x + ha) & 511), ib = lb | ((x + hb) & 511), c = a[ia]; sa[ia] = frame; sb[ib] = frame; out[o] = c || b[ib]; }
      }
    }
  }
  function memory(S, plane, k) {
    const out = S.maps[k].px, { full, dark, seen } = plane, frame = S.frame, rows = S.rows[k], cols = S.cols[k];
    for (let i = 0; i < out.length; i++) out[i] = seen[i] === frame ? full[i] : dark[i];
    const mark = k ? rgb(111, 211, 207) : rgb(255, 90, 78);
    for (let y = 0; y < SH; y++) for (const [x, i, side] of [[0, 0, -1], [SW - 1, 19, 1]]) { const line = ((y + cols[i]) & 255) << 9; for (let q = 0; q < 3; q++) out[line | ((x + rows[y] + q * side) & 511)] = mark; }
    S.maps[k].g.putImageData(S.maps[k].image, 0, 0);
  }

  // ---------------------------------------------------------------- play
  const groundOf = (place) => (y) => near(y, place.line);
  function sync(S, P) {
    const host = S.canvas?.closest?.('.demo'); if (!host) return;
    for (const k of ['place', 'mode', 'wave', 'columns']) { const field = host.querySelector(`[data-k="${k}"]`); if (!field) continue; if (field.type === 'checkbox') field.checked = P[k]; else field.value = P[k]; const value = field.closest('label')?.querySelector('b'); if (value) value.textContent = `${P[k]} px`; }
  }
  const remember = (S, P) => { S.known = `${P.place}|${P.mode}|${P.wave}|${P.columns}`; };
  function enter(S, P, at) { S.at = at; S.dwell = 0; P.place = PLACES[at].name; P.wave = PLACES[at].wave; P.columns = PLACES[at].columns; S.drawn.fill(0); S.hold = 0; S.got.clear(); }

  function update(S, dt, P, I) {
    if (S.known !== `${P.place}|${P.mode}|${P.wave}|${P.columns}`) { // the visitor has changed a field
      S.tour = false; const at = PLACES.findIndex((p) => p.name === P.place); if (at !== S.at && at >= 0) { enter(S, P, at); sync(S, P); } remember(S, P);
    }
    S.t += dt; S.dwell += dt;
    const { mouse } = I, table = mouse.x > VIEW.w && mouse.y < VIEW.h, play = !I.auto;

    // the tour: first one offset, then one for every line
    if (S.tour && !play) {
      const flat = S.dwell < 2.8;
      if (S.dwell > 10.5) enter(S, P, (S.at + 1) % PLACES.length);
      const mode = flat ? MODES[0] : MODES[2], columns = !flat && PLACES[S.at].columns;
      if (P.mode !== mode || P.columns !== columns) { P.mode = mode; P.columns = columns; }
      if (S.known !== `${P.place}|${P.mode}|${P.wave}|${P.columns}`) { remember(S, P); sync(S, P); }
    }

    // a finger, or the ghost of one, writes into the table
    S.finger = null;
    if (play && mouse.down && (table || S.writing)) { S.finger = { x: mouse.x, y: clamp(mouse.y, 0, VIEW.h - 1) }; }
    else if (S.tour && !play && S.at < 2 && S.dwell > 5.6 && S.dwell < 8) { const k = (S.dwell - 5.6) / 2.4; S.finger = { x: TABLE.x + TABLE.w / 2 + Math.sin(k * 13) * 34 * Math.sin(k * Math.PI), y: lerp(20, VIEW.h - 14, k), ghost: true }; }
    if (S.finger) {
      const e = (clamp(S.finger.x, TABLE.x, TABLE.x + TABLE.w) - TABLE.x - TABLE.w / 2) / 56, value = Math.sign(e) * e * e * 72, row = clamp(Math.floor((S.finger.y / VIEW.h) * SH), 0, SH - 1);
      if (!S.writing) { if (S.hold < 0.99 || S.roll) for (let y = 0; y < SH; y++) S.fresh[y] = pull(S, y); else S.fresh.set(S.drawn); S.drawn.set(S.fresh); S.roll = 0; S.last = { row, value }; }
      S.hold = 1; S.writing = true;
      const from = Math.min(S.last.row, row) - 7, to = Math.max(S.last.row, row) + 7;
      for (let y = Math.max(0, from); y <= Math.min(SH - 1, to); y++) { const k = S.last.row === row ? 1 : clamp((y - S.last.row) / (row - S.last.row), 0, 1), want = lerp(S.last.value, value, k), far = Math.max(0, Math.min(S.last.row, row) - y, y - Math.max(S.last.row, row)); S.drawn[y] = lerp(S.drawn[y], want, 1 - smooth(0, 8, far)); }
      S.last = { row, value };
    } else { S.writing = false; if (S.hold) { S.roll += dt * 46; S.hold = Math.max(0, S.hold - dt * 0.16); if (S.hold === 0) S.drawn.fill(0); } }

    // the rider
    let go = 0.62 + 0.3 * Math.sin(S.t * 0.6), hop = false;
    if (play) {
      const keys = I.keys.has('ArrowRight') - I.keys.has('ArrowLeft');
      if (keys) { S.steer = keys; S.byKey = true; } else if (mouse.inside && !table && !S.writing && mouse.y < VIEW.h && (!S.byKey || mouse.down || mouse.x !== S.mx)) { S.byKey = false; const v = (mouse.x - VIEW.w / 2) / (VIEW.w * 0.36); S.steer = clamp(Math.abs(v) < 0.12 ? 0 : v, -1, 1); } else if (S.byKey) S.steer = 0;
      S.mx = mouse.x; go = S.steer; hop = I.pressed.has('Space') && !(mouse.down && (table || mouse.y > VIEW.h)) || I.pressed.has('ArrowUp');
    } else S.steer = go;
    S.speed += (go * 290 - S.speed) * (1 - Math.exp(-dt * 2.6)); S.cam += S.speed * dt;
    if (Math.abs(S.speed) > 14) S.face = Math.sign(S.speed);
    S.x += (160 - S.face * 34 + S.speed * 0.13 - S.x) * (1 - Math.exp(-dt * 3));
    const place = PLACES[S.at], ground = groundOf(place), depth = ground(FOOT), here = S.cam + (S.x - 160) / depth;
    const stars = [];
    for (let i = Math.floor((S.cam - 260) / 95); i <= Math.ceil((S.cam + 260) / 95); i++) { const set = Math.floor(i / 6), n = wrap(i, 6); if (n > 4 || S.got.has(i)) continue; const arc = U.hash(set, 7) > 0.45; stars.push({ i, X: i * 95, up: arc ? 26 + 30 * Math.sin((n / 4) * Math.PI) : 22 }); }
    S.stars = stars;
    if (!play) { const next = stars.find((s) => s.up > 34 && (s.X - here) * S.face > 40 && (s.X - here) * S.face < 105); hop = Boolean(next) && S.z === 0; }
    if (hop && S.z === 0) { S.vz = 215; S.z = 0.01; }
    if (S.z > 0) { S.z += S.vz * dt; S.vz -= 500 * dt; if (S.z <= 0) { S.z = 0; S.vz = 0; splash(S, place, 14); } }
    for (const s of stars) if (Math.abs(s.X - here) * depth < 17 && Math.abs(s.up - S.z - 26) < 27) { S.got.add(s.i); for (let k = 0; k < 9; k++) S.bits.push({ x: 160 + (s.X - S.cam) * depth, y: FOOT - s.up, vx: Math.cos((k / 9) * TAU) * 70, vy: Math.sin((k / 9) * TAU) * 70, g: 0, life: 0.38, c: k & 1 ? '775' : '751' }); }
    if (S.z === 0 && Math.abs(S.speed) > 60) { S.spray += Math.abs(S.speed) * dt * 0.13; while (S.spray > 1) { S.spray--; splash(S, place, 1); } }
    for (const b of S.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.life -= dt; }
    S.bits = S.bits.filter((b) => b.life > 0);
    // stars far behind come back
    if (S.got.size > 60) for (const i of S.got) if (Math.abs(i * 95 - S.cam) > 900) S.got.delete(i);
  }
  function splash(S, place, n) {
    const colors = place === lake ? ['467', '677', '346'] : place === sea ? ['677', '777', '467'] : place === tunnel ? ['757', '705', '367'] : ['776', '654', '765'], wet = place === lake || place === sea;
    for (let k = 0; k < n && S.bits.length < 160; k++) S.bits.push({ x: S.x - S.face * (10 + 14 * S.random()) + (n > 1 ? (S.random() - 0.5) * 44 : 0), y: FOOT + 1 + 3 * S.random() + S.bob, vx: -S.speed * (0.2 + 0.3 * S.random()) + (S.random() - 0.5) * 50, vy: -(wet ? 60 : 24) * (0.3 + S.random()), g: wet ? 260 : 70, life: 0.25 + 0.3 * S.random(), c: colors[Math.floor(S.random() * 3)] });
  }

  // ---------------------------------------------------------------- the picture
  function sprites(g, S, P) {
    const place = PLACES[S.at], ground = groundOf(place), lift = (x) => (P.columns ? -heave(place, clamp(x, 0, SW), S.t) : 0), list = [];
    const put = (c, x, y) => g.drawImage(c, Math.round(x), Math.round(y));
    [142, 166, 214].forEach((line, lane) => {
      const depth = ground(line), gap = [430, 330, 520][lane], from = Math.floor((S.cam - 210 / depth) / gap), to = Math.ceil((S.cam + 210 / depth) / gap);
      for (let i = from; i <= to; i++) { const kind = place.lanes[lane][wrap(i, place.lanes[lane].length)], X = (i + 0.3 + 0.4 * U.hash(i, lane, 17)) * gap, x = 160 + (X - S.cam) * depth; list.push({ line, x, kind, depth }); }
    });
    const thing = ({ line, x, kind, depth }) => {
      const { c, foot } = propAt(kind, depth * 0.94), tall = kind === 'pylon', wet = place === lake || place === sea, y = line + (tall ? 0 : lift(x));
      if (tall) { const top = 112 - 112 * depth, bottom = 112 + 112 * depth; g.drawImage(c, Math.round(x - c.width / 2), Math.round(top), c.width, Math.round(bottom - top)); return; }
      if (wet) { g.fillStyle = hex(place === lake ? '012' : '023'); const w = c.width * 0.8; for (let r = 0; r < 7 * depth + 2; r++) { const k = Math.round(P.wave * ripple(line + r, place.line, S.t)); g.fillRect(Math.round(x - w / 2 + r * 1.2 + k), Math.round(y + r), Math.round(w - r * 2.4), 1); } }
      else { g.fillStyle = hex(place === hall ? '310' : '001'); const w = c.width * 0.9; for (let r = -2; r < 3; r++) for (let q = Math.round(x - w / 2 + Math.abs(r) * 2); q < x + w / 2 - Math.abs(r) * 2; q++) if ((q + r + line) & 1) g.fillRect(q, line + r, 1, 1); }
      put(c, x - c.width / 2, y - c.height + foot);
      if (wet) { g.fillStyle = hex(place === lake ? '346' : '677'); g.fillRect(Math.round(x - c.width * 0.42), Math.round(y + 1), Math.round(c.width * 0.84), 1); }
    };
    for (const item of list) if (item.line < FOOT) thing(item);
    const depth = ground(FOOT); S.bob = lift(S.x);
    for (const s of S.stars) { const x = 160 + (s.X - S.cam) * depth, c = star(Math.floor(S.t * 7 + s.i) & 3); if (x > -12 && x < SW + 12) put(c, x - 8, FOOT - s.up - 8 + lift(x) + Math.sin(S.t * 3 + s.i) * 1.5); }
    g.fillStyle = hex(place === hall ? '310' : '001'); const wide = 24 - S.z * 0.16; for (let r = -2; r < 3; r++) for (let q = Math.round(S.x - wide + Math.abs(r) * 4); q < S.x + wide - Math.abs(r) * 4; q++) if ((q + r) & 1) g.fillRect(q, Math.round(FOOT + 3 + r + S.bob), 1, 1);
    const tip = P.columns ? clamp((lift(S.x + 12) - lift(S.x - 12)) * 0.35 * S.face, -2, 2) : 0;
    const c = rider(clamp(Math.round(Math.abs(S.speed) / 145 + tip), -2, 3), Math.floor(S.t * (6 + Math.abs(S.speed) * 0.03)) & 7, S.z > 0 && S.vz > -60 ? 1 : 0), y = FOOT - S.z + S.bob + Math.sin(S.t * 4) * 1.2 - 56;
    g.save(); g.translate(Math.round(S.x), Math.round(y)); g.scale(S.face, 1); g.drawImage(c, -34, 0); g.restore();
    for (const b of S.bits) { g.fillStyle = hex(b.c); const s = b.life > 0.2 ? 2 : 1; g.fillRect(Math.round(b.x), Math.round(b.y), s, s); }
    for (const item of list) if (item.line > FOOT) thing(item);
  }

  const TINTS = [C.accent, C.info];
  function graph(ctx, S) {
    const { x, w } = TABLE, mid = x + w / 2, k = VIEW.h / SH, reach = 56;
    ctx.fillStyle = C.bg2; ctx.fillRect(x, 0, w, VIEW.h); ctx.fillStyle = C.line; ctx.fillRect(mid - 0.5, 0, 1, VIEW.h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w, VIEW.h); ctx.clip();
    [1, 0].forEach((q) => {
      const rows = S.rows[q], at = (y) => { const v = wrap(rows[y] - HOME + 256, PW) - 256; return Math.sign(v) * Math.sqrt(Math.abs(v) / 256) * reach; };
      ctx.fillStyle = TINTS[q]; ctx.beginPath(); for (let y = 0; y < SH; y++) { const v = at(y); ctx.rect(Math.min(mid, mid + v), y * k, Math.abs(v), k * 0.55); } ctx.globalAlpha = 0.34; ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); for (let y = 0; y < SH; y++) ctx.rect(mid + at(y) - 1.5, y * k, 3, k + 0.3); ctx.fill();
    });
    ctx.restore();
    if (S.finger) { const { x: fx, y: fy, ghost } = S.finger; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(clamp(fx, x + 6, x + w - 6), fy, 10, 0, TAU); ctx.stroke(); ctx.fillStyle = C.ink; ctx.globalAlpha = ghost ? 0.35 : 0.7; ctx.fill(); ctx.globalAlpha = 1; }
  }

  function draw(ctx, S, P) {
    if (S.canvas !== ctx.canvas) { S.canvas = ctx.canvas; S.synced = false; }
    if (!S.synced) { sync(S, P); S.synced = Boolean(ctx.canvas.closest?.('.demo')?.querySelector('[data-k="place"]')); }
    const planes = planesOf(S.at), next = (S.at + 1) % PLACES.length;
    if (S.dwell > 1) planesOf(next, 1);
    fill(S, P); scan(S, planes); S.screen.g.putImageData(S.image, 0, 0); sprites(S.screen.g, S, P); memory(S, planes[0], 0); memory(S, planes[1], 1);

    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, U.W, H);
    // whole steps first, then a small smooth one, so that every pixel gets the same size
    const n = clamp(Math.ceil((VIEW.w * ctx.getTransform().a) / SW), 1, 5); if (S.up.c.width !== SW * n) { S.up.c.width = SW * n; S.up.c.height = SH * n; }
    S.up.g.imageSmoothingEnabled = false; S.up.g.drawImage(S.screen.c, 0, 0, SW * n, SH * n);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(S.up.c, 0, 0, VIEW.w, VIEW.h);
    graph(ctx, S);
    ['Plane A in memory', 'Plane B in memory'].forEach((label, k) => { const x = k * (STRIP.w + 12); U.text(ctx, label, x + 1, STRIP.y - 7, TINTS[k], 14); ctx.drawImage(S.maps[k].c, x, STRIP.y, STRIP.w, STRIP.h); });
    U.text(ctx, 'Scroll table ↑', TABLE.x + TABLE.w, STRIP.y - 7, C.ink, 14, 'right');
    const place = PLACES[S.at], mode = MODES.indexOf(P.mode);
    U.captions = [{ caption: S.hold > 0.05 ? 'The drawn curve is added to the table. The two pictures in memory stay as they were.' : mode === 0 ? place.flat : mode === 1 ? 'One offset for 8 lines: the background moves in slabs.' : place.note, color: mode === 2 ? C.good : C.ink }];
  }

  define('line-and-column-scroll', {
    h: H,
    fidelity: 'model',
    params: [
      { k: 'place', label: 'Place', type: 'select', options: PLACES.map((p) => p.name), v: hall.name },
      { k: 'mode', label: 'Sideways offsets', type: 'select', options: MODES, v: MODES[2] },
      { k: 'wave', label: 'Wave in the lines', min: 0, max: 16, step: 1, v: 0, unit: ' px' },
      { k: 'columns', label: 'Columns of 16 pixels move up and down', type: 'bool', v: false },
    ],
    play: { controls: 'steer, jump, or draw in the table', tap: 'Space' },
    hint: 'Steer with the pointer or the arrow keys, and press to jump. Draw in the scroll table on the right to bend the background. Below the screen are the two background pictures in memory. The bright part is what the screen has just read, and nothing in the pictures ever changes. The rider, the stars and the objects are sprites, so the table does not move them.',
    modelNote: 'A model of the Mega Drive’s two scrolling planes, with a 320 by 224 screen and planes of 512 by 256 pixels. Colors come from the machine’s 512, but the demo does not count palettes or sprites. The objects shrink with distance by drawing them at several sizes. The table stretches small offsets so that you can see them.',
    init(P) {
      const layer = (w, h) => { const c = surface(w, h); return { c, g: c.getContext('2d') }; }, at = Math.max(0, PLACES.findIndex((p) => p.name === P.place));
      const map = () => { const m = layer(PW, PH); m.image = m.g.createImageData(PW, PH); m.px = new Uint32Array(m.image.data.buffer); return m; }, screen = layer(SW, SH), image = screen.g.createImageData(SW, SH);
      const S = { at, t: 0, dwell: 0.8, tour: true, cam: 40, speed: 120, steer: 0.5, face: 1, x: 130, z: 0, vz: 0, bob: 0, spray: 0, bits: [], stars: [], got: new Set(), random: U.rng(5), frame: 0, rows: [new Int32Array(SH), new Int32Array(SH)], cols: [new Int32Array(20), new Int32Array(20)], drawn: new Float32Array(SH), fresh: new Float32Array(SH), roll: 0, hold: 0, finger: null, writing: false, screen, image, pixels: new Uint32Array(image.data.buffer), maps: [map(), map()], up: layer(SW, SH) };
      for (const p of planesOf(at)) p.seen.fill(0);
      remember(S, P); return S;
    },
    update, draw,
  });
})();
