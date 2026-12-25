// Throwing in VR. One throw, three ways to choose the speed the object leaves with. The swing is modeled; the three
// estimators are the real thing and also run on the visitor's own drag.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp } = U;
  const LANE = 172, H = LANE * 3, FLOOR = LANE - 26, M = 46, FEET = 130; // M = pixels in a meter, FEET = where the player stands
  const HZ = 90, GRAVITY = 9.81, THROWS = 24;

  // An overarm swing: the hand rides an arc around the shoulder and is fastest in the middle, at 7.1 m/s and 22 degrees up.
  const REACH = 0.6, SHOULDER = 1.25, SWEEP = 2.4, SWING = 0.38, MIDDLE = (112 * Math.PI) / 180;
  const smooth = (u) => { const x = clamp(u, 0, 1); return x * x * x * (10 - 15 * x + 6 * x * x); };
  const handAt = (t) => { const a = MIDDLE + SWEEP / 2 - SWEEP * smooth(t / SWING); return { t, x: REACH * Math.cos(a), y: SHOULDER + REACH * Math.sin(a) }; };

  const RIM = 0.4, HALF = 0.45; // the open chest: height of its rim and half its width, in meters
  const flightTime = (y, vy, floor) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * (y - floor)))) / GRAVITY;
  const landing = (p, v, floor = RIM) => p.x + v.x * flightTime(p.y, v.y, floor);
  const best = handAt(SWING / 2), ahead = handAt(SWING / 2 + 1e-4);
  const CHEST = landing(best, { x: (ahead.x - best.x) / 1e-4, y: (ahead.y - best.y) / 1e-4 });

  // ---- the estimators: positions with times in, a velocity out ----
  // Slope of the straight line that fits the samples best (least squares). With two samples it is their difference.
  function slope(samples) {
    const n = samples.length, mean = (k) => samples.reduce((sum, s) => sum + s[k], 0) / n, t = mean('t');
    let tt = 0, x = 0, y = 0;
    for (const s of samples) { const d = s.t - t; tt += d * d; x += d * s.x; y += d * s.y; }
    return tt > 0 ? { x: x / tt, y: y / tt } : { x: 0, y: 0 };
  }
  const speed = (v) => Math.hypot(v.x, v.y);
  const since = (samples, seconds) => { const end = samples[samples.length - 1].t; return samples.filter((s) => end - s.t <= seconds + 1e-6); };

  function lastFrame(samples) { const used = samples.slice(-2); return { v: slope(used), used }; }

  function average(samples, P) {
    let used = since(samples, P.window / 1000);
    if (used.length < 2) used = samples.slice(-2);
    const a = used[0], b = used[used.length - 1], k = (P.boost ? 1.5 : 1) / Math.max(1e-3, b.t - a.t);
    return { v: { x: (b.x - a.x) * k, y: (b.y - a.y) * k }, used };
  }

  const FIT = 5, LOOK_BACK = 0.09, STOPPED = 0.35;
  function peakFit(samples) {
    const first = samples.length - since(samples, LOOK_BACK).length;
    let top = { v: { x: 0, y: 0 }, used: samples.slice(-FIT) };
    for (let end = samples.length; end > first && end >= Math.min(FIT, samples.length); end--) {
      const used = samples.slice(Math.max(0, end - FIT), end), v = slope(used);
      if (speed(v) > speed(top.v)) top = { v, used };
    }
    const used = samples.slice(-4), now = slope(used);
    return speed(now) < STOPPED * speed(top.v) ? { v: now, used } : top; // the hand had stopped: put it down, do not throw it
  }

  const WAYS = [
    { name: 'Last frame', run: lastFrame, caption: 'Reads the two newest positions. By then the hand has already turned down.' },
    { name: 'Average', run: average, caption: 'Mixes the slow start of the swing into the throw.' },
    { name: 'Fastest moment, line through 5 frames', run: peakFit, caption: 'Looks back for the fastest moment and fits a line there.' },
  ];

  // Everything the three ways make of one recorded motion.
  const judge = (samples, P) => WAYS.map((way) => {
    const { v, used } = way.run(samples, P), from = samples[samples.length - 1], x = landing(from, v);
    return { v, used: new Set(used), from, x, hit: Math.abs(x - CHEST) < HALF };
  });

  function record(P, random) {
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const release = SWING / 2 + (P.late + 12 * gauss()) / 1000, samples = [];
    for (let t = (random() - 1) / HZ - 0.25; t <= release; t += 1 / HZ) {
      const p = handAt(t);
      samples.push({ t, x: p.x + (gauss() * P.noise) / 1000, y: p.y + (gauss() * P.noise) / 1000 });
    }
    return { samples, release, results: judge(samples, P) };
  }

  const settings = (P) => [P.late, P.noise, P.window, P.boost].join();
  function rehearse(S, P) {
    const random = U.rng(11);
    S.key = settings(P);
    S.throws = Array.from({ length: THROWS }, () => record(P, random));
    S.hits = WAYS.map((_, i) => S.throws.filter((one) => one.results[i].hit).length);
  }

  // ---- one throw on screen: the swing in slow motion, then the flight at full speed ----
  const SLOW = 0.3, REST = 1.1;
  const airTime = (r) => flightTime(r.from.y, r.v.y, r.hit ? RIM : 0);
  const show = (S, one, mine = false) => { S.one = one; S.mine = mine; S.clock = mine ? one.release : -0.1; S.air = 0; };
  const next = (S) => { S.turn = (S.turn + 1) % THROWS; show(S, S.throws[S.turn]); };

  function update(S, dt, P, I) {
    S.time += dt;
    if (settings(P) !== S.key) { rehearse(S, P); if (!S.drag) { S.turn = -1; next(S); } }
    const { mouse } = I;
    if (mouse.down && mouse.inside) {
      // The page may step twice between two pointer events. A repeated position is not a new sample until the hand has really stopped.
      const now = performance.now() / 1000, last = S.drag?.samples.at(-1);
      if (last && ((mouse.x === S.px && mouse.y === S.py && now - last.t < 0.04) || now - last.t < 0.002)) return;
      if (!S.drag) S.drag = { samples: [] };
      S.px = mouse.x; S.py = mouse.y;
      const jitter = () => ((S.random() + S.random() + S.random() - 1.5) * 2 * P.noise) / 1000;
      S.hand = { x: (mouse.x - FEET) / M, y: Math.max(0.05, (FLOOR - (clamp(mouse.y, 0, H - 1) % LANE)) / M) };
      S.drag.samples.push({ t: now, x: S.hand.x + jitter(), y: S.hand.y + jitter() });
      if (S.drag.samples.length > 90) S.drag.samples.shift();
      return;
    }
    if (S.drag) {
      const { samples } = S.drag;
      S.drag = null;
      if (samples.length > 2) show(S, { samples, release: 0, results: judge(samples, P) }, true);
    }
    if (S.clock < S.one.release) { S.clock += dt * SLOW; return; }
    S.air += dt;
    if (S.air > Math.max(...S.one.results.map((r) => Math.min(2.5, airTime(r)))) + (S.mine ? 2.4 : REST)) next(S);
  }

  // ---- drawing ----
  const X = (x) => FEET + x * M, Y = (y) => FLOOR - y * M;

  function glove(ctx, x, y, open) {
    ctx.fillStyle = C.bg; ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = C.ink; ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = C.mute; ctx.fillRect(x - 5, y + 3, 10, 2);
    if (open) { ctx.fillStyle = C.ink; ctx.fillRect(x + 5, y - 6, 3, 3); ctx.fillRect(x + 5, y + 2, 3, 3); }
  }

  function lane(ctx, S, i) {
    const { one } = S, result = one.results[i], color = i === 2 ? C.good : C.bad;
    U.world(ctx, 0, 0, U.W, LANE, { theme: 'castle', line: FLOOR, seed: 4 });
    U.platform(ctx, 0, FLOOR, U.W, LANE - FLOOR, { open: true });
    U.torch(ctx, 590, FLOOR - 34, S.time + i, 1);

    U.prop(ctx, 'chestOpen', X(CHEST), FLOOR, 44);
    const tick = ({ x, hit }, height, tint) => { ctx.fillStyle = tint || (hit ? C.good : C.bad); ctx.fillRect(Math.round(X(x)) - 1, FLOOR + 5, 3, height); };
    for (const past of S.throws) tick(past.results[i], 7); // where every throw of this setting comes down
    if (!S.drag && S.clock >= one.release && S.air > airTime(result)) tick(result, 9, C.ink);
    U.shadow(ctx, FEET - 8, FLOOR, 0, 26);
    U.hero(ctx, FEET - 8, FLOOR, { h: 70, color: C.info });

    const flying = !S.drag && S.clock >= one.release;
    const samples = S.drag ? S.drag.samples.slice(-24) : one.samples.filter((s) => s.t <= S.clock && (S.mine || s.t > -0.02));
    for (const s of samples) {
      const read = flying && result.used.has(s);
      ctx.fillStyle = read ? color : C.mute;
      const size = read ? 4 : 2;
      ctx.fillRect(Math.round(X(s.x) - size / 2), Math.round(Y(s.y) - size / 2), size, size);
    }
    const hand = S.drag ? S.hand : flying ? result.from : handAt(S.clock);
    glove(ctx, Math.round(X(hand.x)), Math.round(Y(hand.y)), flying);
    if (!flying) { U.prop(ctx, 'coin', X(hand.x) + 7, Y(hand.y) + 4, 14); return; }

    const end = airTime(result), at = (t) => [X(result.from.x + result.v.x * t), Y(result.from.y + result.v.y * t - (GRAVITY * t * t) / 2)];
    const now = Math.min(S.air, end);
    ctx.fillStyle = color;
    for (let t = 0.03; t < now; t += 0.03) { const [x, y] = at(t); ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); }
    const [x, y] = at(now);
    if (!(result.hit && S.air > end)) U.prop(ctx, 'coin', x, y + (S.air > end ? 0 : 7), 14);
    else if (S.air - end < 0.35) U.burst(ctx, X(CHEST), Y(RIM) - 8, 8 + (S.air - end) * 34, C.yellow, 8);
    U.arrow(ctx, X(result.from.x), Y(result.from.y), X(result.from.x + result.v.x * 0.13), Y(result.from.y + result.v.y * 0.13), color, 2);
  }

  function verdict(S, i) {
    if (!S.mine && !S.drag) return `${S.hits[i]} of ${THROWS} land in the chest`;
    if (S.drag) return 'let go to throw';
    const { hit, x, v } = S.one.results[i], miss = x - CHEST;
    return `yours: ${speed(v).toFixed(1)} m/s, ${hit ? 'in the chest' : `${Math.abs(miss).toFixed(1)} m ${miss < 0 ? 'short' : 'too far'}`}`;
  }

  function draw(ctx, S, P) {
    U.clear(ctx, H);
    U.lanes(ctx, H, WAYS.map((way, i) => ({
      label: i === 1 ? `Average of ${P.window} ms${P.boost ? ', times 1.5' : ''}` : way.name,
      good: i === 2, verdict: verdict(S, i), caption: way.caption,
      verdictGood: S.drag ? null : S.mine ? S.one.results[i].hit : S.hits[i] > THROWS / 2,
    })), (c, w, h, i) => lane(c, S, i));
  }

  define('vr-throwing', {
    h: H,
    fidelity: 'live-sim',
    modelNote: 'The swing is a model: an arm of 0.6 m, fastest at 7.1 m/s, sampled 90 times a second. Each release varies by 12 ms (one standard deviation). The three estimators run live on those samples, or on your own drag, where one meter is 46 pixels of the picture. No headset was used.',
    params: [
      { k: 'late', label: 'Trigger opens late by', min: 0, max: 60, step: 5, v: 30, unit: ' ms' },
      { k: 'noise', label: 'Tracking noise', min: 0, max: 5, step: 0.5, v: 2, unit: ' mm' },
      { k: 'window', label: 'Average over', min: 50, max: 250, step: 25, v: 250, unit: ' ms' },
      { k: 'boost', label: 'Multiply the average by 1.5', type: 'bool', v: false },
    ],
    tip: 'Drag to the right at an easy pace and let go to throw',
    hint: 'All three rows get the same motion. The bright dots are the positions each one reads, and the ticks on the floor are its 24 throws. Set the delay to 0 and the last frame does as well as the others.',
    init(P) { const S = { time: 0, turn: -1, drag: null, hand: null, random: U.rng(3) }; rehearse(S, P); next(S); return S; },
    update, draw,
  });
})();
