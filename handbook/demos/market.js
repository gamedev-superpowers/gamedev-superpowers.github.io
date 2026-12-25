// Marketing and launch demos: the first ten seconds of a store page
(() => {
  const { define, U } = window.Demo; const { C } = U;

  // What each picture shows. Only play tells a visitor what they will be doing.
  const SHOTS = {
    'landscapes first': ['view', 'view', 'title', 'play'],
    'one of each': ['view', 'play', 'title', 'play'],
    'play first': ['play', 'play', 'play', 'view'],
  };
  const TRAILERS = {
    'studio logo, then story': [['title', 2.5], ['view', 3.5]],
    'story, then play': [['view', 3], ['play', 3]],
    'straight into play': [['play', 6]],
  };
  const HOVER = 4, TOTAL = 10; // our model: four seconds over the small picture, then six on the page
  function plan(P) {
    const parts = SHOTS[P.shots].map((kind, k) => ({ kind, from: (k * HOVER) / 4, to: ((k + 1) * HOVER) / 4, where: 'hover' }));
    let at = HOVER;
    for (const [kind, time] of TRAILERS[P.trailer]) { parts.push({ kind, from: at, to: at + time, where: 'page' }); at += time; }
    return parts;
  }
  const COLOR = { play: C.good, view: C.blue, title: C.violet };
  function picture(ctx, kind, x, y, w, h, t, seed) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    const floor = h * 0.8, k = h / 150;
    if (kind === 'title') {
      U.shape(ctx, 0, 0, w, h, C.bg2); ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = U.font(20 * k, 700); ctx.fillText('A STUDIO', w / 2, h / 2 - 5 * k); ctx.fillStyle = C.mute; ctx.font = U.font(11 * k, 500); ctx.fillText('presents', w / 2, h / 2 + 16 * k);
    } else {
      U.world(ctx, 0, 0, w, h, { theme: seed % 2 ? 'dusk' : 'desert', line: floor });
      U.platform(ctx, -4, floor, w + 8, h - floor + 4);
      if (kind === 'play') {
        const run = (t * 0.45) % 1, px = w * (0.12 + run * 0.62), jump = Math.max(0, Math.sin((run - 0.3) * Math.PI * 2.6)) * 34 * k * (run > 0.3 && run < 0.7 ? 1 : 0);
        U.prop(ctx, 'spikes', w * 0.5, floor, 18 * k);
        if (run < 0.62) U.prop(ctx, 'coin', w * 0.66, floor - 16 * k, 18 * k);
        U.hero(ctx, px, floor - jump, { h: 40 * k, color: C.info, face: 1, run: jump ? null : t * 9, air: jump > 0 });
        for (let heart = 0; heart < 3; heart++) { ctx.fillStyle = C.accent; ctx.fillRect((8 + heart * 14) * k, 8 * k, 10 * k, 8 * k); }
        U.text(ctx, `${run < 0.62 ? 12 : 13}`, w - 8 * k, 17 * k, C.yellow, 12 * k, 'right');
      }
    }
    ctx.restore();
  }

  define('store-page-and-wishlists', {
    h: 350, fidelity: 'model', modelNote: 'The ten seconds and the order of events are a simple model of a visit: four screenshots while pointing at the small picture, then the first trailer. Real visitors differ, and many skip the trailer.',
    hint: 'A visitor gives your page ten seconds. Choose what they see first, and the bar shows how much of that time is spent on the game being played.',
    params: [
      { k: 'shots', label: 'First four screenshots', type: 'select', options: Object.keys(SHOTS), v: 'landscapes first' },
      { k: 'trailer', label: 'Trailer opens with', type: 'select', options: Object.keys(TRAILERS), v: 'studio logo, then story' },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % (TOTAL + 1.5); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const parts = plan(P), t = Math.min(S.t, TOTAL - 0.01), now = parts.find((p) => t >= p.from && t < p.to), at = parts.indexOf(now);
      const play = parts.filter((p) => p.kind === 'play'), seconds = play.reduce((a, p) => a + p.to - p.from, 0), first = play.length ? play[0].from : null;
      const lane = {
        label: now.where === 'hover' ? 'pointing at the small picture' : 'on the store page', good: seconds >= TOTAL / 2 && first === 0,
        verdict: `play is on screen for ${seconds} of ${TOTAL} s`,
        caption: first === 0 && seconds >= TOTAL / 2 ? 'from the first picture the visitor knows what they would be doing'
          : first == null || first > 2 ? `the first look at the game being played comes after ${first ?? TOTAL} seconds, and many visitors have moved on by then` : 'the play is there, but something else keeps getting in front of it',
      };
      U.lanes(ctx, H, [lane], (c, w) => {
        const hover = now.where === 'hover', pw = hover ? 252 : 336, ph = pw * 0.5625, px = hover ? 330 : 24, py = 50;
        if (hover) {
          for (let k = 0; k < 6; k++) { const x = 24 + (k % 2) * 146, y = 50 + Math.floor(k / 2) * 66, on = k === 2; U.shape(c, x, y, 134, 54, on ? C.info : C.bg2, on ? C.ink : C.line); if (on) U.text(c, 'your game', x + 67, y + 32, C.bg, 13, 'center'); }
          for (let k = 0; k < 4; k++) { c.fillStyle = k === at ? C.ink : C.line; c.fillRect(px + k * 20, py + ph + 10, 14, 4); }
        } else {
          SHOTS[P.shots].forEach((kind, k) => picture(c, kind, 380 + (k % 2) * 120, 50 + Math.floor(k / 2) * 72, 112, 63, 1.1, k));
          U.shape(c, 380, 200, 232, 26, C.good); U.text(c, 'Add to your wishlist', 496, 218, C.bg, 12, 'center');
        }
        U.shape(c, px - 3, py - 3, pw + 6, ph + 6, C.bg, C.line);
        picture(c, now.kind, px, py, pw, ph, t - now.from, at);
        const x = 24, y = 282, wide = w - 48, X = (s) => x + (s / TOTAL) * wide;
        parts.forEach((p) => { c.fillStyle = COLOR[p.kind] + (p === now ? 'ff' : '88'); c.fillRect(X(p.from) + 1, y, X(p.to) - X(p.from) - 2, 16); });
        c.fillStyle = C.ink; c.fillRect(X(t) - 1, y - 6, 2, 28);
        U.text(c, '0 s', x, y + 36, C.mute, 11); U.text(c, `${TOTAL} s`, x + wide, y + 36, C.mute, 11, 'right');
        [['play', 'play'], ['view', 'scenery'], ['title', 'logo']].forEach(([kind, name], k) => { c.fillStyle = COLOR[kind]; c.fillRect(232 + k * 78, y + 28, 9, 9); U.text(c, name, 246 + k * 78, y + 36, C.mute, 11); });
      });
    },
  });
})();
