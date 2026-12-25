// Demos for the lessons on seeing and on light and dark.
// needs: artkit
(() => {
  const { U, Kit, define, range, toggle, select } = ArtKit, { clamp, lerp, css, INK } = U;
  const greyIf = (on, c, x, y, w, h) => on && U.filter(c, x, y, w, h, U.grey);

  define('taste-is-trainable', {
    hint: 'Look at the two pictures in the demo. Pick one in under two seconds. Then make yourself finish the sentence "I picked it because…" with something you could point at. The gap between the pick and the sentence is what you are here to close.',
    h: 330, pointer: true, params: [range('gap', 'How different they are', 0.7, 0.15, 1)],
    init: () => ({ n: 0, side: 1, pick: null }),
    note: (P, S) => S.pick == null ? 'Which one looks better? Click it, and finish the sentence "because…" before you read on.' : `${S.pick === S.side ? 'Same pick as most trained viewers.' : 'Most trained viewers pick the other one.'} ${['Its light and dark values are spread wide, so near and far separate.', 'Its colors are calmer, so the house gets the attention.', 'Its far hills fade into the air, so the picture has depth.'][S.n % 3]} Click again for the next pair.`,
    draw(c, S, P, W, h, I) {
      if (I.mouse.clicked) { if (S.pick == null) S.pick = I.mouse.x > W / 2 ? 1 : 0; else { S.pick = null; S.n++; S.side = U.hash(S.n, 3) > 0.5 ? 1 : 0; } }
      const bad = [{ range: 1 - 0.75 * P.gap }, { sat: 1 + 2 * P.gap, focus: 1 - P.gap * 0.6 }, { atm: 1 - P.gap * 1.2 }][S.n % 3], pal = ['dusk', 'day', 'moss'][S.n % 3];
      U.split(c, h, ['A', 'B'], (c2, w, hh, i) => { Kit.landscape(c2, w, hh, { pal, seed: 3 + S.n, ...(i === S.side ? {} : bad) }); if (S.pick != null) { c2.strokeStyle = i === S.side ? INK.good : 'transparent'; c2.lineWidth = 6; c2.strokeRect(3, 3, w - 6, hh - 6); } });
    } });

  // A chair-like stool seen from an angle: symbol version against observed version.
  define('seeing-vs-naming', {
    hint: 'Pick an object near you and close one eye. Name three angles on it as clock hands ("that edge points to two o\'clock"). Now find the shape of one gap around it. You have just looked at it harder than you have all year.',
    h: 340, still: true, params: [range('t', 'From symbol to what is there', 0, 0, 1), toggle('gaps', 'Show the gaps instead'), toggle('flip', 'Upside down')],
    note: (P) => P.gaps ? 'Only the empty shapes are drawn. Your brain has no name for them, so it copies them honestly.' : P.t < 0.3 ? 'A table as an idea: flat front, equal legs, square top. It is what you know.' : P.t > 0.75 ? 'The same table as light reaches your eye: legs of different lengths, a squashed top, no right angles.' : 'Somewhere between knowing and seeing. Most beginner drawings live here.',
    draw(c, S, P, W, h) {
      c.fillStyle = '#e9e4da'; c.fillRect(0, 0, W, h); if (P.flip) { c.translate(W, h); c.rotate(Math.PI); }
      const m = (a, b) => [lerp(a[0], b[0], P.t), lerp(a[1], b[1], P.t)], top = [m([170, 80], [120, 128]), m([470, 80], [352, 84]), m([470, 160], [540, 122]), m([170, 160], [322, 186])];
      const L = [[m([180, 160], [128, 136]), m([180, 290], [134, 262])], [m([460, 160], [530, 132]), m([460, 290], [520, 246])], [m([250, 160], [322, 194]), m([250, 290], [322, 318])], [m([390, 160], [352, 180]), m([390, 290], [352, 214])]];
      const ink = '#4a3a2e';
      if (P.gaps) { U.poly(c, [L[0][0], L[2][0], L[2][1], L[0][1]], '#c7622f'); U.poly(c, [L[2][0], L[1][0], L[1][1], L[2][1]], '#2f6f86'); U.poly(c, top, '#e9e4da'); for (const l of L) U.line(c, ...l[0], ...l[1], '#e9e4da', 17); return; }
      L.slice().reverse().forEach((l, i) => U.line(c, ...l[0], ...l[1], i === 0 ? '#8b7460' : ink, 15)); U.poly(c, top, '#b98d5f', ink, 4); U.poly(c, [top[0], top[3], [top[3][0], top[3][1] + 14], [top[0][0], top[0][1] + 14]], '#8e6640', ink, 3); U.poly(c, [top[3], top[2], [top[2][0], top[2][1] + 14], [top[3][0], top[3][1] + 14]], '#a0774d', ink, 3);
    } });

  define('squint-test', {
    hint: 'Move the blur slider up until you can\'t tell what the objects are. Ask two questions. Where does my eye land? Is that where the picture wants it?',
    h: 330, params: [range('b', 'Squint', 0, 0, 20, 0.5), toggle('g', 'Grayscale'), toggle('bad', 'Weak version')],
    note: (P) => P.b < 4 ? 'Eyes open: all the detail. Now squint.' : P.bad ? 'The house and the hills melt into one gray. Nothing holds the picture together.' : 'Everything small is gone. The light sky, the dark trees and one warm spot remain.',
    draw(c, S, P, W, h) { Kit.landscape(c, W, h, { pal: 'dusk', seed: 5, person: true, ...(P.bad ? { range: 0.3, focus: 0.15, sat: 0.8 } : {}) }); greyIf(P.g, c, 0, 0, W, h); U.blur(c, 0, 0, W, h, P.b); } });

  define('describe-before-you-judge', {
    hint: 'In the demo, tap the parts in the order your eye visits them. Then read the four prompts and fill them in your head before you reveal the sample answers.',
    h: 340, pointer: true, params: [select('s', 'Step', [['0', '1. Describe'], ['1', '2. Analyze'], ['2', '3. Interpret'], ['3', '4. Judge']])], init: () => ({ taps: [] }),
    note: (P, S) => S.taps.length < 3 ? `Tap the three places your eye visits, in order. ${3 - S.taps.length} to go.` : ['Describe: a small lit house, low on the right. Very large dark trees at the left. A pale moon. Mostly blue.', 'Analyze: the only warm color is the window. The trees are four times taller than the house. The hills lie flat.', 'Interpret: it feels quiet and a little lonely, and still safe, since someone is awake in there.', 'Judge: as a cover for a calm winter story it works. For a horror story the window is too friendly.'][+P.s],
    draw(c, S, P, W, h, I) { if (I.mouse.clicked) { if (S.taps.length >= 3) S.taps = []; S.taps.push([I.mouse.x, I.mouse.y]); } Kit.landscape(c, W, h, { pal: 'night', seed: 6 }); S.taps.forEach((p, i) => { if (i) U.line(c, ...S.taps[i - 1], ...p, INK.mark, 2.5, [6, 5]); }); S.taps.forEach((p, i) => { U.circle(c, ...p, 14, INK.mark); U.text(c, String(i + 1), p[0], p[1] + 5, { align: 'center', color: '#fff', w: 700, size: 15 }); }); } });

  define('contrast-and-affinity', {
    hint: 'Move one slider at a time in the demo and feel the energy change. Then turn all of them to maximum and watch the picture stop saying anything.',
    h: 340, params: [range('v', 'Value contrast', 0.35), range('hu', 'Hue contrast', 0.1), range('si', 'Size contrast', 0.2), range('sh', 'Shape contrast', 0), range('an', 'Angle contrast', 0)],
    note: (P) => { const s = P.v + P.hu + P.si + P.sh + P.an, hi = ['v', 'hu', 'si', 'sh', 'an'].filter((k) => P[k] > 0.65).length; return s < 0.6 ? 'Nearly everything matches: calm, and close to asleep.' : hi >= 4 ? 'Every property is shouting. No single thing can lead any more.' : hi === 1 ? 'One loud property against quiet ones. You can say what this picture is about.' : 'Energy rises with each difference you add. Try to leave only one of them high.'; },
    draw(c, S, P, W, h) { const R = U.rng(12); c.fillStyle = css([0.62, 0.02, 250]); c.fillRect(0, 0, W, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const a = R(), b = R(), d = R(), e = R(), x = 60 + i * 74.5, y = 48 + j * 81, s = 21 * lerp(1, 0.35 + d * d * 2, P.si); c.save(); c.translate(x, y); c.rotate((e - 0.5) * 3 * P.an); const L = clamp(0.5 + (a - 0.5) * 1.1 * P.v), H = 250 + (b - 0.5) * 340 * P.hu; c.fillStyle = css([L, 0.06 + 0.1 * P.hu, H]); const k = P.sh * 2 * R(); U.spline(c, Kit.blobPts(0, 0, s, s, 1 + (k - 1) * P.sh, 40), { fill: c.fillStyle, tension: 0.2 }); c.restore(); } } });

  define('why-we-like-it', {
    hint: 'Slide complexity from left to right. Notice the point where you stop enjoying and start working. It is different for a wallpaper, a game screen and a road sign.',
    h: 340, params: [range('n', 'Complexity', 0.25), range('o', 'Order', 0.9)],
    note: (P) => P.n < 0.12 ? 'Clear at once, and nothing left to find.' : P.o < 0.35 && P.n > 0.5 ? 'A lot of parts and no structure: this is work.' : P.o > 0.75 && P.n > 0.4 ? 'Rich and still easy: the order lets you take in the detail.' : 'Order buys you room for complexity. Raise one, then the other.',
    draw(c, S, P, W, h) { const R = U.rng(5), n = Math.round(3 + P.n * 22), cols = [[0.35, 0.08, 265], [0.62, 0.17, 35], [0.8, 0.12, 85], [0.6, 0.08, 195]]; c.fillStyle = css([0.94, 0.02, 85]); c.fillRect(0, 0, W, h); for (let k = 0; k < n; k++) { const rings = 1 + Math.floor(k / 9), m = Math.min(9, n - (rings - 1) * 9), a = ((k % 9) / m) * Math.PI * 2 - Math.PI / 2, r = 38 + rings * 34, x = lerp(R() * W, W / 2 + Math.cos(a) * r, P.o), y = lerp(R() * h, h / 2 + Math.sin(a) * r, P.o), s = lerp(6 + R() * 26, 17 - rings * 2, P.o); c.save(); c.translate(x, y); c.rotate(lerp(R() * 6, a, P.o)); c.fillStyle = css(cols[Math.floor(lerp(R() * 4, (k % 9) % 3, P.o))]); c.beginPath(); c.ellipse(0, 0, s, s * 0.45, 0, 0, 7); c.fill(); c.restore(); } U.circle(c, lerp(R() * W, W / 2, P.o), lerp(R() * h, h / 2, P.o), 24, css(cols[1])); } });

  define('first-read', {
    hint: 'The demo shows the picture for a fraction of a second. Say what you saw. Then lengthen the exposure and notice what gets added, in which order.',
    h: 340, pointer: true, params: [select('t', 'Exposure', [['0.05', '50 ms'], ['0.2', '200 ms'], ['1', '1 second'], ['60', 'No limit']], '0.2')], init: () => ({ t: -0.6, n: 1 }),
    update(S, dt, P, I) { if (I.mouse.clicked || (I.auto && S.t > +P.t + 4)) { S.t = -0.6; S.n++; } S.t += dt; }, warm: 0,
    note: (P, S) => S.t < 0 ? 'Ready…' : S.t < +P.t ? 'Look!' : ['', 'What did you get? Probably a light sky and something dark. Click to see it again, or give yourself more time.', 'And now? Perhaps the lit spot on the right. That is the second read.'][Math.min(2, S.n)] || 'With each look, smaller and quieter things arrive. The order was designed.',
    draw(c, S, P, W, h) { c.fillStyle = '#777'; c.fillRect(0, 0, W, h); if (S.t >= 0 && S.t < +P.t) Kit.landscape(c, W, h, { pal: 'dusk', seed: 8, person: true }); else U.circle(c, W / 2, h / 2, 4, S.t < 0 ? '#fff' : '#aaa'); } });

  // ---------- Value ----------

  define('notan', {
    hint: 'Move the threshold in the demo. Find the setting where the picture is most readable. Then look at the black areas only: are they connected, or scattered like confetti?',
    h: 340, params: [range('t', 'Threshold', 0.52, 0.15, 0.9), select('v', 'View', [['2', 'Two values'], ['3', 'Three values'], ['0', 'Full picture']]), select('s', 'Design', [['a', 'Joined shapes'], ['b', 'Scattered']])],
    note: (P) => P.v === '0' ? 'Back to the full picture. Can you still see the black shapes inside it?' : P.s === 'b' ? 'Confetti: many small darks, none in charge.' : P.t < 0.3 ? 'Almost all light. The design has lost its weight.' : P.t > 0.75 ? 'Almost all dark. Only the brightest shapes are left.' : 'Trees, hills and foreground have joined into one large dark shape that carries the light one.',
    draw(c, S, P, W, h) { Kit.landscape(c, W, h, { pal: P.s === 'b' ? 'day' : 'moss', seed: 9, clutter: P.s === 'b' ? 3.5 : 0, person: true }); if (P.v === '0') return; U.filter(c, 0, 0, W, h, (r, g, b) => { const v = U.grey(r, g, b)[0] / 255; if (P.v === '3') { const k = v > P.t + 0.17 ? 236 : v > P.t - 0.17 ? 128 : 24; return [k, k, k]; } const k = v > P.t ? 236 : 22; return [k, k, k]; }); } });

  define('value-key', {
    hint: 'Use the two sliders to park the same scene in each corner: bright and soft, bright and hard, dark and soft, dark and hard. Give each corner a film title.',
    h: 340, params: [range('k', 'Key: dark to light', 0.5), range('c', 'Contrast', 0.5)],
    note: (P) => P.k < 0.35 ? (P.c > 0.55 ? 'Low key, hard contrast: a thriller. Someone is behind that window.' : 'Low key, soft contrast: murky, sad, underwater.') : P.k > 0.65 ? (P.c > 0.55 ? 'High key, hard contrast: noon, graphic, confident.' : 'High key, soft contrast: a dream, a memory, a perfume advert.') : 'The middle of both: a weather report. Pick a corner.',
    draw(c, S, P, W, h) { Kit.landscape(c, W, h, { seed: 7, pal: 'moss', grey: true, tone: ([L]) => [clamp((L - 0.55) * lerp(0.3, 1.5, P.c) + lerp(0.24, 0.8, P.k), 0.03, 0.985), 0, 0] }); } });

  define('local-value', {
    hint: 'Move the light and watch the measured numbers of the two patches cross over. Your brain will keep telling you the white block is lighter. The numbers disagree.',
    h: 340, params: [range('light', 'Light strength', 0.85), toggle('chips', 'Compare the two patches side by side', true)],
    note: (P, S) => `White block in shadow: ${S.a}. Dark block in light: ${S.b}. ${S.a < S.b ? 'The "white" one is darker, and your brain still calls it white.' : 'Turn the light up until they cross.'}`,
    draw(c, S, P, W, h) {
      const amb = 0.13, key = P.light * 1.05, wh = 0.85, dk = 0.17, v = (al, l) => Math.round(U.toGamma(clamp(al * (amb + key * l))) * 255), g = (n) => `rgb(${n},${n},${n})`;
      c.fillStyle = U.grad(c, 0, 0, W, 0, [[0, g(v(0.42, 0.75))], [1, g(v(0.42, 0.5))]]); c.fillRect(0, 0, W, h); c.fillStyle = g(v(0.5, 0.95)); c.fillRect(0, 210, W, h - 210);
      const cube = (x, al) => { U.poly(c, [[x + 130, 262], [x + 330, 290], [x + 250, 312], [x + 66, 300]], g(v(0.5, 0.05))); U.poly(c, [[x, 120], [x + 70, 146], [x + 70, 292], [x, 256]], g(v(al, 0.9))); U.poly(c, [[x + 70, 146], [x + 140, 118], [x + 140, 252], [x + 70, 292]], g(v(al, 0.0))); U.poly(c, [[x, 120], [x + 70, 146], [x + 140, 118], [x + 72, 96]], g(v(al, 1))); };
      cube(110, wh); cube(370, dk); S.a = v(wh, 0); S.b = v(dk, 0.9);
      if (P.chips) { U.circle(c, 216, 196, 7, null, INK.mark, 2.5); U.circle(c, 402, 206, 7, null, INK.mark, 2.5); c.fillStyle = g(S.a); c.fillRect(W / 2 - 70, 18, 70, 48); c.fillStyle = g(S.b); c.fillRect(W / 2, 18, 70, 48); U.tag(c, 'white, in shadow', W / 2 - 76, 42, { align: 'right' }); U.tag(c, 'dark, in light', W / 2 + 76, 42); } } });

  define('relative-value', {
    hint: 'Drag the background and watch the center square "change". Then switch on the bridge that joins the two squares and see that they never did.',
    h: 330, params: [range('bg', 'Difference between backgrounds', 0.9), range('v', 'Value of the squares', 0.55, 0.3, 0.8), toggle('br', 'Connect the squares')],
    note: (P) => P.br ? 'One bar, one value. It still seems to change along its length.' : P.bg > 0.5 ? 'The two small squares are the same gray. Connect them to check.' : 'With similar backgrounds the two squares agree again.',
    draw(c, S, P, W, h) { const v = css([P.v, 0, 0]); c.fillStyle = css([lerp(P.v, 0.12, P.bg), 0, 0]); c.fillRect(0, 0, W / 2, h); c.fillStyle = css([lerp(P.v, 0.97, P.bg), 0, 0]); c.fillRect(W / 2, 0, W / 2, h); c.fillStyle = v; c.fillRect(W / 4 - 55, h / 2 - 55, 110, 110); c.fillRect((W * 3) / 4 - 55, h / 2 - 55, 110, 110); if (P.br) c.fillRect(W / 4, h / 2 - 20, W / 2, 40); } });

  define('edges', {
    hint: 'Slide from "all hard" to "varied". The subject doesn\'t change. Notice how the picture starts to feel like it has air in it.',
    h: 350, params: [range('e', 'All hard to varied', 1), toggle('map', 'Show edge strength')],
    note: (P) => P.map ? 'Red is hard, blue is soft or lost. The hard ones sit around the lit face.' : P.e < 0.3 ? 'Every border is equally sharp: a cut-out on cardboard.' : 'The dark side of the head and coat dissolves into the wall. Your brain finishes the shape on its own.',
    draw(c, S, P, W, h) {
      const e = P.e, bg = [0.2, 0.025, 60], coat = mixc([0.33, 0.05, 260], [0.205, 0.028, 60], e), skinL = [0.8, 0.075, 62], skinD = mixc([0.45, 0.08, 40], [0.235, 0.035, 48], e);
      function mixc(a, b, t) { return U.mix(a, b, t); }
      c.fillStyle = U.radial(c, 250, 130, 430, [[0, css([0.34, 0.035, 65])], [1, css(bg)]]); c.fillRect(0, 0, W, h);
      const layer = (fn, b) => { c.save(); if (b > 0.2) c.filter = `blur(${b * c.getTransform().a}px)`; fn(); c.restore(); };
      layer(() => U.spline(c, [[130, 360], [160, 290], [258, 244], [330, 236], [408, 252], [500, 300], [530, 370]], { fill: css(coat) }), 7 * e);
      layer(() => U.spline(c, [[130, 360], [160, 290], [258, 244], [296, 262], [250, 370]], { fill: css([0.42, 0.055, 262]) }), 1.5 * e);
      layer(() => U.spline(c, [[320, 62], [378, 82], [396, 140], [380, 204], [338, 246], [300, 244], [290, 130]], { fill: css(skinD) }), 6 * e);
      layer(() => { c.fillStyle = css(mixc([0.3, 0.05, 50], [0.2, 0.03, 55], e)); U.spline(c, [[256, 96], [286, 52], [346, 44], [394, 76], [406, 150], [384, 128], [352, 90], [296, 88]], { fill: c.fillStyle }); }, 5 * e);
      layer(() => U.spline(c, [[314, 84], [268, 96], [258, 134], [246, 164], [258, 174], [260, 204], [286, 238], [318, 240], [322, 200], [308, 168], [326, 132]], { fill: css(skinL) }), 0.4);
      layer(() => U.spline(c, [[314, 84], [326, 132], [308, 168], [322, 200], [318, 240], [334, 236], [344, 190], [334, 150], [344, 110]], { fill: css([0.58, 0.11, 45]) }), 1 + 5 * e);
      c.fillStyle = css([0.25, 0.04, 40]); c.beginPath(); c.ellipse(282, 142, 11, 4.5, 0.1, 0, 7); c.fill(); U.line(c, 268, 127, 298, 126, css([0.32, 0.05, 45]), 4); U.line(c, 262, 208, 286, 210, css([0.5, 0.12, 25]), 4); U.poly(c, [[268, 246], [300, 262], [322, 300], [330, 262], [318, 244]], css([0.93, 0.02, 90]));
      if (P.map) { const seg = [[[258, 134], [246, 164], [260, 204], [286, 238]], [[268, 246], [300, 262], [322, 300]], [[130, 350], [160, 290], [258, 244]], [[394, 76], [406, 150], [380, 204], [338, 246]], [[408, 252], [500, 300], [530, 350]]], s = [1, 0.95, lerp(1, 0.6, e), lerp(1, 0.02, e), lerp(1, 0, e)]; seg.forEach((q, i) => U.spline(c, q, { close: false, stroke: css([0.66, 0.2, lerp(255, 30, s[i])]), lw: 5 })); } } });
})();
