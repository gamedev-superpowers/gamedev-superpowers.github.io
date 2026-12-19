(() => {
  const { U, define } = window.Demo; const { C } = U;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---------- Texture atlas ----------
  const ICON_PATS = [
    ['..11..11..', '.12211221.', '1222222221', '1222222221', '.12222221.', '..122221..', '...1221...', '....11....'], // heart
    ['...1111...', '..122221..', '.12211221.', '.12211221.', '.12211221.', '..122221..', '...1111...', '..........'], // coin
    ['....11....', '...1221...', '..122221..', '.12222221.', '..122221..', '...1221...', '....11....', '..........'], // gem
    ['.11111111.', '1222222221', '1221111221', '1221221221', '.12222221.', '..122221..', '...1221...', '....11....'], // shield
    ['.......11.', '......121.', '.....121..', '....121...', '.11121....', '..121.....', '.1211.....', '11........'], // sword
    ['...1111...', '...1221...', '..112211..', '.12222221.', '.12222221.', '.12222221.', '..122221..', '...1111...'], // potion
  ];
  const ICON_COLORS = [C.bad, C.accent, C.info, C.blue, C.violet, C.good, C.pink, C.yellow, C.teal];
  function drawIcon(g, pat, x, y, w, h, color) {
    g.fillStyle = color; g.fillRect(x, y, w, h);
    g.fillStyle = U.mix(color, C.bg, 0.45); g.fillRect(x, y + h - 2, w, 2); g.fillRect(x + w - 2, y, 2, h);
    g.fillStyle = U.mix(color, '#ffffff', 0.4); g.fillRect(x, y, w, 2);
    const pw = Math.max(1, Math.floor((w - 4) / 10)), ph = Math.max(1, Math.floor((h - 4) / 8));
    const ox = x + Math.floor((w - pw * 10) / 2), oy = y + Math.floor((h - ph * 8) / 2);
    pat.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch === '.') return;
      g.fillStyle = ch === '1' ? C.bg : C.ink;
      g.fillRect(ox + rx * pw, oy + ry * ph, pw, ph);
    }));
  }
  define('texture-atlas', {
    h: 340, fidelity: 'model',
    modelNote: 'The sheet is packed and downsampled here. Draw counts assume one texture per batch and compatible states.',
    tip: 'Drag over the packed sheet to inspect its smaller mip',
    hint: 'Set padding to zero and inspect the boundary between neighboring icons. Increase padding until the edges separate.',
    params: [{ k: 'n', label: 'Sprites', min: 6, max: 32, step: 1, v: 18, reset: true }, { k: 'pad', label: 'Padding', min: 0, max: 8, step: 1, v: 2, unit: ' px', reset: true }],
    init(P) {
      const r = U.rng(7), sprites = Array.from({ length: P.n }, (_, i) => ({
        w: 14 + Math.floor(r() * 14), h: 14 + Math.floor(r() * 14),
        color: ICON_COLORS[i % ICON_COLORS.length], pat: ICON_PATS[i % ICON_PATS.length], i,
      }));
      // Shelf packing, tallest first
      const order = [...sprites].sort((a, b) => b.h - a.h);
      let x = P.pad, y = P.pad, shelf = 0; const size = 128;
      order.forEach((s) => {
        if (x + s.w + P.pad > size) { x = P.pad; y += shelf + P.pad; shelf = 0; }
        s.ax = x; s.ay = y; x += s.w + P.pad; shelf = Math.max(shelf, s.h);
      });
      const atlas = canvas(size, size), g = atlas.getContext('2d');
      g.fillStyle = C.bg; g.fillRect(0, 0, size, size);
      sprites.forEach((s) => {
        if (s.ay + s.h > size) return;
        // The edge color is repeated outwards so a smaller mip still averages its own pixels.
        drawIcon(g, s.pat, s.ax, s.ay, s.w, s.h, s.color);
        const border = Math.floor(P.pad / 2);
        if (border) {
          g.imageSmoothingEnabled = false;
          for (const side of [0, 1]) {
            g.drawImage(atlas, s.ax + side * (s.w - 1), s.ay, 1, s.h,
              s.ax + (side ? s.w : -border), s.ay, border, s.h);
          }
          for (const side of [0, 1]) {
            g.drawImage(atlas, s.ax - border, s.ay + side * (s.h - 1), s.w + 2 * border, 1,
              s.ax - border, s.ay + (side ? s.h : -border), s.w + 2 * border, border);
          }
        }
      });
      const mip = canvas(size / 2, size / 2), mg = mip.getContext('2d');
      mg.imageSmoothingQuality = 'high'; mg.drawImage(atlas, 0, 0, size / 2, size / 2);
      const packed = sprites.filter((s) => s.ay + s.h <= size);
      const fill = Math.round((100 * packed.reduce((a, s) => a + s.w * s.h, 0)) / (size * size));
      return { t: 0, sprites, packed, atlas, mip, fill, focus: order[1] || order[0] };
    },
    update(S, dt, P, I) {
      S.t += dt;
      if (I.mouse.down) {
        S.sx = U.clamp(Math.round((I.mouse.x - 154) * 64 / 120) - 10, 0, 44);
        S.sy = U.clamp(Math.round((I.mouse.y - 203) * 64 / 120) - 10, 0, 44);
      }
    },
    draw(ctx, S, P, W, H) {
      const n = S.sprites.length, drawn = Math.min(n, Math.floor((S.t * 9) % (n + 14))), bleed = P.pad < 2;
      U.clear(ctx, H);
      U.lanes(ctx, H, [
        { label: 'one file per icon', good: false, verdict: `${n} draw calls`, caption: 'the GPU stops and changes texture before every icon' },
        { label: 'First atlas page', good: !bleed && S.packed.length === n,
          verdict: S.packed.length < n ? `${n - S.packed.length} need another page` : bleed ? '1 draw · bleed risk' : '1 draw · padded',
          caption: 'The inset shows a half-size copy. Wider gutters protect edges but leave less room for icons.' },
      ], (c, w, h, i) => {
        c.fillStyle = C.bg2; c.fillRect(0, 0, w, h);
        if (!i) {
          const rows = Math.ceil(n / 9), gap = Math.min(36, 124 / rows), top = 93 - (rows * gap) / 2;
          S.sprites.forEach((s, k) => {
            const x = 64 + (k % 9) * 64 - s.w / 2, y = top + (Math.floor(k / 9) + 0.5) * gap - s.h / 2;
            c.globalAlpha = k < drawn ? 1 : 0.2; drawIcon(c, s.pat, Math.round(x), Math.round(y), s.w, s.h, s.color); c.globalAlpha = 1;
            if (k === drawn - 1) { c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(Math.round(x) - 4, Math.round(y) - 4, s.w + 8, s.h + 8); c.lineWidth = 1; }
          });
          return;
        }
        const size = 120, left = 154, right = 366, top = 33, f = S.focus, sx = S.sx ?? U.clamp(Math.floor((f.ax - 12) / 2), 0, 44), sy = S.sy ?? U.clamp(Math.floor((f.ay - 8) / 2), 0, 44), k = size / 128;
        c.globalAlpha = drawn ? 1 : 0.2; U.blit(c, S.atlas, left, top, size, size); c.globalAlpha = 1;
        c.imageSmoothingEnabled = false; c.drawImage(S.mip, sx, sy, 20, 20, right, top, size, size); c.imageSmoothingEnabled = true;
        const box = [left + sx * 2 * k, top + sy * 2 * k, 40 * k];
        c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(box[0], box[1], box[2], box[2]); c.strokeRect(right, top, size, size); c.lineWidth = 1;
        U.pixelLine(c, box[0] + box[2], box[1], right, top, C.ink); U.pixelLine(c, box[0] + box[2], box[1] + box[2], right, top + size, C.ink);
      });
    },
  });

  // ---------- UV mapping ----------
  function textile() {
    return Demo.GL.canvasTex(256, 256, (c) => {
      const { paint } = Demo.Diorama;
      const colors = [C.info, paint.ivy, C.accent, paint.ember];
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const x = i * 32,
            y = j * 32;
          c.fillStyle = (i + j) % 2 ? paint.snow : colors[Math.floor(i / 2)];
          c.fillRect(x, y, 32, 32);
          c.fillStyle = (i + j) % 2 ? paint.visor : paint.snow;
          c.fillRect(x + 12, y + 9, 8, 14);
          c.fillRect(x + 9, y + 12, 14, 8);
        }
    });
  }
  function parcel() {
    const { Diorama: D, GL } = Demo,
      { T } = GL;
    const { scene } = D.stage('night', 1.49, 10, 25);
    const ground = new D.Batch();
    D.island(ground, 0, 0, 0, 6, 6, 'night');
    for (const sign of [-1, 1]) {
      ground.prop(D.pine(), sign * 1.93, 0, -sign * 1.93, 2.79);
      ground.prop(D.lantern(), sign * 1.67 + 0.58, 0, -sign * 1.67 + 0.58, 1.31);
    }
    ground.box(D.paint.bark, 0, 0.12, 0, 2.15, 0.24, 2.15);
    ground.box(D.paint.wood, 0, 2.3, 0, 2.16, 0.14, 2.16);
    for (const s of [-1, 1]) ground.box(D.paint.brass, 0.5 * s, 2.39, 0, 0.17, 0.042, 2.15);
    ground.build(scene);
    const map = textile(),
      material = new T.MeshLambertMaterial({ map });
    const faces = [0, 1].map((i) => {
      const geometry = new T.PlaneGeometry(2, 2);
      geometry.setIndex([0, 2, 3, 0, 3, 1]);
      const face = D.place(scene, geometry, i, 1.24, 1 - i, 1, (i * Math.PI) / 2, material);
      const border = new T.LineSegments(
        new T.EdgesGeometry(geometry),
        new T.LineBasicMaterial({ color: i ? C.accent : C.blue }),
      );
      border.position.z = 0.005;
      face.add(border);
      return { face, border };
    });
    const cam = new T.OrthographicCamera(-2.92, 2.92, 1.96, -1.96, 0.1, 45);
    return { scene, faces, map, cam };
  }
  define('uv-mapping', {
    h: 330,
    tip: 'Drag the corners on the texture', hint: 'Drag either set of corners. Both crate faces are 2 m squares. Match their texels per meter and keep the checks square to avoid stretching.',
    params: [{ k: 'grid', label: 'Show UV island outline', type: 'bool', v: true }],
    init: () => ({
      uvA: [
        [20, 20],
        [120, 20],
        [120, 120],
        [20, 120],
      ],
      uvB: [
        [140, 30],
        [240, 30],
        [240, 230],
        [140, 230],
      ],
      drag: null,
      t: 0,
    }),
    update(S, dt, P, I) {
      S.t += dt;
      const m = I.mouse,
        tx = (m.x - 20) / 0.9,
        ty = (m.y - 30) / 0.9;
      if (m.clicked) {
        S.drag = null;
        [S.uvA, S.uvB].forEach((q, qi) =>
          q.forEach((p, k) => {
            if (Math.hypot(p[0] - tx, p[1] - ty) < 12) S.drag = [qi, k];
          }),
        );
      }
      if (!m.down) S.drag = null;
      if (S.drag) {
        const q = S.drag[0] ? S.uvB : S.uvA;
        q[S.drag[1]] = [U.clamp(tx, 0, 256), U.clamp(ty, 0, 256)];
      }
      if (I.auto)
        ((S.uvB[2] = [240 + Math.sin(S.t) * 10, 230 - (Math.sin(S.t * 0.5) * 0.5 + 0.5) * 120]),
          (S.uvB[3] = [140, S.uvB[2][1]]));
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const g = (this._g ||= parcel());
      const islands = [S.uvA, S.uvB];
      ctx.save();
      ctx.translate(20, 30);
      ctx.scale(0.9, 0.9);
      ctx.drawImage(g.map.image, 0, 0);
      islands.forEach((q, i) => {
        const color = i ? C.accent : C.blue;
        ctx.lineWidth = 3;
        ctx.beginPath();
        q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        if (P.grid) {
          ctx.strokeStyle = C.bg;
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        q.forEach(([x, y]) => U.circle(ctx, x, y, 6, color, C.bg));
        const { face, border } = g.faces[i],
          uv = face.geometry.attributes.uv;
        [0, 1, 3, 2].forEach((index, k) => uv.setXY(k, q[index][0] / 256, 1 - q[index][1] / 256));
        uv.needsUpdate = true;
        border.visible = P.grid;
      });
      ctx.restore();
      const a = Math.PI / 4 + 0.11 * Math.sin(S.t * 0.57);
      g.cam.position.set(6 * Math.sin(a), 3.52, 6 * Math.cos(a));
      g.cam.lookAt(0, 1.19, 0);
      Demo.GL.render(ctx, g.scene, g.cam, 272, 30, 360, 240);
      U.text(ctx, 'Texture · 256 × 256', 20, 21, C.ink, 13);
      U.text(ctx, 'Two faces · 2 m each', 272, 21, C.ink, 13);
      // Use the actual triangle diagonal even when an island folds over itself.
      const area = ([x, y], b, c) => Math.abs((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / 2;
      const density = islands.map(([a, b, c, d]) => Math.sqrt((area(a, b, c) + area(a, c, d)) / 4));
      density.forEach((v, k) =>
        U.text(
          ctx,
          `${k ? 'Right' : 'Left'} · ${v.toFixed(1)} texels/m`,
          k ? 539 : 364,
          291,
          k ? C.accent : C.blue,
          12,
          'center',
        ),
      );
      const ratio = Math.max(...density) / Math.min(...density);
      const message = !isFinite(ratio)
        ? 'An island has collapsed. Spread its corners apart.'
        : ratio > 1.05
          ? `One face gets ${ratio.toFixed(2)}× the texel density of the other.`
          : 'Density matches within 5%. Check the shape of the squares too.';
      U.text(ctx, message, 320, 318, ratio <= 1.05 ? C.good : C.accent, 13, 'center');
    },
  });

  // ---------- Texture filtering ----------
  const SPR = ['....11111111....', '...1222222221...', '..122222222221..', '.12233222233221.', '.12233222233221.', '.12222222222221.', '.12222222222221.', '.12222444422221.', '.12224444442221.', '.12222444422221.', '.12222222222221.', '..122222222221..', '...1222222221...', '....11111111....', '................', '................'];
  const sprite = (() => { const c = canvas(16, 16), g = c.getContext('2d'); const col = { 1: '#1b2226', 2: C.yellow, 3: '#1b2226', 4: C.bad }; SPR.forEach((r, y) => [...r].forEach((ch, x) => { if (col[ch]) { g.fillStyle = col[ch]; g.fillRect(x, y, 1, 1); } })); return c; })();
  // Three ways to enlarge pixel art. Sharp bilinear: nearest to the largest integer scale, then linear for the remainder.
  const prescaled = {};
  const sharpSource = (k) => prescaled[k] ||= (() => { const c = canvas(16 * k, 16 * k), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(sprite, 0, 0, 16 * k, 16 * k); return c; })();
  define('texture-filtering', {
    h: 320, tip: 'Drag sideways to slide the bird in fractions of a pixel', hint: 'The boxes enlarge the edge of the left eye. Try a whole number such as 5, then 5.5.',
    params: [{ k: 'zoom', label: 'Scale', min: 1.5, max: 10, step: 0.25, v: 5.5, unit: '×' }, { k: 'drift', label: 'Sub-pixel drift', type: 'bool', v: true }],
    init: () => ({ t: 0 }),
    update(S, dt, P, I) {
      S.t += dt;
      S.shift = I.mouse.down ? (I.mouse.x - 320) / 24 : null;
    },
    draw(ctx, S, P, W, H) {
      const z = P.zoom, s = 16 * z, k = Math.max(1, Math.floor(z)), cy = 118, dpr = ctx.getTransform().a || 1;
      const drift = S.shift ?? (P.drift ? Math.sin(S.t * 1.4) * 12 : 0);
      const left = W / 6 - s / 2 + drift, top = cy - s / 2, widths = new Set(Array.from({ length: 16 }, (_, t) => Math.round(left + (t + 1) * z) - Math.round(left + t * z)));
      const even = widths.size === 1, soft = z > 2;
      U.clear(ctx, H);
      U.pair(ctx, H, [
        { label: 'nearest', good: even, verdict: even ? 'every pixel the same size' : `pixels are ${[...widths].sort().join(' or ')} wide`, caption: even ? `sharp and even at ${z}×: every texel is the same width` : `sharp, but at ${z}× some pixels must be wider than others` },
        { label: 'bilinear', good: !soft, verdict: soft ? `blurred over ${z.toFixed(1)} px` : 'barely blurred', caption: 'blends every neighbor, so small art turns soft' },
        { label: 'sharp bilinear', good: true, verdict: `edges only ${(z / k).toFixed(1)} px soft`, caption: 'enlarges by a whole number first, then blends what is left' },
      ], (c, w, t, b, i) => {
        c.fillStyle = C.bg2; c.fillRect(0, t, w, b - t);
        c.save(); c.beginPath(); c.rect(0, t, w, 184); c.clip();
        c.imageSmoothingEnabled = i > 0; c.drawImage(i === 2 ? sharpSource(k) : sprite, left, top, s, s); c.restore();
        const ex = i * w + left + 3 * z - 10, ey = top + 3.5 * z - 5, mx = (w - 120) / 2, my = 220;
        c.save(); c.imageSmoothingEnabled = false; c.setTransform(1, 0, 0, 1, 0, 0);
        c.drawImage(c.canvas, Math.round(ex * dpr), Math.round(ey * dpr), Math.round(20 * dpr), Math.round(10 * dpr), (i * w + mx) * dpr, my * dpr, 120 * dpr, 60 * dpr);
        c.restore(); c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(mx, my, 120, 60); c.strokeRect(left + 3 * z - 10, ey, 20, 10); c.lineWidth = 1;
      });
    },
  });

  // ---------- Sprite sheet animation ----------
  // 8-frame pixel-art knight run cycle (16x16 per cell, 4x2 sheet = 64x32)
  const sheet = (() => {
    const c = canvas(64, 32), g = c.getContext('2d');
    const px = (ox, oy, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); };
    const poses = [
      // [bob, cape, flx, fly, blx, bly, armx]
      [0, 0, 10, 14, 4, 14, 11],
      [1, 1, 9, 15, 6, 13, 10],
      [1, 0, 7, 15, 8, 12, 8],
      [0, -1, 5, 13, 10, 15, 6],
      [0, 0, 4, 14, 10, 14, 5],
      [1, 1, 6, 13, 9, 15, 7],
      [1, 0, 8, 12, 7, 15, 9],
      [0, -1, 10, 15, 5, 13, 11],
    ];
    poses.forEach(([bob, cape, flx, fly, blx, bly, armx], f) => {
      const ox = (f % 4) * 16, oy = Math.floor(f / 4) * 16;
      // fluttering cape behind torso
      px(ox, oy, 2, 6 + bob + cape, 4, 5, C.bad);
      px(ox, oy, 1, 8 + bob + cape, 2, 3, C.accent);
      // back leg
      px(ox, oy, blx, 11 + bob, 2, Math.max(2, bly - (11 + bob) + 1), '#2a3a43');
      // torso armor
      px(ox, oy, 5, 6 + bob, 6, 6, C.info);
      px(ox, oy, 6, 7 + bob, 4, 2, '#a9e6e2');
      px(ox, oy, 5, 10 + bob, 6, 1, C.yellow); // belt
      // head + helmet + visor
      px(ox, oy, 5, 2 + bob, 6, 4, '#f8f6ea');
      px(ox, oy, 6, 1 + bob, 4, 1, C.yellow); // crest
      px(ox, oy, 8, 3 + bob, 3, 2, '#1b2226'); // visor
      px(ox, oy, 9, 4 + bob, 1, 1, C.info); // eye glint
      // front leg
      px(ox, oy, flx, 11 + bob, 2, Math.max(2, fly - (11 + bob) + 1), '#6d7c7e');
      // arm + sword pommel
      px(ox, oy, armx - 1, 7 + bob, 3, 2, '#f8f6ea');
      px(ox, oy, Math.min(14, armx + 1), 6 + bob, 2, 2, C.yellow);
    });
    return c;
  })();
  define('sprite-sheet-animation', {
    h: 360, tip: 'Click a drawing in the bottom sheet to hold it', hint: 'Change the display refresh: only the top runner changes speed. Click a drawing in the bottom sheet to hold it.',
    params: [
      { k: 'fps', label: 'Animation rate', min: 4, max: 24, step: 1, v: 12, unit: ' fps' },
      { k: 'render', label: 'Display refresh', type: 'select', options: ['30 Hz', '60 Hz', '144 Hz'], v: '144 Hz' },
      { k: 'onion', label: 'Show the previous drawing', type: 'bool', v: false },
    ],
    init: () => ({ t: 0, count: 0, acc: 0, scroll: [0, 0], pin: null }),
    update(S, dt, P, I) {
      S.t += dt; S.acc += dt;
      const hz = parseInt(P.render, 10);
      while (S.acc >= 1 / hz) { S.acc -= 1 / hz; S.count++; }
      S.scroll[0] += Math.min(6, hz / 12) * 85 * dt;
      S.scroll[1] += (P.fps / 12) * 85 * dt;
      if (I.mouse.clicked && I.mouse.y > 180) {
        const ax = 20, ay = 180 + 50, cw = 48;
        const c = Math.floor((I.mouse.x - ax) / cw), r = Math.floor((I.mouse.y - ay) / cw);
        if (c >= 0 && c < 4 && r >= 0 && r < 2) { const idx = r * 4 + c; S.pin = S.pin === idx ? null : idx; }
        else S.pin = null;
      }
      if (I.auto) S.pin = null;
    },
    draw(ctx, S, P, W, H) {
      const hz = parseInt(P.render, 10), times = hz / P.fps, close = Math.abs(times - 1) < 0.15;
      const frames = [S.count % 8, S.pin != null ? S.pin : Math.floor(S.t * P.fps) % 8];
      U.clear(ctx, H);
      U.lanes(ctx, H, [
        { label: 'next drawing every screen refresh', good: close, verdict: close ? 'right speed on this screen' : `${times.toFixed(1)}× the intended speed`, caption: 'a faster monitor makes the character run faster' },
        { label: 'drawing chosen by elapsed time', good: true, verdict: S.pin != null ? `holding drawing ${S.pin + 1}` : `${P.fps} drawings a second`, caption: 'the same run on every screen' },
      ], (c, w, h, i) => {
        const frame = frames[i], cell = 48, left = 20, top = 50, view = 232, ground = h - 34;
        const cel = (index, x, y, size) => { c.imageSmoothingEnabled = false; c.drawImage(sheet, (index % 4) * 16, Math.floor(index / 4) * 16, 16, 16, x, y, size, size); c.imageSmoothingEnabled = true; };
        c.fillStyle = C.bg2; c.fillRect(0, 0, view, h);
        for (let k = 0; k < 8; k++) { c.globalAlpha = k === frame ? 1 : 0.4; cel(k, left + (k % 4) * cell, top + Math.floor(k / 4) * cell, cell); }
        c.globalAlpha = 1; c.strokeStyle = i || close ? C.good : C.bad; c.lineWidth = 2;
        c.strokeRect(left + (frame % 4) * cell, top + Math.floor(frame / 4) * cell, cell, cell); c.lineWidth = 1;
        U.world(c, view, 28, w - view, h - 28, { theme: 'dusk', line: ground - 28, camera: S.scroll[i], ground: true, sun: true });
        const x = view + (w - view) / 2 - 40;
        U.shadow(c, x + 40, ground, 0, 30);
        if (P.onion) { c.globalAlpha = 0.3; cel((frame + 7) % 8, x - 14, ground - 80, 80); c.globalAlpha = 1; }
        cel(frame, x, ground - 80, 80);
      });
    },
  });
})();
