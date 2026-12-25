// Marketing and social demos about video: a trailer timeline, wishlists out of views, and the opening of a short clip
(() => {
  const { define, U } = window.Demo; const { C } = U;
  const plain = (n) => Math.round(n).toLocaleString('en-US');

  // One frame of a made-up game, wide or tall. kind says what the shot is of.
  function shot(ctx, kind, x, y, w, h, t, theme = 'dusk') {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    const k = Math.min(h / 150, w / 110), floor = h * 0.8, say = (label, py, size, color) => { ctx.fillStyle = color; ctx.font = U.font(size * k, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, w / 2, py); };
    if (kind === 'logo') {
      U.shape(ctx, 0, 0, w, h, C.bg2); U.circle(ctx, w / 2, h * 0.36, 17 * k, C.violet); U.circle(ctx, w / 2 + 6 * k, h * 0.33, 14 * k, C.bg2);
      if (h > 60) say('MOON STUDIO', h * 0.64, 12, C.ink);
    } else if (kind === 'story') {
      U.shape(ctx, 0, 0, w, h, '#0b0c0d'); if (h > 60) { say('Long ago,', h * 0.42, 14, C.ink); say('the lights went out', h * 0.58, 11, C.mute); } else say('Long ago...', h * 0.5, 52, C.ink);
    } else {
      U.world(ctx, 0, 0, w, h, { theme, line: floor, camera: kind === 'view' ? t * 14 : 0 });
      U.platform(ctx, -4, floor, w + 8, h - floor + 4, { open: true });
      if (kind === 'view') U.prop(ctx, 'tree', w * 0.7 - t * 5, floor, 62 * k);
      if (kind === 'title') { ctx.fillStyle = '#101112aa'; ctx.fillRect(0, 0, w, h); if (h > 60) { say('LANTERN RUN', h * 0.44, 15, C.yellow); say('add it to your wishlist', h * 0.62, 9, C.ink); } else U.prop(ctx, 'flag', w / 2, floor, 22); }
      if (kind === 'hype') { ctx.fillStyle = C.accent + 'cc'; ctx.fillRect(0, h * 0.24, w, 46 * k); say('YOU WILL NOT', h * 0.24 + 15 * k, 13, C.bg); say('BELIEVE THIS', h * 0.24 + 32 * k, 13, C.bg); }
      if (kind === 'jump' || kind === 'hype') {
        const run = (t * 0.5) % 1, up = run > 0.28 && run < 0.72, lift = up ? Math.sin((run - 0.28) / 0.44 * Math.PI) * 40 * k : 0;
        U.prop(ctx, 'spikes', w * 0.5, floor, 18 * k); if (run < 0.5) U.prop(ctx, 'coin', w * 0.5, floor - 46 * k, 16 * k);
        U.hero(ctx, w * (0.1 + run * 0.8), floor - lift, { h: 38 * k, color: C.info, run: up ? null : t * 10, air: up });
      }
      if (kind === 'fight') {
        const hit = (t * 1.1) % 1, on = hit > 0.45 && hit < 0.65;
        U.hero(ctx, w * 0.62, floor, { h: 58 * k, color: C.accent, kind: 'brute', face: -1, flash: on, hurt: on });
        U.hero(ctx, w * (0.3 + (on ? 0.08 : 0)), floor, { h: 38 * k, color: C.info });
        U.blade(ctx, w * (0.36 + (on ? 0.08 : 0)), floor - 16 * k, on ? 0.1 : -1.1, 30 * k); if (on) U.burst(ctx, w * 0.56, floor - 26 * k, 20 * k, C.yellow, 8, t);
      }
      if (kind === 'find') {
        const run = Math.min(1, (t * 0.55) % 1.7);
        U.prop(ctx, 'chest', w * 0.72, floor, 30 * k); U.hero(ctx, w * (0.12 + run * 0.4), floor, { h: 38 * k, color: C.info, run: run < 1 ? t * 10 : null });
        if (run === 1) for (let c = 0; c < 3; c++) U.prop(ctx, 'coin', w * (0.62 + c * 0.1), floor - (36 + 8 * Math.sin(t * 6 + c)) * k, 14 * k);
      }
      if (PLAY.has(kind)) for (let c = 0; c < 3; c++) U.prop(ctx, 'heart', (12 + c * 14) * k, 20 * k, 11 * k);
    }
    ctx.restore();
  }
  const PLAY = new Set(['jump', 'fight', 'find']);
  function phone(ctx, x, y, w, h, body) {
    U.shape(ctx, x - 7, y - 10, w + 14, h + 20, C.bg2, C.line); body(); ctx.fillStyle = C.line; ctx.fillRect(x + w / 2 - 12, y + h + 4, 24, 2);
  }

  // ---- game-trailers ----
  const NAMES = { logo: 'logo', story: 'story text', view: 'scenery', title: 'title', jump: 'play', fight: 'play', find: 'play' };
  const INK = { logo: C.violet, story: C.violet, view: C.blue, title: C.yellow };
  const inkOf = (kind) => INK[kind] || C.good;
  const CUTS = {
    'logo, story, then play': ['logo', 'story', 'view', 'jump', 'fight', 'title'],
    'a taste of play, then logo': ['jump', 'logo', 'fight', 'view', 'find', 'title'],
    'play all the way': ['jump', 'fight', 'find', 'fight', 'logo', 'title'],
  };
  const TL = { x: 24, y: 292, w: 592, h: 54 }, LOOK = 10;
  const spans = (S, P) => { let at = 0; return S.clips.map((c) => { const long = { logo: P.logo, story: 6, view: 4, title: 3 }[c.kind] ?? 5, from = at; at += long; return { c, from, to: at }; }); };
  define('game-trailers', {
    h: 392, fidelity: 'model', modelNote: 'The clips and their lengths are made up. The ten second mark comes from Valve, who warn that a customer in the Discovery Queue may give you less than ten seconds. The preview runs at double speed.',
    hint: 'Drag the clips along the timeline to recut the trailer. Watch the number of seconds before the first moment of play, and what fits before the ten second mark.',
    params: [
      { k: 'cut', label: 'Order of the clips', type: 'select', options: Object.keys(CUTS), v: 'logo, story, then play' },
      { k: 'logo', label: 'Logo length', min: 1, max: 8, step: 1, v: 4, unit: ' s' },
    ],
    init: (P) => ({ t: 0, cut: P.cut, clips: CUTS[P.cut].map((kind, id) => ({ kind, id })), drag: null, was: false }),
    update(S, dt, P, I) {
      if (S.cut !== P.cut) { S.cut = P.cut; S.clips = CUTS[P.cut].map((kind, id) => ({ kind, id })); S.t = 0; S.drag = null; }
      const list = spans(S, P), total = list[list.length - 1].to, m = I.mouse, at = ((m.x - TL.x) / TL.w) * total;
      if (m.down && !S.was && m.y > TL.y - 8 && m.y < TL.y + TL.h + 8) { const got = list.find((s) => at >= s.from && at < s.to); if (got) S.drag = { id: got.c.id, off: at - got.from }; }
      S.was = m.down; if (!m.down) S.drag = null;
      if (S.drag) {
        const i = S.clips.findIndex((c) => c.id === S.drag.id), me = list[i], from = at - S.drag.off, to = from + me.to - me.from, next = list[i + 1], prev = list[i - 1];
        S.drag.x = TL.x + (from / total) * TL.w;
        if (next && to > (next.from + next.to) / 2) { S.clips.splice(i, 2, next.c, me.c); S.t = 0; } else if (prev && from < (prev.from + prev.to) / 2) { S.clips.splice(i - 1, 2, me.c, prev.c); S.t = 0; }
      } else S.t = (S.t + dt * 2) % (total + 1);
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const list = spans(S, P), total = list[list.length - 1].to, t = Math.min(S.t, total - 0.01), now = list.find((s) => t >= s.from && t < s.to), first = list.find((s) => PLAY.has(s.c.kind)).from;
      const early = list.filter((s) => PLAY.has(s.c.kind)).reduce((a, s) => a + Math.max(0, Math.min(LOOK, s.to) - s.from), 0);
      U.lanes(ctx, H, [{ label: 'your trailer', good: first <= 2, verdict: `${early} of the first ${LOOK} s are play`, caption: first >= LOOK ? 'Somebody who gives you ten seconds leaves without seeing the game.' : first ? `There are ${early} seconds of play before the ten second mark.` : `A visitor knows at once what they will do, and sees ${early} seconds of play before the ten second mark.` }], (c) => {
        U.shape(c, 21, 43, 342, 198, C.bg, C.line); shot(c, now.c.kind, 24, 46, 336, 192, t - now.from, now.c.id % 2 ? 'desert' : 'dusk');
        c.fillStyle = first ? C.bad : C.good; c.font = U.font(58, 700); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(String(first), 386, 100);
        const wide = c.measureText(String(first)).width; U.text(c, first === 1 ? 'second' : 'seconds', 396 + wide, 82, C.ink, 14); U.text(c, 'before the first play', 396 + wide, 100, C.mute, 12);
        U.text(c, 'What the first ten seconds show', 386, 140, C.ink, 12);
        for (let k = 0; k < LOOK; k++) { const s = list.find((q) => k + 0.5 >= q.from && k + 0.5 < q.to), on = t >= k; c.globalAlpha = on ? 1 : 0.35; U.shape(c, 386 + k * 23, 150, 20, 26, s ? inkOf(s.c.kind) : C.bg2); c.globalAlpha = 1; }
        [['play', C.good], ['scenery', C.blue], ['logo, text', C.violet], ['title', C.yellow]].forEach(([name, color], k) => { const lx = 386 + (k % 2) * 104, ly = 200 + Math.floor(k / 2) * 20; c.fillStyle = color; c.fillRect(lx, ly - 9, 10, 10); U.text(c, name, lx + 16, ly, C.mute, 11.5); });
        const X = (s) => TL.x + (s / total) * TL.w, block = (s, bx, lift) => {
          const w = X(s.to) - X(s.from) - 3, color = inkOf(s.c.kind), y = TL.y - lift; U.shape(c, bx, y, w, TL.h, C.bg2, color);
          shot(c, s.c.kind, bx + 2, y + 2, w - 4, TL.h - 20, 0.9, s.c.id % 2 ? 'desert' : 'dusk'); c.fillStyle = color; c.fillRect(bx, y + TL.h - 17, w, 17);
          c.save(); c.beginPath(); c.rect(bx, y, w, TL.h); c.clip(); U.text(c, w > 62 ? NAMES[s.c.kind] : NAMES[s.c.kind].split(' ')[0], bx + w / 2, y + TL.h - 5, C.bg, 11, 'center'); c.restore();
        };
        U.text(c, 'drag a clip to move it', TL.x + TL.w / 2, TL.y + TL.h + 18, C.mute, 11, 'center');
        const held = S.drag && list.find((s) => s.c.id === S.drag.id);
        list.forEach((s) => { if (s !== held) block(s, X(s.from), 0); }); if (held) block(held, U.clamp(S.drag.x, 8, W - 60), 8);
        c.fillStyle = C.ink; c.fillRect(Math.round(X(t)) - 1, TL.y - 8, 2, TL.h + 16);
        const mark = X(LOOK); c.fillStyle = C.accent; for (let y = TL.y - 10; y < TL.y + TL.h + 8; y += 6) c.fillRect(Math.round(mark) - 1, y, 2, 3);
        U.text(c, '10 s, and some have gone', mark, TL.y - 16, C.accent, 11, 'center');
        U.text(c, '0 s', TL.x, TL.y + TL.h + 18, C.mute, 11); U.text(c, `${total} s`, TL.x + TL.w, TL.y + TL.h + 18, C.mute, 11, 'right');
      });
    },
  });

  // ---- short-form-video ----
  const VIEWS = { '10,000': 1e4, '100,000': 1e5, '1 million': 1e6, '10 million': 1e7 }, COLS = 80, ROWS = 25, CROWD = COLS * ROWS;
  const CASES = [{ rate: 197, name: 'one viral clip, 2022', color: C.info }, { rate: 2042, name: 'Mortal Rite, 253 clips', color: C.yellow }];
  define('short-form-video', {
    h: 404, fidelity: 'model', modelNote: 'The division is exact. The two marked rates are what developers reported in 2022: 571,000 views and about 2,900 wishlists for one clip of a visual novel, and 126 million views and 61,749 wishlists for all of Mortal Rite. Neither proves that each wishlist came from a view.',
    hint: 'Every dot is one view of the clip, and a heart is a wishlist. Change how many views it takes to get one, and compare with the two rates developers have reported. It is a division, not a forecast.',
    params: [
      { k: 'views', label: 'Views', type: 'select', options: Object.keys(VIEWS), v: '100,000' },
      { k: 'rate', label: 'Views for one wishlist', min: 100, max: 5000, step: 100, v: 2000 },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t += dt; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const views = VIEWS[P.views], got = views / P.rate, page = Math.floor(S.t / 4.5), shown = Math.min(CROWD, ((S.t % 4.5) / 3.2) * CROWD), gx = 172, gy = 74, step = 5.55;
      U.lanes(ctx, H, [{ label: `${P.views} views`, verdict: `about ${plain(got)} wishlists`, verdictGood: true, caption: P.rate >= 1500 ? 'Views in the thousands bring a handful of wishlists. Look at who stays and who clicks.' : 'A clip that reaches people who want this kind of game needs far fewer views.' }], (c) => {
        phone(c, 32, 56, 108, 192, () => { const s = S.t % 9; shot(c, s < 3 ? 'jump' : s < 6 ? 'fight' : 'find', 32, 56, 108, 192, S.t, s < 3 ? 'dusk' : s < 6 ? 'castle' : 'desert'); });
        U.text(c, `${plain(CROWD)} of those views`, gx, 60, C.ink, 12);
        const hearts = []; c.fillStyle = C.bg2; for (let k = Math.floor(shown); k < CROWD; k++) c.fillRect(gx + (k % COLS) * step, gy + Math.floor(k / COLS) * step, 3.5, 3.5);
        for (let k = 0; k < shown; k++) {
          const x = gx + (k % COLS) * step, y = gy + Math.floor(k / COLS) * step, n = page * CROWD + k, group = Math.floor(n / P.rate);
          if (n % P.rate === Math.floor(P.rate * (0.15 + 0.7 * U.hash(group, 11)))) hearts.push([x, y, k]); else { c.fillStyle = U.hash(k, page) > 0.5 ? '#5d6468' : '#474d51'; c.fillRect(x, y, 3.5, 3.5); }
        }
        hearts.forEach(([x, y, k]) => { const age = (shown - k) / CROWD, size = 17 + 14 * Math.max(0, 1 - age * 9); U.circle(c, x + 2, y + 2, size * 0.62, C.bg); U.prop(c, 'heart', x + 2, y + 2 + size / 2, size); });
        U.text(c, hearts.length === 1 ? '1 wishlist' : `${hearts.length} wishlists`, gx + COLS * step - 2, 60, C.good, 12, 'right');
        U.text(c, P.rate > CROWD ? 'Sometimes 2,000 views bring nobody.' : 'The rest watched or swiped, and moved on.', gx, gy + ROWS * step + 18, C.mute, 11.5);
        const x0 = 44, x1 = 596, y = 336, X = (r) => x0 + (Math.log(r / 100) / Math.log(50)) * (x1 - x0);
        U.text(c, 'Views for one wishlist', x0, 282, C.ink, 12);
        c.fillStyle = C.line; c.fillRect(x0, y, x1 - x0, 2);
        [100, 500, 1000, 5000].forEach((r) => { c.fillStyle = C.line; c.fillRect(X(r), y - 4, 1, 10); U.text(c, plain(r), X(r), y + 22, C.mute, 11, r === 100 ? 'left' : r === 5000 ? 'right' : 'center'); });
        CASES.forEach((q) => { U.circle(c, X(q.rate), y + 1, 5, q.color); U.text(c, q.name, X(q.rate), y + 40, q.color, 11.5, 'center'); });
        const mx = X(P.rate), bob = Math.sin(S.t * 4) * 1.5; c.fillStyle = C.ink; c.beginPath(); c.moveTo(mx, y - 8 + bob); c.lineTo(mx - 6, y - 17 + bob); c.lineTo(mx + 6, y - 17 + bob); c.fill(); U.text(c, `your clip: ${plain(P.rate)}`, U.clamp(mx, x0 + 44, x1 - 44), y - 23, C.ink, 12, 'center');
      });
    },
  });

  // ---- first-three-seconds ----
  // Chance to leave per second, as [until second, rate]. Made up, to show shapes.
  const OPEN = {
    'logo and a slow pan': { leave: [[3, 0.29], [99, 0.06]], cut: (t) => (t < 1.8 ? 'logo' : t < 3.6 ? 'view' : t % 6 < 3 ? 'jump' : 'fight'), note: 'Most people leave before the game appears. The good part plays to those who are left.' },
    'the game, already moving': { leave: [[3, 0.1], [99, 0.045]], cut: (t) => (t % 7 < 2.6 ? 'fight' : t % 7 < 4.8 ? 'jump' : 'find'), note: 'The first frame shows what the clip is about, and the rest keeps that promise.' },
    'a loud promise, then nothing': { leave: [[3, 0.08], [7, 0.24], [99, 0.09]], cut: (t) => (t < 3 ? 'hype' : 'view'), note: 'Nearly everybody is there at three seconds. Then they see that the promise was empty.' },
  };
  const kept = (o, t) => { let sum = 0, from = 0; for (const [to, rate] of o.leave) { sum += rate * Math.max(0, Math.min(t, to) - from); from = to; if (t <= to) break; } return Math.exp(-sum); };
  const PEOPLE = 36;
  define('first-three-seconds', {
    h: 414, fidelity: 'model', modelNote: 'The three curves are invented to show typical shapes. No platform publishes numbers like these for you to aim at. Three seconds is marked because Instagram counts its skip rate there.',
    hint: 'Pick an opening and watch the crowd leave. Compare how many stay past three seconds with how many reach the end. A simple model, not a forecast.',
    params: [
      { k: 'open', label: 'The clip opens with', type: 'select', options: Object.keys(OPEN), v: 'logo and a slow pan' },
      { k: 'long', label: 'Clip length', min: 8, max: 40, step: 1, v: 15, unit: ' s' },
    ],
    init: (P) => ({ t: 0, key: P.open + P.long }),
    update(S, dt, P) { if (S.key !== P.open + P.long) { S.key = P.open + P.long; S.t = 0; } S.t = (S.t + dt) % (P.long + 1.8); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const o = OPEN[P.open], t = Math.min(S.t, P.long), at3 = kept(o, 3), end = kept(o, P.long); let mean = 0; for (let s = 0.05; s < P.long; s += 0.1) mean += kept(o, s) * 0.1;
      U.lanes(ctx, H, [{ label: P.open, good: at3 > 0.6 && end > 0.3, verdict: `${Math.round(kept(o, t) * 100)}% still watching at ${t.toFixed(1)} s`, caption: o.note }], (c) => {
        phone(c, 32, 54, 124, 220, () => shot(c, o.cut(t), 32, 54, 124, 220, t, 'dusk')); c.fillStyle = C.ink; c.fillRect(32, 271, 124 * (t / P.long), 3);
        for (let k = 0; k < PEOPLE; k++) {
          const rank = ((k * 23 + 7) % PEOPLE + 0.5) / PEOPLE, px = 200 + (k % 12) * 34, py = 86 + Math.floor(k / 12) * 40;
          let gone = 0; if (kept(o, t) < 1 - rank) { let a = 0, b = t; for (let n = 0; n < 14; n++) { const m = (a + b) / 2; if (kept(o, m) < 1 - rank) b = m; else a = m; } gone = S.t - a; }
          if (gone < 0.7) U.hero(c, px + gone * 34, py, { h: 28, color: gone ? C.bad : C.info, face: gone ? 1 : -1, run: gone ? gone * 14 : null, alpha: 1 - gone / 0.7 }); else { c.fillStyle = C.grid; c.fillRect(px - 6, py - 2, 12, 2); }
        }
        const gx = 214, gw = 392, gy = 194, gh = 110, X = (s) => gx + (s / P.long) * gw, Y = (v) => gy + (1 - v) * gh, line = (q, upto) => { const pts = []; for (let s = 0; s <= upto; s += P.long / 130) pts.push([X(s), Y(kept(q, s))]); return pts; };
        [0, 0.5, 1].forEach((v) => { c.fillStyle = C.grid; c.fillRect(gx, Y(v), gw, 1); U.text(c, `${v * 100}%`, gx - 6, Y(v) + 4, C.mute, 11, 'right'); });
        c.fillStyle = C.accent + '22'; c.fillRect(gx, gy, X(3) - gx, gh);
        Object.values(OPEN).forEach((q) => { if (q !== o) line(q, P.long).forEach(([x, y], n) => { if (n % 3 === 0) { c.fillStyle = '#6b7174'; c.fillRect(x - 1, y - 1, 2, 2); } }); });
        const pts = line(o, Math.max(t, P.long / 60)); if (pts.length > 1) U.area(c, pts, Y(0), C.info, { alpha: 0.22, step: 4, edge: 3 });
        c.fillStyle = C.accent; c.fillRect(X(3), gy - 6, 1, gh + 10); U.text(c, '3 s', X(3), Y(0) + 17, C.accent, 11.5, 'center'); U.text(c, '0 s', gx, Y(0) + 17, C.mute, 11, 'center'); U.text(c, `${P.long} s`, gx + gw, Y(0) + 17, C.mute, 11, 'right');
        U.text(c, 'dotted: the other two openings', gx + gw / 2 + 14, Y(0) + 17, C.mute, 11, 'center');
        [['stayed past 3 s', `${Math.round(at3 * 100)}%`, at3 > 0.6, t >= 3], ['reached the end', `${Math.round(end * 100)}%`, end > 0.3, t >= P.long], ['average watch time', `${mean.toFixed(1)} s`, mean / P.long > 0.5, t >= P.long]].forEach(([name, value, ok, ready], k) => {
          const bx = 24 + k * 200; U.shape(c, bx, 344, 192, 44, C.bg2, C.line); U.text(c, name, bx + 12, 371, C.mute, 12); U.text(c, ready || t > 5 ? value : '...', bx + 180, 372, !ready && t <= 5 ? C.mute : ok ? C.good : C.bad, 17, 'right');
        });
      });
    },
  });
})();
