// needs: glow
// Who does what on a game team: one door and the nine jobs behind it. Every gnome does one of them, and a sleeping gnome
// leaves its part out. The knight uses the door over and over and says what is missing.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, pill, DOT } = Glow;
  const W = U.W, VIEW = 430, PANEL = 46, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // In the order in which the knight misses them.
  const JOBS = [
    { key: 'code', name: 'Code', hat: '#4f9df0', title: 'Gameplay programmer', does: 'the door opens when somebody pushes it', says: 'It doesn’t open.' },
    { key: 'level', name: 'Level', hat: '#5fc26a', title: 'Level designer', does: 'the door stands in a wall, with a room behind it', says: 'Why is it on the lawn?' },
    { key: 'tests', name: 'Tests', hat: '#e9edf2', title: 'Tester', does: 'the door no longer shuts on people, because the tester was hit first', says: 'It threw me over the wall!' },
    { key: 'art', name: 'Art', hat: '#f0563f', title: 'Artists', does: 'the door has planks, iron and a stone frame', says: 'That gray box is a door?' },
    { key: 'design', name: 'Design', hat: '#f4d64a', title: 'Game designer', does: 'a lantern marks a door that opens, and boards mark one that never will', says: 'How do I know which one opens?' },
    { key: 'motion', name: 'Motion', hat: '#f7a531', title: 'Animator', does: 'the door swings', says: 'It just blinked open.' },
    { key: 'sound', name: 'Sound', hat: '#b77cf0', title: 'Sound designer', does: 'the door creaks open and thuds shut', says: 'Did it shut? I heard nothing.' },
    { key: 'text', name: 'Text', hat: '#f08ac0', title: 'Interface and translation', does: 'the prompt has words, in every language', says: 'What is ui.door.open?' },
    { key: 'enemies', name: 'Enemies', hat: '#3fc9c0', title: 'AI programmer', does: 'the monster knows what a door is', says: 'Your monster is broken.' },
  ];
  const WORDS = ['Open', 'Abrir', 'Ouvrir', 'Öffnen', 'Apri'];
  const DOORWAY = { x: 0, z: -0.6, wide: 1.1, tall: 1.72 }, LAWN = { x: -2.25, z: -0.6 }, FAKE = -2.45, TABLE = [1.75, 1.05], HOME = [-2.75, -2.75];

  // ---------------------------------------------------------------- the visit
  const actor = (x, z) => ({ x, z, y: 0, face: Math.PI / 2, pace: 0, going: false, list: [], k: 0, t: 0, act: '' });
  function run(a, dt, speed) {
    a.going = false; let step = a.list[a.k];
    while (step && step[0] === 'call') { step[1](); a.k++; a.t = 0; step = a.list[a.k]; }
    if (!step) { a.act = ''; return; }
    if (step[0] === 'go') {
      const dx = step[1] - a.x, dz = step[2] - a.z, far = Math.hypot(dx, dz), hop = speed * dt; a.act = ''; a.going = true; a.pace += dt * speed * 4.4; a.face = Math.atan2(dx, dz);
      if (far <= hop) { a.x = step[1]; a.z = step[2]; a.k++; a.t = 0; } else { a.x += dx / far * hop; a.z += dz / far * hop; }
    } else { a.act = step[1]; a.t += dt; if (step[3] != null) a.face = step[3]; if (a.t >= step[2]) { a.k++; a.t = 0; } }
  }
  const go = (x, z) => ['go', x, z], act = (name, secs, face) => ['do', name, secs, face], call = (fn) => ['call', fn];
  const EAST = Math.PI / 2, TO_US = -0.6;
  const first = (S) => (S.has.code && S.last && !S.has[S.last] ? JOBS.find((j) => j.key === S.last) : JOBS.find((j) => !S.has[j.key]));

  function visit(S) {
    const has = S.has, D = has.level ? DOORWAY : LAWN, knight = (S.knight = actor(-4.3, 0.55)), monster = (S.monster = actor(...HOME)), missing = first(S);
    S.door.want = S.door.open = 0; S.door.v = 0; S.prompt = 0; S.line = ''; S.done = false; S.word = (S.word + 1) % WORDS.length; S.puffs.push({ x: knight.x, z: knight.z, y: 0.5, t: 0, n: 14 });
    const swing = (to) => call(() => { if (S.door.want === to) return; S.door.want = to; if (to) noise(S, 'creak'); else if (!has.motion) noise(S, 'thud'); });
    const say = call(() => { S.line = missing ? missing.says : 'What door?'; });
    const list = [act('', 0.25)];
    if (!has.design) list.push(go(-0.85, FAKE), act('bonk', 0.8, EAST), act('shrug', 0.5, EAST));
    list.push(go(D.x - 1.05, D.z), call(() => { S.prompt = 1; }), act('reach', 0.75, EAST));
    if (!has.code) list.push(act('push', 1.5, EAST), say, act('talk', 2.4, TO_US));
    else {
      list.push(swing(1), call(() => { S.prompt = 0; monster.list = chase(); }), act('', has.motion ? 0.5 : 0.18, EAST));
      if (has.tests) list.push(go(D.x + 0.85, D.z), swing(0)); else list.push(go(D.x - 0.1, D.z), swing(0), act('squash', 0.3, EAST), call(() => { S.shake = 1; }), act('fly', 1.35, EAST), call(() => { knight.x = TABLE[0]; knight.z = TABLE[1]; S.puffs.push({ x: knight.x, z: knight.z, y: 0.1, t: 0, n: 22 }); S.shake = 0.6; }), act('flat', 0.7, TO_US));
      if (has.tests) { if (!has.level) list.push(go(-0.5, DOORWAY.z)); list.push(go(0.75, -0.45), go(...TABLE)); }
      list.push(say, act('talk', missing ? 2.4 : 3.4, TO_US));
    }
    list.push(call(() => { S.done = true; }), act('talk', 1e9, TO_US)); knight.list = list;
    function chase() {
      const beside = [go(0.75, -0.45), go(TABLE[0] - 0.75, TABLE[1] - 0.45), act('loom', 1e9, TO_US)], stuck = [go(D.x - 0.5, D.z), act('stuck', 1e9, EAST)];
      if (!has.enemies) return [act('wake', 0.7), ...stuck];
      return has.level ? [act('wake', 0.7), go(D.x - 1.05, D.z), act('reach', 0.4, EAST), swing(1), act('', 0.45, EAST), go(0.75, -0.6), swing(0), ...beside] : [act('wake', 0.7), go(LAWN.x, LAWN.z - 1.5), go(-0.5, DOORWAY.z), ...beside];
    }
  }

  // A gnome runs to the door, does its part and runs back. Its part counts from the moment the work is done.
  const OUT = 0.6, WORK = 0.55, BACK = 0.6;
  function toggle(S, k) {
    const { key } = JOBS[k], g = S.gnomes[k]; S.last = key;
    if (S.has[key]) { S.has[key] = false; g.t = -1; S.puffs.push({ ...spot(S), y: 0.8, t: 0, n: 16 }); visit(S); } else if (g.t < 0) g.t = 0;
  }
  const spot = (S) => { const D = S.has.level ? DOORWAY : LAWN; return { x: D.x - 0.3, z: D.z }; };

  // ---------------------------------------------------------------- the sound designer's work
  let audio = null;
  const wake = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { audio = null; } };
  function noise(S, kind) {
    if (!S.has.sound) return;
    S.rings.push({ t: 0, kind, ...spot(S) });
    if (!S.mine || audio?.state !== 'running') return;
    const now = audio.currentTime, out = audio.createGain(); out.connect(audio.destination);
    if (kind === 'creak') {
      const saw = audio.createOscillator(), wobble = audio.createOscillator(), deep = audio.createGain(), band = audio.createBiquadFilter(); saw.type = 'sawtooth'; saw.frequency.setValueAtTime(95, now); saw.frequency.linearRampToValueAtTime(210, now + 0.3); saw.frequency.linearRampToValueAtTime(140, now + 0.6); wobble.frequency.value = 23; deep.gain.value = 34; wobble.connect(deep).connect(saw.frequency); band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 3;
      out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(0.16, now + 0.05); out.gain.exponentialRampToValueAtTime(0.001, now + 0.62); saw.connect(band).connect(out); for (const o of [saw, wobble]) { o.start(now); o.stop(now + 0.65); }
    } else {
      const low = audio.createOscillator(), size = Math.floor(audio.sampleRate * 0.12), buffer = audio.createBuffer(1, size, audio.sampleRate), hiss = audio.createBufferSource(), data = buffer.getChannelData(0); for (let k = 0; k < size; k++) data[k] = (Math.random() * 2 - 1) * (1 - k / size) ** 3;
      low.frequency.setValueAtTime(120, now); low.frequency.exponentialRampToValueAtTime(45, now + 0.18); out.gain.setValueAtTime(0.4, now); out.gain.exponentialRampToValueAtTime(0.001, now + 0.3); hiss.buffer = buffer; low.connect(out); hiss.connect(out); low.start(now); low.stop(now + 0.32); hiss.start(now);
    }
  }

  // ---------------------------------------------------------------- the camera
  const LENS = 30, EYE = [-7.0, 5.0, 7.9], AIM = [0.05, 0.42, -0.05];
  const cam = (() => { const f = AIM.map((v, k) => v - EYE[k]), n = Math.hypot(...f), fwd = f.map((v) => v / n), side = [-fwd[2], 0, fwd[0]], s = Math.hypot(...side), right = side.map((v) => v / s), up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]]; return { fwd, right, up, zoom: VIEW / 2 / Math.tan(LENS / 2 * Math.PI / 180) }; })();
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function project(x, y, z) { const d = [x - EYE[0], y - EYE[1], z - EYE[2]], k = cam.zoom / dot(d, cam.fwd); return [W / 2 + dot(d, cam.right) * k, VIEW / 2 - dot(d, cam.up) * k, k]; }
  function onGround(px, py) { const a = (px - W / 2) / cam.zoom, b = (VIEW / 2 - py) / cam.zoom, d = cam.fwd.map((v, k) => v + cam.right[k] * a + cam.up[k] * b), k = -EYE[1] / d[1]; return [EYE[0] + d[0] * k, EYE[2] + d[2] * k]; }
  const SLOT = (W - 12) / JOBS.length, slotX = (k) => 6 + SLOT * (k + 0.5), PLACE = JOBS.map((_, k) => onGround(slotX(k), VIEW - 16));

  // ---------------------------------------------------------------- shapes
  const TINT = Object.fromEntries(Object.entries({ lawn: '#3f7a4c', path: '#b59a78', stone: '#8b93a8', stone2: '#a3a9bb', stone3: '#767e95', cap: '#b9bfce', floor: '#b87b4a', floor2: '#a66b3e', plaster: '#d9a873', plank: '#a5552f', plank2: '#8d4527', plank3: '#b9663a', iron: '#2c2f3a', gold: '#ffc64a', gray: '#9aa0a8', gray2: '#83898f', wood: '#7a4a2e', wood2: '#96603a', steel: '#c3ccdc', steel2: '#8f9ab0', red: '#e0382e', red2: '#b3242a', skin: '#f2bd98', beard: '#f3eee4', fur: '#f2803a', fur2: '#d9642a', belly: '#ffd9a0', horn: '#fff1d0', dark: '#1c1a24', leaf: '#2f6d55', leaf2: '#3f8a62', leaf3: '#245746', coat: '#39465e', book1: '#c4493d', book2: '#3f7fae', book3: '#d9a441', book4: '#5c8a4f', paper: '#f6efdf' }).map(([k, v]) => [k, light(v)]));
  const ball = (r, n = 8, y = 0, tall = 1) => Array.from({ length: n + 1 }, (_, k) => { const a = -Math.PI / 2 + k / n * Math.PI; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * tall]; });
  function rod(s, a, b, r, tint, { r2 = r, glow = 0, n = 7 } = {}) {
    const d = b.map((v, k) => v - a[k]), len = Math.hypot(...d) || 1, u = Math.abs(d[1]) / len > 0.9 ? [1, 0, 0] : [0, 1, 0], p = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], pl = Math.hypot(...p), e = p.map((v) => v / pl), f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]].map((v) => v / len), at = (q, k, w) => { const c = k / n * TAU; return q.map((v, i) => v + (Math.cos(c) * e[i] + Math.sin(c) * f[i]) * w); };
    s.middle = a.map((v, k) => (v + b[k]) / 2); for (let k = 0; k < n; k++) s.face([at(a, k, r), at(a, k + 1, r), at(b, k + 1, r2), at(b, k, r2)], tint, glow); s.middle = [0, 0, 0]; return s;
  }
  const { x: DX, z: DZ, wide: DW, tall: DT } = DOORWAY, NORTH = -3.5, SOUTH = 1.35, EASTWALL = 4.3;
  function house() {
    let s = new Glow.Solid();
    for (let row = 0; row < 9; row++) for (let z = NORTH, k = 0; z < SOUTH - 0.02; k++) {
      const y = 0.15 + row * 0.27, long = Math.min(0.34 + 0.4 * U.hash(row, k, 3), SOUTH - z), cut = [[z, z + long]];
      for (const [a, b] of cut) {
        const lo = DZ - DW / 2 - 0.02, hi = DZ + DW / 2 + 0.02, parts = y - 0.13 > DT ? [[a, b]] : [[a, Math.min(b, lo)], [Math.max(a, hi), b]].filter(([p, q]) => q - p > 0.03 && (q <= lo + 1e-6 || p >= hi - 1e-6));
        for (const [p, q] of parts) { const w = U.hash(row, k, 8); s.box(DX + (w - 0.5) * 0.05, y, (p + q) / 2, 0.32, 0.262, q - p - 0.012, w < 0.33 ? TINT.stone : w < 0.7 ? TINT.stone2 : TINT.stone3, { bevel: 0.035 }); }
      }
      z += long;
    }
    s.box(DX, 1.2, (NORTH + DZ - DW / 2) / 2, 0.2, 2.35, DZ - DW / 2 - NORTH, TINT.iron, { bevel: 0 }).box(DX, 1.2, (SOUTH + DZ + DW / 2) / 2, 0.2, 2.35, SOUTH - DZ - DW / 2 - 0.05, TINT.iron, { bevel: 0 }).box(DX, 2.1, DZ, 0.2, 0.7, DW, TINT.iron, { bevel: 0 });
    for (let z = NORTH + 0.2; z < SOUTH; z += 0.62) s.box(DX, 2.68, z, 0.4, 0.34, 0.36, TINT.cap, { bevel: 0.04 }); s.box(DX, 2.49, (NORTH + SOUTH) / 2, 0.42, 0.1, SOUTH - NORTH + 0.1, TINT.cap, { bevel: 0.03 });
    const wall = s.build(); s = new Glow.Solid();
    // the room: floor, two walls, a shelf of books, a hearth, and the chest on its table
    for (let k = 0; k < 17; k++) s.box(2.18, 0.03, NORTH + 0.17 + k * 0.345, 4.2, 0.08, 0.335, k % 2 ? TINT.floor : TINT.floor2, { bevel: 0.012 });
    s.box(2.15, 1.25, NORTH - 0.1, 4.6, 2.5, 0.2, TINT.plaster, { bevel: 0.02 }).box(EASTWALL + 0.1, 1.25, -0.55, 0.2, 2.5, 6, TINT.plaster, { bevel: 0.02 }); for (const y of [0.16, 2.4]) s.box(2.15, y, NORTH + 0.03, 4.4, 0.16, 0.1, TINT.wood).box(EASTWALL - 0.03, y, -0.55, 0.1, 0.16, 5.9, TINT.wood);
    for (const z of [-3.3, -1.5, 0.3, 2.1]) s.box(EASTWALL - 0.04, 1.25, z, 0.14, 2.4, 0.14, TINT.wood, { bevel: 0.02 });
    for (let shelf = 0; shelf < 3; shelf++) { s.box(EASTWALL - 0.2, 0.75 + shelf * 0.52, -0.6, 0.34, 0.05, 1.5, TINT.wood2, { bevel: 0.01 }); for (let z = -1.28, k = 0; z < 0.05; k++) { const w = 0.06 + 0.06 * U.hash(k, shelf, 5), h = 0.26 + 0.14 * U.hash(k, shelf, 6); if (U.hash(k, shelf, 9) > 0.13) s.box(EASTWALL - 0.2, 0.78 + shelf * 0.52 + h / 2, z + w / 2, 0.22, h, w - 0.012, [TINT.book1, TINT.book2, TINT.book3, TINT.book4][Math.floor(U.hash(k, shelf, 7) * 4)], { bevel: 0.01 }); z += w; } }
    s.box(2.9, 0.75, NORTH + 0.2, 1.3, 1.5, 0.5, TINT.stone3, { bevel: 0.05 }).box(2.9, 0.42, NORTH + 0.44, 0.8, 0.7, 0.06, TINT.dark, { bevel: 0.01 }).box(2.9, 1.52, NORTH + 0.24, 1.5, 0.12, 0.62, TINT.wood, { bevel: 0.02 });
    s.move(2.75, 0, 0.95).turned([[0.52, 0.5], [0.54, 0.53], [0.54, 0.58], [0, 0.585]], 20, TINT.wood2).turned([[0.26, 0.05], [0.09, 0.14], [0.08, 0.5]], 12, TINT.wood).move();
    s.box(2.75, 0.72, 0.95, 0.5, 0.26, 0.34, TINT.wood, { bevel: 0.02 }).box(2.75, 0.86, 0.95, 0.42, 0.05, 0.26, TINT.gold, { bevel: 0.02, glow: 1.5 }); for (const x of [-0.17, 0.17]) s.box(2.75 + x, 0.72, 0.95, 0.05, 0.28, 0.36, TINT.gold, { bevel: 0.01 }); s.middle = [2.75, 1.0, 0.7]; s.box(2.75, 1.02, 0.72, 0.5, 0.2, 0.1, TINT.wood, { bevel: 0.02 }); s.middle = [0, 0, 0];
    return [wall, s.build()];
  }
  // The frame and the leaf: a gray box until the artists have been, planks and iron after. The leaf turns round its far edge.
  function frame(art) { const s = new Glow.Solid(), t = art ? TINT.cap : TINT.gray2, b = art ? 0.045 : 0.004; for (const q of [-1, 1]) if (art) for (let k = 0; k < 4; k++) s.box(0, 0.23 + k * 0.45, q * (DW / 2 + 0.07), 0.46, 0.44, k % 2 ? 0.24 : 0.3, k % 2 ? TINT.stone2 : t, { bevel: b }); else s.box(0, DT / 2, q * (DW / 2 + 0.07), 0.42, DT, 0.2, t, { bevel: b }); s.box(0, DT + 0.13, 0, 0.5, 0.26, DW + 0.56, t, { bevel: b }); if (art) s.box(-0.02, DT + 0.14, 0, 0.56, 0.34, 0.3, TINT.stone2, { bevel: b }); s.box(0, 0.03, 0, 0.5, 0.07, DW, art ? TINT.stone3 : t, { bevel: 0.01 }); return s.build(); }
  function leaf(art, boards) {
    const s = new Glow.Solid(); if (!art) { s.box(0, DT / 2, DW / 2, 0.12, DT - 0.04, DW - 0.03, TINT.gray, { bevel: 0.004 }); s.box(-0.1, 0.85, DW - 0.18, 0.1, 0.1, 0.1, TINT.gray2, { bevel: 0.004 }); }
    else { for (let k = 0; k < 5; k++) s.box(0, DT / 2, (k + 0.5) * DW / 5, 0.1, DT - 0.05, DW / 5 - 0.014, [TINT.plank, TINT.plank2, TINT.plank3][Math.floor(U.hash(k, 4) * 3)], { bevel: 0.02 }); for (const y of [0.36, 1.32]) { s.box(0, y, DW / 2 - 0.02, 0.15, 0.12, DW - 0.1, TINT.iron, { bevel: 0.015 }); for (const z of [0.15, 0.45, 0.75]) for (const q of [-1, 1]) s.box(q * 0.08, y, z, 0.035, 0.05, 0.05, TINT.steel, { bevel: 0.012 }); } for (const q of [-1, 1]) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, b = (k + 1) / 10 * TAU, p = (w) => [q * 0.09, 0.82 + Math.cos(w) * 0.09, DW - 0.2 + Math.sin(w) * 0.09]; rod(s, p(a), p(b), 0.02, TINT.gold, { n: 5 }); } }
    if (boards) for (const [y, tilt] of [[0.55, 0.22], [0.98, -0.2], [1.38, 0.1]]) { rod(s, [-0.13, y - tilt, -0.12], [-0.13, y + tilt, DW + 0.12], 0.075, TINT.wood2, { n: 4 }); }
    return s.build();
  }
  function lantern() { const s = new Glow.Solid(); rod(s, [-0.16, 0.42, 0], [-0.42, 0.42, 0], 0.022, TINT.iron); rod(s, [-0.4, 0.42, 0], [-0.4, 0.3, 0], 0.012, TINT.iron); s.move(-0.4, 0, 0).turned([[0.03, 0.02], [0.09, 0.05], [0.1, 0.08]], 8, TINT.iron, { smooth: false }).turned([[0.085, 0.08], [0.095, 0.24]], 8, light('#ffb545', 3.4), { smooth: false, glow: 1.3 }).turned([[0.13, 0.24], [0.05, 0.31], [0, 0.32]], 8, TINT.iron, { smooth: false }).move(); return s.build(); }

  function knightBody() {
    const s = new Glow.Solid(); s.turned([[0.13, 0.24], [0.2, 0.26], [0.185, 0.4], [0.215, 0.56], [0.13, 0.66], [0, 0.67]], 16, [TINT.red2, TINT.steel2, TINT.steel, TINT.steel, TINT.steel]).turned([[0.2, 0.36], [0.212, 0.375], [0.212, 0.42], [0.2, 0.435]], 16, TINT.wood);
    s.move(0, 0.83, 0).turned([[0.13, -0.16], [0.185, -0.1], [0.195, 0.05], [0.15, 0.16], [0, 0.21]], 18, TINT.steel).move(); s.box(0, 0.83, 0.165, 0.25, 0.045, 0.06, TINT.dark, { bevel: 0.008 }).box(0, 0.76, 0.185, 0.03, 0.18, 0.04, TINT.steel2, { bevel: 0.008 }); for (const q of [-1, 1]) s.box(q * 0.06, 0.832, 0.195, 0.035, 0.028, 0.02, light('#fff3c4'), { bevel: 0.004, glow: 1.2 });
    for (let k = 0; k < 9; k++) { const a = k / 8, p = [0, 1.03 + Math.sin(a * 2.4) * 0.17, 0.05 - a * 0.36]; s.move(...p).turned(ball(0.075 - 0.03 * Math.abs(a - 0.35), 6), 8, k % 2 ? TINT.red : TINT.red2).move(); }
    for (let k = 0; k < 6; k++) { const a = -0.9 + k * 0.3, b = a + 0.3, p = (w, y, r) => [Math.sin(w + Math.PI) * r, y, Math.cos(w + Math.PI) * r]; s.middle = [0, 0.4, 0]; s.face([p(a, 0.62, 0.2), p(b, 0.62, 0.2), p(b, 0.14, 0.33 + 0.02 * (k % 2)), p(a, 0.14, 0.33 + 0.02 * ((k + 1) % 2))], TINT.red); s.middle = [0, 0.4, -1]; s.face([p(a, 0.62, 0.19), p(b, 0.62, 0.19), p(b, 0.14, 0.32), p(a, 0.14, 0.32)], TINT.red2); } s.middle = [0, 0, 0];
    return s.build();
  }
  const limb = (list) => { const s = new Glow.Solid(); for (const [a, b, r, tint, r2] of list) { rod(s, a, b, r, tint, { r2, n: 9 }); s.move(...b).turned(ball((r2 ?? r) * 1.12, 6), 9, tint).move(); } return s.build(); };
  function monsterBody() {
    const s = new Glow.Solid(), wob = (k, i) => 1 + 0.05 * (U.hash(k, i, 2) - 0.5); s.turned([[0.2, 0.2], [0.42, 0.28], [0.5, 0.55], [0.44, 0.9], [0.3, 1.16], [0, 1.27]], 20, [TINT.fur2, TINT.fur, TINT.fur, TINT.fur, TINT.fur], { wobble: wob });
    s.move(0, 0.56, 0.17).turned(ball(0.35, 8, 0, 1.05), 16, TINT.belly).move();
    for (const q of [-1, 1]) { s.move(q * 0.15, 0.98, 0.32).turned(ball(0.105, 8), 12, TINT.paper).move(q * 0.14, 0.98, 0.41).turned(ball(0.048, 6), 8, TINT.dark).move(); rod(s, [q * 0.24, 1.12, 0], [q * 0.4, 1.32, 0.02], 0.075, TINT.horn, { r2: 0.05 }); rod(s, [q * 0.4, 1.32, 0.02], [q * 0.36, 1.5, 0.05], 0.05, TINT.horn, { r2: 0.008 }); s.box(q * 0.1, 0.74, 0.44, 0.05, 0.09, 0.04, TINT.paper, { bevel: 0.01, top: 0.4 }); }
    s.box(0, 0.79, 0.41, 0.34, 0.045, 0.08, TINT.dark, { bevel: 0.01 }); return s.build();
  }
  function gnomeShape(k) {
    const s = new Glow.Solid(), hat = light(JOBS[k].hat), dim = hat.map((v) => v * 0.6), key = JOBS[k].key; for (const q of [-1, 1]) s.box(q * 0.08, 0.05, 0.03, 0.11, 0.1, 0.19, TINT.wood, { bevel: 0.03 });
    s.turned([[0.16, 0.08], [0.19, 0.12], [0.17, 0.26], [0.1, 0.36]], 14, [dim, dim, dim]).move(0, 0.4, 0.015).turned(ball(0.12), 14, TINT.skin).move(0, 0.4, 0.135).turned(ball(0.032, 6), 8, light('#ee8f74')).move(); for (const q of [-1, 1]) s.box(q * 0.048, 0.43, 0.125, 0.026, 0.034, 0.02, TINT.dark, { bevel: 0.006 });
    s.move(0, 0.33, 0.055).turned([[0, -0.17], [0.05, -0.1], [0.11, 0], [0.09, 0.05]], 12, TINT.beard).move().turned([[0.155, 0.45], [0.16, 0.49], [0.1, 0.62], [0.045, 0.78], [0, 0.86]], 16, hat);
    const hand = [0.22, 0.27, 0.08]; rod(s, [0.12, 0.3, 0], hand, 0.045, dim); rod(s, [-0.12, 0.3, 0], [-0.2, 0.2, 0.08], 0.045, dim); s.move(...hand).turned(ball(0.05, 6), 8, TINT.skin).move();
    const [x, y, z] = hand, stick = (len, tint = TINT.wood2) => rod(s, [x, y - 0.1, z], [x, y + len, z], 0.017, tint);
    if (key === 'code') { rod(s, [x, y - 0.06, z], [x, y + 0.26, z], 0.026, TINT.steel); for (const q of [-1, 1]) s.box(x + q * 0.05, y + 0.32, z, 0.035, 0.13, 0.05, TINT.steel, { bevel: 0.01 }); s.box(x, y + 0.265, z, 0.13, 0.05, 0.05, TINT.steel, { bevel: 0.01 }); }
    if (key === 'level') { stick(0.4); s.box(x + 0.1, y + 0.33, z, 0.19, 0.13, 0.015, hat, { bevel: 0.004 }); }
    if (key === 'art') { stick(0.24); s.box(x, y + 0.27, z, 0.1, 0.06, 0.04, TINT.steel, { bevel: 0.01 }).box(x, y + 0.34, z, 0.1, 0.1, 0.045, hat, { bevel: 0.02, glow: 0.4 }); }
    if (key === 'motion') { stick(0.12); s.box(x, y + 0.2, z, 0.22, 0.15, 0.025, TINT.dark, { bevel: 0.01 }); for (let q = 0; q < 4; q++) s.box(x - 0.078 + q * 0.052, y + 0.29, z, 0.03, 0.035, 0.03, q % 2 ? TINT.dark : TINT.paper, { bevel: 0.004 }); }
    if (key === 'sound') { rod(s, [x, y, z], [x, y + 0.14, z], 0.02, TINT.gold); rod(s, [x, y + 0.14, z], [x + 0.03, y + 0.3, z + 0.03], 0.025, TINT.gold, { r2: 0.1, n: 10 }); }
    if (key === 'design') { rod(s, [x - 0.12, y + 0.02, z + 0.03], [x + 0.12, y + 0.06, z + 0.03], 0.045, light('#9fd0ff'), { n: 10 }); stick(0.02); }
    if (key === 'text') { stick(0.14); s.box(x, y + 0.24, z, 0.25, 0.17, 0.03, TINT.paper, { bevel: 0.01 }); for (const q of [0, 1, 2]) s.box(x - 0.02 * (q === 2), y + 0.285 - q * 0.045, z + 0.018, q === 2 ? 0.12 : 0.18, 0.016, 0.008, TINT.dark, { bevel: 0 }); }
    if (key === 'enemies') { stick(0.1); s.move(x, y + 0.2, z).turned(ball(0.09), 10, TINT.fur).move(); for (const q of [-1, 1]) { rod(s, [x + q * 0.05, y + 0.27, z], [x + q * 0.09, y + 0.36, z], 0.022, TINT.horn, { r2: 0.004 }); s.box(x + q * 0.033, y + 0.215, z + 0.083, 0.024, 0.03, 0.02, TINT.dark, { bevel: 0.004 }); } }
    if (key === 'tests') { stick(0.1, TINT.dark); for (let q = 0; q < 12; q++) { const p = (w) => [x + Math.cos(w) * 0.09, y + 0.21 + Math.sin(w) * 0.09, z]; rod(s, p(q / 12 * TAU), p((q + 1) / 12 * TAU), 0.02, TINT.dark, { n: 5 }); } s.box(x, y + 0.21, z, 0.13, 0.13, 0.008, light('#a9e4ff'), { bevel: 0.002, glow: 0.35 }); }
    return s.build();
  }
  function tree(seed) { const s = new Glow.Solid(); rod(s, [0, -0.1, 0], [0.05, 0.9, 0], 0.13, TINT.wood); for (let k = 0; k < 4; k++) { const y = 0.6 + k * 0.62, r = 0.98 - k * 0.21; s.turned([[r, y], [r * 0.93, y + 0.05], [r * 0.32, y + 0.7], [0, y + 0.86]], 11, [TINT.leaf3, k % 2 ? TINT.leaf : TINT.leaf2, TINT.leaf2], { smooth: false, wobble: (q, i) => (i < 2 ? 0.8 + 0.36 * U.hash(q, k, seed) : 1) }); } return s.build(); }

  let stage;
  function build() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 1, 40), time = { value: 0 }; scene.fog = new T.Fog(0x0c1a33, 11.5, 21);
    camera.position.set(...EYE); camera.lookAt(...AIM);
    scene.add(new T.HemisphereLight(0x86aaff, 0x2c3c48, 1.15)); const moon = new T.DirectionalLight(0xa9c6ff, 2.5); moon.position.set(-5.5, 7.5, 5); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 }); moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.025; moon.shadow.radius = 3; scene.add(moon);
    // the light of the hearth: a lamp for the room, and a low light that leaves through the doorway. A sheet nobody sees
    // stands on top of the wall and holds back the rest of it
    const fire = new T.PointLight(0xffa04d, 11, 5.4, 1.3); fire.position.set(2.5, 1.65, -0.5); scene.add(fire);
    const spill = new T.DirectionalLight(0xff9440, 7.5); spill.position.set(4, 1.85, -0.6); spill.target.position.set(0, 0.6, -0.6); spill.castShadow = true; spill.shadow.mapSize.set(1024, 1024); Object.assign(spill.shadow.camera, { left: -5, right: 5, top: 4, bottom: -3, near: 0.1, far: 13 }); spill.shadow.bias = -0.001; spill.shadow.normalBias = 0.02; spill.shadow.radius = 4; scene.add(spill, spill.target);
    const glim = new T.PointLight(0xffb04a, 0, 3.2, 1.6); glim.position.set(-0.6, 1.95, DZ); scene.add(glim);
    const put = (geometry, material, parent = scene) => { const mesh = new T.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
    const lawn = new Glow.Solid(); lawn.middle = [0, -5, 0]; lawn.face([[-22, 0, -22], [22, 0, -22], [22, 0, 14], [-22, 0, 14]], TINT.lawn);
    put(lawn.build(), Glow.clay({ grain: 0.5, scale: 5, rim: [0, 0, 0], color: `float wind = 0.16 * sin(vSpot.x * 1.7) + 0.13 * (noise2(vSpot.xz * 5.0) - 0.5), way = smoothstep(0.52, 0.40, abs(vSpot.z + 0.6 - 1.15 * smoothstep(-2.2, -5.2, vSpot.x) + wind)) * step(vSpot.x, 0.3); vec2 cell = vSpot.xz * vec2(2.6, 3.4) + noise2(vSpot.xz * 2.0) * 0.7; float slab = smoothstep(0.10, 0.2, min(abs(fract(cell.x + 0.5 * mod(floor(cell.y), 2.0)) - 0.5) * -1.0 + 0.5, 0.5 - abs(fract(cell.y) - 0.5))); diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * noise2(vSpot.xz * 1.3)), vec3(0.36, 0.30, 0.24) * (0.45 + 0.6 * slab), way);` })).castShadow = false;
    const matte = Glow.clay({ grain: 0.22, scale: 9, rim: [0.03, 0.05, 0.09] }), metal = Glow.clay({ grain: 0.08, scale: 14, rough: 0.42, metal: 0.35, rim: [0.22, 0.26, 0.4] }), fur = Glow.clay({ grain: 0.35, scale: 22, rim: [0.45, 0.22, 0.12] }); house().forEach((part, k) => { put(part, matte).castShadow = !k; });
    const veil = new Glow.Solid(); veil.box(0, 8.5, -9.4, 0.05, 12, 21.4, TINT.dark, { bevel: 0 }).box(0, 4, -11.8, 0.05, 8, 16.6, TINT.dark, { bevel: 0 }); put(veil.build(), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    [[-4.6, -3.7, 1.15, 1], [-2.6, -5.2, 1.3, 2], [-6.3, -1.6, 1.0, 3], [-0.6, -6.2, 1.35, 4], [-6.6, -4.9, 1.4, 5], [2.2, -6.6, 1.5, 6], [5.9, -4.4, 1.4, 7], [-8.4, -2.8, 1.3, 9], [6.2, 0.6, 1.1, 8]].forEach(([x, z, size, seed]) => { const m = put(tree(seed), Glow.clay({ grain: 0.2, rim: [0.03, 0.08, 0.1], uniforms: { uTime: time }, vertex: 'transformed.x += sin(uTime * 0.9 + position.y * 1.4) * 0.014 * position.y;' })); m.position.set(x, 0, z); m.scale.setScalar(size); });
    // grass, bent by the wind
    const blade = new T.BufferGeometry(), P = [], N = [], CO = [], G = []; for (let k = 0; k < 5; k++) { const a = k * 1.3, x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05, h = 0.11 + 0.05 * (k % 3); const foot = [x - 0.014, 0, z], other = [x + 0.014, 0, z], tip = [x * 1.9, h, z * 1.9]; P.push(...foot, ...other, ...tip, ...other, ...foot, ...tip); for (let q = 0; q < 6; q++) { N.push(0, 1, 0); CO.push(...light(q % 3 < 2 ? '#2f6b46' : '#7cc473')); G.push(0); } } for (const [name, list, size] of [['position', P, 3], ['normal', N, 3], ['color', CO, 3], ['glow', G, 1]]) blade.setAttribute(name, new T.BufferAttribute(new Float32Array(list), size));
    const grass = new T.InstancedMesh(blade, Glow.clay({ grain: 0.3, rim: [0, 0, 0], uniforms: { uTime: time }, vertex: 'transformed.x += sin(uTime * 1.6 + instanceMatrix[3].x * 1.4 + instanceMatrix[3].z) * position.y * 0.22;' }), 2600), m4 = new T.Matrix4(), q4 = new T.Quaternion(), up = new T.Vector3(0, 1, 0); let n = 0;
    for (let k = 0; k < 6000 && n < 2600; k++) { const x = -8.5 + 14 * U.hash(k, 1, 40), z = -5.5 + 10.5 * U.hash(k, 2, 40), way = Math.abs(z + 0.6 - 1.15 * ease((-2.2 - x) / 3)); if ((x > -0.25 && x < 4.6 && z > -3.7 && z < 2.5) || (x < 0 && way < 0.55) || PLACE.some(([a, b]) => Math.hypot(a - x, b - z) < 0.3)) continue; grass.setMatrixAt(n++, m4.compose(new T.Vector3(x, 0, z), q4.setFromAxisAngle(up, k), new T.Vector3().setScalar(0.7 + 0.8 * U.hash(k, 3, 40)))); }
    grass.count = n; grass.receiveShadow = true; grass.frustumCulled = false; scene.add(grass);
    const doorway = (z, boards) => { const all = new T.Object3D(); scene.add(all); return { all, looks: [false, true].map((art) => { const group = new T.Object3D(), hinge = new T.Object3D(); all.add(group); put(frame(art), matte, group); hinge.position.set(0, 0, -DW / 2); group.add(hinge); const m = put(leaf(art, false), matte, hinge), shut = boards ? put(leaf(art, true), matte, hinge) : null; return { group, hinge, m, shut }; }) }; };
    const door = doorway(DZ, false), fake = doorway(FAKE, true); fake.all.position.set(-0.13, 0, FAKE); const lamp = put(lantern(), matte); lamp.position.set(0, 1.86, DZ);
    const man = (body, material, legs, arms, hip, shoulder) => { const all = new T.Object3D(), group = new T.Object3D(); scene.add(all); all.add(group); put(body, material, group); const pair = (shape, [x, y, z]) => [-1, 1].map((q) => { const m = put(shape, material, group); m.position.set(q * x, y, z); m.scale.x = q; return m; }); return { all, group, legs: pair(legs, hip), arms: pair(arms, shoulder) }; };
    const knight = man(knightBody(), metal, limb([[[0, 0, 0], [0, -0.2, 0], 0.065, TINT.steel2], [[0, -0.22, 0], [0, -0.23, 0.08], 0.062, TINT.iron]]), limb([[[0, 0, 0], [0.07, -0.2, 0.03], 0.06, TINT.steel], [[0.07, -0.2, 0.03], [0.06, -0.24, 0.07], 0.055, TINT.wood]]), [0.085, 0.29, 0], [0.2, 0.56, 0]);
    const monster = man(monsterBody(), fur, limb([[[0, 0, 0], [0, -0.17, 0], 0.14, TINT.fur2], [[0, -0.2, 0], [0, -0.21, 0.12], 0.12, TINT.fur2]]), limb([[[0, 0, 0], [0.16, -0.32, 0.05], 0.13, TINT.fur, 0.1], [[0.16, -0.32, 0.05], [0.14, -0.4, 0.1], 0.11, TINT.fur2]]), [0.21, 0.32, 0], [0.42, 0.86, 0]);
    const gnomes = JOBS.map((_, k) => { const skin = Glow.clay({ grain: 0.12, scale: 16, rim: [0.14, 0.18, 0.3], uniforms: { uSleep: { value: 1 } }, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * vec3(0.42, 0.5, 0.7), uSleep * 0.8);' }), all = new T.Object3D(); scene.add(all); const mesh = put(gnomeShape(k), skin, all); return { all, mesh, skin }; });
    const lines = Glow.lines(260, W, VIEW), dots = Glow.sprites(900); scene.add(lines, dots);
    return (stage = { view, scene, camera, time, door, fake, lamp, glim, fire, spill, knight, monster, gnomes, lines, dots });
  }

  // ---------------------------------------------------------------- the picture
  const spin = (a, b, u) => a + (((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI) * u;
  function pose(body, a, S, big) {
    const t = S.t, stride = Math.sin(a.pace) * (a.going || a.act === 'stuck' ? 0.75 : 0), bob = a.going || a.act === 'stuck' ? Math.abs(Math.cos(a.pace)) * 0.055 : Math.sin(t * 2.2) * 0.008;
    body.all.position.set(a.x, 0.03, a.z); body.all.rotation.set(0, a.look, 0); body.all.scale.set(1, 1, 1); body.group.position.set(0, bob, 0); body.group.rotation.set(a.going ? 0.12 : 0, 0, 0); body.group.scale.set(1, 1, 1);
    body.legs[0].rotation.x = stride; body.legs[1].rotation.x = -stride; let left = -stride * 0.8, right = stride * 0.8, side = 0.06 + Math.sin(t * 2.2) * 0.03;
    const u = a.t;
    if (a.act === 'bonk') { const hit = Math.max(0, Math.sin(u * 8)) * Math.exp(-u * 2.2); body.all.position.x += 0.34 - ease(u / 0.12) * 0.1 - 0.2 * ease((u - 0.1) / 0.5); body.group.rotation.x = 0.12 - hit * 0.5; left = right = -0.4; }
    if (a.act === 'shrug') side = 0.7 * Math.sin(ease(u / 0.5) * Math.PI);
    if (a.act === 'reach') { right = -1.35 * ease(u / 0.25); body.all.position.x += 0.12 * ease(u / 0.25); }
    if (a.act === 'push') { left = right = -1.5; body.all.position.x += 0.38 + Math.sin(t * 30) * 0.012; body.group.rotation.x = 0.42; body.legs[0].rotation.x = Math.sin(t * 9) * 0.5; body.legs[1].rotation.x = -Math.sin(t * 9) * 0.5; }
    if (a.act === 'talk') { side = 0.25 + 0.2 * Math.sin(t * 5); body.group.rotation.z = Math.sin(t * 2.6) * 0.04; }
    if (a.act === 'squash') { body.group.scale.set(1.35, 1.25, 0.35); left = right = -2.6; }
    if (a.act === 'fly') { const v = u / 1.35, D = S.has.level ? DOORWAY : LAWN; a.y = Math.sin(v * Math.PI) * 4.6; body.all.position.set(lerp(D.x, TABLE[0], v), a.y, lerp(D.z, TABLE[1], v)); body.group.position.y = -0.4; body.all.rotation.set(0, a.look, 0); body.group.rotation.set(-v * 16, 0, 0); body.all.position.y += 0.4; body.all.scale.set(1, 1 + 0.5 * Math.cos(v * Math.PI) ** 2, 1); left = right = -2.8; } else a.y = 0;
    if (a.act === 'flat') { const k = ease((u - 0.35) / 0.35); body.group.rotation.x = -1.5 * (1 - k); body.group.position.y = 0.16 * (1 - k); }
    if (a.act === 'wake') { const k = Math.sin(clamp(u / 0.7, 0, 1) * Math.PI); body.all.position.y += k * 0.35; side = k; }
    if (a.act === 'stuck') { left = right = -1.7 + Math.sin(t * 13) * 0.35; body.all.position.x += Math.abs(Math.sin(a.pace * 0.5)) * -0.14; body.group.rotation.x = 0.2; }
    if (a.act === 'loom') { left = right = -2.5 + Math.sin(t * 6) * 0.12; body.group.scale.setScalar(1.06); }
    if (big && !a.list.length) { body.group.rotation.set(0, 0, 0); body.group.scale.set(1.12, 0.62 + 0.03 * Math.sin(t * 1.6), 1.12); body.group.position.y = -0.1; side = 0.5; }
    body.arms[0].rotation.set(left, 0, -side); body.arms[1].rotation.set(right, 0, side);
  }

  function render(ctx, S) {
    const s = build(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, { lines, dots } = s, art = S.has.art ? 1 : 0; s.time.value = t; lines.begin(); dots.begin();
    s.camera.position.set(EYE[0] + Math.sin(t * 61) * S.shake * 0.05, EYE[1] + Math.sin(t * 73) * S.shake * 0.06, EYE[2]);
    // the door, which the level designer carries from the lawn to the wall
    const m = S.moved, hop = Math.sin(m * Math.PI); s.door.all.position.set(lerp(LAWN.x, DOORWAY.x, m), hop * 0.9, lerp(LAWN.z, DOORWAY.z, m)); s.door.all.rotation.set(0, hop * 0.5, 0);
    s.door.looks.forEach((q, k) => { q.group.visible = k === art; q.hinge.rotation.y = -S.door.open * 1.95; }); s.fake.looks.forEach((q, k) => { q.group.visible = k === art; q.shut.visible = S.has.design; q.m.visible = !S.has.design; });
    const flick = 0.9 + 0.1 * U.noise1(t * 6, 2); s.fire.intensity = 11 * flick; s.spill.intensity = 7.5 * flick; s.lamp.visible = S.has.design; s.lamp.position.set(s.door.all.position.x, 1.86 + hop * 0.9, DZ); s.glim.position.set(s.lamp.position.x - 0.6, 1.95, DZ); s.glim.intensity = S.has.design ? 3.4 * flick : 0;
    if (S.has.design) dots.put(s.lamp.position.x - 0.42, 2.02, DZ, 0.5, light('#ff9f38', 1.2), 0.55 * flick);
    pose(s.knight, S.knight, S); pose(s.monster, S.monster, S, true);
    // the team
    s.gnomes.forEach(({ all, skin }, k) => {
      const g = S.gnomes[k], [hx, hz] = PLACE[k], home = Math.atan2(EYE[0] - hx, EYE[2] - hz); let x = hx, z = hz, face = home, y = 0, lean = 0;
      if (g.t >= 0) { const d = spot(S), wx = d.x - 0.35, wz = d.z + 0.55, u = g.t < OUT ? ease(g.t / OUT) : g.t < OUT + WORK ? 1 : 1 - ease((g.t - OUT - WORK) / BACK); x = lerp(hx, wx, u); z = lerp(hz, wz, u); const moving = g.t < OUT || g.t > OUT + WORK; face = g.t < OUT + WORK ? Math.atan2(d.x - hx, d.z - hz) : home; y = moving ? Math.abs(Math.sin(g.t * 17)) * 0.16 : Math.abs(Math.sin(g.t * 26)) * 0.1; lean = moving ? 0.25 : Math.sin(g.t * 26) * 0.35; }
      else if (S.has[JOBS[k].key]) { const happy = S.line && !first(S) ? 1 : 0; y = happy ? Math.abs(Math.sin(t * 7 + k)) * 0.22 : Math.max(0, Math.sin(t * 2.1 + k * 0.8)) ** 6 * 0.05; }
      const low = 1 - g.up; all.position.set(x, y, z); g.look = spin(g.look ?? face, face, 1 - Math.exp(-S.dt * 14)); all.rotation.set(lean, g.look, low * 0.1 * Math.sin(t * 1.3 + k)); all.scale.set(1.12 + low * 0.1, 1.12 * (1 - low * (0.3 + 0.02 * Math.sin(t * 1.7 + k))), 1.12); skin.uniforms.uSleep.value = low;
      if (g.t > OUT && g.t < OUT + WORK) for (let q = 0; q < 12; q++) { const w = U.hash(q, k, 3) * TAU, v = (g.t * 3 + U.hash(q, k, 4)) % 1, c = light(JOBS[k].hat, 2.4); dots.put(x + 0.35 + Math.cos(w) * v * 0.7, 0.7 + v * (1.1 - v) * 1.6 + U.hash(q, k, 5) * 0.5, z - 0.4 + Math.sin(w) * v * 0.5, 0.07 * (1 - v) + 0.02, c, 1 - v, q % 2 ? DOT.square : DOT.glow, { turn: t * 5 + q }); }
      if (g.t < 0 && low < 0.5) dots.put(x, 0.02, z, 0.42, light(JOBS[k].hat, 0.5), 0.45, DOT.glow, { tall: 0.4 });
    });
    for (const p of S.puffs) for (let q = 0; q < p.n; q++) { const w = q * 2.4, v = p.t / 0.8, r = ease(v) * (0.35 + 0.35 * U.hash(q, 2)); dots.put(p.x + Math.cos(w) * r, p.y + Math.sin(w) * r * 0.6 + v * 0.25, p.z + Math.sin(w * 1.7) * r, 0.24 * (1 - v * 0.4), [0.42, 0.45, 0.55], (1 - v) * 0.5, DOT.puff, { solid: 1 }); }
    for (const r of S.rings) for (let q = 0; q < 3; q++) { const v = clamp(r.t * 1.4 - q * 0.17, 0, 1); if (v > 0) dots.put(r.x - 0.2, 0.95, r.z, 0.2 + v * (r.kind === 'thud' ? 1.5 : 1.15), light('#c79bff', 1.7), (1 - v) * 0.75, DOT.ring); }
    if (S.knight.act === 'bonk') for (let q = 0; q < 5; q++) { const w = q / 5 * TAU + t * 5; dots.put(-0.55 + Math.cos(w) * 0.24, 1.2, FAKE + Math.sin(w) * 0.24, 0.06, light('#ffe27a', 2.4), 1 - S.knight.t / 0.9, DOT.square, { turn: t * 4 }); }
    if (S.knight.act === 'fly') for (let q = 0; q < 9; q++) { const D = S.has.level ? DOORWAY : LAWN, v = clamp(S.knight.t / 1.35 - q * 0.022, 0, 1); dots.put(lerp(D.x, TABLE[0], v), 0.4 + Math.sin(v * Math.PI) * 4.6, lerp(D.z, TABLE[1], v), 0.24 - q * 0.02, [0.6, 0.62, 0.72], 0.35 * (1 - q / 9), DOT.puff, { solid: 1 }); }
    // the hearth, sparks in the room, and fireflies outside
    for (let k = 0; k < 16; k++) { const v = (t * (0.7 + U.hash(k, 6) * 0.6) + U.hash(k, 7)) % 1; dots.put(2.9 + (U.hash(k, 8) - 0.5) * 0.5 * (1 - v), 0.2 + v * 0.55, NORTH + 0.52, 0.17 * (1 - v) + 0.03, [light('#ff7a20', 2.2), light('#ffc04a', 2)][k % 2], (1 - v) * 0.8); }
    dots.put(2.75, 0.98, 0.95, 0.55, light('#ffc14a', 1.3), 0.4 + 0.1 * Math.sin(t * 2));
    for (let k = 0; k < 34; k++) { const x = -6.5 + 6 * U.hash(k, 11) + Math.sin(t * 0.4 + k) * 0.5, z = -4 + 7 * U.hash(k, 12) + Math.cos(t * 0.31 + k * 2) * 0.5, y = 0.35 + 1.5 * U.hash(k, 13) + Math.sin(t * 0.7 + k) * 0.15; dots.put(x, y, z, 0.075, light('#d6ff8a', 2.2), Math.max(0, Math.sin(t * 1.4 + k * 1.9)) * 0.9); }
    for (let k = 0; k < 26; k++) { const v = (U.hash(k, 14) + t * 0.03) % 1; dots.put(-1.9 + v * 5, 0.2 + 1.3 * U.hash(k, 15) + Math.sin(t * 0.5 + k) * 0.1, DZ + (U.hash(k, 16) - 0.5) * 1.1, 0.022, light('#ffcf90', 1.6), v > 0.38 ? 0.7 : 0.7 * S.door.open); }
    lines.end(); dots.end(); s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.34, expose: 1.12, time: t });
  }

  function bubble(ctx, text, x, y, size = 20) {
    ctx.font = U.font(size, 600); const w = ctx.measureText(text).width + 28, tall = size * 2, left = clamp(x - w / 2, 8, W - w - 8), top = Math.max(8, y - tall - 12), foot = clamp(x, left + 18, left + w - 18);
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect(left, top, w, tall, 14); ctx.fill(); ctx.beginPath(); ctx.moveTo(foot - 9, top + tall - 1); ctx.lineTo(foot + 9, top + tall - 1); ctx.lineTo(foot, top + tall + 11); ctx.fill();
    ctx.fillStyle = C.bg; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, left + 14, top + tall / 2 + size * 0.36);
  }
  function overlay(ctx, S) {
    const count = JOBS.filter((j) => S.has[j.key]).length, D = S.has.level ? DOORWAY : LAWN; pill(ctx, 12, 12, `${count} of 9 jobs done`, { color: count === 9 ? C.good : C.yellow, size: 17 });
    for (const r of S.rings) { const [x, y] = project(r.x - 0.2, 1.5, r.z), v = clamp(r.t / 0.9, 0, 1); ctx.globalAlpha = 1 - v * v; ctx.save(); ctx.translate(x - 34, y - v * 34); ctx.rotate(-0.12); ctx.lineWidth = 5; ctx.strokeStyle = C.bg; ctx.font = U.font(24, 600); ctx.textAlign = 'center'; ctx.lineJoin = 'round'; const word = r.kind === 'creak' ? 'creeeak' : 'thud'; ctx.strokeText(word, 0, 0); ctx.fillStyle = C.violet; ctx.fillText(word, 0, 0); ctx.restore(); ctx.globalAlpha = 1; }
    if (S.prompt && !S.line) { const [x, y] = project(D.x - 0.2, 2.12, D.z); pill(ctx, x, y - 32, S.has.text ? WORDS[S.word] : 'ui.door.open', { align: 'center', size: 18, fill: S.has.text ? C.ink : C.bg + 'dd', ink: S.has.text ? C.bg : C.bad }); }
    if (S.line) { const [x, y] = project(S.knight.x, 1.3, S.knight.z); bubble(ctx, S.line, x, y); }
    JOBS.forEach((job, k) => { if (S.gnomes[k].up > 0.4) return; const v = (S.t * 0.5 + k * 0.37) % 1, x = slotX(k) + 14; ctx.globalAlpha = Math.sin(v * Math.PI) * 0.8; U.text(ctx, 'z', x + v * 8, VIEW - 52 - v * 18, C.ink, 13 + v * 5); ctx.globalAlpha = 1; });
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL);
    JOBS.forEach((job, k) => { const on = S.has[job.key], x = slotX(k) - SLOT / 2 + 2.5, hover = S.over === k; ctx.fillStyle = on ? C.bg2 : C.bg; ctx.beginPath(); ctx.roundRect(x, VIEW + 6, SLOT - 5, PANEL - 12, 10); ctx.fill(); ctx.lineWidth = on ? 2 : 1; ctx.strokeStyle = on ? job.hat : hover ? C.ink : C.line; ctx.stroke(); U.text(ctx, job.name, slotX(k), VIEW + 28, on ? C.ink : C.mute, 14.6, 'center'); }); ctx.lineWidth = 1;
  }

  const slotAt = (m) => (m.y > VIEW - 78 && m.y < H ? clamp(Math.floor((m.x - 6) / SLOT), 0, JOBS.length - 1) : -1);
  function reset(S) { S.has = Object.fromEntries(JOBS.map((j) => [j.key, j.key === 'code'])); S.last = ''; S.gnomes.forEach((g) => { g.t = -1; }); visit(S); }
  define('roles-on-a-game-team', {
    h: H, fidelity: 'playable',
    modelNote: 'Nine jobs with one gnome each are a simplification. Titles differ between studios, one person often holds several of them, and most features need more people than this. The knight walks a fixed route, and each missing part changes what happens on it.',
    play: { controls: 'tap a gnome', tap: 'Tap' },
    hint: 'Tap a gnome to wake it. It runs to the door and does its part. Tap it again to send it back to sleep, and its part disappears. The knight uses the door after every change and says what is missing. Try the finished door with only one gnome asleep, and see how far a door with eight of its nine jobs is from done. Tap the picture to send the knight again. Keys: 1 to 9 for the gnomes, Space for the knight. The door makes sound once the sound designer is awake.',
    watch: 'The knight needs one door. At first only the programmer is awake, and the door opens in the middle of nowhere. Each gnome that wakes up adds one job, such as the wall around it or a test. Watch what the door still gets wrong after each one.',
    params: [],
    init() { const S = { t: 0, dt: 0, has: {}, gnomes: JOBS.map((_, k) => ({ t: -1, up: k ? 0 : 1 })), door: { open: 0, want: 0, v: 0 }, puffs: [], rings: [], word: -1, moved: 0, shake: 0, mine: false, over: -1, idle: 0 }; reset(S); S.puffs.length = 0; return S; },
    update(S, dt, P, I) {
      S.t += dt; S.dt = dt; const m = I.mouse;
      if (S.mine === I.auto) { S.mine = !I.auto; S.idle = 0; if (!S.mine) reset(S); }
      S.over = S.mine && m.inside ? slotAt(m) : -1;
      if (S.mine) {
        I.pinned = true; if (m.clicked || I.pressed.size) wake();
        if (m.clicked) { const k = slotAt(m); if (k >= 0) toggle(S, k); else if (m.y < VIEW) visit(S); }
        JOBS.forEach((_, k) => { if (I.pressed.has(`Digit${k + 1}`)) toggle(S, k); }); if (I.pressed.has('Space')) visit(S);
        if (S.done) { S.idle += dt; if (S.idle > 1.6 && !S.gnomes.some((g) => g.t >= 0)) { S.idle = 0; visit(S); } }
      } else if (S.done && !S.gnomes.some((g) => g.t >= 0)) { const k = JOBS.findIndex((j) => !S.has[j.key]); if (k < 0) reset(S); else toggle(S, k); }
      S.gnomes.forEach((g, k) => { if (g.t < 0) return; const was = g.t; g.t += dt; if (was < OUT + WORK && g.t >= OUT + WORK) { S.has[JOBS[k].key] = true; S.last = JOBS[k].key; S.idle = 0; visit(S); } if (g.t > OUT + WORK + BACK) g.t = -1; });
      const d = S.door, was = d.open; if (S.has.motion) { d.v += ((d.want - d.open) * 90 - d.v * 13) * Math.min(dt, 0.03); d.open += d.v * Math.min(dt, 0.03); if (!d.want && was > 0.02 && d.open <= 0.02) { noise(S, 'thud'); d.open = 0; d.v = 0; } d.open = Math.max(0, d.open); } else { d.open = d.want; d.v = 0; }
      S.gnomes.forEach((g, k) => { g.up = toward(g.up, S.has[JOBS[k].key] || g.t >= 0 ? 1 : 0, 9, dt); }); for (const a of [S.knight, S.monster]) a.look = spin(a.look ?? a.face, a.face, 1 - Math.exp(-dt * 11));
      run(S.knight, dt, 3); run(S.monster, dt, 3); if (S.monster.act === 'stuck') S.monster.pace += dt * 11;
      S.moved = toward(S.moved, S.has.level ? 1 : 0, 7, dt); S.shake = toward(S.shake, 0, 6, dt);
      for (const list of [S.puffs, S.rings]) { for (const p of list) p.t += dt; while (list.length && list[0].t > 0.9) list.shift(); }
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); overlay(ctx, S);
      const job = JOBS.find((j) => j.key === S.last), left = JOBS.filter((j) => !S.has[j.key]);
      U.captions = [job && { color: S.has[job.key] ? C.good : C.bad, caption: S.has[job.key] ? `${job.title}: ${job.does}.` : `${job.title} ${['art', 'text'].includes(job.key) ? 'are' : 'is'} asleep. Now nobody makes sure of this: ${job.does}.` }, { color: C.ink, caption: left.length ? 'You asked for a door. Code is one job of nine.' : 'Every job is done, so the player walks through and never thinks about the door.' }].filter(Boolean);
    },
  });
})();
