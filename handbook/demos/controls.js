// Controls demo: one action with three ways to press.
(() => {
  const { define, U } = window.Demo; const { C } = U;

  function keycap(ctx, x, y, label, down, color = C.yellow) {
    ctx.font = U.font(16, 700);
    const w = Math.max(44, ctx.measureText(label).width + 26), dy = down ? 5 : 0;
    U.shape(ctx, x - w / 2, y + 6, w, 38, C.line);
    U.shape(ctx, x - w / 2, y + dy, w, 38, down ? color : C.ink);
    ctx.fillStyle = C.bg; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(label, x, y + dy + 25);
  }
  // a gate of bars, lifted by `open` (0..1)
  function gate(ctx, x, floor, w, h, open, color) {
    U.shape(ctx, x - 8, floor - h - 14, w + 16, 14, C.bg2, C.line);
    U.shape(ctx, x - 8, floor - h, 8, h, C.bg2, C.line); U.shape(ctx, x + w, floor - h, 8, h, C.bg2, C.line);
    const tall = h * (1 - open * 0.92);
    ctx.fillStyle = color;
    for (let k = 0; k < 5; k++) ctx.fillRect(x + 3 + (k * (w - 10)) / 4, floor - h, 4, tall);
    for (let y = floor - h + tall - 8; y > floor - h; y -= 26) ctx.fillRect(x, y, w, 4);
  }

  // ---------- Controls people can change ----------
  const KEYS = { E: 'KeyE', F: 'KeyF', J: 'KeyJ', Enter: 'Enter' };
  const MODES = { 'tap fast': 'tap', 'hold it down': 'hold', 'press once (toggle)': 'toggle' };
  // Numbers of this demo, not of any published rule: how the gate reacts and how the pretend player presses.
  const GATE = { perTap: 0.075, lift: 0.4, fall: 0.25, giveUp: 9, pause: 2.2, press: 0.09, rest: 1.4, history: 6 };
  const fresh = () => ({ open: 0, on: false, presses: 0, held: 0, clock: 0, done: null, wait: 0 });
  define('remappable-controls', {
    h: 330, fidelity: 'model', modelNote: 'The gate speeds and the pretend player are chosen for this demo. The presses and the seconds held are counted live.',
    tip: 'Press the key on screen yourself, or hold the pointer down',
    hint: 'A pretend player opens the gate with the hands you give them. Slow the tapping or shorten the hold, then find the way of pressing that still works. Change the key and the prompt follows.',
    params: [
      { k: 'mode', label: 'Way of pressing', type: 'select', options: Object.keys(MODES), v: 'tap fast' },
      { k: 'key', label: 'Open is on', type: 'select', options: Object.keys(KEYS), v: 'E' },
      { k: 'taps', label: 'Fastest tapping', min: 1, max: 8, step: 0.5, v: 2.5, unit: ' per second' },
      { k: 'hold', label: 'Longest hold', min: 0.5, max: 5, step: 0.5, v: 1.5, unit: ' s' },
    ],
    init: () => ({ t: 0, down: false, manual: -9, hand: 0, log: [], mode: null, ...fresh() }),
    update(S, dt, P, I) {
      S.t += dt;
      const mode = MODES[P.mode];
      if (S.mode !== P.mode) Object.assign(S, fresh(), { mode: P.mode, hand: 0, log: [] });
      const mine = I.keys.has(KEYS[P.key]) || I.pressed.has(KEYS[P.key]) || (I.mouse.down && I.mouse.inside);
      if (mine) { if (S.t - S.manual > 4) Object.assign(S, fresh()); S.manual = S.t; }
      // the pretend player: taps at their own speed, or holds for as long as the hand lasts and then rests
      S.hand += dt;
      let down = mine;
      if (S.t - S.manual > 4) {
        const ready = S.clock > 0.5 && !S.done;
        if (!ready) S.hand = 0;
        if (mode === 'tap') down = ready && S.hand % (1 / P.taps) < Math.min(GATE.press, 0.5 / P.taps);
        else if (mode === 'hold') down = ready && S.hand % (P.hold + GATE.rest) < P.hold;
        else down = ready && (S.presses === 0 || (S.down && S.hand < GATE.press));
      }
      const edge = down && !S.down;
      if (edge && mode === 'toggle') S.hand = 0;
      if (edge) S.log.push({ from: S.t, to: S.t });
      if (down && S.log.length) S.log[S.log.length - 1].to = S.t;
      while (S.log.length && S.log[0].to < S.t - GATE.history) S.log.shift();
      S.down = down;
      if (S.done) { S.wait += dt; if (S.wait > GATE.pause) Object.assign(S, fresh()); return; }
      S.clock += dt;
      if (edge) { S.presses++; S.on = !S.on; }
      if (down) S.held += dt;
      // the action asks "is it active", and each way of pressing answers in its own way
      if (mode === 'tap') S.open += (edge ? GATE.perTap : 0) - GATE.fall * dt;
      else S.open += ((mode === 'hold' ? down : S.on) ? GATE.lift : -GATE.fall) * dt;
      S.open = U.clamp(S.open, 0, 1);
      if (S.open >= 1) S.done = 'open'; else if (S.clock > GATE.giveUp) S.done = 'stuck';
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const mode = MODES[P.mode], rate = Math.round((S.presses * 60) / Math.max(1, S.clock)), open = S.done === 'open', stuck = S.done === 'stuck';
      const lane = {
        label: open ? 'the gate is open' : stuck ? 'the player gives up' : `open the gate: ${P.mode}`, good: open ? true : stuck ? false : null,
        verdict: `${rate} presses a minute, held for ${S.held.toFixed(1)} s`,
        caption: mode === 'tap' ? 'the gate falls between taps, so a slow hand never gets there, whatever key it uses'
          : mode === 'hold' ? 'few presses instead of many, but the hand has to stay down for the whole lift' : 'one short press starts it and a second one would stop it: neither speed nor strength is tested',
      };
      U.lanes(ctx, H, [lane], (c, w, h) => {
        const floor = 236;
        U.world(c, 0, 0, w, h, { theme: 'castle', line: floor });
        U.platform(c, -4, floor, w + 8, 100);
        const walk = open ? Math.min(1, S.wait / 1.6) : 0;
        gate(c, 400, floor, 92, 150, S.open, stuck ? C.bad : open ? C.good : C.mute);
        U.hero(c, 330 + walk * 230, floor, { h: 54, color: C.accent, face: 1, run: walk && walk < 1 ? S.t * 12 : undefined });
        keycap(c, 150, 92, P.key, S.down);
        U.tag(c, 150, 162, { tap: 'tap, tap, tap', hold: 'hold', toggle: 'press once' }[mode], C.ink);
        // the last seconds of the key: every block is one press, as wide as the time it was held
        const x = 24, y = 284, wide = w - 48, X = (t) => x + wide - ((S.t - t) / GATE.history) * wide;
        U.shape(c, x, y, wide, 22, C.bg, C.line);
        c.fillStyle = C.yellow;
        for (const p of S.log) { const a = Math.max(x + 1, X(p.from)); c.fillRect(a, y + 4, Math.max(3, Math.min(x + wide - 1, X(p.to)) - a), 14); }
        U.tag(c, x, y - 14, `key down, last ${GATE.history} seconds`, C.mute, 'left');
      });
    },
  });
})();
