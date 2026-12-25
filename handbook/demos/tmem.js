// Nintendo 64 texture memory: a small island where every picture has to fit in one box of bytes.
// Stretch the box and the whole world gets sharper. The real console never could.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const TAU = Math.PI * 2;
  const SW = 320, SH = 240, VIEW = 480, H = 604, MASTER = 256;
  const KB = [1, 2, 4, 8, 16, 32], REAL = 2, SIDE = (kb) => 88 * Math.sqrt(kb / 4), CORNER = { x: 630, y: H - 10 };
  const FORMATS = { '16 bits per texel': { bits: 16 }, '4 bits and a palette of 16': { bits: 4, colors: 16 }, '8 bits and a palette of 256': { bits: 8, colors: 256 }, '32 bits per texel': { bits: 32 } };
  const FILTERS = ['Three texels, like the console', 'Four texels', 'One texel'];
  const ORDERS = ['Grouped by texture', 'From near to far'];
  const wrap = (v, n) => ((v % n) + n) % n;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const ramp = (stops, t) => { const k = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)); return mix(stops[i], stops[i + 1], k - i); };
  const surface = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const count = (n) => Math.round(n).toLocaleString('en-US');

  // ---------------------------------------------------------------- the pictures as an artist drew them, 256 texels on a side
  // noise that meets itself at the edges
  const tiled = (u, v, n, s) => {
    const x = wrap(u, 1) * n, y = wrap(v, 1) * n, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p, q) => U.hash(wrap(i + p, n), wrap(j + q, n), s);
    return lerp(lerp(at(0, 0), at(1, 0), a), lerp(at(0, 1), at(1, 1), a), b);
  };
  const cloudy = (u, v, n, s) => tiled(u, v, n, s) * 0.5 + tiled(u, v, n * 2, s + 1) * 0.3 + tiled(u, v, n * 4, s + 2) * 0.2;
  const cells = (u, v, n, s) => {
    const x = wrap(u, 1) * n, y = wrap(v, 1) * n; let best = 9, next = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = Math.floor(x) + i, q = Math.floor(y) + j, a = wrap(p, n), b = wrap(q, n), d = Math.hypot(p + 0.15 + 0.7 * U.hash(a, b, s) - x, q + 0.15 + 0.7 * U.hash(a, b, s + 1) - y); if (d < best) { next = best; best = d; id = U.hash(a, b, s + 2); } else if (d < next) next = d; }
    return { best, gap: next - best, id };
  };
  const PAL = Object.fromEntries(Object.entries({ grass: ['#1f6a3a', '#3c9a3f', '#74c544', '#c2e765'], stone: ['#5d5876', '#8b87a3', '#b9b4c6', '#e4deda'], roof: ['#7a1f3c', '#c23a43', '#ef6a4a', '#ffa868'], wood: ['#5a3322', '#8c5631', '#b97f45', '#deb06a'], bark: ['#46291f', '#74472e', '#9f6b42'], leaf: ['#125246', '#1f7a4c', '#46a84b', '#a4d95a'], rock: ['#4a3b57', '#7c5f70', '#ab8780', '#d9b896'], sand: ['#a8794a', '#d3a562', '#f0cf8a', '#fff0bd'], water: ['#1b62b8', '#2f8fd8', '#63c3ee', '#f2ffff'] }).map(([k, v]) => [k, v.map(rgb)]));
  const PAINT = {
    Grass: (u, v) => { let t = 0.42 + (cloudy(u, v, 4, 1) - 0.5) * 0.7; const c = cells(u, v, 14, 4), lean = c.best * 1.7; t += (0.5 - lean) * 0.55 + (c.id - 0.5) * 0.25; const f = cells(u + 0.31, v + 0.17, 5, 9); if (f.best < 0.085 && f.id > 0.45) return f.best < 0.035 ? rgb('#ffd24a') : [1, 1, 1]; return ramp(PAL.grass, t); },
    Path: (u, v) => { const c = cells(u, v, 6, 20); if (c.gap < 0.11) return ramp(PAL.grass, 0.18 + cloudy(u, v, 8, 23) * 0.3); return ramp(PAL.sand, 0.32 + c.id * 0.34 + (c.gap < 0.2 ? -0.16 : 0.1) + (cloudy(u, v, 16, 24) - 0.5) * 0.3 - c.best * 0.25); },
    Wall: (u, v) => { const row = Math.floor(v * 8), x = wrap(u * 4 + (row & 1) * 0.5, 4), id = U.hash(Math.floor(x), row, 30), fx = wrap(x, 1), fy = wrap(v * 8, 1), edge = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy); if (edge < 0.075) return ramp(PAL.stone, 0.05); const moss = cloudy(u, v, 6, 31) - 0.62; if (moss > 0) return ramp(PAL.leaf, 0.35 + moss * 3); return ramp(PAL.stone, 0.42 + id * 0.26 + (fy < 0.2 ? 0.2 : fy > 0.82 ? -0.22 : 0) + (cloudy(u, v, 12, 32) - 0.5) * 0.3); },
    Roof: (u, v) => { const row = Math.floor(v * 8), x = wrap(u * 8 + (row & 1) * 0.5, 8), fx = wrap(x, 1) - 0.5, fy = wrap(v * 8, 1), curve = Math.sqrt(Math.max(0, 0.27 - fx * fx)) + 0.48, id = U.hash(Math.floor(x), row, 40); return fy > curve ? ramp(PAL.roof, 0.02) : ramp(PAL.roof, 0.3 + fy * 0.5 + id * 0.2 + (Math.abs(fx) < 0.06 ? 0.12 : 0)); },
    Wood: (u, v) => { const p = Math.floor(u * 4), f = wrap(u * 4, 1), knot = Math.hypot((f - 0.5) * 0.6, wrap(v + U.hash(p, 1, 50), 1) - 0.5), grain = Math.sin((f * 5 + tiled(u, v, 4, 51) * 6 + (knot < 0.2 ? knot * 40 : 0)) * 3); if (f < 0.05 || f > 0.96) return ramp(PAL.wood, 0.02); if ((v < 0.09 || v > 0.91)) { const n = Math.hypot((f - 0.5) * 0.25, wrap(v + 0.5, 1) - 0.5); if (n < 0.022) return [0.2, 0.18, 0.24]; } return ramp(PAL.wood, 0.52 + U.hash(p, 2, 52) * 0.2 + grain * 0.14 + (f < 0.12 ? 0.16 : 0)); },
    Bark: (u, v) => ramp(PAL.bark, 0.5 + Math.sin((u * 7 + tiled(u, v, 5, 60) * 1.1) * TAU) * 0.42 + (cloudy(u, v, 12, 61) - 0.5) * 0.5),
    Leaves: (u, v) => { const c = cells(u, v, 9, 70); return ramp(PAL.leaf, 0.72 - c.best * 0.9 + (c.id - 0.5) * 0.5 + (c.gap < 0.08 ? -0.35 : 0)); },
    Rock: (u, v) => { const c = cells(u, v * 0.999, 5, 80); return ramp(PAL.rock, 0.48 + (c.id - 0.5) * 0.4 + (c.gap < 0.07 ? -0.4 : c.gap < 0.16 ? 0.18 : 0) + (cloudy(u, v, 10, 83) - 0.5) * 0.4); },
    Water: (u, v) => { const c = cells(u, v, 6, 90), t = cloudy(u, v, 4, 93); return ramp(PAL.water, 0.25 + t * 0.35 + (c.gap < 0.06 ? 0.55 : c.gap < 0.12 ? 0.18 : 0)); },
  };
  // the pictures with drawing in them come from a canvas
  const drawn = {
    Notice(g) {
      g.fillStyle = '#f7ecc8'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8c5631'; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242); g.fillStyle = '#c23a43'; g.beginPath(); g.arc(128, 25, 9, 0, TAU); g.fill();
      g.fillStyle = '#3a2440'; g.textAlign = 'center';
      g.font = '700 25px "Host Grotesk Variable", sans-serif'; ['Small print:', 'whoever reads this', 'owes the king', 'one large fly,', 'payable at the', 'castle gate.'].forEach((line, i) => g.fillText(line, 128, 72 + i * 31));
    },
    Portrait(g) { // the king of the island
      const sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#5b2a86'); sky.addColorStop(1, '#e0568a'); g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#ffd56a'; for (let i = 0; i < 16; i++) { g.save(); g.translate(128, 140); g.rotate((i / 16) * TAU); g.globalAlpha = 0.3; g.beginPath(); g.moveTo(-12, 0); g.lineTo(-30, -220); g.lineTo(30, -220); g.lineTo(12, 0); g.fill(); g.restore(); }
      const oval = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); };
      oval(128, 262, 84, 60, '#c23a43'); oval(128, 232, 30, 14, '#fff4d8'); oval(128, 168, 78, 56, '#2f9a4a'); oval(128, 186, 62, 34, '#bfe67a');
      for (const s of [-1, 1]) { oval(128 + s * 44, 118, 30, 30, '#2f9a4a'); oval(128 + s * 44, 116, 21, 21, '#ffffff'); oval(128 + s * 40, 118, 10, 13, '#1b1430'); oval(128 + s * 44, 111, 4, 4, '#ffffff'); }
      g.strokeStyle = '#1f5c3a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(128, 150, 44, 0.45, Math.PI - 0.45); g.stroke();
      g.fillStyle = '#ffc93c'; g.beginPath(); g.moveTo(84, 92); g.lineTo(78, 36); g.lineTo(106, 62); g.lineTo(128, 26); g.lineTo(150, 62); g.lineTo(178, 36); g.lineTo(172, 92); g.fill(); oval(128, 72, 8, 8, '#e0455a'); oval(100, 78, 6, 6, '#3f8ee8'); oval(156, 78, 6, 6, '#3f8ee8');
      g.strokeStyle = '#ffc93c'; g.lineWidth = 16; g.strokeRect(8, 8, 240, 240); g.strokeStyle = '#a85a10'; g.lineWidth = 3; g.strokeRect(17, 17, 222, 222);
    },
    Window(g) {
      g.fillStyle = '#4d4866'; g.fillRect(0, 0, 256, 256); const tints = ['#ffd24a', '#ff8a4a', '#ff5a7a', '#6fd0ff', '#7ae08a'];
      g.save(); g.beginPath(); g.moveTo(40, 240); g.lineTo(40, 120); g.arc(128, 120, 88, Math.PI, 0); g.lineTo(216, 240); g.clip();
      for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) { g.fillStyle = tints[Math.floor(U.hash(i, j, 5) * 5)]; g.fillRect(40 + i * 30, 30 + j * 30, 27, 27); } g.fillStyle = '#fff4c0'; g.beginPath(); g.arc(128, 120, 34, 0, TAU); g.fill(); g.restore();
      g.strokeStyle = '#d8d0dc'; g.lineWidth = 14; g.beginPath(); g.moveTo(40, 244); g.lineTo(40, 120); g.arc(128, 120, 88, Math.PI, 0); g.lineTo(216, 244); g.closePath(); g.stroke(); g.fillStyle = '#4d4866'; g.fillRect(122, 34, 12, 206);
    },
    Cloud(g) { g.clearRect(0, 0, 256, 256); for (const [x, y, r, c] of [[70, 160, 46, '#d8d4f4'], [190, 160, 44, '#d8d4f4'], [128, 150, 66, '#d8d4f4'], [72, 146, 42, '#ffffff'], [186, 148, 38, '#ffffff'], [124, 128, 62, '#ffffff'], [150, 150, 40, '#ffffff']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } },
  };
  const masters = {};
  function paintMasters() {
    if (masters.Grass) return;
    for (const [name, f] of Object.entries(PAINT)) { const d = new Uint8ClampedArray(MASTER * MASTER * 4); for (let y = 0; y < MASTER; y++) for (let x = 0; x < MASTER; x++) { const c = f((x + 0.5) / MASTER, (y + 0.5) / MASTER), i = (y * MASTER + x) * 4; d[i] = c[0] * 255; d[i + 1] = c[1] * 255; d[i + 2] = c[2] * 255; d[i + 3] = 255; } masters[name] = d; }
    for (const [name, f] of Object.entries(drawn)) { const g = surface(MASTER, MASTER).getContext('2d', { willReadFrequently: true }); f(g); masters[name] = g.getImageData(0, 0, MASTER, MASTER).data; }
  }

  // ---------------------------------------------------------------- packing: the largest picture that fits, in the chosen format
  function shape(bytes, { bits, colors }, mips) {
    const room = ((colors ? bytes / 2 : bytes) * 8) / bits; let best = [1, 1];
    for (let h = 1; h <= MASTER; h *= 2) for (const w of [h, h * 2]) { if (w > MASTER) continue; let all = 0; for (let a = w, b = h; ; a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) { all += a * b; if (!mips || Math.min(a, b) <= 1) break; } if (all <= room && w * h > best[0] * best[1]) best = [w, h]; }
    return best;
  }
  const small = {};
  function shrink(name, w, h) {
    const key = `${name} ${w} ${h}`; if (small[key]) return small[key];
    const src = masters[name], out = small[key] = new Float32Array(w * h * 4), kx = MASTER / w, ky = MASTER / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = y * ky; j < (y + 1) * ky; j++) for (let i = x * kx; i < (x + 1) * kx; i++) { const p = (j * MASTER + i) * 4, k = src[p + 3]; r += src[p] * k; g += src[p + 1] * k; b += src[p + 2] * k; a += k; } const o = (y * w + x) * 4; if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; } out[o + 3] = a / (kx * ky); }
    return out;
  }
  // a palette by cutting the widest group of colors in two, again and again
  function palette(data, n) {
    const all = []; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) all.push([data[i], data[i + 1], data[i + 2]]);
    const span = (box) => { let best = [0, 0]; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } if (hi - lo > best[0]) best = [hi - lo, c]; } return best; };
    const boxes = [{ p: all, s: span(all) }];
    while (boxes.length < n) { let at = -1, most = 0; boxes.forEach((b, i) => { const v = b.s[0] * Math.sqrt(b.p.length); if (b.p.length > 1 && v > most) { most = v; at = i; } }); if (at < 0) break; const { p, s } = boxes[at]; p.sort((a, b) => a[s[1]] - b[s[1]]); const half = p.length >> 1, l = p.slice(0, half), r = p.slice(half); boxes.splice(at, 1, { p: l, s: span(l) }, { p: r, s: span(r) }); }
    return boxes.map(({ p }) => [0, 1, 2].map((c) => p.reduce((a, q) => a + q[c], 0) / p.length));
  }
  function pack(name, bytes, format, mips) {
    const [w, h] = shape(bytes, format, mips), levels = []; let colors = null, used = 0; const nearest = new Int16Array(32768).fill(-1);
    for (let a = w, b = h; ; a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) {
      const f = shrink(name, a, b), out = new Uint8Array(a * b * 4); if (format.colors && !colors) colors = palette(f, format.colors);
      for (let i = 0; i < out.length; i += 4) {
        let c = [f[i], f[i + 1], f[i + 2]];
        if (colors?.length) { const key = ((c[0] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[2] >> 3); if (nearest[key] < 0) { let best = 1e9; colors.forEach((q, k) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (d < best) { best = d; nearest[key] = k; } }); } c = colors[nearest[key]]; }
        if (format.bits !== 32) c = c.map((v) => { const five = Math.min(31, Math.round(v / 8.226)); return (five << 3) | (five >> 2); });
        out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = format.bits === 32 ? f[i + 3] : f[i + 3] > 127 ? 255 : 0;
      }
      levels.push({ data: out, width: a, height: b }); used += (a * b * format.bits) / 8; if (!mips || Math.min(a, b) <= 1) break;
    }
    return { name, w, h, levels, colors, used };
  }

  // ---------------------------------------------------------------- the island: loose triangles with light already painted on their corners
  const SUN = [0.52, 0.72, 0.46], HAZE = rgb('#ffd9c4');
  class Mesh {
    constructor(texture, o = {}) { this.texture = texture; this.position = []; this.uv = []; this.color = []; Object.assign(this, o); }
    tri(p, uv, c) { for (let i = 0; i < 3; i++) { this.position.push(...p[i]); this.uv.push(...uv[i]); this.color.push(...c[i]); } }
    quad(p, uv, c) { this.tri([p[0], p[1], p[2]], [uv[0], uv[1], uv[2]], [c[0], c[1], c[2]]); this.tri([p[0], p[2], p[3]], [uv[0], uv[2], uv[3]], [c[0], c[2], c[3]]); }
  }
  const light = (n, tint = [1, 1, 1], shade = 1) => { const l = Math.hypot(...n) || 1, d = Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / l), up = 0.5 + (0.5 * n[1]) / l; return [0, 1, 2].map((i) => tint[i] * shade * ([0.4, 0.42, 0.62][i] * (0.55 + 0.45 * up) + [0.78, 0.68, 0.46][i] * d)); };
  const cross = (a, b, c) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
  function plate(m, p, su, sv, { tint, dark = 1, at = [0, 0] } = {}) { const n = cross(p[0], p[1], p[2]), c = light(n, tint), low = c.map((v) => v * dark); m.quad(p, [[at[0], at[1] + sv], [at[0] + su, at[1] + sv], [at[0] + su, at[1]], [at[0], at[1]]], [low, low, c, c]); }
  function box(m, x, y, z, w, h, d, k = 0.5, o = {}) {
    const l = x - w / 2, r = x + w / 2, t = y + h, n = z + d / 2, f = z - d / 2, dark = o.dark ?? 0.8, q = { ...o, dark };
    plate(m, [[l, y, n], [r, y, n], [r, t, n], [l, t, n]], w * k, h * k, q); plate(m, [[r, y, n], [r, y, f], [r, t, f], [r, t, n]], d * k, h * k, q); plate(m, [[r, y, f], [l, y, f], [l, t, f], [r, t, f]], w * k, h * k, q); plate(m, [[l, y, f], [l, y, n], [l, t, n], [l, t, f]], d * k, h * k, q); plate(m, [[l, t, n], [r, t, n], [r, t, f], [l, t, f]], w * k, d * k, { ...o, dark: 1 });
  }
  // a surface turned around an axis: rows of [radius, height]
  function lathe(m, x, y, z, rows, sides, su, { tint, bump = 0, seed = 0, lean = 0 } = {}) {
    const at = (i, j) => { const a = (j / sides) * TAU, [r, h] = rows[i], k = r * (1 + bump * (U.hash(wrap(j, sides), i, seed) - 0.5)); return [x + Math.cos(a) * k + lean * h, y + h, z - Math.sin(a) * k]; };
    const normal = (i, j) => { const a = (j / sides) * TAU, p = rows[Math.max(0, i - 1)], q = rows[Math.min(rows.length - 1, i + 1)], up = p[0] - q[0], out = q[1] - p[1]; return [Math.cos(a) * out, up, -Math.sin(a) * out]; };
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < sides; j++) { const v0 = rows[i][2] ?? i / (rows.length - 1), v1 = rows[i + 1][2] ?? (i + 1) / (rows.length - 1); const c = (a, b) => light(normal(a, b), tint, rows[a][3] ?? 1); m.quad([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], [[(j / sides) * su, 1 - v0], [((j + 1) / sides) * su, 1 - v0], [((j + 1) / sides) * su, 1 - v1], [(j / sides) * su, 1 - v1]], [c(i, j), c(i, j + 1), c(i + 1, j + 1), c(i + 1, j)]); }
  }
  const ball = (m, x, y, z, rx, ry, rz, tint, sides = 10, rings = 6, o = {}) => {
    const p = (i, j) => { const a = (i / rings) * Math.PI, b = (j / sides) * TAU; return [Math.sin(a) * Math.cos(b), Math.cos(a), -Math.sin(a) * Math.sin(b)]; };
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const q = [p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j)], k = q.map((n) => 1 + (o.bump || 0) * (U.hash(Math.round(n[0] * 50), Math.round(n[1] * 50 + n[2] * 90), o.seed || 0) - 0.5)); m.quad(q.map((n, a) => [x + n[0] * rx * k[a], y + n[1] * ry * k[a], z + n[2] * rz * k[a]]), [[j, i + 1], [j + 1, i + 1], [j + 1, i], [j, i]].map(([a, b]) => [(a / sides) * (o.su || 1), (b / rings) * (o.sv || 1)]), q.map((n) => light([n[0] / rx, n[1] / ry, n[2] / rz], o.two && n[1] < -0.1 && n[2] > -0.6 ? o.two : tint))); }
  };

  const RIM = 19, POND = { x: 7.4, z: 3.4, r: 4.6 };
  const height = (x, z) => { const r = Math.hypot(x, z), pond = smooth(1.15, 0.72, Math.hypot((x - POND.x) / 1.15, z - POND.z) / POND.r); return 0.5 * Math.sin(x * 0.33 + 1) * Math.cos(z * 0.3) + 1.5 * smooth(8, 15, -x) * smooth(-4, 6, z) - 1.35 * pond - 0.3 * smooth(RIM - 3, RIM, r) + (z < -7 ? smooth(-7, -9, z) * -0.2 : 0); };
  const LEVEL = -0.72, trail = (k) => [Math.sin(k * 4.2) * 2.1 * (1 - k), lerp(17.5, -10.4, k)];
  const SOLID = []; // [x, z, radius] that a frog cannot enter
  function island() {
    const list = []; SOLID.length = 0;
    const add = (texture, o) => { const m = new Mesh(texture, o); list.push(m); return m; };
    // the ground, in six slices so that each one is its own draw
    const RINGS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 17.6, RIM], N = 36;
    for (let s = 0; s < 6; s++) { const m = add('Grass'); for (let i = 0; i + 1 < RINGS.length; i++) for (let j = s * (N / 6); j < (s + 1) * (N / 6); j++) {
      const at = (r, k) => { const a = (k / N) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, height(x, z), z]; }, p = [at(RINGS[i], j + 1), at(RINGS[i], j), at(RINGS[i + 1], j), at(RINGS[i + 1], j + 1)].reverse();
      const c = p.map(([x, y, z]) => { const e = 0.4, n = [height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)], wet = smooth(LEVEL + 0.5, LEVEL - 0.1, y), near = clamp(1 - 0.5 * smooth(2.4, 0, Math.abs(z + 11)) * (Math.abs(x) < 9 ? 1 : 0), 0, 1); return mix(light(n, [1.05, 1.02, 1], near), rgb('#d8b27a'), wet * 0.55); });
      m.quad(p, p.map(([x, , z]) => [x / 2.6, z / 2.6]), c);
    } }
    const path = add('Path'); for (let i = 0; i < 44; i++) { const seg = (k) => { const [x, z] = trail(k), w = 1.25; return [[x - w, height(x - w, z) + 0.13, z], [x + w, height(x + w, z) + 0.13, z]]; }, a = seg(i / 44), b = seg((i + 1) / 44), white = [1.04, 1, 0.92]; path.quad([a[0], a[1], b[1], b[0]], [[0, i], [1, i], [1, i + 1], [0, i + 1]].map(([u, v]) => [u, v * 0.26]), Array(4).fill(light([0, 1, 0], white))); }
    for (let s = 0; s < 3; s++) { const m = add('Rock'), rows = [[RIM, 0], [RIM - 0.6, -2.6], [RIM - 5, -6.5], [RIM - 11, -11], [RIM - 17, -16]]; for (let j = s * 8; j < (s + 1) * 8; j++) for (let i = 0; i + 1 < rows.length; i++) { const at = (a, b) => { const q = (b / 24) * TAU, r = rows[a][0] * (a ? 1 + 0.2 * (U.hash(wrap(b, 24), a, 7) - 0.5) : 1), x = Math.cos(q) * r, z = Math.sin(q) * r; return [x, a ? rows[a][1] : height(x, z), z]; }, dim = (a, b) => { const q = (b / 24) * TAU; return light([Math.cos(q), a > 1 ? -0.7 : 0.1, Math.sin(q)], [1, 0.95, 1], 1 - a * 0.1); }; m.quad([at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1)], [[j + 1, i + 1], [j, i + 1], [j, i], [j + 1, i]].map(([u, v]) => [u * 1.4, v * 1.4]), [dim(i + 1, j + 1), dim(i + 1, j), dim(i, j), dim(i, j + 1)]); } }
    const water = add('Water', { flow: true, clear: 0.78 }); { const { x, z, r } = POND; for (let j = 0; j < 14; j++) { const at = (k) => [x + Math.cos((k / 14) * TAU) * r * 1.2, LEVEL, z - Math.sin((k / 14) * TAU) * r * 1.05], p = [[x, LEVEL, z], at(j), at(j + 1)]; water.tri(p, p.map((q) => [q[0] / 3.4, q[2] / 3.4]), Array(3).fill([1, 1, 1])); } }

    // the castle
    const Z = -11.6, stone = (x, y, z, w, h, d, o) => box(add('Wall'), x, y, z, w, h, d, 0.3, o);
    for (const s of [-1, 1]) {
      stone(s * 4.1, -0.6, Z, 4.6, 5.2, 1.6); for (let k = 0; k < 3; k++) stone(s * (2.6 + k * 1.55), 4.6, Z, 0.85, 0.75, 1.6);
      const tower = add('Wall'); lathe(tower, s * 7.6, -0.8, Z, [[2.25, 0, 0, 0.7], [2, 0.7, 0.1], [1.9, 7, 1.7], [2.25, 7.5, 1.85], [2.25, 8.4, 2.1]], 10, 3); lathe(add('Roof'), s * 7.6, 7.4, Z, [[2.75, -0.15, 0], [2.7, 0.1, 0.05], [1.35, 2.3, 1], [0.05, 4.6, 2]], 10, 3);
      plate(add('Window'), [[s * 7.6 - 0.62, 3.2, Z + 2.02], [s * 7.6 + 0.62, 3.2, Z + 2.02], [s * 7.6 + 0.62, 5, Z + 2.0], [s * 7.6 - 0.62, 5, Z + 2.0]], 1, 1, { tint: [1.35, 1.3, 1.2] });
      SOLID.push([s * 7.6, Z, 2.7]); for (let k = 0; k < 4; k++) SOLID.push([s * (2.5 + k * 1.2), Z, 1.35]);
    }
    stone(0, 3.5, Z, 3.8, 2.6, 1.9); for (const x of [-1.4, 0, 1.4]) stone(x, 6.1, Z, 0.8, 0.7, 1.9); SOLID.push([0, Z - 0.2, 1.4]);
    plate(add('Wood'), [[-1.9, -0.4, Z + 0.25], [1.9, -0.4, Z + 0.25], [1.9, 3.5, Z + 0.25], [-1.9, 3.5, Z + 0.25]], 2, 1, { dark: 0.8 });
    plate(add('Portrait'), [[-1.25, 3.55, Z + 1.05], [1.25, 3.55, Z + 1.05], [1.25, 6.05, Z + 1.02], [-1.25, 6.05, Z + 1.02]], 1, 1, { tint: [1.15, 1.15, 1.15] });
    const keep = add('Wall'); lathe(keep, 0, 0, Z - 4.6, [[3.4, 0], [3.2, 10.5, 2.6], [3.8, 11.2, 2.8], [3.8, 12.4, 3.1]], 12, 5); lathe(add('Roof'), 0, 12.2, Z - 4.6, [[4.4, -0.1, 0], [2.2, 3.4, 1.4], [0.05, 7, 3]], 12, 5);
    plate(add('Window'), [[-0.9, 7.4, Z - 1.28], [0.9, 7.4, Z - 1.28], [0.9, 10, Z - 1.32], [-0.9, 10, Z - 1.32]], 1, 1, { tint: [1.35, 1.3, 1.2] });

    // trees, a board, boxes and a jetty
    const tree = (x, z, s, seed) => { const y = height(x, z) - 0.1; lathe(add('Bark'), x, y, z, [[0.62 * s, 0, 0, 0.8], [0.36 * s, 0.6 * s, 0.4], [0.28 * s, 2.4 * s, 1.4]], 7, 2, { lean: 0.06 * (seed % 3 - 1) }); const m = add('Leaves'); ball(m, x, y + 3 * s, z, 1.6 * s, 1.25 * s, 1.6 * s, [1.1, 1.1, 1.05], 9, 6, { bump: 0.24, seed, su: 3, sv: 2 }); ball(m, x + 0.8 * s, y + 2.4 * s, z + 0.5 * s, 1 * s, 0.8 * s, 1 * s, [1, 1, 1], 8, 5, { bump: 0.2, seed: seed + 1, su: 2, sv: 1 }); ball(m, x - 0.2 * s, y + 4 * s, z, 1 * s, 0.85 * s, 1 * s, [1.16, 1.14, 1.05], 8, 5, { bump: 0.2, seed: seed + 2, su: 2, sv: 1 }); SOLID.push([x, z, 0.8 * s]); };
    [[-8.4, 7.6, 1.15, 1], [-11.8, 3.2, 1.35, 4], [-7.2, -3.6, 1, 7], [-13.2, -4.4, 1.2, 10], [9.6, -4.2, 1.15, 13], [13.6, -2.2, 1.35, 16], [12.2, 10, 1.1, 19], [-4.6, 13.2, 0.95, 22]].forEach((t) => tree(...t));
    const board = [-3.6, 5.4], by = height(...board); for (const s of [-1, 1]) box(add('Wood'), board[0] + s * 1.15, by - 0.3, board[1] - 0.12, 0.22, 2.9, 0.22, 0.25); const roof = add('Wood'); plate(roof, [[board[0] - 1.6, by + 2.5, board[1] + 0.5], [board[0] + 1.6, by + 2.5, board[1] + 0.5], [board[0] + 1.6, by + 3.05, board[1] - 0.1], [board[0] - 1.6, by + 3.05, board[1] - 0.1]], 1.4, 0.4); plate(roof, [[board[0] + 1.6, by + 2.5, board[1] - 0.7], [board[0] - 1.6, by + 2.5, board[1] - 0.7], [board[0] - 1.6, by + 3.05, board[1] - 0.1], [board[0] + 1.6, by + 3.05, board[1] - 0.1]], 1.4, 0.4);
    plate(add('Notice', { board: true }), [[board[0] - 1.05, by + 0.45, board[1]], [board[0] + 1.05, by + 0.45, board[1]], [board[0] + 1.05, by + 2.5, board[1]], [board[0] - 1.05, by + 2.5, board[1]]], 1, 1, { tint: [1.18, 1.16, 1.1] }); SOLID.push([board[0] - 0.7, board[1], 0.75], [board[0] + 0.7, board[1], 0.75]);
    for (const [x, z, y, s] of [[3.6, -7.6, 0, 1.2], [4.9, -7.9, 0, 1.2], [4.2, -7.8, 1.2, 1.1]]) { box(add('Wood'), x, height(x, z) + y - 0.05, z, s, s, s, 0.84); if (!y) SOLID.push([x, z, 0.95]); }
    for (let k = 0; k < 6; k++) box(add('Wood'), 2.9 + k * 0.72, LEVEL + 0.42, 3.4, 0.64, 0.12, 1.7, 0.5); for (const k of [1, 3, 5]) for (const s of [-1, 1]) box(add('Wood'), 2.9 + k * 0.72, LEVEL - 1.2, 3.4 + s * 0.85, 0.2, 2.2, 0.2, 0.4);
    // things that need no picture at all, only colors on their corners
    const plain = add(null); for (let k = 0; k < 9; k++) { const a = U.hash(k, 1, 3) * TAU, r = 6 + U.hash(k, 2, 3) * 10, x = Math.cos(a) * r, z = Math.sin(a) * r, y = height(x, z), s = 0.3 + U.hash(k, 3, 3) * 0.3; if (z < -8 || Math.hypot(x - POND.x, z - POND.z) < 5.6) continue; lathe(plain, x, y - 0.05, z, [[0.16 * s * 2, 0], [0.13 * s * 2, 0.5 * s * 2]], 6, 1, { tint: [1.1, 1.05, 0.9] }); ball(plain, x, y + s * 0.95, z, s * 0.85, s * 0.5, s * 0.85, k & 1 ? [1.2, 0.3, 0.32] : [1.15, 0.62, 0.2], 8, 5); }
    lathe(plain, 0, 19, Z - 4.6, [[0.06, 0], [0.05, 1.9]], 5, 1, { tint: [1, 0.9, 0.5] });
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.4, r = 34 + (k % 3) * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, y = -4 + (k % 4) * 6, s = 7 + (k % 3) * 3; add('Cloud', { cloud: [x, y, z, s] }); }
    return list;
  }

  // ---------------------------------------------------------------- the frog. Nothing on it has a texture
  function frog() {
    const green = [0.62, 1.3, 0.5], pale = [1.12, 1.1, 0.62], dark = [0.26, 0.82, 0.44], red = [1.2, 0.28, 0.26], white = [1.4, 1.4, 1.35], ink = [0.12, 0.08, 0.2];
    const part = (make) => { const m = new Mesh(null); make(m); return m; };
    return {
      body: part((m) => { ball(m, 0, 0.46, 0, 0.46, 0.44, 0.42, green, 12, 8, { two: pale }); ball(m, 0, 0.77, 0, 0.42, 0.1, 0.4, red, 12, 4); ball(m, 0.1, 0.62, -0.42, 0.08, 0.17, 0.06, red, 6, 4); for (const [a, b, q] of [[-0.18, 0.5, 0.09], [0.2, 0.36, 0.07], [-0.04, 0.3, 0.06]]) ball(m, a, b, -0.36, q, q, 0.07, dark, 7, 4); }),
      head: part((m) => { ball(m, 0, 0.14, 0.06, 0.52, 0.35, 0.45, green, 12, 8, { two: pale }); for (const s of [-1, 1]) { ball(m, s * 0.27, 0.42, 0.1, 0.21, 0.21, 0.2, green, 9, 6); ball(m, s * 0.28, 0.44, 0.19, 0.155, 0.165, 0.15, white, 9, 6); ball(m, s * 0.27, 0.45, 0.3, 0.075, 0.1, 0.06, ink, 7, 5); ball(m, s * 0.27 + 0.03, 0.49, 0.35, 0.025, 0.03, 0.02, [2, 2, 2], 5, 3); ball(m, s * 0.4, 0.1, 0.33, 0.07, 0.05, 0.05, [1.25, 0.6, 0.5], 6, 4); } ball(m, 0, 0.05, 0.495, 0.24, 0.018, 0.03, ink, 8, 3); }),
      leg: part((m) => { ball(m, 0, 0.02, 0, 0.2, 0.17, 0.3, green, 8, 6); ball(m, 0, -0.14, 0.16, 0.18, 0.07, 0.27, dark, 8, 4); }),
      arm: part((m) => { ball(m, 0, -0.12, 0.05, 0.085, 0.2, 0.09, green, 7, 5); ball(m, 0, -0.29, 0.1, 0.12, 0.06, 0.13, dark, 7, 4); }),
    };
  }
  const star = () => { const m = new Mesh(null), p = (k, z) => { const a = (k / 10) * TAU + Math.PI / 2, r = k & 1 ? 0.17 : 0.4; return [Math.cos(a) * r, Math.sin(a) * r, z]; }; for (let k = 0; k < 10; k++) for (const s of [-1, 1]) { const a = p(k, 0), b = p(k + 1, 0), c = [0, 0, s * 0.15], q = s > 0 ? [a, b, c] : [b, a, c], n = cross(...q); m.tri(q, [[0, 0], [0, 0], [0, 0]], Array(3).fill(light(n, [1.5, 1.2, 0.4]).map((v) => v + 0.18))); } return m; };

  const VERTEX = `out vec2 vUv; out vec3 vColor; out float vFar; uniform vec2 flow; attribute vec3 paint;
    void main() { vUv = uv + flow; vColor = paint; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }`;
  // The blend of the console: of four neighbors only three, picked by the diagonal the point falls on.
  const FRAGMENT = `in vec2 vUv; in vec3 vColor; in float vFar; out vec4 result; uniform sampler2D map; uniform vec2 size; uniform float levels, filterMode, textured, clear, glow; uniform vec3 haze;
    vec4 texel(ivec2 p, int l) { ivec2 s = max(ivec2(1), ivec2(size) >> l); return texelFetch(map, ((p % s) + s) % s, l); }
    void main() {
      vec4 c = vec4(1.0);
      if (textured > 0.5) {
        vec2 d = max(abs(dFdx(vUv)), abs(dFdy(vUv))) * size; int l = int(clamp(floor(log2(max(max(d.x, d.y), 1.0)) + 0.5), 0.0, levels - 1.0));
        vec2 s = vec2(max(ivec2(1), ivec2(size) >> l)), q = vUv * s;
        if (filterMode > 1.5) c = texel(ivec2(floor(q)), l);
        else {
          q -= 0.5; ivec2 p = ivec2(floor(q)); vec2 f = fract(q); vec4 a = texel(p, l), b = texel(p + ivec2(1, 0), l), e = texel(p + ivec2(0, 1), l), g = texel(p + 1, l);
          if (filterMode > 0.5) c = mix(mix(a, b, f.x), mix(e, g, f.x), f.y);
          else c = f.x + f.y < 1.0 ? a + f.x * (b - a) + f.y * (e - a) : g + (1.0 - f.x) * (e - g) + (1.0 - f.y) * (b - g);
        }
      }
      if (c.a < 0.4) discard;
      vec3 lit = c.rgb * vColor + glow; float far = clamp((vFar - 26.0) / 60.0, 0.0, 0.75);
      result = vec4(mix(lit, haze, far), clear);
    }`;

  const same = (a, b) => Object.keys(b).every((k) => a?.[k] === b[k]);
  // The pack of pictures for these settings, sent to the graphics card.
  function load(S, P) {
    const want = { mem: P.mem, format: P.format, mips: P.mips }; if (same(S.packed, want)) return; S.packed = want;
    for (const [name, slot] of Object.entries(S.slots)) {
      const pic = pack(name, KB[P.mem] * 1024, FORMATS[P.format], P.mips); slot.pic = pic; slot.texture?.dispose();
      const t = new T.DataTexture(pic.levels[0].data, pic.w, pic.h); t.mipmaps = pic.levels.length > 1 ? pic.levels : []; t.generateMipmaps = false; t.minFilter = pic.levels.length > 1 ? T.LinearMipmapLinearFilter : T.NearestFilter; t.magFilter = T.NearestFilter; t.needsUpdate = true; slot.texture = t;
      slot.uniforms.map.value = t; slot.uniforms.size.value.set(pic.w, pic.h); slot.uniforms.levels.value = pic.levels.length;
      const c = surface(pic.w, pic.h), g = c.getContext('2d'), image = g.createImageData(pic.w, pic.h); image.data.set(pic.levels[0].data); g.putImageData(image, 0, 0); slot.canvas = c;
    }
  }

  function material(S, texture, o = {}) {
    const slot = texture && (S.slots[texture] ||= { uniforms: { map: { value: null }, size: { value: new T.Vector2(1, 1) }, levels: { value: 1 } } });
    const uniforms = { ...(slot ? slot.uniforms : { map: { value: S.blank }, size: { value: new T.Vector2(1, 1) }, levels: { value: 1 } }), filterMode: S.filter, textured: { value: slot ? 1 : 0 }, clear: { value: o.clear || 1 }, glow: { value: o.glow || 0 }, haze: { value: new T.Vector3(...HAZE) }, flow: { value: new T.Vector2() } };
    return new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: VERTEX.replace('attribute', 'in'), fragmentShader: FRAGMENT, uniforms, transparent: Boolean(o.clear), side: o.both ? T.DoubleSide : T.FrontSide });
  }
  function solid(mesh, mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(mesh.position, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(mesh.uv, 2)); g.setAttribute('paint', new T.Float32BufferAttribute(mesh.color, 3)); const m = new T.Mesh(g, mat); m.userData.name = mesh.texture; m.userData.corners = mesh.position; g.computeBoundingSphere(); return m; }

  const STARS = [[0, 9], [-1.4, 7.6], [-1.3, 7], [-8, 1], [-10.6, -1.6], [-4.4, -7], [0, -8.4], [2.2, -5.4], [6.6, -7], [4.6, 3.4], [6.4, 3.4], [1.4, 13.5], [8.8, 12], [-9.8, 11]];
  // where the frog goes by itself, and what is shown in the box meanwhile
  const TOUR = [[0, 9], [-1.3, 7, 'Notice', 9.5], [-8, 1], [-4.4, -6.6], [0, -8.6, 'Portrait', 3], [2.2, -5.4], [4, 3.4], [6.4, 3.4, 'Water', 1.5], [3, 9], [1.4, 13.5]];

  function init(P) {
    paintMasters();
    const S = { t: 0, slots: {}, filter: { value: 0 }, blank: null, frog: { x: 0.6, z: 13.4, y: 0, turn: Math.PI, hop: 0, going: null, blink: 0 }, eye: new T.Vector3(3, 4, 20), look: new T.Vector3(0, 1, 9), tour: { at: 0, wait: 0 }, show: 'Grass', side: SIDE(KB[P.mem]), drag: false, stars: [], bits: [], got: 0, finger: null, loads: 0, bytes: 0, touring: true };
    if (!GL.get()) return S;
    S.blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); S.blank.needsUpdate = true;
    const scene = S.scene = new T.Scene(); S.cam = new T.PerspectiveCamera(48, SW / SH, 0.1, 160);
    // a sky of four colors, one per ring of corners
    const sky = new Mesh(null), tones = ['#2b4fb8', '#4f8fe0', '#a6d4f0', '#ffd9c4', '#f7a8b0', '#9a6bb8'].map(rgb), rise = [90, 48, 18, 2, -20, -90]; for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) { const p = (a, b) => { const q = (b / 12) * TAU; return [Math.cos(q) * 110, rise[a], Math.sin(q) * 110]; }; sky.quad([p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j)], Array(4).fill([0, 0]), [tones[i + 1], tones[i + 1], tones[i], tones[i]]); }
    const dome = S.dome = solid(sky, material(S, null, { both: true })); dome.material.uniforms.haze.value = new T.Vector3(...HAZE); dome.material.fragmentShader = 'in vec3 vColor; out vec4 result; void main() { result = vec4(vColor, 1.0); }'; dome.material.depthWrite = false; dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome);
    S.things = island().map((mesh) => {
      if (mesh.cloud) { const [x, y, z, s] = mesh.cloud; mesh.quad([[-s, -s * 0.6, 0], [s, -s * 0.6, 0], [s, s * 0.6, 0], [-s, s * 0.6, 0]], [[0, 1], [1, 1], [1, 0], [0, 0]], [[0.94, 0.86, 1], [0.94, 0.86, 1], [1.02, 1, 1], [1.02, 1, 1]]); const m = solid(mesh, material(S, 'Cloud', { both: true })); m.position.set(x, y, z); m.userData.cloud = true; scene.add(m); return m; }
      const m = solid(mesh, material(S, mesh.texture, mesh)); m.userData.flow = mesh.flow; scene.add(m); return m;
    });
    const parts = frog(), plain = material(S, null), group = S.body = new T.Group(); S.parts = {}; for (const [name, mesh] of Object.entries(parts)) for (const s of name === 'leg' || name === 'arm' ? [-1, 1] : [0]) { const m = solid(mesh, plain); S.parts[name + (s || '')] = m; group.add(m); } scene.add(group);
    const blob = new Mesh(null); for (let k = 0; k < 14; k++) blob.tri([[0, 0, 0], [Math.cos((k / 14) * TAU) * 0.5, 0, -Math.sin((k / 14) * TAU) * 0.5], [Math.cos(((k + 1) / 14) * TAU) * 0.5, 0, -Math.sin(((k + 1) / 14) * TAU) * 0.5]], [[0, 0], [0, 0], [0, 0]], Array(3).fill([0.05, 0.08, 0.2])); S.shade = solid(blob, material(S, null, { clear: 0.42 })); scene.add(S.shade);
    const gold = star(); STARS.forEach(([x, z]) => { const m = solid(gold, plain); m.position.set(x, Math.max(height(x, z), LEVEL + 0.5) + 0.9, z); scene.add(m); S.stars.push({ m, off: 0 }); }); S.sparks = Array.from({ length: 24 }, () => { const m = solid(gold, plain); m.visible = false; m.scale.setScalar(0.3); scene.add(m); return { m, life: 0, v: [0, 0, 0] }; });
    const flag = new Mesh(null); flag.quad([[0, 0, 0], [1.9, 0.15, 0], [1.9, 0.95, 0], [0, 1.1, 0]], Array(4).fill([0, 0]), [[1, 0.25, 0.3], [0.85, 0.16, 0.3], [1, 0.36, 0.3], [1, 0.4, 0.34]]); S.flag = solid(flag, material(S, null, { both: true })); S.flag.position.set(0, 19.7, -16.2); scene.add(S.flag);
    load(S, P); return S;
  }

  // the page's own controls follow what is done in the picture
  function setMem(S, P, mem) { if (P.mem === mem) return; P.mem = mem; const field = S.canvas?.closest?.('.demo')?.querySelector('[data-k="mem"]'); if (field) { field.value = mem; field.dispatchEvent(new Event('input', { bubbles: true })); } }
  const floor = (x, z) => (x > 2.4 && x < 7.1 && Math.abs(z - 3.4) < 1 ? LEVEL + 0.54 : Math.max(height(x, z), LEVEL - 0.25));
  function stride(S, dt, dx, dz, pace) {
    const f = S.frog, far = Math.hypot(dx, dz), go = far > 0.01 && pace > 0;
    if (go) { const want = Math.atan2(dx, dz); f.turn += (wrap(want - f.turn + Math.PI, TAU) - Math.PI) * (1 - Math.exp(-dt * 9)); }
    const was = f.hop; if (go || f.hop > 0) f.hop += dt * 2.3; if (f.hop >= 1) f.hop = go ? f.hop - 1 : 0;
    const air = f.hop > 0.22 && f.hop < 0.86; if (air) { const v = 7.4 * pace * dt; f.x += Math.sin(f.turn) * v; f.z += Math.cos(f.turn) * v; }
    for (const [x, z, r] of SOLID) { const d = Math.hypot(f.x - x, f.z - z); if (d < r + 0.35 && d > 0) { f.x = x + ((f.x - x) / d) * (r + 0.35); f.z = z + ((f.z - z) / d) * (r + 0.35); } }
    const out = Math.hypot(f.x, f.z); if (out > RIM - 1.2) { f.x *= (RIM - 1.2) / out; f.z *= (RIM - 1.2) / out; }
    const k = clamp((f.hop - 0.22) / 0.64, 0, 1); f.up = air ? Math.sin(k * Math.PI) * 0.95 : 0; f.y += (floor(f.x, f.z) - f.y) * (1 - Math.exp(-dt * 14));
    f.press = f.hop && !air ? (f.hop < 0.22 ? Math.sin((f.hop / 0.22) * Math.PI) : Math.sin(((f.hop - 0.86) / 0.14) * Math.PI) * 0.8) : 0; f.k = k; f.air = air; return was;
  }

  // the first surface under a point of the picture
  function pick(S, x, y) {
    const from = S.cam.position, to = new T.Vector3(x, y, 0.5).unproject(S.cam).sub(from).normalize(), o = [from.x, from.y, from.z], d = [to.x, to.y, to.z]; let hit = null, near = 1e9;
    for (const object of S.things) {
      if (object.userData.cloud) continue;
      const p = object.userData.corners;
      for (let i = 0; i < p.length; i += 9) {
        const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
        const hx = d[1] * bz - d[2] * by, hy = d[2] * bx - d[0] * bz, hz = d[0] * by - d[1] * bx, det = ax * hx + ay * hy + az * hz; if (det < 1e-7) continue; // seen from behind
        const sx = o[0] - p[i], sy = o[1] - p[i + 1], sz = o[2] - p[i + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        const t = (bx * qx + by * qy + bz * qz) / det; if (t > 0 && t < near) { near = t; hit = { object, point: { x: o[0] + d[0] * t, z: o[2] + d[2] * t } }; }
      }
    }
    return hit;
  }

  const grip = (S) => ({ x: CORNER.x - S.side, y: CORNER.y - S.side });
  function update(S, dt, P, I) {
    if (!S.scene) return;
    const { mouse } = I, play = !I.auto, f = S.frog; S.t += dt; S.finger = null; S.filter.value = FILTERS.indexOf(P.filter);
    let dx = 0, dz = 0, pace = 0;
    const hold = (x, y) => { const s = Math.max(CORNER.x - x, CORNER.y - y), kb = (s / 88) ** 2 * 4; setMem(S, P, clamp(Math.round(Math.log2(kb)), 0, KB.length - 1)); S.stretch = clamp(s, SIDE(0.8), SIDE(36)); };
    if (play) {
      if (S.touring) { S.touring = false; f.going = null; S.tour.wait = 0; }
      const g = grip(S);
      if (mouse.clicked) {
        if (mouse.x > g.x - 26 && mouse.y > g.y - 26) { S.drag = true; S.off = [mouse.x - g.x, mouse.y - g.y]; }
        else if (mouse.y < VIEW) {
          const hit = pick(S, (mouse.x / U.W) * 2 - 1, 1 - (mouse.y / VIEW) * 2);
          if (hit) { if (hit.object.userData.name) { S.show = hit.object.userData.name; S.flash = 1; S.lit = hit.object; } f.going = [hit.point.x, hit.point.z]; }
        }
      }
      if (!mouse.down) S.drag = false;
      if (S.drag) hold(mouse.x - S.off[0], mouse.y - S.off[1]);
      const kx = I.keys.has('ArrowRight') - I.keys.has('ArrowLeft'), ky = I.keys.has('ArrowUp') - I.keys.has('ArrowDown');
      if (kx || ky) { f.going = null; const a = Math.atan2(S.look.x - S.eye.x, S.look.z - S.eye.z); dx = Math.sin(a) * ky - Math.cos(a) * kx; dz = Math.cos(a) * ky + Math.sin(a) * kx; pace = 1; }
      else if (f.going) { dx = f.going[0] - f.x; dz = f.going[1] - f.z; const d = Math.hypot(dx, dz); S.stuck = (S.stuck || 0) + dt; if (S.last && Math.hypot(f.x - S.last[0], f.z - S.last[1]) > 0.5) { S.last = [f.x, f.z]; S.stuck = 0; } S.last ||= [f.x, f.z]; if (d < 0.5 || S.stuck > 1.2) { f.going = null; S.last = null; S.stuck = 0; } else pace = clamp(d / 2, 0.35, 1); }
    } else {
      if (!S.touring) { S.touring = true; S.tour.wait = 0; let best = 1e9; TOUR.forEach(([x, z], i) => { const d = Math.hypot(x - f.x, z - f.z); if (d < best) { best = d; S.tour.at = i; } }); }
      const [x, z, show, stay = 0] = TOUR[S.tour.at]; dx = x - f.x; dz = z - f.z; const d = Math.hypot(dx, dz); S.tour.time = (S.tour.time || 0) + dt;
      if (d > 0.7 && !S.tour.wait && S.tour.time < 9) pace = clamp(d / 1.6, 0.4, 0.86);
      else {
        S.tour.wait += dt; if (show && S.show !== show) { S.show = show; S.flash = 1; }
        if (show) { const [bx, bz] = show === 'Notice' ? [-3.6, 5] : show === 'Portrait' ? [0, -12] : [9, 3.4]; f.turn += (wrap(Math.atan2(bx - f.x, bz - f.z) - f.turn + Math.PI, TAU) - Math.PI) * (1 - Math.exp(-dt * 5)); }
        // a ghost of a hand stretches the box at the noticeboard
        if (show === 'Notice') { const u = S.tour.wait, steps = [[0, REAL], [1.6, REAL], [4.4, 5], [6.2, 5], [7.8, 0], [8.4, 0], [9.2, REAL]]; let i = 0; while (i + 2 < steps.length && u > steps[i + 1][0]) i++; const e = lerp(steps[i][1], steps[i + 1][1], smooth(steps[i][0], steps[i + 1][0], u)), s = SIDE(2 ** e); if (u > 0.8 && u < 9.3) { hold(CORNER.x - s, CORNER.y - s); S.finger = { x: CORNER.x - s, y: CORNER.y - s }; } }
        if (S.tour.wait > stay) { S.tour.at = (S.tour.at + 1) % TOUR.length; S.tour.wait = 0; S.tour.time = 0; }
      }
    }
    stride(S, dt, dx, dz, pace);
    S.side += ((S.stretch && (S.drag || S.finger) ? S.stretch : SIDE(KB[P.mem])) - S.side) * (1 - Math.exp(-dt * 16)); if (!S.drag && !S.finger) S.stretch = 0;
    S.flash = Math.max(0, (S.flash || 0) - dt * 1.4);
    // stars
    S.stars.forEach((s, i) => { s.off = Math.max(0, s.off - dt); s.m.visible = s.off === 0; s.m.rotation.y = S.t * 2.4 + i; if (s.m.visible && Math.hypot(s.m.position.x - f.x, s.m.position.z - f.z) < 0.9) { s.off = 14; S.got++; S.sparks.slice(0, 8).forEach((p, k) => { p.m.position.copy(s.m.position); p.life = 0.6; p.v = [Math.cos(k * 0.785) * 3, 3.4 + (k % 3), Math.sin(k * 0.785) * 3]; }); S.sparks.push(...S.sparks.splice(0, 8)); } });
    for (const p of S.sparks) { p.life -= dt; p.m.visible = p.life > 0; if (p.life > 0) { p.v[1] -= 10 * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; p.m.rotation.y += dt * 9; } }
    // the camera floats behind, and comes close when there is something to read
    const near = !play && S.tour.wait > 0 && ['Notice', 'Portrait'].includes(TOUR[S.tour.at][2]) ? TOUR[S.tour.at][2] : play && Math.hypot(f.x + 3.2, f.z - 7) < 2.4 ? 'Notice' : null, look = new T.Vector3(f.x, f.y + 1.2, f.z), eye = new T.Vector3();
    if (near === 'Notice') { look.set(-2.5, height(-3.6, 5.4) + 0.95, 5.4); eye.set(-3.5, height(-3.6, 5.4) + 1.85, 10.2); }
    else if (near === 'Portrait') { look.set(0.4, 3.5, -11); eye.set(1.6, 2.1, -4.2); }
    else { const a = Math.atan2(S.eye.x - f.x, S.eye.z - f.z), back = wrap(f.turn + Math.PI, TAU), turn = (wrap(back - a + Math.PI, TAU) - Math.PI), b = a + turn * (1 - Math.exp(-dt * (pace ? 0.75 : 0.1))), r = 6.4; eye.set(f.x + Math.sin(b) * r, 0, f.z + Math.cos(b) * r); eye.y = Math.max(f.y + 3, height(eye.x, eye.z) + 1.2); for (const [x, z, q] of SOLID) { const d = Math.hypot(eye.x - x, eye.z - z); if (d < q + 0.8) { eye.x = x + ((eye.x - x) / d) * (q + 0.8); eye.z = z + ((eye.z - z) / d) * (q + 0.8); } } }
    S.eye.lerp(eye, 1 - Math.exp(-dt * (near ? 2.4 : 5))); S.look.lerp(look, 1 - Math.exp(-dt * (near ? 3 : 7)));
  }

  // how often the box is filled for one frame, with the draws in this order
  function tally(S, P) {
    const view = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(S.cam.projectionMatrix, S.cam.matrixWorldInverse)), spot = new T.Vector3(), seen = S.things.filter((m) => m.userData.name && view.intersectsObject(m)).map((m) => ({ name: m.userData.name, far: spot.copy(m.geometry.boundingSphere.center).add(m.position).distanceTo(S.cam.position) }));
    seen.sort(P.order === ORDERS[0] ? (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.far - b.far) : (a, b) => a.far - b.far);
    S.queue = []; S.bytes = 0; for (const { name } of seen) if (S.queue.at(-1) !== name) { S.queue.push(name); const { pic } = S.slots[name]; S.bytes += pic.used + (pic.colors ? pic.colors.length * 2 : 0); }
  }

  function pose(S) {
    const f = S.frog, { parts, body } = S, squash = f.press || 0, t = S.t, air = f.air ? 1 : 0, reach = air ? Math.sin(f.k * Math.PI) : 0;
    body.position.set(f.x, f.y + (f.up || 0) + 0.02, f.z); body.rotation.set(air ? lerp(-0.35, 0.3, f.k) : 0, f.turn, 0, 'YXZ'); const breathe = Math.sin(t * 2.6) * 0.015, tall = 1 - squash * 0.3 + reach * 0.12 + breathe; body.scale.set(1.25 * (1 + squash * 0.2 - reach * 0.06), 1.25 * tall, 1.25 * (1 + squash * 0.2 - reach * 0.06));
    parts.head.position.set(0, 0.8, 0.04); parts.head.rotation.set(air ? -0.15 : Math.sin(t * 1.3) * 0.05, air ? 0 : Math.sin(t * 0.7) * 0.25, 0);
    for (const s of [-1, 1]) { parts['leg' + s].position.set(s * 0.36, 0.2 - reach * 0.05, -0.04 - reach * 0.3); parts['leg' + s].rotation.set(reach * 1.25, s * 0.35, 0); parts['arm' + s].position.set(s * 0.4, 0.62, 0.1); parts['arm' + s].rotation.set(air ? -1.9 * reach : 0.1 + Math.sin(t * 2.6) * 0.04, 0, s * (0.35 + reach * 0.5)); }
    S.shade.position.set(f.x, floor(f.x, f.z) + 0.09, f.z); S.shade.scale.setScalar(1.5 - (f.up || 0) * 0.5); S.flag.rotation.y = Math.sin(t * 1.7) * 0.4 - 0.3;
    S.dome.position.copy(S.eye); for (const m of S.things) { if (m.userData.cloud) { m.quaternion.copy(S.cam.quaternion); } if (m.userData.flow) m.material.uniforms.flow.value.set(t * 0.03, Math.sin(t * 0.5) * 0.06); m.material.uniforms.glow.value = m === S.lit ? S.flash * 0.35 : 0; }
  }

  function memory(ctx, S, P) {
    const { side } = S, x = CORNER.x - side, y = CORNER.y - side, slot = S.slots[S.show], { pic } = slot, format = FORMATS[P.format], bytes = KB[P.mem] * 1024;
    ctx.fillStyle = C.bg; U.shape(ctx, x - 7, y - 7, side + 14, side + 14, C.bg, C.line);
    ctx.fillStyle = C.grid; ctx.fillRect(x, y, side, side); ctx.imageSmoothingEnabled = false;
    // bytes take room: the picture fills as much of the box as it has bytes, the palette sits in the upper half
    const share = (n) => (n / bytes) * side; let base = CORNER.y; const main = share((pic.w * pic.h * format.bits) / 8); base -= main; ctx.drawImage(slot.canvas, x, base, side, main);
    if (P.mips) { let from = 0; for (const level of pic.levels.slice(1)) { const tall = share((level.width * level.height * format.bits) / 8); if (tall < 0.6) break; base -= tall; ctx.drawImage(slot.canvas, x, base, side, tall); from++; } }
    if (pic.colors) { const n = pic.colors.length, columns = 16, rows = Math.ceil(n / 16), w = side / columns, tall = side / 2 / Math.max(rows, 4); pic.colors.forEach((c, i) => { ctx.fillStyle = `rgb(${c.map((v) => Math.round(v)).join(',')})`; ctx.fillRect(x + (i % 16) * w, y + Math.floor(i / 16) * tall, w - 0.5, tall - 0.5); }); ctx.fillStyle = C.ink; ctx.fillRect(x, y + side / 2 - 0.5, side, 1); }
    // the size of the real one stays in place
    const real = SIDE(4); if (Math.abs(real - side) > 2) { ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.strokeRect(CORNER.x - real, CORNER.y - real, real, real); ctx.setLineDash([]); }
    ctx.strokeStyle = S.flash > 0 ? C.accent : C.ink; ctx.lineWidth = 2; ctx.strokeRect(x, y, side, side);
    const tip = S.drag || S.finger, r = tip ? 13 : 10; ctx.lineWidth = 2.5; U.circle(ctx, x, y, r, tip ? C.ink : C.accent, C.bg); ctx.strokeStyle = C.bg; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x - 4, y); ctx.lineTo(x - 4, y - 4); ctx.lineTo(x, y - 4); ctx.moveTo(x + 4, y); ctx.lineTo(x + 4, y + 4); ctx.lineTo(x, y + 4); ctx.stroke();
  }

  function draw(ctx, S, P) {
    S.canvas = ctx.canvas; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, U.W, H);
    const r = GL.get(); if (!S.scene || !r) { U.text(ctx, 'WebGL is not available in this browser', U.W / 2, H / 2, C.bad, 14, 'center'); return; }
    load(S, P); S.cam.position.copy(S.eye); S.cam.lookAt(S.look); S.cam.updateMatrixWorld(); pose(S); tally(S, P);
    r.setSize(SW, SH, false); r.render(S.scene, S.cam);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(r.domElement, 0, 0, U.W, VIEW);
    const { pic } = S.slots[S.show], bits = FORMATS[P.format].bits, kb = KB[P.mem], y = VIEW + 28;
    U.text(ctx, `${S.show}: ${pic.w} × ${pic.h} texels`, 12, y, C.ink, 19);
    U.text(ctx, P.mem === REAL ? '4 KB of texture memory, as in 1996' : `${kb} KB. The console had 4`, 12, y + 27, P.mem === REAL ? C.good : C.yellow, 15);
    U.text(ctx, `${S.queue.length} loads, ${count(S.bytes / 1024)} KB a frame`, 12, y + 51, C.mute, 15);
    // the order in which pictures pass through the box
    const w = Math.min(14, 380 / Math.max(1, S.queue.length)); ctx.imageSmoothingEnabled = true; S.queue.forEach((name, i) => { ctx.drawImage(S.slots[name].canvas, 12 + i * w, y + 62, w - 1.5, 20); if (name === S.show) { ctx.fillStyle = C.accent; ctx.fillRect(12 + i * w, y + 84, w - 1.5, 3); } });
    memory(ctx, S, P);
    if (S.finger) { ctx.lineWidth = 2.5; U.circle(ctx, S.finger.x, S.finger.y, 17, 'rgba(255,255,255,0.3)', C.ink); }
    U.captions = [{ color: P.mem === REAL ? C.good : C.ink, caption: P.mem > REAL ? 'With more memory every picture could be larger, so the whole island gets sharper.' : P.mem < REAL ? 'Half the bytes, half the texels. The same pictures are stretched over the same walls.' : bits === 4 ? 'With 4 bits per texel a picture twice as large fits beside its palette. It pays with colors.' : 'Every picture on the island has to pass through this box, one at a time. Small pictures on big walls turn soft.' }];
  }

  define('n64-rdp', {
    h: H,
    fidelity: 'model',
    params: [
      { k: 'mem', label: 'Texture memory', min: 0, max: KB.length - 1, step: 1, v: REAL, fmt: (v) => `${KB[v]} KB` },
      { k: 'format', label: 'Each texel takes', type: 'select', options: Object.keys(FORMATS), v: '16 bits per texel' },
      { k: 'filter', label: 'Blend', type: 'select', options: FILTERS, v: FILTERS[0] },
      { k: 'order', label: 'Draw order', type: 'select', options: ORDERS, v: ORDERS[0] },
      { k: 'mips', label: 'Mipmaps', type: 'bool', v: false },
    ],
    play: { controls: 'tap a place to hop there, or stretch the box' },
    hint: 'Pull the round handle to change how much texture memory the console has. The red dashes mark the real 4 KB. Tap a wall, the grass or the noticeboard to see its picture in the box, and the frog hops there. Then try 4 bits per texel and read the board again.',
    modelNote: 'Drawn by your GPU at 320 by 240 pixels, with the console’s blend of three texels written as a shader. Every picture is the largest of its shape that fits the box in the chosen format. The console never had more than 4 KB: the larger boxes are a what if. Loads are counted from the objects in view, not measured on a console.',
    init, update, draw,
    dispose(S) { if (!S.scene) return; S.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); for (const slot of Object.values(S.slots)) slot.texture?.dispose(); S.blank.dispose(); },
  });
})();
