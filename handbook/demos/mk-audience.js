// Marketing demos about the people on the other side: who a game is for, what they remember of it, how many games they already have
(() => {
  const { define, U } = window.Demo; const { C } = U;
  const ease = (u) => { const x = U.clamp(u, 0, 1); return x * x * (3 - 2 * x); };
  const pop = (t, at) => ease((t - at) / 0.25);

  function person(ctx, x, y, k, color, look = 0) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 9 * k, Math.PI, 0); ctx.lineTo(x + 9 * k, y + 10 * k); ctx.lineTo(x - 9 * k, y + 10 * k); ctx.closePath(); ctx.fill();
    U.circle(ctx, x, y - 13 * k, 7 * k, '#f0cfae');
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y - 14.5 * k, 7.4 * k, Math.PI, 0); ctx.fill();
    ctx.fillStyle = C.bg; ctx.fillRect(x - 3.4 * k + look * k, y - 13 * k, 1.8 * k, 2.6 * k); ctx.fillRect(x + 1.6 * k + look * k, y - 13 * k, 1.8 * k, 2.6 * k);
  }
  const cut = (ctx, x, y, w, h, paint) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); paint(w, h); ctx.restore(); };

  // ---- know-your-audience: a map of made-up games, and where the tags put yours ----
  const MOOD = { Cozy: C.good, Difficult: C.accent, Horror: C.violet };
  const WANT = { Cozy: 'a quiet evening', Difficult: 'a hard fight', Horror: 'a good scare' };
  const COLUMN = [104, 320, 536], ROW = [66, 164, 262];
  const GENRES = ['Platformer', 'Farming sim', 'Deckbuilder'], MOODS = Object.keys(MOOD), EXTRA = ['Indie', 'Fishing', 'Co-op'];
  const GAMES = [
    ['Nine Woolly Clouds', 0, 0, 'Co-op', 'dawn', 'flag'], ['Ouch, Again', 0, 1, '', 'lab', 'spikes'], ['Do Not Run Upstairs', 0, 2, '', 'castle', 'door'],
    ['Turnip and Tide', 1, 0, 'Fishing', 'dusk', 'tree'], ['Dry Year Seven', 1, 1, 'Co-op', 'desert', 'barrel'], ['The Field Hums', 1, 2, 'Fishing', 'night', 'rock'],
    ['Tea for Four Aces', 2, 0, '', 'snow', 'heart'], ['House Always Bites', 2, 1, 'Co-op', 'city', 'shield'], ['Dealt in Bone', 2, 2, '', 'cavern', 'chest'],
  ].map(([name, g, m, extra, theme, prop]) => ({ name, genre: GENRES[g], mood: MOODS[m], extra, theme, prop, x: COLUMN[g], y: ROW[m] }));
  const STEP = 1.3, LOOP = 12;
  const tagsAt = (P, t) => [...new Set(['Indie', t > STEP && P.genre, t > STEP * 2 && P.mood, t > STEP * 3 && P.extra])].filter(Boolean);
  // A rare tag says more than a common one, so it pulls harder.
  const pull = (game, tags) => (tags.includes(game.genre) ? 1 : 0) + (tags.includes(game.mood) ? 0.85 : 0) + (game.extra && tags.includes(game.extra) ? 1.1 : 0);
  function place(P, t) {
    const tags = tagsAt(P, t), near = GAMES.map((game) => ({ game, pull: pull(game, tags) })).sort((a, b) => b.pull - a.pull);
    if (!near[0].pull) return { tags, near: [], x: 212, y: 130 };
    const [a, b] = near, same = a.game.x === b.game.x;
    const side = a.game.x > 400 ? -1 : 1;
    return { tags, near: near.slice(0, 3).filter((n) => n.pull), x: same ? a.game.x + side * 106 : U.lerp(a.game.x, b.game.x, 108 / Math.abs(b.game.x - a.game.x)), y: same ? U.lerp(a.game.y, b.game.y, 0.3) : U.lerp(a.game.y, b.game.y, 0.42) };
  }
  define('know-your-audience', {
    h: 370, fidelity: 'model', modelNote: 'Nine made-up games and a simple rule: each tag you share pulls you closer, and a rare tag pulls harder than a common one. Steam says the same about its tags, but does not publish the weights.',
    hint: 'Change one tag at a time and watch which games yours lands next to. Their players are the ones who will see it. A simple model, not how a store really ranks.',
    params: [
      { k: 'genre', label: 'Genre tag', type: 'select', options: GENRES, v: GENRES[0] },
      { k: 'mood', label: 'Mood tag', type: 'select', options: MOODS, v: 'Cozy' },
      { k: 'extra', label: 'One more tag', type: 'select', options: EXTRA, v: 'Fishing' },
    ],
    init: (P) => ({ t: STEP + 0.2, clock: 0, x: 212, y: 130, key: P.genre + P.mood + P.extra }),
    update(S, dt, P) {
      const key = P.genre + P.mood + P.extra;
      if (key !== S.key) { S.key = key; S.t = STEP * 3 + 0.1; }
      S.t += dt; S.clock += dt; if (S.t > LOOP) S.t = 0;
      const to = place(P, S.t), k = 1 - Math.exp(-dt * 5); S.x += (to.x - S.x) * k; S.y += (to.y - S.y) * k;
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const { tags, near } = place(P, S.t), best = near[0]?.game;
      const moods = [...new Set(near.map((n) => n.game.mood))];
      const lane = {
        label: 'a map of games that share tags', verdict: best ? `closest: ${best.name}` : 'closest: nothing in particular',
        caption: !best ? 'every game here is tagged Indie, so that tag alone says nothing about who yours is for'
          : moods.length === 1 ? `the players of all three neighbors want ${WANT[moods[0]]}, so that is what they will expect from yours` : `the neighbors want different things: ${moods.map((m) => WANT[m]).join(', or ')}. Players of ${best.name} come first`,
      };
      U.lanes(ctx, H, [lane], (c) => {
        U.gridBg(c, W, H, 32);
        GAMES.forEach((g) => { c.strokeStyle = C.line; c.setLineDash([2, 5]); c.lineWidth = 1; if (!best) { c.beginPath(); c.moveTo(g.x, g.y); c.lineTo(S.x, S.y); c.stroke(); } c.setLineDash([]); });
        near.forEach(({ game, pull: p }) => {
          c.strokeStyle = MOOD[game.mood] + 'aa'; c.lineWidth = 1.5 + p * 2.2; c.beginPath(); c.moveTo(game.x, game.y); c.lineTo(S.x, S.y); c.stroke(); c.lineWidth = 1;
        });
        GAMES.forEach((g) => {
          const on = near.some((n) => n.game === g), w = 92, h = 48;
          c.globalAlpha = on || !best ? 1 : 0.38;
          U.shape(c, g.x - w / 2 - 2, g.y - h / 2 - 2, w + 4, h + 4, on ? MOOD[g.mood] : C.line);
          cut(c, g.x - w / 2, g.y - h / 2, w, h, () => { U.world(c, 0, 0, w, h, { theme: g.theme, line: 38 }); U.platform(c, -4, 38, w + 8, 14); U.prop(c, g.prop, w * 0.5, 39, 25); });
          U.text(c, g.name, g.x, g.y + h / 2 + 15, on ? C.ink : C.mute, 11, 'center');
          c.globalAlpha = 1;
        });
        // players walk over from the neighbors, more of them from the closest one
        near.forEach(({ game, pull: p }, n) => {
          for (let k = 0; k < Math.round(p * 2); k++) {
            const u = 0.14 + 0.86 * ((S.clock * 0.22 + k / Math.round(p * 2) + n * 0.17) % 1), x = U.lerp(game.x, S.x, u), y = U.lerp(game.y, S.y, u);
            c.globalAlpha = Math.min(1, (u - 0.14) * 6, (1 - u) * 5); person(c, x, y - Math.abs(Math.sin(S.clock * 9 + k)) * 2, 0.62, MOOD[game.mood]); c.globalAlpha = 1;
          }
        });
        U.circle(c, S.x, S.y, 27 + Math.sin(S.clock * 3) * 1.5, C.accent + '30'); U.circle(c, S.x, S.y, 21, C.bg, C.accent);
        U.hero(c, S.x, S.y + 14, { h: 28, color: C.info, face: 1 });
        U.tag(c, S.x, S.y - 29, 'your game', C.accent);
        c.fillStyle = C.bg; c.fillRect(0, H - 48, W, 48); c.fillStyle = C.rule; c.fillRect(0, H - 48, W, 1);
        U.text(c, 'its tags', 16, H - 21, C.mute, 12);
        let x = 78;
        tags.forEach((tag) => { c.font = U.font(12, 600); const tw = c.measureText(tag).width + 20, tone = MOOD[tag] || (tag === 'Indie' ? C.mute : C.info); U.shape(c, x, H - 37, tw, 24, C.bg2, tone); U.text(c, tag, x + tw / 2, H - 21, tone, 11.5, 'center'); x += tw + 8; });
      });
    },
  });

  // ---- one-line-hook: one post in a feed, two seconds, then ask what it was ----
  const LINES = {
    'a bit of story': ['In a broken world, a', 'forgotten light awakens.'],
    'a list of features': ['Explore, craft, upgrade.', '40 levels and 12 bosses!'],
    'what you do': ['You are a lighthouse.', 'Look away and ships sink.'],
  };
  const IMAGES = ['the logo', 'a landscape', 'the strange moment'];
  const RECALL = {
    line: { 'a bit of story': 'Some fantasy story?', 'a list of features': 'You craft things. I think.', 'what you do': 'You are the lighthouse!' },
    image: { 'the logo': 'A dark one, with a title.', 'a landscape': 'The sea. Was it a wallpaper?', 'the strange moment': 'A lighthouse with an eye!' },
    tell: ['What post?', 'Hm, I forgot what it was called.', 'So if I blink, they sink? Show me!'],
  };
  const SEE = 2, SCROLL = 0.5, END = 8.5, POST = 206;
  function boat(ctx, x, y, k) {
    ctx.fillStyle = '#b5623c'; ctx.beginPath(); ctx.moveTo(x - 24 * k, y - 9 * k); ctx.lineTo(x + 24 * k, y - 9 * k); ctx.lineTo(x + 15 * k, y + 4 * k); ctx.lineTo(x - 17 * k, y + 4 * k); ctx.fill();
    ctx.fillStyle = '#e9e2d2'; ctx.fillRect(x - 24 * k, y - 11 * k, 48 * k, 3 * k); ctx.fillStyle = '#5b4238'; ctx.fillRect(x - 1 * k, y - 46 * k, 2.5 * k, 36 * k);
    ctx.fillStyle = '#f6f4ec'; ctx.beginPath(); ctx.moveTo(x + 3 * k, y - 44 * k); ctx.lineTo(x + 21 * k, y - 15 * k); ctx.lineTo(x + 3 * k, y - 15 * k); ctx.fill();
    ctx.fillStyle = '#c9d6da'; ctx.beginPath(); ctx.moveTo(x - 3 * k, y - 38 * k); ctx.lineTo(x - 17 * k, y - 15 * k); ctx.lineTo(x - 3 * k, y - 15 * k); ctx.fill();
  }
  function lighthouse(ctx, w, h, t) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0c1730'); g.addColorStop(1, '#2c5570'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let k = 0; k < 24; k++) { ctx.fillStyle = '#ffffff80'; ctx.fillRect(U.hash(k, 1) * w, U.hash(k, 2) * h * 0.5, 1.5, 1.5); }
    const sea = h * 0.72, x = w * 0.27, top = h * 0.3, sweep = Math.sin(t * 1.3) * 0.16;
    ctx.fillStyle = '#f7e08a55'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + w, top + Math.tan(0.1 + sweep) * w); ctx.lineTo(x + w, top + Math.tan(0.42 + sweep) * w); ctx.fill();
    ctx.fillStyle = '#123246'; ctx.fillRect(0, sea, w, h);
    ctx.fillStyle = '#ffffff30'; for (let k = 0; k < 9; k++) ctx.fillRect((k * 37 + t * 9) % w, sea + 6 + (k % 3) * 9, 14, 1.5);
    boat(ctx, w * 0.66, sea + 5 + Math.sin(t * 2) * 1.5, 1);
    ctx.save(); ctx.translate(w * 0.9, sea + 15); ctx.rotate(0.7); boat(ctx, 0, 0, 0.62); ctx.restore();
    ctx.fillStyle = '#4c4650'; ctx.beginPath(); ctx.ellipse(x, sea + 8, 36, 13, 0, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) { const a = top + 11 + ((sea - top - 8) * k) / 5, b = top + 11 + ((sea - top - 8) * (k + 1)) / 5, wa = 11 + k * 1.6, wb = 12.6 + k * 1.6; ctx.fillStyle = k % 2 ? '#e9e2d2' : '#d9503f'; ctx.beginPath(); ctx.moveTo(x - wa, a); ctx.lineTo(x + wa, a); ctx.lineTo(x + wb, b); ctx.lineTo(x - wb, b); ctx.fill(); }
    const lid = t % 3 > 2.8 ? 0.15 : 1;
    ctx.fillStyle = '#d9503f'; ctx.beginPath(); ctx.moveTo(x - 18, top - 14); ctx.lineTo(x, top - 28); ctx.lineTo(x + 18, top - 14); ctx.fill();
    ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.ellipse(x, top - 1, 17, 13 * lid, 0, 0, 7); ctx.fill();
    if (lid === 1) { U.circle(ctx, x + 6, top + 1 + sweep * 14, 7, '#2b8f9c'); U.circle(ctx, x + 8, top + 1 + sweep * 14, 3.6, '#10131a'); }
  }
  function hookImage(ctx, kind, w, h, t) {
    if (kind === IMAGES[2]) return lighthouse(ctx, w, h, t);
    U.world(ctx, 0, 0, w, h, { theme: 'night', line: h * 0.76 });
    if (kind === IMAGES[1]) { ctx.fillStyle = '#123246'; ctx.fillRect(0, h * 0.76, w, h); ctx.fillStyle = '#ffffff30'; for (let k = 0; k < 8; k++) ctx.fillRect((k * 41 + t * 6) % w, h * 0.8 + (k % 3) * 8, 16, 1.5); return; }
    ctx.fillStyle = '#0a0b10b0'; ctx.fillRect(0, 0, w, h);
    U.text(ctx, 'EMBERLIGHT', w / 2, h / 2 + 2, '#e8d9a8', 25, 'center'); U.text(ctx, 'THE LAST VIGIL', w / 2, h / 2 + 22, C.mute, 11, 'center');
  }
  const OTHERS = [['Launch day! Please share', 'dawn', 'flag', '#8fc1e8'], ['New boss, what do you think?', 'cavern', 'cannon', '#f3a9c4'], ['My cat found the build', 'lab', 'crate', '#c3aef0'], ['Two years of work, one clip', 'desert', 'tree', '#f2e3a6'], ['Hot take about inventories', 'city', 'chest', '#ff86b2']];
  define('one-line-hook', {
    h: 384, fidelity: 'model', modelNote: 'The game, the feed and the three answers are made up to show the idea. Nobody was tested. To know what your own post leaves behind, show it to real people for two seconds and ask.',
    hint: 'A post for a made-up game is on screen for two seconds. Then we ask three people what it was. Change the line and the picture and read their answers. We wrote the answers, so try your own post on real people.',
    params: [
      { k: 'line', label: 'The line', type: 'select', options: Object.keys(LINES), v: 'a bit of story' },
      { k: 'image', label: 'The picture', type: 'select', options: IMAGES, v: IMAGES[2] },
    ],
    init: (P) => ({ t: 0, clock: 0, round: 0, key: P.line + P.image }),
    update(S, dt, P) { if (S.key !== P.line + P.image) { S.key = P.line + P.image; S.t = 0; S.round++; } S.t += dt; S.clock += dt; if (S.t > END) { S.t = 0; S.round++; } },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const goodLine = P.line === 'what you do', goodImage = P.image === IMAGES[2], sum = goodLine + goodImage;
      const asked = S.t > SCROLL + SEE + 0.3, left = U.clamp(SCROLL + SEE - S.t, 0, SEE);
      const lane = {
        label: asked ? 'the post is gone. What was it?' : 'people scrolling through a feed', good: asked ? sum === 2 : null,
        verdict: asked ? ['nobody can say what the game is', 'half the idea got through', 'they can retell the game'][sum] : `your post: ${left.toFixed(1)} s left`,
        caption: ['neither the line nor the picture says what the player does', goodLine ? 'the line explains the game, but the picture could belong to a thousand others' : 'the picture stops people, but the line does not say what you do in the game', 'the line says what you do and the picture shows the same thing, so one glance is enough'][sum],
      };
      U.lanes(ctx, H, [lane], (c) => {
        const px = 26, pw = 252, top = 40, ph = H - top - 22;
        U.shape(c, px - 7, top - 6, pw + 14, ph + 12, '#2b2e31', C.line);
        // the feed: slides our post in, holds it two seconds, then flicks on
        const away = S.t > SCROLL + SEE ? ease((S.t - SCROLL - SEE) / 0.45) * 2 + Math.max(0, S.t - SCROLL - SEE - 0.45) * 0.16 : 0;
        const offset = (1 - ease(S.t / SCROLL)) * 2 - away;
        cut(c, px, top, pw, ph, () => {
          c.fillStyle = C.bg; c.fillRect(0, 0, pw, ph);
          for (let k = -4; k <= 5; k++) {
            const y = 58 + (k + offset) * POST, ours = k === 0; if (y > ph || y < -POST) continue;
            const other = OTHERS[(((k + S.round * 2) % 5) + 5) % 5];
            U.shape(c, 6, y, pw - 12, POST - 8, C.bg2, ours ? C.accent : undefined);
            U.circle(c, 22, y + 18, 8, ours ? C.accent : other[3]);
            const words = ours ? LINES[P.line] : [other[0]];
            words.forEach((w2, n) => U.text(c, w2, 37, y + (words.length > 1 ? 16 : 22) + n * 16, ours ? C.ink : C.mute, 12));
            cut(c, 12, y + 42, pw - 24, POST - 56, (w, h) => {
              if (ours) hookImage(c, P.image, w, h, S.clock); else { U.world(c, 0, 0, w, h, { theme: other[1], line: h * 0.8 }); U.platform(c, -4, h * 0.8, w + 8, h * 0.3); U.prop(c, other[2], w * 0.62, h * 0.8, 40); U.hero(c, w * 0.3, h * 0.8, { h: 42, color: other[3], face: 1, run: S.clock * 8 }); }
            });
          }
        });
        if (!asked) { c.fillStyle = C.line; c.fillRect(px, H - 20, pw, 4); c.fillStyle = C.accent; c.fillRect(px, H - 20, (pw * left) / SEE, 4); }
        const rows = [['What do you do in it?', RECALL.line[P.line], goodLine], ['What did it look like?', RECALL.image[P.image], goodImage], ['Would you tell a friend?', RECALL.tell[sum], sum === 2]];
        rows.forEach(([ask, answer, ok], k) => {
          const y = 104 + k * 104, x = 326, a = pop(S.t, SCROLL + SEE + 0.4 + k * 0.7);
          person(c, x, y, 1.5, [C.blue, C.yellow, C.violet][k], a > 0 ? 1 : -1);
          if (a <= 0) { if (!asked) U.text(c, '...', x + 36, y - 10, C.line, 16); return; }
          U.text(c, ask, x + 32, y - 28, C.mute, 12);
          c.globalAlpha = a; U.shape(c, x + 30, y - 19, 248, 34, C.bg2, ok ? C.good : C.line);
          U.text(c, answer, x + 42, y + 3, ok ? C.good : C.ink, 12.5); c.globalAlpha = 1;
        });
      });
    },
  });

  // ---- market-research: the hits of a genre, then everything else that was released ----
  // Releases of 2025 and how many passed 1,000 reviews, by Chris Zukowski, January 2026.
  const MARKET = { 'Open world survival craft': [15, 72], Puzzle: [14, 4022], Horror: [39, 1208], Metroidvania: [3, 269], 'Roguelike deckbuilder': [11, 212] };
  const SIZE = 3.6, BIN = 288, ACROSS = Math.floor(BIN / SIZE);
  // a heap: the cells nearest to the bottom middle fill first
  const HEAP = Array.from({ length: ACROSS * 52 }, (_, k) => [k % ACROSS, Math.floor(k / ACROSS)]).sort((a, b) => a[1] + Math.abs(a[0] - ACROSS / 2) * 0.55 - b[1] - Math.abs(b[0] - ACROSS / 2) * 0.55);
  const TINT = [C.accent, C.info, C.yellow, C.pink, C.violet, C.good, C.blue];
  const POUR = 1.7, FALL = 2.6, ROUND = 10;
  define('market-research', {
    h: 388, modelNote: 'Real counts: games released on Steam in 2025 and how many had at least 1,000 reviews on January 4, 2026, by Chris Zukowski with data from VG Insights. The totals per genre rest on tags, which many developers set wrong, so read them as rough.',
    hint: 'The shelf holds the games of 2025 that passed 1,000 reviews. Below it are all the others. Compare genres, then count only the hits and see how alike they look. Real counts by Chris Zukowski, and rough ones.',
    params: [
      { k: 'genre', label: 'Compare with', type: 'select', options: Object.keys(MARKET).slice(1), v: 'Puzzle' },
      { k: 'count', label: 'What you count', type: 'select', options: ['every release', 'only the hits'], v: 'every release' },
    ],
    init: (P) => ({ t: 0, key: P.genre + P.count }),
    update(S, dt, P) { if (S.key !== P.genre + P.count) { S.key = P.genre + P.count; S.t = 0.6; } S.t += dt; if (S.t > ROUND) S.t = 0; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const all = P.count === 'every release', names = [Object.keys(MARKET)[0], P.genre], poured = all && S.t > POUR + 0.6;
      const rate = names.map((n) => MARKET[n][1] / MARKET[n][0]);
      const panels = names.map((name, k) => {
        const [hits, total] = MARKET[name];
        return { label: name, good: poured ? rate[k] < 12 : null, verdict: poured ? `${hits} of ${total.toLocaleString('en-US')} got there: 1 in ${Math.round(rate[k])}` : `${hits} hits`,
          caption: !all ? 'the shelf alone cannot tell you how many tried' : k ? `${hits} hits, and ${(total - hits).toLocaleString('en-US')} games you would never see in a list of successes` : `${hits} hits out of ${total} releases, so far fewer games share the players` };
      });
      U.pair(ctx, H, panels, (c, w, top, base, i) => {
        const [hits, total] = MARKET[names[i]], x0 = (w - BIN) / 2;
        U.text(c, 'over 1,000 reviews', x0, top + 18, C.mute, 11);
        const per = 20, rows = Math.ceil(hits / per);
        for (let k = 0; k < hits; k++) {
          const row = Math.floor(k / per), x = x0 + 1 + (k % per) * 14.4, y = top + 26 + row * 24, a = pop(S.t, 0.02 * k), up = Math.max(0, Math.sin(S.t * 3 - k * 0.45)) * 1.5;
          c.globalAlpha = a; U.shape(c, x, y - up, 11.5, 18, TINT[(k * 5 + i * 3) % 7]); c.fillStyle = '#ffffff70'; c.fillRect(x + 2, y + 3 - up, 7.5, 6); c.fillStyle = '#00000050'; c.fillRect(x + 2, y + 12 - up, 7.5, 2); c.globalAlpha = 1;
        }
        for (let r = 0; r < Math.max(1, rows); r++) { c.fillStyle = '#8a6a4c'; c.fillRect(x0 - 4, top + 45 + r * 24, BIN + 8, 4); }
        c.fillStyle = C.line; c.fillRect(x0 - 4, base - 10, BIN + 8, 2);
        if (!all) { U.text(c, 'and everybody else?', w / 2, base - 90, C.mute, 15, 'center'); return; }
        const rest = total - hits, speed = 520;
        for (let k = 0; k < rest; k++) {
          const [cx, cy] = HEAP[k], start = POUR + (k / rest) * (rest > 1000 ? FALL : 0.9), drop = (S.t - start) * speed; if (drop <= 0) continue;
          const y1 = base - 13 - cy * SIZE, y0 = top + 54, y = Math.min(y1, y0 + drop);
          c.fillStyle = (cx * 7 + cy * 3) % 5 ? '#7d8285' : '#5f6467'; c.fillRect(x0 + cx * SIZE, y, SIZE - 0.8, SIZE - 0.8);
        }
        if (S.t < POUR) U.text(c, 'now the others', w / 2, base - 90, C.mute, 13, 'center');
      });
    },
  });
})();
