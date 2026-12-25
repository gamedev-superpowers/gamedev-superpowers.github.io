// Money demos: a year of discounts, what a paid wishlist has to earn, and which languages reach whom
(() => {
  const { define, U } = window.Demo; const { C } = U;

  // ---- pricing-and-discounts: a wall calendar with Steam's waiting rules ----
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const LENGTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], FIRST = 5; // 1 January 2027 is a Friday
  const START = LENGTH.map((_, m) => LENGTH.slice(0, m).reduce((a, b) => a + b, 0));
  const day = (month, date) => START[month - 1] + date - 1;
  const dateOf = (d) => { let m = 11; while (START[m] > d) m--; return `${d - START[m] + 1} ${MONTHS[m]}`; };
  const SEASONS = [['Spring Sale', day(3, 18), day(3, 25)], ['Summer Sale', day(6, 24), day(7, 8)], ['Autumn Sale', day(10, 1), day(10, 8)], ['Winter Sale', day(12, 17), 365]];
  const RELEASE = { '3 February': day(2, 3), '10 June': day(6, 10) };
  const PLANS = {
    'one of my own every month': MONTHS.map((_, m) => day(m + 1, 5)),
    'three of my own, spaced out': [day(4, 27), day(8, 10), day(11, 10)],
    'only the seasonal sales': [],
  };
  const LAUNCH = 10, WAIT = 30, OWN = 7;
  function year(P) {
    const release = RELEASE[P.release], state = Array(365).fill(''), events = [], hold = release + WAIT;
    const paint = (from, to, kind) => { for (let d = from; d < Math.min(365, to); d++) state[d] = kind; };
    paint(0, release, 'before'); paint(release, hold, 'hold');
    let free = release + LAUNCH + WAIT, saleEnds = release + LAUNCH, mailed = -99;
    paint(hold, free, 'wait'); paint(release, saleEnds, 'own');
    events.push({ d: release, name: 'release, with a 15% launch discount', ok: true, launch: true });
    const tries = [...SEASONS.map(([name, d, end]) => ({ name, d, end, season: true })), ...PLANS[P.plan].map((d) => ({ name: 'your own sale', d, end: d + OWN }))].sort((a, b) => a.d - b.d);
    for (const s of tries) {
      if (s.d < release + (s.season ? 1 : LAUNCH)) continue;
      const why = s.d < hold ? 'under 30 days since release' : s.d < saleEnds ? 'the game is already on sale' : !s.season && s.d < free ? 'under 30 days since your last sale' : '';
      if (why) { events.push({ ...s, ok: false, why }); continue; }
      if (!s.season) { paint(s.end, s.end + WAIT, 'wait'); free = s.end + WAIT; }
      paint(s.d, s.end, s.season ? 'season' : 'own'); saleEnds = s.end;
      const mail = P.percent >= 20 && s.d - mailed >= 14; if (mail) mailed = s.d;
      events.push({ ...s, ok: true, mail });
    }
    return { state, events };
  }
  const SPEED = 26, CELL = 13;
  const cellAt = (d) => { let m = 11; while (START[m] > d) m--; const slot = (FIRST + START[m]) % 7 + d - START[m]; return [16 + (m % 6) * 103 + (slot % 7) * CELL, 58 + Math.floor(m / 6) * 112 + Math.floor(slot / 7) * CELL]; };
  const envelope = (c, x, y, w) => {
    const h = w * 0.66; U.shape(c, x - w / 2, y - h / 2, w, h, C.yellow);
    c.strokeStyle = C.bg; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - w / 2 + 2, y - h / 2 + 2); c.lineTo(x, y + h * 0.1); c.lineTo(x + w / 2 - 2, y - h / 2 + 2); c.stroke();
  };

  define('pricing-and-discounts', {
    h: 376, fidelity: 'model', modelNote: 'Rules from Steam\'s discount page, read in December 2026. The spring and summer dates are the ones announced for 2027. Autumn had no 2027 date yet and winter was not listed, so those two repeat the dates of 2026. Emails are not sent again within two weeks here; Steam says one to two weeks.',
    hint: 'Watch the year run and see which sales the store refuses. Then raise the discount to 20% and look at the mailbox, or release in June and lose the Summer Sale.',
    params: [
      { k: 'percent', label: 'Discount', min: 10, max: 50, step: 5, v: 15, unit: '%' },
      { k: 'plan', label: 'Sales you plan', type: 'select', options: Object.keys(PLANS), v: 'one of my own every month' },
      { k: 'release', label: 'Release day', type: 'select', options: Object.keys(RELEASE), v: '3 February' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t += dt; if (S.t > 365 / SPEED + 3) S.t = 0; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const { state, events } = year(P), now = Math.min(364, Math.floor(S.t * SPEED)), sales = events.filter((e) => !e.launch);
      const ran = sales.filter((e) => e.ok).length, refused = sales.length - ran, mails = sales.filter((e) => e.mail).length;
      const lane = {
        label: 'one year on the store', good: refused === 0 && mails > 0, verdict: `${ran} sales run, ${refused} refused, ${mails} wishlist emails`,
        caption: mails === 0 ? 'every sale runs in silence: below 20% off, nobody who wishlisted the game gets an email' : refused ? 'the emails go out, but some of the planned dates fall inside a 30-day wait' : 'every planned sale is allowed, and each one tells the people who were waiting',
      };
      const FILL = { before: C.bg2, '': C.line, hold: C.bad, wait: C.yellow, own: C.good, season: C.info };
      U.lanes(ctx, H, [lane], (c) => {
        MONTHS.forEach((name, m) => U.text(c, name, 16 + (m % 6) * 103, 51 + Math.floor(m / 6) * 112, C.ink, 11));
        for (let d = 0; d < 365; d++) {
          const [x, y] = cellAt(d), kind = state[d], faint = kind === 'hold' || kind === 'wait';
          c.globalAlpha = (faint ? 0.5 : 1) * (d <= now ? 1 : 0.42);
          c.fillStyle = FILL[kind]; c.fillRect(x, y, CELL - 2, CELL - 2);
        }
        c.globalAlpha = 1;
        for (const e of events) if (!e.ok) {
          const [x, y] = cellAt(e.d), near = Math.abs(now - e.d) < 9 && now >= e.d, r = near ? 8 : 5;
          U.circle(c, x + 5.5, y + 5.5, r + 2, C.bg);
          c.strokeStyle = C.accent; c.lineWidth = near ? 4 : 2.5; c.beginPath(); c.moveTo(x + 5.5 - r, y + 5.5 - r); c.lineTo(x + 5.5 + r, y + 5.5 + r); c.moveTo(x + 5.5 + r, y + 5.5 - r); c.lineTo(x + 5.5 - r, y + 5.5 + r); c.stroke();
        }
        const [tx, ty] = cellAt(now); c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(tx - 1.5, ty - 1.5, CELL + 1, CELL + 1);

        // legend
        [['own', 'your sale', 16], ['season', 'seasonal sale', 100], ['hold', 'no sale at all', 212], ['wait', 'only seasonal sales', 322]].forEach(([k, name, x]) => { c.globalAlpha = k === 'hold' || k === 'wait' ? 0.6 : 1; c.fillStyle = FILL[k]; c.fillRect(x, 271, 11, 11); c.globalAlpha = 1; U.text(c, name, x + 17, 281, C.mute, 11); });
        c.strokeStyle = C.accent; c.lineWidth = 2.5; c.beginPath(); c.moveTo(461, 272); c.lineTo(470, 281); c.moveTo(470, 272); c.lineTo(461, 281); c.stroke(); U.text(c, 'refused', 477, 281, C.mute, 11);

        // price tag of the day
        const kind = state[now], off = kind === 'season' || (kind === 'own' && now - RELEASE[P.release] >= LAUNCH) ? P.percent : kind === 'own' ? 15 : 0;
        c.fillStyle = off ? C.good : C.bg2; c.beginPath(); c.moveTo(16, 324); c.lineTo(34, 302); c.lineTo(142, 302); c.lineTo(142, 346); c.lineTo(34, 346); c.closePath(); c.fill(); U.circle(c, 34, 324, 4, C.bg);
        U.text(c, kind === 'before' ? 'coming soon' : `$${(15 * (1 - off / 100)).toFixed(2)}`, 90, off ? 322 : 329, off ? C.bg : C.ink, kind === 'before' ? 12 : 15, 'center'); if (off) U.text(c, `${off}% off`, 90, 338, C.bg, 12, 'center');
        // latest news
        const last = [...events].reverse().find((e) => e.d <= now), next = events.find((e) => e.d > now), shown = last || next;
        U.text(c, dateOf(shown.d), 160, 319, C.mute, 12);
        U.text(c, shown.ok ? shown.name[0].toUpperCase() + shown.name.slice(1) + (shown.launch ? '' : `, ${P.percent}% off`) : `Refused: ${shown.name}, ${shown.why}`.replace('your own sale, ', ''), 160, 338, shown.ok ? C.ink : C.accent, 13);
        // mailbox
        const got = sales.filter((e) => e.mail && now >= e.d + 10).length, mx = 584;
        c.fillStyle = C.line; c.fillRect(mx - 3, 336, 6, 28); c.fillStyle = C.blue; c.beginPath(); c.arc(mx - 14, 318, 14, Math.PI, 0); c.lineTo(mx + 24, 318); c.lineTo(mx + 24, 338); c.lineTo(mx - 28, 338); c.closePath(); c.fill(); c.beginPath(); c.arc(mx + 10, 318, 14, -Math.PI / 2, 0); c.lineTo(mx + 24, 338); c.lineTo(mx - 14, 338); c.lineTo(mx - 14, 304); c.closePath(); c.fill();
        U.circle(c, mx - 14, 320, 10, C.bg); if (got) { c.fillStyle = C.accent; c.fillRect(mx + 14, 296, 3, 16); c.fillRect(mx + 14, 296, 12, 8); }
        U.text(c, String(got), mx + 7, 328, C.bg, 15, 'center'); U.text(c, 'emails', mx - 34, 328, C.mute, 11, 'right');
        for (const e of sales) { const u = (S.t * SPEED - e.d) / 10; if (e.mail && u > 0 && u < 1) { const [x, y] = cellAt(e.d), k = u * u * (3 - 2 * u); envelope(c, U.lerp(x, mx - 14, k), U.lerp(y, 318, k) - Math.sin(u * Math.PI) * 26, 24 - 8 * k); } }
      });
    },
  });

  // ---- marketing-budget-and-paid-ads: a hundred bought wishlists against what they pay back ----
  const KEEP = 0.6, AVERAGE = 0.85; // one developer's planning numbers: 60% left after store cut, tax and refunds; sold at 85% of full price
  const REAL = [[1.1, 'life sim, 2024'], [1.54, 'match game, 2025'], [1.86, 'adventure, 2026']];
  const heart = (c, x, y, r, fill, line) => {
    c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.2, x, y - r * 0.35); c.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.7, y - r * 0.1, x, y + r);
    if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = 1; c.stroke(); }
  };
  function coins(c, x, base, dollars, color, ghost) {
    const n = Math.round(dollars / 5);
    for (let k = 0; k < Math.max(n, ghost); k++) {
      const cx = x + Math.floor(k / 14) * 22, cy = base - (k % 14) * 6;
      if (k < n) { c.fillStyle = C.bg; c.fillRect(cx, cy - 6, 19, 6); c.fillStyle = color; c.fillRect(cx, cy - 5, 19, 4); c.fillStyle = '#ffffff44'; c.fillRect(cx + 3, cy - 5, 5, 4); }
      else { c.fillStyle = C.bg2; c.fillRect(cx, cy - 5, 19, 4); }
    }
  }
  define('marketing-budget-and-paid-ads', {
    h: 376, fidelity: 'model', modelNote: 'A simple model, not a forecast. It counts only the buyers among the bought wishlists, sold on average at 85% of full price, with 60% left after the store\'s cut, tax and refunds: the planning numbers one developer published. The three dots are costs that three developers reported; the third is the middle of 1.79 to 1.94 dollars.',
    hint: 'A simple model, not a forecast. You buy 100 wishlists; see how much comes back. Move the price and the share that buys until the break-even line passes the three real costs below.',
    params: [
      { k: 'cost', label: 'Cost per wishlist', min: 0.5, max: 3, step: 0.1, v: 1.5, unit: '$' },
      { k: 'buy', label: 'Wishlists that buy', min: 1, max: 25, step: 1, v: 10, unit: '%' },
      { k: 'price', label: 'Price of the game', min: 5, max: 40, step: 5, v: 15, unit: '$' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % 9; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const net = P.price * AVERAGE * KEEP, spent = P.cost * 100, back = P.buy * net, even = (P.buy / 100) * net;
      const bought = Math.min(100, Math.floor(S.t / 2.4 * 100)), paid = Math.min(P.buy, Math.floor(Math.max(0, S.t - 2.9) / 2 * P.buy + (S.t > 2.9 ? 0.001 : 0)));
      const lane = {
        label: '100 wishlists bought with ads', good: back >= spent, verdict: `$${Math.round(spent)} spent, $${Math.round(back)} back`,
        caption: back >= spent ? `each wishlist may cost up to $${even.toFixed(2)}, and yours cost $${P.cost.toFixed(2)}` : `each wishlist brings back $${even.toFixed(2)} and cost $${P.cost.toFixed(2)}: the campaign loses money unless it also brings buyers you cannot count`,
      };
      U.lanes(ctx, H, [lane], (c) => {
        // the ad, on a phone
        U.shape(c, 20, 46, 104, 176, C.line); U.shape(c, 25, 54, 94, 160, C.bg);
        for (let k = 0; k < 3; k++) { const y = 62 + ((k * 74 - (S.t < 2.4 ? S.t * 40 : 96)) % 222 + 222) % 222 - 74; if (y > 40 && y < 226) { c.save(); c.beginPath(); c.rect(25, 54, 94, 160); c.clip(); U.shape(c, 30, y, 84, 62, k ? C.bg2 : C.violet); if (!k) { U.prop(c, 'chest', 72, y + 44, 26); U.text(c, 'your ad', 72, y + 57, C.bg, 11, 'center'); } else { c.fillStyle = C.line; c.fillRect(36, y + 10, 50, 5); c.fillRect(36, y + 22, 70, 5); c.fillRect(36, y + 34, 60, 5); } c.restore(); } }
        // a hundred wishlists
        for (let k = 0; k < 100; k++) {
          const x = 156 + (k % 10) * 20, y = 62 + Math.floor(k / 10) * 15.6, order = (k * 37) % 100, buyer = order < paid;
          const pop = buyer && paid - order <= 1 && S.t < 5 ? 2 : 0;
          heart(c, x, y, 6 + pop, k < bought ? (buyer ? C.good : '#5c4450') : null, k < bought ? null : C.line);
        }
        U.text(c, `${paid} of ${bought} buy the game`, 246, 226, C.ink, 13, 'center');
        // money out and money back
        const ghostOut = Math.round(spent / 5), ghostBack = Math.min(98, Math.round(back / 5));
        coins(c, 384, 176, spent * bought / 100, C.accent, ghostOut); coins(c, 520, 176, Math.min(490, paid * net), C.good, ghostBack);
        c.fillStyle = C.line; c.fillRect(380, 178, 116, 2); c.fillRect(516, 178, 112, 2);
        U.text(c, `$${Math.round(spent * bought / 100)}`, 384, 200, C.accent, 16); U.text(c, 'paid for ads', 384, 217, C.mute, 11);
        U.text(c, `$${Math.round(paid * net)}`, 520, 200, C.good, 16); U.text(c, 'reaches you', 520, 217, C.mute, 11);
        // the cost line
        const X = (d) => 30 + Math.min(3, d) / 3 * 580, y = 290;
        c.fillStyle = C.good + '55'; c.fillRect(X(0), y - 5, X(even) - X(0), 10); c.fillStyle = C.bad + '40'; c.fillRect(X(even), y - 5, X(3) - X(even), 10);
        U.text(c, 'pays back', X(0), y - 12, C.good, 11);
        c.fillStyle = C.ink; c.fillRect(X(even) - 1, y - 13, 2, 26); U.tag(c, U.clamp(X(even), 130, 545), y - 21, `break-even $${even.toFixed(2)}${even > 3 ? ', off the scale' : ''}`, C.ink);
        REAL.forEach(([d, name], k) => { U.circle(c, X(d), y, 5, C.yellow); c.fillStyle = C.yellow; c.fillRect(X(d) - 0.5, y + 5, 1, k === 1 ? 32 : 14); U.text(c, `$${d.toFixed(2)} ${name}`, X(d) - (k === 2 ? 8 : 0), y + (k === 1 ? 49 : 31), C.yellow, 11, k === 2 ? 'left' : 'center'); });
        c.fillStyle = C.accent; c.beginPath(); c.moveTo(X(P.cost), y - 6); c.lineTo(X(P.cost) - 6, y - 16); c.lineTo(X(P.cost) + 6, y - 16); c.fill();
        U.text(c, '$0', X(0), y + 22, C.mute, 11); U.text(c, '$3', X(3), y + 22, C.mute, 11, 'right');
        U.text(c, 'real costs per wishlist', X(3), y + 49, C.yellow, 11, 'right');
      });
    },
  });

  // ---- store-localization: the same number of languages in two orders ----
  // key: [share of Steam in November 2026, people out of 50, letter on the shirt, colour, title on the page]
  const LANG = {
    English: [39.5, 20, 'A', C.blue, 'Fishing by lamplight'], Chinese: [21.9, 11, '中', C.accent, '灯下垂钓'], Russian: [10.22, 5, 'Я', C.violet, 'Рыбалка при лампе'], Spanish: [4.68, 2, 'ñ', C.yellow, 'Pesca a la luz del farol'],
    Portuguese: [4.34, 2, 'ã', C.good, 'Pesca à luz do lampião'], German: [2.89, 1, 'ß', C.pink, 'Angeln bei Laternenlicht'], French: [2.44, 1, 'ç', C.info, 'Pêche à la lanterne'], Japanese: [2.27, 1, 'あ', '#f0a060', 'ランプの下で釣り'],
    Polish: [1.78, 1, 'ł', C.teal, 'Łowienie przy lampie'], Italian: [0.66, 0, 'ì', C.good, 'Pesca al lume di lanterna'], other: [0, 6, '?', C.mute, ''],
  };
  const NAMES = { Chinese: 'Simplified Chinese', Portuguese: 'Brazilian Portuguese', Spanish: 'Spanish (Spain)' };
  const ORDERS = [['the old European set first', ['French', 'Italian', 'German', 'Spanish', 'Chinese', 'Russian']], ['the most used on Steam first', ['Chinese', 'Russian', 'Spanish', 'Portuguese', 'German', 'French']]];
  const WHAT = { 'the store page': 600, 'page and a small game': 5000, 'page and a story game': 60000 }, RATE = 0.12;
  const PEOPLE = Object.entries(LANG).flatMap(([name, [, n]]) => Array(n).fill(name));
  function person(c, x, y, lang, on, hop) {
    const [, , letter, color] = LANG[lang]; y -= hop;
    c.globalAlpha = on ? 1 : 0.38; const tint = on ? color : C.line;
    U.shape(c, x - 9, y - 17, 18, 17, tint); U.circle(c, x, y - 23, 6.5, on ? '#f1cfae' : C.mute);
    if (on) { c.fillStyle = C.bg; c.fillRect(x - 3, y - 24, 1.6, 2.2); c.fillRect(x + 1.6, y - 24, 1.6, 2.2); }
    U.text(c, letter, x, y - 4, on ? C.bg : C.ink, 12, 'center'); c.globalAlpha = 1;
  }
  define('store-localization', {
    h: 372, fidelity: 'model', modelNote: 'Each person is 2% of Steam, by the language their Steam is set to in Valve\'s hardware survey of November 2026. Small languages round to one person, and the ones left out are the question marks. Many people read a second language, so a gray person is harder to reach, not lost. The price is an example at 0.12 euros a word.',
    hint: 'Each person is 2% of Steam, and a gray one meets a page in a foreign language. Add languages and compare how fast the two crowds light up for the same money.',
    params: [
      { k: 'count', label: 'Languages added to English', min: 0, max: 6, step: 1, v: 3 },
      { k: 'what', label: 'What you translate', type: 'select', options: Object.keys(WHAT), v: 'the store page' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt, P) { S.t += dt; if (S.t > P.count + 4) S.t = 0; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const step = Math.min(P.count, Math.floor(S.t)), cost = P.count * WHAT[P.what] * RATE;
      const share = (order, n) => ['English', ...order.slice(0, n)].reduce((a, l) => a + LANG[l][0], 0);
      const best = share(ORDERS[1][1], P.count) - share(ORDERS[0][1], P.count) > 1;
      const panels = ORDERS.map(([label, order], i) => ({
        label, good: best ? i === 1 : null, verdict: `${Math.round(share(order, P.count))}% of Steam can read it, for €${Math.round(cost).toLocaleString('en-US')}`,
        caption: i ? 'Chinese and Russian come first, and alone add more people than French, Italian, German and Spanish together' : 'French, Italian, German and Spanish come first out of habit, and many of those readers also manage in English',
      }));
      U.pair(ctx, H, panels, (c, w, top, bottom, i) => {
        const order = ORDERS[i][1], known = ['English', ...order.slice(0, step)], fresh = known[known.length - 1], since = S.t - step;
        const turn = step < P.count || since < 1.5 ? fresh : known[Math.floor((S.t - P.count) / 0.9) % known.length];
        // the store page
        U.shape(c, 16, 40, w - 32, 82, C.bg2, C.line);
        c.save(); c.beginPath(); c.rect(24, 48, 92, 66); c.clip(); c.fillStyle = '#182b45'; c.fillRect(24, 48, 92, 66); U.circle(c, 96, 62, 6, C.yellow); c.fillStyle = '#2d6f86'; c.fillRect(24, 90, 92, 24);
        const bob = Math.sin(S.t * 2 + i) * 1.5; c.fillStyle = '#8d5a3b'; c.beginPath(); c.moveTo(38, 86 + bob); c.lineTo(80, 86 + bob); c.lineTo(73, 97 + bob); c.lineTo(45, 97 + bob); c.fill(); U.circle(c, 56, 74 + bob, 5, '#f1cfae'); c.fillStyle = C.accent; c.fillRect(51, 78 + bob, 10, 9);
        c.strokeStyle = C.ink; c.lineWidth = 1; c.beginPath(); c.moveTo(61, 81 + bob); c.lineTo(88, 66 + bob); c.lineTo(88, 98); c.stroke(); c.restore();
        const title = LANG[turn][4], size = title.length > 22 ? 12.5 : 15; U.text(c, title, 126, 66, C.ink, size); U.text(c, NAMES[turn] || turn, 126, 84, LANG[turn][3], 12);
        for (let k = 0; k <= order.length; k++) { const l = k ? order[k - 1] : 'English', on = k <= step; U.shape(c, 126 + k * 24, 94, 20, 18, on ? LANG[l][3] : C.bg, on ? null : C.line); U.text(c, LANG[l][2], 136 + k * 24, 107.5, on ? C.bg : C.mute, 12, 'center'); }
        // the crowd
        PEOPLE.forEach((lang, k) => {
          const on = known.includes(lang), hop = on && lang === fresh && since < 0.8 ? Math.abs(Math.sin(since * 8)) * 8 : on ? Math.max(0, Math.sin(S.t * 3 + k * 1.7)) * 1.5 : 0;
          person(c, 28 + (k % 10) * 29.3, 162 + Math.floor(k / 10) * 40.5, lang, on, hop);
        });
      });
    },
  });
})();
