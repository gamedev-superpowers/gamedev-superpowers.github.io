// AI in marketing demos: drafts and the person who reads them, what an assistant can read, a channel that looks machine made
(() => {
  const { define, U } = window.Demo; const { C } = U;

  function wrap(ctx, label, room, size) {
    ctx.font = U.font(Math.max(10.5, size * 1.06), size < 12 ? 500 : 600);
    const lines = [''];
    for (const word of label.split(' ')) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(next).width > room && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next;
    }
    return lines;
  }
  const lines = (ctx, label, x, y, room, color, size = 12, step = 16) => wrap(ctx, label, room, size).forEach((line, k) => U.text(ctx, line, x, y + k * step, color, size));

  // A person: head, hair and shoulders, with the bottom of the body at (x, y).
  function person(ctx, x, y, size, shirt, { skin = '#d9a47c', hair = '#3b2a2a', look = 0 } = {}) {
    const k = size / 40;
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.moveTo(x - 15 * k, y); ctx.quadraticCurveTo(x - 15 * k, y - 17 * k, x, y - 17 * k); ctx.quadraticCurveTo(x + 15 * k, y - 17 * k, x + 15 * k, y); ctx.fill();
    ctx.fillStyle = skin; ctx.fillRect(x - 3 * k, y - 21 * k, 6 * k, 6 * k);
    U.circle(ctx, x, y - 28 * k, 9 * k, skin);
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(x, y - 30 * k, 9.6 * k, Math.PI * 0.98, Math.PI * 2.02); ctx.fill();
    ctx.fillStyle = '#1b1c1e'; ctx.fillRect(x + (look * 3 - 4) * k, y - 28 * k, 2 * k, 3 * k); ctx.fillRect(x + (look * 3 + 2) * k, y - 28 * k, 2 * k, 3 * k);
  }
  function phone(ctx, x, y, w, h) { U.shape(ctx, x - 6, y - 10, w + 12, h + 22, '#2b2e31', C.line); U.shape(ctx, x, y, w, h, C.bg); ctx.fillStyle = C.line; ctx.fillRect(x + w / 2 - 14, y - 6, 28, 2); }

  // ---- ai-in-marketing-work ----
  // Drafts for a made-up game about a ferry in the fog. kind: own = only this game could say it, any = any game could, lie = not in the game
  const BRIEFS = {
    'one-line prompt': { note: ['"Write posts', 'for my game"'], drafts: [['Embark on an epic journey', 'any'], ['Dive into a vibrant world', 'any'], ['Now with online co-op!', 'lie'], ['An adventure like no other', 'any'], ['Your story starts here', 'any'], ['Forge your own destiny', 'any'], ['Hundreds of islands await', 'lie'], ['Lose yourself in the magic', 'any']] },
    'your notes and facts': { note: ['9 islands', '1 player, no co-op', 'fog eats the map', 'cargo can sink you'], drafts: [['Fog eats your map while you row', 'own'], ['One goat too many and we sink', 'own'], ['Nine islands, one paddle', 'own'], ['Bring a friend along!', 'lie'], ['The bell is your only compass', 'own'], ['I drew this wave 40 times', 'own'], ['Dive into a vibrant world', 'any'], ['Sell the cargo or eat it?', 'own']] },
  };
  const TONE = { own: C.good, any: C.yellow, lie: C.bad };
  const GAP = 2, BELT = 74, FROM = 172, GATE = 318, END = 462;
  define('ai-in-marketing-work', {
    h: 372, fidelity: 'model', modelNote: 'The drafts are written by hand for this picture. How many are wrong or bland depends on the tool, the prompt and the game.',
    hint: 'An assistant drafts posts for a made-up game. Change what you give it and who reads the drafts, then look at what reaches the phone. A simple model, not a measurement.',
    params: [
      { k: 'brief', label: 'What you give it', type: 'select', options: Object.keys(BRIEFS), v: 'one-line prompt' },
      { k: 'check', label: 'Before a post goes out', type: 'select', options: ['nobody reads it', 'you read every line'], v: 'nobody reads it' },
    ],
    init: () => ({ t: 15 }),
    update(S, dt) { S.t += dt; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const { note, drafts } = BRIEFS[P.brief], reads = P.check === 'you read every line';
      const kept = (kind) => !reads || kind === 'own', count = (kind) => drafts.filter((d) => d[1] === kind).length;
      const out = reads ? count('own') : drafts.length, lies = reads ? 0 : count('lie');
      const good = lies === 0 && out > 3;
      const lane = { label: 'Drafts for a small ferry game', good,
        verdict: lies ? `${lies} of ${drafts.length} posts promise something false` : `${out} of ${drafts.length} drafts are worth posting`,
        caption: !reads && P.brief === 'one-line prompt' ? 'fast, and any game could have posted it: two of the lines are not even true'
          : !reads ? 'much better lines, and one still sells a feature the game does not have' : out ? 'the assistant drafts, the facts come from you, and nothing goes out unread' : 'reading catches everything, and nothing is left: the prompt had no game in it' };
      U.lanes(ctx, H, [lane], (c) => {
        // what the assistant gets
        U.text(c, 'It is given', 18, 52, C.mute, 12);
        U.shape(c, 16, 60, 136, 100, '#f2e3a6'); c.fillStyle = '#d8c67e'; c.fillRect(16, 60, 136, 10);
        note.forEach((line, k) => U.text(c, line, 26, 90 + k * 19, '#2a2618', 12));
        // belt
        const y = 262;
        c.fillStyle = C.grid; c.fillRect(150, y, END - 150, 10); c.fillStyle = C.line;
        for (let x = 150 + ((S.t * BELT) % 22); x < END; x += 22) c.fillRect(x, y + 2, 10, 6);
        c.fillRect(170, y + 10, 6, 50); c.fillRect(436, y + 10, 6, 50);
        U.shape(c, 34, y, 100, 60, C.bg2, C.line); U.hero(c, 84, y, { h: 62, color: C.violet, face: 1 });
        U.text(c, 'assistant', 84, y + 36, C.mute, 12, 'center');
        // the reader
        if (reads) { person(c, GATE + 46, 172, 74, C.info, { look: Math.sin(S.t * 2) > 0 ? -1 : 0 }); U.shape(c, GATE, 172, 94, 8, C.line); U.text(c, 'you', GATE + 100, 160, C.mute, 12); }
        else { c.setLineDash([4, 4]); c.strokeStyle = C.line; c.strokeRect(GATE + 2.5, 112.5, 90, 60); c.setLineDash([]); U.text(c, 'nobody here', GATE + 47, 144, C.mute, 11, 'center'); }
        if (reads) { U.shape(c, GATE + 12, 318, 70, 34, C.bg2, C.line); U.text(c, 'cut', GATE + 47, 340, C.mute, 12, 'center'); }
        // drafts on the belt
        const last = Math.floor(S.t / GAP);
        c.save(); c.beginPath(); c.rect(134, 28, END - 134, H - 40); c.clip();
        for (let n = Math.max(0, last - 5); n <= last; n++) {
          const [label, kind] = drafts[n % drafts.length], age = S.t - n * GAP, x = FROM - 60 + age * BELT, cut = !kept(kind) && x > GATE - 18;
          let py = y - 52, a = 1, px = x;
          if (cut) { const f = (x - GATE + 18) / BELT; px = GATE - 18 + Math.min(f, 0.3) * 40; py += f * f * 190; a = U.clamp(1.6 - f * 1.5, 0, 1); }
          if (a <= 0) continue;
          c.globalAlpha = a;
          const seen = x > GATE - 40 && reads;
          U.shape(c, px, py, 128, 48, C.ink, seen ? TONE[kind] : C.ink); c.fillStyle = seen ? TONE[kind] : C.mute; c.fillRect(px, py + 4, 5, 40);
          lines(c, label, px + 13, py + 20, 112, '#1b1c1e', 12);
          c.globalAlpha = 1;
        }
        c.restore();
        // the phone, newest first
        const fx = 484, fw = 138, ftop = 52, fh = 292;
        phone(c, fx, ftop, fw, fh);
        c.save(); c.beginPath(); c.rect(fx, ftop, fw, fh); c.clip();
        let row = 0; const travel = (END - FROM + 60) / BELT;
        for (let n = Math.floor((S.t - travel) / GAP); n >= 0 && row < 5; n--) {
          const [label, kind] = drafts[n % drafts.length]; if (!kept(kind)) continue;
          const y0 = ftop + 6 + row * 57;
          U.shape(c, fx + 5, y0, fw - 10, 52, C.bg2); c.fillStyle = TONE[kind]; c.fillRect(fx + 5, y0 + 4, 4, 44);
          lines(c, label, fx + 16, y0 + 16, fw - 26, C.ink, 11, 14);
          U.text(c, kind === 'own' ? 'only this game' : kind === 'any' ? 'any game' : 'not in the game', fx + 16, y0 + 46, TONE[kind], 11);
          row++;
        }
        if (!row) U.text(c, 'nothing yet', fx + fw / 2, ftop + 140, C.mute, 12, 'center');
        c.restore();
      });
    },
  });

  // ---- found-by-ai-search ----
  const FACTS = ['only inside the trailer', 'as text, a year old', 'as text, up to date'];
  define('found-by-ai-search', {
    h: 392, fidelity: 'model', modelNote: 'The answer is a simple model of a system that reads pages before it replies. The clicks are real: Pew Research Center, 900 US adults, Google searches in March 2025.',
    hint: 'Somebody asks whether a made-up game has co-op. Change where the fact is written and which bots may enter, then read the answer. The answer is a simple model; the clicks below are Pew\'s real figures.',
    params: [
      { k: 'facts', label: 'The co-op fact is written', type: 'select', options: FACTS, v: FACTS[0] },
      { k: 'bots', label: 'robots.txt', type: 'select', options: ['search bots may enter', 'search bots blocked'], v: 'search bots may enter' },
      { k: 'page', label: 'Search page', type: 'select', options: ['summary on top', 'links only'], v: 'summary on top' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t += dt; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const open = P.bots === 'search bots may enter', summary = P.page === 'summary on top', stale = P.facts === FACTS[1], fresh = P.facts === FACTS[2];
      const right = open && fresh, from = open && !P.facts.includes('trailer') ? 0 : 1;
      const answer = right ? 'Yes. Two players, online and on one screen, since the 1.2 update.' : from === 0 ? 'No. The developer says the game is for one player.' : 'Probably not. A player wrote last year that it is solo only.';
      const loop = 9, t = S.t % loop, typed = Math.floor(U.clamp((t - 3.6) / 2, 0, 1) * answer.length);
      const lane = { label: summary ? 'What the assistant answers' : 'The older page: links only', good: summary ? right : null, verdict: !summary ? '15 of 100 visits click a result' : right ? 'right, from your page' : from === 0 ? 'wrong, from your old page' : 'wrong, from an old forum post',
        caption: !summary ? 'with no summary the visitor still has to open a page to find out' : right ? 'the fact is in plain text on a page that a search bot may read'
          : !open ? 'your page is closed to it, so somebody else answers for you' : stale ? 'it could read your page, and your page was wrong' : 'it cannot find the fact in a video, so it used the next page it could read' };
      U.lanes(ctx, H, [lane], (c) => {
        // search page
        U.shape(c, 16, 42, 306, 186, C.bg2, C.line);
        U.shape(c, 28, 54, 282, 28, C.bg, C.line); U.text(c, 'does fog ferry have co-op', 40, 73, C.ink, 12);
        if (summary) {
          U.shape(c, 28, 92, 282, 92, right ? '#1d2f28' : '#33212a', right ? C.good : C.bad);
          U.text(c, 'AI summary', 40, 110, C.mute, 11);
          if (typed > 0) lines(c, answer.slice(0, typed), 40, 130, 258, C.ink, 12.5, 18);
          else for (let k = 0; k < 3; k++) U.circle(c, 44 + k * 12, 130, 3, Math.floor(S.t * 4) % 3 === k ? C.ink : C.line);
          for (let k = 0; k < 2; k++) { c.fillStyle = C.blue; c.globalAlpha = 0.5; c.fillRect(40, 197 + k * 14, 120 - k * 22, 5); c.globalAlpha = 1; }
        } else ['fogferry.example/facts', 'forum: is it solo only?', 'Fog Ferry on the store'].forEach((name, k) => { U.text(c, name, 40, 108 + k * 40, C.blue, 12.5); c.fillStyle = C.line; c.fillRect(40, 116 + k * 40, 220 - k * 24, 4); });
        // places it could read
        const cards = [
          { name: 'your site', body: P.facts === FACTS[0] ? 'video, no text' : stale ? '"1 player"' : '"2 players, co-op"', y: 42 },
          { name: 'old forum post', body: '"solo only"', y: 138 },
        ];
        cards.forEach((card, k) => {
          const shut = k === 0 && !open, used = summary && k === from && t > 3;
          U.shape(c, 440, card.y, 184, 88, C.bg2, used ? C.ink : C.line);
          U.text(c, card.name, 452, card.y + 20, C.mute, 12);
          if (k === 0 && P.facts === FACTS[0]) {
            U.world(c, 452, card.y + 28, 78, 44, { theme: 'snow', line: 34 }); U.platform(c, 452, card.y + 62, 78, 10);
            U.hero(c, 478 + Math.sin(S.t * 2) * 6, card.y + 62, { h: 18, color: C.info, run: S.t * 8 }); U.hero(c, 504 + Math.sin(S.t * 2) * 6, card.y + 62, { h: 18, color: C.yellow, run: S.t * 8 });
            U.text(c, card.body, 538, card.y + 54, C.mute, 11);
          } else { U.text(c, card.body, 452, card.y + 46, k === 0 && fresh ? C.good : C.bad, 13); c.fillStyle = C.line; c.fillRect(452, card.y + 58, 140, 4); c.fillRect(452, card.y + 68, 104, 4); }
          if (shut) { c.fillStyle = '#101112d0'; c.fillRect(441, card.y + 1, 182, 86); for (let b = 0; b < 8; b++) { c.fillStyle = C.accent; c.fillRect(452 + b * 22, card.y + 8, 5, 72); } U.tag(c, 532, card.y + 48, 'keep out', C.accent); }
        });
        // the reader bot tries your site, then goes on if it must
        if (summary) {
          const pt = [[352, 224], [412, 128], [412, 224], [352, 224]];
          const legs = from === 0 ? [[0, 1, 0.2, 1.2], [1, 3, 2.4, 3.4]] : [[0, 1, 0.2, 1.1], [1, 2, 1.8, 2.5], [2, 3, 3, 3.5]];
          let at = pt[0], moving = false, face = 1;
          for (const [a, b, t0, t1] of legs) if (t >= t0) { const u = U.clamp((t - t0) / (t1 - t0), 0, 1); at = [U.lerp(pt[a][0], pt[b][0], u), U.lerp(pt[a][1], pt[b][1], u)]; moving = u < 1; face = pt[b][0] < pt[a][0] ? -1 : 1; }
          c.strokeStyle = C.line; c.setLineDash([3, 5]); c.lineWidth = 1; c.beginPath(); c.moveTo(352, 224); c.lineTo(412, 128); c.lineTo(412, 224); c.closePath(); c.stroke(); c.setLineDash([]);
          U.hero(c, at[0], at[1], { h: 44, color: C.violet, face, run: moving ? S.t * 9 : null });
          if (from === 1 && t > 1.1 && t < 1.8) U.tag(c, 384, 70, open ? 'no text here' : 'not allowed', C.bad);
          if (t > 3.5) U.text(c, 'has read', 352, 166, C.mute, 11, 'center');
        }
        // real clicks
        const y = 262, clicks = summary ? 8 : 15, source = summary ? 1 : 0;
        U.text(c, 'Of 100 visits like this', 18, y, C.ink, 12.5); U.text(c, 'Pew, March 2025', 622, y, C.mute, 11, 'right');
        for (let k = 0; k < 100; k++) {
          const x = 24 + (k % 50) * 12.1, row = Math.floor(k / 50), kind = k < clicks ? 1 : k < clicks + source ? 2 : 0, hop = kind ? Math.abs(Math.sin(S.t * 3 + k)) * 5 : 0, py = y + 26 + row * 32 - hop, col = kind === 1 ? C.good : kind === 2 ? C.yellow : C.line;
          U.circle(c, x, py - 6, 3.4, col); c.fillStyle = col; c.fillRect(x - 4, py - 1, 8, 9);
        }
        const key = [[C.good, `${clicks} open a result`], ...(source ? [[C.yellow, '1 opens a source in the summary']] : []), [C.line, 'the rest open neither']];
        let kx = 18; key.forEach(([col, name]) => { c.fillStyle = col; c.fillRect(kx, y + 88, 9, 9); U.text(c, name, kx + 15, y + 97, C.mute, 12); kx += c.measureText(name).width + 40; });
      });
    },
  });

  // ---- slop-in-feeds ----
  const WAYS = ['one template, twelve times', 'template, new background', 'a new idea in each clip'];
  const PLACES = ['desert', 'snow', 'dusk', 'castle', 'cavern', 'dawn', 'city', 'space', 'lab'];
  const PROPS = ['chest', 'flag', 'spikes', 'tree', 'heart', 'crate', 'rock', 'coin', 'flask', 'ship', 'door', 'bolt'];
  const looks = (way, k) => way === 0 ? { place: 'desert', prop: 'chest', act: 0 } : way === 1 ? { place: PLACES[k % 9], prop: 'chest', act: 0 } : { place: PLACES[(k * 4) % 9], prop: PROPS[k], act: k % 4, zoom: 0.8 + (k % 3) * 0.35 };
  function clip(c, x, y, w, h, look, t) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    const floor = y + h * 0.8, tall = h * 0.42 * (look.zoom || 1), a = look.act;
    U.world(c, x, y, w, h, { theme: look.place, line: h * 0.8 }); U.platform(c, x - 4, floor, w + 8, h * 0.2 + 4);
    const px = x + w * (a === 1 ? 0.5 : a === 2 ? 0.66 : 0.3), hop = a === 1 ? Math.abs(Math.sin(t * 3)) * h * 0.24 : 0;
    U.prop(c, look.prop, x + w * (a === 2 ? 0.28 : a === 1 ? 0.8 : 0.7), floor, h * (a === 3 ? 0.6 : 0.36));
    if (a === 3) { U.hero(c, x + w * 0.24, floor, { h: tall, color: C.yellow, face: 1 }); U.hero(c, x + w * 0.44, floor, { h: tall * 0.9, color: C.info, face: 1, run: t * 8 }); }
    else U.hero(c, px, floor - hop, { h: tall, color: C.info, face: a === 2 ? -1 : 1, run: a === 0 ? t * 8 : null, air: hop > 4 });
    c.restore();
  }
  define('slop-in-feeds', {
    h: 384, fidelity: 'model', modelNote: 'No platform publishes how it scores a channel. This picture follows the wording of two rules: YouTube pays no ad money when videos feel interchangeable, and Facebook recommends unoriginal clips less. TikTok and Pinterest have let viewers ask for less AI content.',
    hint: 'A channel is judged as a whole. Change how its clips are made and watch the comparison, then switch the footage and see who still gets the clip. A simple model, not a forecast.',
    params: [
      { k: 'way', label: 'How the clips are made', type: 'select', options: WAYS, v: WAYS[0] },
      { k: 'footage', label: 'Footage', type: 'select', options: ['recorded in the game', 'generated, realistic'], v: 'recorded in the game' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t += dt; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const way = WAYS.indexOf(P.way), ai = P.footage === 'generated, realistic', pass = way === 2, reach = [true, !ai, pass];
      const lane = { label: 'One channel, its last twelve clips', good: pass, verdict: pass ? 'each clip gives something new' : 'interchangeable: no ad money',
        caption: (pass ? 'the viewer can tell the clips apart, so the channel reads as somebody\'s work' : way ? 'only the background changed, and the comparison sees that' : 'you have seen one, so you have seen them all') + (ai ? '. Realistic generated footage needs a label, and some viewers ask for less of it' : '') };
      U.lanes(ctx, H, [lane], (c) => {
        const tw = 88, th = 62, X = (k) => 18 + (k % 4) * 96, Y = (k) => 46 + Math.floor(k / 4) * 72;
        for (let k = 0; k < 12; k++) clip(c, X(k), Y(k), tw, th, looks(way, k), S.t);
        // compare clip after clip with the first
        const step = Math.floor(S.t / 0.9) % 11 + 1, u = (S.t / 0.9) % 1, same = !pass;
        const box = (k, col) => { c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(X(k) - 1.5, Y(k) - 1.5, tw + 3, th + 3); c.lineWidth = 1; };
        const col = same ? C.bad : C.good; box(0, C.ink); box(step, u > 0.35 ? col : C.ink);
        for (let k = 1; k <= (u > 0.35 ? step : step - 1); k++) { U.shape(c, X(k) + tw - 20, Y(k) + 4, 16, 14, C.bg); U.text(c, same ? '=' : '+', X(k) + tw - 12, Y(k) + 16, col, 13, 'center'); }
        // meter
        const alike = same ? 1 : 0, n = u > 0.35 ? step : step - 1;
        U.text(c, 'feels like the first clip', 18, 284, C.mute, 12); U.text(c, `${Math.round(n * alike)} of ${n}`, 394, 284, col, 12.5, 'right');
        for (let k = 0; k < 11; k++) { c.fillStyle = k < Math.round(n * alike) ? C.bad : k < n ? C.good : C.grid; c.fillRect(18 + k * 34.3, 292, 31, 10); }
        [['ad money', pass], ['recommended', pass]].forEach(([name, on], k) => { const x = 18 + k * 190; U.circle(c, x + 7, 336, 6, on ? C.good : C.bad); if (!on) { c.fillStyle = C.bg; c.fillRect(x + 3, 335, 8, 2); } U.text(c, `${name}: ${on ? 'yes' : k ? 'less' : 'no'}`, x + 22, 341, C.ink, 13); });
        // the clip on a phone, and three people
        const fx = 446, fy = 52, fw = 156, fh = 196, shown = Math.floor(S.t / 2.5) % 12;
        phone(c, fx, fy, fw, fh); clip(c, fx, fy, fw, fh, { ...looks(way, shown), zoom: 0.62 }, S.t);
        if (ai) U.tag(c, fx + fw / 2, fy + 20, 'label: made with AI', C.yellow);
        [['anyone', C.blue], ['"less AI"', C.violet], ['a new viewer', C.yellow]].forEach(([name, shirt], k) => {
          const x = 456 + k * 68; c.globalAlpha = reach[k] ? 1 : 0.28; person(c, x, 336 - (reach[k] ? Math.abs(Math.sin(S.t * 2.4 + k)) * 4 : 0), 46, shirt, { hair: ['#3b2a2a', '#8a4b2a', '#1d1d22'][k], skin: ['#d9a47c', '#8f5f43', '#f0c8a4'][k] }); c.globalAlpha = 1;
          if (!reach[k]) { c.strokeStyle = C.bad; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 14, 296); c.lineTo(x + 14, 330); c.stroke(); c.lineWidth = 1; }
          U.text(c, name, x, 356, reach[k] ? C.ink : C.mute, 11, 'center');
        });
      });
    },
  });
})();
