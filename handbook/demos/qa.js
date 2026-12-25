// QA demos: a pile of bugs against a ship date, and a player who is stuck while you watch.
// ---------- Bug reports and triage ----------
(() => {
  const { define, U } = window.Demo; const { C } = U;
  // Classes A to D follow Josh Green's scale. The bugs, their days and their share of players are made up for this demo.
  const BUGS = [
    { name: 'typo on a sign', cls: 'D', days: 0.5, met: 0.9 },
    { name: 'hat clips the hood', cls: 'C', days: 1, met: 0.6 },
    { name: 'idea: bluer water', cls: 'D', days: 2, met: 1 },
    { name: 'no boss music', cls: 'B', days: 1, met: 0.7 },
    { name: 'enemy walks into wall', cls: 'C', days: 1.5, met: 0.3 },
    { name: 'crash while saving', cls: 'A', days: 2, met: 0.2 },
    { name: 'menu opens slowly', cls: 'B', days: 1, met: 1 },
    { name: 'quest door jams', cls: 'A', days: 1.5, met: 0.05 },
  ];
  const TINT = { A: C.accent, B: C.yellow, C: C.blue, D: C.mute };
  const SHIP = 6, SEARCH = 1, SPAN = 19; // days: until release, lost per report without steps, shown on the axis
  const ORDER = {
    'as they arrived': () => 0,
    'quickest first': (a, b) => a.days - b.days,
    'worst first': (a, b) => a.cls.localeCompare(b.cls) || b.met - a.met,
  };
  const TOP = 62, ROW = 27, X0 = 262, WIDE = 356;
  const X = (day) => X0 + (day / SPAN) * WIDE;
  function plan(P, front) {
    const rest = BUGS.filter((b) => !front.includes(b)).sort(ORDER[P.order]);
    let day = 0;
    return [...front, ...rest].map((bug) => {
      const from = day, work = from + (P.steps ? 0 : SEARCH);
      day = work + bug.days;
      return { bug, from, work, to: day, fixed: day <= SHIP };
    });
  }
  define('bug-reports-and-triage', {
    h: 320, tip: 'Click a bug to move it to the top', fidelity: 'model',
    modelNote: 'The bugs, the days each fix takes, the share of players and the extra day for a report without steps are made up. The classes A to D are a scale used in game testing.',
    hint: 'One developer works down the list until the game ships. Change the order, then give every report steps to reproduce. You can also click a bug to do it first.',
    params: [
      { k: 'order', label: 'Fix them', type: 'select', options: Object.keys(ORDER), v: 'as they arrived' },
      { k: 'steps', label: 'Reports have steps to reproduce', type: 'bool', v: false },
    ],
    init: () => ({ t: 0, front: [], order: null }),
    update(S, dt, P, I) {
      S.t += dt;
      if (S.order !== P.order) { S.order = P.order; S.front = []; S.t = 0; }
      if (!I.mouse.clicked) return;
      const row = plan(P, S.front)[Math.floor((I.mouse.y - TOP) / ROW)];
      if (row) { S.front = [row.bug, ...S.front.filter((b) => b !== row.bug)]; S.t = 0; }
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const rows = plan(P, S.front), now = Math.min(SHIP, (S.t % 7) * 1.6);
      const left = (cls) => rows.filter((r) => !r.fixed && r.bug.cls === cls).length, a = left('A'), b = left('B'), done = rows.filter((r) => r.fixed).length;
      const lane = {
        label: `${done} of ${rows.length} fixed before release`, good: !a && !b, verdict: a ? `${a} class A ${a > 1 ? 'bugs ship' : 'bug ships'}` : b ? `${b} class B ${b > 1 ? 'bugs ship' : 'bug ships'}` : 'only small bugs ship',
        caption: a ? 'players will meet a crash or a dead end, while the time went to things that matter less'
          : b ? (P.steps ? 'nothing stops the game, but something that spoils it ships' : 'nothing stops the game, but time spent finding bugs again was time not spent fixing them') : 'some bugs still ship, and you chose which ones',
      };
      U.lanes(ctx, H, [lane], (c) => {
        U.text(c, 'who meets it', 190, 50, C.mute, 10); U.text(c, 'release', X(SHIP), 50, C.ink, 11, 'center');
        rows.forEach((r, k) => {
          const y = TOP + k * ROW, tint = TINT[r.bug.cls];
          U.text(c, r.bug.cls, 16, y + 16, tint, 13); U.text(c, r.bug.name, 36, y + 16, r.fixed ? C.mute : C.ink, 12);
          U.bar(c, 190, y + 9, 52, 5, r.bug.met, C.mute);
          c.fillStyle = C.grid; c.fillRect(X(r.from), y + 4, X(r.to) - X(r.from) - 1, 16);
          const upTo = Math.min(now, r.to);
          if (upTo > r.from) {
            c.fillStyle = C.line; c.fillRect(X(r.from), y + 4, X(Math.min(upTo, r.work)) - X(r.from), 16);
            if (upTo > r.work) { c.fillStyle = tint; c.fillRect(X(r.work), y + 4, X(upTo) - X(r.work) - 1, 16); }
          }
          if (r.fixed && now >= r.to) {
            const at = X(r.to) + 6, end = X(SHIP), crosses = at + 34 > end; // keep the word clear of the release line
            U.text(c, 'fixed', crosses ? end + 8 : at, y + 16, C.good, 11);
          }
        });
        c.fillStyle = C.ink; c.fillRect(Math.round(X(SHIP)), 56, 2, ROW * rows.length + 10);
        if (!P.steps) { c.fillStyle = C.line; c.fillRect(X0 + 232, 38, 10, 10); U.text(c, 'finding it again', X0 + 248, 48, C.mute, 11); }
      });
    },
  });
})();

// ---------- Running a playtest ----------
(() => {
  const { define, U } = window.Demo; const { C } = U;
  // The room, the walking and the two sight ranges are made up. Every time on the graph is measured from the simulated player.
  const LEVER = 74, DOOR = 566, FLOOR = 196, WALK = 150, SPEED = 4, PLAYERS = 5;
  const GUESS = 10, HINT_AT = 6, MOST = 60; // seconds
  const SIGHT = { 'in the dark': 24, 'under a light': 340 };
  const newPlayer = (k) => ({ rng: U.rng(41 + k * 97), x: 300, goal: DOOR - 30, wait: 0, stuck: null, saw: false, helped: false, out: false, face: 1, step: 0 });
  function tick(p, dt, P) {
    if (p.stuck != null && !p.out) p.stuck += dt;
    if (p.wait > 0) { p.wait -= dt; return; }
    const gap = p.goal - p.x, move = Math.min(Math.abs(gap), WALK * dt);
    p.face = Math.sign(gap) || p.face; p.x += p.face * move; p.step += move;
    if (p.stuck != null && !p.saw) {
      if (Math.abs(p.x - LEVER) < SIGHT[P.lever]) p.saw = true;
      else if (P.you === 'give a hint' && p.stuck > HINT_AT) p.saw = p.helped = true;
      if (p.saw) { p.goal = LEVER; return; }
    }
    if (Math.abs(p.goal - p.x) > 0.5) return;
    if (p.stuck == null) p.stuck = 0; // the door does not open
    if (p.saw) { p.out = true; p.goal = DOOR + 60; } else { p.goal = 44 + p.rng() * (DOOR - 74); p.wait = 0.7; }
  }
  define('running-a-playtest', {
    h: 330, fidelity: 'model',
    modelNote: 'The players are simple simulated walkers and the room is made up. The point is what your hint does to the measurement, not the exact times.',
    hint: 'The guess: players find the lever within 10 seconds. Watch in silence first. Then give hints and see what your notes say. Then light the lever and test again.',
    params: [
      { k: 'you', label: 'When a player is stuck, you', type: 'select', options: ['stay silent', 'give a hint'], v: 'stay silent' },
      { k: 'lever', label: 'The lever is', type: 'select', options: Object.keys(SIGHT), v: 'in the dark' },
    ],
    init: () => ({ key: '', notes: [], player: newPlayer(0), rest: 0 }),
    update(S, dt, P) {
      const key = P.you + P.lever;
      if (S.key !== key) Object.assign(S, { key, notes: [], player: newPlayer(0), rest: 0 });
      if (S.notes.length === PLAYERS) { S.rest += dt; if (S.rest > 4) S.key = ''; return; }
      for (let k = 0; k < SPEED; k++) tick(S.player, dt, P);
      const p = S.player;
      if ((p.out && p.x > DOOR + 40) || p.stuck > MOST) {
        S.notes.push({ time: p.stuck, helped: p.helped });
        if (S.notes.length < PLAYERS) S.player = newPlayer(S.notes.length);
      }
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const p = S.player, seen = S.notes.length, slow = S.notes.filter((n) => n.time > GUESS).length, helped = S.notes.filter((n) => n.helped).length;
      const lane = {
        label: seen < PLAYERS ? `player ${seen + 1} of ${PLAYERS}` : 'five players done', good: !seen ? null : !slow && !helped,
        verdict: !seen ? 'no notes yet' : helped ? `${helped} of ${seen} needed you` : slow ? `${slow} of ${seen} took too long` : `the guess held for ${seen} of ${seen}`,
        caption: P.you === 'give a hint' && P.lever === 'in the dark' ? 'the times look better, but they measure your hint: nobody will be there to give it at home'
          : P.lever === 'in the dark' ? 'silence is uncomfortable, and it shows you exactly where the level fails' : 'the change was a new guess, and new players checked it with no help',
      };
      U.lanes(ctx, H, [lane], (c, w) => {
        c.save(); c.beginPath(); c.rect(0, 28, w, FLOOR + 6); c.clip();
        U.world(c, 0, 0, w, FLOOR + 34, { theme: 'castle', line: FLOOR });
        U.platform(c, -4, FLOOR, w + 8, 40);
        const lit = P.lever === 'under a light', on = p.out;
        if (lit) { c.fillStyle = C.yellow + '38'; c.beginPath(); c.moveTo(LEVER - 8, 28); c.lineTo(LEVER + 8, 28); c.lineTo(LEVER + 46, FLOOR); c.lineTo(LEVER - 46, FLOOR); c.fill(); }
        c.fillStyle = c.strokeStyle = lit ? C.yellow : C.mute; c.lineWidth = 4;
        c.fillRect(LEVER - 7, FLOOR - 40, 14, 14); c.beginPath(); c.moveTo(LEVER, FLOOR - 33); c.lineTo(LEVER + (on ? 12 : -12), FLOOR - 52); c.stroke(); c.lineWidth = 1;
        U.shape(c, DOOR, FLOOR - 84, 34, on ? 14 : 84, on ? C.good : C.accent, C.bg);
        if (p.x < DOOR + 30) U.hero(c, p.x, FLOOR, { h: 46, color: C.info, face: p.face, run: p.wait > 0 ? 0 : p.step / 9 });
        if (p.stuck != null && !p.saw) U.text(c, '?', p.x, FLOOR - 58, C.ink, 20, 'center');
        if (p.helped && !p.out) U.tag(c, U.clamp(p.x, 90, 540), FLOOR - 66, 'you: "try the lever"', C.yellow);
        c.restore();
        const gx = 118, gw = 490, y0 = 246, scale = (s) => gx + (Math.min(s, MOST) / MOST) * gw;
        U.text(c, 'time stuck', 16, y0 + 6, C.mute, 11);
        for (let k = 0; k < PLAYERS; k++) {
          const y = y0 + k * 13, note = S.notes[k] || (k === seen ? { time: p.stuck || 0, helped: p.helped } : null);
          c.fillStyle = C.grid; c.fillRect(gx, y, gw, 8);
          if (note) { c.fillStyle = note.helped ? C.yellow : note.time > GUESS ? C.bad : C.good; c.fillRect(gx, y, scale(note.time) - gx, 8); }
        }
        c.fillStyle = C.ink; c.fillRect(scale(GUESS), y0 - 5, 2, PLAYERS * 13 + 6);
        U.text(c, `${GUESS} s`, scale(GUESS) + 8, y0 - 3, C.ink, 11);
      });
    },
  });
})();
