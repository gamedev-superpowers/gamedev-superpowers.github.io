// Release demos: what an early access page sells against what has shipped, and one scene read by three rating boards.
(() => {
  const { define, U } = window.Demo; const { C } = U;

  // ---------- Early access ----------
  const PLAN = [2, 4, 6, 8, 10, 12]; // the month each update was planned for: an example schedule
  const MONTHS = 18, SPEED = 1.8, HOLD = 3; // months on the timeline, months a second, months of pause at the end
  const SELLS = ['features with dates', 'plans without dates', 'what works today'];
  define('early-access', {
    h: 320, fidelity: 'model', modelNote: 'The six planned updates and their months are an example. What was promised, shipped and late is counted from your settings.',
    hint: 'Six updates are planned. Make each one take longer, or let the money run out, and watch what a buyer was told. Then change what the store page sells.',
    params: [
      { k: 'sells', label: 'The store page sells', type: 'select', options: SELLS, v: SELLS[0] },
      { k: 'slip', label: 'Work takes longer by', min: 0, max: 100, step: 10, v: 40, unit: '%' },
      { k: 'stop', label: 'Money runs out in month', min: 3, max: MONTHS, step: 1, v: MONTHS },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt * SPEED) % (MONTHS + HOLD); },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const now = Math.min(S.t, MONTHS), dated = P.sells === SELLS[0], today = P.sells === SELLS[2], broke = P.stop < MONTHS && now >= P.stop;
      const work = PLAN.map((planned) => { const ready = planned * (1 + P.slip / 100); return { planned, ready, never: P.stop < MONTHS && ready > P.stop, done: ready <= now && !(P.stop < MONTHS && ready > P.stop) }; });
      const shipped = work.filter((u) => u.done).length, waiting = PLAN.length - shipped, late = work.filter((u) => !u.done && u.planned <= now).length;
      const bad = dated ? late > 0 || (broke && waiting > 0) : !today && broke && waiting > 0;
      const lane = {
        label: `month ${Math.floor(now)}: ${shipped} of ${PLAN.length} updates shipped`, good: !bad,
        verdict: today ? 'nothing sold that is not there' : broke && waiting ? `${waiting} sold and never coming` : dated && late ? `${late} promised and late` : waiting ? `${waiting} sold as plans` : 'every plan arrived',
        caption: today ? 'a buyer pays for the game that exists, so a delay or a stop takes nothing away from them'
          : broke && waiting ? 'the work stopped, and people had already paid for the rest'
            : dated ? (late ? 'every date on the page becomes a debt on the day it passes' : 'on time so far, and every date still has to come true') : 'nobody can call it late, but a buyer still pays partly for things that do not exist',
      };
      U.lanes(ctx, H, [lane], (c, w, h) => {
        const x0 = 40, wide = 452, X = (m) => x0 + (m / MONTHS) * wide, page = 142, game = 262, later = 524;
        U.world(c, 0, 0, w, h, { theme: 'dusk', line: game });
        U.platform(c, 20, page, w - 40, 10); U.platform(c, -4, game, w + 8, 60);
        U.tag(c, 24, 54, 'on the store page', C.ink, 'left'); U.tag(c, 24, 178, 'in the game', C.ink, 'left');
        if (!dated && !today) U.tag(c, later + 40, 54, 'some day', C.mute);
        let queue = 0;
        work.forEach((u) => {
          if (dated) {
            const over = !u.done && u.planned <= now, end = Math.min(now, u.done ? u.ready : now);
            if (end > u.planned) { c.fillStyle = C.bad; c.fillRect(X(u.planned), page + 3, X(end) - X(u.planned), 4); }
            U.prop(c, 'flag', X(u.planned), page, 46, { color: over ? C.bad : u.done ? C.good : C.yellow });
          } else if (u.done) U.prop(c, 'flag', X(u.ready), page, 46, { color: C.good });
          else if (!today) { U.prop(c, 'flag', later + (queue % 6) * 16, page, 46, { color: C.yellow }); queue += 1; }
          if (u.done) U.prop(c, 'chest', X(u.ready), game, 30);
        });
        c.fillStyle = C.ink; c.globalAlpha = 0.5; c.fillRect(Math.round(X(now)), 66, 1, game - 66); c.globalAlpha = 1;
        U.hero(c, X(Math.min(now, P.stop)), game, { h: 44, color: C.accent, face: 1 });
      });
    },
  });

  // ---------- Age ratings ----------
  // Lowest published label whose text covers each kind of content. No `age` means the text names it without an age.
  // PEGI: "What do the labels mean?". ESRB: "Ratings Guide". CERO: the list of expressions it reviews.
  const FIGHTS = ['none', 'cartoon slapstick', 'fantasy fight', 'fantasy fight, some blood', 'looks like real life'];
  const ESRB = ['Everyone', 'Everyone 10+', 'Teen', 'Mature 17+'];
  const RULES = {
    [FIGHTS[1]]: { pegi: 3, esrb: 0 },
    [FIGHTS[2]]: { pegi: 7, esrb: 1, cero: 'wounding' },
    [FIGHTS[3]]: { pegi: 12, esrb: 2, cero: 'blood' },
    [FIGHTS[4]]: { pegi: 16, esrb: 3, cero: 'wounding' },
    beer: { pegi: 16, note: 'alcohol' },
    casino: { pegi: 18, esrb: 2 },
    random: { pegi: 16, note: 'random items' },
  };
  const NAMES = { beer: 'beer', casino: 'casino game', random: 'paid random chest' };
  // the strictest rule wins, as it does when a board reads the whole game
  const strictest = (on, board) => on.reduce((top, k) => ((RULES[k][board] ?? -1) > (top ? RULES[top][board] : -1) ? k : top), null);
  define('age-ratings', {
    h: 320, fidelity: 'model', modelNote: 'It reads the public label texts of PEGI and ESRB and the public list of CERO. Which text a scene matches is our reading. A real rating comes from a questionnaire or from raters who see the whole game.',
    hint: 'One harmless scene, read by three rating boards. Add one thing at a time and see who cares. Try the beer alone, then the casino game alone.',
    params: [
      { k: 'fight', label: 'Fighting', type: 'select', options: FIGHTS, v: FIGHTS[2] },
      { k: 'beer', label: 'The hero drinks a beer', type: 'bool', v: true },
      { k: 'casino', label: 'A casino game', type: 'bool', v: false },
      { k: 'random', label: 'A paid chest with random items', type: 'bool', v: false },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t += dt; },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const on = [P.fight !== FIGHTS[0] && P.fight, ...Object.keys(NAMES).filter((k) => P[k])].filter(Boolean);
      const why = (k) => (k ? NAMES[k] || 'the fighting' : 'nothing');
      const pegi = strictest(on, 'pegi'), esrb = strictest(on, 'esrb'), notes = on.map((k) => RULES[k].note).filter(Boolean), listed = [...new Set(on.map((k) => RULES[k].cero).filter(Boolean))];
      const boards = [
        { label: 'Europe: PEGI', plate: String(pegi ? RULES[pegi].pegi : 3), verdict: pegi ? `because of ${why(pegi)}` : 'nothing to rate up', caption: 'PEGI prints an age beside each kind of content, so one item can set the age of the whole game' },
        { label: 'North America: ESRB', plate: ESRB[esrb ? RULES[esrb].esrb : 0], verdict: notes.length ? `also printed: ${notes.join(', ')}` : esrb ? `because of ${why(esrb)}` : 'nothing to rate up', caption: 'ESRB prints some content as a note on the label, and its text ties no age to it' },
        { label: 'Japan: CERO', plate: listed.length ? 'reviewed' : 'not listed', verdict: listed.length ? `on its list: ${listed.join(', ')}` : 'nothing here is on its list', caption: 'CERO publishes what it reviews, and its raters decide the age' },
      ];
      U.pair(ctx, H, boards, (c, w, top, base, i) => {
        const line = 238;
        U.world(c, 0, 0, w, H, { theme: 'castle', line });
        U.platform(c, -4, line, w + 8, 60);
        const { plate } = boards[i], size = plate.length < 3 ? 40 : 20;
        c.font = U.font(size, 700);
        const pw = Math.max(64, c.measureText(plate).width + 28);
        U.shape(c, w / 2 - pw / 2, top + 16, pw, 58, C.bg, C.line);
        c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(plate, w / 2, top + 46);
        const fights = P.fight !== FIGHTS[0], lunge = fights ? Math.max(0, Math.sin(S.t * 5)) * 10 : 0;
        U.hero(c, 34 + lunge, line, { h: 46, color: C.accent, face: 1 });
        if (P.beer) U.prop(c, 'flask', 58 + lunge, line - 14, 22, { color: C.yellow });
        U.hero(c, 92, line, { h: 46, kind: 'brute', color: C.info, face: -1, hurt: lunge > 8 });
        if (P.random) U.prop(c, 'chest', 136, line, 32);
        if (P.casino) {
          U.shape(c, 164, line - 46, 40, 46, C.bg2, C.yellow);
          [C.accent, C.yellow, C.good].forEach((color, k) => U.circle(c, 173 + k * 11, line - 28 + Math.sin(S.t * 9 + k * 2) * 3, 4, color));
        }
      });
    },
  });
})();
