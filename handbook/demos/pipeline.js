// Production pipeline demos: who can edit a scene at the same time, and how many changes a broken build can hide in.
(() => {
  const { define, U } = window.Demo; const { C } = U;

  // ---------- Version control for games ----------
  // The scene is six objects with a size. Ana enlarges one, Ben shrinks one, each from the same starting copy.
  const SCENE = [['tree', 44], ['flask', 30], ['key', 26], ['shield', 30], ['heart', 26], ['coin', 26]];
  const PEOPLE = { ana: { name: 'Ana', color: C.yellow, scale: 1.4 }, ben: { name: 'Ben', color: C.info, scale: 0.6 } };
  const LAYOUTS = [{ label: 'the whole scene in one file', fileOf: () => 0 }, { label: 'one file per object', fileOf: (k) => k }];
  const KEEP = 'keep only one', LOCK = 'lock it first', MERGE = 'merge by object';
  const SLOT = 96, FIRST = 80, EDIT = 0.4, PUSH = 2, UNLOCK = 2.8, LOOP = 6.4;
  // The rule of version control: a unit changed on both sides since the common base cannot be combined.
  function commit(fileOf, ana, ben, rule) {
    const base = SCENE.map(([, size]) => size);
    const copy = (k, who) => base.map((size, i) => (i === k ? size * who.scale : size));
    const mine = copy(ana, PEOPLE.ana), theirs = copy(ben, PEOPLE.ben);
    const changed = (side, unitOf) => new Set(side.flatMap((size, k) => (size !== base[k] ? [unitOf(k)] : [])));
    const both = (unitOf) => { const a = changed(mine, unitOf), b = changed(theirs, unitOf); return [...a].some((unit) => b.has(unit)); };
    const shared = both(fileOf);
    return { shared, waits: shared && rule === LOCK, clash: shared && rule !== LOCK && both(rule === MERGE ? (k) => k : fileOf) };
  }
  define('version-control-for-games', {
    h: 344, fidelity: 'model',
    modelNote: 'Models which edits collide with a three-way comparison of a six-object scene. It does not run Git, Perforce or an engine merge tool, and the timing is only for show.',
    tip: 'Click an object to send Ben to it',
    hint: 'Ana enlarges one object while Ben shrinks another. Try the three rules for a shared file, then click the tree so both work on the same object.',
    params: [{ k: 'rule', label: 'If both change one file', type: 'select', options: [KEEP, LOCK, MERGE], v: KEEP, reset: true }],
    init: () => ({ t: 0, ana: 0, ben: 3 }),
    update(S, dt, P, I) {
      S.t = (S.t + dt) % LOOP;
      const k = Math.round((I.mouse.x - FIRST) / SLOT);
      if (I.mouse.clicked && k >= 0 && k < SCENE.length) { S.ben = k; S.t = 0; }
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const results = LAYOUTS.map(({ fileOf }) => commit(fileOf, S.ana, S.ben, P.rule));
      U.lanes(ctx, H, results.map(({ shared, waits, clash }, i) => ({
        label: LAYOUTS[i].label, good: !clash && !waits,
        verdict: clash ? 'conflict: one edit must go' : waits ? 'Ben waits for Ana' : shared ? 'merged object by object' : 'both edits kept',
        caption: clash ? (S.ana === S.ben ? 'both changed the same object, so no file layout can decide which size is right' : 'two different objects, but one file: the version control system only sees that both changed it')
          : waits ? 'nothing is lost, but Ben cannot start until Ana is done' : shared ? 'the merge tool looks inside the file, so different objects do not collide' : 'the two edits are in different files, so there is nothing to resolve',
      })), (c, w, h, i) => {
        const { fileOf } = LAYOUTS[i], { waits, clash } = results[i], ground = 112;
        const start = waits ? UNLOCK + EDIT : EDIT, grow = (from) => U.clamp((S.t - from) / 0.6, 0, 1);
        const lost = clash && S.t > PUSH;
        U.world(c, 0, 0, w, h, { theme: 'dawn', line: ground, seed: 4 });
        U.platform(c, -4, ground, w + 8, 80);
        SCENE.forEach(([prop, size], k) => {
          const x = FIRST + k * SLOT;
          let now = size;
          if (k === S.ana) now = U.lerp(now, size * PEOPLE.ana.scale, grow(EDIT));
          if (k === S.ben && !(lost || (clash && k === S.ana))) now = U.lerp(now, size * PEOPLE.ben.scale, grow(start));
          U.prop(c, prop, x, ground, now);
        });
        U.hero(c, FIRST + S.ana * SLOT - 34, ground, { h: 30, color: PEOPLE.ana.color, face: 1 });
        c.globalAlpha = waits && S.t < UNLOCK ? 0.4 : 1;
        U.hero(c, FIRST + S.ben * SLOT + 34, ground, { h: 30, color: PEOPLE.ben.color, face: -1 });
        c.globalAlpha = 1;
        for (const file of new Set(SCENE.map((_, k) => fileOf(k)))) {
          const inside = SCENE.map((_, k) => k).filter((k) => fileOf(k) === file);
          const left = FIRST + inside[0] * SLOT - 42, wide = (inside.length - 1) * SLOT + 84;
          const has = (k, from) => inside.includes(k) && S.t > from;
          const ana = has(S.ana, EDIT) && !(waits && S.t > UNLOCK), ben = has(S.ben, start);
          const color = ana && ben ? (clash ? C.bad : C.good) : ana ? PEOPLE.ana.color : ben ? PEOPLE.ben.color : C.line;
          U.shape(c, left, 124, wide, 22, C.bg, color);
          const who = [ana && PEOPLE.ana.name, ben && PEOPLE.ben.name].filter(Boolean).join(' + ');
          if (who) U.text(c, who, left + wide / 2, 139, color, 12, 'center');
        }
      });
    },
  });
})();

(() => {
  const { define, U } = window.Demo; const { C } = U;

  // ---------- Automatic builds ----------
  const CHANGES = 12, STEP = 48, LEFT = 56, TICK = 0.4, REST = 2.4;
  // Play the changes in order, build after every `every` of them, and search by halves when a build fails.
  // One tick is one change or one extra build. The answer of each build comes from the position of the broken change.
  function play(every, broken) {
    const log = [];
    let good = -1, time = 0, suspects = 0, tries = 0;
    for (let k = 0; k < CHANGES; k++) {
      log.push({ at: time++, kind: 'change', k });
      if ((k + 1) % every && k < CHANGES - 1) continue;
      const fails = broken > good && broken <= k;
      log.push({ at: time - 0.4, kind: fails ? 'fail' : 'pass', k, from: good + 1 });
      if (fails) {
        let low = good, high = k;
        suspects = high - low;
        while (high - low > 1) {
          const middle = Math.floor((low + high) / 2);
          if (broken <= middle) high = middle; else low = middle;
          tries++;
          log.push({ at: time++, kind: 'narrow', from: low + 1, k: high });
        }
        log.push({ at: time++, kind: 'found', k: high, last: k });
      }
      good = k;
    }
    return { log, suspects, tries, time };
  }
  define('build-automation', {
    h: 344, fidelity: 'model',
    modelNote: 'Models twelve changes with one broken one, and a search by halves after a failed build. An extra build is drawn as long as one change, which is a choice for the demo and not a measurement.',
    tip: 'Click a numbered change to break that one',
    hint: 'One of twelve changes breaks the game. Move the slider and count how many changes are under suspicion when the build finally fails.',
    params: [{ k: 'every', label: 'Top row builds after', min: 1, max: CHANGES, step: 1, v: CHANGES, unit: ' changes', reset: true }],
    init: () => ({ t: 0, broken: 4 }),
    update(S, dt, P, I) {
      S.t += dt;
      const k = Math.round((I.mouse.x - LEFT) / STEP);
      if (I.mouse.clicked && k >= 0 && k < CHANGES) { S.broken = k; S.t = 0; }
      if (S.t > Math.max(play(P.every, S.broken).time, play(1, S.broken).time) * TICK + REST) S.t = 0;
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const runs = [P.every, 1].map((every) => ({ every, ...play(every, S.broken) }));
      U.lanes(ctx, H, runs.map(({ every, suspects, tries }) => ({
        label: every === 1 ? 'a build after every change' : `a build after every ${every} changes`, good: suspects === 1,
        verdict: suspects === 1 ? '1 suspect, no search' : `${suspects} suspects, ${tries} extra build${tries === 1 ? '' : 's'}`,
        caption: suspects === 1 ? 'the build that fails names the change, and it is taken out before anyone builds on it' : 'the failed build only says that one of these changes did it, so work stops while you search by halves',
      })), (c, w, h, i) => {
        const now = S.t / TICK, seen = runs[i].log.filter((event) => event.at <= now);
        U.world(c, 0, 0, w, h, { theme: 'lab', line: 142 });
        c.fillStyle = C.bg + 'c0'; c.fillRect(0, 0, w, h); // keep the room behind the changes
        const state = Array(CHANGES).fill(null), builds = [];
        for (const { kind, k, from, last } of seen) {
          if (kind === 'change') state[k] = 'new';
          if (kind === 'pass' || kind === 'fail') { builds.push([k, kind]); for (let j = from; j <= k; j++) if (state[j] !== 'found') state[j] = kind === 'pass' ? 'good' : 'suspect'; }
          if (kind === 'narrow') state.forEach((s, j) => { if (s === 'suspect' && (j < from || j > k)) state[j] = 'cleared'; });
          if (kind === 'found') { for (let j = 0; j <= last; j++) state[j] = 'good'; state[k] = 'found'; }
        }
        const tone = { new: C.mute, good: C.good, suspect: C.bad, cleared: C.mute, found: C.accent };
        state.forEach((s, k) => {
          const x = LEFT + k * STEP;
          if (!s) return;
          U.shape(c, x - 18, 46, 36, 32, s === 'found' ? C.accent : C.bg, tone[s]);
          U.text(c, String(k + 1), x, 67, s === 'found' ? C.bg : tone[s], 14, 'center');
        });
        for (const [k, kind] of builds) {
          const x = LEFT + k * STEP, color = kind === 'pass' ? C.good : C.bad;
          c.fillStyle = color; c.fillRect(x - 1, 82, 3, 16);
          U.prop(c, 'server', x, 142, 38);
          U.glow(c, x, 122, 22, color, 0.35);
        }
      });
    },
  });
})();
