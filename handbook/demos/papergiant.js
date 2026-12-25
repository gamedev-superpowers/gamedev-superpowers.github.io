// needs: glow
// Ludonarrative alignment: a pop-up book about a giant in a flood. The page tells one story, the coins ask for a deed,
// and the book writes down what was really done. Change what the game pays for, or change the story, until they agree.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT } = Glow;
  const W = U.W, VIEW = 436, PANEL = 150, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const spring = (x) => { const u = clamp(x, 0, 1); return 1 - Math.cos(u * Math.PI * 2.4) * (1 - u) ** 2.2 * (1 - u * 0.2); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  const SERIF = 'Georgia, "Times New Roman", serif';

  // ---------------------------------------------------------------- the words
  const OPENING = {
    kind: 'Olm was a giant, and the kindest soul in the valley. One night, the river rose.',
    terror: 'Olm was a giant, and the terror of the whole valley. One night, the river rose.',
  };
  const LINES = {
    kind: {
      flat: ['Olm loved that house.', 'And that one.', 'The baker was a dear friend.', 'What a lovely roof it had been.', 'Olm only wanted to help.', 'Such gentle feet.', 'Every step was full of care.', 'Hush now, said Olm, to nobody.', 'How peaceful the valley was.'],
      saved: ['Up you come, said Olm.', 'There is room for one more.', 'Hold on to the beard.', 'Olm did not drop anyone.', 'The baker brought the bread.', 'Somebody fell asleep up there.', 'Mind the ears, said Olm.', 'Nobody was too heavy.', 'And the last one waved.'],
    },
    terror: {
      flat: ['CRUNCH went the first house.', 'The second one tried to hide.', 'The baker wept into the dough.', 'Olm did not wipe those feet.', 'Fear had a shoe size.', 'Roofs were only lids, said Olm.', 'Even the river backed away.', 'The dogs stopped barking.', 'Then there was nothing to crunch.'],
      saved: ['Tremble, said Olm, and mind your head.', 'It was a horribly soft beard.', 'The monster asked if they were warm.', 'Beware, said Olm. Slippery.', 'Dreadful. Everybody was fine.', 'The baker was fiercely tucked in.', 'Olm roared, very quietly.', 'What a cruel, dry hill.', 'The terror counted twice. All there.'],
    },
  };
  const END = {
    kind: { flat: (n) => `So kind Olm saved the valley, and all ${n} flat houses in it. The end.`, saved: () => 'In the morning they called the hill Olm. The end.', none: () => 'Olm felt for them deeply, and stood there. The end.' },
    terror: { flat: (n) => `${n} houses, and not one lid left on. Lock your doors. The end.`, saved: () => 'Nobody has ever been so frightened and so dry. The end.', none: () => 'The terror of the valley looked at the river. The end.' },
  };
  const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

  // ---------------------------------------------------------------- the page
  const TOWN = [[-4.05, -1.55, 0], [-2.7, -2.0, 1], [-1.35, -1.6, 2], [0.15, -2.05, 0], [1.45, -1.65, 1], [-3.35, -0.15, 1], [-1.95, 0.05, 0], [-0.45, -0.2, 1], [1.05, 0.05, 2]];
  const HILL = [3.85, -1.15], FOOT = [2.75, -0.35], HOME = [-0.3, 0.95], LONG = 26;
  const seat = (k) => { const ring = k < 5 ? 0 : 1, a = ring ? 2.6 - (k - 5) * 0.72 : 2.85 - k * 0.6, r = [1.02, 0.6][ring]; return [HILL[0] + Math.cos(a) * r, [0.44, 0.68][ring], HILL[1] + Math.sin(a) * r * 0.9]; };

  // ---------------------------------------------------------------- cut paper
  // Cuts a closed outline into triangles.
  function cut(points) {
    const area = points.reduce((sum, [x, y], k) => { const [p, q] = points[(k + 1) % points.length]; return sum + x * q - p * y; }, 0), list = area > 0 ? [...points] : [...points].reverse(), out = [];
    const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = 0;
    while (list.length > 2 && guard++ < 999) for (let k = 0; k < list.length; k++) {
      const a = list[(k + list.length - 1) % list.length], b = list[k], c = list[(k + 1) % list.length]; if (list.length > 3 && side(a, b, c) <= 1e-9) { if (k === list.length - 1) list.splice(k, 1); continue; }
      if (list.some((p) => p !== a && p !== b && p !== c && side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0)) { if (k === list.length - 1) list.splice(k, 1); continue; }
      out.push([a, b, c]); list.splice(k, 1); break;
    }
    return out;
  }
  // A round outline through a few points.
  const round = (points, n = 6) => points.flatMap((b, k) => { const L = points.length, a = points[(k + L - 1) % L], c = points[(k + 1) % L], d = points[(k + 2) % L]; return Array.from({ length: n }, (_, j) => { const t = j / n; return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)); }); });
  const oval = (x, y, a, b, n = 20) => Array.from({ length: n }, (_, k) => [x + Math.cos(k / n * TAU) * a, y + Math.sin(k / n * TAU) * b]);
  class Paper extends Glow.Solid {
    // An outline standing upright at depth z, with the pale edge that thick paper has.
    card(points, tint, z = 0, { thick = 0.045, glow = 0, edge } = {}) {
      const pale = edge || tint.map((v) => lerp(v, 0.8, 0.45)), a = z + thick / 2, b = z - thick / 2;
      for (const t of cut(points)) { for (const [x, y] of t) this.push([x, y, a], [0, 0, 1], tint, glow); for (const [x, y] of [...t].reverse()) this.push([x, y, b], [0, 0, -1], tint, glow); }
      const turn = points.reduce((sum, [x, y], k) => { const [p, q] = points[(k + 1) % points.length]; return sum + x * q - p * y; }, 0) > 0 ? 1 : -1;
      points.forEach(([x, y], k) => { const [p, q] = points[(k + 1) % points.length], l = Math.hypot(p - x, q - y) || 1, n = [(q - y) / l * turn, -(p - x) / l * turn, 0]; for (const v of turn > 0 ? [[x, y, a], [x, y, b], [p, q, b], [x, y, a], [p, q, b], [p, q, a]] : [[x, y, b], [x, y, a], [p, q, a], [x, y, b], [p, q, a], [p, q, b]]) this.push(v, n, pale, glow * 0.5); });
      return this;
    }
  }
  const INK = Object.fromEntries(Object.entries({
    page: '#f4e7cd', skin: '#8cbf62', skin2: '#6fa34c', beard: '#f58a35', beard2: '#dd6a24', cloth: '#3f6fb8', cloth2: '#2f5796', shirt: '#f7ead0', stripe: '#e2574c', boot: '#6b4030', nose: '#f2a08a', dark: '#2a2233', white: '#fffaf0', brass: '#ffc84a',
    hill: '#4f9a6d', hill2: '#6fb57a', hill3: '#97cb84', trunk: '#8a5a3c', leaf: '#3c8c63', leaf2: '#58a86a', night: '#2c3c78', night2: '#3f56a0', night3: '#6178c2', moon: '#ffeeb8', cloud: '#c9d4f2', water: '#2f8fc4', water2: '#2473ab', water3: '#4fb3d9', foam: '#eefaff', window: '#ffd873', door: '#7a4632',
    coral: '#ef6f5e', cream: '#f8dfae', mint: '#8fd0b8', plum: '#8a5a9c', brick: '#c4483f', slate: '#4a5d96', mustard: '#eeb23c', pink: '#f4a3b5',
  }).map(([k, v]) => [k, light(v)]));

  const WALLS = [[INK.cream, INK.coral], [INK.mint, INK.brick], [INK.pink, INK.slate], [INK.mustard, INK.plum], [INK.cream, INK.slate], [INK.coral, INK.plum], [INK.mint, INK.coral], [INK.pink, INK.brick], [INK.cream, INK.plum]];
  function house(kind, [wall, roof]) {
    const s = new Paper(), w = [0.56, 0.5, 0.44][kind], h = [0.72, 0.86, 1.15][kind], p = [0.5, 0.42, 0.72][kind], d = 0.36, shade = wall.map((v) => v * 0.62), low = roof.map((v) => v * 0.7);
    const gable = [[-w, 0], [w, 0], [w, h], [0, h + p], [-w, h]];
    s.card(gable, wall, d).card(gable, shade, -d);
    for (const x of [-1, 1]) { s.middle = [0, h / 2, 0]; s.face([[x * w, 0, d], [x * w, 0, -d], [x * w, h, -d], [x * w, h, d]], shade); const e = 0.13, k = p / w, a = [x * (w + e), h - e * k + 0.03], b = [0, h + p + 0.03]; s.middle = [0, h * 0.4, 0]; s.face([[a[0], a[1], d + 0.12], [a[0], a[1], -d - 0.1], [b[0], b[1], -d - 0.1], [b[0], b[1], d + 0.12]], roof); s.middle = [0, 9, 0]; s.face([[a[0], a[1] - 0.03, d + 0.12], [a[0], a[1] - 0.03, -d - 0.1], [b[0], b[1] - 0.03, -d - 0.1], [b[0], b[1] - 0.03, d + 0.12]], low); s.middle = [0, 0, 0]; }
    const e = 0.13, k = p / w; s.card([[-w - e, h - e * k + 0.04], [0, h + p + 0.04], [w + e, h - e * k + 0.04], [w + e, h - e * k - 0.07], [0, h + p - 0.08], [-w - e, h - e * k - 0.07]], INK.white, d + 0.13, { thick: 0.03 });
    const pane = (x, y, r) => { s.card([[x - r, y - r * 1.25], [x + r, y - r * 1.25], [x + r, y + r * 1.25], [x - r, y + r * 1.25]], INK.white, d + 0.035, { thick: 0.03 }); const q = r * 0.72; s.card([[x - q, y - q * 1.3], [x + q, y - q * 1.3], [x + q, y + q * 1.3], [x - q, y + q * 1.3]], INK.window, d + 0.055, { thick: 0.02, glow: 1.5 }); s.card([[x - 0.012, y - r], [x + 0.012, y - r], [x + 0.012, y + r], [x - 0.012, y + r]], INK.white, d + 0.07, { thick: 0.012 }); };
    const door = (x) => s.card([[x - 0.12, 0], [x + 0.12, 0], [x + 0.12, 0.32], ...oval(x, 0.32, 0.12, 0.1, 12).slice(1, 6), [x - 0.12, 0.32]], INK.door, d + 0.04, { thick: 0.03 });
    if (kind === 0) { door(-0.2); pane(0.22, 0.42, 0.12); s.card(oval(0, 0.92, 0.1, 0.1, 14), INK.window, d + 0.04, { thick: 0.03, glow: 1.3 }); }
    if (kind === 1) { door(0.18); pane(-0.2, 0.36, 0.1); pane(-0.2, 0.74, 0.1); pane(0.2, 0.74, 0.1); }
    if (kind === 2) { door(0); pane(0, 0.68, 0.11); s.card(oval(0, 1.18, 0.13, 0.13, 16), INK.white, d + 0.035, { thick: 0.03 }).card([[-0.012, 1.18], [0.012, 1.18], [0.012, 1.28], [-0.012, 1.28]], INK.dark, d + 0.06, { thick: 0.01 }).card([[0, 1.17], [0.07, 1.17], [0.07, 1.19], [0, 1.19]], INK.dark, d + 0.06, { thick: 0.01 }); }
    if (kind < 2) s.box(w * 0.55, h + p * 0.62, -0.08, 0.13, 0.42, 0.13, INK.brick, { bevel: 0.01 });
    return s.build();
  }
  function pine(tall, tint) { const s = new Paper(), out = [[-0.05, 0], [0.05, 0], [0.05, 0.2 * tall], [0.34, 0.2 * tall], [0.17, 0.46 * tall], [0.27, 0.46 * tall], [0.12, 0.72 * tall], [0.19, 0.72 * tall], [0, tall], [-0.19, 0.72 * tall], [-0.12, 0.72 * tall], [-0.27, 0.46 * tall], [-0.17, 0.46 * tall], [-0.34, 0.2 * tall], [-0.05, 0.2 * tall]]; s.card(out, tint); s.move(0, 0, 0, Math.PI / 2); s.card(out, tint.map((v) => v * 0.8)); return s.build(); }
  function person(k) {
    const s = new Paper(), coat = [INK.coral, INK.mustard, INK.cloth, INK.plum, INK.pink, INK.mint, INK.brick, INK.beard, INK.slate][k], skin = light(['#ffd9b0', '#8d5a3b', '#e9b184', '#c98a5b', '#ffe0c2'][k % 5]), hair = [INK.dark, INK.boot, INK.beard2, INK.white, INK.brass][(k * 3) % 5];
    s.card([[-0.15, 0], [0.15, 0], [0.09, 0.3], [-0.09, 0.3]], coat).card(oval(0, 0.41, 0.115, 0.12, 16), skin, 0.03).card([...oval(0, 0.45, 0.125, 0.115, 16).slice(0, 9), [-0.06, 0.45], [0.05, 0.46]], hair, 0.05, { thick: 0.03 });
    for (const x of [-0.04, 0.045]) s.card(oval(x, 0.40, 0.014, 0.018, 6), INK.dark, 0.06, { thick: 0.012 });
    if (k % 3 === 0) s.card([[-0.15, 0.51], [0.15, 0.51], [0.15, 0.54], [0.08, 0.54], [0.07, 0.66], [-0.07, 0.66], [-0.08, 0.54], [-0.15, 0.54]], coat, 0.055, { thick: 0.03 });
    return s.build();
  }
  const personArm = () => new Paper().card([[-0.028, 0], [0.028, 0], [0.034, 0.17], [0, 0.2], [-0.034, 0.17]], INK.white, 0, { thick: 0.03 }).build();
  function giant() {
    const part = () => new Paper(), brad = (s, x, y, z) => s.card(oval(x, y, 0.06, 0.06, 12), INK.brass, z, { thick: 0.03 });
    const leg = part().card(round([[-0.22, 0.12], [0.22, 0.12], [0.2, -0.5], [-0.2, -0.5]], 4), INK.cloth2).card(round([[-0.24, -0.38], [0.2, -0.38], [0.24, -0.56], [0.46, -0.66], [0.44, -0.84], [-0.24, -0.84]], 4), INK.boot, 0.035); brad(leg, 0, 0, 0.05);
    const body = part().card(round([[-0.56, 0.72], [-0.2, 0.6], [0.2, 0.6], [0.56, 0.72], [0.86, 1.25], [0.78, 1.85], [0.48, 2.35], [-0.48, 2.35], [-0.78, 1.85], [-0.86, 1.25]], 5), INK.shirt);
    for (let k = 0; k < 4; k++) { const y = 1.58 + k * 0.2, w = [0.8, 0.77, 0.68, 0.55][k]; body.card([[-w, y], [w, y], [w - 0.03, y + 0.08], [-w + 0.03, y + 0.08]], INK.stripe, 0.03, { thick: 0.02 }); }
    body.card(round([[-0.62, 0.7], [-0.2, 0.56], [0.2, 0.56], [0.62, 0.7], [0.88, 1.2], [0.8, 1.45], [0.42, 1.5], [0.36, 1.86], [-0.36, 1.86], [-0.42, 1.5], [-0.8, 1.45], [-0.88, 1.2]], 5), INK.cloth, 0.06).card([[-0.24, 1.2], [0.24, 1.2], [0.2, 1.52], [-0.2, 1.52]], INK.cloth2, 0.09, { thick: 0.03 });
    brad(body, -0.3, 1.76, 0.1); brad(body, 0.3, 1.76, 0.1);
    const arm = part().card(round([[-0.17, 0.14], [0.17, 0.14], [0.17, -0.42], [-0.15, -0.42]], 4), INK.shirt).card([[-0.17, -0.3], [0.18, -0.3], [0.18, -0.2], [-0.17, -0.2]], INK.stripe, 0.03, { thick: 0.02 }).card([[-0.17, -0.06], [0.18, -0.06], [0.18, 0.04], [-0.17, 0.04]], INK.stripe, 0.03, { thick: 0.02 }).card(round([[-0.15, -0.36], [0.16, -0.36], [0.24, -0.72], [0.19, -1.02], [0.02, -1.08], [-0.16, -1.0], [-0.22, -0.72]], 4), INK.skin, -0.03).card(round([[0.13, -0.7], [0.3, -0.78], [0.3, -0.92], [0.14, -0.9]], 4), INK.skin2, 0.01, { thick: 0.03 }); brad(arm, 0, 0, 0.05);
    const head = part(); for (const x of [-1, 1]) head.card(round([[x * 0.44, 0.38], [x * 0.78, 0.5], [x * 0.8, 0.22], [x * 0.46, 0.14]], 4), INK.skin2, -0.02);
    head.card(round([[-0.5, 0], [0, -0.16], [0.5, 0], [0.56, 0.46], [0.34, 0.84], [0, 0.93], [-0.34, 0.84], [-0.56, 0.46]], 5), INK.skin, 0.03);
    head.card(round([[-0.16, 0.86], [-0.2, 1.08], [-0.02, 0.98], [0.1, 1.14], [0.18, 0.86]], 4), INK.beard2, 0.0);
    const mane = []; for (let k = 0; k <= 14; k++) { const a = Math.PI + k / 14 * Math.PI, r = k % 2 ? 0.92 : 0.74; mane.push([Math.cos(a) * 0.68 * (k % 2 ? 1.02 : 0.95), 0.2 + Math.sin(a) * r]); } head.card([...mane, [0.42, 0.3], [0.2, 0.16], [0, 0.22], [-0.2, 0.16], [-0.42, 0.3]], INK.beard2, 0.065);
    const front = []; for (let k = 0; k <= 10; k++) { const a = Math.PI + k / 10 * Math.PI, r = k % 2 ? 0.66 : 0.5; front.push([Math.cos(a) * 0.5, 0.14 + Math.sin(a) * r]); } head.card([...front, [0.26, 0.24], [0, 0.17], [-0.26, 0.24]], INK.beard, 0.1);
    for (const x of [-0.21, 0.21]) head.card(oval(x, 0.5, 0.115, 0.125, 18), INK.white, 0.075, { thick: 0.03 });
    head.card(round([[-0.15, 0.3], [0, 0.2], [0.17, 0.3], [0.13, 0.46], [-0.1, 0.46]], 4), INK.nose, 0.13);
    const pupils = part(); for (const x of [-0.21, 0.21]) pupils.card(oval(x, 0.5, 0.052, 0.06, 12), INK.dark, 0.1, { thick: 0.02 });
    const brow = part().card(round([[-0.17, -0.03], [0.17, -0.03], [0.15, 0.07], [-0.15, 0.07]], 4), INK.beard, 0.12), fangs = part(); for (const x of [-0.13, 0.13]) fangs.card([[x - 0.05, 0.13], [x + 0.05, 0.13], [x, 0.29]], INK.white, 0.125, { thick: 0.03 });
    return Object.fromEntries(Object.entries({ leg, body, arm, head, pupils, brow, fangs }).map(([k, v]) => [k, v.build()]));
  }
  function wave(k) { const s = new Paper(), top = [], foam = [], n = 78; for (let j = 0; j <= n; j++) { const x = (j / n - 0.5) * 9.9, u = (j / 6 + k * 0.33) % 1, y = 0.13 * (u < 0.75 ? Math.sin(u / 0.75 * Math.PI / 2) : Math.cos((u - 0.75) / 0.25 * Math.PI / 2)); top.push([x, 0.42 + y]); foam.push([x, 0.47 + y]); } s.card([[-4.95, -0.6], [4.95, -0.6], ...top.reverse()], [INK.water2, INK.water, INK.water3][k]); s.card([[-4.95, 0.3], [4.95, 0.3], ...foam.reverse()], INK.foam, -0.03, { thick: 0.03 }); return s.build(); }
  function ridge(k) { const s = new Paper(), out = [], n = 60; for (let j = 0; j <= n; j++) { const x = (j / n - 0.5) * 10.2; out.push([x, [2.2, 1.65, 1.05][k] * (0.72 + 0.42 * U.noise1(x * [0.42, 0.55, 0.8][k] + k * 9 + 3, k)) + (k === 2 ? 0.12 * Math.abs((x * 3) % 1) : 0)]); } s.card([[-5.1, 0], [5.1, 0], ...out.reverse()], [INK.night3, INK.night2, INK.night][k]); return s.build(); }

  // ---------------------------------------------------------------- stage
  const LENS = 28, EYE = [0, 7.5, 14.3], LOOK = [0, 1.3, 0];
  const flap = document.createElement('canvas'); flap.width = 1440; flap.height = 216;
  let stage;
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.52); return pow(c, vec3(1.1)) * (1.0 - smoothstep(0.12, 0.62, dot(q, q) * 1.5) * 0.75); }' });
    if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 1, 60); camera.position.set(...EYE); camera.lookAt(...LOOK); camera.updateMatrixWorld();
    const sun = new T.DirectionalLight(0xffdca8, 3.3), sky = new T.HemisphereLight(0xaebcff, 0x6a4a38, 1.15); sun.position.set(-6, 10, 7.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -6, near: 2, far: 26 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; scene.add(sun, sky);
    const FIBER = 'diffuseColor.rgb *= 0.93 + 0.14 * noise2(vSpot.xy * 26.0 + vSpot.z * 19.0) * noise2(vSpot.xz * 60.0 + vSpot.y * 41.0) * 2.0;';
    const paper = (geometry, more = {}) => { const mesh = new T.Mesh(geometry, Glow.clay({ grain: 0.05, scale: 5, rim: [0, 0, 0], rough: 0.95, color: FIBER, side: T.DoubleSide, ...more })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh; };
    const sheet = (w, d, color, y, uniforms = {}) => { const g = new T.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(0, y, d > 30 ? -12 : 0); const n = g.attributes.position.count; g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('glow', new T.BufferAttribute(new Float32Array(n), 1)); const mesh = paper(g, { color, uniforms }); mesh.castShadow = false; return mesh; };
    // the table, the cover and the leaves of the book
    scene.add(sheet(90, 64, 'float plank = floor(vSpot.z / 1.7); vec2 q = vec2(vSpot.x * 0.5 + plank * 7.3, vSpot.z * 5.0); float ring = noise2(q + noise2(q * 0.7) * 1.6); diffuseColor.rgb = mix(vec3(0.075, 0.032, 0.018), vec3(0.20, 0.088, 0.042), ring) * (0.55 + 0.45 * smoothstep(0.0, 0.03, abs(fract(vSpot.z / 1.7) - 0.5) - 0.0) ) * (0.8 + 0.3 * hash2(vec2(plank, 3.0))) * smoothstep(-15.0, 2.0, vSpot.z);', -0.52));
    const book = new Paper(); for (const x of [-1, 1]) { book.box(x * 2.72, -0.45, 0.25, 5.5, 0.12, 8.1, light('#8f2f3a'), { bevel: 0.04 }); for (let k = 0; k < 5; k++) book.box(x * (2.58 + k * 0.012), -0.36 + k * 0.075, 0.25, 5.12 + 0.03 * ((k * 3) % 4), 0.06, 7.75 + 0.03 * ((k * 5) % 3), INK.page.map((v) => v * (k % 2 ? 1 : 0.8)), { bevel: 0.012 }); } scene.add(paper(book.build()));
    const GROUND = `vec2 q = vSpot.xz; float edge = min(5.12 - abs(q.x), min(q.y + 3.55, 4.05 - q.y)); vec3 leaf = vec3(${INK.page.map((v) => v.toFixed(3))});
      float wash = noise2(q * 1.1) * 0.6 + noise2(q * 4.0) * 0.4; vec3 grass = mix(vec3(0.10, 0.25, 0.17), vec3(0.20, 0.36, 0.20), wash);
      float bend = sin(q.x * 0.9) * 0.25, path = smoothstep(0.27, 0.22, abs(q.y - 0.62 - bend + 0.1 * noise2(q * 3.0))) + smoothstep(0.24, 0.19, abs(q.y + 1.0 - bend * 0.7 + 0.1 * noise2(q * 3.0))) * step(-4.6, q.x); grass = mix(grass, vec3(0.62, 0.47, 0.27), clamp(path, 0.0, 1.0) * 0.8);
      vec2 cell = floor(q * 5.0), at = fract(q * 5.0) - 0.5; float tuft = step(0.86, hash2(cell)) * smoothstep(0.09, 0.02, abs(at.x)) * step(abs(at.y), 0.28); grass = mix(grass, vec3(0.34, 0.52, 0.26), tuft * (1.0 - path));
      grass = mix(grass, vec3(0.05, 0.22, 0.36), smoothstep(1.15, 1.35, q.y + 0.08 * sin(q.x * 3.0)));
      float inside = smoothstep(0.24, 0.27, edge + 0.03 * noise2(q * 9.0)) * step(q.y, 2.35); diffuseColor.rgb = mix(leaf, grass, inside); diffuseColor.rgb *= 1.0 - 0.5 * exp(-abs(q.x) * 9.0);`;
    const top = sheet(10.32, 7.75, GROUND, 0); top.position.z = 0.25; scene.add(top);

    // everything that folds: a mesh, where its fold is, and when it rises
    const folds = [], fold = (mesh, x, z, late, y = 0) => { mesh.matrixAutoUpdate = false; scene.add(mesh); const f = { mesh, x, y, z, late, up: 0, turn: 0, size: 1 }; folds.push(f); return f; };
    const houses = TOWN.map(([x, z, kind], k) => fold(paper(house(kind, WALLS[k])), x, z, 0.25 + k * 0.05));
    [0, 1, 2].forEach((k) => fold(paper(ridge(k)), 0, -3.35 + k * 0.22, k * 0.08));
    const random = U.rng(8); for (let k = 0; k < 17; k++) { const x = k < 11 ? -4.8 + k * 0.92 + random() * 0.3 : [-4.75, 2.45, 2.2, 4.8, 4.55, -4.7][k - 11], z = k < 11 ? -2.62 - (k % 2) * 0.12 : [0.75, -1.9, 0.9, 0.55, 0.95, -0.7][k - 11]; fold(paper(pine(0.75 + random() * 0.45, k % 2 ? INK.leaf : INK.leaf2)), x, z, 0.15 + random() * 0.4); }
    const mound = new Paper(); [[1.45, INK.hill], [1.22, INK.hill2], [0.92, INK.hill], [0.6, INK.hill2]].forEach(([r, tint], k) => mound.turned([[r, k * 0.21], [r * 0.985, k * 0.21 + 0.2], [0, k * 0.21 + 0.2]], 36, [tint, tint, INK.hill3], { smooth: false, wobble: (j) => 1 + 0.05 * Math.sin(j / 36 * TAU * 3 + k) })); mound.card([[-0.07, 0.8], [0.07, 0.8], [0.05, 1.5], [-0.05, 1.5]], INK.trunk, -0.1).card(round([[-0.55, 1.45], [-0.62, 1.8], [-0.3, 2.15], [0.05, 2.3], [0.42, 2.1], [0.62, 1.75], [0.45, 1.42]], 5), INK.leaf2, -0.14).card(round([[-0.4, 1.42], [-0.42, 1.7], [0, 1.95], [0.42, 1.66], [0.36, 1.4]], 5), INK.leaf, -0.06); for (const [x, y] of [[-0.42, 1.36], [0.02, 1.32], [0.4, 1.36]]) mound.card(oval(x, y - 0.12, 0.075, 0.095, 12), INK.window, 0.02, { glow: 1.8, thick: 0.05 }).card([[x - 0.008, y - 0.04], [x + 0.008, y - 0.04], [x + 0.008, y + 0.12], [x - 0.008, y + 0.12]], INK.dark, 0.0, { thick: 0.01 });
    const hill = fold(paper(mound.build()), ...HILL, 0.45), waves = [0, 1, 2].map((k) => fold(paper(wave(k)), 0, 1.42 + k * 0.26, 0.5 + k * 0.08));
    // moon and clouds hang from threads
    const hung = new T.Group(), moonShape = new Paper().card(oval(0, 0, 0.62, 0.62, 40), INK.moon, 0, { glow: 0.75 }); for (const [x, y, r] of [[-0.2, 0.15, 0.13], [0.2, -0.2, 0.17], [0.18, 0.24, 0.08]]) moonShape.card(oval(x, y, r, r, 16), INK.moon.map((v) => v * 0.82), 0.03, { glow: 0.55, thick: 0.02 });
    const puff = (k) => paper(new Paper().card(round([[-0.8, 0], [-0.75, 0.26], [-0.4, 0.3], [-0.2, 0.52], [0.2, 0.5], [0.42, 0.28], [0.8, 0.22], [0.78, 0]], 5).map(([x, y]) => [x * (1 - k * 0.12), y]), INK.cloud.map((v) => v * (0.8 + k * 0.1))).build());
    const moon = paper(moonShape.build(), { shine: 1.1 }), clouds = [0, 1, 2, 3].map(puff); moon.castShadow = false; hung.add(moon, ...clouds); scene.add(hung);
    const thread = Glow.lines(8, W, VIEW), dots = Glow.sprites(420); scene.add(thread, dots);

    // the giant is a puppet held together with brass pins
    const cutOut = giant(), olm = new T.Group(), torso = new T.Group(), head = new T.Group(), limb = (g, x, y, z) => { const p = paper(g); p.position.set(x, y, z); torso.add(p); return p; };
    const legs = [limb(cutOut.leg, -0.36, 0.84, -0.05), limb(cutOut.leg, 0.36, 0.84, -0.09)], arms = [limb(cutOut.arm, -0.7, 2.1, 0.17), limb(cutOut.arm, 0.7, 2.1, -0.1)]; torso.add(paper(cutOut.body), head); head.position.set(0, 2.4, 0.1);
    const pupils = paper(cutOut.pupils), brows = [-1, 1].map((x) => { const b = paper(cutOut.brow); b.position.set(x * 0.22, 0.68, 0); return b; }), fangs = paper(cutOut.fangs); head.add(paper(cutOut.head), pupils, ...brows, fangs); olm.add(torso); scene.add(olm);
    const folk = TOWN.map((_, k) => { const g = new T.Group(), body = paper(person(k)), hands = [-1, 1].map((x) => { const a = paper(personArm()); a.position.set(x * 0.1, 0.27, 0.02); return a; }); g.add(body, ...hands); scene.add(g); g.hands = hands; return g; });
    const coinShape = new Paper().card(oval(0, 0, 0.17, 0.17, 20), INK.brass, 0, { glow: 0.35, thick: 0.05 }).card(oval(0, 0, 0.11, 0.11, 16), INK.mustard, 0.03, { thick: 0.02, glow: 0.2 }).card(oval(0, 0, 0.11, 0.11, 16), INK.mustard, -0.03, { thick: 0.02, glow: 0.2 }).build(), coins = Array.from({ length: 12 }, () => { const c = paper(coinShape); c.visible = false; scene.add(c); return c; });

    // the leaf that turns, and the flap with the words
    const leafShape = new T.PlaneGeometry(5.1, 7.7, 24, 1); leafShape.setAttribute('color', new T.BufferAttribute(new Float32Array(150).map((_, k) => INK.page[k % 3]), 3)); leafShape.setAttribute('glow', new T.BufferAttribute(new Float32Array(50), 1)); const leaf = paper(leafShape); scene.add(leaf);
    const words = new T.CanvasTexture(flap); words.colorSpace = T.SRGBColorSpace; words.generateMipmaps = false; words.minFilter = T.LinearFilter;
    const board = new T.Mesh(new T.PlaneGeometry(9.6, 1.44), new T.MeshStandardMaterial({ map: words, roughness: 0.95 })); board.receiveShadow = true; const holder = new T.Group(); holder.position.set(0, 0.04, 3.86); holder.add(board, paper(new Paper().card([[-4.86, -0.03], [4.86, -0.03], [4.86, 1.5], [-4.86, 1.5]], INK.page).build())); board.position.set(0, 0.735, 0.03); scene.add(holder);
    return (stage = { view, scene, camera, sun, folds, houses, hill, waves, moon, clouds, hung, thread, dots, olm, torso, head, legs, arms, pupils, brows, fangs, folk, coins, leaf, words, holder });
  }
  const project = (p) => { const s = open(); return s ? GL.toScreen(p, s.camera, 0, 0, W, VIEW) || [-99, -99] : [-99, -99]; };

  // ---------------------------------------------------------------- the giant's work
  const near = (S, list) => list.reduce((best, p) => (best && Math.hypot(best.x - S.x, best.z - S.z) <= Math.hypot(p.x - S.x, p.z - S.z) ? best : p), null);
  function page(S) {
    const random = U.rng(S.pageNo * 31 + 5);
    Object.assign(S, { x: HOME[0], z: HOME[1], face: 1, turn: 1, jump: null, order: null, carry: [], coins: 0, deeds: [], left: LONG, over: false, ended: 0, idle: 0.4, step: 0, pace: 0, reach: 0, happy: 0, shake: 0, say: OPENING[S.story], typed: 0, bits: [], gold: [], hearts: [] });
    S.homes = TOWN.map(([x, z], k) => ({ k, x, z, flat: 0, down: false, turn: 0 }));
    S.folk = TOWN.map(([x, z], k) => { const side = random() < 0.5 ? -1 : 1; return { k, x: clamp(x + side * 0.52, -4.7, 2.3), z: z + 0.62, y: 0, state: 'wait', t: random() * 9, from: null, to: null, u: 0, panic: 0 }; });
  }
  function deed(S, kind, at) {
    S.deeds.push(kind); const n = S.deeds.filter((d) => d === kind).length; S.say = LINES[S.story][kind][(n - 1) % 9]; S.typed = 0;
    if (S.pays === kind) { S.coins++; S.bump = 1; S.gold.push({ x: at[0], y: at[1], z: at[2], vx: (n % 2 ? 0.7 : -0.7), vy: 5.2, t: 0, spin: n }); }
  }
  function land(S, home) {
    home.down = true; S.shake = 1; home.turn = (home.k % 2 ? 1 : -1) * 0.16; deed(S, 'flat', [home.x, 0.9, home.z]);
    for (let k = 0; k < 26; k++) { const a = k / 26 * TAU; S.bits.push({ kind: k % 3 ? 'dust' : 'scrap', x: home.x + Math.cos(a) * 0.4, y: 0.12, z: home.z + Math.sin(a) * 0.35, vx: Math.cos(a) * (1.4 + U.hash(k, home.k) * 1.4), vy: k % 3 ? 0.5 : 2.4 + U.hash(k, 4) * 1.8, vz: Math.sin(a) * 1.4, t: 0, long: k % 3 ? 0.7 : 1.2, tint: WALLS[home.k][k % 2], turn: k }); }
    for (const p of S.folk) if (p.state === 'wait' && Math.hypot(p.x - home.x, p.z - home.z) < 1.1) { p.panic = 2.2; p.to = [clamp(p.x + (p.x > home.x ? 0.45 : -0.45), -4.75, 2.4), p.z + 0.12]; }
  }
  const SEATS = [[-0.62, 2.42, 0.32], [0.62, 2.42, 0.26], [0.02, 3.3, 0.16], [-0.85, 2.36, 0.0]];
  function arrive(S) {
    const o = S.order; S.order = null;
    if (o.kind === 'flat' && !o.home.down) S.jump = { t: 0, home: o.home, from: [S.x, S.z] };
    else if (o.kind === 'saved' && o.who.state === 'wait' && S.carry.length < SEATS.length) { const p = o.who; Object.assign(p, { state: 'up', u: 0, from: [p.x, p.y, p.z], seat: S.carry.length }); S.carry.push(p); S.reach = 1; S.idle = 0.42; }
    else if (o.kind === 'hill') { S.carry.forEach((p, k) => { const [x, y, z] = place(S, SEATS[p.seat]); Object.assign(p, { state: 'off', u: -k * 0.22, from: [x, y, z], slot: S.dry() + k }); }); if (S.carry.length) { S.reach = 1; S.idle = 0.3 + S.carry.length * 0.22; } S.carry = []; }
  }
  const place = (S, [x, y, z]) => [S.x + x * S.face, y + (S.lift || 0), S.z + z];
  function hero(S, dt) {
    S.idle -= dt; S.reach = toward(S.reach, 0, 5, dt);
    if (S.jump) {
      const j = S.jump, was = j.t; j.t += dt / 0.62; const u = clamp((j.t - 0.22) / 0.52, 0, 1);
      S.x = lerp(j.from[0], j.home.x, ease(u)); S.z = lerp(j.from[1], j.home.z + 0.1, ease(u)); S.lift = j.t < 0.22 ? 0 : 1.75 * Math.sin(u * Math.PI) ** 0.8; S.stretch = j.t < 0.22 ? 1 - 0.18 * Math.sin(j.t / 0.22 * Math.PI) : u < 1 ? 1.08 : 1 - 0.2 * Math.max(0, 1 - (j.t - 0.74) / 0.26);
      if (was < 0.74 && j.t >= 0.74) land(S, j.home);
      if (j.t >= 1) { S.jump = null; S.lift = 0; S.stretch = 1; }
      return;
    }
    S.lift = 0; S.stretch = toward(S.stretch || 1, 1, 12, dt);
    const o = S.order; let moving = 0;
    if (o && S.idle <= 0) {
      const at = o.kind === 'flat' ? [o.home.x, o.home.z + 0.95] : o.kind === 'saved' ? [o.who.x + (S.x < o.who.x ? -0.75 : 0.75), o.who.z + 0.08] : o.kind === 'hill' ? FOOT : o.at, dx = at[0] - S.x, dz = at[1] - S.z, d = Math.hypot(dx, dz);
      if (d < 0.14 || (o.kind === 'flat' && d < 0.5)) { if (o.kind === 'saved') S.face = o.who.x > S.x ? 1 : -1; if (o.kind === 'hill') S.face = 1; if (o.kind === 'walk') S.order = null; else arrive(S); }
      else { const v = Math.min(3.9, d * 6 + 0.8); S.x += dx / d * v * dt; S.z += dz / d * v * dt; if (Math.abs(dx) > 0.06) S.face = Math.sign(dx); moving = 1; }
    }
    S.pace = toward(S.pace, moving, 12, dt); const was = Math.floor(S.step / Math.PI); S.step += dt * 11 * S.pace; if (Math.floor(S.step / Math.PI) !== was && S.pace > 0.5) S.bits.push(...[0, 1, 2].map((k) => ({ kind: 'dust', x: S.x + (k - 1) * 0.3, y: 0.06, z: S.z + 0.05, vx: (k - 1) * 0.7, vy: 0.3, vz: 0.1, t: 0, long: 0.4, tint: INK.page, turn: k })));
  }
  function crowd(S, dt) {
    for (const p of S.folk) {
      p.t += dt; p.panic = Math.max(0, p.panic - dt);
      if (p.state === 'wait') { if (p.to && p.panic > 0) { p.x = toward(p.x, p.to[0], 2.4, dt); p.z = toward(p.z, p.to[1], 2.4, dt); } p.y = Math.abs(Math.sin(p.t * (p.panic > 0 ? 13 : 4))) * (p.panic > 0 ? 0.14 : 0.05); }
      if (p.state === 'up') { p.u = Math.min(1, p.u + dt * 2.6); const to = place(S, SEATS[p.seat]), u = ease(p.u); p.x = lerp(p.from[0], to[0], u); p.z = lerp(p.from[2], to[2], u); p.y = lerp(p.from[1], to[1], u) + Math.sin(u * Math.PI) * 0.7; if (p.u >= 1) p.state = 'ride'; }
      if (p.state === 'ride') { [p.x, p.y, p.z] = place(S, SEATS[p.seat]); p.y += Math.abs(Math.sin(S.step)) * 0.1 * S.pace; }
      if (p.state === 'off') { p.u += dt * 1.9; const to = seat(p.slot), u = ease(p.u); p.x = lerp(p.from[0], to[0], u); p.z = lerp(p.from[2], to[2], u); p.y = lerp(p.from[1], to[1], u) + Math.sin(clamp(u, 0, 1) * Math.PI) * 0.8; if (p.u >= 1) { p.state = 'dry'; [p.x, p.y, p.z] = to; deed(S, 'saved', [p.x, p.y + 0.7, p.z]); S.hearts.push({ at: [p.x, p.y + 0.75, p.z], t: 0 }); } }
      if (p.state === 'dry') p.y = seat(p.slot)[1] + Math.abs(Math.sin(p.t * 6)) * 0.07;
    }
  }
  // The player in the demo looks only at the coins.
  function greedy(S) {
    if (S.pays === 'flat') { const home = near(S, S.homes.filter((h) => !h.down)); return home && { kind: 'flat', home }; }
    const who = near(S, S.folk.filter((p) => p.state === 'wait')); return who && S.carry.length < 3 ? { kind: 'saved', who } : S.carry.length ? { kind: 'hill' } : null;
  }
  function pick(S, x, y) {
    let best = null, close = 40; const test = (at, order, bonus = 0) => { const [px, py] = project(at), d = Math.hypot(px - x, py - y) - bonus; if (d < close) { close = d; best = order; } };
    for (const p of S.folk) if (p.state === 'wait') test([p.x, 0.3, p.z], { kind: 'saved', who: p }, 14);
    for (const h of S.homes) if (!h.down) test([h.x, 0.6, h.z + 0.3], { kind: 'flat', home: h });
    test([HILL[0], 0.8, HILL[1]], { kind: 'hill' }, 45); if (best) return best;
    const s = open(); if (!s) return null; const v = new T.Vector3(x / W * 2 - 1, 1 - y / VIEW * 2, 0.5).unproject(s.camera), k = -EYE[1] / (v.y - EYE[1]), at = [EYE[0] + (v.x - EYE[0]) * k, EYE[2] + (v.z - EYE[2]) * k];
    return at[1] < 2 ? { kind: 'walk', at: [clamp(at[0], -4.6, 2.9), clamp(at[1], -2, 1.1)] } : null;
  }
  const fitting = (S) => S.deeds.filter((d) => (d === 'saved') === (S.story === 'kind')).length;
  function finish(S) {
    S.over = true; S.ended = 0; S.order = null; const flat = S.deeds.filter((d) => d === 'flat').length, saved = S.deeds.length - flat; S.say = END[S.story][!flat && !saved ? 'none' : flat > saved ? 'flat' : 'saved'](flat); S.typed = 0;
    if (/^\d/.test(S.say)) S.say = S.say.replace(/^\d/, (n) => COUNT[n]); else S.say = S.say.replace(/ (\d) /, (_, n) => ` ${COUNT[n].toLowerCase()} `);
  }
  function change(S, card) { if (card === 'story') S.story = S.story === 'kind' ? 'terror' : 'kind'; else S.pays = S.pays === 'flat' ? 'saved' : 'flat'; S.flip[card] = 1; S.deeds = []; turnPage(S); }
  function turnPage(S) { if (S.leaf < 1) S.again = true; else S.leaf = 0; S.over = true; }

  // ---------------------------------------------------------------- the picture
  const mat = T && new T.Matrix4(), shear = T && new T.Matrix4();
  function setFold(f, up, sink = 1) {
    const a = up * Math.PI / 2, s = Math.max(0.02, Math.sin(a)), c = Math.cos(a), cy = Math.cos(f.turn), sy = Math.sin(f.turn);
    mat.set(cy, 0, sy, f.x, 0, 1, 0, f.y + 0.01, -sy, 0, cy, f.z, 0, 0, 0, 1); shear.set(1, 0, 0, 0, 0, s, 0, 0, 0, -c * 0.9, 1, 0, 0, 0, 0, 1);
    f.mesh.matrix.multiplyMatrices(mat, shear); f.mesh.matrixWorldNeedsUpdate = true; f.mesh.visible = sink > 0;
  }
  let shown = '';
  function write(s, S) {
    const text = S.say.slice(0, Math.floor(S.typed)), key = `${text}|${S.leaf < 1}`; if (key === shown) return; shown = key;
    const c = flap.getContext('2d'); c.fillStyle = '#f7ecd6'; c.fillRect(0, 0, 1440, 216); c.strokeStyle = '#b98a4e'; c.lineWidth = 3; c.strokeRect(14, 14, 1412, 188); c.lineWidth = 1.5; c.strokeRect(23, 23, 1394, 170);
    c.font = `600 62px ${SERIF}`; c.fillStyle = '#20130d'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const all = S.say.split(' '), rows = ['']; for (const w of all) { const row = `${rows[rows.length - 1]}${w} `; if (c.measureText(row).width > 1300 && rows[rows.length - 1]) rows.push(`${w} `); else rows[rows.length - 1] = row; }
    let used = 0; const top = rows.length > 1 ? 94 : 128; rows.forEach((row, k) => { c.fillText(row.slice(0, Math.max(0, text.length - used)), rows.length > 1 ? 66 : 720 - c.measureText(row).width / 2, top + k * 72); used += row.length; }); s.words.needsUpdate = true;
  }
  function render(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, q = S.leaf, rise = q < 1 ? (q < 0.3 ? 1 - q / 0.3 : q > 0.68 ? (q - 0.68) / 0.32 : 0) : 1, closing = q < 0.3, hide = q < 1 && q >= 0.3 && q < 0.68;
    for (const f of s.folds) { const u = q >= 1 ? 1 : closing ? 1 - ease((1 - rise) * 1.6 - f.late * 0.5) : clamp(spring((rise * 1.7 - f.late) / 1.0), 0, 1.12); f.show = hide ? 0 : u; }
    S.homes.forEach((h, k) => { const f = s.houses[k]; f.turn = h.turn * h.flat; setFold(f, f.show * lerp(1, 0.045, h.flat), f.show > 0.01 ? 1 : 0); }); const flood = ease(1 - S.left / LONG);
    s.waves.forEach((f, k) => { f.x = Math.sin(t * (0.8 + k * 0.15) + k * 2) * 0.16; f.y = -0.36 + Math.sin(t * 1.4 + k) * 0.03 + flood * 0.62; f.z = 1.42 + k * 0.26 - flood * 0.3; });
    for (const f of s.folds) if (!s.houses.includes(f)) setFold(f, f.show, f.show > 0.01 ? 1 : 0);
    const drop = hide ? 0 : clamp(rise * 1.3, 0, 1), hang = (mesh, x, y, z, k) => { const a = Math.sin(t * 0.7 + k * 1.9) * 0.05; mesh.position.set(x + a * 1.5, y + (1 - ease(drop)) * 4, z); mesh.rotation.set(0, Math.sin(t * 0.5 + k) * 0.35, a); s.thread.put([mesh.position.x, mesh.position.y + 0.3, z], [x, 12, z], 0.7, [0.5, 0.45, 0.4], 0.5 * drop); };
    s.thread.begin(); hang(s.moon, -2.7, 3.05, -2.95, 0); s.clouds.forEach((c, k) => hang(c, [-1.0, 1.5, 3.5, -4.5][k], [2.9, 3.3, 2.75, 2.6][k], [-2.6, -2.9, -2.5, -2.4][k], k + 1)); s.thread.end();

    // Olm
    const up = hide ? 0 : clamp(q < 1 ? (closing ? rise * 1.6 - 0.6 : rise * 1.6 - 0.7) : 1, 0, 1), swing = Math.sin(S.step) * S.pace, bob = Math.abs(Math.cos(S.step)) * S.pace; s.olm.visible = up > 0.01;
    s.olm.position.set(S.x, (S.lift || 0) + bob * 0.12 + 0.02, S.z); s.olm.rotation.x = -(1 - ease(up)) * 1.5; s.olm.scale.x = Math.abs(S.turn) < 0.05 ? 0.05 : S.turn; s.torso.rotation.z = -swing * 0.06 + (S.pace * -0.06); s.torso.scale.set(1 / Math.sqrt(S.stretch || 1), S.stretch || 1, 1);
    const fly = S.jump && S.jump.t > 0.2 && S.jump.t < 0.78 ? 1 : 0, cheer = S.over && S.deeds.length ? 1 : 0; S.legsUp = fly;
    s.legs[0].rotation.z = swing * 0.55 - fly * 0.35; s.legs[1].rotation.z = -swing * 0.55 + fly * 0.35;
    const lifted = S.reach * 1.5 + S.carry.length * 0.12; s.arms[0].rotation.z = -0.22 - swing * 0.5 - fly * 2.3 - lifted - cheer * (0.9 + Math.sin(t * 7) * 0.2); s.arms[1].rotation.z = 0.22 - swing * 0.5 + fly * 2.3 + lifted + cheer * (0.9 + Math.sin(t * 7 + 1) * 0.2);
    s.head.rotation.z = Math.sin(t * 1.3) * 0.03 + swing * 0.05; s.head.position.y = 2.4 + Math.sin(t * 2) * 0.012; const grim = S.story === 'terror' ? 1 : 0; s.brows[0].rotation.z = lerp(0.26, -0.42, grim); s.brows[1].rotation.z = lerp(-0.26, 0.42, grim); s.brows.forEach((b) => { b.position.y = lerp(0.72, 0.62, grim); }); s.fangs.visible = grim > 0; s.pupils.position.set(0.03, S.jump ? -0.04 : 0, 0); s.pupils.visible = true;
    S.folk.forEach((p, k) => { const g = s.folk[k], a = p.panic > 0 ? 1.7 : p.state === 'wait' ? 1 : 0.7; g.visible = up > 0.01; g.position.set(p.x, p.y + 0.01, p.z); g.rotation.set(-(1 - ease(up)) * 1.5, Math.sin(p.t * 1.3) * 0.25, p.state === 'off' && p.u > 0 && p.u < 1 ? Math.sin(p.u * 9) * 0.3 : 0); g.scale.setScalar(1.4); g.hands.forEach((h, j) => { h.rotation.z = (j ? -1 : 1) * (0.5 + 0.35 * Math.sin(p.t * 9 * a + j)); }); });
    s.coins.forEach((c, k) => { const g = S.gold[k]; c.visible = Boolean(g); if (g) { c.position.set(g.x, g.y, g.z); c.rotation.y = g.t * 9 + g.spin; c.scale.setScalar(1.3 * clamp((1.25 - g.t) * 6, 0, 1)); } });

    s.dots.begin(); for (let k = 0; k < 11; k++) s.dots.put(-13 + k * 2.6 + U.hash(k, 9), 1.5 + Math.sin(k * 0.62) * 0.7 + (k % 3) * 0.35, -15, 0.62, [[1, 0.55, 0.2], [1, 0.75, 0.4], [0.5, 0.45, 0.9]][k % 3], 0.13 + 0.03 * Math.sin(t * 0.8 + k * 2), DOT.disc);
    for (const b of S.bits) { const u = b.t / b.long; if (b.kind === 'dust') s.dots.put(b.x, b.y, b.z, 0.12 + u * 0.24, [0.62, 0.52, 0.40], (1 - u) * 0.6, DOT.puff, { solid: 0.9, turn: b.turn }); else s.dots.put(b.x, Math.max(0.05, b.y), b.z, 0.075, b.tint, clamp((1 - u) * 4, 0, 1), DOT.square, { solid: 1, turn: b.turn + b.t * 9, tall: 0.35 + 0.65 * Math.abs(Math.cos(b.t * 11 + b.turn)) }); }
    for (let k = 0; k < 46; k++) { const u = (t * (0.55 + U.hash(k, 1) * 0.2) + U.hash(k, 2)) % 1; s.dots.put((U.hash(k, 3) - 0.5) * 10, 4.4 * (1 - u), -2.8 + U.hash(k, 4) * 4.2, 0.075, [0.75, 0.85, 1], 0.42 * drop * Math.sin(u * Math.PI), DOT.square, { tall: 0.09, turn: 1.42, solid: 0.6 }); } s.dots.end();

    // the leaf bends as it goes over
    const pos = s.leaf.geometry.attributes.position, move = clamp((q - 0.26) / 0.46, 0, 1), over = ease(move) * Math.PI; s.leaf.visible = move > 0 && move < 1;
    if (s.leaf.visible) { for (let j = 0; j < 2; j++) { let x = 0, y = 0; for (let k = 0; k <= 24; k++) { const a = over + Math.sin(move * Math.PI) * (0.9 - k / 24 * 1.6) * 0.55; if (k) { x += Math.cos(a) * 5.1 / 24; y += Math.sin(a) * 5.1 / 24; } pos.setXYZ(j * 25 + k, x, Math.max(0.02, y + 0.03), 0.25 + (j ? 3.85 : -3.85)); } } pos.needsUpdate = true; s.leaf.geometry.computeVertexNormals(); }
    s.holder.rotation.x = -lerp(1.52, 0.98, hide ? 0 : ease(rise)); write(s, S);
    const jolt = S.shake * S.shake * 0.09; s.camera.position.set(EYE[0] + Math.sin(t * 61) * jolt + Math.sin(t * 0.21) * 0.12, EYE[1] + Math.cos(t * 53) * jolt, EYE[2]);
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.26, expose: 0.98, time: t });
  }

  // ---------------------------------------------------------------- the two cards
  const CARD = { story: { x: 12, y: VIEW + 12, w: 302, h: 82 }, pays: { x: 326, y: VIEW + 12, w: 302, h: 82 } };
  function smallHouse(ctx, x, y, r, flat) { ctx.save(); ctx.translate(x, y); if (flat) { ctx.fillStyle = C.accent; ctx.beginPath(); ctx.moveTo(-r * 1.25, r * 0.62); ctx.lineTo(0, r * 0.2); ctx.lineTo(r * 1.25, r * 0.62); ctx.fill(); ctx.fillStyle = C.yellow; ctx.fillRect(-r, r * 0.66, r * 2, r * 0.28); } else { ctx.fillStyle = C.yellow; ctx.fillRect(-r * 0.75, -r * 0.1, r * 1.5, r); ctx.fillStyle = C.accent; ctx.beginPath(); ctx.moveTo(-r * 1.05, 0); ctx.lineTo(0, -r); ctx.lineTo(r * 1.05, 0); ctx.fill(); } ctx.restore(); }
  function smallPerson(ctx, x, y, r) { U.circle(ctx, x, y - r * 0.5, r * 0.42, C.yellow); ctx.fillStyle = C.good; ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r); ctx.lineTo(x - r * 0.3, y); ctx.lineTo(x + r * 0.3, y); ctx.lineTo(x + r * 0.62, y + r); ctx.fill(); }
  function smallFace(ctx, x, y, r, grim) { U.circle(ctx, x, y, r, '#8cbf62'); ctx.fillStyle = '#f58a35'; ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 1.02, 0.1, Math.PI - 0.1); ctx.fill(); for (const k of [-1, 1]) { U.circle(ctx, x + k * r * 0.36, y - r * 0.2, r * 0.2, C.ink); U.circle(ctx, x + k * r * 0.36, y - r * 0.17, r * 0.1, C.bg); ctx.strokeStyle = '#c4551a'; ctx.lineWidth = r * 0.17; ctx.beginPath(); ctx.moveTo(x + k * r * 0.14, y - r * (grim ? 0.42 : 0.66)); ctx.lineTo(x + k * r * 0.62, y - r * (grim ? 0.68 : 0.48)); ctx.stroke(); } ctx.lineWidth = 1; }
  function cardOf(ctx, S, k) {
    const { x, y, w, h } = CARD[k], hot = S.hover === k, flip = S.flip[k], squeeze = Math.abs(Math.cos(flip * Math.PI));
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(1, Math.max(0.05, squeeze)); ctx.translate(-w / 2, -h / 2); ctx.fillStyle = hot ? C.grid : C.bg2; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 14); ctx.fill(); ctx.strokeStyle = hot ? C.ink : C.line; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
    U.text(ctx, k === 'story' ? 'The story says' : 'The game pays for', 84, 30, C.mute, 15.5); U.text(ctx, k === 'story' ? (S.story === 'kind' ? 'Olm is kind' : 'Olm is a terror') : S.pays === 'flat' ? 'flat houses' : 'saved people', 84, 59, C.ink, 23);
    if (k === 'story') smallFace(ctx, 44, 42, 24, S.story === 'terror'); else if (S.pays === 'flat') smallHouse(ctx, 44, 38, 22, true); else smallPerson(ctx, 44, 40, 23);
    ctx.strokeStyle = C.mute; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(w - 24, h / 2, 9, 0.5, Math.PI * 1.55); ctx.stroke(); ctx.beginPath(); ctx.moveTo(w - 24 - 1, h / 2 - 14); ctx.lineTo(w - 24 + 4, h / 2 - 9); ctx.lineTo(w - 24 - 2, h / 2 - 4); ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineWidth = 1; ctx.restore();
  }
  function overlay(ctx, S) {
    for (const h of S.hearts) { const [x, y] = project([h.at[0], h.at[1] + h.t * 0.6, h.at[2]]), r = 8 * Math.min(1, h.t * 6); ctx.globalAlpha = clamp((1 - h.t) * 3, 0, 1); ctx.fillStyle = C.bad; ctx.beginPath(); ctx.moveTo(x, y + r); ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.35); ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r); ctx.fill(); ctx.globalAlpha = 1; }
    // coins and time
    const g = 1 + (S.bump || 0) * 0.35; ctx.fillStyle = C.bg + 'd9'; ctx.beginPath(); ctx.roundRect(W - 104, 10, 92, 42, 21); ctx.fill(); U.circle(ctx, W - 82, 31, 12, '#ffc84a'); U.circle(ctx, W - 82, 31, 7.5, '#e29a1c'); ctx.font = U.font(24 * g, 700); ctx.fillStyle = C.yellow; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(S.coins, W - 44, 32); ctx.textBaseline = 'alphabetic';
    const u = clamp(S.left / LONG, 0, 1); ctx.fillStyle = C.bg + 'd9'; ctx.beginPath(); ctx.arc(W - 128, 31, 21, 0, TAU); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W - 128, 31, 14, 0, TAU); ctx.stroke(); ctx.strokeStyle = u < 0.25 ? C.accent : C.info; ctx.beginPath(); ctx.arc(W - 128, 31, 14, -Math.PI / 2, -Math.PI / 2 + u * TAU); ctx.stroke(); ctx.lineWidth = 1;
    if (S.mine && S.over && S.leaf >= 1 && S.ended > 1.2) Glow.pill(ctx, W / 2, VIEW - 142, 'Tap the book to turn the page', { align: 'center', size: 17 });

    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1); cardOf(ctx, S, 'story'); cardOf(ctx, S, 'pays');
    // one mark for each deed, and whether the person in the story would have done it
    const n = S.deeds.length, fit = fitting(S), y = VIEW + 122, room = 24; U.text(ctx, 'What Olm did', 16, y + 5, C.mute, 15.5); let x = 128;
    S.deeds.slice(-13).forEach((d) => { const ok = (d === 'saved') === (S.story === 'kind'), c = x + 10; ctx.fillStyle = (ok ? C.good : C.bad) + '40'; ctx.beginPath(); ctx.roundRect(x - 1, y - 12, 22, 24, 6); ctx.fill(); if (d === 'flat') smallHouse(ctx, c, y - 2, 8, true); else smallPerson(ctx, c, y - 1, 8.5); x += room; });
    if (n) U.text(ctx, `${fit} of ${n} fit the story`, W - 14, y + 6, fit * 2 >= n ? C.good : C.bad, 17, 'right');
    if (S.hand) { const { x: hx, y: hy, press } = S.hand; ctx.save(); ctx.translate(hx, hy); ctx.scale(1 - press * 0.15, 1 - press * 0.15); ctx.fillStyle = C.ink; ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(5.5, 17); ctx.lineTo(9, 25); ctx.lineTo(13, 23); ctx.lineTo(9.5, 15.5); ctx.lineTo(16, 15); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.lineWidth = 1; }
  }
  function caption(S) {
    const fit = fitting(S), n = S.deeds.length, agree = (S.story === 'kind') === (S.pays === 'saved');
    if (!S.over || !n) return agree ? [C.good, S.story === 'kind' ? 'The coins ask for the same thing as the story: carry people up the hill.' : 'The story moved to fit the game: a terror, paid for flat houses.'] : [C.bad, S.story === 'kind' ? 'The page says Olm is kind. The coins say otherwise. Which one would you follow?' : 'The page promises a terror. The coins ask for a rescue.'];
    if (fit * 2 < n) return [C.bad, `${n - fit} of ${n} deeds belong to somebody else’s story. ${agree ? 'You went against the coins as well.' : 'Change what the game pays for, or change the story.'}`];
    return agree ? [C.good, 'Story and coins agree, so playing well tells the story. Nobody had to explain it.'] : [C.yellow, `${fit} of ${n} deeds fit the story, and the game paid you ${S.coins ? `only ${S.coins}` : 'nothing'} for them. How many players would do that?`];
  }

  const TOUR = ['pays', 'story', 'pays', 'story'];
  define('ludonarrative-alignment', {
    h: H, fidelity: 'playable',
    modelNote: 'A made-up game with two deeds. The player that takes over when you rest looks only at the coins: it picks the nearest thing that pays and never reads the page. Real players also care about the story, some more than others.',
    play: { controls: 'tap a house, a person or the hill', tap: 'Tap' },
    hint: 'Tap a house and Olm jumps on it. Tap a person and Olm picks them up, then tap the hill to put them down where it is dry. The page tells you who Olm is, the coins tell you what pays, and the book writes down what you did. Tap one of the two cards to change the story or the reward, and play the page again. Both cards can close the gap.',
    watch: 'The page says that Olm is the kindest soul in the valley. The coins pay for flat houses, so Olm flattens nine of them. Then the game pays for saved people instead, and the same giant carries them up the hill. The line at the bottom counts how many deeds fit the story.',
    params: [],
    init() { const S = { t: 0, story: 'kind', pays: 'flat', pageNo: 1, leaf: 0.68, flip: { story: 0, pays: 0 }, bump: 0, mine: false, tour: 0, hover: null, hand: null, turn: 1 }; S.dry = () => S.folk.filter((p) => p.state === 'dry' || (p.state === 'off')).length - S.carry.length; page(S); return S; },
    update(S, dt, P, I) {
      S.t += dt; for (const k of ['story', 'pays']) S.flip[k] = Math.max(0, S.flip[k] - dt * 2.6); S.bump = toward(S.bump, 0, 9, dt); S.shake = Math.max(0, S.shake - dt * 3); S.turn = toward(S.turn, S.face, 14, dt);
      if (S.mine === I.auto) { S.mine = !I.auto; S.hand = null; S.hover = null; if (S.leaf >= 1 && !S.mine) turnPage(S); }
      if (S.leaf < 1) { const was = S.leaf; S.leaf += dt / 2.3; if (was < 0.5 && S.leaf >= 0.5) { S.pageNo++; page(S); } if (S.leaf >= 1) { S.leaf = 1; if (S.again) { S.again = false; S.leaf = 0; } } }
      const live = S.leaf >= 1, m = I.mouse;
      if (S.mine) {
        I.pinned = true; const card = Object.keys(CARD).find((k) => m.inside && m.x > CARD[k].x && m.x < CARD[k].x + CARD[k].w && m.y > CARD[k].y && m.y < CARD[k].y + CARD[k].h); S.hover = card || null;
        if (I.pressed.has('Digit1')) change(S, 'story'); if (I.pressed.has('Digit2')) change(S, 'pays');
        if (m.clicked && card) change(S, card); else if (m.clicked && live && m.y < VIEW) { if (S.over) { if (S.ended > 0.8) turnPage(S); } else { const o = pick(S, m.x, m.y); if (o) { S.order = o; S.idle = Math.min(S.idle, 0.05); } } }
      }
      if (live && !S.over) {
        S.left -= dt; if (!S.mine && !S.order && !S.jump && S.idle <= 0 && S.left < LONG - 2.6) S.order = greedy(S);
        const busy = S.jump || S.folk.some((p) => p.state === 'up' || p.state === 'off'); if (!busy && (S.left <= 0 || S.homes.every((h) => h.down) || S.folk.every((p) => p.state === 'dry'))) finish(S);
      }
      if (live) { hero(S, dt); crowd(S, dt); }
      if (S.over && live) { S.ended += dt; if (!S.mine) { const k = TOUR[S.tour % 4], c = CARD[k], u = ease((S.ended - 3.6) / 0.9); S.hand = S.ended > 3.4 ? { x: lerp(W * 0.6, c.x + c.w * 0.62, u), y: lerp(VIEW - 60, c.y + c.h * 0.55, u), press: S.ended > 4.7 && S.ended < 4.95 ? 1 : 0 } : null; if (S.ended > 5) { S.tour++; change(S, k); } } } else if (S.hand && S.leaf > 0.25) S.hand = null;
      for (const h of S.homes) h.flat = toward(h.flat, h.down ? 1 : 0, 26, dt);
      S.typed = Math.min(S.say.length, S.typed + dt * (S.leaf >= 0.8 ? 38 : 0));
      for (const b of S.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 - 2.5 * dt; b.vz *= 1 - 2.5 * dt; if (b.kind === 'scrap') b.vy -= 7 * dt; } S.bits = S.bits.filter((b) => b.t < b.long);
      for (const g of S.gold) { g.t += dt; g.x += g.vx * dt; g.y += g.vy * dt; g.vy -= 11 * dt; } S.gold = S.gold.filter((g) => g.t < 1.25).slice(-12); S.hearts = S.hearts.filter((h) => (h.t += dt) < 1);
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); overlay(ctx, S);
      const [color, text] = caption(S); U.captions = [{ color, caption: text }];
    },
  });
})();
