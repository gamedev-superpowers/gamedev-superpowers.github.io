// Combat encounters. A pillow fight between toys. A rabbit comes in by the door and picks the safest place to throw from.
// You drag the cushions and the bears, and see where the fight happens. The same fight is played 16 times ahead of the
// picture, which gives the glow on the rug and the lines below. The set comes from media/demo-art/rooms.py.
// needs: levels
(() => {
  const { U, GL, Levels, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { NOISE, VERTEX, BUMP, SHADOW, OVER, soft, near, pill } = Levels;
  const W = U.W, H = 470, VIEW = 336, TAU = Math.PI * 2;

  // ---------------------------------------------------------------- the room, seen from above: x to the right, z to the front
  const HALF = 7, DEEP = 3.9, DOOR = 0.95, HALL = -9.6;
  const WALLS = [{ x: -HALF - 0.15, z: -(DEEP + DOOR) / 2 - 0.3, hx: 0.15, hz: (DEEP - DOOR) / 2 + 0.3, tall: true }, { x: -HALF - 0.15, z: (DEEP + DOOR) / 2 + 0.3, hx: 0.15, hz: (DEEP - DOOR) / 2 + 0.3, tall: true }];
  // Tall things hide you. You can throw over low things, and they stop most of what comes from the other side.
  const KINDS = { cushion: { hx: 0.34, hz: 0.95, tall: true, high: 1.5 }, box: { hx: 0.72, hz: 0.72, tall: true, high: 1.45 }, books: { hx: 0.45, hz: 0.75, tall: false, high: 0.75 }, blocks: { hx: 0.42, hz: 0.85, tall: false, high: 0.8 }, pouf: { hx: 0.62, hz: 0.62, tall: false, high: 0.7 } };
  const SETUP = [['cushion', 3.4, -2.6], ['box', 5.7, 2.6], ['books', 2.4, 1.7], ['blocks', 3.6, 0.3], ['pouf', 2.2, -1.1]], BEARS = [[3.3, 1.8], [4.4, 0.3], [3.1, -1.1], [6.1, -2.4], [6.2, 0.2], [6.0, 1.3]];
  const thing = ([kind, x, z]) => ({ kind, x, z, ...KINDS[kind] });
  // Where the line from a to b enters a box, from 0 to 1, or 2 if it does not.
  function enters(b, ax, az, bx, bz, more = 0) {
    let lo = 0, hi = 1; for (const [a, d, m, h] of [[ax, bx - ax, b.x, b.hx + more], [az, bz - az, b.z, b.hz + more]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(a - m) > h) return 2; continue; } let p = (m - h - a) / d, q = (m + h - a) / d; if (p > q) [p, q] = [q, p]; lo = Math.max(lo, p); hi = Math.min(hi, q); if (lo > hi) return 2; } return lo;
  }
  // How open somebody at (x, z) is to a throw from (fx, fz): 0 hidden, 1 in the open.
  const LOW = 0.2, REACH = 11;
  function open(all, x, z, fx, fz) {
    const d = Math.hypot(x - fx, z - fz); if (d > REACH) return 0; let v = 1;
    for (const b of all) { const u = enters(b, x, z, fx, fz); if (u > 1) continue; if (b.tall) return 0; if (u * d < 0.95 && d > 1.8) v = LOW; }
    return v;
  }
  const free = (all, x, z, r = 0.36) => all.every((b) => Math.abs(x - b.x) > b.hx + r || Math.abs(z - b.z) > b.hz + r) && Math.abs(z) < DEEP - 0.1 && x < HALF - 0.3 && x > HALL && (x > -HALF - 0.2 || Math.abs(z) < 1.0);
  // The next point on the way: straight on, or round a corner of what is in between.
  function ahead(all, x, z, tx, tz, deep = 2) {
    let hit = null, first = 2; for (const b of all) { const u = enters(b, x, z, tx, tz, 0.30); if (u < first && u >= 0) { first = u; hit = b; } } if (!hit || !deep) return [tx, tz];
    let best = null, least = 1e9; for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const cx = hit.x + sx * (hit.hx + 0.42), cz = hit.z + sz * (hit.hz + 0.42); if (!free(all, cx, cz, 0.3)) continue; const d = Math.hypot(cx - x, cz - z) + Math.hypot(tx - cx, tz - cz) + (enters(hit, x, z, cx, cz, 0.28) <= 1 ? 6 : 0) + (Math.hypot(cx - x, cz - z) < 0.12 ? 5 : 0); if (d < least) { least = d; best = [cx, cz]; } }
    return best || [tx, tz];
  }

  // ---------------------------------------------------------------- one fight
  const SPOTS = []; for (let x = HALL + 0.5; x < HALF - 0.4; x += 0.7) for (let z = -DEEP + 0.45; z < DEEP - 0.3; z += 0.7) if (x > -HALF + 0.3 || Math.abs(z) < 0.95) SPOTS.push([x, z]);
  const CALM = 0, HOLD = 1, BACK = 2, LAST = 3, DONE = 4;
  const dice = (w) => { const v = Math.sin((w.n += 1) * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  function newFight(seed, blocks, homes, plan) {
    const w = { n: seed * 53.3 + 1, t: 0, all: [...WALLS, ...blocks], plan, phase: CALM, phases: [0], shots: [], puffs: [], over: 0, log: [], spots: new Set(), still: 0 };
    w.care = 0.85 + 0.45 * dice(w); w.me = { x: HALL + 0.3, z: 0, hp: 14, max: 14, wait: 0.7, think: 0, goal: [-7.6, 0], dir: Math.PI / 2, step: 0, side: 0 };
    w.bears = homes.map(([x, z], i) => ({ x, z, home: [x, z], hp: 2, wait: 1.2 + 1.4 * dice(w), think: dice(w), goal: [x, z], dir: -Math.PI / 2, step: 0, side: 1, late: i >= 3, i, awake: i < 3 || !plan.waves, out: 0, hit: 0 })); return w;
  }
  const alive = (w) => w.bears.filter((b) => b.hp > 0), about = (w) => w.bears.filter((b) => b.hp > 0 && b.awake);
  const RISK = 0.05;
  function choose(w) {
    const m = w.me, foes = about(w); let best = null, most = -1e9;
    for (const [x, z] of SPOTS) {
      if (!free(w.all, x, z)) continue; let give = 0, take = 0; for (const b of foes) { const d = Math.hypot(b.x - x, b.z - z); take += open(w.all, x, z, b.x, b.z) * clamp(1.5 - d / 10, 0.35, 1.3); give = Math.max(give, open(w.all, b.x, b.z, x, z) * clamp(1.35 - d / 12, 0.3, 1)); if (d < 1.6) take += 1.2; }
      const far = Math.hypot(x - m.x, z - m.z); let risk = 0; if (far > 1.5) for (const u of [0.35, 0.7]) for (const b of foes) risk += open(w.all, lerp(m.x, x, u), lerp(m.z, z, u), b.x, b.z); // what the way there costs
      const v = give * 1.25 - take * w.care * 0.62 - far * 0.045 - risk * Math.max(0, far - 1.2) * w.care * RISK + (far < 0.5 ? 0.14 : 0); if (v > most) { most = v; best = [x, z]; }
    }
    return best || [m.x, m.z];
  }
  function walk(w, a, speed, dt) {
    const [tx, tz] = a.goal, d = Math.hypot(tx - a.x, tz - a.z); a.moving = d > 0.12; if (!a.moving) return; const [nx, nz] = ahead(w.all, a.x, a.z, tx, tz), e = Math.hypot(nx - a.x, nz - a.z) || 1, s = Math.min(speed * dt, e); a.x += ((nx - a.x) / e) * s; a.z += ((nz - a.z) / e) * s; a.step += s; a.face = Math.atan2(nx - a.x, nz - a.z);
    for (const b of w.all) { const dx = a.x - b.x, dz = a.z - b.z, px = b.hx + 0.3 - Math.abs(dx), pz = b.hz + 0.3 - Math.abs(dz); if (px > 0 && pz > 0) { if (px < pz) a.x += Math.sign(dx || 1) * px; else a.z += Math.sign(dz || 1) * pz; } }
  }
  function shoot(w, from, to, mine) { const d = Math.hypot(to.x - from.x, to.z - from.z), o = open(w.all, to.x, to.z, from.x, from.z), aim = clamp(1.12 - d * 0.058, 0.35, 0.95) * o * (to.moving ? 0.72 : 1), hit = dice(w) < aim; from.throw = 0.34; from.face = Math.atan2(to.x - from.x, to.z - from.z); w.shots.push({ x0: from.x, z0: from.z, to, x1: to.x + (hit ? 0 : (dice(w) - 0.5) * 1.6), z1: to.z + (hit ? 0 : (dice(w) - 0.5) * 1.6), t: 0, long: d / 10.5, hit, mine, hue: Math.floor(dice(w) * 5) }); }
  function fight(w, dt) {
    w.t += dt; const m = w.me, foes = about(w), left = alive(w).length;
    // phases: hold the ground, fall back, last stand
    if (w.phase === CALM && (w.t > 2.2)) { w.phase = HOLD; w.phases.push(w.t); }
    if (w.plan.shape && w.phase === HOLD && left <= 4) { w.phase = BACK; w.phases.push(w.t); w.bears.forEach((b) => { b.awake = true; b.think = 0; }); }
    if (!w.plan.shape && w.phase === HOLD && foes.length <= 1) w.bears.forEach((b) => { if (!b.awake) { b.awake = true; b.think = 0; } });
    if (w.plan.shape && w.phase === BACK && left <= 2) { w.phase = LAST; w.phases.push(w.t); w.bears.forEach((b) => (b.think = 0)); }
    if (w.phase < DONE && (!left || m.hp <= 0)) { w.phase = DONE; w.won = !left; w.phases.push(w.t); w.end = w.t; } if (w.phase === DONE) w.over += dt;
    // the rabbit
    if (m.hp > 0) {
      m.think -= dt; if (w.phase === CALM) m.goal = w.t > 0.8 ? [-7.5, 0.35] : [HALL + 0.8, 0]; else if (w.phase !== DONE && m.think <= 0) { m.goal = choose(w); m.think = 0.8 + 0.4 * dice(w); } else if (w.phase === DONE) m.goal = [clamp(m.x, 0, 3), 0.6];
      walk(w, m, 3.1, dt); m.wait -= dt; if (!m.moving && w.phase > CALM && w.phase < DONE && m.wait <= 0) { let to = null, most = 0.05; for (const b of foes) { const v = open(w.all, b.x, b.z, m.x, m.z) * clamp(1.4 - Math.hypot(b.x - m.x, b.z - m.z) / 12, 0.3, 1.2) + (2 - b.hp) * 0.06; if (v > most) { most = v; to = b; } } if (to && open(w.all, to.x, to.z, m.x, m.z) > 0) { shoot(w, m, to, true); m.wait = 0.62 + 0.2 * dice(w); } }
    }
    // the bears
    for (const b of w.bears) {
      if (b.hp <= 0) { b.out += dt; continue; } if (w.phase === CALM || !b.awake) continue; b.think -= dt;
      if (b.think <= 0) {
        b.think = 1.1 + 0.8 * dice(w); if (!w.plan.shape) { const a = b.i * 1.7, r = 2.6 + (b.i % 3) * 0.7; b.goal = [clamp(m.x + r, -6.2, 6.2), clamp(m.z + Math.sin(a) * (1.2 + (b.i % 2)), -3.2, 3.2)]; if (!open(w.all, m.x, m.z, b.x, b.z)) b.goal = [Math.max(m.x + 1.1, -7.0), m.z * 0.5]; }
        else { const line = w.phase === LAST ? 5.6 : w.phase === BACK ? Math.max(3.9, b.home[0]) : b.home[0], z0 = w.phase === LAST ? (b.i % 2 ? 1.2 : -1.2) : b.home[1]; let best = b.goal, most = -1e9; for (let k = 0; k < 16; k++) { const x = line + (dice(w) - 0.5) * 3.0, z = z0 + (dice(w) - 0.5) * 3.2; if (!free(w.all, x, z)) continue; const o = open(w.all, x, z, m.x, m.z), v = (o === LOW ? 1.25 : o === 0 ? 0.35 : 0.5) - Math.hypot(x - line, z - z0) * 0.16 - Math.hypot(x - b.x, z - b.z) * 0.05; if (v > most) { most = v; best = [x, z]; } } b.goal = best; }
      }
      walk(w, b, w.plan.shape && w.phase !== BACK ? 1.9 : 2.6, dt); if (!b.moving) b.face = Math.atan2(m.x - b.x, m.z - b.z); b.wait -= dt; if (b.wait <= 0 && m.hp > 0 && w.phase < DONE) { if (open(w.all, m.x, m.z, b.x, b.z) > 0 && (!b.moving || !w.plan.shape)) { shoot(w, b, m, false); b.wait = 2.1 + 1.3 * dice(w); } else b.wait = 0.25; }
    }
    for (const s of w.shots) { s.t += dt / s.long; if (s.t >= 1 && !s.done) { s.done = true; if (s.hit) { s.to.hp -= 1; s.to.hit = 0.3; } w.puffs.push({ x: s.x1, z: s.z1, t: 0, big: s.hit, mine: s.mine, y: s.hit ? 0.8 : 0.35 }); } } w.shots = w.shots.filter((s) => !s.done);
    for (const a of [m, ...w.bears]) { a.throw = Math.max(0, (a.throw || 0) - dt); a.hit = Math.max(0, (a.hit || 0) - dt); if (a.face !== undefined) { const d = Math.atan2(Math.sin(a.face - a.dir), Math.cos(a.face - a.dir)); a.dir += clamp(d, -9 * dt, 9 * dt); } }
  }
  const inDoor = (x) => x < -HALF + 0.75;

  // ---------------------------------------------------------------- 16 fights ahead of the picture
  const MANY = 16, TICK = 1 / 12, LONGEST = 50, HEAT_W = 56, HEAT_H = 28;
  const newTrial = (blocks, homes, plan) => ({ blocks: blocks.map((b) => ({ ...b })), homes: homes.map((h) => [...h]), plan: { ...plan }, k: 0, done: false, lines: [], heat: new Float32Array(HEAT_W * HEAT_H), sum: { door: 0, time: 0, won: 0, lost: 0, spots: 0, top: 0 } });
  const blur = (a) => a.map((_, k) => { let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = (k % HEAT_W) + i, z = Math.floor(k / HEAT_W) + j; if (x >= 0 && x < HEAT_W && z >= 0 && z < HEAT_H) v += a[z * HEAT_W + x] * (i ? 1 : 2) * (j ? 1 : 2); } return v / 16; });
  // Plays on for some milliseconds. How long that takes changes nothing in the result.
  function trial(t, budget) {
    const until = performance.now() + budget;
    while (t.k < MANY && performance.now() < until) {
      const r = t.run ||= { w: newFight(t.k * 3 + 11, t.blocks, t.homes, t.plan), line: [], cells: {}, door: 0 }, w = r.w;
      for (let k = 0; k < 12 && w.phase !== DONE && w.t < LONGEST; k++) {
        fight(w, TICK); if (w.phase === CALM) continue; const { x, z } = w.me; r.line.push(x); if (inDoor(x)) r.door++;
        const cx = Math.floor(((x + 10) / 17) * HEAT_W), cz = Math.floor(((z + DEEP + 0.35) / 8.5) * HEAT_H); if (cx >= 0 && cx < HEAT_W && cz >= 0 && cz < HEAT_H) t.heat[cz * HEAT_W + cx] += TICK; const c = `${Math.round(x / 1.6)},${Math.round(z / 1.6)}`; r.cells[c] = (r.cells[c] || 0) + 1;
      }
      if (w.phase !== DONE && w.t < LONGEST) continue;
      const s = t.sum, n = r.line.length, stays = Object.values(r.cells); s.door += r.door / n; s.time += w.t; s.won += w.won ? 1 : 0; s.lost += w.phase === DONE && !w.won ? 1 : 0; s.top += Math.max(...stays) / n; s.spots += stays.filter((v) => v * TICK > 1.6).length; t.lines.push({ line: r.line, won: w.won, done: w.phase === DONE }); t.k++; t.run = null;
    }
    if (t.k >= MANY && !t.done) { t.done = true; for (const k of ['door', 'time', 'spots', 'top']) t.sum[k] /= MANY; t.heat = blur(blur(t.heat)); t.most = Math.max(...t.heat); }
  }
  // ---------------------------------------------------------------- the demo: moving things, and the tour that plays by itself
  const PLANS = ['hold, fall back, last stand', 'all run at the rabbit'], plan = (P) => ({ shape: P.plan === PLANS[0], waves: P.waves });
  const camera = new T.PerspectiveCamera(22.1, W / VIEW, 6, 70); camera.position.set(-1.2, 17.2, 22.2); camera.lookAt(-1.22, 1.0, -0.62); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const screen = (x, y, z) => GL.toScreen([x, y, z], camera, 0, 0, W, VIEW) || [-99, -99];
  const under = (mx, my, y = 0.4) => { const v = new T.Vector3((mx / W) * 2 - 1, 1 - (my / VIEW) * 2, 0.5).unproject(camera).sub(camera.position), k = (y - camera.position.y) / v.y; return [camera.position.x + v.x * k, camera.position.z + v.z * k]; };
  function init(P = { plan: PLANS[0], waves: true }) {
    const S = { t: 0, blocks: SETUP.map(thing), homes: BEARS.map((b) => [...b]), drag: null, over: null, feathers: [], tour: { k: 0, t: 0 }, rest: 0, hand: null, sight: 0, seed: 2, key: '', heat: new Uint8Array(HEAT_W * HEAT_H * 4), shown: 0, bits: [] };
    S.key = JSON.stringify(plan(P)); S.trial = newTrial(S.blocks, S.homes, plan(P)); trial(S.trial, 25); restart(S, P); return S;
  }
  function restart(S, P) { S.seed++; S.fight = newFight(S.seed * 3 + 11 - 9, S.blocks, S.homes, plan(P)); S.track = []; S.feathers.forEach((f) => (f.gone = Math.min(f.gone, 1.2))); }
  function changed(S, P) { S.before = S.trial.done ? { ...S.trial.sum } : S.before; S.trial = newTrial(S.blocks, S.homes, plan(P)); restart(S, P); }
  const TOUR = [{ wait: 13 }, { kind: 'books', to: [-4.4, 0.35], wait: 20 }, { kind: 'pouf', to: [-1.7, -1.3], wait: 1.2 }, { kind: 'cushion', to: [-1.2, 1.5], wait: 24 }];
  // Puts a thing where it fits: inside the room, off the other things.
  function settle(S, it, x, z) {
    const inX = HALF - 0.3 - (it.hx || 0.4), inZ = DEEP - 0.05 - (it.hz || 0.4); x = clamp(x, -HALF + 0.55 + (it.hx || 0.4), inX); z = clamp(z, -inZ, inZ);
    for (let n = 0; n < 4; n++) for (const b of S.blocks) if (b !== it) { const px = b.hx + (it.hx || 0.36) + 0.06 - Math.abs(x - b.x), pz = b.hz + (it.hz || 0.36) + 0.06 - Math.abs(z - b.z); if (px > 0 && pz > 0) { if (px < pz) x += Math.sign(x - b.x || 1) * px; else z += Math.sign(z - b.z || 1) * pz; } } return [clamp(x, -HALF + 0.55, inX), clamp(z, -inZ, inZ)];
  }
  function pick(S, mx, my) {
    let best = null, least = 34; S.blocks.forEach((b) => { const [x, y] = screen(b.x, b.high * 0.55, b.z), d = Math.hypot(mx - x, (my - y) * 0.9); if (d < least) { least = d; best = { block: b }; } });
    S.fight.bears.forEach((b, i) => { if (b.hp <= 0) return; const [x, y] = screen(b.x, 0.7, b.z), d = Math.hypot(mx - x, (my - y) * 0.8) + 4; if (d < least) { least = d; best = { bear: i }; } }); return best;
  }
  function update(S, dt, P, I) {
    S.t += dt; const m = I.mouse, key = JSON.stringify(plan(P)); if (key !== S.key) { S.key = key; changed(S, P); } if (!S.trial.done) trial(S.trial, 5); S.hand = null;
    if (!I.auto) {
      S.rest = 25; S.tour.k = 0; S.tour.t = 0; S.over = S.drag || (m.inside && m.y < VIEW ? pick(S, m.x, m.y) : null);
      if (m.clicked && m.y < VIEW) { S.drag = pick(S, m.x, m.y); if (S.drag) { const it = S.drag.block || S.fight.bears[S.drag.bear], [x, z] = under(m.x, m.y); S.drag.off = [it.x - x, it.z - z]; S.drag.from = [it.x, it.z]; } }
      if (S.drag) { const [x, z] = under(m.x, clamp(m.y, 0, VIEW)), at = [x + S.drag.off[0], z + S.drag.off[1]]; if (m.down) hold(S, at, dt); else drop(S, P); }
    } else {
      if (S.drag && !S.drag.tour) drop(S, P); S.over = null; S.rest -= dt;
      if (S.rest <= 0) {
        const c = S.tour, step = TOUR[c.k]; if (c.t === 0 && c.k === 0) { S.blocks = SETUP.map(thing); S.homes = BEARS.map((b) => [...b]); if (c.again) changed(S, P); c.again = true; } c.t += dt;
        if (step.kind) { const b = S.blocks.find((q) => q.kind === step.kind), up = 0.45; if (c.t < 0.9) { c.from = [b.x, b.z]; const p = screen(b.x, up, b.z), v = soft(c.t / 0.8); S.hand = [lerp(p[0] + 60, p[0], v), lerp(p[1] + 90, p[1], v), Math.min(1, c.t * 3)]; } else if (c.t < 2.6) { S.drag ||= { block: b, tour: true, from: c.from }; const v = soft((c.t - 0.9) / 1.6), at = [lerp(c.from[0], step.to[0], v), lerp(c.from[1], step.to[1], v)]; b.x = at[0]; b.z = at[1]; const p = screen(...[at[0], up + 0.35, at[1]]); S.hand = [p[0], p[1], 1]; } else if (S.drag) { [b.x, b.z] = settle(S, b, ...step.to); S.drag = null; changed(S, P); } }
        if (c.t > step.wait + (step.kind ? 2.6 : 0)) { c.k = (c.k + 1) % TOUR.length; c.t = 0; }
      }
    }
    S.sight = near(S.sight, S.drag ? 1 : 0, 9, dt); const w = S.fight; if (!S.drag) { fight(w, dt); if (w.phase > CALM && w.phase < DONE && S.track.length < w.t * 8) S.track.push(w.me.x); if (w.over > 3.2) restart(S, P); if (w.t > 70) restart(S, P); }
    for (const p of w.puffs) if (!p.seen) { p.seen = true; for (let k = 0; k < (p.big ? 9 : 3); k++) S.feathers.push({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 3.2, vy: 1.2 + Math.random() * 2.2, vz: (Math.random() - 0.5) * 3.2, r: Math.random() * TAU, s: 0.10 + Math.random() * 0.08, f: Math.random() * TAU, gone: 16 + Math.random() * 6, down: false }); }
    if (w.phase === DONE && w.won && !w.party) { w.party = true; for (let k = 0; k < 60; k++) S.bits.push({ x: w.me.x + (Math.random() - 0.5) * 3, y: 2 + Math.random(), z: w.me.z, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 3, k, life: 3 }); }
    for (const f of S.feathers) { f.gone -= dt; if (f.down) continue; f.vx *= 1 - 2.4 * dt; f.vz *= 1 - 2.4 * dt; f.vy = near(f.vy, -0.62, 3.0, dt); f.f += dt * 3.4; f.x += (f.vx + 0.55 * Math.sin(f.f)) * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.r += Math.cos(f.f) * dt * 1.4; if (f.y < 0.06) { f.y = 0.06; f.down = true; } } S.feathers = S.feathers.filter((f) => f.gone > 0); if (S.feathers.length > 330) S.feathers.splice(0, S.feathers.length - 330);
    for (const b of S.bits) { b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; b.vy -= 5 * dt; b.vx *= 1 - 1.5 * dt; b.life -= dt; } S.bits = S.bits.filter((b) => b.life > 0);
    S.warm = near(S.warm ?? 0, S.trial.done ? 1 : 0.12, 4, dt); S.shown = near(S.shown, S.trial.done ? S.trial.sum.door : S.shown, 5, dt);
  }
  function hold(S, at, dt) { const d = S.drag, v = 1 - Math.exp(-22 * dt); if (d.block) { d.block.x += (at[0] - d.block.x) * v; d.block.z += (at[1] - d.block.z) * v; } else { const b = S.fight.bears[d.bear]; b.x += (at[0] - b.x) * v; b.z += (at[1] - b.z) * v; } }
  function drop(S, P) { const d = S.drag; S.drag = null; const it = d.block || S.fight.bears[d.bear], to = settle(S, d.block || {}, it.x, it.z); if (d.block) [it.x, it.z] = to; else S.homes[d.bear] = to; if (Math.hypot(it.x - d.from[0], it.z - d.from[1]) > 0.15) changed(S, P); }

  // ---------------------------------------------------------------- shaders
  const SUN = [-0.50, 0.74, 0.45], UPSUN = `normalize(vec3(${SUN.map((v) => v.toFixed(2)).join(', ')}))`;
  const SURFACE = `${NOISE} ${BUMP} ${SHADOW} uniform float uTime, uSight, uWarm, uLift; uniform sampler2D uHeat; uniform vec4 uWall[7]; uniform vec2 uEye;
    varying vec3 vAt, vOwn, vNormal, vPaint, vTint; varying float vLight, vKind;
    float beam(vec3 p) { vec3 L = ${UPSUN}; vec3 q = p + L * ((13.0 - p.z) / L.z); vec2 w = vec2(q.x + 14.6, q.y - 15.0); float a = 0.0; for (int k = 0; k < 3; k++) { vec2 c = abs(w - vec2(float(k) * 6.3 - 1.0, 5.0)); float s = 0.35; vec2 inside = smoothstep(vec2(2.55, 5.4) + s, vec2(2.55, 5.4) - s, c); vec2 bar = smoothstep(vec2(0.0), vec2(0.30), abs(vec2(c.x, abs(mod(w.y, 3.6) - 1.8)))); a = max(a, inside.x * inside.y * min(bar.x, bar.y)); } return a; }
    float seen(vec2 p, vec2 e) { vec2 d = e - p; for (int k = 0; k < 7; k++) { vec4 b = uWall[k]; if (b.z < 0.01) continue; vec2 a0 = (b.xy - b.zw - p) / d, a1 = (b.xy + b.zw - p) / d, lo = min(a0, a1), hi = max(a0, a1); float n = max(max(lo.x, lo.y), 0.0), f = min(min(hi.x, hi.y), 1.0); if (n < f) return 0.0; } return 1.0; }
    void main() {
      vec3 N = normalize(vNormal), V = normalize(cameraPosition - vAt), base = vPaint; if (!gl_FrontFacing) N = -N; float ao = clamp(vLight, 0.0, 1.0), kind = floor(vKind + 0.5), shine = 0.05, thin = 0.10; vec3 own = vec3(0.0);
      bool floorish = vAt.y < 0.06 && N.y > 0.8;
      if (kind == 12.0) { vec2 q = floorish ? vec2(vAt.x * 0.5, vAt.z * 1.7) : vec2(vOwn.x + vOwn.y, vOwn.z * 3.0); float row = floor(q.y), g = noise(vec2(q.x * 3.0 + row * 7.0, q.y * 11.0)), gap = smoothstep(0.02, 0.05, fract(q.y)) * smoothstep(0.004, 0.012, abs(fract(q.x * 0.5 + hash(vec2(row, 1.0))) - 0.5)); base *= (0.86 + 0.2 * g) * (0.86 + 0.18 * hash(vec2(row, floor(q.x * 0.5 + hash(vec2(row, 1.0)) + 0.5)))) * (floorish ? mix(0.62, 1.0, gap) : 1.0); shine = 0.22; }
      else if (kind == 11.0) { vec2 c = vec2(vAt.x * 1.3, vAt.y * 1.3 + 0.5 * mod(floor(vAt.x * 1.3), 2.0)), q = fract(c) - 0.5; float a = atan(q.y, q.x), r = length(q); base = mix(base, base * vec3(1.02, 0.90, 0.80), smoothstep(0.02, -0.02, r - 0.12 - 0.04 * cos(a * 5.0))); }
      else if (kind == 4.0) { vec3 k = vOwn * 46.0; float weave = sin(k.x) * sin(k.y) * sin(k.z + k.x * 0.5); base *= 0.95 + 0.07 * weave + 0.10 * (noise(vOwn.xz * 7.0 + vOwn.y * 5.0) - 0.5); thin = 0.35; }
      else if (kind == 10.0) { base = vTint * (0.90 + 0.18 * noise(vOwn.xy * 40.0 + vOwn.z * 33.0)); thin = 0.40; }
      else if (kind == 1.0) shine = 0.9; else if (kind == 14.0) { base = vec3(0.0); own = mix(vec3(0.72, 0.86, 1.0), vec3(0.30, 0.56, 0.95), clamp((vAt.y - 1.8) * 0.6, 0.0, 1.0)); own = mix(own, vec3(1.0), smoothstep(0.52, 0.72, cloudy(vAt.xy * vec2(0.9, 1.6) + uTime * 0.02)) * 0.85); base = vec3(0.0); }
      float s = sunlit(vAt, N), gate = beam(vAt), d = max((dot(N, ${UPSUN}) + thin) / (1.0 + thin), 0.0);
      vec3 light = mix(vec3(0.42, 0.33, 0.30), vec3(0.50, 0.50, 0.56), N.y * 0.5 + 0.5) * ao * (0.55 + 0.45 * ao) * 1.22 + vec3(1.0, 0.80, 0.55) * d * s * (0.22 + 1.75 * gate);
      light += vec3(0.32, 0.22, 0.12) * ao * max(0.0, 1.0 - vAt.y * 0.4) * 0.35 * (0.5 + 0.5 * N.x);
      vec3 c = base * light + vec3(1.0, 0.88, 0.68) * pow(max(dot(N, normalize(${UPSUN} + V)), 0.0), 38.0) * shine * s * (0.3 + gate) * 1.3;
      if (floorish) {
        vec2 q = vec2((vAt.x + 10.0) / 17.0, (vAt.z + ${(DEEP + 0.35).toFixed(2)}) / 8.5); float h = q.y > 0.0 && q.y < 1.0 && q.x > 0.0 ? texture2D(uHeat, q).r : 0.0; h *= uWarm; float g = smoothstep(0.03, 0.9, h);
        c = mix(c, vec3(1.0, 0.20, 0.36) * 0.95, smoothstep(0.03, 0.40, h) * 0.72); c += vec3(1.0, 0.55, 0.12) * g * 1.25;
        if (uSight > 0.01 && vAt.x > -7.1) { float v = 0.0; for (int k = 0; k < 4; k++) v += seen(vAt.xz + (vec2(hash(gl_FragCoord.xy + float(k)), hash(gl_FragCoord.yx + float(k) * 3.0)) - 0.5) * 0.12, uEye) * 0.25; c = mix(c, mix(c * vec3(0.32, 0.38, 0.62), c * 1.12 + vec3(0.05, 0.035, 0.0), v), uSight * 0.85); }
      }
      c += pow(1.0 - max(dot(N, V), 0.0), 3.0) * vec3(0.60, 0.55, 0.50) * (kind == 10.0 || kind == 4.0 ? 0.30 : 0.05) * ao; if (kind == 2.0) c = vPaint * 2.6; gl_FragColor = vec4(c + own, 1.0);
    }`;
  const CARD_VERTEX = 'varying vec2 vQ; varying vec3 vC, vAt; void main() { vQ = position.xy; vC = instanceColor; vec4 p = instanceMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const FEATHER = 'varying vec2 vQ; varying vec3 vC, vAt; void main() { float y = vQ.y, w = 0.42 * sqrt(max(0.0, 1.0 - y * y)) * (0.75 - 0.35 * y) + 0.05 * sin(y * 40.0) * step(0.0, 0.9 - abs(y)); if (abs(vQ.x) > w && abs(vQ.x) > 0.05) discard; float rib = smoothstep(0.02, 0.07, abs(vQ.x)); gl_FragColor = vec4(vC * (0.80 + 0.20 * rib) * (0.88 + 0.12 * sin(vQ.y * 26.0 + abs(vQ.x) * 22.0)), 1.0); }';
  const DUST = `${NOISE} varying vec2 vQ; varying vec3 vC, vAt; void main() { float a = smoothstep(1.0, 0.0, length(vQ)); gl_FragColor = vec4(vC * a * a, 0.0); }`;

  // ---------------------------------------------------------------- the stage, built once and shared by every copy of the demo
  let stage = null; const FUR = ['#c98a4e', '#e6b15c', '#a9654a', '#6f8fc4', '#b58ac9', '#e08fa0'], PILLOWS = ['#fff4e0', '#ff8f7f', '#8fd6c0', '#ffd36a', '#b9a8ee'];
  function build(art) {
    const film = Levels.studio({ shadow: matchMedia('(pointer: coarse)').matches ? 1024 : 2048 }), heat = new T.DataTexture(new Uint8Array(HEAT_W * HEAT_H * 4), HEAT_W, HEAT_H); heat.minFilter = heat.magFilter = T.LinearFilter;
    const wall = new Float32Array(28), u = { uTime: { value: 0 }, uWind: { value: 0.55 }, uShadow: { value: null }, uShadowView: { value: new T.Matrix4() }, uShadowSize: { value: film.shadowSize }, uHeat: { value: heat }, uWarm: { value: 0 }, uSight: { value: 0 }, uLift: { value: 0 }, uWall: { value: wall }, uEye: { value: new T.Vector2(-7.35, 0) } };
    const scene = new T.Scene(), skin = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SURFACE, uniforms: u, side: T.DoubleSide }), add = (m) => { m.frustumCulled = false; scene.add(m); return m; }, one = (k) => add(new T.Mesh(art[k].geo, skin)), crew = (k, n) => { const m = add(new T.InstancedMesh(art[k].geo, skin, n)); for (let i = 0; i < n; i++) m.setColorAt(i, new T.Color(1, 1, 1)); return m; };
    const sky = add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }', fragmentShader: 'varying vec2 vUv; void main() { vec2 p = vUv - vec2(0.42, 0.55); gl_FragColor = vec4(mix(vec3(0.34, 0.52, 0.56), vec3(0.070, 0.135, 0.175), smoothstep(0.05, 0.75, length(p * vec2(1.0, 0.8)))), 1.0); }' }))); sky.renderOrder = -5;
    const G = { film, u, scene, art, heat, sky, wall, room: one('room'), rabbit: one('rabbit'), paws: crew('paw', 2), feet: crew('foot', 2), bears: crew('bear', 6), bearpaws: crew('bearpaw', 12), bearfeet: crew('bearfoot', 12), pillows: crew('pillow', 24), covers: Object.fromEntries(Object.keys(KINDS).map((k) => [k, one(k)])) };
    const plane = new T.PlaneGeometry(2, 2), cards = (fragmentShader, n, more) => { const m = add(new T.InstancedMesh(plane, new T.ShaderMaterial({ vertexShader: CARD_VERTEX, fragmentShader, side: T.DoubleSide, ...more }), n)); for (let i = 0; i < n; i++) m.setColorAt(i, new T.Color(1, 1, 1)); return m; };
    G.feathers = cards(FEATHER, 400, {}); G.dust = cards(DUST, 150, OVER); G.dust.renderOrder = 6;
    const sun = (G.sun = new T.OrthographicCamera(-11.5, 11.5, 7.6, -7.6, 1, 60)); sun.position.set(...SUN).multiplyScalar(30); sun.position.x -= 1.2; sun.lookAt(-1.2, 0, 0); sun.updateMatrixWorld(); sun.updateProjectionMatrix(); u.uShadowView.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); return G;
  }
  const M = new T.Matrix4(), J = new T.Matrix4(), Q = new T.Object3D(), hue = new T.Color();
  // One toy: its body, and the paws and feet that hang on it.
  function toy(G, a, i, size, t, who) {
    const swing = a.moving && a.hp > 0 ? Math.sin(a.step * 5.0) : 0, out = a.hp <= 0 ? soft((a.out ?? 1) / 0.45) : 0, hop = Math.abs(swing) * 0.10 + (a.hp <= 0 ? Math.sin(Math.min(1, (a.out ?? 1) / 0.45) * Math.PI) * 0.7 : 0), shake = a.hit > 0 ? Math.sin(a.hit * 60) * 0.12 : 0, low = a.duck ? 0.82 : 1;
    Q.position.set(a.x, hop + (a.lift || 0) + 0.22 * out, a.z); Q.rotation.set(-1.45 * out - 0.12 * Math.sin((a.throw || 0) * 9), a.dir, shake + 0.05 * swing, 'YXZ'); Q.scale.set(size, size * low * (1 + 0.02 * Math.sin(t * 3 + i)), size); Q.updateMatrix(); const base = Q.matrix.clone(), up = (a.throw || 0) / 0.34;
    const limb = (mesh, joint, k, side, angle) => { J.makeRotationX(angle); if (side < 0) J.premultiply(M.makeScale(-1, 1, 1)); M.makeTranslation(side * joint[0], joint[1], joint[2]).multiply(J).premultiply(base); mesh.setMatrixAt(k, M); };
    const [arms, legs] = who === 'rabbit' ? [G.paws, G.feet] : [G.bearpaws, G.bearfeet], aj = G.art[who === 'rabbit' ? 'paw' : 'bearpaw'].joint, lj = G.art[who === 'rabbit' ? 'foot' : 'bearfoot'].joint;
    for (const s of [1, -1]) { const k = i * 2 + (s > 0 ? 0 : 1); limb(legs, lj, k, s, s * swing * 0.8 - out * 0.9); limb(arms, aj, k, s, s > 0 && up > 0 ? -2.6 * up : -s * swing * 0.7 - out * 1.6 + (a.cheer ? -2.4 + 0.3 * Math.sin(t * 9 + s) : 0)); } return base;
  }
  const flat = (m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
  function pose(G, S) {
    const { u } = G, w = S.fight, t = S.t; u.uTime.value = t; u.uWarm.value = S.warm; u.uSight.value = S.sight; G.wall.fill(0); [...WALLS, ...S.blocks.filter((b) => b.tall)].forEach((b, k) => G.wall.set([b.x, b.z, b.hx, b.hz], k * 4));
    const heat = S.trial.done ? S.trial.heat : null, most = S.trial.most || 1; for (let k = 0; k < HEAT_W * HEAT_H; k++) { const v = heat ? Math.min(255, Math.sqrt(heat[k] / most) * 255) : S.heat[k * 4]; S.heat[k * 4] = near(S.heat[k * 4], v, 6, 0.03); G.heat.image.data[k * 4] = S.heat[k * 4]; } G.heat.needsUpdate = true;
    for (const b of S.blocks) { const held = S.drag?.block === b, m = G.covers[b.kind]; b.lift = near(b.lift ?? 0, held ? 0.55 : 0, 14, 0.016); m.position.set(b.x, b.lift, b.z); m.rotation.set(0, 0, held ? 0.06 * Math.sin(t * 6) : 0); m.scale.setScalar(1 + b.lift * 0.08); }
    const me = w.me; me.duck = !me.moving && w.phase > CALM && w.phase < DONE && (me.throw || 0) <= 0 && w.all.some((b) => !b.tall && Math.hypot(Math.max(0, Math.abs(me.x - b.x) - b.hx), Math.max(0, Math.abs(me.z - b.z) - b.hz)) < 0.7); me.out = me.hp <= 0 ? w.over : 0; me.cheer = w.phase === DONE && w.won; const base = toy(G, me, 0, 1.36, t, 'rabbit'); G.rabbit.matrixAutoUpdate = false; G.rabbit.matrix.copy(base); G.rabbit.matrixWorldNeedsUpdate = true;
    w.bears.forEach((b, i) => { b.lift = near(b.lift ?? 0, S.drag?.bear === i ? 0.6 : 0, 14, 0.016); b.cheer = w.phase === DONE && !w.won; G.bears.setMatrixAt(i, toy(G, b, i, 1.24, t, 'bear')); hue.set(FUR[i]); if (b.hit > 0) hue.lerp(new T.Color(1, 1, 1), b.hit * 2); for (const [m, k] of [[G.bears, i], [G.bearpaws, i * 2], [G.bearpaws, i * 2 + 1], [G.bearfeet, i * 2], [G.bearfeet, i * 2 + 1]]) m.setColorAt(k, hue); }); [G.bears, G.bearpaws, G.bearfeet, G.paws, G.feet].forEach(flat);
    let n = 0; for (const s of w.shots) { if (n >= 24) break; const v = Math.min(1, s.t); Q.position.set(lerp(s.x0, s.x1, v), 0.95 + Math.sin(v * Math.PI) * Math.min(1.5, s.long * 1.5) - 0.2 * v, lerp(s.z0, s.z1, v)); Q.rotation.set(t * 9 + n, t * 7, 0); Q.scale.setScalar(1.15); Q.updateMatrix(); G.pillows.setMatrixAt(n, Q.matrix); G.pillows.setColorAt(n++, hue.set(PILLOWS[s.hue])); } G.pillows.count = n; flat(G.pillows);
    n = 0; for (const f of S.feathers) { Q.position.set(f.x, f.y, f.z); Q.rotation.set(f.down ? -Math.PI / 2 : -0.7 + 0.8 * Math.sin(f.f), f.down ? 0 : f.r, f.r); Q.scale.setScalar(f.s * 1.25 * Math.min(1, f.gone)); Q.updateMatrix(); G.feathers.setMatrixAt(n, Q.matrix); G.feathers.setColorAt(n++, hue.setRGB(0.95, 0.92, 0.88)); }
    for (const b of S.bits) { Q.position.set(b.x, b.y, b.z); Q.rotation.set(t * 5 + b.k, b.k, t * 4); Q.scale.set(0.09, 0.14, 0.1); Q.updateMatrix(); if (n < 400) { G.feathers.setMatrixAt(n, Q.matrix); G.feathers.setColorAt(n++, hue.set(PILLOWS[1 + (b.k % 4)])); } } G.feathers.count = n; flat(G.feathers);
    n = 0; const dot = (x, y, z, s, r, g, b) => { Q.position.set(x, y, z); Q.rotation.set(-0.6, 0, 0); Q.scale.setScalar(s); Q.updateMatrix(); G.dust.setMatrixAt(n, Q.matrix); G.dust.setColorAt(n++, hue.setRGB(r, g, b)); };
    for (let k = 0; k < 70; k++) { const a = U.hash(k, 1), b = U.hash(k, 2), c = U.hash(k, 3); dot(-6.5 + 13 * ((a + t * 0.006) % 1), 0.5 + 3.2 * ((b + t * 0.012) % 1), -3.5 + 7 * c, 0.035, 0.55, 0.44, 0.28); } for (const p of w.puffs) { const age = (p.age = (p.age || 0) + 0.016); if (p.big && age < 0.25 && n < 140) dot(p.x, 0.85, p.z + 0.2, 0.5 + age * 3, 0.9 * (1 - age * 4), 0.8 * (1 - age * 4), 0.6 * (1 - age * 4)); } G.dust.count = n; flat(G.dust);
  }
  function render(ctx, G) { G.film.shoot(ctx, G.scene, camera, 0, 0, W, VIEW, { glow: 0.32, cut: 1.05, light: 1.0, edge: 0.35, before(r, dark) { G.dust.visible = G.sky.visible = false; G.u.uShadow.value = null; r.setRenderTarget(dark); r.render(G.scene, G.sun); G.dust.visible = G.sky.visible = true; G.u.uShadow.value = dark.depthTexture; } }); }

  // ---------------------------------------------------------------- the lines below: where the rabbit stands, second by second
  const NAMES = ['reading the room', 'they hold', 'they fall back', 'last stand', ''];
  function chart(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, H - VIEW); const x0 = 66, x1 = W - 172, y0 = VIEW + 32, y1 = H - 24, X = (t) => lerp(x0, x1, Math.min(1, t / LONGEST)), Y = (x) => lerp(y1, y0, clamp((x + 8.6) / 13.6, 0, 1)), door = Y(-HALF + 0.75), t = S.trial;
    U.text(ctx, 'Where the rabbit stands in 16 fights', 12, VIEW + 20, C.ink, 14.5); ctx.fillStyle = C.bad + '26'; ctx.fillRect(x0, door, x1 - x0, y1 - door + 3); ctx.fillStyle = C.grid; ctx.fillRect(x0, y0, x1 - x0, 1); ctx.fillStyle = C.line; ctx.fillRect(x0, y1 + 3, x1 - x0, 1);
    U.text(ctx, 'tent', 12, y0 + 7, C.mute, 13); U.text(ctx, 'rug', 12, (y0 + door) / 2 + 5, C.mute, 13); U.text(ctx, 'door', 12, y1, C.bad, 13); for (const s of [0, 25, 50]) U.text(ctx, `${s} s`, X(s), H - 7, C.mute, 12, s ? (s === 50 ? 'right' : 'center') : 'left');
    const g = ctx.createLinearGradient(0, y1, 0, y0); g.addColorStop(0, C.bad); g.addColorStop(0.16, C.bad); g.addColorStop(0.24, C.yellow); g.addColorStop(0.5, C.good); ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.strokeStyle = g; ctx.globalAlpha = 0.62;
    t.lines.forEach((l, k) => { ctx.beginPath(); for (let i = 0; i < l.line.length; i += 4) { const y = Y(l.line[i]) + (k - 7.5) * 0.45; i ? ctx.lineTo(X(i * TICK + 2.2), y) : ctx.moveTo(X(2.2), y); } ctx.stroke(); if (l.done) U.circle(ctx, X(l.line.length * TICK + 2.2), Y(l.line[l.line.length - 1]) + (k - 7.5) * 0.45, 3, l.won ? C.good : C.bad); }); ctx.globalAlpha = 1;
    if (S.track.length > 1) { ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.beginPath(); S.track.forEach((x, i) => { const px = X(2.2 + i / 8), y = Y(x); i ? ctx.lineTo(px, y) : ctx.moveTo(px, y); }); ctx.stroke(); U.circle(ctx, X(2.2 + S.track.length / 8), Y(S.track[S.track.length - 1]), 4.5, C.ink); }
    const s = t.sum, px = W - 154, row = (y, big, small, color) => { U.text(ctx, big, px, y, color, 20); const at = px + ctx.measureText(big).width + 7; U.text(ctx, small, at, y, C.mute, 12.5); }; if (!t.done) { U.text(ctx, `fight ${Math.min(MANY, t.k + 1)} of ${MANY}`, px, VIEW + 54, C.mute, 14); return; }
    const pct = Math.round(S.shown * 100); row(VIEW + 48, `${pct}%`, 'in the door', pct > 50 ? C.bad : pct > 25 ? C.yellow : C.good); row(VIEW + 78, s.spots.toFixed(1), 'places used', s.spots < 2.2 ? C.yellow : C.good); const end = s.won + s.lost; row(VIEW + 108, `${end}`, `of ${MANY} finish`, end < 8 ? C.yellow : C.good);
  }
  function draw(ctx, S, P, w, h) {
    ctx.fillStyle = '#d9b48c'; ctx.fillRect(0, 0, w, h); const art = Levels.load('fort'); if (!art || !GL.ok()) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h); U.text(ctx, GL.ok() ? 'The toys are waking up' : 'WebGL is not available in this browser', W / 2, VIEW / 2, C.ink, 14, 'center'); chart(ctx, S); return; }
    stage ||= build(art); pose(stage, S); render(ctx, stage); const f = S.fight, s = S.trial.sum, t = S.trial, door = s.door, still = !S.drag && f.phase < DONE;
    if (S.over && !S.drag) { const it = S.over.block || f.bears[S.over.bear], [x, y] = screen(it.x, 0, it.z); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 34, 17, 0, 0, TAU); ctx.stroke(); }
    if (still && f.me.hp > 0 && f.phase > CALM) { const [x, y] = screen(f.me.x, 2.62, f.me.z), v = f.me.hp / f.me.max; ctx.fillStyle = '#101112b0'; ctx.beginPath(); ctx.roundRect(x - 18, y - 4, 36, 7, 3.5); ctx.fill(); ctx.fillStyle = v > 0.35 ? C.good : C.bad; ctx.beginPath(); ctx.roundRect(x - 16.5, y - 2.5, 33 * v, 4, 2); ctx.fill(); }
    if (S.drag) pill(ctx, 'dark: hidden from the door', W / 2, 10, C.blue, { align: 'center', size: 15 }); else pill(ctx, f.phase === DONE ? (f.won ? 'all clear' : 'the bears win') : NAMES[f.phase] === 'they hold' && !f.plan.shape ? 'they all run at once' : NAMES[f.phase], W / 2, 10, [C.ink, C.yellow, C.blue, C.bad, f.won ? C.good : C.bad][f.phase], { align: 'center', size: 15 });
    chart(ctx, S); if (S.hand) { ctx.globalAlpha = S.hand[2]; U.pointer(ctx, S.hand[0], S.hand[1]); ctx.globalAlpha = 1; }
    const pct = Math.round(door * 100), color = !t.done ? C.ink : door > 0.5 ? C.bad : s.spots < 2.2 ? C.yellow : C.good; U.captions = [{ color, caption: !t.done ? 'The same fight is being played 16 times with the room as it is now.' : door > 0.5 ? `The door is the best place in this fight: the rabbit spends ${pct}% of it there. Drag something to hide behind to the near end of the rug.` : s.top > 0.65 ? `The rabbit comes in, then stays in one place for ${Math.round(s.top * 100)}% of the fight. Give it a second and a third place further in.` : `${pct}% in the door and ${s.spots.toFixed(1)} places used. The fight moves through the room and changes as it goes.` }];
  }

  define('encounter-design', {
    h: H, fidelity: 'playable', play: { controls: 'drag a cushion or a bear', tap: 'Tap' },
    params: [{ k: 'plan', label: 'The bears', type: 'select', options: PLANS, v: PLANS[0] }, { k: 'waves', label: 'Three of them join in later', type: 'bool', v: true }],
    hint: 'The rabbit wants to clear the room. It looks for a place where it can hit somebody and few can hit it. In the first room that is the door. Drag the books to the near end of the rug and watch the glow move inside. While you drag, dark floor is what nobody in the door can see. Then add a second and a third place further in, move the bears, or let them all run at the rabbit. The lines below show every second of 16 fights: flat at the bottom is a fight in the door, a climb is a fight that goes somewhere.',
    modelNote: 'The rabbit and the bears are simple made-up players. The rabbit weighs who it can hit, who can hit it and how far it has to run in the open. Real players also get curious, bored and brave. Use a model like this to find the obvious safe spot, then watch people play.',
    init, update, draw,
  });
})();
