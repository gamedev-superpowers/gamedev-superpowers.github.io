// Radiance cascades in flatland: three lamps and a few walls on a 64 x 56 grid, lit two ways with the same ray count.
// Left: every pixel casts a fan of rays to the end of the scene. Right: cascades, each looking only at one band of distance.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp } = U;
  const { cos, sin, floor, ceil, abs, PI, max, min, round, hypot, exp } = Math;
  const HEADER = 28;
  const GW = 64, GH = 56, CELL = 5, PW = GW * CELL, PH = GH * CELL;
  const H = PH + 2 * HEADER;
  const FAR = 1e4;
  const REF_RAYS = 720, REF_STEP = 4; // reference: 720 rays from every 4th pixel
  const LIGHTS = [[1, 0.62, 0.25], [0.3, 0.62, 1], [1, 0.35, 0.6]];
  const WALLS = [[30, 6, 33, 30], [8, 36, 26, 38], [46, 28, 56, 31]]; // x0, y0, x1, y1 in cells
  const CASC_COLORS = [C.info, C.good, C.yellow, C.pink, C.violet, C.teal];
  const NAIVE = ['Same fan at every pixel', 'Random rotation per pixel'];
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? round(n / 1e3) + 'k' : String(round(n)));
  const pct = (x) => (x * 100).toFixed(0) + '%';

  let GRID = null, steps = 0;

  // Walk the grid from t0 to t1 along (dx, dy) with a DDA. Returns 0 for a miss, 1 for a wall, 2 + i for light i.
  function march(ox, oy, dx, dy, t0, t1) {
    const x = ox + dx * t0, y = oy + dy * t0;
    let ix = floor(x), iy = floor(y);
    if (ix < 0 || iy < 0 || ix >= GW || iy >= GH) return 0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const ddx = dx !== 0 ? abs(1 / dx) : Infinity, ddy = dy !== 0 ? abs(1 / dy) : Infinity;
    let tx = dx > 0 ? (ix + 1 - x) / dx : dx < 0 ? (x - ix) / -dx : Infinity;
    let ty = dy > 0 ? (iy + 1 - y) / dy : dy < 0 ? (y - iy) / -dy : Infinity;
    const span = t1 - t0;
    for (;;) {
      const code = GRID[iy * GW + ix];
      steps++;
      if (code) return code;
      if (tx < ty) {
        if (tx > span) return 0;
        ix += sx; tx += ddx;
        if (ix < 0 || ix >= GW) return 0;
      } else {
        if (ty > span) return 0;
        iy += sy; ty += ddy;
        if (iy < 0 || iy >= GH) return 0;
      }
    }
  }

  const dirTable = (n) => {
    const co = new Float64Array(n), si = new Float64Array(n);
    for (let d = 0; d < n; d++) { const a = (2 * PI * (d + 0.5)) / n; co[d] = cos(a); si[d] = sin(a); }
    return { co, si };
  };
  const TABLES = {};
  const table = (n) => TABLES[n] || (TABLES[n] = dirTable(n));

  function build(S, P) {
    const g = S.grid; g.fill(0);
    const rect = (x0, y0, x1, y1) => {
      for (let y = max(0, y0); y < min(GH, y1); y++) for (let x = max(0, x0); x < min(GW, x1); x++) g[y * GW + x] = 1;
    };
    WALLS.forEach((r) => rect(...r));
    const p = S.pillar;
    rect(round(p.x - p.w / 2), round(p.y - p.h / 2), round(p.x + p.w / 2), round(p.y + p.h / 2));
    S.lights.forEach((l, i) => {
      for (let y = max(0, floor(l.y - P.size - 1)); y < min(GH, ceil(l.y + P.size + 1)); y++) {
        for (let x = max(0, floor(l.x - P.size - 1)); x < min(GW, ceil(l.x + P.size + 1)); x++) {
          if (hypot(x + 0.5 - l.x, y + 0.5 - l.y) <= P.size) g[y * GW + x] = 2 + i;
        }
      }
    });
  }

  // Cascade c has probes 2^c cells apart, 4^(c+1) directions each, and covers the distance band [s_c, e_c]
  // with s_c = L0 (4^c - 1) / 3. The top cascade runs to the end of the scene. A ray that misses takes its
  // result from the four nearest probes of cascade c + 1, averaging the four directions that cover the same angle.
  function cascades(S, N, L0, out) {
    steps = 0;
    const lv = [];
    for (let c = 0; c < N; c++) {
      const sp = 1 << c, pw = ceil(GW / sp), ph = ceil(GH / sp), D = 4 ** (c + 1);
      const size = pw * ph * D * 3;
      if (!S.bufs[c] || S.bufs[c].length !== size) S.bufs[c] = new Float32Array(size);
      lv.push({ sp, pw, ph, D, a: S.bufs[c], ...table(D) });
    }
    for (let c = N - 1; c >= 0; c--) {
      const L = lv[c], U2 = lv[c + 1];
      const s = (L0 * (4 ** c - 1)) / 3, e = c === N - 1 ? FAR : (L0 * (4 ** (c + 1) - 1)) / 3;
      const w4 = [0, 0, 0, 0], o4 = [0, 0, 0, 0];
      for (let j = 0; j < L.ph; j++) {
        for (let i = 0; i < L.pw; i++) {
          const px = (i + 0.5) * L.sp, py = (j + 0.5) * L.sp;
          if (U2) {
            const fx = px / U2.sp - 0.5, fy = py / U2.sp - 0.5;
            const i0 = floor(fx), j0 = floor(fy), ax = fx - i0, ay = fy - j0;
            for (let k = 0; k < 4; k++) {
              const ii = clamp(i0 + (k & 1), 0, U2.pw - 1), jj = clamp(j0 + (k >> 1), 0, U2.ph - 1);
              w4[k] = (k & 1 ? ax : 1 - ax) * (k >> 1 ? ay : 1 - ay) * 0.25;
              o4[k] = (jj * U2.pw + ii) * U2.D * 3;
            }
          }
          for (let d = 0; d < L.D; d++) {
            const code = march(px, py, L.co[d], L.si[d], s, e);
            const o = ((j * L.pw + i) * L.D + d) * 3;
            if (code >= 2) { const col = LIGHTS[code - 2]; L.a[o] = col[0]; L.a[o + 1] = col[1]; L.a[o + 2] = col[2]; }
            else if (code === 1 || !U2) { L.a[o] = 0; L.a[o + 1] = 0; L.a[o + 2] = 0; }
            else {
              let r = 0, g = 0, b = 0;
              for (let k = 0; k < 4; k++) {
                const base = o4[k] + d * 12, w = w4[k]; // 4 directions x 3 channels per upper probe
                r += w * (U2.a[base] + U2.a[base + 3] + U2.a[base + 6] + U2.a[base + 9]);
                g += w * (U2.a[base + 1] + U2.a[base + 4] + U2.a[base + 7] + U2.a[base + 10]);
                b += w * (U2.a[base + 2] + U2.a[base + 5] + U2.a[base + 8] + U2.a[base + 11]);
              }
              L.a[o] = r; L.a[o + 1] = g; L.a[o + 2] = b;
            }
          }
        }
      }
    }
    const L0c = lv[0];
    for (let p = 0; p < GW * GH; p++) {
      let r = 0, g = 0, b = 0;
      for (let d = 0; d < 4; d++) { const o = (p * 4 + d) * 3; r += L0c.a[o]; g += L0c.a[o + 1]; b += L0c.a[o + 2]; }
      out[p * 3] = r / 4; out[p * 3 + 1] = g / 4; out[p * 3 + 2] = b / 4;
    }
    return steps;
  }

  // The comparison: every pixel casts K evenly spaced rays to the end of the scene.
  function fan(K, random, out) {
    steps = 0;
    const T = table(K);
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const p = (y * GW + x) * 3;
        let r = 0, g = 0, b = 0;
        if (!GRID[y * GW + x]) {
          const rot = random ? U.hash(x, y, 5) * 2 * PI : 0, cr = cos(rot), sr = sin(rot);
          for (let k = 0; k < K; k++) {
            const dx = T.co[k] * cr - T.si[k] * sr, dy = T.co[k] * sr + T.si[k] * cr;
            const code = march(x + 0.5, y + 0.5, dx, dy, 0, FAR);
            if (code >= 2) { const col = LIGHTS[code - 2]; r += col[0]; g += col[1]; b += col[2]; }
          }
        }
        out[p] = r / K; out[p + 1] = g / K; out[p + 2] = b / K;
      }
    }
    return steps;
  }

  const refPoints = [];
  for (let y = 2; y < GH; y += REF_STEP) for (let x = 2; x < GW; x += REF_STEP) refPoints.push([x, y]);

  // A few pixels at a time, so a drag never stalls on the reference.
  function refine(S, count) {
    const T = table(REF_RAYS);
    const end = min(refPoints.length, S.ref.n + count);
    for (; S.ref.n < end; S.ref.n++) {
      const [x, y] = refPoints[S.ref.n], o = S.ref.n * 3;
      let r = 0, g = 0, b = 0;
      if (!GRID[y * GW + x]) {
        for (let k = 0; k < REF_RAYS; k++) {
          const code = march(x + 0.5, y + 0.5, T.co[k], T.si[k], 0, FAR);
          if (code >= 2) { const col = LIGHTS[code - 2]; r += col[0]; g += col[1]; b += col[2]; }
        }
      }
      S.ref.v[o] = r / REF_RAYS; S.ref.v[o + 1] = g / REF_RAYS; S.ref.v[o + 2] = b / REF_RAYS;
    }
  }

  // Sum of absolute differences from the reference, relative to the reference's own total, over open pixels.
  function error(S, img) {
    let diff = 0, total = 0;
    refPoints.forEach(([x, y], n) => {
      if (GRID[y * GW + x]) return;
      const p = (y * GW + x) * 3, o = n * 3;
      for (let k = 0; k < 3; k++) { diff += abs(img[p + k] - S.ref.v[o + k]); total += S.ref.v[o + k]; }
    });
    return total > 1e-9 ? diff / total : 0;
  }

  function paint(S, img, layer) {
    const d = layer.data;
    for (let p = 0; p < GW * GH; p++) {
      const code = GRID[p], o = p * 4;
      let r, g, b;
      if (code === 1) { r = 74; g = 82; b = 98; }
      else if (code >= 2) { const col = LIGHTS[code - 2]; r = 255 * (0.35 + 0.65 * col[0]); g = 255 * (0.35 + 0.65 * col[1]); b = 255 * (0.35 + 0.65 * col[2]); }
      else {
        r = 255 * (1 - exp(-9 * img[p * 3])); g = 255 * (1 - exp(-9 * img[p * 3 + 1])); b = 255 * (1 - exp(-9 * img[p * 3 + 2]));
        r = 10 + r * 0.96; g = 12 + g * 0.96; b = 16 + b * 0.96;
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    layer.put();
  }

  function layerOf() {
    const cv = document.createElement('canvas'); cv.width = GW; cv.height = GH;
    const c = cv.getContext('2d'), im = c.createImageData(GW, GH);
    return { cv, data: im.data, put() { c.putImageData(im, 0, 0); } };
  }

  const range = (k, label, min, max, v, step, unit) => ({ k, label, min, max, v, step, unit });

  define('radiance-cascades', {
    h: H, fidelity: 'live-sim',
    modelNote: 'A small CPU version of the idea in the unpublished Radiance Cascades paper, in flatland. Lamps are discs that emit and walls only block: there is no bounce and no surface shading, and a pixel\u2019s value is the share of directions that see a lamp. It marches every interval with a plain grid walk and merges with a bilinear blend, so it shows the structure and the ray counts, not the tuned cost of a shipping version. It is not Radiant 2D or the Path of Exile 2 implementation.',
    tip: 'Drag a lamp or the grey pillar. Hover the right image to see one probe\u2019s bands',
    hint: 'Three lamps and some walls on a 64 x 56 grid. Each pixel shows the share of directions that see a lamp, so near a lamp it is bright and in the shadow of a wall it is dark. Left: every pixel casts a fan of rays to the end of the scene, using the same number of rays as the cascades. Right: cascade 0 casts 4 short rays from every pixel, cascade 1 casts 16 rays from probes two pixels apart over a longer band, and so on, each cascade four times the angles over four times the distance. A ray that misses reads the next cascade. Error compares each image with 720 rays per pixel on every fourth pixel. Try a long cascade 0 range: four rays can no longer cover it, the penumbra condition fails and the right image gets worse than the left.',
    params: [
      range('casc', 'Cascades', 1, 6, 4, 1, ''),
      range('range', 'Cascade 0 range, in cells', 0.5, 8, 1, 0.5, ''),
      range('size', 'Lamp radius, in cells', 1, 5, 2.5, 0.5, ''),
      { k: 'naive', label: 'Left image fan', type: 'select', options: NAIVE, v: NAIVE[0] },
    ],
    init() {
      return {
        t: 0, key: '', held: null, touched: false,
        grid: new Uint8Array(GW * GH), bufs: [],
        lights: [{ x: 10, y: 14 }, { x: 52, y: 12 }, { x: 44, y: 46 }],
        pillar: { x: 20, y: 22, w: 5, h: 9 },
        imgN: new Float32Array(GW * GH * 3), imgC: new Float32Array(GW * GH * 3),
        layers: [layerOf(), layerOf()],
        ref: { n: 0, v: new Float32Array(refPoints.length * 3), key: '' },
        stats: { rays: 0, raysAll: 0, stepsN: 0, stepsC: 0, errN: null, errC: null },
        probe: { x: 33, y: 44 },
      };
    },
    update(S, dt, P, I) {
      S.t += dt;
      const m = I && I.mouse;
      if (m) {
        const lx = ((m.x % PW) + PW) % PW, gx = lx / CELL, gy = (m.y - HEADER) / CELL;
        const inside = m.inside && gy >= 0 && gy < GH;
        if (m.clicked && inside) {
          let best = null, dist = max(P.size + 2, 4);
          S.lights.forEach((l, i) => { const d = hypot(l.x - gx, l.y - gy); if (d < dist) { dist = d; best = { i, dx: l.x - gx, dy: l.y - gy }; } });
          const p = S.pillar;
          if (!best && abs(gx - p.x) < p.w / 2 + 1.5 && abs(gy - p.y) < p.h / 2 + 1.5) best = { i: 3, dx: p.x - gx, dy: p.y - gy };
          S.held = best;
          if (best) S.touched = true;
        }
        if (!m.down) S.held = null;
        if (S.held && m.down) {
          const h = S.held, tgt = h.i === 3 ? S.pillar : S.lights[h.i];
          tgt.x = clamp(gx + h.dx, 1, GW - 1); tgt.y = clamp(gy + h.dy, 1, GH - 1);
        } else if (inside && lx > 0) S.probe = { x: clamp(floor(gx), 0, GW - 1) + 0.5, y: clamp(floor(gy), 0, GH - 1) + 0.5 };
      }
      const sceneKey = S.lights.map((l) => l.x.toFixed(2) + ',' + l.y.toFixed(2)).join(';') + '|' + S.pillar.x.toFixed(2) + ',' + S.pillar.y.toFixed(2) + '|' + P.size;
      const key = [sceneKey, P.casc, P.range, P.naive].join('|');
      if (key !== S.key) {
        S.key = key;
        if (sceneKey !== S.ref.key) { S.ref.key = sceneKey; S.ref.n = 0; }
        GRID = S.grid; build(S, P);
        const N = P.casc, K = 4 * N;
        S.stats.stepsC = cascades(S, N, P.range, S.imgC);
        S.stats.stepsN = fan(K, P.naive === NAIVE[1], S.imgN);
        S.stats.rays = 4 * GW * GH * N;
        S.stats.raysAll = 4 ** N * GW * GH;
        paint(S, S.imgN, S.layers[0]); paint(S, S.imgC, S.layers[1]);
        S.stats.errN = S.stats.errC = null; S.errDirty = true;
      }
      GRID = S.grid;
      if (S.ref.n < refPoints.length) { refine(S, 24); S.errDirty = true; }
      if (S.errDirty && S.ref.n >= refPoints.length) {
        S.stats.errN = error(S, S.imgN); S.stats.errC = error(S, S.imgC); S.errDirty = false;
      }
    },
    draw(ctx, S, P) {
      U.clear(ctx, H);
      const st = S.stats, N = P.casc, K = 4 * N, ready = st.errC != null;
      const better = ready && st.errC <= st.errN;
      const errText = (e) => (e == null ? 'measuring' : pct(e) + ' error');
      U.pair(ctx, H, [
        {
          label: K + ' rays per pixel, no cascades', good: ready ? !better : null,
          verdict: fmt(st.rays) + ' rays \u00B7 ' + errText(st.errN),
          caption: 'every pixel casts ' + K + ' evenly spaced rays all the way across the scene, the same ray count as the cascades. A lamp that is small or far away fits between two rays, so a pixel either sees it or does not, and the picture breaks into fans and spokes. Marching cost: ' + fmt(st.stepsN) + ' grid steps.',
        },
        {
          label: N + (N === 1 ? ' cascade' : ' cascades') + ', range ' + P.range + ', merged', good: ready ? better : null,
          verdict: fmt(st.rays) + ' rays \u00B7 ' + errText(st.errC),
          caption: 'cascade 0 casts 4 rays from every pixel over the first ' + P.range + (P.range === 1 ? ' cell' : ' cells') + '; cascade c has probes 2^c cells apart, 4^(c+1) directions and a band four times longer than the one before, and a ray that misses reads cascade c + 1. Every cascade casts the same number of rays, so ' + N + ' of them cost ' + fmt(st.rays) + ' rays and reach ' + fmt(4 ** N) + ' directions. Casting ' + fmt(4 ** N) + ' rays from every pixel would take ' + fmt(st.raysAll) + '. Grid steps marched here: ' + fmt(st.stepsC) + '.',
        },
      ], (c, w, top, bottom, i) => {
        c.imageSmoothingEnabled = false;
        c.drawImage(S.layers[i].cv, 0, top, PW, PH);
        // handles: a ring on each lamp, and a dashed outline on the pillar
        S.lights.forEach((l, k) => {
          const col = LIGHTS[k];
          c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1;
          c.beginPath(); c.arc(l.x * CELL, top + l.y * CELL, P.size * CELL + 3, 0, 2 * PI); c.stroke();
          U.circle(c, l.x * CELL, top + l.y * CELL, 2, `rgb(${col.map((v) => round(255 * v)).join(',')})`);
        });
        const p = S.pillar;
        c.setLineDash([3, 3]); c.strokeStyle = 'rgba(255,255,255,0.45)';
        c.strokeRect(round(p.x - p.w / 2) * CELL + 0.5, top + round(p.y - p.h / 2) * CELL + 0.5, round(p.w) * CELL - 1, round(p.h) * CELL - 1);
        c.setLineDash([]);
        if (i === 1) {
          // one probe's bands: the distance each cascade is responsible for
          const px = S.probe.x * CELL, py = top + S.probe.y * CELL;
          c.save(); c.beginPath(); c.rect(0, top, PW, PH); c.clip();
          for (let k = 0; k < N; k++) {
            const e = k === N - 1 ? null : ((P.range * (4 ** (k + 1) - 1)) / 3) * CELL;
            if (e == null) break;
            c.strokeStyle = CASC_COLORS[k]; c.lineWidth = 1.5; c.setLineDash([4, 3]);
            c.beginPath(); c.arc(px, py, e, 0, 2 * PI); c.stroke(); c.setLineDash([]);
            const lx = px + e * 0.7071, ly = py - e * 0.7071;
            if (lx > 10 && lx < PW - 24 && ly > top + 12 && ly < top + PH - 4) U.text(c, 'c' + k, lx + 3, ly - 2, CASC_COLORS[k], 10.5, 'left', U.MONO);
          }
          U.circle(c, px, py, 3, '#ffffff');
          c.restore();
          U.text(c, 'rings: where each cascade stops, c' + (N - 1) + ' runs on', 8, top + PH - 8, C.ink, 10);
        }
      });
    },
  });
})();
