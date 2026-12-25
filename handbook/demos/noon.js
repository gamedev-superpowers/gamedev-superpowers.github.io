// Who shot first, as a print in two inks. The pink plate is the player's own screen and the blue plate is the host's.
// Where both machines agree the plates line up and the picture has all its colors. Where they disagree it comes apart.
(() => {
  const { U, GL, define } = window.Demo;
  const { clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, VIEW = 384, H = 660, TAU = Math.PI * 2;
  const smooth = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const DARK = '#1d2350', PINK = '#f4516a', BLUE = '#2b74d6', PAPER = '#f4ecdb', QUIET = '#5b5f83';

  // ---------------------------------------------------------------- the rules, in seconds of the game
  // Every time is when the thing shows on the player's screen. Seen that way, an answer from the host costs nothing
  // more and a question to it costs the whole round trip `r`.
  const WIND = 0.1, HOLD = 0.24, SWING = 0.24, FLIGHT = 0.62;
  function shield(rule, r, press, blast) {
    const host = press + r, wind = rule === 2 ? Math.max(0, WIND - r) : WIND, hostOn = host + wind, youOn = rule === 0 ? press + WIND : hostOn;
    return { press, host, hostOn, youOn, wind, safe: hostOn <= blast + 1e-9 && blast <= hostOn + HOLD, claim: press + WIND <= blast + 1e-9 && blast <= press + WIND + HOLD };
  }
  function toss(rule, r, press) {
    const host = press + r, hostOut = host + SWING, arm = rule === 0 ? host : press, youOut = rule === 1 ? press + SWING : hostOut;
    return { press, host, hostOut, youOut, arm, youLand: youOut + FLIGHT, hostLand: hostOut + FLIGHT };
  }
  const RULES = [
    [['Trust your screen', 'first version'], ['Wait for the host', 'the public beta'], ['Shorten the wind-up', 'what shipped']],
    [['Ask, then move', 'arm waits too'], ['Throw at once', 'both machines throw'], ['Arm now, bomb later', 'what shipped']],
  ];

  // ---------------------------------------------------------------- drawing for the plates. A color is [pink, blue, yellow]
  const LINE = [0.86, 1, 0], WHITE = [0, 0, 0], BLACK = [1, 1, 0.3];
  class Pen {
    constructor(ctx, plate) { this.ctx = ctx; this.plate = plate; }
    ink(c) { const v = (x) => Math.round(clamp(x, 0, 1) * 255); return this.plate === 2 ? `rgb(${v(c[0])},${v(c[1])},${v(c[2])})` : `rgb(${v(c[this.plate])},${v(c[2])},0)`; }
    shape(points, c, { line = 3, close = true, edge = LINE } = {}) {
      const { ctx } = this;
      ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
      for (const p of points.slice(1)) { if (p.length === 2) ctx.lineTo(...p); else if (p.length === 4) ctx.quadraticCurveTo(...p); else ctx.bezierCurveTo(...p); }
      if (close) ctx.closePath();
      this.done(c, line, edge);
    }
    oval(x, y, a, b, c, { turn = 0, line = 3, from = 0, to = TAU, edge = LINE } = {}) { const { ctx } = this; ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, from, to); this.done(c, line, edge); }
    done(c, line, edge) { const { ctx } = this; if (c) { ctx.fillStyle = this.ink(c); ctx.fill(); } if (line) { ctx.strokeStyle = this.ink(edge); ctx.lineWidth = line; ctx.stroke(); } }
    limb(points, width, c, line = 3) {
      const { ctx } = this;
      ctx.beginPath(); ctx.moveTo(...points[0]); if (points.length === 3) ctx.quadraticCurveTo(...points[1], ...points[2]); else ctx.lineTo(...points[1]);
      ctx.strokeStyle = this.ink(LINE); ctx.lineWidth = width + line * 2; ctx.stroke(); ctx.strokeStyle = this.ink(c); ctx.lineWidth = width; ctx.stroke();
    }
    at(x, y, turn, sx, sy, draw) { const { ctx } = this; ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(sx, sy); draw(); ctx.restore(); }
  }

  const SHELL = [0.42, 0.66, 0.05], SHELL2 = [0.22, 0.42, 0], SKIN = [0.38, 0.04, 0.42], HAT = [0.62, 0.3, 0.95], BAND = [0.95, 0.1, 0.1], SCARF = [1, 0.02, 0.15], BOOT = [0.7, 0.75, 0.3], GOLD = [0.1, 0, 1];
  const FUR = [0.34, 0.2, 0.8], FUR2 = [0.05, 0, 0.3], PONCHO = [0.05, 0.86, 0], STRIPE = [0.6, 0, 0.75];

  function hat(q, x, y, turn, size = 1) {
    q.at(x, y, turn, size, size, () => {
      q.shape([[-21, -2], [-22, -34, -15, -32], [-6, -26, 0, -30], [7, -35, 14, -31], [21, -30, 20, -2]], HAT);
      q.shape([[-21, -10], [0, -4, 20.5, -10], [20.5, -2], [0, 4, -21, -2]], BAND, { line: 2 });
      q.shape([[-40, -8], [-24, 6, 0, 3], [24, 6, 40, -9], [30, 12, 0, 11], [-30, 12, -40, -8]], HAT);
    });
  }
  function star(q, x, y, r, c, turn = 0, points = 5, deep = 0.45, line = 2.4) {
    const list = []; for (let k = 0; k < points * 2; k++) { const a = turn - Math.PI / 2 + k / points * Math.PI, d = k % 2 ? r * deep : r; list.push([x + Math.cos(a) * d, y + Math.sin(a) * d]); }
    q.shape(list, c, { line });
  }

  // The sheriff. swing: how far the throwing arm is, 0 to 1, or null. holds: a bomb in the hand.
  function sheriff(q, x, y, { t, tuck = 0, swing = null, holds = false, glad = 0 }) {
    const breath = Math.sin(t * 5) * 1.2, sink = tuck * 30 - glad * 10 * Math.abs(Math.sin(t * 14)), lean = swing == null ? tuck * 0.35 : lerp(-0.26, 0.3, smooth(swing * 1.2 - 0.1));
    q.at(x, y, 0, 1, 1, () => {
      q.shape([[-22, -34 + sink], [-46, -34, -70, -4], [-76, 2, -66, 2], [-40, 0, -18, -16]], SHELL, {});
      for (const [a, b] of [[-34, -29], [-46, -21], [-57, -12]]) q.shape([[a - 3, b], [a + 5, b + 13]], null, { line: 2.4, close: false });
      for (const s of [-1, 1]) { q.limb([[s * 12, -30 + sink * 0.6], [s * 15, -14]], 13, SKIN); q.shape([[s * 14 - 10, -17], [s * 14 + 9, -17], [s * 14 + 10, -8], [s * 14 + 24, -8, s * 14 + 23, 0], [s * 14 - 11, 0]], BOOT); }
      q.at(0, -26 + sink, lean, 1, 1 - tuck * 0.12, () => {
        if (swing != null) armBack(q, swing, holds, t); else q.limb([[-4, -44], [-26, -30], [-12, -14]], 10, SKIN);
        q.oval(4, -28, 29, 36 + breath * 0.5, SKIN);
        q.shape([[12, -66], [-34, -76, -46, -36], [-50, -4, -20, 7], [-4, 10, 2, 5], [-20, -20, 12, -66]], SHELL);
        for (let k = 0; k < 4; k++) { const u = k / 4; q.shape([[lerp(-14, -40, u) + 3, lerp(-68, -14, u)], [lerp(2, -26, u), lerp(-50, -10, u), lerp(-5, -13, u) + 1, lerp(-42, -8, u)]], null, { line: 2.6, close: false, edge: LINE }); }
        q.shape([[-14, 0], [6, 12, 31, -2], [32, -11], [6, 2, -12, -9]], BOOT, { line: 2.4 });
        star(q, 16, -36, 9.5, GOLD, 0.1);
        q.at(12, -66, tuck * 1.0 - lean * 0.6 + breath * 0.012, 1, 1, () => {
          q.shape([[-14, -4], [-40, 4 + breath * 3, -44, 20 + breath * 4], [-30, 16, -24, 24 + breath * 3], [-14, 14, -2, 8]], SCARF, { line: 2.6 });
          q.shape([[-14, -32], [-26, -58, -12, -62], [-2, -56, -2, -32]], SKIN); q.shape([[-12, -36], [-17, -52, -11, -54], [-7, -50, -6, -36]], SCARF, { line: 0 });
          q.shape([[-18, -20], [-16, -44, 8, -42], [26, -38, 52, -18], [60, -12, 54, -5], [30, 2, 6, 3], [-16, 2, -18, -20]], SKIN);
          q.shape([[-18, -22], [-16, -44, 8, -42], [16, -40, 22, -36], [4, -32, -4, -14], [-10, -10, -18, -22]], SHELL2, { line: 2.4 });
          q.oval(54, -12, 6, 5, SCARF, { line: 2.4 });
          if (glad) q.shape([[12, -24], [17, -31, 22, -24]], null, { line: 3, close: false });
          else { q.oval(17, -24, 5.4, 6.4, WHITE, { line: 2.4 }); q.oval(19, -23.5, 2.4, 3.4, LINE, { line: 0 }); q.shape([[9, -34], [18, -33, 25, -28]], null, { line: 3.4, close: false }); }
          q.shape([[48, -4], [34, 1 - glad * 4, 28, -5]], null, { line: 2.4, close: false });
          q.shape([[-17, -2], [2, 10, 22, 1], [24, 8], [2, 18, -18, 6]], SCARF, { line: 2.6 });
          hat(q, 0, -40, -0.1 - (swing || 0) * 0.1);
        });
        if (swing == null) q.limb([[10, -46], [30 - tuck * 10, -36], [22, -12]], 11, SKIN);
      });
    });
  }
  const armAngle = (u) => lerp(-2.7, 1.25, smooth(u));
  function armBack(q, u, holds, t) {
    const a = armAngle(u), hand = [2 + Math.cos(a) * 58, -52 + Math.sin(a) * 58];
    if (u > 0.12 && u < 1.6) for (let k = 0; k < 3; k++) { const back = a - 0.35 - k * 0.1; q.ctx.beginPath(); q.ctx.arc(2, -52, 46 + k * 13, back - 1.1 * clamp(1.5 - Math.abs(u - 0.6) * 1.6, 0, 1), back); q.ctx.strokeStyle = q.ink([0.8, 0.8, 0]); q.ctx.lineWidth = 3.4 - k; q.ctx.stroke(); }
    q.limb([[2, -52], [2 + Math.cos(a - 0.25) * 32, -52 + Math.sin(a - 0.25) * 32], hand], 15, SKIN);
    if (holds) bomb(q, hand[0] + Math.cos(a) * 12, hand[1] + Math.sin(a) * 12, t, a);
    q.oval(hand[0], hand[1], 10.5, 10, SKIN);
  }
  function handOf(x, y, u) { const lean = lerp(-0.26, 0.3, smooth(u * 1.2 - 0.1)), a = armAngle(u), hx = 2 + Math.cos(a) * 70, hy = -52 + Math.sin(a) * 70; return [x + hx * Math.cos(lean) - hy * Math.sin(lean), y - 26 + hx * Math.sin(lean) + hy * Math.cos(lean)]; }

  function ball(q, x, y, { solid, turn = 0, t, burnt = false }) {
    const a = burnt ? BLACK : solid ? SHELL : [0.1, 0.16, 0], b = burnt ? BLACK : solid ? [0.2, 0.86, 0] : [0.16, 0.26, 0], edge = burnt ? WHITE : LINE;
    if (solid && !burnt) { star(q, x, y - 46, 84 + 3 * Math.sin(t * 24), [0, 0.5, 0.1], t * 0.7, 16, 0.84, 3); q.oval(x, y - 46, 63, 63, WHITE, { line: 3.4 }); }
    q.at(x, y - 42, turn, 1, 1, () => {
      q.oval(0, 0, 43, 41, a);
      for (let k = 0; k < 5; k++) { const m = -26 + k * 13; q.shape([[m - 5, -Math.sqrt(1 - ((m - 5) / 43) ** 2) * 40], [m + 13, 0, m - 5, Math.sqrt(1 - ((m - 5) / 43) ** 2) * 40], [m + 3, Math.sqrt(1 - ((m + 3) / 43) ** 2) * 40], [m + 20, 0, m + 3, -Math.sqrt(1 - ((m + 3) / 43) ** 2) * 40]], b, { line: 2, edge }); }
      if (burnt) { q.oval(8, -2, 19, 14, SKIN, { line: 2.6, edge }); for (const s of [0, 15]) for (const d of [-1, 1]) q.shape([[-2 + s, -5 * d - 3], [6 + s, 5 * d - 3]], null, { line: 3, close: false }); q.shape([[2, 7], [8, 3, 14, 7]], null, { line: 2.4, close: false }); }
      else { q.shape([[2, -17], [26, -24, 40, -11], [43, 4, 38, 11], [18, 8, 2, 2]], SKIN, { line: 2.8 }); for (const e of [13, 29]) { q.oval(e, -7, 6, 6.6, WHITE, { line: 2.2 }); q.oval(e + 2, -6.5, 2.6, 3.8, LINE, { line: 0 }); } if (solid) q.oval(-20, -23, 12, 5, WHITE, { turn: -0.8, line: 0 }); }
    });
    if (!burnt) hat(q, x + 2, y - 80 + (solid ? 0 : -3), 0.06, 0.95);
  }

  function coyote(q, x, y, { t, arm = null, holds = false, hurt = 0, high = 1, sly = 1 }) {
    q.at(x, y, 0, -1, 1, () => {
      const sway = Math.sin(t * 3.1) * 2, black = hurt > 0, fur = black ? BLACK : FUR, pale = black ? BLACK : FUR2, edge = black ? WHITE : LINE;
      if (high > 0.99) {
        q.shape([[-14, -52], [-52, -58, -62, -26 + sway * 2], [-66, -6, -48, -12], [-38, -34, -12, -38]], fur, { edge }); q.shape([[-62, -26 + sway * 2], [-66, -6, -48, -12], [-50, -22, -62, -26 + sway * 2]], pale, { line: 2, edge });
        for (const s of [-1, 1]) { q.limb([[s * 9, -46], [s * 15, -26], [s * 11, -10]], 8, fur); q.shape([[s * 11 - 8, -18], [s * 11 + 8, -18], [s * 11 + 9, -7], [s * 11 + 25, -8, s * 11 + 24, 0], [s * 11 - 9, 0]], BOOT); }
      }
      if (arm != null) { const a = lerp(-2.5, 0.5, smooth(arm)), hx = 4 + Math.cos(a) * 50, hy = -96 + Math.sin(a) * 50; q.limb([[2, -96], [4 + Math.cos(a - 0.4) * 28, -96 + Math.sin(a - 0.4) * 28], [hx, hy]], 9, fur); if (holds) bomb(q, hx + 4, hy - 12, t, -0.6); q.oval(hx, hy, 7.5, 7, fur, { edge }); }
      q.shape([[-6, -106], [-24, -86, -34, -44], [-22, -38, -16, -44], [-8, -34, 0, -42], [8, -34, 16, -43], [24, -36, 32, -44], [28, -84, 10, -106]], black ? BLACK : PONCHO, { edge });
      if (!black) { q.shape([[-25.5, -73], [0, -62, 25, -73], [28, -63], [0, -51, -29.5, -62]], STRIPE, { line: 2 }); star(q, 0, -80, 7, GOLD, 0, 4, 0.4, 2); }
      q.at(4, -108, sway * 0.012 - hurt * 0.2, 1, 1, () => {
        for (const s of [-13, 5]) { q.shape([[s - 6, -26], [s - 12, -62, s - 1, -66], [s + 11, -50, s + 9, -26]], fur, { edge }); q.shape([[s - 1, -32], [s - 4, -52, s, -56], [s + 6, -46, s + 5, -32]], black ? BLACK : STRIPE, { line: 0 }); }
        q.shape([[-22, -18], [-20, -40, 6, -38], [20, -34, 26, -26], [44, -20, 52, -14], [55, -6, 48, -3], [28, 0, 14, 4], [-14, 8, -22, -18]], fur, { edge });
        q.shape([[26, -11], [44, -12, 50, -5], [28, 1, 14, 4], [-6, 5, -12, -4], [8, -12, 26, -11]], pale, { line: 2, edge });
        q.oval(50, -14, 5.4, 5, black ? WHITE : LINE, { line: 0 });
        if (black) { for (const d of [-1, 1]) q.shape([[6, -22 - 5 * d], [16, -22 + 5 * d]], null, { line: 3, close: false, edge: WHITE }); }
        else { q.shape([[5, -28], [20, -26, 21, -20], [12, -15, 5, -20]], GOLD, { line: 2.4 }); q.oval(15, -21.5, 2.2, 3.4, LINE, { line: 0 }); q.shape([[0, -33 + 2 * sly], [12, -30, 23, -24]], null, { line: 3.8, close: false }); q.shape([[44, -3], [32, 6, 18, 0]], null, { line: 2.4, close: false }); star(q, 35, 0, 3.4, WHITE, 0.4, 3, 0.4, 1.6); }
        q.shape([[-20, 0], [0, 14, 20, 3], [14, 18, -2, 22], [-14, 16, -20, 0]], black ? BLACK : BAND, { line: 2.6, edge });
      });
    });
  }
  function barrel(q, x, y) {
    q.shape([[x - 34, y - 84], [x - 46, y - 42, x - 34, y], [x, y + 9, x + 34, y], [x + 46, y - 42, x + 34, y - 84], [x, y - 76, x - 34, y - 84]], [0.5, 0.18, 0.8]);
    for (const k of [-18, 0, 18]) q.shape([[x + k, y - 80], [x + k * 1.35, y - 40, x + k, y + 4]], null, { line: 2, close: false });
    for (const [d, w] of [[-66, 40], [-18, 40]]) q.shape([[x - w, y + d - 6], [x, y + d + 3, x + w, y + d - 6], [x + w, y + d + 4], [x, y + d + 13, x - w, y + d + 4]], [0.25, 0.7, 0], { line: 2.4 });
  }
  function bomb(q, x, y, t, turn = 0) {
    q.at(x, y, turn, 1, 1, () => {
      q.shape([[4, -12], [14, -24, 20, -20]], null, { line: 3.4, close: false, edge: [0.5, 0.3, 0.8] });
      star(q, 21, -21, 9 + 3 * Math.sin(t * 60), [0.35, 0, 1], t * 25, 6, 0.4, 2);
      q.oval(0, 0, 14, 14, BLACK, { line: 2.4 }); q.shape([[1, -16], [9, -13], [6, -7], [-2, -10]], BLACK, { line: 2 }); q.oval(-5, -5, 4, 2.6, WHITE, { turn: -0.7, line: 0 });
    });
  }
  function blast(q, x, y, age) {
    if (age < 0 || age > 0.9) return;
    const grow = 1 - Math.exp(-age * 26), fade = smooth((age - 0.16) / 0.5), r = 86 * grow * (1 - fade);
    for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + 0.3, d = (60 + 26 * U.hash(k, 3)) * grow * (1 + age * 0.5), s = (24 + 12 * U.hash(k, 5)) * (1 - smooth((age - 0.25) / 0.6)); if (s > 1) q.oval(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86 - age * 34, s, s, k % 3 ? WHITE : [0.12, 0.12, 0.1], { line: 2.6 }); }
    if (r > 3) { star(q, x, y, r * 1.12, [0.8, 0.05, 0.9], 0.2, 12, 0.66, 3.4); star(q, x, y, r * 0.76, GOLD, 0.45, 11, 0.62, 2.4); star(q, x, y, r * 0.4, WHITE, 0.1, 9, 0.6, 0); }
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.1, d = 92 + age * 210; if (age < 0.28) q.shape([[x + Math.cos(a) * d, y + Math.sin(a) * d], [x + Math.cos(a) * (d + 26), y + Math.sin(a) * (d + 26)]], null, { line: 4 * (1 - age / 0.28), close: false }); }
  }

  // ---------------------------------------------------------------- the desert, printed once in all three inks
  const GROUND = 336, YOU = [150, GROUND], THEM = [506, GROUND - 4];
  function desert(ctx) {
    const q = new Pen(ctx, 2), sky = ctx.createLinearGradient(0, 0, 0, 290);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    [[0, [0.62, 0.05, 0.1]], [0.45, [0.36, 0, 0.45]], [1, [0.06, 0, 0.75]]].forEach(([at, c]) => sky.addColorStop(at, q.ink(c)));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 300);
    for (let k = 0; k < 24; k++) { const a = -Math.PI * k / 24, w = 0.032; q.shape([[322, 232], [322 + Math.cos(a - w) * 620, 232 + Math.sin(a - w) * 620], [322 + Math.cos(a + w) * 620, 232 + Math.sin(a + w) * 620]], [0.26, 0, 0.75], { line: 0 }); }
    q.oval(322, 226, 82, 82, [0.95, 0, 0.55], { line: 0 }); for (const [y, h] of [[196, 3], [212, 5], [229, 7], [248, 10]]) { ctx.fillStyle = q.ink([0.2, 0, 0.75]); ctx.fillRect(236, y, 172, h); }
    for (const [x, y, s] of [[86, 92, 1], [500, 66, 1.2], [388, 128, 0.6]]) q.shape([[x - 60 * s, y], [x - 50 * s, y - 14 * s, x - 30 * s, y - 12 * s], [x - 22 * s, y - 34 * s, x + 4 * s, y - 24 * s], [x + 26 * s, y - 34 * s, x + 32 * s, y - 13 * s], [x + 58 * s, y - 16 * s, x + 64 * s, y]], [0.02, 0, 0.1], { line: 0 });
    const mesa = (points, c, shade) => { q.shape(points, c, { line: 0 }); ctx.save(); ctx.clip(); for (let k = 0; k < 70; k++) { const x = (k * 37) % 660; ctx.fillStyle = q.ink(shade); ctx.fillRect(x, 60, 3 + (k * 7) % 9, 300); } ctx.restore(); };
    mesa([[0, 270], [0, 176], [38, 170], [44, 150], [96, 146], [104, 172], [130, 178], [150, 214], [196, 226], [230, 270]], [0.55, 0.3, 0.12], [0.7, 0.42, 0.1]);
    mesa([[404, 270], [430, 222], [462, 214], [470, 158], [492, 150], [548, 152], [556, 178], [584, 182], [596, 160], [640, 158], [640, 270]], [0.55, 0.3, 0.12], [0.7, 0.42, 0.1]);
    q.shape([[0, 262], [120, 250, 260, 264], [420, 276, 640, 258], [640, VIEW], [0, VIEW]], [0.3, 0.1, 0.62], { line: 0 });
    q.shape([[0, 292], [180, 276, 340, 290], [520, 302, 640, 286], [640, VIEW], [0, VIEW]], [0.14, 0, 0.66], { line: 0 });
    for (let k = 0; k < 90; k++) { const y = 296 + 84 * U.hash(k, 1) ** 1.3, x = U.hash(k, 2) * W, s = (y - 270) / 40; ctx.fillStyle = q.ink([0.5, 0.16, 0.7]); ctx.fillRect(x, y, 14 * s, 1.6 * s * 0.6); }
    const cactus = (x, y, s) => { const c = [0.02, 0.72, 0.62], arm = (pts) => { ctx.beginPath(); ctx.moveTo(x + pts[0][0] * s, y + pts[0][1] * s); for (const p of pts.slice(1)) ctx.quadraticCurveTo(x + p[0] * s, y + p[1] * s, x + p[2] * s, y + p[3] * s); }; for (const [w, tone] of [[1, LINE], [0, c]]) { ctx.strokeStyle = q.ink(tone); for (const [pts, wide] of [[[[0, 0], [0, -50, 0, -96]], 19], [[[0, -36], [-30, -34, -28, -68]], 12], [[[0, -26], [30, -26, 27, -56]], 12]]) { ctx.lineWidth = wide * s + w * 5; arm(pts); ctx.stroke(); } } ctx.lineWidth = 1.8; ctx.strokeStyle = q.ink([0.1, 1, 0.3]); for (const d of [-4, 3]) { arm([[d, -4], [d, -50, d, -94]]); ctx.stroke(); } };
    cactus(38, 322, 1.05); cactus(606, 300, 0.7); cactus(262, 276, 0.32); cactus(410, 280, 0.24);
    q.shape([[566, 372], [574, 350, 598, 354], [620, 344, 634, 372]], [0.5, 0.35, 0.3]); q.shape([[236, 380], [242, 366, 258, 368], [270, 364, 276, 380]], [0.5, 0.35, 0.3]);
    ctx.fillStyle = '#000'; ctx.fillRect(0, VIEW, W, H - VIEW); ctx.fillStyle = q.ink([1, 1, 0]); ctx.fillRect(0, VIEW, W, 2.5);
  }

  // ---------------------------------------------------------------- the press
  const PRESS = `varying vec2 vAt; uniform sampler2D uBack, uPlate; uniform vec2 uSize; uniform float uTop, uSharp;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float dots(float d, vec2 p, float turn) {
      float c = cos(turn), s = sin(turn); vec2 q = mat2(c, -s, s, c) * p * 1.85; float at = 0.5 + 0.25 * (cos(q.x) + cos(q.y));
      return smoothstep(-uSharp, uSharp, d - mix(0.05, 0.93, at)) * smoothstep(0.0, 0.04, d);
    }
    void main() {
      vec2 p = vec2(vAt.x, 1.0 - vAt.y) * uSize, off = vec2(1.1, -0.7) / uSize; vec2 back = vAt;
      vec3 one = texture2D(uBack, back).rgb, two = texture2D(uBack, back + off).rgb; vec4 a = vec4(0.0), b = vec4(0.0);
      if (p.y < uTop) { vec2 q = vec2(p.x / uSize.x * 0.5, 1.0 - p.y / uTop); a = texture2D(uPlate, q); b = texture2D(uPlate, vec2(min(q.x + off.x * 0.5, 0.4995) + 0.5, q.y)); }
      float pink = one.r * (1.0 - a.a) + a.r, blue = two.g * (1.0 - b.a) + b.r, sun = one.b * (1.0 - max(a.a, b.a)) + (a.g + b.g) * 0.5;
      float grain = noise(p * 1.7) * 0.6 + hash(floor(p * 2.0)) * 0.4, worn = 1.0 - 0.34 * smoothstep(0.62, 1.0, grain) - 0.10 * noise(p * 0.05);
      vec3 paper = vec3(0.957, 0.925, 0.858) * (0.985 + 0.03 * noise(p * vec2(0.9, 0.25)));
      vec3 c = paper * mix(vec3(1.0), vec3(1.0, 0.82, 0.24), dots(sun, p, 0.0) * worn);
      c *= mix(vec3(1.0), vec3(0.965, 0.30, 0.41), dots(pink, p, 1.3) * worn); c *= mix(vec3(1.0), vec3(0.15, 0.44, 0.83), dots(blue, p, 0.26) * worn);
      gl_FragColor = vec4(c, 1.0);
    }`;
  let press = null;
  function open() {
    if (press || !T) return press;
    const r = GL.get('default'); if (!r) return null;
    const back = document.createElement('canvas'), plate = document.createElement('canvas'), k = 2; back.width = W * k; back.height = H * k;
    const b = back.getContext('2d'); b.scale(k, k); desert(b);
    const texture = (canvas) => Object.assign(new T.CanvasTexture(canvas), { generateMipmaps: false, minFilter: T.LinearFilter, premultiplyAlpha: true });
    const material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PRESS, depthTest: false, uniforms: { uBack: { value: texture(back) }, uPlate: { value: texture(plate) }, uSize: { value: new T.Vector2(W, H) }, uTop: { value: VIEW }, uSharp: { value: 0.2 } } });
    const scene = new T.Scene(), sheet = new T.Mesh(new T.PlaneGeometry(2, 2), material); sheet.frustumCulled = false; scene.add(sheet);
    press = { plate, ctx: plate.getContext('2d'), material, scene, camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scale: 0 };
    return press;
  }

  // ---------------------------------------------------------------- one try, seen by one of the two machines
  const arc = (a, b, u, high) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 4 * high * u * (1 - u)];
  const HAND = [462, 210], CHEST = [YOU[0] + 18, YOU[1] - 58], FACE = [THEM[0] - 6, THEM[1] - 112];
  const rise = (S, t) => smooth((t - S.up[0]) / 0.09) * (1 - smooth((t - S.up[1]) / 0.07));

  function scene(q, S, host, t) {
    const { ctx } = q, wall = S.wall, r = S.ping / 1000, late = (a) => a != null && t >= a;
    if (!S.role) {
      const p = S.press == null ? null : shield(S.rule, r, S.press, S.blast), end = S.blast, out = p?.safe;
      const start = p && (host ? p.host : p.press), on = p && (host ? p.hostOn : p.youOn), told = host || S.rule || !p ? end : end + 0.17, dead = !out && late(told);
      coyote(q, ...THEM, { t: wall, arm: t < S.throwAt + 0.16 ? clamp((t - S.throwAt + 0.2) / 0.28, 0, 1) : null, holds: t < S.throwAt, sly: 1 });
      const guarded = !dead && start != null && late(on) && t < on + HOLD; if (guarded) blast(q, CHEST[0] + 26, CHEST[1], t - end);
      if (dead) {
        const a = t - told, x = YOU[0] - 92 * smooth(a / 0.7), y = YOU[1] - 420 * a * Math.max(0, 0.62 - a) * (a < 0.62 ? 1 : 0);
        hat(q, YOU[0] + 40 * a, YOU[1] - 120 - 300 * a + 330 * a * a, a * 9); ball(q, x, Math.min(y, YOU[1]), { solid: false, burnt: true, turn: -7 * smooth(a / 0.8), t: wall });
      } else if (start != null && late(start)) {
        const gone = on + HOLD, solid = late(on) && t < gone, back = late(gone) ? smooth((t - gone) / 0.12) : 0;
        if (solid) ball(q, ...YOU, { solid: true, t: wall, turn: late(end) ? Math.sin((t - end) * 40) * 0.12 * Math.exp(-(t - end) * 6) : 0 });
        else if (back > 0) { if (back < 0.5) ball(q, ...YOU, { solid: false, t: wall }); else sheriff(q, ...YOU, { t: wall, tuck: 2 - back * 2, glad: out && late(end) ? 1 : 0 }); }
        else if (t < start + WIND * 0.7) sheriff(q, ...YOU, { t: wall, tuck: smooth((t - start) / (WIND * 0.7)) }); else ball(q, ...YOU, { solid: false, t: wall });
      } else sheriff(q, ...YOU, { t: wall });
      if (t >= S.throwAt && t < end) { const u = (t - S.throwAt) / (end - S.throwAt); bomb(q, ...arc(HAND, CHEST, u, 96), wall, -u * 9); }
      if (!host && S.stage === 'live' && t >= S.throwAt && t < end && S.press == null) { const u = (end - t) / (end - S.throwAt); ctx.setLineDash([9, 8]); q.oval(YOU[0] + 6, YOU[1] - 62, 66 + 120 * u, 66 + 120 * u, null, { line: 4, edge: [1, 0.2, 0] }); ctx.setLineDash([]); }
      if (!guarded) blast(q, CHEST[0] + 26, CHEST[1], t - end);
    } else {
      const p = S.press == null ? null : toss(S.rule, r, S.press), arm = p && (host ? p.host : p.arm), out = p && (host ? p.hostOut : p.youOut), land = p && (host ? p.hostLand : p.youLand);
      const struck = land != null && late(land) && rise(S, land) > 0.5, up = struck ? 1 : rise(S, t), age = land == null ? -1 : t - land;
      ctx.save(); ctx.beginPath(); ctx.rect(THEM[0] - 130, 0, 300, THEM[1] - 76); ctx.clip(); if (up > 0.02) coyote(q, THEM[0], THEM[1] - 14 + (1 - up) * 118 - (struck ? 60 * Math.max(0, age * 4 * (1 - age * 1.6)) : 0), { t: wall, high: up * 0.98, hurt: struck ? 1 : 0 }); ctx.restore();
      barrel(q, ...THEM);
      const swing = arm != null && late(arm) ? (t - arm) / SWING : 0; sheriff(q, ...YOU, { t: wall, swing: Math.min(swing, 1.7), holds: !(arm != null && t >= arm + SWING) });
      if (out != null && t >= out && t < land) { const u = (t - out) / FLIGHT; bomb(q, ...arc(handOf(...YOU, 1), FACE, u, 116), wall, u * 9); }
      if (land != null) blast(q, FACE[0], FACE[1] + (struck ? 0 : 20), age);
    }
  }

  function print(ctx, S) {
    if (!open()) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); return; }
    const k = Math.min(ctx.getTransform().a || 1, 1.75), { plate, ctx: c } = press;
    if (press.scale !== k) { press.scale = k; plate.width = Math.round(W * 2 * k); plate.height = Math.round(VIEW * k); press.material.uniforms.uPlate.value.dispose(); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, plate.width, plate.height);
    const jolt = S.jolt * 7;
    for (const side of [0, 1]) {
      c.setTransform(k, 0, 0, k, side * W * k, 0); c.save(); c.beginPath(); c.rect(0, 0, W, VIEW); c.clip(); c.lineJoin = c.lineCap = 'round';
      c.translate(Math.sin(S.wall * 71) * jolt, Math.cos(S.wall * 83) * jolt);
      scene(new Pen(c, side), S, side === 1 && S.stage !== 'live', S.t); c.restore();
    }
    press.material.uniforms.uPlate.value.needsUpdate = true; press.material.uniforms.uSharp.value = clamp(0.34 / (ctx.getTransform().a || 1), 0.1, 0.4);
    GL.render(ctx, press.scene, press.camera, 0, 0, W, H);
  }

  // ---------------------------------------------------------------- the paper under the picture
  const LEFT = 132, RIGHT = W - 22, ROWS = [VIEW + 40, VIEW + 94], TICKETS = [0, 1, 2].map((k) => [14 + k * 206, VIEW + 128, 200, 64]), ROLES = [[14, VIEW + 206, 118, 56], [138, VIEW + 206, 118, 56]], BAR = { x: 300, y: VIEW + 246, w: 316, most: 300 };
  const inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  function span(S) { const p = S.role && S.press != null ? S.press : null; return S.role ? [(p ?? S.up[0]) - 0.1, (p ?? S.up[0]) + SWING + FLIGHT + S.ping / 1000 + 0.12] : [Math.min(S.press ?? 9, S.blast - 0.24) - 0.05, S.blast + 0.2]; }
  const say = (ctx, text, x, y, size = 15, color = DARK, align = 'left', weight = 650) => { ctx.font = U.font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); return ctx.measureText(text).width; };

  function chart(ctx, S) {
    const [t0, t1] = span(S), X = (t) => LEFT + (clamp(t, t0, t1) - t0) / (t1 - t0) * (RIGHT - LEFT), r = S.ping / 1000, seen = S.stage === 'live' ? S.t : Infinity;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.lineCap = 'round';
    ROWS.forEach((y, k) => { ctx.fillStyle = k ? BLUE : PINK; ctx.beginPath(); ctx.arc(24, y - 1, 7, 0, TAU); ctx.fill(); say(ctx, k ? 'The host' : 'Your screen', 38, y + 4, 15); ctx.strokeStyle = k ? BLUE : PINK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(LEFT, y); ctx.lineTo(RIGHT, y); ctx.stroke(); });
    const block = (row, a, b, kind, label) => {
      b = Math.min(b, seen); if (b <= a || a > t1) return; const x = X(a), w = X(b) - x, y = ROWS[row] - 11, tone = row ? BLUE : PINK;
      if (kind === 'solid') { ctx.fillStyle = tone; ctx.fillRect(x, y, w, 22); } else { ctx.fillStyle = `${tone}30`; ctx.fillRect(x, y, w, 22); ctx.strokeStyle = tone; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, 22); ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, 22); ctx.clip(); for (let q = x - 20; q < x + w; q += 7) { ctx.beginPath(); ctx.moveTo(q, y + 22); ctx.lineTo(q + 18, y); ctx.stroke(); } ctx.restore(); }
      if (label && ctx.measureText(label).width < w - 8) { ctx.globalCompositeOperation = 'source-over'; if (kind !== 'solid') { const n = ctx.measureText(label).width + 10; ctx.fillStyle = PAPER; ctx.fillRect(x + w / 2 - n / 2, y + 3, n, 16); } say(ctx, label, x + w / 2, ROWS[row] + 5, 14, kind === 'solid' ? PAPER : DARK, 'center'); ctx.globalCompositeOperation = 'multiply'; }
    };
    ctx.font = U.font(14, 650);
    const burst = (row, t, tone) => { if (t > seen || t > t1) return; const x = X(t), y = ROWS[row]; ctx.fillStyle = tone; ctx.beginPath(); for (let k = 0; k < 20; k++) { const a = k / 20 * TAU, d = k % 2 ? 8 : 16; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } ctx.fill(); };
    if (S.press != null && S.press <= seen) {
      const p = S.role ? toss(S.rule, r, S.press) : shield(S.rule, r, S.press, S.blast);
      if (S.role) {
        block(0, p.arm, p.arm + SWING, 'wind', 'arm'); block(1, p.host, p.hostOut, 'wind', 'arm'); block(0, p.youOut, p.youLand, 'solid', 'bomb'); block(1, p.hostOut, p.hostLand, 'solid', 'bomb');
        if (S.rule === 2 && r > 0.03) { const a = p.press + SWING; if (seen > a) { ctx.setLineDash([3, 5]); ctx.strokeStyle = PINK; ctx.lineWidth = 2.5; ctx.strokeRect(X(a) + 2, ROWS[0] - 10, Math.max(1, X(Math.min(p.youOut, seen)) - X(a) - 4), 20); ctx.setLineDash([]); } }
        burst(0, p.youLand, PINK); burst(1, p.hostLand, BLUE);
      } else {
        block(0, p.press, p.press + WIND, 'wind', S.ping > 140 ? '' : 'wind-up'); block(1, p.host, p.hostOn, 'wind', S.rule === 2 ? 'wind-up' : ''); block(0, p.youOn, p.youOn + HOLD, 'solid', 'shield'); block(1, p.hostOn, p.hostOn + HOLD, 'solid', 'shield');
      }
      const a = X(S.press), b = X(Math.min(p.host, seen)), y0 = ROWS[0] + 13, y1 = ROWS[1] - 13, u = r ? clamp((Math.min(p.host, seen) - S.press) / r, 0, 1) : 1;
      ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a, y0); ctx.lineTo(b, lerp(y0, y1, u)); ctx.stroke(); if (u > 0.999) { const w = Math.atan2(y1 - y0, b - a); ctx.fillStyle = DARK; ctx.beginPath(); ctx.moveTo(b, y1 + 2); ctx.lineTo(b - 10 * Math.cos(w - 0.4), y1 - 10 * Math.sin(w - 0.4)); ctx.lineTo(b - 10 * Math.cos(w + 0.4), y1 - 10 * Math.sin(w + 0.4)); ctx.fill(); }
      if (u > 0.999 && S.ping) say(ctx, `${S.ping} ms`, (a + b) / 2 + 12 + S.ping * 0.02, (y0 + y1) / 2 + 1, 13.5);
      ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(a, ROWS[0], 5.5, 0, TAU); ctx.fill(); say(ctx, S.role ? 'throw' : 'press', a, ROWS[0] - 16, 13.5, DARK, 'center');
    }
    if (!S.role && S.blast <= seen) { const x = X(S.blast); ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.moveTo(x, ROWS[0] - 12); ctx.lineTo(x, ROWS[1] + 12); ctx.stroke(); ctx.setLineDash([]); burst(0, S.blast, PINK); burst(1, S.blast, BLUE); say(ctx, 'bomb', x, ROWS[0] - 19, 13.5, DARK, 'center'); }
    if (S.t > t0 && S.t < t1) { const x = X(S.t); ctx.fillStyle = DARK; ctx.fillRect(x - 1.25, ROWS[0] - 14, 2.5, ROWS[1] - ROWS[0] + 28); ctx.beginPath(); ctx.moveTo(x - 7, ROWS[1] + 22); ctx.lineTo(x + 7, ROWS[1] + 22); ctx.lineTo(x, ROWS[1] + 12); ctx.fill(); }
    ctx.restore();
  }

  function controls(ctx, S) {
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    const box = ([x, y, w, h], on, hot) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); if (on) { ctx.fillStyle = DARK; ctx.fill(); } else if (hot) { ctx.fillStyle = '#1d235018'; ctx.fill(); } ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.stroke(); };
    TICKETS.forEach((b, k) => {
      const on = S.rule === k, score = S.score[S.role][k]; box(b, on, S.hover === k); ctx.globalCompositeOperation = 'source-over';
      say(ctx, RULES[S.role][k][0], b[0] + 14, b[1] + 26, 16, on ? PAPER : DARK, 'left', 700); const text = S.role ? RULES[1][k][1] : score.right ? `in time ${score.right}, lived ${score.lived}` : RULES[0][k][1];
      say(ctx, text, b[0] + 14, b[1] + 47, 14, on ? '#c9cbe4' : QUIET, 'left', 550); ctx.globalCompositeOperation = 'multiply';
    });
    ['Shield', 'Throw'].forEach((name, k) => { box(ROLES[k], S.role === k, S.hover === 3 + k); ctx.globalCompositeOperation = 'source-over'; say(ctx, name, ROLES[k][0] + 59, ROLES[k][1] + 34, 16, S.role === k ? PAPER : DARK, 'center', 700); ctx.globalCompositeOperation = 'multiply'; });
    const w = say(ctx, 'Round trip ', BAR.x - 14, BAR.y - 20, 16, DARK, 'left', 700); say(ctx, `${S.ping} ms`, BAR.x - 14 + w, BAR.y - 20, 16, DARK, 'left', 700);
    const x = BAR.x + S.ping / BAR.most * BAR.w; ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(BAR.x + BAR.w, BAR.y); ctx.stroke(); for (let k = 0; k <= 6; k++) { ctx.lineWidth = 2; const at = BAR.x + k / 6 * BAR.w; ctx.beginPath(); ctx.moveTo(at, BAR.y - 5); ctx.lineTo(at, BAR.y + 5); ctx.stroke(); }
    ctx.restore(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(x, BAR.y, 14, 0, TAU); ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = S.drag === 'ping' ? BLUE : PINK; ctx.beginPath(); ctx.arc(x, BAR.y, 7.5, 0, TAU); ctx.fill();
  }

  // What the try showed, in the words of each machine.
  function result(S) {
    if (S.press == null) return S.role ? null : ['No shield', 'Hit'];
    const r = S.ping / 1000;
    if (S.role) { const p = toss(S.rule, r, S.press), you = rise(S, p.youLand) > 0.5, host = rise(S, p.hostLand) > 0.5; return S.rule === 1 && r > 0.02 ? [you ? 'It hit' : 'It missed', host ? 'It hit' : 'It missed'] : S.rule === 0 ? [r ? `Arm starts ${S.ping} ms late` : 'Arm starts at once', host ? 'It hit' : 'It missed'] : ['Arm starts at once', host ? 'It hit' : 'It missed']; }
    const p = shield(S.rule, r, S.press, S.blast); if (p.safe) return ['Safe', 'Safe'];
    return [S.rule === 0 && p.claim ? 'Shield is up' : p.claim ? 'Pressed in time' : S.press + WIND > S.blast ? 'Pressed too late' : 'Pressed too early', 'Hit'];
  }
  function stamps(ctx, S) {
    const after = S.role ? S.press != null && S.t > toss(S.rule, S.ping / 1000, S.press).youLand : S.t > S.blast, live = S.stage === 'live', said = result(S);
    const stamp = (x, y, text, tone, turn) => { ctx.save(); ctx.font = U.font(23, 800); const w = ctx.measureText(text).width + 30; ctx.translate(x, y); ctx.rotate(turn); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(0, 0, w, 40, 6); ctx.fill(); ctx.strokeStyle = tone; ctx.lineWidth = 3.5; ctx.stroke(); say(ctx, text, 15, 28, 23, tone, 'left', 800); ctx.restore(); return w; };
    if (live) { if (!S.role && S.press == null && S.t > S.blast) stamp(16, 14, 'No shield', DARK, -0.025); return; }
    if (!after || !said) { stamp(16, 14, 'Again, on both machines', DARK, 0); return; }
    const w = stamp(16, 14, said[0], '#d32a4c', -0.02); stamp(28 + w, 14, `Host: ${said[1].toLowerCase()}`, '#1a5cbd', 0.015);
  }

  // ---------------------------------------------------------------- the demo
  const TOUR = [[0, 1, 80], [0, 2, 80], [0, 0, 80], [1, 2, 120], [1, 1, 120], [1, 0, 120], [0, 2, 220]];
  function begin(S) {
    S.stage = 'live'; S.t = 0; S.press = null; S.throwAt = 0.42 + 0.35 * S.random(); S.blast = S.throwAt + 0.86; S.jolt = 0; S.counted = false; S.rest = 0; S.held = 0;
    S.up = [0.5 + 0.3 * S.random(), 0]; S.up[1] = S.up[0] + (S.mine ? 1.05 : 0.98); S.boom = [false, false];
  }
  const landing = (S) => (S.role ? (S.press == null ? S.up[1] : Math.max(toss(S.rule, S.ping / 1000, S.press).youLand, toss(S.rule, S.ping / 1000, S.press).hostLand)) : S.blast);

  define('who-shot-first', {
    h: H, params: [], hint: 'Tap the picture to raise the shield as late as you dare. Then watch the same moment on both machines.', watch: 'The button is pressed in time, but the press needs a moment to reach the host, and there the bomb lands first. Watch the same moment on both machines. Of the three ways to settle it, the one that shipped shortens the wind-up on the host.',
    modelNote: 'The three-frame wind-up (100 ms) and the three versions follow the talk about Halo: Reach. The throws in the first two versions were its made-up examples. The live try runs at half speed, the replay slower still. Times on both rows are when they reach your screen, so the whole round trip shows up on the way to the host. How long the shield and the flight last is made up.',
    play: { controls: 'tap the picture to shield', tap: 'Press' },
    init() { const S = { wall: 0, random: U.rng(12), role: 0, rule: 1, ping: 80, step: 0, mine: false, hover: null, drag: null, score: [0, 1].map(() => [0, 1, 2].map(() => ({ right: 0, lived: 0 }))) }; begin(S); return S; },
    dispose() {},
    update(S, dt, P, I) {
      const m = I.mouse; S.wall += dt * (S.stage === 'live' ? 1 : 0.35); S.jolt *= Math.exp(-7 * dt);
      const zone = !m.inside ? null : TICKETS.findIndex((b) => inside(b, m)); S.hover = zone === -1 ? (inside(ROLES[0], m) ? 3 : inside(ROLES[1], m) ? 4 : null) : zone;
      const set = (role, rule, ping) => { S.role = role; S.rule = rule; S.ping = ping; S.mine = true; begin(S); };
      const key = (code) => !I.auto && I.pressed.has(code); let push = key('Space') || key('Enter');
      if (key('ArrowUp') || key('ArrowDown')) set(S.role, (S.rule + (key('ArrowUp') ? 2 : 1)) % 3, S.ping);
      if (key('ArrowLeft') || key('ArrowRight')) set(S.role, S.rule, clamp(S.ping + (key('ArrowLeft') ? -20 : 20), 0, BAR.most));
      if (m.clicked && !I.auto) {
        if (S.hover != null) { if (S.hover < 3) set(S.role, S.hover, S.ping); else set(S.hover - 3, S.rule, S.ping); }
        else if (m.y > BAR.y - 24) S.drag = 'ping'; else if (m.y > VIEW && m.y < TICKETS[0][1] && S.stage !== 'live') S.drag = 'time'; else if (m.y < VIEW) push = true;
      }
      if (!m.down) S.drag = null;
      if (S.drag === 'ping') { const ping = Math.round(clamp((m.x - BAR.x) / BAR.w, 0, 1) * 30) * 10; if (ping !== S.ping) { S.ping = ping; S.mine = true; if (S.stage === 'live') begin(S); else S.t = span(S)[0]; } }
      if (S.drag === 'time') { const [a, b] = span(S); S.t = lerp(a, b, clamp((m.x - LEFT) / (RIGHT - LEFT), 0, 1)); S.held = 1.2; }
      if (push) { if (S.stage !== 'live') { S.mine = true; begin(S); push = false; } else if (S.press == null && S.t > 0.12) S.press = S.t; }

      const r = S.ping / 1000;
      if (S.stage === 'live') {
        if (I.auto && S.press == null && S.t >= (S.role ? S.up[1] - SWING - FLIGHT - 0.03 : S.blast - WIND - 0.025)) S.press = S.t;
        S.t += dt * 0.5; const end = landing(S);
        if (S.t > end + 0.34) { S.stage = 'replay'; S.t = span(S)[0]; if (!S.role && S.press != null) { const p = shield(S.rule, r, S.press, S.blast), box = S.score[0][S.rule]; if (p.claim) { box.right++; if (p.safe) box.lived++; } } if (S.role && S.press == null) begin(S); }
      } else if ((S.held -= dt) <= 0 && S.drag !== 'time') {
        const past = S.t > landing(S) + 0.06; S.t += dt * (past ? 0.42 : S.role ? 0.24 : 0.145); if (S.t > landing(S) + 0.85) { S.t = landing(S) + 0.85; S.rest += dt; if (S.rest > 1.1) { if (I.auto && !S.mine) { S.step = (S.step + 1) % TOUR.length; [S.role, S.rule, S.ping] = TOUR[S.step]; } begin(S); } }
      }
      const p = S.role && S.press != null ? toss(S.rule, r, S.press) : null, booms = S.role ? [p?.youLand, S.stage === 'live' ? null : p?.hostLand] : [S.blast];
      booms.forEach((b) => { if (b != null && S.t >= b && S.t < b + 0.03) S.jolt = 1; });
    },
    draw(ctx, S) { print(ctx, S); chart(ctx, S); controls(ctx, S); stamps(ctx, S); },
  });
})();
