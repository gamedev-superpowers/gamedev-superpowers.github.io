// Tangents and depth clarity. From one exact spot a seal balances the moon, a mast grows out of a captain and a gull stands
// on a lighthouse. Every shape has a real place in space, so one step of the camera pulls all of it apart.
// Drawn here, as flat shapes at different distances.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const W = U.W, H = 420, F = 600, SEA = 270, NEAR = 6; // focal length and horizon in pixels; closer than NEAR pixels counts as touching
  const soft = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); }, ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- shapes: points in pixels, x to the right and y down
  function curve(points, closed = true, n = 7) {
    const out = [], l = points.length, at = (i) => (closed ? points[(i + l) % l] : points[clamp(i, 0, l - 1)]);
    for (let i = 0; i < (closed ? l : l - 1); i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
    if (!closed) out.push(points.at(-1)); return out;
  }
  const path = (points, closed = true) => { const p = new Path2D(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (closed) p.closePath(); return p; };
  const oval = (x, y, a, b, n = 24, turn = 0) => Array.from({ length: n }, (_, k) => { const q = (k / n) * 6.2832, px = Math.cos(q) * a, py = Math.sin(q) * b; return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)]; });
  const shape = (points, closed) => ({ points, path: path(points, closed) });

  const SEAL = {
    body: shape(curve([[0, 0], [6, 5], [8, 13], [7, 22], [11, 38], [20, 58], [26, 82], [24, 104], [12, 119], [-22, 125], [-62, 127], [-104, 125], [-134, 118], [-152, 110], [-170, 112], [-190, 106], [-178, 99], [-186, 82], [-168, 88], [-150, 94], [-130, 92], [-100, 79], [-66, 66], [-42, 50], [-29, 33], [-23, 17], [-13, 5], [-5, 0]])),
    belly: shape(curve([[6, 24], [11, 42], [18, 62], [23, 86], [19, 106], [4, 117], [-30, 121], [-20, 104], [0, 80], [2, 50]])),
    flipper: shape(curve([[2, 88], [14, 92], [26, 108], [44, 124], [38, 130], [16, 126], [0, 112]])), back: shape(curve([[-52, 104], [-36, 108], [-26, 122], [-34, 129], [-56, 126], [-64, 114]])),
    spots: [[-60, 88, 7, 4], [-84, 96, 9, 5], [-46, 74, 5, 3], [-108, 104, 7, 4], [-70, 108, 6, 3], [-34, 62, 4, 3], [-124, 110, 5, 3]],
  };
  const ROCK = [shape(curve([[-215, 120], [-160, 113], [-80, 122], [10, 122], [58, 126], [84, 146], [92, 190], [120, 330], [-260, 330], [-250, 160]])), shape(curve([[-140, 128], [-60, 134], [-20, 160], [-40, 330], [-170, 330], [-190, 170]])), shape(curve([[20, 134], [58, 136], [74, 160], [70, 330], [10, 330], [6, 180]]))];
  const MAN = {
    coat: shape(curve([[-7, -84], [6, -84], [15, -78], [19, -62], [20, -40], [23, -18], [20, -13], [-20, -13], [-24, -18], [-20, -40], [-19, -62], [-15, -78]])), legs: shape([[-13, -16], [-2, -16], [-3, 0], [-15, 0], [-17, -3], [-12, -5]].concat([[2, -16], [13, -16], [12, -5], [18, -3], [17, 0], [3, 0]])),
    head: shape(oval(1, -92, 9.5, 10.5)), beard: shape(curve([[-6, -91], [2, -87], [11, -91], [11, -82], [4, -76], [-4, -80]])), cap: shape(curve([[-11, -97], [-13, -104], [-6, -109], [4, -110], [12, -106], [12, -98], [19, -95], [10, -95]])), arm: shape(curve([[8, -76], [16, -72], [19, -58], [14, -46], [6, -44], [6, -50], [11, -56], [8, -66]])),
    pipe: shape([[9, -84], [20, -82], [20, -88], [26, -88], [25, -79], [19, -78], [9, -81]]),
  };
  const PIER = { deck: shape([[-78, 0], [260, 0], [260, 11], [-78, 11]]), posts: [-66, 4, 74, 144, 214].map((x) => shape([[x, -9], [x + 13, -9], [x + 14, 220], [x - 1, 220]])) };
  const BOAT = { hull: shape(curve([[-40, -6], [-20, -3], [18, -3], [44, -11], [36, 5], [22, 10], [-26, 10], [-37, 4]])), mast: shape([[-1.7, -170], [1.7, -170], [2.2, 0], [-2.2, 0]]), sail: shape(curve([[2, -40], [30, -20], [44, -13], [42, -9], [26, -14], [2, -32]])), flag: 26 };
  const TOWER = { body: shape([[-9, -62], [9, -62], [14, 0], [-14, 0]]), room: shape([[-6, -76], [6, -76], [6, -64], [-6, -64]]), deck: shape([[-12, -65], [12, -65], [12, -61], [-12, -61]]), roof: shape(curve([[-8, -76], [-5, -83], [-1.4, -87], [-1.2, -92], [1.2, -92], [1.4, -87], [5, -83], [8, -76]])), land: shape(curve([[-130, 14], [-96, -3], [-50, -9], [-16, -3], [16, -3], [46, -8], [84, 2], [118, 14]])) };
  const gull = (flap) => {
    const wing = (s) => curve([[s * 4, -13], [s * 18, -25 - flap * 7], [s * 34, -30 - flap * 15], [s * 52, -20 - flap * 20], [s * 66, -5 - flap * 24], [s * 48, -14 - flap * 16], [s * 32, -20 - flap * 9], [s * 18, -14 - flap * 3], [s * 6, -5]]);
    return { wings: [shape(wing(-1)), shape(wing(1))], tips: [-1, 1].map((s) => shape(curve([[s * 66, -5 - flap * 24], [s * 52, -20 - flap * 20], [s * 48, -15 - flap * 18], [s * 55, -10 - flap * 20]]))), body: shape(oval(0, -11, 7.5, 9)), head: shape(oval(0, -21, 5.2, 5.2)), legs: shape([[-3.4, -4], [-2.4, -4], [-2.2, 5], [0.4, 7], [-5.6, 7], [-3.2, 5]].concat([[2.4, -4], [3.4, -4], [3.2, 5], [5.8, 7], [-0.2, 7], [2.2, 5]])) };
  };
  const hill = (seed, high, n = 26) => shape([[-900, 40], ...Array.from({ length: n + 1 }, (_, k) => [-900 + (k / n) * 1800, -high * (0.35 + 0.65 * U.vnoise(k * 0.42, seed, seed)) * (0.7 + 0.3 * U.vnoise(k * 1.7, seed + 3))]), [900, 40]]);
  const HILLS = [hill(5, 58), hill(9, 30)];

  // ---------------------------------------------------------------- where things stand, in metres. The camera starts at 0, 0.
  const MOON = { x: 232, y: 98, r: 68 }, SPOT = [0, 0];
  const place = (sx, sy, z) => ({ X: ((sx - W / 2) * z) / F, Y: ((SEA - sy) * z) / F, z });
  const AT = { seal: place(MOON.x + 1, MOON.y + MOON.r + 1.5, 6), man: place(486, SEA, 9), gull: place(361, 166, 5), boat: place(486, SEA + 5, 70), tower: place(361, SEA - 4, 260), hills: [place(320, SEA, 4000), place(320, SEA, 1400)] };
  const on = (S, p) => [W / 2 + (F * (p.X - S.cam[0])) / p.z, SEA - (F * (p.Y - S.cam[1])) / p.z];

  // How far two outlines are apart in pixels. Below 0 they overlap, and then it says how deep.
  function inside(x, y, poly) { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i], [bx, by] = poly[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit; } return hit; }
  function toEdge(x, y, poly) { let best = 1e9, at = [x, y]; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py); if (d < best) { best = d; at = [px, py]; } } return [best, at]; }
  function apart(a, b) { let gap = 1e9, deep = 0, at = [0, 0], low = null; for (const [p, q] of [[a, b], [b, a]]) for (const [x, y] of p) { const [d, e] = toEdge(x, y, q); if (inside(x, y, q)) { if (d > deep) { deep = d; low = [x, y]; } } else if (d < gap) { gap = d; at = [(x + e[0]) / 2, (y + e[1]) / 2]; } } return low ? { gap: -deep, at: low } : { gap, at }; }
  const moved = (points, [x, y], s = 1) => points.map(([a, b]) => [a * s + x, b * s + y]);
  const toMoon = (points) => { let gap = 1e9, at = [0, 0]; for (const [x, y] of points) { const d = Math.hypot(x - MOON.x, y - MOON.y), k = MOON.r / d; if (d - MOON.r < gap) { gap = d - MOON.r; at = [(x + MOON.x + (x - MOON.x) * k) / 2, (y + MOON.y + (y - MOON.y) * k) / 2]; } } return { gap, at }; }, HEAD = SEAL.body.points.filter(([, y]) => y < 60);
  function measure(S) {
    const seal = on(S, AT.seal), man = on(S, AT.man), boat = on(S, AT.boat), bird = on(S, AT.gull), tower = on(S, AT.tower), list = [];
    list.push({ key: 'moon', far: '6 m meets 384,000 km', ...toMoon(moved(HEAD, seal)) });
    { const d = Math.abs(boat[0] - man[0] - 0), gap = d - 14, top = boat[1] - 170 < man[1] - 110; list.push({ key: 'mast', far: '9 m meets 70 m', gap: top ? (d < 14 ? Math.max(-NEAR + 0.5, gap) : gap) : 99, at: [boat[0], man[1] - 112] }); } // a line that leaves the top of a head
    list.push({ key: 'gull', far: '5 m meets 260 m', ...apart([...moved(GULL.legs.points, bird), ...moved(GULL.body.points, bird)], [...moved(TOWER.roof.points, tower), ...moved(TOWER.body.points.slice(1), tower)]) });
    { const deck = man[1] - SEA; list.push({ key: 'pier', far: '9 m meets the horizon', gap: Math.abs(deck) < NEAR ? deck : Math.abs(deck), at: [man[0] - 62, SEA], flat: true }); }
    { const tail = seal[0] - 190; list.push({ key: 'frame', far: 'the tail meets the frame', gap: tail, at: [clamp(tail, 4, 60), seal[1] + 106] }); }
    for (const l of list) { l.touch = Math.abs(l.gap) < NEAR; const was = S.seen?.[l.key]; l.t = was && was.touch === l.touch ? was.t : S.t; }
    S.list = list; S.seen = Object.fromEntries(list.map((l) => [l.key, l])); S.kisses = list.filter((l) => l.touch).length;
  }
  let GULL = gull(0.4);

  // ---------------------------------------------------------------- picture
  const mix = (a, b, t) => { const p = (h) => (h[0] === '#' ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.slice(4, -1).split(',').map(Number)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], clamp(t, 0, 1)))).join()})`; };
  const DARK = '#1a1f42', MIST = '#d98a94', CREAM = '#fff0c8';
  // Paint at a distance: the air takes the darkness out of it.
  const tone = (S, color, far, part = 0.55) => mix(mix(DARK, color, part * S.color), MIST, S.haze * far);
  function piece(ctx, s, fill, stroke) { ctx.fillStyle = fill; ctx.fill(s.path); if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(s.path); } }
  // A bright edge on the side of the moon.
  function rim(ctx, S, s, [x, y], size = 2.6) { if (S.rim < 0.01) return; const dx = MOON.x - x, dy = MOON.y - y, l = Math.hypot(dx, dy) || 1, cut = new Path2D(); cut.rect(-900, -900, 1800, 1800); cut.addPath(s.path, new DOMMatrix([1, 0, 0, 1, (-dx / l) * size, (-dy / l) * size])); ctx.save(); ctx.clip(s.path); ctx.clip(cut, 'evenodd'); ctx.globalAlpha = S.rim; ctx.fillStyle = CREAM; ctx.fill(s.path); ctx.restore(); }
  function sky(ctx, S) {
    const g = ctx.createLinearGradient(0, 0, 0, SEA); [[0, '#232657'], [0.38, '#4d3f82'], [0.70, '#a4608f'], [0.90, '#e08a86'], [1, '#f6b183']].forEach(([k, c]) => g.addColorStop(k, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, SEA + 1);
    for (let k = 0; k < 70; k++) { const x = U.hash(k, 1) * W, y = U.hash(k, 2) ** 1.6 * 190, r = 0.5 + U.hash(k, 3) * 0.9; ctx.globalAlpha = (0.35 + 0.45 * Math.sin(S.t * (0.6 + U.hash(k, 4)) + k) ** 2) * (1 - y / 230); U.circle(ctx, x, y, r, '#fff6df'); } ctx.globalAlpha = 1;
    const glow = ctx.createRadialGradient(MOON.x, MOON.y, MOON.r * 0.9, MOON.x, MOON.y, MOON.r * 3.6); glow.addColorStop(0, '#ffe3b088'); glow.addColorStop(0.35, '#ffb99a30'); glow.addColorStop(1, '#ffb99a00'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, SEA);
    const m = ctx.createRadialGradient(MOON.x - 20, MOON.y - 22, 10, MOON.x, MOON.y, MOON.r); m.addColorStop(0, '#fff9e2'); m.addColorStop(0.7, '#ffeebf'); m.addColorStop(1, '#f8d79c'); U.circle(ctx, MOON.x, MOON.y, MOON.r, m);
    ctx.save(); ctx.beginPath(); ctx.arc(MOON.x, MOON.y, MOON.r, 0, 7); ctx.clip(); for (const [x, y, a, b, d] of [[-24, -22, 22, 17, 0.4], [8, -34, 14, 9, 0.1], [24, -6, 16, 20, -0.4], [-32, 14, 13, 16, 0.5], [2, 22, 19, 11, 0.2], [34, 30, 9, 7, 0], [-6, -4, 7, 6, 0], [-16, 42, 10, 6, 0.3]]) { ctx.fillStyle = '#e2b98238'; ctx.fill(path(oval(MOON.x + x, MOON.y + y, a, b, 24, d))); ctx.fillStyle = '#fff6d830'; ctx.fill(path(oval(MOON.x + x + 2, MOON.y + y + 2, a * 0.8, b * 0.8, 24, d))); } ctx.restore();
    // long thin clouds
    for (const [x, y, w, h, a] of [[470, 118, 150, 7, 0.5], [560, 134, 120, 6, 0.4], [70, 196, 130, 7, 0.5], [600, 190, 160, 8, 0.45], [420, 214, 120, 6, 0.4]]) { const q = ((x + S.t * 1.6 * (h / 7) + 160) % (W + 320)) - 160; ctx.globalAlpha = a; ctx.fillStyle = y < 150 ? '#8a5f9c' : '#f2a08f'; ctx.beginPath(); for (let k = 0; k <= 12; k++) { const u = k / 12; ctx.lineTo(q - w / 2 + u * w, y - h * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(k * 1.9 + y))); } for (let k = 12; k >= 0; k--) { const u = k / 12; ctx.lineTo(q - w / 2 + u * w, y + h * 0.35 * Math.sin(Math.PI * u)); } ctx.fill(); } ctx.globalAlpha = 1;
  }
  function sea(ctx, S) {
    const g = ctx.createLinearGradient(0, SEA, 0, H); [[0, '#d98588'], [0.10, '#9d5f8e'], [0.40, '#4b417e'], [1, '#232650']].forEach(([k, c]) => g.addColorStop(k, c)); ctx.fillStyle = g; ctx.fillRect(0, SEA, W, H - SEA);
    ctx.lineCap = 'round';
    for (let k = 0; k < 210; k++) { const u = U.hash(k, 5) ** 1.7, y = SEA + 2 + u * (H - SEA), far = 1 - u, sway = Math.sin(S.t * (0.7 + U.hash(k, 6)) + k * 1.7), lane = k % 3 === 0, spread = lane ? 900 : 30 + 130 * u, x = (lane ? U.hash(k, 7) * W : MOON.x + (U.hash(k, 7) + U.hash(k, 8) - 1) * spread) - S.cam[0] * 60 * u * (lane ? 1 : 0.4) + sway * 5 * u, l = (3 + 22 * u) * (0.5 + 0.5 * U.hash(k, 9)); ctx.globalAlpha = clamp((0.35 + 0.65 * sway) * (lane ? 0.35 : 0.9) * (0.6 + 0.4 * far), 0, 1); ctx.strokeStyle = lane ? '#e79a94' : '#ffe6b4'; ctx.lineWidth = 0.7 + 2.1 * u; ctx.beginPath(); ctx.moveTo(x - l, y); ctx.lineTo(x + l, y); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  }
  function world(ctx, S) {
    const go = (p, fn) => { const at = on(S, p); ctx.save(); ctx.translate(...at); fn(at); ctx.restore(); };
    sky(ctx, S);
    AT.hills.forEach((p, k) => go(p, () => piece(ctx, HILLS[k], tone(S, k ? '#4d4a80' : '#6a5a90', k ? 0.72 : 0.86, 0.3))));
    sea(ctx, S);
    go(AT.tower, (at) => {
      const far = 0.55; piece(ctx, TOWER.land, tone(S, '#3d4a62', far, 0.4)); piece(ctx, TOWER.body, tone(S, '#f0e2d2', far, 0.75)); ctx.save(); ctx.clip(TOWER.body.path); ctx.fillStyle = tone(S, '#c4504a', far, 0.75); for (const y of [-52, -26]) ctx.fillRect(-20, y, 40, 13); ctx.restore();
      piece(ctx, TOWER.deck, tone(S, '#39405e', far)); piece(ctx, TOWER.room, mix('#ffdc8a', MIST, S.haze * 0.2)); piece(ctx, TOWER.roof, tone(S, '#a8413f', far, 0.7)); rim(ctx, S, TOWER.body, at, 1.2);
    });
    go(AT.boat, () => {
      const far = 0.40, wave = Math.sin(S.t * 1.1) * 0.7; ctx.translate(0, wave); piece(ctx, BOAT.mast, tone(S, '#6d5648', far)); ctx.strokeStyle = tone(S, '#6d5648', far); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-38, -5); ctx.lineTo(0, -150); ctx.lineTo(42, -10); ctx.stroke(); piece(ctx, BOAT.sail, tone(S, '#efe0cf', far, 0.7)); piece(ctx, BOAT.hull, tone(S, '#b2483f', far, 0.65)); ctx.fillStyle = tone(S, '#f2e4d0', far, 0.7); ctx.fillRect(-34, -3, 66, 2);
      ctx.fillStyle = tone(S, '#e85a48', far, 0.85); ctx.beginPath(); for (let k = 0; k <= 8; k++) ctx.lineTo(1.5 + k * 3.4, -169 + Math.sin(S.t * 5 - k * 0.8) * k * 0.3); for (let k = 8; k >= 0; k--) ctx.lineTo(1.5 + k * 3.4, -157 - k * 0.7 + Math.sin(S.t * 5 - k * 0.8) * k * 0.3); ctx.fill();
    });
    go(AT.man, (at) => {
      const far = 0.06, wood = tone(S, '#5a4650', far, 0.7); PIER.posts.forEach((p) => piece(ctx, p, tone(S, '#453848', far, 0.7))); piece(ctx, PIER.deck, wood); ctx.fillStyle = tone(S, '#2e2a40', far, 0.7); for (let x = -78; x < 260; x += 15) ctx.fillRect(x, 0, 1.2, 11); rim(ctx, S, PIER.deck, at, 1.8);
      piece(ctx, MAN.legs, tone(S, '#2c3048', far, 0.7)); piece(ctx, MAN.coat, tone(S, '#31497c', far, 0.8)); piece(ctx, MAN.head, tone(S, '#d99a78', far, 0.8)); piece(ctx, MAN.beard, tone(S, '#e9e2dc', far, 0.7)); piece(ctx, MAN.cap, tone(S, '#26386a', far, 0.8)); piece(ctx, MAN.arm, tone(S, '#3a5590', far, 0.8)); piece(ctx, MAN.pipe, tone(S, '#6b4232', far, 0.8)); ctx.fillStyle = tone(S, '#efc060', far, 0.8); for (const y of [-70, -56, -42]) ctx.fillRect(-3, y, 2.4, 2.4);
      for (const s of [MAN.coat, MAN.cap, MAN.head]) rim(ctx, S, s, [at[0], at[1] - 70], 2.2); for (let k = 0; k < 3; k++) { const v = (S.t * 0.35 + k / 3) % 1; ctx.globalAlpha = 0.35 * (1 - v); U.circle(ctx, 24 + v * 16 + Math.sin(v * 7 + k) * 2, -90 - v * 30, 2 + v * 6, '#f3dcd0'); } ctx.globalAlpha = 1;
    });
    go(AT.gull, (at) => { const far = 0; GULL.wings.forEach((w) => { piece(ctx, w, tone(S, '#e9e6ee', far, 0.78)); rim(ctx, S, w, at, 1.8); }); GULL.tips.forEach((w) => piece(ctx, w, tone(S, '#30324e', far))); piece(ctx, GULL.legs, tone(S, '#e8a03c', far, 0.85)); piece(ctx, GULL.body, tone(S, '#fbf8f6', far, 0.8)); piece(ctx, GULL.head, tone(S, '#ffffff', far, 0.8)); rim(ctx, S, GULL.body, at, 1.6); ctx.fillStyle = tone(S, '#f0a838', far, 0.9); ctx.beginPath(); ctx.moveTo(-5, -20); ctx.lineTo(-12, -17.5); ctx.lineTo(-4.4, -17); ctx.fill(); U.circle(ctx, -2, -22, 1, '#14162c'); });
    go(AT.seal, (at) => {
      const bob = 0; ROCK.forEach((r, k) => piece(ctx, r, tone(S, ['#4a4766', '#565276', '#3b395a'][k], 0, 0.7))); rim(ctx, S, ROCK[0], [at[0] + 260, at[1] + 160], 3);
      piece(ctx, SEAL.back, tone(S, '#4a566e', 0, 0.8)); const g = ctx.createLinearGradient(0, 40, 0, 128); g.addColorStop(0, tone(S, '#8d9bb0', 0, 0.85)); g.addColorStop(1, tone(S, '#56637e', 0, 0.8)); piece(ctx, SEAL.body, g); ctx.save(); ctx.clip(SEAL.body.path); piece(ctx, SEAL.belly, tone(S, '#c2c6cd', 0, 0.75)); ctx.fillStyle = tone(S, '#4d5870', 0, 0.8); SEAL.spots.forEach(([x, y, a, b]) => ctx.fill(path(oval(x, y, a, b, 14, -0.3)))); ctx.restore();
      rim(ctx, S, SEAL.body, at, 3.4); piece(ctx, SEAL.flipper, tone(S, '#64718a', 0, 0.85)); rim(ctx, S, SEAL.flipper, at, 2);
      ctx.fillStyle = '#0d1024'; ctx.fill(path(oval(1.5, 3.5, 4.2, 3.4, 14, 0.6))); U.circle(ctx, -8, 17, 3.6, '#0d1024'); U.circle(ctx, -7, 15.8, 1.1, '#fff3d4'); ctx.strokeStyle = '#ffeccb90'; ctx.lineWidth = 0.8; ctx.beginPath(); for (const [x, y] of [[20, 6], [22, 12], [20, 18]]) { ctx.moveTo(5, 11 + bob); ctx.quadraticCurveTo(13, 9 + bob, x, y); } ctx.stroke(); ctx.strokeStyle = '#0d102480'; ctx.beginPath(); ctx.moveTo(5, 14); ctx.quadraticCurveTo(-1, 18, -4, 22); ctx.stroke();
    });
    const v = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.5, W / 2, H * 0.5, W * 0.66); v.addColorStop(0, '#12103000'); v.addColorStop(1, '#12103088'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- play
  const pill = (ctx, label, x, y, color, { align = 'left', dot = true, size = 13 } = {}) => {
    ctx.font = U.font(size, 600); const w = ctx.measureText(label).width + (dot ? 34 : 20), h = size + 12, left = align === 'right' ? x - w : align === 'center' ? clamp(x - w / 2, 6, W - w - 6) : x;
    ctx.beginPath(); ctx.roundRect(left, y, w, h, h / 2); ctx.fillStyle = '#101112d9'; ctx.fill(); if (dot) U.circle(ctx, left + 13, y + h / 2, 3.6, color); ctx.fillStyle = dot ? C.ink : color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, left + (dot ? 23 : 10), y + h / 2 + 1); ctx.textBaseline = 'alphabetic'; return w;
  };
  const SHUTTER = [W - 44, H - 44, 30], LIMIT = [[-1.1, 1.1], [-0.45, 0.95]];
  // The page's own tour: where the camera goes, how long it takes, and what happens there.
  const TOUR = [{ to: SPOT, go: 0.1, stay: 3.6 }, { to: [-0.7, 0.42], go: 2.4, stay: 0.9 }, { shot: true, stay: 3.0 }, { to: SPOT, go: 1.8, stay: 1.6 }, { haze: 1, stay: 2.4 }, { rim: 1, stay: 3.6 }, { haze: 0, rim: 0, stay: 0.8 }];
  function init() { const S = { t: 0, cam: [...SPOT], goal: [...SPOT], haze: 0, rim: 0, color: 1, shots: [], leg: 0, clock: 0, from: [...SPOT], mine: false, last: -99, hand: null, wait: 0, set: null }; measure(S); return S; }
  function shoot(S) { S.wait = 1; }
  function update(S, dt, P, I) {
    S.t += dt; S.clock += dt; const m = I.mouse; GULL = gull(0.4 + 0.16 * Math.sin(S.t * 2.2));
    if (!I.auto) { if (!S.mine) { S.mine = true; S.shots = []; S.set = null; S.goal = [...SPOT]; } S.last = S.t; } else if (S.mine && S.t - S.last > 18) { S.mine = false; S.leg = 0; S.clock = 0; S.from = [...S.cam]; }
    if (S.mine) {
      S.hand = null; const [bx, by, br] = SHUTTER;
      if (m.clicked) { if (Math.hypot(m.x - bx, m.y - by) < br + 8) shoot(S); else S.grab = { m: [m.x, m.y], at: [...S.goal] }; } if (!m.down) S.grab = null; if (S.grab) S.goal = [S.grab.at[0] - (m.x - S.grab.m[0]) / 130, S.grab.at[1] + (m.y - S.grab.m[1]) / 130];
      const v = 0.6 * dt; for (const [key, k, d] of [['ArrowLeft', 0, -v], ['ArrowRight', 0, v], ['ArrowUp', 1, v], ['ArrowDown', 1, -v]]) if (I.keys.has(key)) S.goal[k] += d; if (I.pressed.has('Space')) shoot(S);
    } else {
      const leg = TOUR[S.leg]; if (S.clock <= dt * 1.5) { S.from = [...S.goal]; if (leg.shot) shoot(S); if ('haze' in leg || 'rim' in leg) S.set = { ...(S.set || { haze: 0, rim: 0 }), ...leg }; }
      if (leg.to) { const u = soft(S.clock / leg.go), hx = 400, hy = 330; S.goal = leg.to.map((v, k) => lerp(S.from[k], v, u)); S.hand = leg.go > 1 && S.clock < leg.go + 0.4 ? [hx - (S.goal[0] + 0.35) * 110, hy + (S.goal[1] - 0.2) * 130] : null; } else S.hand = null;
      if (S.clock > (leg.go || 0) + leg.stay) { S.clock = 0; S.leg = (S.leg + 1) % TOUR.length; }
    }
    S.goal = S.goal.map((v, k) => clamp(v, ...LIMIT[k])); S.cam = S.cam.map((v, k) => ease(v, S.goal[k], S.mine ? 14 : 20, dt));
    const set = S.mine ? null : S.set; S.haze = ease(S.haze, set ? Math.max(set.haze, P.haze) : P.haze, 4, dt); S.rim = ease(S.rim, set?.rim || P.rim ? 1 : 0, 5, dt); S.color = ease(S.color, P.color ? 1 : 0, 5, dt); measure(S); S.flash = Math.max(0, (S.flash || 0) - dt * 3.5);
  }
  function photo(ctx, S) { // keeps the picture without the notes on it
    const a = ctx.getTransform(), c = document.createElement('canvas'); c.width = 300; c.height = Math.round((300 * H) / W); c.getContext('2d').drawImage(ctx.canvas, 0, 0, W * a.a, H * a.d, 0, 0, c.width, c.height); S.shots.push({ c, n: S.kisses, t: S.t, turn: (U.hash(S.shots.length, 3) - 0.5) * 0.14 }); if (S.shots.length > 3) S.shots.shift(); S.flash = 1;
  }
  function draw(ctx, S, P, w, h, I) {
    world(ctx, S); if (S.wait) { S.wait = 0; photo(ctx, S); }
    for (const l of S.list) {
      const [x, y] = l.at, age = S.t - l.t;
      if (l.touch) { const k = 1 + 0.12 * Math.sin(S.t * 5); ctx.lineWidth = 2.5; if (l.flat) { ctx.strokeStyle = C.bad; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(x - 60, y); ctx.lineTo(x + 66, y); ctx.stroke(); ctx.setLineDash([]); } else U.circle(ctx, x, y, 13 * k, null, C.bad); const [px, py, align] = { moon: [x - 20, y - 20, 'right'], mast: [x + 17, y - 26, 'left'], gull: [x, y - 88, 'center'], pier: [x - 4, y + 26, 'center'], frame: [x + 18, y - 12, 'left'] }[l.key]; pill(ctx, l.far, px, py, C.bad, { align, dot: false }); }
      else if (age < 1.8 && S.t > 1 && l.gap < 90 && l.gap > -60 && l.key !== 'frame') { ctx.globalAlpha = soft((1.8 - age) * 2); pill(ctx, l.gap < 0 ? `overlaps by ${Math.round(-l.gap)} px` : `${Math.round(l.gap)} px of room`, x + 14, l.flat ? y + 40 : y - 12, C.good, { dot: false }); ctx.globalAlpha = 1; }
    }
    const n = S.kisses; pill(ctx, n ? `${n} ${n === 1 ? 'pair touches' : 'pairs touch'}` : 'Nothing touches', 12, 12, n ? C.bad : C.good, { size: 15 });
    // photographs
    S.shots.forEach((s, k) => { const age = soft((S.t - s.t) * 2.6), i = S.shots.length - 1 - k, pw = 104, ph = pw * (H / W), x = lerp(W / 2, W - 66 - i * 118, age), y = lerp(H / 2, 54, age), z = lerp(3, 1, age); ctx.save(); ctx.translate(x, y); ctx.rotate(s.turn * age); ctx.scale(z, z); ctx.shadowColor = '#00000080'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; ctx.fillStyle = '#f7f1e4'; ctx.fillRect(-pw / 2 - 5, -ph / 2 - 5, pw + 10, ph + 22); ctx.shadowColor = 'transparent'; ctx.drawImage(s.c, -pw / 2, -ph / 2, pw, ph); U.text(ctx, s.n ? `${s.n} touching` : 'clean', 0, ph / 2 + 12.5, s.n ? '#a8324e' : '#1f7a4c', 11, 'center'); ctx.restore(); });
    { const [x, y, r] = SHUTTER, hot = I?.mouse?.inside && Math.hypot(I.mouse.x - x, I.mouse.y - y) < r; U.circle(ctx, x, y, r, '#101112b0'); ctx.lineWidth = 3; U.circle(ctx, x, y, r - 5, null, C.ink); U.circle(ctx, x, y, (r - 10) * (1 - 0.18 * S.flash), n ? (hot ? '#ffffff' : C.ink) : C.good); }
    if (S.flash > 0.01) { ctx.strokeStyle = `rgba(255,255,255,${0.7 * S.flash})`; ctx.lineWidth = 10; ctx.strokeRect(0, 0, W, H); }
    if (S.hand) U.pointer(ctx, ...S.hand);
    U.captions = [{ color: n ? C.bad : C.good, caption: n ? 'Where two outlines only touch, near and far look like one thing. Move until there is a real gap or a real overlap.' : 'Every pair now has a gap or an overlap, so you can tell what is in front.' }];
  }

  define('tangents-and-depth-clarity', {
    h: H, fidelity: 'playable', play: { controls: 'drag to move the camera', tap: 'Tap' },
    params: [{ k: 'haze', label: 'Haze over distance', min: 0, max: 1, step: 0.05, v: 0 }, { k: 'rim', label: 'Light on the edges', type: 'bool', v: false }, { k: 'color', label: 'Colors', type: 'bool', v: true }],
    hint: 'You stand on the one spot where the moon rests on the nose of a seal, a mast grows out of a cap, a gull stands on a lighthouse and the pier runs into the horizon. Drag a little and watch them come apart. Then look for a view where nothing touches and take a picture with the round button. On the way you will meet new tangents, one of them with the edge of the frame. In a game the camera never holds still, so go back to the first spot and add haze and light on the edges: the shapes still touch, but now you can tell near from far.',
    modelNote: 'The shapes are flat, but each has its own distance, and the page measures the gap between their outlines in pixels. A pair counts as touching below 6 pixels, which is our choice. The moon is about 384,000 km away. The other distances are made up.',
    init, update, draw,
  });
})();
