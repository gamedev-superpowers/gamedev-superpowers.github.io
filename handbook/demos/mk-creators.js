// Creators, devlogs and scams: who is watching, and who is really asking
(() => {
  const { define, U } = window.Demo; const { C } = U;

  const ease = (x) => { const v = U.clamp(x, 0, 1); return v * v * (3 - 2 * v); };

  // A person seen from the front: head and shoulders on (x, y).
  function person(ctx, x, y, size, color, alpha = 1) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y - size * 1.35, size * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - size * 0.9, y); ctx.quadraticCurveTo(x - size * 0.9, y - size * 0.8, x, y - size * 0.8); ctx.quadraticCurveTo(x + size * 0.9, y - size * 0.8, x + size * 0.9, y); ctx.fill();
    ctx.restore();
  }

  function heart(ctx, x, y, size, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y + size);
    ctx.bezierCurveTo(x - size * 1.7, y - size * 0.2, x - size * 0.8, y - size * 1.3, x, y - size * 0.4);
    ctx.bezierCurveTo(x + size * 0.8, y - size * 1.3, x + size * 1.7, y - size * 0.2, x, y + size); ctx.fill();
  }

  function tick(ctx, x, y, good) {
    ctx.save(); ctx.strokeStyle = good ? C.good : C.bad; ctx.lineWidth = 2.5; ctx.beginPath();
    if (good) { ctx.moveTo(x - 5, y); ctx.lineTo(x - 1, y + 4); ctx.lineTo(x + 6, y - 5); } else { ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); }
    ctx.stroke(); ctx.restore();
  }

  // The made-up game: a robot collecting coins, seen on somebody's screen.
  function game(ctx, x, y, w, h, t, theme = 'dusk') {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    const k = h / 120, floor = h * 0.8, run = (t * 0.32) % 1, px = w * (0.08 + run * 0.6), up = run > 0.3 && run < 0.62 ? Math.sin(((run - 0.3) / 0.32) * Math.PI) * 32 * k : 0;
    U.world(ctx, 0, 0, w, h, { theme, line: floor });
    U.platform(ctx, -4, floor, w + 8, h - floor + 4);
    U.prop(ctx, 'spikes', w * 0.38, floor, 16 * k);
    if (run < 0.88) U.prop(ctx, 'coin', w * 0.62, floor - 10 * k, 18 * k);
    U.hero(ctx, px, floor - up, { h: 38 * k, color: C.info, face: 1, run: up ? null : t * 9, air: up > 0 });
    ctx.restore();
  }

  // A stream: the game with the streamer in the corner.
  function stream(ctx, x, y, w, h, t, skin, theme) {
    U.shape(ctx, x - 3, y - 3, w + 6, h + 6, C.bg2, C.line);
    game(ctx, x, y, w, h, t, theme);
    const cw = w * 0.26, ch = h * 0.36, cx = x + w - cw, cy = y + h - ch;
    ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, cw, ch); ctx.clip();
    ctx.fillStyle = '#2c2740'; ctx.fillRect(cx, cy, cw, ch);
    person(ctx, cx + cw / 2, cy + ch + Math.sin(t * 5) * h * 0.012, ch * 0.42, skin);
    ctx.restore();
    ctx.fillStyle = C.accent; ctx.fillRect(x + 4, y + 4, Math.max(5, w * 0.05), Math.max(5, w * 0.05));
  }

  // ---- fit against size ----
  const CROWD = 120, EACH = 100, CHANNELS = 12, PER_CHANNEL = 10, FAN_SHARE = 0.5;
  const SKINS = [C.violet, C.pink, C.yellow, C.blue, C.teal, C.accent];
  const WATCH = 2, FLY = 2.4, HOLD = 2.6;
  // Which seats hold somebody who likes this kind of game: spread out, always the same ones.
  const order = Array.from({ length: CROWD }, (_, k) => k).sort((a, b) => U.hash(a, 7) - U.hash(b, 7));
  const rank = []; order.forEach((seat, k) => { rank[seat] = k; });

  define('streamers-and-creators', {
    h: 410, fidelity: 'model', modelNote: 'Made-up numbers: 12,000 viewers on the big channel, 1,000 on each small one, and half of the viewers of a genre channel like the genre. Only the comparison matters.',
    hint: 'Green viewers like games like yours. Raise the share on the big channel, or change how many small channels say yes, and compare the wishlists. A simple model, not a forecast.',
    params: [
      { k: 'share', label: 'Big channel: viewers who like your genre', min: 2, max: 50, step: 1, v: 5, unit: '%' },
      { k: 'yes', label: 'Small channels that play it, of 12', min: 1, max: 12, step: 1, v: 5 },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % (WATCH + FLY + HOLD); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const smallSeats = P.yes * PER_CHANNEL;
      const fans = [Math.round((CROWD * P.share) / 100), Math.round(smallSeats * FAN_SHARE)], seats = [CROWD, smallSeats];
      const n = (v) => (v * EACH).toLocaleString('en-US');
      const panel = (i, label) => ({ label, good: fans[i] === fans[1 - i] ? null : fans[i] > fans[1 - i], verdict: `${n(fans[i])} wishlists from ${n(seats[i])} viewers`,
        caption: i ? 'fewer people, but they came to that channel for games like yours' : 'a big crowd that follows the person, whatever they play' });
      U.pair(ctx, H, [panel(0, 'One big channel, any game'), panel(1, 'Small channels, your genre')], (c, w, top, bottom, i) => {
        c.fillStyle = C.bg2; c.fillRect(0, top, w, bottom - top);
        if (!i) stream(c, 56, top + 14, 208, 117, S.t, C.violet, 'dusk');
        else for (let k = 0; k < CHANNELS; k++) {
          const x = 22 + (k % 4) * 70, y = top + 14 + Math.floor(k / 4) * 41, on = k < P.yes;
          if (on) stream(c, x, y, 62, 33, S.t + k * 0.7, SKINS[k % SKINS.length], ['dusk', 'dusk', 'dusk'][k % 3]);
          else { U.shape(c, x - 3, y - 3, 68, 39, C.bg, C.grid); U.text(c, 'no reply', x + 31, y + 21, C.mute, 11, 'center'); }
        }
        const boxY = bottom - 34;
        let landed = 0;
        for (let k = 0; k < seats[i]; k++) {
          const col = k % 20, row = Math.floor(k / 20), x = 20 + col * 14.7, y = top + 170 + row * 23;
          const place = i ? order.filter((s) => s < seats[1]).indexOf(k) : rank[k], fan = place < fans[i];
          const start = WATCH + (place / Math.max(1, fans[i])) * (FLY - 0.7), u = fan ? ease((S.t - start) / 0.7) : 0;
          const leave = fan ? 0 : ease((S.t - WATCH) / 1.2);
          person(c, x, y - Math.abs(Math.sin(S.t * 4 + k)) * 2 * (1 - leave), 6, fan ? C.good : '#6d7377', fan ? 1 : 1 - leave * 0.62);
          if (fan && u > 0 && u < 1) heart(c, U.lerp(x, w / 2 - 52, u), U.lerp(y - 8, boxY + 6, u) - Math.sin(u * Math.PI) * 16, 5, C.accent);
          if (u >= 1) landed++;
        }
        U.shape(c, w / 2 - 74, boxY - 8, 148, 28, C.bg, C.line);
        heart(c, w / 2 - 52, boxY + 5, 6, C.accent);
        U.text(c, `${n(landed)} wishlists`, w / 2 - 36, boxY + 11, C.ink, 12.5);
      });
    },
  });

  // ---- who watches a devlog ----
  const VIDEOS = {
    'how I coded the pathfinding': { devs: 0.85, theme: 'code' },
    'my year of making games alone': { devs: 0.5, theme: 'desk' },
    'a hundred monsters reach my village': { devs: 0.15, theme: 'game' },
  };
  const LINKS = { 'first line of the description': 1, 'under nine other links': 0.25 };
  const DEV_RATE = 0.04, PLAYER_RATE = 0.4, VIEWERS = 100;

  function thumbnail(ctx, kind, x, y, w, h, t) {
    U.shape(ctx, x - 3, y - 3, w + 6, h + 6, C.bg2, C.line);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (kind === 'code') {
      ctx.fillStyle = '#17191f'; ctx.fillRect(x, y, w, h);
      const tint = [C.violet, C.info, C.yellow, C.good];
      for (let r = 0; r < 12; r++) { const v = r + Math.floor(t * 1.2), indent = Math.floor(U.hash(v, 1) * 4) * 12; let at = x + 22 + indent;
        U.text(ctx, String((v % 90) + 10), x + 5, y + 14 + r * 12, '#5d6266', 10.5);
        for (let q = 0; q < 3; q++) { const len = 14 + U.hash(v, q + 3) * 38; ctx.fillStyle = tint[Math.floor(U.hash(v, q + 9) * 4)]; ctx.globalAlpha = 0.8; ctx.fillRect(at + 6, y + 8 + r * 12, len, 5); ctx.globalAlpha = 1; at += len + 6; } }
    } else if (kind === 'desk') {
      ctx.fillStyle = '#2c2740'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#54648c'; ctx.fillRect(x + 16, y + 14, 52, 44); ctx.fillStyle = '#2c2740'; ctx.fillRect(x + 41, y + 14, 3, 44);
      person(ctx, x + w * 0.44, y + h - 22 + Math.sin(t * 3) * 1.5, 38, C.pink);
      ctx.fillStyle = '#6b4a3a'; ctx.fillRect(x, y + h - 24, w, 24);
      game(ctx, x + w - 88, y + h - 74, 74, 46, t);
      ctx.strokeStyle = '#15161a'; ctx.lineWidth = 4; ctx.strokeRect(x + w - 88, y + h - 74, 74, 46); ctx.lineWidth = 1;
    } else {
      U.world(ctx, x, y, w, h, { theme: 'dusk', line: h * 0.8 });
      U.platform(ctx, x - 4, y + h * 0.8, w + 8, h * 0.2 + 4);
      const floor = y + h * 0.8;
      for (let k = 0; k < 9; k++) { const gx = x + ((k * 23 + t * 26) % (w * 0.66)) - 8, hop = Math.abs(Math.sin(t * 7 + k)) * 6; U.shape(ctx, gx, floor - 16 - hop, 16, 16, k % 2 ? C.violet : C.bad); ctx.fillStyle = C.bg; ctx.fillRect(gx + 8, floor - 11 - hop, 2, 3); ctx.fillRect(gx + 12, floor - 11 - hop, 2, 3); }
      for (let k = 0; k < 2; k++) { const hx = x + w * 0.76 + k * 28; ctx.fillStyle = '#e2cd94'; ctx.fillRect(hx, floor - 20, 22, 20); ctx.fillStyle = C.accent; ctx.beginPath(); ctx.moveTo(hx - 4, floor - 20); ctx.lineTo(hx + 11, floor - 34); ctx.lineTo(hx + 26, floor - 20); ctx.fill(); }
      U.hero(ctx, x + w * 0.7, floor, { h: 34, color: C.info, face: -1, run: null });
    }
    ctx.restore();
  }

  define('devlogs', {
    h: 372, fidelity: 'model', modelNote: 'Made-up shares: 4 in 10 players and 4 in 100 developers wishlist when the link is easy to find, and a quarter of that when it is not.',
    hint: 'A hundred people watch one video. Change what it is about, and see who comes. Then bury the store link. A simple model, not a forecast.',
    params: [
      { k: 'about', label: 'The video is about', type: 'select', options: Object.keys(VIDEOS), v: 'how I coded the pathfinding' },
      { k: 'link', label: 'Store link', type: 'select', options: Object.keys(LINKS), v: 'first line of the description' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % 8; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const v = VIDEOS[P.about], devs = Math.round(VIEWERS * v.devs), players = VIEWERS - devs, ease1 = LINKS[P.link];
      const devWish = Math.round(devs * DEV_RATE * ease1), playerWish = Math.round(players * PLAYER_RATE * ease1), total = devWish + playerWish;
      U.lanes(ctx, H, [{ label: 'one video, 100 viewers', good: total >= 20, verdict: `${total} wishlist the game`,
        caption: devs > 60 ? 'the comments are kind and full of code, and most of these people will never buy the game' : ease1 < 1 ? 'the right people came, and most of them never found the store page' : devs < 30 ? 'the same work, shown as something to play, brings people who play' : 'a story about you brings both groups' }], (c) => {
        thumbnail(c, v.theme, 24, 46, 236, 133, S.t);
        c.fillStyle = C.line; c.fillRect(24, 172, 236, 4); c.fillStyle = C.accent; c.fillRect(24, 172, (236 * S.t) / 8, 4);
        // the description under the video
        U.shape(c, 21, 194, 242, 160, C.bg2, C.line);
        const first = ease1 === 1;
        for (let k = 0; k < (first ? 9 : 10); k++) {
          const y = 206 + k * 14, here = first ? k === 0 : k === 9;
          if (here) { U.shape(c, 30, y - 5, 158, 20, C.good); U.text(c, 'Wishlist the game', 109, y + 9, C.bg, 12, 'center'); } else { c.fillStyle = C.line; c.fillRect(32, y + (first ? 8 : 0), 80 + U.hash(k, 4) * 120, 5); }
        }
        // the viewers
        const legend = (x, color, text) => { person(c, x, 60, 6, color); U.text(c, text, x + 12, 59, C.ink, 12); };
        legend(296, C.blue, `${devs} make games`); legend(456, C.good, `${players} play them`);
        for (let k = 0; k < VIEWERS; k++) {
          const isDev = rank[k] < CROWD && order.filter((s) => s < VIEWERS).indexOf(k) < devs;
          const col = k % 20, row = Math.floor(k / 20), x = 294 + col * 16.6, y = 92 + row * 25;
          const pos = order.filter((s) => s < VIEWERS).indexOf(k), inGroup = isDev ? pos : pos - devs, wish = inGroup < (isDev ? devWish : playerWish);
          const arrive = ease((S.t - (k % 20) * 0.03) / 0.5), go = ease((S.t - 2 - (wish ? (inGroup / Math.max(1, total)) * 1.6 : 0)) / 0.9);
          person(c, x, y - Math.abs(Math.sin(S.t * 3 + k)) * 1.5, 6.4, isDev ? C.blue : C.good, arrive * (wish ? 1 : 1 - go * 0.68));
          if (wish && go > 0) {
            const nth = isDev ? inGroup + playerWish : inGroup, tx = 306 + (nth % 20) * 15.6, ty = 274 + Math.floor(nth / 20) * 22;
            heart(c, U.lerp(x, tx, go), U.lerp(y - 8, ty, go), 5.5, C.accent);
          }
        }
        U.shape(c, 286, 236, 334, 84, 'rgba(0,0,0,0)', C.line);
        U.text(c, 'On the wishlist', 296, 254, C.ink, 12);
        U.text(c, 'The rest watch the next video', 453, 342, C.mute, 12, 'center');
      });
    },
  });

  // ---- who is really asking for a key ----
  // real = a creator who will play it. bought = a channel that looks right and changed hands. The others borrow a name.
  const MAILS = [
    { name: 'Mossy Plays', fans: '4,100', kind: 'real' }, { name: 'MegaVolt TV', fans: '2,300,000', kind: 'fake' }, { name: 'Indie Gems Daily', fans: '88,000', kind: 'bought' },
    { name: 'Captain Toast', fans: '910,000', kind: 'fake' }, { name: 'Nook and Lantern', fans: '12,000', kind: 'real' }, { name: 'The Key Curators', fans: '45,000', kind: 'fake' },
    { name: 'GameWave Review', fans: '130,000', kind: 'bought' }, { name: 'Zed Laughs', fans: '1,700,000', kind: 'fake' }, { name: 'Two Left Boots', fans: '2,600', kind: 'real' }, { name: 'Pixel Press', fans: '300,000', kind: 'fake' },
  ];
  const RULES = ['how the email reads', 'and the address on the channel', 'and the old videos'];
  const EVERY = 2.1;
  // What each check finds: the writing, the address against the one on the channel page, the history of the channel.
  const findings = (mail, ai) => [
    { label: 'Writing', text: mail.kind === 'real' || ai ? 'friendly, no mistakes' : 'dear sir, 5 key pls', good: mail.kind === 'real' || ai },
    { label: 'Address', text: mail.kind === 'fake' ? 'not on their channel page' : 'same as on the channel page', good: mail.kind !== 'fake' },
    { label: 'Old videos', text: mail.kind === 'real' ? 'three years of small games' : mail.kind === 'bought' ? 'all from one week in May' : 'belong to somebody else', good: mail.kind === 'real' },
  ];

  define('clones-and-fakes', {
    h: 392, fidelity: 'model', modelNote: 'Ten made-up requests: three real creators, five people borrowing a name, two channels made to look real. The proportions are invented.',
    hint: 'Ten people ask for a key, and three are real. Choose what you check before you send one, and count where the keys end up. All made up, to show what each check can see.',
    params: [
      { k: 'check', label: 'You check', type: 'select', options: RULES, v: RULES[0] },
      { k: 'ai', label: 'Scammers write with AI', type: 'bool', v: true },
    ],
    init: () => ({ t: 0.6 }),
    update(S, dt) { S.t = (S.t + dt) % (MAILS.length * EVERY + 2.5); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const depth = RULES.indexOf(P.check) + 1;
      const results = MAILS.map((m) => ({ ...m, found: findings(m, P.ai) })).map((m) => ({ ...m, sent: m.found.slice(0, depth).every((f) => f.good) }));
      const lost = results.filter((m) => m.sent && m.kind !== 'real').length, played = results.filter((m) => m.sent && m.kind === 'real').length;
      U.lanes(ctx, H, [{ label: 'ten requests for a key', good: lost === 0, verdict: lost ? `${lost} keys go to scammers, ${played} to creators` : `${played} keys sent, all to creators`,
        caption: lost > 4 ? 'a good email costs nothing to write now, so it proves nothing' : lost ? 'some channels are built to look real, and only their history gives them away' : 'three checks take a few minutes, and none of them is about how the email sounds' }], (c) => {
        const now = Math.min(MAILS.length - 1, Math.floor(S.t / EVERY)), u = Math.min(1, (S.t - now * EVERY) / EVERY), done = S.t >= MAILS.length * EVERY, mail = results[now];
        // the inbox
        MAILS.forEach((m, k) => {
          const y = 42 + k * 23.6, gone = k < now || done;
          U.shape(c, 20, y, 146, 20, k === now && !done ? C.ink : C.bg2, k === now && !done ? C.ink : C.line);
          U.text(c, m.name, 30, y + 14, k === now && !done ? C.bg : gone ? '#6d7377' : C.ink, 11.5);
          if (gone) { c.fillStyle = results[k].sent ? (m.kind === 'real' ? C.good : C.bad) : C.line; c.fillRect(154, y + 6, 7, 8); }
        });
        // the email being read
        const slide = ease(u / 0.12), out = ease((u - 0.82) / 0.18), px = 188, py = 42;
        U.shape(c, px, py, 432, 156, C.bg2, C.line);
        c.save(); c.globalAlpha = slide;
        person(c, px + 36, py + 56, 17, SKINS[now % SKINS.length]);
        U.text(c, mail.name, px + 66, py + 30, C.ink, 15); U.text(c, `${mail.fans} followers`, px + 66, py + 50, C.mute, 12);
        mail.found.forEach((f, k) => {
          const y = py + 82 + k * 25, checked = k < depth, shown = u > 0.18 + k * 0.14;
          U.text(c, f.label, px + 20, y, checked ? C.ink : '#6d7377', 12);
          if (!checked) U.text(c, 'you did not look', px + 118, y, '#7d8487', 12);
          else if (shown) { tick(c, px + 104, y - 4, f.good); U.text(c, f.text, px + 118, y, f.good ? C.good : C.bad, 12); }
        });
        const stamp = ease((u - 0.6) / 0.08);
        if (stamp > 0) { c.save(); c.globalAlpha = stamp; c.translate(px + 372, py + 38); c.rotate(-0.1); c.scale(2 - stamp, 2 - stamp); const color = mail.sent ? C.yellow : C.mute; c.strokeStyle = color; c.lineWidth = 2; c.strokeRect(-44, -14, 88, 27); U.text(c, mail.sent ? 'KEY SENT' : 'NO KEY', 0, 5, color, 13, 'center'); c.restore(); }
        c.restore();
        // where the keys end up
        const box = (x, w, title, color) => { U.shape(c, x, 212, w, 160, C.bg2, C.line); U.text(c, title, x + 12, 231, color, 12.5); };
        box(188, 192, 'Creators play it', C.good); box(392, 228, 'Resold by strangers', C.bad);
        let a = 0, b = 0;
        results.forEach((m, k) => {
          const landed = k < now || done, flying = k === now && !done && out > 0;
          if (!m.sent) return;
          const nth = m.kind === 'real' ? a++ : b++;
          if (!landed && !flying) return;
          const real = m.kind === 'real', tx = real ? 200 + (nth % 2) * 88 : 404 + (nth % 4) * 53, ty = real ? 242 + Math.floor(nth / 2) * 62 : 246 + Math.floor(nth / 4) * 62;
          const go = landed ? 1 : out;
          c.save(); c.globalAlpha = go; c.translate(0, (1 - go) * -8);
          if (real) stream(c, tx + 2, ty + 2, 76, 48, S.t + k, SKINS[k % SKINS.length], 'dusk');
          else { U.shape(c, tx, ty, 46, 50, '#e2cd94'); U.circle(c, tx + 23, ty + 8, 3, C.bg2); U.prop(c, 'key', tx + 23, ty + 32, 14); U.text(c, '$2', tx + 23, ty + 45, C.bg, 12, 'center'); }
          c.restore();
        });
        const sum = results.slice(0, done ? MAILS.length : now).filter((m) => !m.sent).length;
        U.text(c, `${sum} not sent`, 20, 304, C.mute, 12);
      });
    },
  });
})();
