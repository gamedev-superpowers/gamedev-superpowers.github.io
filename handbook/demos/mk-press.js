// Marketing demos: who gets the email, who gets the money, and a store picture at the size people see it
(() => {
  const { define, U } = window.Demo; const { C } = U;
  const money = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(2).replace(/0$/, '')}M` : k < 0.5 ? '$0' : `$${Math.round(k)}K`);

  // ---- the made-up game all three demos may sell: a mole with a lamp, digging for gems ----
  function gem(ctx, x, y, r, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y - r * 0.2); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y - r * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y - r * 0.2); ctx.closePath(); ctx.fill();
  }
  function mole(ctx, x, y, h, light = true) {
    const k = h / 100;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    if (light) {
      const beam = ctx.createRadialGradient(14, -88, 4, 14, -88, 150);
      beam.addColorStop(0, '#ffe9a8cc'); beam.addColorStop(0.35, '#ffb84a44'); beam.addColorStop(1, '#ffb84a00');
      ctx.fillStyle = beam; ctx.fillRect(-140, -240, 310, 310);
    }
    U.circle(ctx, -32, -8, 13, '#e58f86'); U.circle(ctx, 34, -8, 13, '#e58f86');
    ctx.fillStyle = '#5b4660'; ctx.beginPath(); ctx.ellipse(0, -38, 40, 42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a6080'; ctx.beginPath(); ctx.ellipse(4, -26, 26, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2b23d'; ctx.beginPath(); ctx.arc(0, -64, 36, Math.PI, 0); ctx.fill(); ctx.fillRect(-42, -66, 84, 8);
    U.circle(ctx, 14, -84, 11, '#fff6d2'); U.circle(ctx, -9, -48, 5, '#17121c'); U.circle(ctx, 19, -48, 5, '#17121c');
    U.circle(ctx, 6, -36, 9, '#f08d8d');
    ctx.restore();
  }

  // ==== press kits and outreach ====
  const CHANNELS = [
    { name: 'Mega Plays', size: '4.1M', plays: ['ball', 'car', 'sword'], group: 'big' },
    { name: 'Goal Rush', size: '1.9M', plays: ['ball', 'ball', 'car'], group: 'big' },
    { name: 'Loud Nights', size: '2.6M', plays: ['sword', 'car', 'ball'], group: 'big' },
    { name: 'Deep Floor', size: '32K', plays: ['dig', 'dig', 'dig'], group: 'fit' },
    { name: 'One More Run', size: '140K', plays: ['dig', 'sword', 'dig'], group: 'fit' },
    { name: 'Tunnel Vision', size: '85K', plays: ['dig', 'dig', 'sword'], group: 'fit' },
    { name: 'Total Curator', size: 'asked for 5 keys', plays: [], group: 'fake' },
    { name: 'Big Tuber HD', size: 'asked for 3 keys', plays: [], group: 'fake' },
  ];
  const LISTS = {
    'the three biggest channels': (c) => c.group === 'big',
    'channels that play this kind of game': (c) => c.group === 'fit',
    'everybody, and whoever asks for a key': () => true,
  };
  const MAILS = { 'long text, no key': false, 'three lines, a GIF, a key, the kit': true };
  function reply(c, good) {
    if (c.group === 'fake') return good ? 'resold' : 'asks again';
    if (c.group === 'big') return 'no reply';
    if (c.name === 'Deep Floor') return 'video';
    return good && c.name === 'Tunnel Vision' ? 'video' : 'no reply';
  }
  const MOOD = { video: C.good, resold: C.bad, 'asks again': C.mute, 'no reply': C.mute };
  const WORDS = { video: 'made a video', resold: 'key resold', 'asks again': 'still wants a key', 'no reply': 'no reply' };
  const TINT = { ball: '#3f7a4d', car: '#7c3f4b', sword: '#3f4f7c', dig: '#7a5527' };
  function thumb(ctx, kind, x, y) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = TINT[kind]; ctx.fillRect(0, 0, 30, 19);
    if (kind === 'ball') { U.circle(ctx, 15, 10, 6, '#f4f1e6'); U.circle(ctx, 15, 10, 2, '#22262a'); }
    if (kind === 'car') { ctx.fillStyle = '#ffd5cc'; ctx.fillRect(7, 8, 16, 5); ctx.fillRect(11, 4, 8, 5); U.circle(ctx, 11, 14, 2.5, '#17181a'); U.circle(ctx, 20, 14, 2.5, '#17181a'); }
    if (kind === 'sword') { ctx.strokeStyle = '#eef2ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(9, 15); ctx.lineTo(21, 4); ctx.stroke(); ctx.strokeStyle = '#f2b23d'; ctx.beginPath(); ctx.moveTo(8, 9); ctx.lineTo(14, 15); ctx.stroke(); }
    if (kind === 'dig') { ctx.strokeStyle = '#d9b98a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(9, 16); ctx.lineTo(20, 6); ctx.stroke(); ctx.strokeStyle = '#f6f4ec'; ctx.beginPath(); ctx.arc(14, 12, 9.5, -1.35, 0.1); ctx.stroke(); }
    ctx.restore();
  }
  function envelope(ctx, x, y, w, color) {
    const h = w * 0.66;
    U.shape(ctx, x - w / 2, y - h / 2, w, h, color, C.bg);
    ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - w / 2 + 2, y - h / 2 + 2); ctx.lineTo(x, y + 1); ctx.lineTo(x + w / 2 - 2, y - h / 2 + 2); ctx.stroke();
  }
  define('press-kits-and-outreach', {
    h: 392, fidelity: 'model', modelNote: 'Made-up game, made-up channels. Who answers is fixed by hand to show the pattern developers describe: fit counts more than size, and some requests come from key resellers.',
    hint: 'Choose who gets your email and what it says, then compare the emails sent with the videos made. A simple model with made-up channels, not a forecast.',
    params: [
      { k: 'to', label: 'Write to', type: 'select', options: Object.keys(LISTS), v: 'the three biggest channels' },
      { k: 'mail', label: 'The email', type: 'select', options: Object.keys(MAILS), v: 'three lines, a GIF, a key, the kit' },
    ],
    init: () => ({ t: 0, was: '' }),
    update(S, dt, P) { const now = P.to + P.mail; if (now !== S.was) { S.was = now; S.t = 0; } S.t = (S.t + dt) % 8.5; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const good = MAILS[P.mail], chosen = CHANNELS.filter(LISTS[P.to]), step = 1.8 / chosen.length;
      const landed = (c) => { const k = chosen.indexOf(c); return k >= 0 && S.t > 0.3 + k * step + 0.9; };
      const all = chosen.map((c) => reply(c, good)), videos = all.filter((r) => r === 'video').length, lost = all.filter((r) => r === 'resold').length;
      const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
      U.lanes(ctx, H, [{
        label: 'your outreach', good: videos > 0 && !lost, verdict: `${plural(chosen.length, 'email')}, ${plural(videos, 'video')}${lost ? `, ${plural(lost, 'key')} resold` : ''}`,
        caption: lost ? 'the same text to everybody also reaches people who only want keys to sell' : videos === 2 ? 'three emails were enough, because these people already play games like this' : videos ? 'the right people, but the email makes them search for the key and the pictures' : 'a big audience is no use if the channel never plays this kind of game',
      }], (c) => {
        // the game and the email
        c.save(); c.beginPath(); c.rect(16, 42, 196, 112); c.clip();
        const rock = c.createLinearGradient(0, 42, 0, 154); rock.addColorStop(0, '#2b2038'); rock.addColorStop(1, '#4a2f35'); c.fillStyle = rock; c.fillRect(16, 42, 196, 112);
        [[40, 66], [186, 78], [52, 122], [190, 132]].forEach(([x, y], k) => gem(c, x, y, 8, [C.teal, C.pink, C.blue, C.teal][k]));
        mole(c, 114, 146 + Math.sin(S.t * 6) * 2, 82); c.restore();
        U.text(c, 'Glowmole', 16, 174, C.ink, 14); U.text(c, 'a digging game', 100, 174, C.mute, 12);
        U.shape(c, 16, 188, 196, 176, '#ece7da');
        const dark = '#2a2c30', soft = '#a49f92';
        if (good) {
          c.fillStyle = dark; c.fillRect(28, 202, 110, 6);
          c.save(); c.beginPath(); c.rect(28, 218, 172, 56); c.clip(); c.fillStyle = '#4a2f35'; c.fillRect(28, 218, 172, 56); mole(c, 60 + ((S.t * 24) % 110), 270, 40); c.restore();
          c.fillStyle = soft; [150, 164, 96].forEach((w, k) => c.fillRect(28, 284 + k * 9, w, 4));
          U.shape(c, 28, 316, 82, 24, '#2f7a57'); U.text(c, 'key', 69, 332, '#ffffff', 12, 'center');
          U.shape(c, 118, 316, 82, 24, '#35607f'); U.text(c, 'press kit', 159, 332, '#ffffff', 12, 'center');
        } else {
          c.fillStyle = dark; c.fillRect(28, 202, 160, 6); c.fillStyle = soft;
          for (let k = 0; k < 15; k++) c.fillRect(28, 217 + k * 9, 172 - (k % 5 === 4 ? 90 : U.hash(k, 2) * 18), 4);
        }
        // the channels
        CHANNELS.forEach((ch, k) => {
          const x = 236, y = 40 + k * 41, on = chosen.includes(ch), here = landed(ch), what = reply(ch, good);
          c.globalAlpha = on ? 1 : 0.38;
          U.shape(c, x, y, 392, 36, C.bg2, here && what === 'video' ? C.good : here && what === 'resold' ? C.bad : C.line);
          U.circle(c, x + 20, y + 18, 12, ch.group === 'fake' ? C.line : [C.blue, C.pink, C.violet, C.yellow, C.teal, C.info][k]);
          if (ch.group === 'fake') U.text(c, '?', x + 20, y + 23, C.ink, 13, 'center');
          else { U.circle(c, x + 16, y + 16, 2, C.bg); U.circle(c, x + 24, y + 16, 2, C.bg); c.fillStyle = C.bg; c.fillRect(x + 16, y + 22, 8, 2); }
          U.text(c, ch.name, x + 40, y + 16, C.ink, 12.5); U.text(c, ch.size, x + 40, y + 30, C.mute, 11);
          ch.plays.forEach((kind, i) => thumb(c, kind, x + 156 + i * 34, y + 9));
          if (here) U.text(c, WORDS[what], x + 382, y + 23, MOOD[what], 12, 'right');
          c.globalAlpha = 1;
        });
        chosen.forEach((ch, k) => {
          const u = (S.t - 0.3 - k * step) / 0.9; if (u < 0 || u > 1) return;
          const e = u * u * (3 - 2 * u), y1 = 58 + CHANNELS.indexOf(ch) * 41;
          envelope(c, U.lerp(190, 256, e) + Math.sin(u * Math.PI) * 6, U.lerp(230, y1, e), 26, good ? C.yellow : '#b8b3a6');
        });
      });
    },
  });

  // ==== publisher or self-publish ====
  // Amounts in thousands of dollars, after the store has taken its part.
  const TOP = 1600;
  function split(revenue, owed, toYou, after) {
    const until = owed / (1 - toYou), first = Math.min(revenue, until), rest = Math.max(0, revenue - until);
    return { you: first * toYou + rest * after, them: first * (1 - toYou) + rest * (1 - after), until, left: Math.max(0, owed - first * (1 - toYou)) };
  }
  function jar(ctx, x, base, w, h, frac, color, label, amount) {
    const top = base - h, level = base - 3 - (h - 6) * U.clamp(frac, 0, 1);
    U.shape(ctx, x, top, w, h, C.bg2, C.line);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 3, level, w - 6, base - 3 - level); ctx.clip();
    for (let row = 0; row * 7 < h; row++) for (let k = 0; k < 6; k++) { // coins lying in rows
      const cx = x + 13 + k * ((w - 26) / 5) + (row % 2 ? 2 : -2), cy = base - 6 - row * 7;
      ctx.fillStyle = U.mix(color, C.bg, 0.35); ctx.beginPath(); ctx.ellipse(cx, cy + 2, 10, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(cx, cy, 10, 4, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    U.text(ctx, label, x + w / 2, top - 22, C.mute, 12, 'center'); U.text(ctx, amount, x + w / 2, top - 6, color, 14, 'center');
  }
  define('publisher-or-self-publish', {
    h: 416, fidelity: 'model', modelNote: 'Money after the store cut, refunds and taxes. The advance is not shown as income because it was spent on making the game. After repayment, deal A pays you 50% and deal B 60%. No real contract is this short.',
    hint: 'Watch the revenue climb: how much must the game earn before you see money again? Raise the advance or the costs and the wait grows. A simple model, not a forecast.',
    params: [
      { k: 'advance', label: 'Advance ($K)', min: 100, max: 600, step: 50, v: 300 },
      { k: 'costs', label: 'Other costs to repay ($K)', min: 0, max: 300, step: 25, v: 100 },
      { k: 'early', label: 'Deal B: your share while repaying (%)', min: 10, max: 50, step: 5, v: 40 },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % 11; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const revenue = TOP * U.clamp((S.t - 0.3) / 8.5, 0, 1), owed = P.advance + P.costs, deals = [[0, 0.5], [P.early / 100, 0.6]], now = deals.map((d) => split(revenue, owed, ...d)), deep = 218;
      U.pair(ctx, deep, [
        { label: 'deal A: repay all first, then 50%', verdict: now[0].left ? `${money(now[0].left)} still to repay` : 'repaid, you get half of each sale', verdictGood: !now[0].left, caption: `you earn nothing more until the game has made ${money(now[0].until)}` },
        { label: `deal B: ${P.early}% from day one, then 60%`, verdict: now[1].left ? `${money(now[1].left)} still to repay` : 'repaid, you get 60% of each sale', verdictGood: !now[1].left, caption: `you are paid from the first sale, and the advance takes longer to repay: ${money(now[1].until)}` },
      ], (c, w, top, bottom, i) => {
        const d = now[i], share = revenue < d.until ? deals[i][0] : deals[i][1], base = bottom - 10;
        jar(c, 14, base, 88, 98, d.them / 1000, C.violet, 'publisher', money(d.them));
        jar(c, w - 102, base, 88, 98, d.you / 1000, C.yellow, 'you', money(d.you));
        if (S.t < 8.8) for (let k = 0; k < 10; k++) { // each coin goes to one of the two jars, in the current split
          const u = (S.t * 0.9 + k / 10) % 1, mine = ((k * 7) % 10) / 10 < share, y = U.lerp(top - 6, base - 100, u), x = w / 2 + (mine ? 1 : -1) * 100 * Math.max(0, u - 0.25) / 0.75;
          if (y < base - 98 - 2) U.circle(c, U.clamp(x, 108, w - 108), y, 4, mine ? C.yellow : C.violet);
        }
        U.text(c, 'of the next $10', w / 2, base - 34, C.mute, 11, 'center'); U.text(c, `you get $${(share * 10).toFixed(share * 10 % 1 ? 1 : 0)}`, w / 2, base - 16, share ? C.ink : C.bad, 13, 'center');
      });
      // your money against what the game earned
      const x0 = 62, x1 = 540, y0 = H - 30, y1 = deep + 34, X = (r) => U.lerp(x0, x1, r / TOP), most = 800, Y = (m) => U.lerp(y0, y1, m / most);
      U.text(ctx, 'paid to you, on top of the advance', x0, deep + 20, C.ink, 12);
      [0, 400, 800].forEach((m) => { ctx.fillStyle = C.grid; ctx.fillRect(x0, Math.round(Y(m)), x1 - x0, 1); U.text(ctx, m ? money(m) : '$0', x0 - 8, Y(m) + 4, C.mute, 11, 'right'); });
      [0, 400, 800, 1200, 1600].forEach((r) => U.text(ctx, r ? money(r) : '$0', X(r), y0 + 17, C.mute, 11, 'center'));
      U.text(ctx, 'earned', x1 + 36, y0 + 17, C.mute, 11);
      const ends = deals.map((d) => Y(split(TOP, owed, ...d).you)); if (Math.abs(ends[0] - ends[1]) < 16) { const mid = (ends[0] + ends[1]) / 2; ends[0] = mid + 8; ends[1] = mid - 8; }
      deals.forEach((d, i) => {
        const color = i ? C.info : C.pink, line = (to, alpha, wide) => {
          ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = wide; ctx.beginPath(); ctx.moveTo(X(0), Y(0));
          const { until } = split(0, owed, ...d); if (until < to) ctx.lineTo(X(until), Y(split(until, owed, ...d).you)); ctx.lineTo(X(to), Y(split(to, owed, ...d).you)); ctx.stroke(); ctx.globalAlpha = 1; };
        line(TOP, 0.35, 1.5); line(revenue, 1, 3);
        const { until } = split(0, owed, ...d);
        if (until < TOP) { const y = Y(split(until, owed, ...d).you); U.circle(ctx, X(until), y, 4, C.bg, color); }
        U.circle(ctx, X(revenue), Y(now[i].you), 5, color);
        U.text(ctx, i ? 'deal B' : 'deal A', x1 + 10, ends[i] + 4, color, 12);
      });
    },
  });

  // ==== capsule art ====
  const BIG = [462, 174], SMALL = [120, 45], MID = [184, 69], NEEDED = 8;
  const sheets = {};
  function sheet(name, w, h) { const s = sheets[name] || (sheets[name] = document.createElement('canvas')); s.width = w; s.height = h; const c = s.getContext('2d'); c.imageSmoothingQuality = 'high'; return [s, c]; }
  function title(c, words, x, y, room, tall, color, edge) {
    c.font = U.font(100, 800); const size = Math.min(tall / 0.72, room / c.measureText(words).width * 100);
    c.font = U.font(size, 800); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    if (edge) { c.strokeStyle = edge; c.lineWidth = size * 0.2; c.strokeText(words, x, y + size * 0.36); }
    c.fillStyle = color; c.fillText(words, x, y + size * 0.36);
    return size * 0.72;
  }
  function yours(P) {
    const [s, c] = sheet('yours', ...BIG), [w, h] = BIG, one = P.art === 'one big character';
    const back = c.createLinearGradient(0, 0, w, h);
    if (one) { back.addColorStop(0, '#173a4a'); back.addColorStop(1, '#0f2130'); } else { back.addColorStop(0, '#5c4a63'); back.addColorStop(1, '#8a6a56'); }
    c.fillStyle = back; c.fillRect(0, 0, w, h);
    if (one) { gem(c, 30, 40, 22, C.teal); gem(c, 436, 34, 26, C.pink); gem(c, 428, 142, 18, C.teal); mole(c, w / 2, 128, 130); } else {
      for (let k = 0; k < 46; k++) gem(c, U.hash(k, 1) * w, U.hash(k, 2) * h, 5 + U.hash(k, 3) * 9, [C.teal, C.pink, C.yellow, C.blue, '#e9e2d0'][k % 5]);
      for (let k = 0; k < 9; k++) mole(c, 28 + k * 51, h - 6 - (k % 3) * 34, 42 + (k % 2) * 10, false);
    }
    const letters = title(c, 'GLOWMOLE', w / 2, one ? h * 0.76 : h * 0.42, w * P.width / 100, h, one ? '#ffe9a8' : '#efe3cf', one ? '#0b1721' : null);
    if (P.extra) {
      U.shape(c, 10, 10, 122, 34, '#c9a43a'); c.fillStyle = '#1d1808'; c.font = U.font(17, 800); c.textAlign = 'center'; c.fillText('BEST INDIE', 71, 33);
      U.shape(c, 290, h - 44, 162, 34, '#d8443b'); c.fillStyle = '#ffffff'; c.fillText('WISHLIST NOW', 371, h - 21);
    }
    return [s, letters * SMALL[0] / BIG[0]];
  }
  const OTHERS = [
    ['KART NINE', '#ffd23f', '#a62f3b', '#e8663d', (c) => { c.fillStyle = '#2a1016'; c.fillRect(0, 132, 462, 42); c.fillStyle = '#ffe9d0'; for (let k = 0; k < 8; k++) c.fillRect(k * 64, 150, 34, 6); }],
    ['HEXFORT', '#e8f1ff', '#243d73', '#5a86c4', (c) => { c.fillStyle = '#16264a'; for (let k = 0; k < 7; k++) c.fillRect(k * 72, 110 - (k % 2) * 26, 54, 90); }],
    ['SALT', '#17323a', '#a9dcd6', '#f3ead2', (c) => { c.fillStyle = '#3f8f96'; for (let k = 0; k < 9; k++) U.circle(c, k * 58, 174, 40, '#3f8f96'); }],
    ['TEA & TOADS', '#fff5da', '#4d6b3a', '#93ad5c', (c) => { U.circle(c, 60, 150, 44, '#30471f'); U.circle(c, 402, 150, 44, '#30471f'); }],
    ['NULL SHIP', '#d9c8ff', '#160f2c', '#4a2f7a', (c) => { for (let k = 0; k < 40; k++) U.circle(c, U.hash(k, 5) * 462, U.hash(k, 6) * 174, 2.4, '#cbbcf2'); }],
  ];
  function other(k) {
    const [words, ink, a, b, art] = OTHERS[k], [s, c] = sheet(`other${k}`, ...BIG), back = c.createLinearGradient(0, 0, 0, 174);
    back.addColorStop(0, a); back.addColorStop(1, b); c.fillStyle = back; c.fillRect(0, 0, 462, 174); art(c); title(c, words, 231, 84, 420, 78, ink, a); return s;
  }
  // Shrink to the real number of pixels first, as the store does, then show that picture.
  function shrunk(name, source, size) { const [s, c] = sheet(name, ...size); c.drawImage(source, 0, 0, ...size); return s; }
  define('capsule-art', {
    h: 408, fidelity: 'model', modelNote: 'All the games are made up. The sizes are the ones in Steam’s documentation, read in December 2026: you upload 462 x 174, and the store makes 184 x 69 and 120 x 45. The 8 pixel line is our arithmetic from a study of print size, for a common desktop monitor.',
    hint: 'Find Glowmole in the list without reading the big picture first. Widen the title, change the picture, then add a badge, and watch the smallest size.',
    params: [
      { k: 'width', label: 'Title fills (% of the width)', min: 30, max: 95, step: 5, v: 35 },
      { k: 'art', label: 'Picture', type: 'select', options: ['many small things', 'one big character'], v: 'many small things' },
      { k: 'extra', label: 'Add an award and “wishlist now”', type: 'bool', v: false },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % 7; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const [mine, letters] = yours(P), tall = Math.round(letters), reads = tall >= NEEDED, one = P.art === 'one big character';
      const list = [0, 1, 'you', 2, 4], source = list.map((k) => (k === 'you' ? mine : other(k)));
      U.lanes(ctx, H, [{
        label: 'your picture in the store', good: reads && one && !P.extra, verdict: P.extra ? 'Steam does not allow the extra text' : `smallest title: ${tall} px tall, ${reads ? 'readable' : `needs about ${NEEDED}`}`,
        verdictGood: reads && !P.extra,
        caption: P.extra ? 'the badge and the button are lost at the small size anyway, and a page that breaks the rules can lose visibility' : !reads ? 'at full size it looks fine, and in the list nobody can read the name' : one ? 'one shape, one light, a title that nearly fills the picture' : 'the title reads now, but the picture behind it is noise',
      }], (c) => {
        c.imageSmoothingQuality = 'high';
        U.text(c, 'the file you upload', 16, 50, C.mute, 12); c.drawImage(mine, 16, 58, 308, 116);
        const tiny = shrunk('tiny', mine, SMALL);
        U.text(c, 'the 120 x 45 version, enlarged', 16, 196, C.mute, 12); c.save(); c.imageSmoothingEnabled = false; c.drawImage(tiny, 16, 204, 224, 84); c.restore();
        // ruler: the title at this size against the height it needs
        const rx = 262, base = 280; [[letters, reads ? C.good : C.bad, 'title'], [NEEDED, C.ink, 'needs']].forEach(([v, color, name], k) => { c.fillStyle = color; c.fillRect(rx + k * 38, base - v * 4.5, 18, v * 4.5); U.text(c, name, rx + 9 + k * 38, base + 14, C.mute, 11, 'center'); });
        // a search list, each picture at its real size
        const slots = [0, 1, 2, 3, 4], beat = U.clamp(S.t / 1.0, 0, 6.99), stay = reads && one && !P.extra ? 2 : 0;
        const at = beat < 2 ? Math.floor(beat) : beat < 2.35 + stay ? 2 : Math.min(4, 3 + Math.floor(beat - 2.35 - stay));
        U.text(c, 'search results, 120 x 45', 350, 50, C.mute, 12);
        slots.forEach((k) => {
          const y = 58 + k * 47, on = k === at; c.fillStyle = on ? '#24303a' : C.bg2; c.fillRect(350, y, 274, 45);
          c.drawImage(shrunk(`row${k}`, source[k], SMALL), 350, y, ...SMALL);
          c.fillStyle = on ? C.mute : C.line; c.fillRect(482, y + 14, [62, 48, 58, 34, 66][k], 6); c.fillRect(482, y + 27, 36, 4); U.text(c, ['$20', '$15', '$12', '$8', '$10'][k], 612, y + 27, C.mute, 12, 'right');
          if (list[k] === 'you') { c.strokeStyle = reads && !P.extra ? C.good : C.bad; c.lineWidth = 1.5; c.strokeRect(350, y, 274, 45); }
        });
        U.pointer(c, 440, 78 + at * 47 + Math.sin(S.t * 5) * 1.5);
        // a sale row at the middle size
        U.text(c, 'a sale row, 184 x 69', 16, 314, C.mute, 12);
        [other(3), mine, other(4)].forEach((img, k) => c.drawImage(shrunk(`sale${k}`, img, MID), 16 + k * 212, 322, ...MID));
      });
    },
  });

  // TEMP
  const D = window.Demo.defs, vary = (slug, tag, v) => { D[slug + tag] = { ...D[slug], params: D[slug].params.map((p) => (p.k in v ? { ...p, v: v[p.k] } : p)) }; };
  vary('press-kits-and-outreach', '-b', { to: 'channels that play this kind of game' });
  vary('press-kits-and-outreach', '-c', { to: 'everybody, and whoever asks for a key' });
  vary('press-kits-and-outreach', '-d', { to: 'channels that play this kind of game', mail: 'long text, no key' });
  vary('publisher-or-self-publish', '-b', { advance: 600, costs: 300 });
  vary('publisher-or-self-publish', '-c', { advance: 100, costs: 0, early: 10 });
  vary('capsule-art', '-b', { width: 90, art: 'one big character' });
  vary('capsule-art', '-c', { width: 90 });
  vary('capsule-art', '-d', { width: 70, art: 'one big character', extra: true });
})();
