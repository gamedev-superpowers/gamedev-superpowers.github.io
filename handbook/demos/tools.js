// Tools are easiest to feel when an edit or a missed shot has a visible cost.
(() => {
  const { U, define } = window.Demo;
  const { C } = U;

  // Two sprite sheets each depend on three source textures. A change to the
  // importer invalidates every source key, then both sheet keys transitively.
  const art = ['sword', 'shield', 'key', 'heart', 'flask', 'coin'];
  function keys(version, changed) {
    const textures = art.map((name, j) => [name, version, j === changed ? 2 : 1].join('/'));
    return [...textures, textures.slice(0, 3).join('|'), textures.slice(3).join('|')];
  }
  function edit(P, changed) {
    const original = keys(1, -1), next = keys(P.edit === 'Importer update' && changed === -1 ? 2 : 1, changed);
    const all = original.map((_, i) => i);
    return { t: 0, changed, jobs: [all, all.filter(i => original[i] !== next[i])] };
  }
  function icon(ctx, index, x, y, size) {
    if (index < 6) { U.prop(ctx, art[index], x, y + size / 2, art[index] === 'key' ? size * 0.62 : size); return; }
    U.shape(ctx, x - 19, y - 18, 38, 36, C.bg, C.mute);
    for (let k = 0; k < 3; k++) icon(ctx, (index - 6) * 3 + k, x - 8 + k % 2 * 16, y - 8 + Math.floor(k / 2) * 16, 12);
  }
  define('asset-pipeline', {
    h: 344, fidelity: 'model',
    modelNote: 'Models content-addressed cache invalidation across six textures and two sprite sheets using synthetic bake durations rather than running real asset compilers.',
    tip: 'Click an item in the tray to edit that texture',
    hint: 'Each sprite belongs to one of the two sheets on the right. The belt carries only the jobs that need cooking. Try saving unchanged bytes or changing the importer.',
    params: [{ k: 'edit', label: 'Change', type: 'select', options: ['One texture', 'Identical save', 'Importer update'], v: 'One texture', reset: true },
      { k: 'cost', label: 'Bake time per job', min: 0.2, max: 0.8, step: 0.05, v: 0.5, unit: ' s', reset: true }],
    init: P => edit(P, P.edit === 'One texture' ? 3 : -1),
    update(s, dt, P, I) {
      const m = I.mouse, j = Math.floor((m.x - 308) / 38);
      if (m.clicked && j >= 0 && j < 6 && m.y % 172 >= 58 && m.y % 172 <= 124) Object.assign(s, edit(P, j));
      s.t += dt;
      if (s.t > P.cost * 8 + 1.4) Object.assign(s, edit(P, P.edit === 'One texture' ? (s.changed + 1) % 6 : -1));
    },
    draw(c, s, P, W, H) {
      U.clear(c, H);
      U.lanes(c, H, s.jobs.map((jobs, i) => ({
        label: i ? 'reuse matching inputs' : 'rebuild everything', good: i ? jobs.length < 8 : false,
        verdict: `${jobs.length} jobs · ${(jobs.length * P.cost).toFixed(2)} s`,
        caption: i ? jobs.length === 0 ? 'nothing changed, so both sheets are ready immediately' : jobs.length === 8 ? 'a new importer changes every texture and both sheets' : `only the ${art[s.changed]} and its sheet need another bake` : 'even an identical save sends all six textures and both sheets through the oven',
      })), (ctx, w, h, i) => {
        const jobs = s.jobs[i], progress = Math.min(jobs.length, s.t / P.cost), done = Math.floor(progress), busy = done < jobs.length;
        U.world(ctx, 0, 28, w, h - 28, { theme: 'lab', line: 106, ground: true });
        const belt = 234;
        ctx.fillStyle = C.bg; ctx.fillRect(0, 107, belt, 18);
        for (let x = -16 + Math.floor(progress * 52) % 18; x < belt; x += 18) {
          U.planet(ctx, x, 116, 6, C.line);
          ctx.fillStyle = C.mute; ctx.fillRect(x - 2, 114, 4, 4);
        }
        ctx.fillStyle = C.mute; ctx.fillRect(0, 104, belt, 4);
        for (let k = done; k < jobs.length; k++) {
          const x = Math.round(200 - (k - progress) * 52);
          if (x < -24) continue;
          icon(ctx, jobs[k], x, 84, 32);
        }
        U.wall(ctx, 230, 50, 64, 84, C.line);
        ctx.fillStyle = C.bg; ctx.fillRect(236, 60, 52, 60);
        U.prop(ctx, 'server', 262, 115, 50);
        const color = busy ? C.accent : C.good;
        ctx.fillStyle = color; ctx.fillRect(244, 52, 36, 4);
        U.glow(ctx, 262, 76, 56, color, busy ? 0.7 : 0.3);
        if (busy) for (let k = 0; k < 6; k++) {
          const t = (s.t * 2 + k / 6) % 1;
          ctx.fillStyle = k % 2 ? C.yellow : C.accent;
          ctx.fillRect(248 + k * 5, Math.round(51 - t * 22), 3, 3);
        }
        for (let j = 0; j < 8; j++) {
          const x = j < 6 ? 327 + j * 38 : 565 + (j - 6) * 48;
          const job = jobs.indexOf(j), waiting = job >= done, flash = job >= 0 && !waiting && s.t / P.cost - job < 1.5;
          const edited = j === s.changed, line = edited ? C.accent : waiting ? C.line : C.mute;
          if (j < 6) U.shape(ctx, x - 17, 68, 34, 40, C.bg, line);
          ctx.globalAlpha = waiting ? 0.18 : 1;
          icon(ctx, j, x, 88, 24); ctx.globalAlpha = 1;
          if (edited) U.pixelLine(ctx, x, 48, x, 60, C.accent, 4);
          if (edited) U.pixelLine(ctx, x - 4, 56, x + 4, 56, C.accent, 4);
          if (flash) U.glow(ctx, x, 88, 34, C.good, 0.7);
          ctx.fillStyle = waiting ? job === done ? C.accent : C.line : C.good;
          ctx.fillRect(x - 12, 114, 24, 4);
        }
        U.bar(ctx, 310, 136, 322, 4, jobs.length ? progress / jobs.length : 1, color);
      });
    },
  });

  const takeoff = 344, landing = 484, speed = 180, gravity = 800;
  const walkTime = (takeoff - 38) / speed;
  const duration = height => 2 * Math.sqrt(2 * height / gravity);
  function reload(P) { return { t: -0.3, height: P.height, delay: P.delay, jump: -1, launched: P.height }; }
  define('hot-reload', {
    h: 384, fidelity: 'model',
    modelNote: 'Models the iteration-time difference between restarting from spawn with a fixed launch delay and hot-reloading jump height in place; no real binary or script reload occurs.',
    tip: 'Click to save the jump tuning again',
    hint: 'The old jump falls short. Both builds get the same edit. Save again while testing to see who has to collect the coins and walk back.',
    params: [{ k: 'height', label: 'New jump height', min: 36, max: 82, step: 2, v: 74, unit: ' px' },
      { k: 'delay', label: 'Launch time', min: 0.3, max: 3, step: 0.1, v: 1.4, unit: ' s' }],
    init: reload,
    update(s, dt, P, I) {
      // Saving restarts the top lane. The live runner owns its flight clock
      // and keeps the impulse from takeoff until the next test.
      if (I.mouse.clicked || s.height !== P.height || s.delay !== P.delay) {
        s.t = 0; s.height = P.height; s.delay = P.delay;
      }
      s.t += dt;
      if (s.jump >= 0) s.jump += dt;
      if (s.t >= 1 / 60 && (s.jump < 0 || s.jump > duration(s.launched) + 0.62)) {
        s.jump = 0; s.launched = s.height;
      }
      if (s.t > P.delay + walkTime + 2.4) Object.assign(s, reload(P));
    },
    draw(c, s, P, W, H) {
      const waits = [P.delay + walkTime, 1 / 60], ground = 152;
      U.clear(c, H);
      U.lanes(c, H, waits.map((wait, i) => ({
        label: i ? 'reload tuning in place' : 'restart from spawn', good: !!i,
        verdict: s.t < 0 ? 'old jump' : i ? '17 ms to reload' : `${wait.toFixed(1)} s to test`,
        caption: i ? 'the position and collected coins survive. The next jump uses the new value' : 'launch again, collect the same three coins and walk back to the gap',
      })), (ctx, w, h, i) => {
        const before = s.t < 0, wait = waits[i], loading = !i && !before && s.t < P.delay;
        const height = before ? 36 : i ? s.launched : P.height, flight = duration(height);
        const time = before ? 0 : i ? Math.max(0, s.jump) : s.t - wait;
        const clears = speed * flight >= landing - takeoff;
        const run = before ? takeoff : U.clamp(takeoff + speed * time, 38, takeoff);
        const t = U.clamp(time, 0, flight + 0.24), x = run + speed * t;
        const rise = u => 0.5 * gravity * u * (flight - u);
        const y = ground - (clears ? Math.max(0, rise(t)) : rise(t));
        U.world(ctx, 0, 28, w, h - 28, { theme: 'dawn', line: ground - 28, seed: 7 });
        U.pit(ctx, 350, ground, landing - 350, 40);
        U.platform(ctx, 0, ground, 350, 40); U.platform(ctx, landing, ground, w - landing, 40);
        U.prop(ctx, 'flag', 598, ground, 40);
        U.prop(ctx, 'doorOpen', 38, ground, 46);
        for (const coin of [122, 196, 270]) if (run < coin) U.prop(ctx, 'coin', coin, ground - 12, 18);
        for (let j = 0; j <= 14; j++) {
          const u = j * duration(36) / 14;
          ctx.fillStyle = C.bad; ctx.fillRect(Math.round(takeoff + speed * u), Math.round(ground - 15 - 400 * u * (duration(36) - u)), 3, 3);
        }
        if (!before && !loading) {
          const dots = [];
          for (let u = 0; u < Math.min(t, flight); u += 0.045) dots.push([takeoff + u * speed, ground - rise(u) - 15]);
          U.trail(ctx, dots, clears ? C.good : C.accent);
        }
        if (loading) {
          ctx.fillStyle = C.bg + '99'; ctx.fillRect(0, 28, w, h - 28);
          U.tag(ctx, 320, 88, 'launching…', C.accent);
          U.bar(ctx, 248, 100, 144, 4, s.t / P.delay, C.accent);
        } else {
          if (x < 350 || (clears && x >= landing)) U.shadow(ctx, x, ground, ground - y, 24);
          U.hero(ctx, x, y, { h: 32, color: i ? C.good : C.bad, air: t > 0 && t < flight, run: run < takeoff ? s.t * 22 : null });
          if (!clears && t > flight + 0.12) U.tag(ctx, 414, 138, 'fell short', C.bad);
          if (!before && i && s.t < 0.7) U.tag(ctx, 246, 78, 'tuning saved', C.good);
        }
      });
    },
  });

  // The overlay receives the very same rectangle and swept segment used by the
  // hit test. Retain the contact in world space after the projectile despawns.
  function shot(P) {
    const y = 144 - P.aim;
    return { t: 0, x: 100, y, box: { x: 442, y: 84 - P.extra, w: 52, h: 60 + P.extra }, hit: null };
  }
  define('debug-visualization', {
    h: 360, tip: 'Click to fire again',
    hint: 'The bolt passes above the horns. Turn on the actual collision box to see why the monster still takes damage, then shrink the extra height to zero.',
    params: [{ k: 'extra', label: 'Extra hitbox height', min: 0, max: 48, step: 2, v: 32, unit: ' px', reset: true },
      { k: 'aim', label: 'Shot height', min: 24, max: 96, step: 2, v: 78, unit: ' px', reset: true },
      { k: 'boxes', label: 'Collision boxes', type: 'bool', v: true },
      { k: 'trace', label: 'Shot trail', type: 'bool', v: true }],
    init: shot,
    update(s, dt, P, I) {
      if (I.mouse.clicked || s.t > 3.1) Object.assign(s, shot(P));
      s.t += dt;
      if (s.hit || s.t < 0.26) return;
      const b = s.box, next = s.x + dt * 360;
      if (s.x <= b.x + b.w && next >= b.x && s.y >= b.y && s.y <= b.y + b.h) {
        s.hit = { x: b.x, y: s.y, time: s.t };
        s.x = b.x;
      } else s.x = next;
    },
    draw(c, s, P, W, H) {
      const age = s.hit ? s.t - s.hit.time : Infinity, b = s.box, past = s.x > b.x + b.w;
      U.clear(c, H);
      U.lanes(c, H, [
        { label: 'game view', verdict: s.hit ? 'hit · −1 heart' : past ? 'miss' : 'in flight',
          caption: 'both views replay exactly the same shot' },
        { label: 'physics overlay', good: true, verdict: s.hit ? `contact at (${s.hit.x}, ${s.hit.y})` : past ? 'no contact' : `hitbox ${b.w} × ${b.h} px`,
          caption: 'the dashed box is the one used by collision. The cross keeps a one-frame hit visible' },
      ], (ctx, w, h, i) => {
        U.world(ctx, 0, 28, w, h - 28, { theme: 'castle', line: 116, ground: true });
        U.torch(ctx, 162, 128, s.t); U.torch(ctx, 574, 128, s.t + 1);
        U.shadow(ctx, 70, 144, 0, 32); U.shadow(ctx, 468, 144, 0, 48);
        U.hero(ctx, 70, 144, { h: 46, color: C.info });
        U.hero(ctx, 468, 144, { kind: 'brute', h: 60, color: C.violet, face: -1, flash: age < 0.12, lean: age < 0.3 ? 0.18 * (1 - age / 0.3) : 0 });
        for (let j = 0; j < 3; j++) U.prop(ctx, 'heart', 538 + j * 21, 58, 14, { alpha: s.hit && j === 2 ? 0.16 : 1 });
        U.pixelLine(ctx, 88, 144, 88, s.y, C.mute, 6);
        ctx.fillStyle = C.info; ctx.fillRect(78, s.y - 7, 22, 14);
        if (!s.hit) {
          U.glow(ctx, s.x, s.y, 28, C.yellow, 0.9);
          ctx.fillStyle = C.accent; ctx.fillRect(s.x - 16, s.y - 3, 16, 6);
          ctx.fillStyle = C.ink; ctx.fillRect(s.x - 6, s.y - 3, 6, 6);
        } else if (age < 0.32) U.burst(ctx, s.x, s.y, 14 + 54 * age, C.yellow, 9, age);
        if (!i) return;
        if (P.trace) {
          ctx.fillStyle = C.yellow;
          for (let x = 106; x < Math.min(s.x, w); x += 10) ctx.fillRect(x, s.y - 1, 5, 2);
          if (s.hit && age < 1.7) {
            U.pixelLine(ctx, s.x - 7, s.y - 7, s.x + 7, s.y + 7, C.bad, 3);
            U.pixelLine(ctx, s.x - 7, s.y + 7, s.x + 7, s.y - 7, C.bad, 3);
          }
        }
        if (P.boxes) {
          U.zone(ctx, b.x, b.y, b.w, b.h, '', C.good);
          if (P.extra) {
            ctx.fillStyle = C.bad + '55'; ctx.fillRect(b.x, b.y, b.w, P.extra);
            U.tag(ctx, b.x - 64, b.y + P.extra / 2 + 4, `+${P.extra} px`, C.bad);
          }
        }
      });
    },
  });
})();
