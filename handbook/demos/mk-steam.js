// Marketing demos: what each part of the store listens to, what a link report misses, and how full the stores are
(() => {
  const { define, U } = window.Demo; const { C } = U;

  // The made-up game all three demos sell.
  function capsule(ctx, x, y, w, h, t = 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    U.world(ctx, 0, 0, w, h, { theme: 'dusk', line: h * 0.8 });
    U.platform(ctx, -2, h * 0.8, w + 4, h * 0.2 + 4);
    if (h > 24) { U.hero(ctx, w * 0.36, h * 0.8, { h: h * 0.56, color: C.info, run: t * 7 }); U.prop(ctx, 'coin', w * 0.72, h * 0.66, h * 0.26); }
    ctx.restore();
  }

  // ---- steam-visibility ----
  // What Valve's visibility page, calendar page and 2023 slides say each place reacts to. rated = held back by a Mostly Negative score.
  const PLACES = [
    { name: 'Popular Upcoming', hears: 'wish', look: 'list' },
    { name: 'Personal Calendar', hears: 'wish', look: 'calendar', rated: true },
    { name: 'Launch email', hears: 'wish', look: 'mail' },
    { name: 'New releases', hears: 'all', look: 'queue' },
    { name: 'New & Trending', hears: 'buy', look: 'list', rated: true },
    { name: 'Top Sellers', hears: 'buy', look: 'list' },
    { name: 'Front page', hears: 'buy', look: 'big', rated: true },
    { name: 'Genre pages', hears: 'tag', look: 'grid', rated: true },
  ];
  const SIGNALS = {
    'more wishlists': { key: 'wish', color: C.pink, icon: 'heart', caption: 'wishlists open the lists of games to come, and an email on launch day; the lists after launch mostly do not count them' },
    'more buying and playing': { key: 'buy', color: C.yellow, icon: 'coin', caption: 'people paying and playing is what the busiest places follow, in launch week and long after' },
    'better tags and languages': { key: 'tag', color: C.blue, icon: 'flag', caption: 'tags and languages do not add rank; they decide which players the store tries your game on' },
    'more clicks on the page': { key: 'click', color: C.violet, icon: 'pointer', caption: 'Valve says page traffic by itself moves nothing; only what those visitors do next can' },
  };
  const TILE = { x: 188, y: 42, w: 104, h: 132, gapX: 9, gapY: 14 };
  const tileAt = (k) => [TILE.x + (k % 4) * (TILE.w + TILE.gapX), TILE.y + Math.floor(k / 4) * (TILE.h + TILE.gapY)];
  const stateOf = (place, P) => {
    if (place.hears === 'all') return 'base';
    if (place.hears !== SIGNALS[P.signal].key) return 'off';
    return place.rated && P.score < 40 ? 'held' : 'on';
  };

  function shop(ctx, look, x, y, w, h, on, t) { // one part of the store; your game is in it when `on` is above 0
    const other = (ox, oy, ow, oh) => { ctx.fillStyle = C.line; ctx.fillRect(ox, oy, ow, oh); };
    const mine = (ox, oy, ow, oh) => { if (on < 0.02) return; ctx.save(); ctx.globalAlpha *= on; capsule(ctx, ox, oy, ow, oh, t); ctx.restore(); };
    if (look === 'list') {
      const row = h / 4;
      for (let k = 0; k < 4; k++) { other(x, y + k * row, 26, row - 4); ctx.fillStyle = C.grid; ctx.fillRect(x + 30, y + k * row, w - 30, row - 4); }
      if (on > 0.02) { const oy = y + row - 4; ctx.save(); ctx.globalAlpha *= on; U.shape(ctx, x - 3, oy - 1, w + 6, row + 6, C.info); capsule(ctx, x, oy + 2, 38, row, t); U.text(ctx, 'yours', x + 57, oy + 17, C.bg, 11, 'center'); ctx.restore(); }
    } else if (look === 'calendar') {
      const cw = w / 4, ch = h / 3;
      for (let k = 0; k < 12; k++) { ctx.fillStyle = C.grid; ctx.fillRect(x + (k % 4) * cw, y + Math.floor(k / 4) * ch, cw - 3, ch - 3); if ([0, 3, 6, 9].includes(k)) other(x + (k % 4) * cw + 3, y + Math.floor(k / 4) * ch + 5, cw - 9, ch - 13); }
      mine(x + cw, y + ch, cw * 2 - 3, ch * 2 - 3);
    } else if (look === 'mail') {
      const ex = x + 4, ey = y + 20, ew = w - 8, eh = h - 26, up = on * 16;
      mine(ex + 12, ey - up + 2, ew - 24, 36);
      U.shape(ctx, ex, ey + 12, ew, eh - 12, C.line);
      ctx.strokeStyle = C.mute; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex + 2, ey + 14); ctx.lineTo(ex + ew / 2, ey + 34); ctx.lineTo(ex + ew - 2, ey + 14); ctx.stroke();
    } else if (look === 'big') { other(x, y + 6, w, h - 22); mine(x, y + 6, w, h - 22); for (let k = 0; k < 4; k++) { ctx.fillStyle = k ? C.line : C.ink; ctx.fillRect(x + w / 2 - 24 + k * 13, y + h - 10, 9, 3); }
    } else if (look === 'grid') { for (let k = 0; k < 4; k++) { const ox = x + (k % 2) * (w / 2), oy = y + Math.floor(k / 2) * (h / 2); other(ox, oy, w / 2 - 4, h / 2 - 4); if (k === 1) mine(ox, oy, w / 2 - 4, h / 2 - 4); }
    } else { // queue: cards that pass one by one, yours among them
      const u = (t * 0.4) % 3;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      for (let k = -1; k < 4; k++) { const ox = x + (k - (u % 1)) * (w * 0.62) + 8, n = Math.floor(u) + k; if (((n % 3) + 3) % 3 === 1) mine(ox, y + 14, w * 0.55, h - 30); else other(ox, y + 14, w * 0.55, h - 30); }
      ctx.restore();
    }
  }

  define('steam-visibility', {
    h: 350, fidelity: 'model', modelNote: 'Which place reacts to what follows Valve\'s own visibility and calendar pages, read in December 2026. Real places mix more signals, and Valve does not publish the weights.',
    hint: 'Eight places on the store where your game can appear. Change what you improve and see which places light up. Then drop the review score below 40%. A simplified map of what Valve says, not its formula.',
    params: [
      { k: 'signal', label: 'What you bring', type: 'select', options: Object.keys(SIGNALS), v: 'more wishlists' },
      { k: 'score', label: 'Positive reviews', min: 20, max: 95, step: 5, v: 80, unit: '%' },
    ],
    init: () => ({ t: 0, lit: PLACES.map(() => 0) }),
    update(S, dt, P) {
      S.t += dt;
      PLACES.forEach((place, k) => { const goal = { on: 1, base: 1, held: 0, off: 0 }[stateOf(place, P)]; S.lit[k] += (goal - S.lit[k]) * Math.min(1, dt * 5); });
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const signal = SIGNALS[P.signal], states = PLACES.map((p) => stateOf(p, P)), n = states.filter((s) => s === 'on' || s === 'base').length;
      const held = states.includes('held');
      const lane = { label: 'where the store shows your game', good: n > 2, verdict: `${n} of 8 places`, caption: held ? 'below 40% positive the store holds a game back, however good the other signals are' : signal.caption };
      U.lanes(ctx, H, [lane], (c) => {
        // source
        const sx = 82, sy = 180;
        U.glow(c, sx, sy, 78, signal.color, 0.3 + 0.08 * Math.sin(S.t * 3));
        U.panel(c, 20, 112, 124, 136);
        if (signal.icon === 'pointer') { for (let k = 0; k < 3; k++) U.pointer(c, 48 + k * 24, 150 + ((k * 7 + Math.floor(S.t * 4 + k)) % 2) * 6); }
        else for (let k = 0; k < 3; k++) U.prop(c, signal.icon, 50 + k * 32, 180 + Math.sin(S.t * 3 + k) * 4, 28);
        const words = P.signal.split(' '), cut = Math.ceil(words.length / 2);
        U.text(c, words.slice(0, cut).join(' '), sx, 214, signal.color, 13, 'center'); U.text(c, words.slice(cut).join(' '), sx, 231, signal.color, 13, 'center');
        // tiles
        PLACES.forEach((place, k) => {
          const [x, y] = tileAt(k), state = states[k], on = S.lit[k], color = place.hears === 'all' ? C.mute : signal.color;
          U.shape(c, x, y, TILE.w, TILE.h, C.bg2, state === 'on' ? color : C.grid);
          c.save(); c.globalAlpha = state === 'off' || state === 'held' ? 0.55 + 0.45 * on : 1;
          shop(c, place.look, x + 9, y + 12, TILE.w - 18, 88, on, S.t + k);
          c.restore();
          U.text(c, place.name, x + TILE.w / 2, y + 116, state === 'off' ? C.mute : C.ink, 11, 'center');
          if (state === 'held') U.tag(c, x + TILE.w / 2, y + 58, 'held back', C.bad);
          if (place.hears === 'all') U.text(c, 'every new game', x + TILE.w / 2, y + 128, C.mute, 10.5, 'center');
        });
        // sparks that run along the gutters from what you bring to the places that react to it
        PLACES.forEach((place, k) => {
          if (states[k] !== 'on') return;
          const [x, y] = tileAt(k), gutter = Math.floor(k / 4) ? TILE.y + TILE.h + TILE.gapY / 2 : TILE.y - 5;
          const path = k % 4 === 0 ? [[146, sy], [164, sy], [164, y + 56], [x, y + 56]] : [[146, sy], [164, sy], [164, gutter], [x + TILE.w / 2, gutter], [x + TILE.w / 2, y]];
          const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), total = lengths.reduce((a, b) => a + b, 0);
          c.strokeStyle = signal.color + '55'; c.lineWidth = 2; c.beginPath(); path.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke();
          for (let s = 0; s < 3; s++) {
            let d = ((S.t * 130 + (s * total) / 3 + k * 17) % total), i = 0;
            while (d > lengths[i]) d -= lengths[i++];
            const u = d / lengths[i]; c.fillStyle = signal.color; c.fillRect(U.lerp(path[i][0], path[i + 1][0], u) - 3, U.lerp(path[i][1], path[i + 1][1], u) - 3, 6, 6);
          }
        });
        if (signal.key === 'click') for (let s = 0; s < 4; s++) { const u = (S.t * 0.5 + s / 4) % 1; c.globalAlpha = 1 - u; c.fillStyle = signal.color; c.fillRect(146 + u * 30, sy - 4 + Math.sin(s * 9) * 22 * u, 6, 6); c.globalAlpha = 1; }
      });
    },
  });

  // ---- measuring-social ----
  // Made-up numbers: of 24 people who tap the link, how many are signed in there, and how many look the game up later.
  const POSTS = { 'a short video app': { seen: 2, later: 8 }, 'a forum read on a computer': { seen: 8, later: 3 }, 'your own newsletter': { seen: 10, later: 3 } };
  const TAPS = 24, NORMAL = 4, LOOP = 13;
  const METHODS = ['the link report', 'this week minus a normal week'];
  const crowdOf = (P) => {
    const { seen, later } = POSTS[P.post], r = U.rng(11), list = [];
    for (let k = 0; k < TAPS; k++) list.push(k);
    list.sort(() => r() - 0.5);
    return list.map((id, k) => ({ kind: id < seen ? 'seen' : id < seen + later ? 'later' : 'gone', at: k * 0.3, bob: r() * 6 })).concat(Array.from({ length: NORMAL }, (_, k) => ({ kind: 'normal', at: 0.8 + k * 2.1, bob: k })));
  };
  const TINT = { seen: C.good, later: C.yellow, gone: C.mute, normal: C.blue };
  const TOP = 152, LOW = 244, JAR = 548;
  const ROUTE = {
    seen: [[104, TOP, 0], [262, TOP, 1.5], [JAR, TOP, 4]],
    later: [[104, TOP, 0], [262, TOP, 1.5], [262, TOP, 2], [300, LOW, 2.9], [390, LOW, 3.8], [390, LOW, 4.3], [JAR, LOW, 5.6]],
    gone: [[104, TOP, 0], [262, TOP, 1.5], [262, TOP, 2.1], [196, LOW, 3.2]],
    normal: [[322, LOW + 0, 0], [390, LOW, 0.8], [390, LOW, 1.3], [JAR, LOW, 2.6]],
  };
  function along(route, age) {
    for (let k = 1; k < route.length; k++) if (age < route[k][2]) { const [a, b] = [route[k - 1], route[k]], u = (age - a[2]) / (b[2] - a[2]); return { x: U.lerp(a[0], b[0], u), y: U.lerp(a[1], b[1], u), moving: Math.hypot(b[0] - a[0], b[1] - a[1]) > 4, face: b[0] < a[0] ? -1 : 1 }; }
    return null;
  }

  define('measuring-social', {
    h: 390, fidelity: 'model', modelNote: 'The people and the counts are made up. What each road does to the report follows Valve\'s UTM documentation: only visits by signed-in users can be tied to a wishlist.',
    hint: 'One post sends people to your store page. Change where you post and how you count, then compare the two bars. A simple model with made-up numbers.',
    params: [
      { k: 'post', label: 'You post in', type: 'select', options: Object.keys(POSTS), v: 'a short video app' },
      { k: 'method', label: 'You count with', type: 'select', options: METHODS, v: METHODS[0] },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % LOOP; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const crowd = crowdOf(P), { seen, later } = POSTS[P.post], real = seen + later, compare = P.method === METHODS[1];
      const done = (kind) => crowd.filter((p) => p.kind === kind && S.t - p.at >= ROUTE[kind].at(-1)[2]).length;
      const got = { seen: done('seen'), later: done('later'), normal: done('normal') };
      const count = compare ? real : seen;
      const lane = { label: 'wishlists that came from one post', good: compare || seen / real > 0.7, verdict: `you count ${compare ? 'about ' : ''}${count} of ${real}`,
        caption: compare ? 'subtracting a normal week also catches the people who came back on their own; the answer has an error bar, and one lucky feature in the same week would spoil it' : 'the report is honest but partial: it sees only people who were signed in to the store where they tapped' };
      U.lanes(ctx, H, [lane], (c, w) => {
        // the two roads
        c.fillStyle = C.grid; c.fillRect(96, TOP, 480, 3); c.fillRect(190, LOW, 386, 3);
        // phone or screen with the post
        const wide = P.post !== 'a short video app';
        U.shape(c, 16, wide ? 74 : 48, 80, wide ? 62 : 128, C.bg, C.mute); capsule(c, 21, wide ? 79 : 58, 70, wide ? 46 : 100, S.t);
        if (wide) { c.fillStyle = C.mute; c.fillRect(50, 136, 12, 12); c.fillRect(38, 148, 36, 4); } else U.circle(c, 56, 167, 4, C.line);
        U.text(c, 'your post', 56, wide ? 170 : 194, C.ink, 12, 'center');
        // store page opened from the post
        U.shape(c, 226, 56, 72, 62, C.bg2, C.line); capsule(c, 231, 61, 62, 34, 0); U.shape(c, 231, 100, 62, 12, C.good);
        U.text(c, 'store page', 262, 50, C.ink, 12, 'center');
        U.tag(c, 418, 98, 'signed in here: counted', C.good);
        // the computer at home
        U.prop(c, 'screen', 390, LOW - 26, 46); U.text(c, 'searches for it later, on another device', 398, LOW + 20, C.yellow, 11, 'center');
        // the wishlist: one heart for each person, coloured by the road
        U.shape(c, JAR + 8, 64, 72, LOW - 58, C.bg2, C.line); U.text(c, 'wishlists', JAR + 44, 56, C.ink, 12, 'center');
        const hearts = [...Array(got.normal).fill('normal'), ...Array(got.later).fill('later'), ...Array(got.seen).fill('seen')];
        hearts.forEach((kind, k) => { const hx = JAR + 20 + (k % 3) * 24, hy = LOW - 14 - Math.floor(k / 3) * 24; c.fillStyle = TINT[kind]; c.fillRect(hx - 7, hy - 8, 6, 6); c.fillRect(hx + 1, hy - 8, 6, 6); c.fillRect(hx - 9, hy - 6, 18, 6); c.fillRect(hx - 6, hy, 12, 4); c.fillRect(hx - 3, hy + 4, 6, 3); });
        // people
        for (const p of crowd) {
          const at = S.t >= p.at && along(ROUTE[p.kind], S.t - p.at); if (!at) continue;
          const known = p.kind === 'normal' || S.t - p.at > 1.5;
          U.hero(c, at.x, at.y, { h: 30, color: known ? TINT[p.kind] : C.ink, face: at.face, run: at.moving ? S.t * 9 + p.bob : null, alpha: p.kind === 'gone' && S.t - p.at > 2.4 ? 1 - (S.t - p.at - 2.4) / 0.8 : 1 });
        }
        U.text(c, 'leaves', 150, LOW + 4, C.mute, 11, 'center');
        // the two bars
        const X = 190, unit = 26, bar = (y, label, parts, total) => { U.text(c, label, X - 12, y + 14, C.ink, 12, 'right'); let x = X; parts.forEach(([n, color, alpha]) => { c.globalAlpha = alpha ?? 1; c.fillStyle = color; for (let k = 0; k < n; k++) c.fillRect(x + k * unit, y, unit - 3, 19); x += n * unit; c.globalAlpha = 1; }); U.text(c, total, x + 8, y + 14, C.ink, 13); };
        bar(290, 'came from the post', [[seen, C.good], [later, C.yellow]], `${real}`);
        bar(320, 'you count', [[count, compare ? C.violet : C.good]], compare ? `${real}, give or take 3` : `${seen}`);
        U.text(c, compare ? `${real + NORMAL} this week minus ${NORMAL} in a normal week` : 'the rest shows up in your total with no name on it', X, 358, C.mute, 11);
      });
    },
  });

  // ---- crowded-stores ----
  // Reported numbers. Releases and disclosures: PCGame.com, read 24 December 2026. 1,000 reviews: Chris Zukowski with VG Insights data, January 2026.
  const YEARS = [['2023', 12879, 191], ['2024', 17377, 2328], ['2025', 20508, 4931], ['2026', 35468, 15994]];
  const BANDS = [['under 10', 22265, 11647], ['10 to 49', 7526, 2752], ['50 to 99', 1798, 571], ['100 to 999', 3034, 886], ['1,000 or more', 832, 135]];
  const HITS = [['2022', 337], ['2023', 354], ['2024', 445], ['2025', 608]];
  const VIEWS = {
    'who got noticed in 2026': { rows: BANDS, per: 100, verdict: '63% have under 10 reviews', good: false, unit: 'games by number of reviews', caption: 'the flood lands on the first shelf: most new games are barely seen by anyone, with or without AI' },
    'how many came out each year': { rows: YEARS, per: 100, verdict: '2026: 35,468 so far', good: false, unit: 'games released on Steam', caption: 'releases grew by about 15,000 in one year, and games that disclose AI are most of that growth' },
    'how many reached 1,000 reviews': { rows: HITS, per: 10, verdict: '337, then 608', good: true, unit: 'games of that year, counted each January', caption: 'while releases climbed, more games found a crowd, not fewer; it shows room for hits, and says nothing about the games in the middle' },
  };
  const FILL = 5.5, REST = 4.5;

  define('crowded-stores', {
    h: 380, fidelity: 'measured', modelNote: 'Releases and AI disclosures: PCGame.com, read on 24 December 2026. Games that reached 1,000 reviews: Chris Zukowski, from VG Insights data, January 2026. Disclosure is self-reported.',
    hint: 'Reported numbers from Steam, drawn as boxes on shelves. Switch between the three counts, and turn the AI color on and off to see where those games land.',
    params: [
      { k: 'view', label: 'Count', type: 'select', options: Object.keys(VIEWS), v: 'who got noticed in 2026' },
      { k: 'ai', label: 'Color games that disclose AI', type: 'bool', v: true },
    ],
    init: () => ({ t: 0, view: '' }),
    update(S, dt, P) { if (S.view !== P.view) { S.view = P.view; S.t = 0; } S.t = (S.t + dt) % (FILL + REST); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const view = VIEWS[P.view], { rows, per } = view, showAi = P.ai && rows !== HITS;
      U.lanes(ctx, H, [{ label: `${view.unit}, one box = ${per}`, good: view.good, verdict: view.verdict, caption: view.caption }], (c, w) => {
        const floor = 316, left = 20, room = (w - 40) / rows.length, wide = room - 14, step = per === 10 ? 14 : 9, across = Math.floor(wide / step);
        // back wall of the shop
        c.fillStyle = C.bg2; c.fillRect(0, 28, w, floor - 28);
        rows.forEach(([name, total, ai = 0], k) => {
          const x = left + k * room + 7, boxes = Math.round(total / per), withAi = Math.round(ai / per), inset = (wide - across * step) / 2;
          let landed = 0;
          c.fillStyle = C.grid; c.fillRect(x - 5, 40, 3, floor - 40); c.fillRect(x + wide + 2, 40, 3, floor - 40);
          for (let n = 0; n < boxes; n++) {
            const land = (n / boxes) * FILL * (0.35 + 0.65 * Math.min(1, boxes / 120)) + 0.3, age = S.t - land + 0.45;
            if (age < 0) break;
            if (age > 0.4) landed = n + 1;
            const col = n % across, row = Math.floor(n / across), rest = floor - (row + 1) * step, drop = 1 - Math.min(1, age / 0.45) ** 2;
            const color = rows === HITS ? C.yellow : showAi && n < withAi ? C.bad : C.blue;
            const bx = x + inset + col * step, by = U.lerp(rest, 34, drop);
            c.fillStyle = color; c.fillRect(bx, by, step - 1.5, step - 1.5);
            c.fillStyle = 'rgba(16,17,18,.38)'; c.fillRect(bx + 1.5, by + (step - 1.5) * 0.55, step - 4.5, 1.5);
          }
          c.fillStyle = C.line; c.fillRect(x - 6, floor, wide + 12, 5);
          const high = Math.ceil(landed / across) * step, sit = floor - high - (rows === BANDS && k === 4 ? 58 : 8);
          U.text(c, total.toLocaleString('en-US'), x + wide / 2, Math.max(48, Math.min(floor - 16, sit)), C.ink, 14, 'center');
          U.text(c, name, x + wide / 2, floor + 21, C.ink, 12, 'center');
          if (showAi) U.text(c, `${Math.round((ai / total) * 100)}% disclose AI`, x + wide / 2, floor + 37, C.bad, 11, 'center');
        });
        // someone made it to the last shelf
        if (rows === BANDS) U.hero(c, left + 4.5 * room, floor - 9, { h: 44, color: C.info });
      });
    },
  });
})();
