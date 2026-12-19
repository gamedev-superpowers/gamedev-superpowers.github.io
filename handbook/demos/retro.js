// One indexed island, viewed as a palette, a sheet of patterns and a bank of camera angles.
(() => {
  const { U, define } = window.Demo;
  const { C } = U;
  const TAU = 2 * Math.PI, W = 160, H = 112, COLS = W / 8, CELLS = COLS * H / 8;
  // Ink, rock, grass, sand, sky, clouds, tower, roof, then deep water and three cycling highlights.
  const day = ['#192643', '#4a4c60', '#956454', '#295446', '#589047', '#adcb59', '#f7cb82', '#629bd0',
    '#a6dcea', '#fff7cd', '#c04440', '#ff7952', '#246298', '#288bb9', '#44c6cf', '#aaf2dc'];
  const night = ['#100f24', '#2d2546', '#553c61', '#143146', '#215563', '#4a9190', '#bb8191', '#1a214c',
    '#383671', '#ffde89', '#942b59', '#eb6376', '#151e46', '#243675', '#315d93', '#64bfcf'];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const threshold = (x, y) => (bayer[(x & 3) + (y & 3) * 4] + 0.5) / 16;
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  function paint(surface, indices, palette) {
    const ctx = surface.getContext('2d'), img = ctx.createImageData(surface.width, surface.height);
    const colors = palette.map(rgb);
    for (let i = 0; i < indices.length; i++) {
      const c = colors[indices[i]];
      if (!c) continue; // Transparent gutters on the pattern sheet.
      img.data[4 * i] = c[0]; img.data[4 * i + 1] = c[1]; img.data[4 * i + 2] = c[2]; img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return surface;
  }

  // Orthographic bake. Sweep terrain columns from far to near, inserting scenery
  // at its world depth so the near headland can hide the foot of the tower.
  function island(angle) {
    const pixels = new Uint8Array(W * H), cs = Math.cos(angle), sn = Math.sin(angle);
    const span = (x, y, w, c) => pixels.fill(c, y * W + x, y * W + x + w);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c = threshold(x, y) < (y - 12) / 13 ? 8 : 7;
      if ((x - 126) ** 2 + (y - 22) ** 2 < 121) c = 9;
      if (y >= 40) {
        const wave = ((x + 11 * (y >> 1)) & 31) + (y % 7) * 2;
        c = y < 43 || (y < 80 && threshold(x, y) > (y - 36) / 44) ? 7 : 12;
        if (y % 4 === 0 && wave < 17) c = 13 + ((wave >> 1) % 3);
        if (y % 3 === 0 && Math.abs(x - 126 + (y * 13 % 9) - 4) < 4 + (y % 5)) c = 15;
      }
      pixels[y * W + x] = c;
    }
    for (const [cx, cy, r] of [[19, 14, 6], [29, 14, 10], [41, 14, 5], [140, 30, 6], [149, 30, 9]]) {
      for (let y = 0; y < r; y++) {
        const dx = Math.round(Math.sqrt(r * r - y * y));
        span(cx - dx, cy - y, dx * 2, y < 2 ? 8 : 9);
      }
    }
    const objects = [];
    function place(x, z, h, type, size) {
      const d = Math.round(z * cs - x * sn);
      objects.push({ x: 80 + Math.round(x * cs + z * sn), y: 77 + Math.round(d * 0.43) - h, d, type, size });
    }
    for (const [x, z, h] of [[-29, -7, 23], [-24, 0, 18], [-21, -11, 28], [-14, -16, 21], [22, 8, 19], [28, 5, 25], [32, 11, 15], [15, -17, 15]]) place(x, z, 12, 'pine', h);
    place(0, -4, 13, 'tower');
    for (let z = 23; z <= 52; z++) place(-12, z, 3, 'pier', z);
    for (const [x, z, r] of [[-49, 8, 6], [-54, 15, 3], [45, -22, 7], [49, -18, 4], [36, 30, 5]]) place(x, z, 0, 'rock', r);
    objects.sort((a, b) => b.d - a.d);
    for (let d = -62; d <= 62; d++) {
      const y = 77 + Math.round(d * 0.43);
      for (let u = -56; u <= 56; u++) {
        const x = u * cs - d * sn, z = u * sn + d * cs, col = u + 80;
        const r = Math.sqrt((x * 0.77) ** 2 + z * z) + Math.sin(x * 0.19) * 2.6 + Math.sin(z * 0.28 + x * 0.1) * 2;
        if (r > 38) continue;
        const set = (h, c) => { pixels[(y - h) * W + col] = c; };
        if (r > 33) { set(0, r < 34 || (r > 36 && r < 37) ? 15 : 14); continue; }
        set(0, 2); set(1, 6); set(2, 6);
        if (r > 28 && z > -5) continue;
        const high = r < 24 || z < -5, h = high ? 14 : 6;
        const shade = Math.floor(x / 4) + Math.floor(z / 5);
        for (let k = 3; k < h; k++) set(k, k > h - 3 ? 3 : (shade & 3) < 2 ? 1 : 2);
        const path = Math.abs(x + 7 + 6 * Math.sin(z / 10)) < 3 && z > -2;
        set(h, path ? 6 : r > 23 || threshold(col, y) < (x - 4) / 35 ? 4 : 5);
      }
      while (objects.length && objects[objects.length - 1].d === d) {
        const { x, y: base, type, size } = objects.pop();
        if (type === 'pier') {
          for (let i = -4; i <= 4; i++) {
            const px = x + Math.round(i * cs), py = base - Math.round(i * sn * 0.43);
            if (Math.abs(i) === 4 && size % 8 === 4) for (let k = -2; k < 5; k++) span(px, py + k, 2, 0);
            span(px, py + 1, 2, 1); span(px, py, 2, size % 3 ? 2 : 6);
          }
        } else if (type === 'rock') {
          span(x - size - 2, base, 2 * size + 4, 15);
          for (let k = 1; k <= size; k++) {
            const r = size - Math.floor(k * 0.6);
            span(x - r, base - k, 2 * r, 1); span(x - r, base - k, r, 8);
          }
        } else if (type === 'pine') {
          for (let k = 0; k < size; k++) {
            const r = k < 4 ? 1 : Math.ceil((size - k) * 0.28 + (k % 6 === 0 ? 1 : 0));
            span(x - r, base - k, 2 * r + 1, 0);
            if (k >= 4) { span(x - r, base - k, r + 1, 3); span(x - r, base - k, Math.ceil(r / 2), 4); }
          }
        } else {
          for (let k = 0; k <= 45; k++) {
            const r = k < 3 ? 12 : k < 32 ? 10 - Math.floor(k / 8) : k < 35 ? 11 : k < 42 ? 7 : 10 - 2 * (k - 42);
            const stripe = (k > 8 && k < 16) || (k > 23 && k < 31) || k >= 42;
            span(x - r, base - k, r * 2 + 1, 0);
            if (k < 3 || (k >= 32 && k < 35)) continue;
            if (k >= 35 && k < 42) {
              for (const off of [-5, -1, 3]) span(x + off, base - k, 3, k === 35 ? 11 : 9);
            } else {
              span(x - r + 1, base - k, r * 2 - 1, stripe ? 10 : 8);
              span(x - r + 1, base - k, r + 2, stripe ? 11 : 9);
              if (k < 10 && cs > 0.35) span(x + Math.round(sn * 9) - 2, base - k, 5, 0);
              if (k >= 18 && k <= 21) span(x + Math.round(sn * 5) - 1, base - k, 3, 0);
            }
          }
          for (let k = 46; k <= 52; k++) span(x, base - k, 1, 0);
          for (let k = 50; k <= 52; k++) span(x + 1, base - k, k - 44, 10);
        }
      }
    }
    return pixels;
  }

  define('palette-tricks', {
    h: 308, tip: 'Point at a swatch to find every pixel using it',
    hint: 'Both pictures read the same bytes. Change the second palette or stop the three sea highlights from rotating.',
    params: [{ k: 'night', label: 'Night palette on the right', type: 'bool', v: true },
      { k: 'rate', label: 'Cycle speed', min: 0, max: 12, step: 1, v: 5, unit: ' slots/s' }],
    init: () => ({ t: 0, pixels: island(0.55), surfaces: [canvas(W, H), canvas(W, H)] }),
    update(s, dt) { s.t += dt; },
    draw(c, s, P, w, h, I) {
      const m = I?.mouse, hover = m?.inside && m.y >= 252 && m.y < 280 ? Math.floor((m.x % 320) / 20) : -1;
      U.clear(c, h);
      U.pair(c, h, [
        { label: 'one index per pixel', verdict: '17,920 indices · 16 colors', caption: 'each square below is one entry in the color table' },
        { label: P.night ? 'swap to night' : 'same palette', good: true, verdict: '0 indices rewritten', caption: 'only the last three entries rotate to move the waves' },
      ], (ctx, width, top, bottom, i) => {
        const base = i && P.night ? night : day, pal = base.slice(), phase = s.t * P.rate;
        if (i) for (let j = 0; j < 3; j++) {
          const a = (j + Math.floor(phase)) % 3;
          pal[13 + j] = U.mix(base[13 + a], base[13 + (a + 1) % 3], phase % 1);
        }
        const active = pal.map((color, j) => hover < 0 ? color : hover === j ? C.ink : U.mix(color, C.bg, 0.75));
        U.blit(ctx, paint(s.surfaces[i], s.pixels, active), 0, top, width, 224);
        pal.forEach((color, j) => {
          ctx.fillStyle = color; ctx.fillRect(j * 20 + 1, 258, 18, 16);
          if (hover === j || (i && j >= 13 && P.rate)) { ctx.fillStyle = hover === j ? C.ink : C.info; ctx.fillRect(j * 20, 276, 20, 2); }
        });
      });
    },
  });

  // In the four-color mode the top two bits of a map entry select a palette.
  // Two tiles with different colors can then share the same two-bit pattern.
  const sets = [[0, 7, 8, 9], [0, 12, 13, 15], [0, 3, 4, 5], [0, 10, 11, 9]];
  function library(local = false) { return { ids: new Map(), tiles: [], uses: [], local }; }
  function pack(pixels, bank) {
    const map = new Uint16Array(CELLS);
    for (let i = 0; i < CELLS; i++) {
      const start = (i % COLS) * 8 + Math.floor(i / COLS) * W * 8, tile = new Uint8Array(64);
      for (let j = 0; j < 8; j++) tile.set(pixels.subarray(start + j * W, start + j * W + 8), j * 8);
      let palette = 0;
      if (bank.local) {
        let best = Infinity;
        for (let p = 0; p < sets.length; p++) {
          const costs = paletteCosts[p];
          let total = 0;
          for (let k = 0; k < 64 && total < best; k++) total += costs[tile[k]];
          if (total < best) { best = total; palette = p; }
        }
        const slots = paletteSlots[palette];
        for (let k = 0; k < 64; k++) tile[k] = slots[tile[k]];
      }
      const key = String.fromCharCode(...new Uint16Array(tile.buffer));
      if (!bank.ids.has(key)) {
        bank.ids.set(key, bank.tiles.length);
        bank.tiles.push(tile); bank.uses.push(0);
      }
      const id = bank.ids.get(key);
      map[i] = id | (palette << 14);
      bank.uses[id]++;
    }
    return map;
  }
  function unpack(map, tiles, local = false) {
    const pixels = new Uint8Array(W * H);
    map.forEach((entry, i) => {
      const start = (i % COLS) * 8 + Math.floor(i / COLS) * W * 8;
      const tile = tiles[entry & 0x3fff], palette = sets[entry >> 14];
      for (let k = 0; k < 64; k++) pixels[start + (k >> 3) * W + (k & 7)] = local ? palette[tile[k]] : tile[k];
    });
    return paint(canvas(W, H), pixels, day);
  }
  const colors = day.map(rgb);
  const error = colors.map(a => colors.map(b => a.reduce((sum, v, k) => sum + (v - b[k]) ** 2, 0)));
  const paletteCosts = sets.map(set => error.map(row => Math.min(...set.map(id => row[id]))));
  const paletteSlots = sets.map((set, p) => error.map((row, i) => set.findIndex(id => row[id] === paletteCosts[p][i])));
  // Keep the most used tiles. Approximate each remaining pattern by its nearest
  // representative in RGB, abandoning comparisons as soon as they lose.
  function squeeze(P) {
    const bank = library(), source = pack(island(P.angle * Math.PI / 180), bank);
    const order = bank.tiles.map((_, i) => i).sort((a, b) => bank.uses[b] - bank.uses[a]);
    const tiles = order.slice(0, P.budget).map(i => bank.tiles[i]), lookup = [];
    order.forEach((id, rank) => {
      if (rank < tiles.length) { lookup[id] = rank; return; }
      let best = Infinity;
      const a = bank.tiles[id];
      tiles.forEach((b, j) => {
        let cost = 0;
        for (let k = 0; k < 64 && cost < best; k++) cost += error[a[k]][b[k]];
        if (cost < best) { best = cost; lookup[id] = j; }
      });
    });
    const map = source.map(id => lookup[id]), uses = tiles.map(() => 0);
    map.forEach(id => uses[id]++);
    const sheet = canvas(16 * 9, 12 * 9), indices = new Uint8Array(sheet.width * sheet.height).fill(255);
    tiles.forEach((tile, j) => {
      const start = j % 16 * 9 + Math.floor(j / 16) * 9 * sheet.width;
      for (let y = 0; y < 8; y++) indices.set(tile.subarray(y * 8, y * 8 + 8), start + y * sheet.width);
    });
    paint(sheet, indices, day);
    return { t: 0, map, uses, sheet, exact: order.length, picture: unpack(map, tiles),
      repeated: tiles.map((_, i) => i).filter(i => uses[i] > 1 && tiles[i].some(color => color !== tiles[i][0])) };
  }

  define('tile-reuse', {
    h: 280, tip: 'Point at the picture or the tile sheet to trace a pattern',
    hint: 'Each outlined square reads the same 8 × 8 pattern. Cut the budget until details start borrowing the wrong tile.',
    params: [{ k: 'budget', label: 'Tile budget', min: 16, max: 192, step: 8, v: 192, reset: true },
      { k: 'angle', label: 'View', min: 0, max: 360, step: 15, unit: '°', v: 30, reset: true }],
    init: squeeze,
    update(s, dt) { s.t += dt; },
    draw(c, s, P, w, h, I) {
      const m = I?.mouse, count = s.uses.length, bytes = count * 32 + CELLS;
      let id = s.repeated[Math.floor(s.t / 1.3) % s.repeated.length] ?? 0;
      if (m?.inside && m.y >= 28 && m.y < 252) {
        if (m.x < 320) id = s.map[Math.floor(m.x / 16) + COLS * Math.floor((m.y - 28) / 16)];
        else if (m.x >= 336 && m.x < 624 && m.y >= 32) {
          const j = Math.floor((m.x - 336) / 18) + 16 * Math.floor((m.y - 32) / 18);
          if (j < count) id = j;
        }
      }
      const outline = (ctx, x, y) => {
        ctx.fillStyle = C.accent + '55'; ctx.fillRect(x, y, 16, 16);
        ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, 14, 14);
      };
      U.clear(c, h);
      U.pair(c, h, [
        { label: '280 tiles on screen', verdict: '8,960 bytes as a 4-bit bitmap', caption: `the highlighted pattern appears ${s.uses[id]} time${s.uses[id] === 1 ? '' : 's'}` },
        { label: `${s.exact} unique patterns`, good: count === s.exact, verdict: `${count} stored + map · ${bytes.toLocaleString('en-US')} bytes`,
          caption: count === s.exact ? '32 bytes per pattern plus one byte per square' : `${s.exact - count} patterns replaced by their closest match` },
      ], (ctx, width, top, bottom, i) => {
        if (i) {
          U.blit(ctx, s.sheet, 16, 32, 288, 216); outline(ctx, 16 + id % 16 * 18, 32 + Math.floor(id / 16) * 18);
        } else {
          U.blit(ctx, s.picture, 0, top, width, 224);
          s.map.forEach((j, index) => { if (j === id) outline(ctx, index % COLS * 16, top + Math.floor(index / COLS) * 16); });
        }
      });
    },
  });

  // Bake at most one new view per tick. All angle counts use subsets of the
  // same 32 directions. Each bank stores 16-bit references into one tile pool.
  function bake(bank, index) {
    if (bank.views[index]) return;
    const key = index * 32 / bank.views.length;
    const map = pack(island(key * TAU / 32), bank);
    bank.views[index] = { map };
    bank.ready++;
  }
  function view(s, frame) {
    // Decode once on first display, then reuse the nearest-neighbor bitmap.
    return frame.image ??= unpack(frame.map, s.tiles, s.local);
  }
  define('prerendered-views', {
    h: 376, play: { controls: 'hold left or right to orbit', tap: 'steer' },
    hint: 'The needle turns smoothly. The island changes only when the camera crosses a tick. Drop to four views to make it jump. Try four colors per tile to trade shading for a smaller library.',
    params: [{ k: 'views', label: 'Baked views', type: 'select', options: ['4', '8', '16', '32'], v: '32', reset: true },
      { k: 'speed', label: 'Orbit speed', min: 10, max: 120, step: 5, v: 45, unit: '°/s' },
      { k: 'local', label: 'Four colors per tile', type: 'bool', v: false, reset: true }],
    init(P) {
      const s = { ...library(P.local), views: Array(Number(P.views)), ready: 0, angle: 0, next: 0 };
      bake(s, 0); return s;
    },
    update(s, dt, P, I) {
      const direction = I.auto ? 1 : Number(I.keys.has('ArrowRight')) - Number(I.keys.has('ArrowLeft'));
      s.angle = (s.angle + direction * P.speed * dt + 360) % 360;
      const n = s.views.length, current = Math.round(s.angle * n / 360) % n;
      if (!s.views[current]) bake(s, current);
      else if (s.ready < n) {
        while (s.views[s.next]) s.next++;
        bake(s, s.next);
      }
    },
    draw(c, s, P, w, h) {
      const n = s.views.length, current = Math.round(s.angle * n / 360) % n, bytes = s.tiles.length * (s.local ? 16 : 32) + CELLS * 2 * s.ready;
      U.clear(c, h);
      U.lanes(c, h, [{ label: `camera ${current + 1} of ${n} · ${360 / n}° per step`, good: true,
        verdict: s.ready < n ? `baking ${s.ready} / ${n}` : `${s.tiles.length} shared tiles · ${(bytes / 1024).toFixed(1)} KiB`,
        caption: `the nearest picture wins, up to ${180 / n}° away from the camera. Storage includes every map and the shared ${s.local ? 2 : 4}-bit tiles` }], ctx => {
        U.blit(ctx, view(s, s.views[current]), 0, 28, 480, 336);
        const cx = 560, cy = 94;
        for (let j = 0; j < n; j++) {
          const a = j * TAU / n, x = Math.sin(a), y = -Math.cos(a);
          U.pixelLine(ctx, cx + x * 46, cy + y * 46, cx + x * 54, cy + y * 54, j === current ? C.accent : C.mute, j === current ? 4 : 2);
        }
        const a = s.angle * Math.PI / 180;
        U.arrow(ctx, cx, cy, cx + 40 * Math.sin(a), cy - 40 * Math.cos(a), C.ink);
        U.circle(ctx, cx, cy, 4, C.accent);
        for (let j = -1; j <= 1; j++) {
          const frame = s.views[(current + j + n) % n], y = 234 + j * 66;
          if (!frame) continue;
          if (!j) { ctx.fillStyle = C.accent; ctx.fillRect(517, y - 3, 86, 62); }
          U.blit(ctx, view(s, frame), 520, y, 80, 56);
        }
      });
    },
  });

  // A lit sphere and a tilted ring. Generate one strip wider than the viewport
  // so a one-pixel pan can slide the pattern with the art or across it.
  function planet() {
    const values = new Float32Array(192 * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < 192; x++) {
      const dx = x - 96, dy = y - 53, r2 = dx * dx + dy * dy;
      const v = dy + dx * 0.31, ring = Math.hypot(dx, v * 4);
      let b = U.hash(x, y, 7) > 0.995 ? 1 : 0;
      if (r2 < 38 ** 2) {
        const z = Math.sqrt(38 ** 2 - r2);
        b = U.clamp(0.27 + (-dx * 0.81 - dy * 0.52 + z * 0.35) / 38, 0.07, 1);
        if (v > z * 0.23 && v < z * 0.23 + 5) b *= 0.5;
      }
      if ((v > 0 || r2 > 38 ** 2) && ring > 46 && ring < 68) {
        b = ring > 60 && ring < 63 ? 0.12 : 0.92 - (ring - 46) * 0.02;
      }
      values[y * 192 + x] = b;
    }
    return values;
  }
  define('ordered-dithering', {
    h: 280, hint: 'Watch the ramp at the bottom. The same few inks make many more shades when a 4 × 4 pattern controls how often each ink appears.',
    params: [{ k: 'levels', label: 'Colors', min: 2, max: 8, step: 1, v: 3 },
      { k: 'lock', label: 'Move pattern with planet', type: 'bool', v: true }],
    init: () => ({ t: 0, source: planet(), frames: [canvas(W, H), canvas(W, H)] }),
    update(s, dt) { s.t += dt; },
    draw(c, s, P, w, h) {
      const offset = Math.round(16 + 14 * Math.sin(s.t)), n = P.levels - 1;
      const inks = Array.from({ length: n + 1 }, (_, j) => U.mix(U.themes.space.sky[1], C.ink, j / n));
      U.clear(c, h);
      U.pair(c, h, [
        { label: 'round to nearest', good: false, verdict: `${P.levels} colors · ${P.levels} shades`, caption: 'a smooth change in light becomes a hard edge' },
        { label: 'ordered dither · Bayer 4 × 4', good: true, verdict: `${P.levels} colors · ${16 * n + 1} possible averages`,
          caption: P.lock ? 'the same dots stay on the same part of the planet' : 'the planet slides through a fixed screen of dots' },
      ], (ctx, width, top, bottom, i) => {
        const pixels = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const u = x + offset, b = y >= 101 ? x / (W - 1) : s.source[y * 192 + u];
          pixels[y * W + x] = Math.floor(b * n + (i ? threshold(P.lock && y < 101 ? u : x, y) : 0.5));
        }
        U.blit(ctx, paint(s.frames[i], pixels, inks), 0, top, width, 224);
      });
    },
  });
})();
