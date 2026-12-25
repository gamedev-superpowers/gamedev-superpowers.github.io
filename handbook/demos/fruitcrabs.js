// needs: glow
// Lethality and hits to kill: hermit crabs that wear fruit come out of the sea for your sandcastle, and you swipe to cut
// the fruit open. The health bar is chopped into pieces as long as your blade's damage, so the number of pieces is the
// number of hits. The fruit is really cut: along your swipe, through a shape that is painted all the way inside.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT, pill } = Glow;
  const W = U.W, VIEW = 392, PANEL = 206, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the rules. The picture and the bot's averages use the same code
  const BLADES = [{ name: 'Spoon', hit: 6 }, { name: 'Knife', hit: 20 }, { name: 'Sharp knife', hit: 26 }, { name: 'Sword', hit: 36 }];
  const TOWERS = 4, LEAST = 10, MOST = 80;
  // The three settings. A claw stays up for `wind` seconds, `again` is how often a crab strikes back after a cut.
  const MODES = [
    { name: 'Normal', health: 1, towers: 1, wind: 0.8, again: 0.35 },
    { name: 'Twice the health', health: 2, towers: 1, wind: 0.8, again: 0.35 },
    { name: 'Bolder, hits harder', health: 1, towers: 2, wind: 0.62, again: 0.75 },
  ];
  const hitsFor = (health, hit) => Math.ceil(health / hit);
  const newFight = (health) => ({ hp: health, max: health, mode: 'walk', t: 0, wait: 1.2, cuts: 0, time: 0 });
  const go = (f, mode, wait) => { f.mode = mode; f.t = 0; f.wait = wait; };
  function stepFight(f, dt, rule, random) {
    f.t += dt; if (f.mode !== 'walk' && f.mode !== 'open') f.time += dt;
    if (f.t < f.wait) return null;
    if (f.mode === 'walk') go(f, 'idle', 0.7 + random() * 0.6);
    else if (f.mode === 'guard') { if (random() < rule.again) go(f, 'wind', rule.wind); else go(f, 'idle', 1 + random()); }
    else if (f.mode === 'idle') go(f, 'wind', rule.wind);
    else if (f.mode === 'wind') { go(f, 'snap', 0.5); return 'pinch'; }
    else if (f.mode === 'snap') go(f, 'idle', 0.8 + random() * 0.8);
    return null;
  }
  // A cut stops a raised claw. After a cut that does not open it, the crab hides behind its claws for a moment.
  function cut(f, hit) {
    if (f.mode === 'walk' || f.mode === 'open') return null;
    if (f.mode === 'guard') return 'clang';
    f.hp -= hit; f.cuts++;
    if (f.hp <= 0) { go(f, 'open', 1e9); return 'open'; }
    const stopped = f.mode === 'wind'; go(f, 'guard', 0.5); return stopped ? 'stop' : 'cut';
  }
  // What the bot does: it waits for an opening, needs time to react and misses some of the raised claws.
  function botWants(f, bot, dt, random) {
    if (f.mode !== bot.saw) { bot.saw = f.mode; bot.wait = f.mode === 'wind' ? (random() < 0.3 ? 9 : 0.22 + random() * 0.2) : 0.2 + random() * 0.35; }
    bot.wait -= dt; return bot.wait <= 0 && (f.mode === 'idle' || f.mode === 'wind');
  }
  function average(health, hit, mode) {
    const random = U.rng(5), rule = MODES[mode]; let time = 0, lost = 0; const n = 200;
    for (let k = 0; k < n; k++) {
      const f = newFight(health * rule.health), bot = { saw: '', wait: 0 }; let swing = 0;
      while (f.mode !== 'open') { if (stepFight(f, 1 / 30, rule, random) === 'pinch') lost += rule.towers; if (swing > 0) { swing -= 1 / 30; if (swing <= 0) { cut(f, hit); bot.saw = ''; } } else if (botWants(f, bot, 1 / 30, random)) swing = 0.17; }
      time += f.time;
    }
    return { time: time / n, lost: lost / n };
  }

  // ---------------------------------------------------------------- shapes
  const KINDS = [{ name: 'melon', axes: [1.16, 0.96, 0.96] }, { name: 'orange', axes: [0.98, 0.94, 0.98] }, { name: 'dragon fruit', axes: [0.94, 1.12, 0.94] }, { name: 'kiwi', axes: [1.16, 0.92, 0.94] }];
  const JUICE = [light('#ff2f3d', 1.0), light('#ff9a1c', 1.1), light('#ff5fae', 1.0), light('#9be03a', 0.9)];
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  // A solid is three lists: places, normals, and where each point was in the whole fruit. inside marks the cut faces.
  function wholeFruit({ axes }) {
    const ball = new T.SphereGeometry(1, 52, 34).toNonIndexed(), p = ball.attributes.position, solid = { at: [], normal: [], inside: [] }, n = V();
    for (let i = 0; i < p.count; i++) {
      solid.at.push(p.getX(i) * axes[0], p.getY(i) * axes[1], p.getZ(i) * axes[2]);
      n.set(p.getX(i) / axes[0], p.getY(i) / axes[1], p.getZ(i) / axes[2]).normalize(); solid.normal.push(n.x, n.y, n.z); solid.inside.push(0);
    }
    return solid;
  }
  // Cuts a solid with the plane n·p = d and closes both halves with a flat face.
  function slice(solid, n, d) {
    const parts = [0, 1].map(() => ({ at: [], normal: [], inside: [] })), rim = [], { at, normal, inside } = solid;
    const add = (part, v) => { part.at.push(v[0], v[1], v[2]); part.normal.push(v[3], v[4], v[5]); part.inside.push(v[6]); };
    for (let i = 0; i < inside.length; i += 3) {
      const tri = [0, 1, 2].map((k) => { const j = (i + k) * 3; return [at[j], at[j + 1], at[j + 2], normal[j], normal[j + 1], normal[j + 2], inside[i + k]]; });
      const off = tri.map((v) => v[0] * n.x + v[1] * n.y + v[2] * n.z - d);
      for (const side of [0, 1]) {
        const s = side ? -1 : 1, poly = [];
        for (let k = 0; k < 3; k++) {
          const a = off[k] * s, b = off[(k + 1) % 3] * s;
          if (a >= 0) poly.push(tri[k]);
          if (a >= 0 !== b >= 0) { const u = a / (a - b), v = tri[k].map((q, j) => q + (tri[(k + 1) % 3][j] - q) * u); poly.push(v); if (!side) rim.push(v); }
        }
        for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) add(parts[side], v);
      }
    }
    if (rim.length < 3) return [solid];
    const mid = [0, 1, 2].map((k) => rim.reduce((sum, v) => sum + v[k], 0) / rim.length), e = V().crossVectors(n, Math.abs(n.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), g = V().crossVectors(n, e);
    const round = rim.map((v) => { const q = [v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]]; return [Math.atan2(q[0] * g.x + q[1] * g.y + q[2] * g.z, q[0] * e.x + q[1] * e.y + q[2] * e.z), v]; }).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
    round.forEach((v, k) => {
      const w = round[(k + 1) % round.length];
      for (const side of [0, 1]) for (const q of side ? [mid, v, w] : [mid, w, v]) add(parts[side], [q[0], q[1], q[2], ...(side ? [n.x, n.y, n.z] : [-n.x, -n.y, -n.z]), 1]);
    });
    return parts.filter((part) => part.inside.length > 3);
  }
  function geometryOf({ at, normal, inside }, middle = V()) {
    const geo = new T.BufferGeometry(), place = new Float32Array(at.length);
    for (let i = 0; i < at.length; i += 3) { place[i] = at[i] - middle.x; place[i + 1] = at[i + 1] - middle.y; place[i + 2] = at[i + 2] - middle.z; }
    geo.setAttribute('position', new T.BufferAttribute(place, 3)); geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3));
    geo.setAttribute('own', new T.BufferAttribute(new Float32Array(at), 3)); geo.setAttribute('inside', new T.BufferAttribute(new Float32Array(inside), 1));
    return geo;
  }
  function measure({ at }) {
    let volume = 0; const middle = V();
    for (let i = 0; i < at.length; i += 9) {
      const v = (at[i] * (at[i + 4] * at[i + 8] - at[i + 5] * at[i + 7]) + at[i + 1] * (at[i + 5] * at[i + 6] - at[i + 3] * at[i + 8]) + at[i + 2] * (at[i + 3] * at[i + 7] - at[i + 4] * at[i + 6])) / 6;
      volume += v; for (let k = 0; k < 3; k++) middle.setComponent(k, middle.getComponent(k) + v * (at[i + k] + at[i + 3 + k] + at[i + 6 + k]) / 4);
    }
    return { volume, middle: middle.divideScalar(volume || 1) };
  }

  // A horn: a tube that bends and gets thinner. Legs, claws, stalks and leaves are horns.
  function horn(solid, from, way, length, r0, r1, bend, tint, { n = 8, rings = 8, flat = 1, belly = 0 } = {}) {
    const right = V().crossVectors(way, bend).normalize(), p = from.clone(), dir = way.clone().normalize(), loops = [];
    for (let j = 0; j <= rings; j++) {
      const u = j / rings, r = lerp(r0, r1, u) + belly * Math.sin(u * Math.PI), up = V().crossVectors(right, dir).normalize(), loop = [];
      for (let k = 0; k < n; k++) { const a = k / n * TAU, out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a) * flat).normalize(); loop.push([p.clone().addScaledVector(up, Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r * flat).toArray(), out.toArray()]); }
      loops.push(loop); p.addScaledVector(dir, length / rings); dir.addScaledVector(bend, 1 / rings).normalize();
    }
    const paint = (j) => (Array.isArray(tint[0]) ? tint[Math.min(tint.length - 1, Math.floor(j / rings * tint.length))] : tint);
    for (let j = 0; j < rings; j++) for (let k = 0; k < n; k++) { const a = loops[j][k], b = loops[j][(k + 1) % n], c = loops[j + 1][(k + 1) % n], d = loops[j + 1][k]; for (const q of [a, b, c, a, c, d]) solid.push(q[0], q[1], paint(j), 0); }
    for (let k = 1; k + 1 < n; k++) { const e = loops[rings], b = loops[0]; for (const q of [e[0], e[k], e[k + 1]]) solid.push(q[0], dir.toArray(), paint(rings - 1), 0); for (const q of [b[0], b[k + 1], b[k]]) solid.push(q[0], way.clone().negate().toArray(), paint(0), 0); }
    return solid;
  }
  function blob(solid, x, y, z, rx, ry, rz, tint, under = tint) {
    const ball = new T.SphereGeometry(1, 18, 12).toNonIndexed().attributes.position, n = V();
    for (let i = 0; i < ball.count; i++) { n.set(ball.getX(i) / rx, ball.getY(i) / ry, ball.getZ(i) / rz).normalize(); solid.push([x + ball.getX(i) * rx, y + ball.getY(i) * ry, z + ball.getZ(i) * rz], n.toArray(), ball.getY(i) < -0.25 ? under : tint, 0); }
    return solid;
  }
  const RED = light('#e2452b'), DEEP = light('#a82a22'), PALE = light('#ffc9a0'), INK = light('#0e0a10'), WHITE = light('#fffaf0');
  const SAND = light('#dcb277'), GREEN = light('#5da83a'), LEAF = light('#2f7d35');
  const shapes = {
    body: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.46, 0.30, 0.36, RED, PALE); for (const k of [-1, 1]) { horn(s, V(k * 0.10, 0.02, 0.30), V(k * 0.4, -0.2, 1), 0.34, 0.03, 0.008, V(k * 0.3, 0.5, -0.3), DEEP); horn(s, V(k * 0.24, 0.06, 0.26), V(k * 0.6, 0.6, 0.8), 0.62, 0.022, 0.006, V(k * 0.6, -0.7, 0.2), DEEP); } for (let k = 0; k < 7; k++) blob(s, (k - 3) * 0.1, 0.26 - Math.abs(k - 3) * 0.018, 0.12, 0.03, 0.03, 0.03, PALE); return s; },
    stalk: () => { const s = horn(new Glow.Solid(), V(), V(0, 1, 0.15), 0.42, 0.055, 0.045, V(0, 0, 0.1), RED); return blob(s, 0, 0.5, 0.06, 0.135, 0.15, 0.135, WHITE); },
    pupil: () => blob(new Glow.Solid(), 0, 0, 0.045, 0.066, 0.078, 0.10, INK),
    lid: () => blob(new Glow.Solid(), 0, 0, 0, 0.145, 0.10, 0.145, RED),
    arm: () => horn(new Glow.Solid(), V(), V(1, 0.1, 0), 0.62, 0.085, 0.10, V(0.0, 0.5, 0), [DEEP, RED, RED]),
    palm: () => { const s = blob(new Glow.Solid(), 0.26, 0, 0, 0.36, 0.27, 0.19, RED); horn(s, V(0.44, -0.10, 0), V(1, -0.32, 0), 0.52, 0.13, 0.012, V(0, 1.0, 0), [RED, RED, PALE, WHITE], { flat: 0.75 }); for (let k = 0; k < 5; k++) blob(s, 0.06 + k * 0.1, 0.24 - k * k * 0.008, 0, 0.035, 0.05, 0.035, PALE); return s; },
    finger: () => horn(new Glow.Solid(), V(), V(1, 0.55, 0), 0.54, 0.12, 0.012, V(0.1, -1.35, 0), [RED, RED, PALE, WHITE], { flat: 0.75 }),
    thigh: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.075, 0.06, V(0, 0.001, 0), [RED, RED, DEEP]),
    shin: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.06, 0.008, V(0, 0.001, 0), [DEEP, RED, PALE]),
  };
  const TOPS = [
    () => horn(horn(new Glow.Solid(), V(0, -0.03, 0), V(0.1, 1, 0), 0.34, 0.05, 0.03, V(1.4, -0.6, 0.6), GREEN), V(0.05, 0.12, 0), V(1, 0.3, 0.3), 0.3, 0.02, 0.008, V(-0.6, 0.8, -1), GREEN),
    () => horn(horn(new Glow.Solid(), V(0, -0.05, 0), V(0, 1, 0), 0.14, 0.04, 0.035, V(0.3, 0, 0), light('#7a5a34')), V(0, 0.05, 0), V(1, 0.5, 0.3), 0.6, 0.02, 0.01, V(0.1, -0.8, 0), LEAF, { flat: 7, belly: 0.022, rings: 10 }),
    () => { const s = new Glow.Solid(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; horn(s, V(Math.cos(a) * 0.12, -0.12, Math.sin(a) * 0.12), V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4), 0.5 + (k % 3) * 0.09, 0.045, 0.006, V(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9), [light('#ff4f9c'), light('#c8d84a'), GREEN, GREEN], { flat: 1.7, n: 6 }); } return s; },
    () => blob(new Glow.Solid(), 0, -0.02, 0, 0.12, 0.06, 0.12, light('#5b4326')),
  ];
  function tower() {
    const s = new Glow.Solid(); s.turned([[0.33, 0], [0.31, 0.1], [0.27, 0.62], [0.33, 0.68], [0.34, 0.82], [0.0, 0.82]], 16, SAND, { smooth: false });
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; s.move(Math.cos(a) * 0.27, 0.88, Math.sin(a) * 0.27, -a).box(0, 0, 0, 0.12, 0.16, 0.13, SAND, { bevel: 0.02 }); }
    return s.move();
  }
  function castleBase() {
    const s = new Glow.Solid(); s.turned([[1.18, -0.02], [1.0, 0.13], [0.86, 0.2], [0, 0.22]], 26, SAND, { wobble: (k) => 1 + 0.05 * Math.sin(k * 2.1) + 0.03 * Math.sin(k * 5.7) });
    for (const [x, z, w, turn] of [[0, 0.52, 0.8, 0], [0, -0.52, 0.8, 0], [0.52, 0, 0.8, Math.PI / 2], [-0.52, 0, 0.8, Math.PI / 2]]) { s.move(x, 0.36, z, turn).box(0, 0, 0, w, 0.42, 0.16, SAND, { bevel: 0.03 }); for (let k = -1; k < 2; k++) s.box(k * 0.22, 0.26, 0, 0.11, 0.12, 0.15, SAND, { bevel: 0.02 }); }
    s.move(0, 0.3, 0.605).box(0, 0.0, 0, 0.26, 0.34, 0.04, light('#8a6238'), { bevel: 0.06 });
    return s.move();
  }
  function parasol() {
    const s = new Glow.Solid(), n = 8, white = light('#fff6e8'), red = light('#ff5647');
    s.turned([[0.045, -0.4], [0.04, 3.1]], 8, white);
    for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) {
      const at = (q, u) => { const a = q / n * TAU, r = 1.75 * u; return [Math.cos(a) * r, 3.15 - 0.72 * u * u - 0.06 * Math.sin(((q % 1) || 0) * Math.PI) * u, Math.sin(a) * r]; };
      for (let q = 0; q < 3; q++) { const a = k + q / 3, b = k + (q + 1) / 3; s.middle = [0, 0.4, 0]; s.face([at(a, j / 4), at(b, j / 4), at(b, (j + 1) / 4), at(a, (j + 1) / 4)].filter((p, i, all) => all.findIndex((r) => Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]) < 1e-5) === i), k % 2 ? white : red); }
    }
    s.middle = [0, 0, 0]; blob(s, 0, 3.2, 0, 0.09, 0.09, 0.09, white);
    return s;
  }
  function bucket() { const s = new Glow.Solid(); s.turned([[0.3, 0], [0.42, 0.62], [0.46, 0.62], [0.46, 0.7], [0.41, 0.7], [0.3, 0.08], [0, 0.08]], 20, [light('#2f9bd8'), light('#ffd23c'), light('#ffd23c'), light('#ffd23c'), light('#1c6d9c'), light('#1c6d9c')]); horn(s, V(-0.44, 0.66, 0), V(-0.2, -0.3, 1), 1.35, 0.02, 0.02, V(2.6, 0.1, -2.2), WHITE, { rings: 16 }); return s; }
  function starfish() { const s = new Glow.Solid(), tint = light('#ff8a3c'); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; horn(s, V(0, 0.03, 0), V(Math.cos(a), 0.05, Math.sin(a)), 0.36, 0.1, 0.02, V(0, -0.15, 0), tint, { flat: 1.2 }); } return s; }
  // Palm leaves above the picture. Only their shadow is ever seen.
  function palm() {
    const s = new Glow.Solid();
    for (let f = 0; f < 6; f++) { const a = f / 6 * TAU + 0.3; for (let k = 0; k < 26; k++) { const u = k / 26, r = 0.3 + u * 3.4, y = 0.5 * Math.sin(u * 2.4) - u * u * 1.3, long = 0.95 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14)); for (const side of [-1, 1]) { const b = a + side * 0.95, x = Math.cos(a) * r, z = Math.sin(a) * r; s.face([[x, y, z], [x + Math.cos(a) * 0.09, y, z + Math.sin(a) * 0.09], [x + Math.cos(b) * long, y - 0.25 * long, z + Math.sin(b) * long]], LEAF); } } }
    return s;
  }
  function bladeShape(k) {
    const s = new Glow.Solid(), steel = light('#dfe8ee'), wood = light('#7a4426'), edge = light('#ffffff');
    if (k === 0) { blob(s, -0.20, 0, 0, 0.24, 0.05, 0.155, steel); horn(s, V(-0.4, 0, 0), V(-1, 0, 0), 1.5, 0.028, 0.05, V(0, 0.12, 0), steel, { flat: 1.5 }); return s; }
    const [long, tall, thick] = k === 3 ? [2.05, 0.13, 0.02] : [1.15, 0.2, 0.018], n = 12, bend = k === 3 ? 0.16 : 0.0;
    for (let j = 0; j < n; j++) {
      const at = (i, side) => { const u = i / n, wide = tall * Math.min(1, Math.sqrt(u * (k === 3 ? 5 : 2.4))), y = bend * (1 - u) ** 2; return side === 0 ? [-u * long, y - (k === 3 ? wide * 0.5 : wide), 0] : side === 1 ? [-u * long, y + (k === 3 ? wide * 0.5 : 0), thick * Math.min(1, u * 6)] : [-u * long, y + (k === 3 ? wide * 0.5 : 0), -thick * Math.min(1, u * 6)]; };
      const tint = k === 2 ? edge : steel; s.middle = [-(j + 0.5) / n * long, bend * (1 - (j + 0.5) / n) ** 2 - (k === 3 ? 0 : tall * 0.3), 0];
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) { const q = [at(j, a), at(j + 1, a), at(j + 1, b), at(j, b)]; if (j) s.face(q, tint); else s.face([q[0], q[1], q[2]], tint); }
    }
    s.middle = [0, 0, 0];
    if (k === 3) { s.move(-long, 0, 0).box(0, 0, 0, 0.05, 0.3, 0.22, light('#e0a93a'), { bevel: 0.02 }); horn(s, V(-0.02, 0, 0), V(-1, 0, 0), 0.8, 0.055, 0.05, V(0, 0, 0.001), [light('#8a1f2b'), INK, light('#8a1f2b'), INK, light('#8a1f2b')], { rings: 10 }); }
    else { s.move(-long, -0.06, 0).box(-0.4, 0, 0, 0.82, 0.15, 0.09, k === 2 ? light('#1f3b57') : wood, { bevel: 0.035 }); for (let q = 0; q < 3; q++) blob(s, -0.15 - q * 0.24, 0, 0, 0.022, 0.022, 0.055, edge); }
    return s.move();
  }

  // ---------------------------------------------------------------- shaders
  const NOISE3 = `${Glow.NOISE}
    float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
  // A standard material with some lines of its own. color sets diffuseColor and may set gRough, gBump and gGlow.
  function stuff({ head = '', color, vertexHead = '', vertex = '', uniforms = {}, key, ...rest }) {
    const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, ...rest });
    material.uniforms = uniforms;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; ${vertexHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz; ${vertex}`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; float gRough, gBump; vec3 gGlow; ${NOISE3.replace(/\b(hash3?|noise3?|fbm)\(/g, '$1A(')} ${head}`)
        .replace('#include <color_fragment>', `gRough = 0.9; gBump = 0.0; gGlow = vec3(0.0); ${color}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', `vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), rx = cross(dpy, normal), ry = cross(normal, dpx); float det = dot(dpx, rx); vec3 slope = sign(det) * (dFdx(gBump) * rx + dFdy(gBump) * ry); normal = normalize(abs(det) * normal - slope);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;');
    };
    material.customProgramCacheKey = () => key;
    return material;
  }

  const FRUIT_HEAD = `varying vec3 vOwn; varying float vInside; uniform float uKind, uFlash; uniform vec3 uAxes; uniform int uCount; uniform vec4 uCut[8]; uniform vec4 uWay[8];
    vec3 flesh(vec3 q, out float wet) {
      float r = length(q); wet = 0.44;
      if (uKind < 0.5) { float a = atan(q.z, q.y); vec3 c = mix(vec3(0.80, 0.025, 0.045), vec3(0.92, 0.10, 0.09), smoothstep(0.3, 0.85, r)); c *= 0.80 + 0.45 * noise3A(q * 26.0) * (0.6 + 0.6 * noise3A(q * 7.0));
        vec2 g = vec2(a * 2.4, q.x * 4.6); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 i = floor(g), f = fract(g) - 0.5 - 0.25 * (vec2(hashA(i + 3.1), hashA(i + 9.7)) - 0.5); float at = 0.60 + 0.16 * hashA(i), s = length(vec3(f * vec2(1.5, 1.0) * vec2(r + 0.2, 1.0), (r - at) * 2.6)); if (s < 0.19) { c = vec3(0.022, 0.010, 0.008); wet = 0.12; }
        c = mix(c, vec3(0.80, 0.86, 0.56), smoothstep(0.875, 0.925, r)); return mix(c, vec3(0.05, 0.20, 0.04), smoothstep(0.962, 0.975, r)); }
      if (uKind < 1.5) { float turn = atan(q.z, q.x) * 10.0 / 6.28318, s = abs(fract(turn) - 0.5), rho = length(q.xz); vec3 c = mix(vec3(1.0, 0.30, 0.01), vec3(1.0, 0.46, 0.03), noise3A(vec3(turn * 6.0, r * 5.0, q.y * 7.0))); c *= 0.72 + 0.5 * noise3A(vec3(turn * 16.0, r * 7.0, q.y * 20.0));
        float skin = (0.5 - s) * rho; c = mix(vec3(1.0, 0.80, 0.48), c, smoothstep(0.012, 0.03, skin) * smoothstep(0.10, 0.15, rho)); c = mix(c, vec3(1.0, 0.86, 0.60), smoothstep(0.86, 0.885, r)); return mix(c, vec3(1.0, 0.33, 0.01), smoothstep(0.955, 0.97, r)); }
      if (uKind < 2.5) { vec3 c = vec3(0.86, 0.84, 0.86) * (0.88 + 0.2 * noise3A(q * 9.0)); vec3 g = q * 11.5, i = floor(g); float d = 9.0; for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) { vec3 j = i + vec3(x, y, z) - 0.0; vec3 o = j + 0.6 * vec3(hash3A(j), hash3A(j + 7.7), hash3A(j + 3.3)) - 0.3; d = min(d, length((g - o) * vec3(1.0, 0.8, 1.0))); } c = mix(vec3(0.012), c, smoothstep(0.17, 0.23, d)); return mix(c, vec3(0.90, 0.03, 0.28), smoothstep(0.90, 0.94, r)); }
      float a = atan(q.z, q.y), rho = length(q.yz) + 0.1 * abs(q.x); vec3 c = mix(vec3(0.30, 0.55, 0.03), vec3(0.42, 0.62, 0.07), rho); c *= 0.66 + 0.6 * noiseA(vec2(a * 15.0, rho * 2.0 + q.x * 3.0)); c = mix(vec3(0.86, 0.88, 0.52), c, smoothstep(0.14, 0.30, rho + 0.05 * noiseA(vec2(a * 9.0, 1.0))));
      vec2 g = vec2(a * 4.4, q.x * 7.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 i = floor(g), f = fract(g) - 0.5; float at = 0.40 + 0.10 * hashA(i), s = length(vec3(f * vec2(1.1, 1.0), (rho - at) * 3.6)); if (s < 0.27) { c = vec3(0.012, 0.010, 0.012); wet = 0.12; } return mix(c, vec3(0.24, 0.13, 0.05), smoothstep(0.965, 0.98, r)); }
    vec3 peel(vec3 q, vec3 p, out float rough, out float bump) {
      bump = 0.0;
      if (uKind < 0.5) { float a = atan(q.z, q.y), w = noise3A(q * vec3(6.0, 4.0, 4.0)) - 0.5, z = noise3A(q * vec3(18.0, 9.0, 9.0)) - 0.5, s = sin(a * 9.0 + w * 3.4 + z * 2.2); vec3 c = mix(vec3(0.012, 0.085, 0.022), vec3(0.17, 0.42, 0.075), smoothstep(-0.05, 0.42, s)); c *= 0.8 + 0.4 * noise3A(q * 30.0); rough = 0.26; return mix(c, vec3(0.62, 0.55, 0.22), smoothstep(-0.72, -1.0, q.y) * 0.8); }
      if (uKind < 1.5) { float n = noise3A(q * 26.0); rough = 0.33 + 0.25 * smoothstep(0.5, 0.75, n); return vec3(1.0, 0.185, 0.002) * (0.88 + 0.2 * noise3A(q * 3.0) - 0.22 * smoothstep(0.52, 0.78, n)); }
      if (uKind < 2.5) { float a = atan(q.z, q.x) * 7.0 / 6.28318, v = q.y * 2.9 + 0.2; float row = floor(v); vec2 f = vec2(fract(a + 0.5 * mod(row, 2.0)) - 0.5, fract(v)); float tip = f.y + abs(f.x) * 1.1; vec3 c = mix(vec3(0.86, 0.018, 0.20), vec3(0.98, 0.10, 0.33), f.y); c = mix(c, vec3(0.42, 0.55, 0.06), smoothstep(0.78, 1.02, f.y + 0.32 - abs(f.x) * 1.5) * step(abs(f.x), 0.36)); bump = 0.02 * smoothstep(1.0, 0.6, tip); c *= mix(0.45, 1.0, smoothstep(0.0, 0.16, f.y)); rough = 0.42; return c; }
      float n = noise3A(q * vec3(30.0, 60.0, 60.0)) * 0.6 + noise3A(q * 90.0) * 0.4; bump = 0.012 * n; rough = 0.95; return vec3(0.27, 0.145, 0.05) * (0.62 + 0.75 * n); }`;
  const FRUIT = `vec3 q = vOwn / uAxes; float wet, rough, bump; vec3 inner = flesh(q, wet);
    if (vInside > 0.5) { diffuseColor.rgb = inner; gRough = wet; gBump = 0.003 * noise3A(q * 14.0); gGlow = inner * 0.10; }
    else {
      vec3 c = peel(q, vOwn, rough, bump); gRough = rough; gBump = bump;
      for (int k = 0; k < uCount; k++) { float along = uWay[k].w - dot(vOwn, uWay[k].xyz), d = abs(dot(vOwn, uCut[k].xyz) - uCut[k].w), wide = 0.055 * smoothstep(-0.02, 0.30, along) + 0.0001; if (along > 0.0) { float open = smoothstep(wide, wide * 0.7, d); vec3 deep = q * 0.74; float w2; vec3 meat = flesh(deep, w2) * mix(0.22, 1.0, smoothstep(0.0, wide * 0.65, d)); c = mix(c, meat, open); c = mix(c, vec3(0.9, 0.95, 0.75), 0.5 * smoothstep(wide * 1.5, wide, d) * (1.0 - open)); gRough = mix(gRough, 0.2, open); gBump -= 0.10 * smoothstep(wide * 1.2, 0.0, d); } }
      diffuseColor.rgb = c;
    }
    gGlow += uFlash * vec3(1.0, 0.9, 0.8);`;
  const BEACH = `
    float t = uTime; vec2 p = vSpot.xz; float swash = 0.75 * sin(t * 0.55) + 0.25 * sin(t * 0.9 + 1.0), shore = -4.7 + swash + 0.9 * (noiseA(vec2(p.x * 0.35, 3.0)) - 0.5) + 0.3 * (noiseA(vec2(p.x * 1.3 + t * 0.1, 8.0)) - 0.5), s = shore - p.y; float far = length(vSpot - cameraPosition);
    float fine = 1.0 - smoothstep(6.0, 22.0, far);
    vec3 sand = vec3(0.74, 0.49, 0.25) * (0.86 + 0.16 * noiseA(p * 0.7) + (0.30 * (hashA(floor(p * 55.0)) - 0.5) + 0.22 * (noiseA(p * 21.0) - 0.5)) * fine);
    float ripple = noiseA(vec2(p.x * 0.8 + noiseA(p * 0.6) * 2.0, p.y * 4.5)); gBump = (0.045 * ripple + 0.03 * noiseA(p * 6.0)) * fine; gRough = 0.96;
    float dent = 0.0; for (int k = 0; k < 14; k++) { float f = float(k); vec2 o = vec2(-3.4 + f * 0.52 + 0.12 * sin(f * 9.0), 3.1 + 0.4 * sin(f * 0.7) + 0.26 * (mod(f, 2.0) * 2.0 - 1.0) * 0.6); dent += smoothstep(0.20, 0.08, length((p - o) * vec2(0.8, 1.6))); } sand *= 1.0 - 0.22 * dent; gBump -= 0.06 * dent;
    float wet = smoothstep(-1.9 - swash, -0.9 - swash, s); sand *= mix(1.0, 0.46, wet); gRough = mix(gRough, 0.16, wet); gBump *= 1.0 - 0.9 * wet;
    float deep = smoothstep(0.0, 7.0, s); vec3 sea = mix(vec3(0.30, 0.62, 0.50), vec3(0.012, 0.36, 0.42), smoothstep(0.0, 0.45, deep)); sea = mix(sea, vec3(0.004, 0.13, 0.27), smoothstep(6.0, 34.0, s));
    vec3 c = mix(sand, mix(sand * 0.9, sea, smoothstep(0.0, 0.35, deep + 0.10)), smoothstep(0.0, 0.05, s));
    if (s > 0.0) { gRough = 0.09; float w = noiseA(vec2(p.x * 0.7, p.y * 2.2 + t * 0.9)) + 0.5 * noiseA(vec2(p.x * 2.2 - t * 0.3, p.y * 5.0 + t * 1.3)); gBump = 0.10 * w * (1.0 - smoothstep(14.0, 60.0, far)) * (0.4 + deep); gRough += 0.15 * smoothstep(10.0, 50.0, far); }
    float lace = noiseA(p * vec2(3.0, 5.0) + vec2(0.0, t * 0.3)) * 0.6 + noiseA(p * 9.0) * 0.4, foam = smoothstep(0.55, 0.0, abs(s - 0.22) - 0.10 * lace) * smoothstep(0.22, 0.5, lace + 0.35 * smoothstep(0.5, 0.0, abs(s - 0.1)));
    for (int k = 0; k < 2; k++) { float u = fract(t * 0.07 + float(k) * 0.5), at = mix(9.0, 0.6, u), edge = s - at - 0.8 * (noiseA(vec2(p.x * 0.4 + float(k) * 9.0, floor(t * 0.07 + float(k) * 0.5))) - 0.5); foam = max(foam, smoothstep(0.55 * u + 0.12, 0.0, abs(edge)) * smoothstep(0.30, 0.62, lace) * sin(u * 3.1416)); }
    foam = max(foam, 0.7 * smoothstep(0.84, 0.92, noiseA(p * vec2(0.8, 3.0) + t * 0.2)) * smoothstep(6.0, 14.0, s)); foam = clamp(foam, 0.0, 1.0) * step(0.0, s + 0.12);
    c = mix(c, vec3(0.95), foam); gRough = mix(gRough, 0.8, foam);
    diffuseColor.rgb = c;`;
  const SKY = `uniform float uTime, uTop; void main() {
    float y = max(0.0, (vAt.y - uTop) / (1.0 - uTop)), x = vAt.x * 1.63; vec3 c = mix(vec3(0.62, 0.86, 0.95), vec3(0.055, 0.34, 0.74), pow(y, 0.62));
    vec2 q = vec2(x * 1.6 + uTime * 0.006, y * 1.5); float d = fbm(q * 2.4 + 4.0) - 0.30 * abs(y - 0.35), e = fbm(q * 2.4 + vec2(4.10, 4.16)) - 0.30 * abs(y - 0.35), cloud = smoothstep(0.40, 0.58, d); c = mix(c, mix(vec3(0.74, 0.82, 0.92), vec3(1.25, 1.2, 1.12), clamp(0.55 + (d - e) * 7.0, 0.0, 1.0)), cloud * 0.95);
    float isle = 0.30 * exp(-pow((x - 1.22) * 3.4, 2.0)) + 0.17 * exp(-pow((x - 1.45) * 5.0, 2.0)) + 0.13 * exp(-pow((x - 0.98) * 6.0, 2.0)) + 0.02 * noise(vec2(x * 60.0, 1.0)) * smoothstep(0.75, 1.15, x); if (y < isle - 0.012) c = mix(vec3(0.10, 0.30, 0.30), vec3(0.40, 0.66, 0.74), 0.45 + 0.3 * noise(vec2(x * 22.0, y * 26.0)));
    c = mix(vec3(0.80, 0.93, 0.97), c, smoothstep(0.0, 0.08, y) * 0.75 + 0.25); gl_FragColor = vec4(c, 1.0); }`;
  const GRADE = 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - 0.5; c *= 1.0 - dot(q, q) * 0.45; float l = dot(c, vec3(0.3, 0.6, 0.1)); return max(mix(vec3(l), c, 1.10), 0.0); }';

  // ---------------------------------------------------------------- the beach
  const EYE = [0, 2.75, 7.4], LOOK = [0, 1.18, 0], LENS = 37, CASTLE = [-2.15, 0, 1.75];
  let stage = null;
  function open() {
    if (stage || !T) return stage;
    const view = Glow.view({ grade: GRADE, shadows: true });
    if (!view) return null;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 0.1, 120); camera.position.set(...EYE); camera.lookAt(...LOOK); camera.updateMatrixWorld();
    const time = { value: 0 }, level = V(0, EYE[1], -1e4).project(camera).y * 0.5 + 0.5;
    const sky = Glow.cover(SKY, { uTime: time, uTop: { value: level } }); scene.add(sky);
    // What shiny things reflect: a plain sky with a bright sun over sand.
    const around = new T.Scene(); around.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vP; void main() { vec3 d = normalize(vP); vec3 c = d.y > 0.0 ? mix(vec3(0.8, 0.95, 1.05), vec3(0.10, 0.36, 0.80), pow(d.y, 0.6)) : vec3(0.62, 0.47, 0.30) * 0.8; c += 22.0 * smoothstep(0.965, 0.99, dot(d, normalize(vec3(-4.0, 7.0, 4.5)))); c += 0.8 * smoothstep(0.3, 0.7, sin(d.x * 5.0 + d.z * 3.0) * d.y); gl_FragColor = vec4(c, 1.0); }' })));
    const oven = new T.PMREMGenerator(view.r); scene.environment = GL.now(() => oven.fromScene(around, 0.02).texture); oven.dispose();
    const sun = new T.DirectionalLight(0xffe9c0, 3.9); sun.position.set(-4.4, 8.2, 5.0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 26 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.5;
    scene.add(sun, new T.HemisphereLight(0xbfe4ff, 0xc98f58, 0.42)); scene.environmentIntensity = 0.42;
    const flat = new T.PlaneGeometry(260, 130, 1, 1); flat.rotateX(-Math.PI / 2); flat.translate(0, 0, -56);
    const beach = new T.Mesh(flat, stuff({ key: 'fruit-beach', head: 'uniform float uTime;', color: BEACH, uniforms: { uTime: time } })); beach.receiveShadow = true; scene.add(beach);

    const shell = Glow.clay({ rough: 0.34, grain: 0.10, scale: 7, rim: [0.18, 0.06, 0.03] }), sandy = Glow.clay({ rough: 0.97, grain: 0.34, scale: 22, rim: [0.03, 0.02, 0.01] }), cloth = Glow.clay({ rough: 0.8, grain: 0.06, side: T.DoubleSide, rim: [0.03, 0.03, 0.03] }), steel = Glow.clay({ rough: 0.2, metal: 0.55, grain: 0.03, rim: [0.1, 0.12, 0.15] });
    const geo = Object.fromEntries(Object.entries(shapes).map(([name, make]) => [name, make().build()]));
    const mesh = (g, material = shell) => { const m = new T.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
    const fruit = KINDS.map((kind) => { const solid = wholeFruit(kind); return { solid, geo: geometryOf(solid) }; }), tops = TOPS.map((make) => make().build());
    const skin = (k) => stuff({ key: 'fruit', head: FRUIT_HEAD, color: FRUIT, vertexHead: 'attribute vec3 own; attribute float inside; varying vec3 vOwn; varying float vInside;', vertex: 'vOwn = own; vInside = inside;', uniforms: { uKind: { value: k }, uFlash: { value: 0 }, uAxes: { value: V(...KINDS[k].axes) }, uCount: { value: 0 }, uCut: { value: new Float32Array(32) }, uWay: { value: new Float32Array(32) } } });
    const skins = KINDS.map((_, k) => skin(k));

    const crabs = Array.from({ length: 4 }, () => {
      const root = new T.Group(), hull = new T.Group(), fruitMesh = mesh(fruit[0].geo, skin(0)), top = mesh(tops[0]), body = mesh(geo.body); hull.add(fruitMesh, top); root.add(hull, body);
      const eyes = [-1, 1].map((side) => { const stalk = mesh(geo.stalk), pupil = mesh(geo.pupil), lid = mesh(geo.lid); stalk.position.set(side * 0.17, 0.2, 0.16); pupil.position.set(0, 0.5, 0.09); lid.position.set(0, 0.60, 0.05); stalk.add(pupil, lid); body.add(stalk); return { stalk, pupil, lid, side }; });
      const claws = [-1, 1].map((side) => { const arm = mesh(geo.arm), palm = mesh(geo.palm), finger = mesh(geo.finger), hand = new T.Group(); hand.add(palm, finger); finger.position.set(0.42, 0.1, 0); hand.position.set(0.6, 0.18, 0); arm.add(hand); root.add(arm); const size = side < 0 ? 1.22 : 0.98; hand.scale.setScalar(size); return { arm, hand, finger, side, now: null }; });
      const legs = [-1, 1].flatMap((side) => [0, 1, 2].map((k) => { const thigh = mesh(geo.thigh), shin = mesh(geo.shin); root.add(thigh, shin); return { thigh, shin, side, k }; }));
      scene.add(root); return { root, hull, fruitMesh, top, body, eyes, claws, legs };
    });
    const castle = new T.Group(), base = mesh(castleBase().build(), sandy), towers = [[-0.55, 0.55], [0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]].map(([x, z]) => { const m = mesh(tower().build(), sandy); m.position.set(x, 0.12, z); castle.add(m); return m; });
    const flagSolid = new Glow.Solid().turned([[0.02, 0], [0.015, 1.15]], 6, light('#c99555')); flagSolid.middle = [0, 0, -9]; flagSolid.face([[0.0, 1.13, 0], [0.42, 0.98, 0], [0.0, 0.82, 0]], light('#ff4d6d')); const flag = mesh(flagSolid.build(), cloth); flag.position.set(0, 0.2, 0); castle.add(base, flag); castle.position.set(...CASTLE); castle.scale.setScalar(0.92); castle.rotation.y = 0.35; scene.add(castle);
    const shade = mesh(parasol().build(), cloth); shade.position.set(4.3, 0, -2.6); shade.rotation.set(0.10, 0.2, -0.17); const pail = mesh(bucket().build(), Glow.clay({ rough: 0.4, grain: 0.02, side: T.DoubleSide })); pail.position.set(-3.5, 0, 0.2); pail.rotation.set(0.05, 0.6, 0.1); const star = mesh(starfish().build(), sandy); star.position.set(2.5, 0.01, 2.4); scene.add(shade, pail, star);
    const leaves = mesh(palm().build(), cloth); leaves.position.set(-8.0, 9.2, 7.4); scene.add(leaves); const more = mesh(leaves.geometry, cloth); more.position.set(-1.6, 9.6, 8.6); more.rotation.y = 1.4; scene.add(more);
    const blades = BLADES.map((_, k) => { const m = mesh(bladeShape(k).build(), steel); m.castShadow = m.receiveShadow = false; scene.add(m); return m; });
    const loose = new T.Group(), dots = Glow.sprites(700); scene.add(loose, dots);
    return (stage = { view, scene, camera, time, crabs, fruit, tops, skins, shell, castle, towers, flag, blades, leaves: [leaves, more], loose, dots });
  }
  const project = (p) => { const q = p.clone().project(stage.camera); return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * VIEW]; };
  const ray = (x, y) => V(x / W * 2 - 1, 1 - y / VIEW * 2, 0.5).unproject(stage.camera).sub(stage.camera.position).normalize();
  const HOME = (kind) => V(0, KINDS[kind].axes[1] + 0.34, -0.15);

  // ---------------------------------------------------------------- loose pieces: falling, turning, coming to rest on the sand
  function piece(S, geo, material, volume, middle, from, points, push, own = true) {
    const q = from.quaternion.clone(), at = middle.clone().applyQuaternion(q).add(from.position), reach = Math.max(0.12, ...points.map((p) => p.length()));
    S.pieces.push({ mesh: null, geo, material, own, at, q, v: push.clone(), w: V(S.random() - 0.5, S.random() - 0.5, S.random() - 0.5).multiplyScalar(5), points, mass: Math.max(0.05, volume), turn: Math.max(0.05, volume) * reach * reach * 0.34, t: 0, rest: 0 });
    if (S.pieces.length > 40) S.pieces.shift();
  }
  const spot = V(), arm = V(), speed = V(), shove = V(), twist = V(), spin = new T.Quaternion();
  function fall(p, dt) {
    if (p.rest > 0.5) return;
    p.v.y -= 9.8 * dt; p.at.addScaledVector(p.v, dt);
    const w = p.w.length(); if (w > 1e-4) p.q.premultiply(spin.setFromAxisAngle(twist.copy(p.w).divideScalar(w), w * dt)).normalize();
    let deepest = 0;
    for (let round = 0; round < 4; round++) {
      let low = 0, who = null;
      for (const c of p.points) { spot.copy(c).applyQuaternion(p.q); const y = spot.y + p.at.y; if (y < low - 1e-5) { speed.copy(p.w).cross(spot).add(p.v); if (speed.y < 0 || round === 0) { low = y; who = c; } } }
      if (!who) break;
      deepest = Math.min(deepest, low); arm.copy(who).applyQuaternion(p.q); speed.copy(p.w).cross(arm).add(p.v);
      if (speed.y >= 0) break;
      twist.set(-arm.z, 0, arm.x); const j = -(speed.y * (speed.y < -1.2 ? 1.22 : 1)) / (1 / p.mass + twist.lengthSq() / p.turn);
      shove.set(-speed.x, 0, -speed.z); const slide = shove.length(), grip = Math.min(0.75 * j, slide * p.mass * 0.4); if (slide > 1e-4) shove.multiplyScalar(grip / slide); shove.y = j;
      p.v.addScaledVector(shove, 1 / p.mass); p.w.addScaledVector(arm.cross(shove), 1 / p.turn);
    }
    if (deepest < 0) { p.at.y -= deepest * 0.5; p.w.multiplyScalar(Math.exp(-3.2 * dt)); p.v.x *= Math.exp(-2.5 * dt); p.v.z *= Math.exp(-2.5 * dt); p.rest = p.v.length() < 0.16 && p.w.length() < 0.35 ? p.rest + dt : 0; }
  }

  // ---------------------------------------------------------------- cutting
  // A swipe from one point of the picture to another is a plane through the eye. In the fruit's own space that is a cut.
  function planeOf(S, a, b) {
    const hull = S.pose, n = V().crossVectors(ray(...a), ray(...b)); if (n.lengthSq() < 1e-9) return null;
    n.normalize(); const back = hull.quaternion.clone().invert(), at = V(...EYE).sub(hull.position).applyQuaternion(back), own = n.clone().applyQuaternion(back), reach = 0.62 * KINDS[S.kind].axes[1];
    const right = V(1, 0, 0), up = V(0, 1, 0).applyQuaternion(stage.camera.quaternion), way = right.multiplyScalar(b[0] - a[0]).addScaledVector(up, a[1] - b[1]).applyQuaternion(back); way.addScaledVector(own, -way.dot(own)).normalize();
    return { n: own, d: clamp(own.dot(at), -reach, reach), way };
  }
  function strike(S, a, b) {
    const f = S.fight, plane = planeOf(S, a, b), result = plane && cut(f, S.blade.hit); if (!result) return;
    const mid = S.pose.position.clone(), flat = V(b[0] - a[0], a[1] - b[1], 0).normalize(); S.lastHit = result;
    if (result === 'clang') { S.sparks.push({ k: 'clang', at: V(clamp(flat.x, -0.3, 0.3), 0.95, 1.35), t: 0, long: 0.35, seed: S.t * 60 | 0 }); S.shake = 0.03; say(S, 'tink', 0.5); return; }
    const share = clamp(S.blade.hit / f.max, 0.05, 1), long = KINDS[S.kind].axes[0];
    S.flash = 0.12; S.stop = result === 'open' ? 0.09 : 0.02 + 0.07 * share; S.shake = 0.03 + 0.09 * share; S.swayTo.set(0, 0, -flat.x * 0.10 - flat.x * 0.35 * share);
    if (S.cuts.length === 8) S.cuts.shift();
    S.cuts.push({ ...plane, limit: -long + 2 * long * (0.10 + 0.80 * share), share });
    const n = Math.round(8 + 60 * share * (result === 'open' ? 1.4 : 1)); for (let k = 0; k < n; k++) S.drops.push({ at: mid.clone().add(V((S.random() - 0.5) * 1.5, (S.random() - 0.5) * 1.2, 0.7)), v: V(flat.x * 3.4 + (S.random() - 0.5) * 4, flat.y * 2.6 + S.random() * 3.6, 0.5 + S.random() * 2.4), r: 0.022 + 0.05 * S.random() ** 2, tint: JUICE[S.kind], t: 0 });
    if (result === 'open') burst(S, flat);
  }
  function burst(S, flat) {
    // The last cut goes through. So does every earlier one that went deep enough.
    const planes = S.cuts.filter((c, k) => k === S.cuts.length - 1 || c.share > 0.24).slice(-4), from = S.pose; let solids = [stage.fruit[S.kind].solid];
    for (const { n, d } of planes) solids = solids.flatMap((s) => slice(s, n, d));
    for (const solid of solids) {
      const { volume, middle } = measure(solid); if (volume < 0.004) continue;
      const points = [], count = solid.at.length / 3, step = Math.max(1, Math.floor(count / 70)); for (let i = 0; i < count; i += step) points.push(V(solid.at[i * 3], solid.at[i * 3 + 1], solid.at[i * 3 + 2]).sub(middle));
      const out = middle.clone().applyQuaternion(from.quaternion).multiplyScalar(2.6).add(V(flat.x * 0.9, 1.5 + S.random() * 0.8, 0.5)); if (solids.length === 2) { const { n } = planes.at(-1); out.addScaledVector(n.clone().applyQuaternion(from.quaternion), Math.sign(middle.dot(n)) * 1.1); }
      piece(S, geometryOf(solid, middle), stage.skins[S.kind], volume, middle, from, points, out);
    }
    const p = stage.tops[S.kind].attributes.position, points = []; for (let i = 0; i < p.count; i += Math.ceil(p.count / 30)) points.push(V(p.getX(i), p.getY(i), p.getZ(i)));
    piece(S, stage.tops[S.kind], stage.shell, 0.1, V(0, KINDS[S.kind].axes[1], 0), from, points, V(flat.x * 1.5, 4.2, 0.6), false);
    S.opened++; S.run = { t: 0, side: S.random() < 0.5 ? -1 : 1 }; S.next = 0.95;
  }

  // ---------------------------------------------------------------- one crab, posed
  const ankle = V(), knee = V(), hip = V(), X = V(1, 0, 0);
  function bone(mesh, a, b) { arm.copy(b).sub(a); const long = arm.length(); mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(X, arm.divideScalar(long || 1)); mesh.scale.set(long, 1, 1); }
  // o: x, z, turn, walk (how far it has walked), kind, bare, claws ('rest', 'guard', 'wind', 'snap'), u (time in that state), scare, look
  function poseCrab(rig, o, t, dt) {
    const { root, hull, fruitMesh, top, body, eyes, claws, legs } = rig, step = o.walk * 5.2, bob = Math.abs(Math.sin(step)) * 0.05 * (o.pace || 0) + Math.sin(t * 2.2 + o.kind) * 0.012, low = o.bare ? -0.22 : 0;
    root.visible = true; root.position.set(o.x, o.y || 0, o.z); root.rotation.y = o.turn || 0; root.scale.setScalar(o.size || 1);
    hull.visible = !o.bare; hull.position.copy(HOME(o.kind)); hull.position.y += bob; hull.rotation.set(o.tiltX || 0, 0, (o.tilt || 0) + Math.sin(step) * 0.05 * (o.pace || 0));
    if (fruitMesh.geometry !== stage.fruit[o.kind].geo) { fruitMesh.geometry = stage.fruit[o.kind].geo; const u = fruitMesh.material.uniforms; u.uKind.value = o.kind; u.uAxes.value.set(...KINDS[o.kind].axes); top.geometry = stage.tops[o.kind]; top.position.y = KINDS[o.kind].axes[1]; }
    const hide = o.claws === 'guard' ? 1 : 0; o.hide = toward(o.hide ?? 0, hide, 14, dt);
    body.position.set(0, 0.46 + bob + low - o.hide * 0.10, o.bare ? 0 : 0.86 - o.hide * 0.16); body.rotation.x = o.claws === 'wind' ? -0.18 : 0.05;
    eyes.forEach(({ stalk, pupil, lid, side }, k) => { stalk.rotation.set(0.05 + (o.look?.[1] || 0) * 0.2, 0, -side * (0.16 + 0.05 * Math.sin(t * 2.6 + k)) - (o.look?.[0] || 0) * 0.16); const tall = 1 - 0.42 * o.hide + 0.16 * (o.scare || 0); stalk.scale.set(1, tall, 1); pupil.position.x = (o.look?.[0] || 0) * 0.055; pupil.position.y = 0.5 + (o.look?.[1] || 0) * 0.05; pupil.scale.setScalar(o.scare ? 0.78 : 1); pupil.position.z = o.scare ? 0.135 : 0.09; const blink = Math.sin(t * 0.9 + o.kind * 2 + k * 0.05) > 0.985 ? 1 : 0, cross = o.claws === 'wind' ? 0.55 : o.hide * 0.6 + blink; lid.visible = !o.scare; lid.position.y = 0.625 - 0.09 * Math.min(1, cross); lid.rotation.z = -side * 0.4 * (o.claws === 'wind' ? 1 : 0.2); });
    claws.forEach((c, k) => {
      const big = c.side < 0; let open = 0.18 + 0.1 * Math.sin(t * 3 + k), at = [c.side * 0.42, 0.42 + low, o.bare ? 0.1 : 0.84], bend = 0.7;
      let yaw = c.side > 0 ? -0.75 : Math.PI + 0.75, lift = 0.05;
      if (o.claws === 'guard') { yaw = c.side > 0 ? -1.72 : Math.PI + 1.72; lift = 0.78; open = 0.02; bend = 0.35; }
      if (o.claws === 'wind' && big) { const u = ease(o.u * 2.2); yaw = Math.PI + 0.5; lift = lerp(0.05, 1.25, u) + 0.03 * Math.sin(t * 40); open = lerp(0.2, 0.75, u); bend = 0.35; }
      if (o.claws === 'snap' && big) { const u = Math.min(1, o.u * 5); yaw = Math.PI + 1.1; lift = lerp(1.25, 0.0, u); open = u < 0.8 ? 0.7 : 0; bend = 0.1; }
      if (o.scare) { lift = 0.9 + 0.25 * Math.sin(t * 26 + k * 2); open = 0.5; yaw = c.side > 0 ? -0.3 : Math.PI + 0.3; }
      const want = [yaw, lift, open, bend]; c.now = c.now && dt > 0 ? c.now.map((v, i) => toward(v, want[i], o.claws === 'snap' ? 40 : 15, dt)) : want;
      c.arm.position.set(at[0], at[1] + bob, at[2]); c.arm.rotation.set(0, c.now[0], c.now[1], 'YZX'); c.hand.rotation.set(0, (big ? 1 : -1) * 0.35, c.now[3]); c.finger.rotation.z = c.now[2] - 0.15;
    });
    legs.forEach(({ thigh, shin, side, k }) => {
      const phase = step + k * 2.1 + (side > 0 ? 1.4 : 0), wide = o.bare ? 0.72 : 1.22, lift = Math.max(0, Math.sin(phase)) * (o.pace || 0), swing = Math.cos(phase) * 0.16 * (o.pace || 0), z = (k - 1) * 0.46 + (o.bare ? 0 : 0.18);
      hip.set(side * (o.bare ? 0.28 : 0.42), 0.38 + low + bob, z * 0.6 + (o.bare ? 0 : 0.12)); ankle.set(side * (wide + (k === 1 ? 0.14 : 0)) + swing, 0.0 + lift * 0.22, z * 1.5); knee.copy(hip).lerp(ankle, 0.52); knee.y = 0.66 + low * 0.7 + lift * 0.2 - (k === 1 ? 0 : 0.06);
      bone(thigh, hip, knee); bone(shin, knee, ankle);
    });
  }

  // ---------------------------------------------------------------- the picture
  const DUST = light('#e9c795', 0.9);
  function render(ctx, S) {
    const s = open(); if (!s) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const f = S.fight, t = S.t, dt = S.lag; S.lag = 0; s.time.value = t;
    s.leaves.forEach((m, k) => { m.rotation.z = 0.05 * Math.sin(t * 0.9 + k); m.rotation.x = 0.04 * Math.sin(t * 1.3 + k * 2); });
    s.crabs.forEach((c) => { c.root.visible = false; });
    // the one in front
    const come = f.mode === 'walk' ? ease(f.t / f.wait) : 1, look = [clamp((S.tip[0] - W / 2) / 220, -1, 1), clamp((180 - S.tip[1]) / 160, -1, 1)];
    if (f.mode !== 'open') {
      const lunge = f.mode === 'snap' ? Math.sin(Math.min(1, f.t / 0.42) * Math.PI) : 0;
      poseCrab(s.crabs[0], Object.assign(S.front, { kind: S.kind, x: lerp(S.from[0], 0, come) - lunge * 0.55, z: lerp(S.from[1], 0, come) + lunge * 0.45, turn: (1 - come) * S.from[2], walk: f.mode === 'walk' ? come * 4.5 : 0, pace: f.mode === 'walk' ? Math.sin(come * Math.PI) : 0, tilt: S.sway.z, tiltX: S.sway.x, claws: f.mode === 'wind' || f.mode === 'guard' || f.mode === 'snap' ? f.mode : 'rest', u: f.t, look, bare: false, scare: 0 }), t, dt);
      const u = s.crabs[0].fruitMesh.material.uniforms; u.uCount.value = S.cuts.length; u.uFlash.value = S.flash; S.cuts.forEach((c, k) => { u.uCut.value.set([c.n.x, c.n.y, c.n.z, c.d], k * 4); u.uWay.value.set([c.way.x, c.way.y, c.way.z, c.limit], k * 4); });
    }
    // the one that lost its fruit
    if (S.run) { const r = S.run, u = r.t - 0.45, d = Math.max(0, u) ** 1.3 * 3.6; poseCrab(s.crabs[1], Object.assign(S.bare, { kind: 0, x: r.side * d * 0.62, z: 0.86 - d * 0.95, y: u < 0 ? Math.max(0, Math.sin((r.t / 0.4) * Math.PI)) * 0.5 : 0, turn: u < 0 ? 0 : r.side * -0.4, walk: d * 1.5, pace: u > 0 ? 1.4 : 0, bare: true, claws: 'rest', scare: 1, look: [r.side * 0.4, 0.3], size: 0.92 }), t, dt); }
    // the two that wait for their turn
    S.queue.forEach((q, k) => { q.x = toward(q.x, [2.7, -3.4][k], 2.2, dt); q.z = toward(q.z, [-3.6, -5.6][k], 2.2, dt); poseCrab(s.crabs[2 + k], Object.assign(q.look, { kind: q.kind, x: q.x + 0.25 * Math.sin(t * 0.7 + k * 2), z: q.z, turn: [-0.35, 0.35][k], walk: 0.4 * Math.sin(t * 0.7 + k * 2), pace: 0.5 * Math.abs(Math.cos(t * 0.7 + k * 2)), claws: 'rest', u: 0, look: [[-0.6, 0.6][k], 0], size: 1 }), t, dt); s.crabs[2 + k].fruitMesh.material.uniforms.uCount.value = 0; });
    s.towers.forEach((m, k) => { const tall = S.towers[k]; m.scale.set(1 + (1 - tall) * 0.5, Math.max(0.12, tall), 1 + (1 - tall) * 0.5); }); s.flag.rotation.y = 0.3 * Math.sin(t * 2.4);

    // loose pieces
    const mine = new Set(S.pieces); for (const m of [...s.loose.children]) if (!mine.has(m.userData.piece)) { s.loose.remove(m); if (m.userData.own) m.geometry.dispose(); }
    for (const p of S.pieces) { if (!p.mesh) { p.mesh = new T.Mesh(p.geo, p.material); p.mesh.castShadow = p.mesh.receiveShadow = true; p.mesh.userData = { piece: p, own: p.own }; } if (p.mesh.parent !== s.loose) s.loose.add(p.mesh); p.mesh.position.copy(p.at); p.mesh.quaternion.copy(p.q); const sink = clamp((p.t - 3.8) / 1.2, 0, 1); p.mesh.position.y -= sink * 1.2; p.mesh.visible = sink < 1; }

    const { dots } = s; dots.begin();
    for (const d of S.drops) dots.put(d.at.x, Math.max(0.02, d.at.y), d.at.z, d.r * (d.land ? 1.5 : 1), d.tint, d.land ? 1 - d.land / 1.4 : 1, DOT.disc, { solid: 1, tall: d.land ? 0.35 : 1 });
    for (const e of S.sparks) {
      const age = e.t / e.long;
      if (e.k === 'clang') { dots.put(e.at.x, e.at.y, e.at.z, 0.2 + age * 0.6, [2.6, 2.3, 1.5], (1 - age) ** 2, DOT.ring); for (let k = 0; k < 12; k++) { const a = U.hash(k, e.seed) * TAU; dots.put(e.at.x + Math.cos(a) * age * 1.3, e.at.y + Math.sin(a) * age * 1.1, e.at.z, 0.04 * (1 - age * 0.6), [3, 2.4, 1.2], 1 - age, DOT.disc); } }
      if (e.k === 'crumble') for (let k = 0; k < 40; k++) { const a = U.hash(k, e.seed) * TAU, v = 0.3 + U.hash(k, e.seed, 2); dots.put(e.at.x + Math.cos(a) * v * age * 1.2, Math.max(0.03, e.at.y + (1.5 * U.hash(k, e.seed, 3) + 0.6) * age - 2.6 * age * age), e.at.z + Math.sin(a) * v * age, 0.05 + 0.05 * U.hash(k, e.seed, 4) + age * 0.06, DUST, (1 - age) * 0.9, DOT.puff, { solid: 1 }); }
    }
    if (f.mode === 'wind') { const p = V(-1.05, 2.0, 1.0), k = 0.5 + 0.5 * Math.sin(f.t * 26); dots.put(p.x, p.y, p.z, 0.5 + 0.12 * k, [2.2, 1.7, 0.7], 0.55, DOT.glow); }
    for (let k = 0; k < 26; k++) { dots.put(-6 + 12 * ((U.hash(k, 2) + t * 0.01) % 1), 0.04, -7 - 16 * U.hash(k, 3), 0.045, [3, 3, 3], Math.max(0, Math.sin(t * 3 + k * 2)) ** 6, DOT.disc); }
    dots.end();

    // the blade: its tip is where you point
    s.blades.forEach((m, k) => { m.visible = k === S.bladeAt; }); const m = s.blades[S.bladeAt], depth = 3.3, tip = ray(S.tip[0], S.tip[1]).multiplyScalar(depth).add(s.camera.position), hold = ray(W * 0.86 + (S.tip[0] - W / 2) * 0.45, VIEW * 1.16 + (S.tip[1] - VIEW / 2) * 0.25).multiplyScalar(2.5).add(s.camera.position); arm.copy(tip).sub(hold).normalize(); m.position.copy(tip);
    const side = V().crossVectors(arm, V(...EYE).sub(tip).normalize()).normalize(), up = V().crossVectors(side, arm); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(arm, up, side.negate())); m.scale.setScalar(0.62);

    s.camera.position.set(EYE[0] + Math.sin(t * 71) * S.shake, EYE[1] + Math.sin(t * 93) * S.shake, EYE[2]);
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.22, expose: 0.80, time: t });
    s.camera.position.set(...EYE);
  }

  function trail(ctx, S) {
    const list = S.path; if (list.length < 2) return;
    const left = [], right = [];
    list.forEach((p, k) => { const q = list[Math.max(0, k - 1)], r = list[Math.min(list.length - 1, k + 1)], d = Math.hypot(r.x - q.x, r.y - q.y) || 1, wide = 7 * (k / (list.length - 1)) * clamp(1 - (S.real - p.t) / 0.22, 0, 1); left.push([p.x - (r.y - q.y) / d * wide, p.y + (r.x - q.x) / d * wide]); right.unshift([p.x + (r.y - q.y) / d * wide, p.y - (r.x - q.x) / d * wide]); });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, VIEW); ctx.clip(); ctx.beginPath(); [...left, ...right].forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the panel
  const BAR = { x: 16, y: VIEW + 44, h: 26 }, UNIT = (W - 32 - 106) / (MOST * 2), GAP = 8;
  const bladeBox = (k) => { const w = (W - 32 - 3 * GAP) / 4; return [16 + k * (w + GAP), VIEW + 84, w, 50]; };
  const modeBox = (k) => { const w = (W - 32 - 2 * GAP) / 3; return [16 + k * (w + GAP), VIEW + 142, w, 54]; };
  const inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  const icon = (ctx, k, x, y) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6); ctx.fillStyle = '#dfe8ee'; ctx.strokeStyle = '#dfe8ee'; ctx.lineWidth = 2.4; ctx.beginPath();
    if (k === 0) { ctx.ellipse(8, 0, 7, 4.6, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(-13, 0); ctx.stroke(); }
    else if (k === 3) { ctx.moveTo(-6, -1.6); ctx.quadraticCurveTo(8, -1.5, 18, -5); ctx.quadraticCurveTo(9, 2.5, -6, 1.8); ctx.fill(); ctx.fillStyle = '#e0a93a'; ctx.fillRect(-8, -5, 2.6, 10); ctx.fillStyle = '#c0394a'; ctx.fillRect(-17, -1.6, 9, 3.2); }
    else { ctx.moveTo(-3, -3); ctx.lineTo(15, -3); ctx.quadraticCurveTo(12, 4, -3, 4); ctx.fill(); ctx.fillStyle = k === 2 ? '#5b8fbd' : '#a8683f'; ctx.fillRect(-15, -3, 12, 5); if (k === 2) { ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.moveTo(15, -11); ctx.lineTo(16.6, -7); ctx.lineTo(20, -6); ctx.lineTo(16.6, -4.6); ctx.lineTo(15, -1); ctx.lineTo(13.4, -4.6); ctx.lineTo(10, -6); ctx.lineTo(13.4, -7); ctx.fill(); } }
    ctx.restore(); ctx.lineWidth = 1;
  };
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1);
    const rule = MODES[S.mode], health = S.health * rule.health, hit = S.blade.hit, n = hitsFor(health, hit), f = S.fight, { x, y, h } = BAR, long = health * UNIT, left = f.mode === 'open' ? 0 : f.max === health ? Math.max(0, f.hp) : health;
    U.text(ctx, 'Crab health', x, y - 12, C.mute, 14); U.text(ctx, String(health), x + 88, y - 12, C.ink, 15);
    ctx.fillStyle = C.bg2; ctx.beginPath(); ctx.roundRect(x, y, MOST * 2 * UNIT, h, 6); ctx.fill();
    // one block for each hit. The last one is as long as the blade, even when less health is left for it.
    for (let k = 0; k < n; k++) {
      const a = k * hit, b = Math.min(health, a + hit), gone = left <= health - b + 0.01 && f.max === health, x0 = x + (health - b) * UNIT, w = (b - a) * UNIT; ctx.fillStyle = gone ? C.grid : C.accent; ctx.beginPath(); ctx.roundRect(x0 + 1, y, Math.max(1.5, w - 2), h, Math.min(5, w / 3)); ctx.fill();
      if (gone) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.roundRect(x0 + 1.5, y + 0.5, Math.max(1, w - 3), h - 1, Math.min(5, w / 3)); ctx.stroke(); } else if (w > 22) U.text(ctx, String(b - a), x0 + w / 2, y + h / 2 + 5, C.bg, 14, 'center');
    }
    // the handle
    const hx = x + long; ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect(hx - 1, y - 6, 14, h + 12, 6); ctx.fill(); ctx.fillStyle = C.bg; for (const d of [-2, 2]) ctx.fillRect(hx + 5.5 + d, y + 6, 1.4, h - 12);
    const spare = n * hit - health; if (spare > 0 && hx + 150 < W - 100) U.text(ctx, `${spare} of the last hit is wasted`, hx + 24, y + h / 2 + 5, C.mute, 13);
    U.text(ctx, String(n), W - 58, y + 21, S.pulse > 0 ? C.yellow : C.ink, 40, 'right'); U.text(ctx, n === 1 ? 'hit' : 'hits', W - 50, y + 20, C.mute, 16);

    BLADES.forEach((b, k) => { const box = bladeBox(k), on = k === S.bladeAt; tile(ctx, box, on, S.hover === `b${k}`); icon(ctx, k, box[0] + 25, box[1] + 25); U.text(ctx, b.name, box[0] + 50, box[1] + 22, on ? C.ink : C.mute, 14.5); U.text(ctx, `${b.hit} damage`, box[0] + 50, box[1] + 39, on ? C.yellow : C.mute, 12.5); });
    MODES.forEach((m, k) => { const box = modeBox(k), on = k === S.mode, a = results(S, k); tile(ctx, box, on, S.hover === `m${k}`); U.text(ctx, m.name, box[0] + 13, box[1] + 22, on ? C.ink : C.mute, 14.5); U.text(ctx, `${a.time.toFixed(1)} s a crab, ${a.lost.toFixed(1)} towers lost`, box[0] + 13, box[1] + 41, on ? C.yellow : C.mute, 12.5); });
  }
  function tile(ctx, [x, y, w, h], on, hot) { ctx.fillStyle = on ? '#2b2924' : hot ? C.grid : C.bg2; ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.strokeStyle = on ? C.yellow : 'transparent'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1; }
  const known = new Map();
  function results(S, mode) { const key = `${S.health} ${S.blade.hit} ${mode}`; if (!known.has(key)) known.set(key, average(S.health, S.blade.hit, mode)); return known.get(key); }

  // ---------------------------------------------------------------- running it
  const TOUR = [{ health: 60, blade: 1, mode: 0 }, { blade: 2 }, { blade: 3 }, { blade: 1, mode: 1 }, { mode: 2 }, { blade: 0, mode: 0 }, { blade: 3, health: 35 }];
  function say(S, text, left) { S.word = { text, left, t: 0 }; }
  function enter(S) {
    const next = S.queue.shift(); S.kind = next.kind; S.from = [next.x, next.z, next.x > 0 ? -0.5 : 0.5]; if (S.queue.length < 2) S.queue.push({ kind: (S.queue[0].kind + 1 + Math.floor(S.random() * 2)) % 4, x: S.random() < 0.5 ? -8 : 8, z: -8, look: {} });
    S.cuts = []; S.sway.set(0, 0, 0); S.swayTo.set(0, 0, 0); S.front = {}; S.fight = newFight(S.health * MODES[S.mode].health); S.fight.wait = 1.05; S.bot = { saw: '', wait: 0 };
  }
  function change(S, to, mine) {
    const before = hitsFor(S.health * MODES[S.mode].health, S.blade.hit), was = S.blade;
    if (to.health != null) S.health = to.health; if (to.blade != null) { S.bladeAt = to.blade; S.blade = BLADES[to.blade]; } if (to.mode != null) S.mode = to.mode;
    const f = S.fight, full = S.health * MODES[S.mode].health, n = hitsFor(full, S.blade.hit); if (f.mode !== 'open' && f.max !== full) { f.hp = f.max = full; f.cuts = 0; S.cuts = []; }
    if (n !== before) S.pulse = 0.5;
    S.note = to.blade != null && was !== S.blade && n === before ? `${S.blade.hit} damage instead of ${was.hit}, and still ${n} ${n === 1 ? 'hit' : 'hits'}` : to.mode === 1 && S.mode === 1 ? `${n} hits instead of ${hitsFor(S.health, S.blade.hit)}, and nothing new to do` : to.mode === 2 ? 'Same hits, but a mistake now costs two towers' : null;
    if (mine) S.mine = true;
  }
  function swipe(S, a, b, long) { S.swing = { a, b, t: 0, long, lead: 0.1 }; }
  function touch(S, x, y, down) {
    const last = S.path.at(-1), now = S.real; S.tip = [x, y];
    if (!down) { S.stroke = null; return; }
    if (!S.stroke) S.stroke = { from: null, travel: 0, done: false, start: [x, y], moved: 0 };
    S.path.push({ x, y, t: now }); if (S.path.length > 26) S.path.shift();
    if (!last || S.stroke.fresh === undefined) { S.stroke.fresh = false; return; }
    const st = S.stroke, dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy); if (d < 0.5) return; st.moved += d;
    if (st.done && st.way && (dx * st.way[0] + dy * st.way[1]) / d < 0.1 && now - st.done > 0.16) { st.done = false; st.travel = 0; st.from = null; }
    if (st.done || !stage || S.fight.mode === 'open') return;
    const [cx, cy] = project(S.pose.position), r = 88; // how much of this step lies over the fruit
    const steps = Math.max(1, Math.ceil(d / 8)); for (let k = 1; k <= steps; k++) { const px = last.x + dx * k / steps, py = last.y + dy * k / steps; if (Math.hypot(px - cx, py - cy) < r) { st.from ||= [px, py]; st.travel += d / steps; } if (st.travel > 74 || (st.from && st.travel > 34 && Math.hypot(px - cx, py - cy) >= r)) { st.way = [dx / d, dy / d]; st.done = now; const [fx, fy] = st.from; strike(S, [fx, fy], Math.hypot(px - fx, py - fy) > 20 ? [px, py] : [fx + dx / d * 40, fy + dy / d * 40]); break; } }
  }

  define('combat-lethality', {
    h: H, params: [],
    hint: 'Hermit crabs that wear fruit want your sandcastle. Swipe across a crab to cut it, best while its big claw is up, because that stops the blow. The bar is the crab\'s health, chopped into one block for each hit of your blade. Drag its white handle, pick another blade or a harder setting, and count the blocks.',
    watch: 'The crab has 60 health, cut into one block for each hit. A sharper knife does 26 damage instead of 20 and still needs three hits, so the fight stays the same. The sword needs two. Count hits, not damage.',
    modelNote: 'All damage numbers are made up for this beach. The seconds and lost towers come from a bot that plays 200 crabs with the same rules, an average reaction time and some missed claws. Real games also change speed, armor and the number of enemies at once.',
    play: { controls: 'swipe across the crab', tap: 'Swipe' },
    init() {
      const S = { t: 0, real: 0, lag: 0, random: U.rng(11), health: 60, bladeAt: 1, blade: BLADES[1], mode: 0, tip: [470, 250], path: [], stroke: null, swing: null, pieces: [], drops: [], sparks: [], cuts: [], towers: [1, 1, 1, 1], left: TOWERS, sway: V?.(), swayTo: V?.(), swayV: V?.(), shake: 0, flash: 0, stop: 0, pulse: 0, note: null, word: null, opened: 0, run: null, bare: {}, next: 0, step: 0, since: 0, mine: false, hover: null, drag: false, kind: 0, queue: [{ kind: 0, x: 0.8, z: -2.5, look: {} }, { kind: 1, x: 2.7, z: -3.6, look: {} }, { kind: 2, x: -3.4, z: -5.6, look: {} }], pose: new T.Object3D() };
      enter(S); S.fight.wait = 0.6; return S;
    },
    update(S, dt, P, I) {
      if (!T) return; open();
      S.real += dt; S.pulse -= dt; if (S.word) { S.word.t += dt; if ((S.word.left -= dt) < 0) S.word = null; }
      const m = I.mouse; S.hover = null; BLADES.forEach((_, k) => { if (inside(bladeBox(k), m)) S.hover = `b${k}`; }); MODES.forEach((_, k) => { if (inside(modeBox(k), m)) S.hover = `m${k}`; });
      const onBar = m.y > BAR.y - 14 && m.y < BAR.y + BAR.h + 8 && m.x < W - 100;
      if (m.clicked && !I.auto) { if (S.hover) change(S, S.hover[0] === 'b' ? { blade: +S.hover[1] } : { mode: +S.hover[1] }, true); else if (onBar) S.drag = true; }
      if (!m.down) S.drag = false;
      if (S.drag) { const per = UNIT * MODES[S.mode].health, to = clamp(Math.round((m.x - 6 - BAR.x) / per / 5) * 5, LEAST, MOST); if (to !== S.health) change(S, { health: to }, true); }

      // the hit freezes everything for a moment
      let step = dt; if (S.stop > 0) { S.stop -= dt; step = dt * 0.06; }
      S.t += step; S.lag += step; const f = S.fight;
      S.pose.position.copy(HOME(S.kind)); S.pose.rotation.set(S.sway.x, 0, S.sway.z); if (f.mode === 'walk') S.pose.position.z = -99; S.pose.updateMatrix();

      const event = stepFight(f, step, MODES[S.mode], S.random);
      if (event === 'pinch') { S.fell = 0.16; }
      if (S.fell > 0 && (S.fell -= step) <= 0) { for (let k = 0; k < MODES[S.mode].towers && S.left > 0; k++) { S.left--; const at = V([-0.55, 0.55, 0.55, -0.55][TOWERS - 1 - S.left], 0.5, [0.55, 0.55, -0.55, -0.55][TOWERS - 1 - S.left]).applyAxisAngle(V(0, 1, 0), 0.35).add(V(...CASTLE)); S.sparks.push({ k: 'crumble', at, t: 0, long: 0.9, seed: S.t * 60 | 0 }); S.shake = 0.06; } if (S.left === 0) { S.rebuild = 1.6; say(S, 'The castle is gone', 1.5); } }
      if (S.rebuild > 0 && (S.rebuild -= step) <= 0) S.left = TOWERS;
      S.towers = S.towers.map((v, k) => toward(v, k >= TOWERS - S.left ? 1 : 0, 9, step));
      if (f.mode === 'open' && (S.next -= step) < 0) {
        S.since++;
        if (I.auto && !S.mine && S.since >= 2) { S.since = 0; S.step = (S.step + 1) % TOUR.length; change(S, TOUR[S.step]); }
        enter(S);
      }

      // the hand: yours, or the bot's
      if (I.auto) {
        if (S.swing) {
          const w = S.swing; w.t += dt; if (w.t < w.lead) { const u = 1 - Math.exp(-24 * dt); S.stroke = null; S.tip = [lerp(S.tip[0], w.a[0], u), lerp(S.tip[1], w.a[1], u)]; } else { const u = clamp((w.t - w.lead) / w.long, 0, 1); if (!w.down) { w.down = true; S.path = []; S.stroke = null; touch(S, ...w.a, true); } touch(S, lerp(w.a[0], w.b[0], u), lerp(w.a[1], w.b[1], u), true); if (u >= 1) { S.swing = null; S.stroke = null; } }
        } else {
          const rest = [470 + 14 * Math.sin(S.real * 1.3), 235 + 10 * Math.sin(S.real * 1.9)]; S.tip = S.tip.map((v, k) => toward(v, rest[k], 6, dt));
          if (botWants(f, S.bot, step, S.random) && stage) { const [cx, cy] = project(S.pose.position), base = [0.35, 2.75, 1.5, 0.05, 2.2][(f.cuts + S.opened) % 5] + (S.random() - 0.5) * 0.3, dx = Math.cos(base) * 150, dy = Math.sin(base) * 130; swipe(S, [cx - dx, cy - dy + 6], [cx + dx, cy + dy + 6], 0.11); S.bot.saw = ''; }
        }
      } else {
        S.swing &&= S.mineSwing ? S.swing : null; const over = m.y < VIEW && !S.drag;
        if (S.swing) { const w = S.swing; w.t += dt; const u = clamp(w.t / w.long, 0, 1); touch(S, lerp(w.a[0], w.b[0], u), lerp(w.a[1], w.b[1], u), true); if (u >= 1) { S.swing = null; S.mineSwing = false; S.stroke = null; } }
        else if (over && m.down) { if (m.clicked) S.path = []; touch(S, m.x, m.y, true); }
        else {
          const st = S.stroke, tapped = st && st.moved < 12 && !m.down, key = I.pressed.has('Space'); touch(S, over && m.inside ? m.x : S.tip[0], over && m.inside ? m.y : S.tip[1], false);
          if ((tapped || key) && stage) { const [cx, cy] = key ? project(HOME(S.kind)) : st.start, a = 0.5 + S.random() * 2.2; S.path = []; S.mineSwing = true; S.swing = { a: [cx - Math.cos(a) * 95, cy - Math.sin(a) * 95], b: [cx + Math.cos(a) * 95, cy + Math.sin(a) * 95], t: 0, long: 0.1 }; }
        }
      }
      S.path = S.path.filter((p) => S.real - p.t < 0.22);

      // everything that moves on by itself
      S.flash = toward(S.flash, 0, 10, dt); S.shake = toward(S.shake, 0, 9, dt);
      S.swayV.addScaledVector(V().copy(S.swayTo).sub(S.sway), 190 * step).multiplyScalar(Math.exp(-7 * step)); S.sway.addScaledVector(S.swayV, step); S.swayTo.multiplyScalar(Math.exp(-14 * step));
      // the next crab pushes what is left of the last one out of its way
    if (f.mode === 'walk') for (const p of S.pieces) { const d = Math.hypot(p.at.x, p.at.z) || 1; if (d < 2.3) { p.rest = 0; p.v.x += (p.at.x / d + 0.25) * 22 * step; p.v.z += (Math.abs(p.at.z) / d) * 9 * step; } }
    for (const p of S.pieces) { p.t += step; for (let k = 0; k < 3; k++) fall(p, step / 3); } S.pieces = S.pieces.filter((p) => p.t < 5.1);
      for (const d of S.drops) { d.t += step; if (d.land) { d.land += step; continue; } d.v.y -= 10 * step; d.at.addScaledVector(d.v, step); if (d.at.y < 0.02) d.land = 0.01; } S.drops = S.drops.filter((d) => !(d.land > 1.4)).slice(-420);
      S.sparks = S.sparks.filter((e) => (e.t += step) < e.long); if (S.run && (S.run.t += step) > 3.2) S.run = null;
    },
    draw(ctx, S) {
      render(ctx, S); if (!stage) { panel(ctx, S); return; } trail(ctx, S);
      const n = hitsFor(S.health * MODES[S.mode].health, S.blade.hit), f = S.fight;
      pill(ctx, 12, 12, S.note || (n >= 7 ? `${n} hits. It might as well be foam` : n === 1 ? 'One hit opens a crab' : `${n} hits open a crab`), { size: 16, color: S.note ? C.yellow : C.accent });
      if (f.mode === 'wind') { const [x, y] = project(V(-1.15, 2.75, 1)); pill(ctx, x, y - 14, 'now!', { align: 'center', size: 15, ink: C.yellow }); }
      if (S.word) { const [x, y] = project(V(0, 1.0, 1.4)); ctx.globalAlpha = clamp(S.word.left * 5, 0, 1); pill(ctx, x, y - 20 - S.word.t * 30, S.word.text, { align: 'center', size: 16 }); ctx.globalAlpha = 1; }
      panel(ctx, S);
    },
  });
})();
