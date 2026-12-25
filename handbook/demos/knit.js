// Prediction in an entity component system, as knitting. One row is one command frame, and each component is a thread,
// so the cloth holds everything a frame depends on. Knitters run a lifeline through a row they trust and rip back to it
// after a mistake. Here the server's answer is the lifeline, and the rows above it are the client's guess.
(() => {
  const { U, GL, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, VIEW = 430, H = 660, TAU = Math.PI * 2;
  const smooth = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- the game: slide, catch pom-poms, get rammed
  const FIELD = 39, REACH = 3.6, LONG = 18, ROWS = 15; // ROWS: command frames shown in a second
  const sprout = () => ({ x: 19, v: 0, stun: 0, boost: 0 });
  // The predicted systems. All they know comes from `move`, unless `hidden` keeps the boost inside the system.
  function run(move, input, frame, berries, hidden, spawn) {
    const store = hidden || move, wish = move.stun > 0 ? 0 : input * (store.boost > 0 ? 1.05 : 0.6);
    move.v += (wish - move.v) * (move.stun > 0 ? 0.08 : 0.3); if (Math.abs(move.v) < 0.004) move.v = 0; move.x += move.v;
    if (move.x < 1.5 || move.x > FIELD - 1.5) { move.x = clamp(move.x, 1.5, FIELD - 1.5); move.v = 0; }
    if (move.stun > 0) move.stun--; if (store.boost > 0) store.boost--;
    const b = berries.get(frame); if (b && Math.abs(b.x - move.x) < REACH && move.stun === 0) { store.boost = LONG; spawn(b, frame); }
  }
  const same = (a, b) => a.x === b.x && a.v === b.v && a.stun === b.stun;

  function begin(S) {
    Object.assign(S, { now: 0, ack: -1, rows: new Map(), inputs: new Map(), move: sprout(), server: sprout(), real: sprout(), ram: { x: 34, dir: -1, rest: 40, angry: false }, berries: new Map(), nextBerry: 26, system: { boost: 0 }, serverSystem: { boost: 0 }, poms: [], rip: null, top: 0, gather: 0, trips: [], caught: 0, sewn: 0, hop: 0, bump: 0, input: 0, said: null, saidFor: 0, known: { x: 34, dir: -1 } });
    S.rows.set(0, { ...S.move }); S.inputs.set(0, 0);
  }
  const lead = (S) => Math.max(1, Math.round(S.ping / 16) + 1);
  function berriesAhead(S) { while (S.nextBerry < S.now + 34) { const last = S.lastBerry ?? 19; let x = 3 + S.chance() * (FIELD - 6); if (Math.abs(x - last) < 8) x = (last + 14) % (FIELD - 6) + 3; S.berries.set(S.nextBerry, { x, frame: S.nextBerry, tone: Math.floor(S.chance() * 4) }); S.lastBerry = x; S.nextBerry += 26 + Math.floor(S.chance() * 14); } for (const f of S.berries.keys()) if (f < S.now - 90) S.berries.delete(f); }
  // What the step wants to happen in the world outside: a pom-pom sewn on the cloth.
  function sew(S, b, frame) { const n = S.poms.filter((q) => q.frame === frame).length; S.poms.push({ frame, x: b.x, tone: b.tone, n, born: 0 }); S.sewn++; if (S.poms.length > 60) S.poms.shift(); }
  function spawner(S, pending) { return (b, frame) => { if (S.once) pending.push([b, frame]); else sew(S, b, frame); }; }
  function resolve(S, pending) { for (const [b, frame] of pending) if (!S.poms.some((q) => q.frame === frame)) sew(S, b, frame); }

  function tick(S, input) {
    berriesAhead(S); const f = ++S.now, pending = []; S.inputs.set(f, input);
    const before = S.sewn; run(S.move, input, f, S.berries, S.whole ? null : S.system, spawner(S, pending)); resolve(S, pending); if (S.sewn > before) { S.hop = 1; S.caught++; }
    S.rows.set(f, { ...S.move, boost: S.whole ? S.move.boost : null });
    const done = f - lead(S); if (done <= S.ack || done < 1) return;
    while (S.ack < done) { S.ack++; if (S.ack < 1) continue; answer(S, S.ack); if (S.rip) return; }
  }
  // The server runs the same systems. Only it knows about the ram.
  function answer(S, f) {
    const { server, ram } = S; run(server, S.inputs.get(f) || 0, f, S.berries, S.whole ? null : S.serverSystem, () => {});
    const gap = server.x - ram.x; ram.rest--;
    if (ram.angry || ram.rest <= 0) { ram.dir = Math.sign(gap) || 1; ram.x += clamp(gap - ram.dir * 2, -1.05, 1.05); const soon = ram.angry || [6, 7, 8, 9].some((k) => S.berries.has(f + k)); if (Math.abs(gap) < 3.6 && soon) { server.stun = ram.angry ? 12 : 4; server.v = ram.dir * (ram.angry ? 1.5 : 0.75); ram.rest = 34; ram.angry = false; ram.struck = f; } }
    else { const far = server.x > FIELD / 2 ? 5 : FIELD - 5; ram.x += clamp(far - ram.x, -0.35, 0.35); ram.dir = Math.sign(gap) || 1; }
    S.known = { x: ram.x, dir: ram.dir }; const row = S.rows.get(f); if (row) row.ram = ram.x;
    if (same(server, row)) return;
    // The guess was wrong. Keep the old rows for the picture, then restore the server's state and run the inputs again.
    const old = new Map(), fresh = new Map(), pending = [], stunned = ram.struck === f; for (let k = f; k <= S.now; k++) old.set(k, S.rows.get(k));
    S.move = { ...server }; fresh.set(f, { ...server, boost: S.whole ? server.boost : null, ram: ram.x }); const sewn = S.sewn;
    for (let k = f + 1; k <= S.now; k++) { run(S.move, S.inputs.get(k) || 0, k, S.berries, S.whole ? null : S.system, spawner(S, pending)); fresh.set(k, { ...S.move, boost: S.whole ? S.move.boost : null }); }
    // A catch the replay no longer makes is undone, which only works because it was queued and not yet out in the world.
    if (S.once) S.poms = S.poms.filter((q) => { const gone = q.frame > f && !pending.some(([, k]) => k === q.frame); if (gone) { S.sewn--; S.caught--; } return !gone; });
    resolve(S, pending); S.trips.push(S.wall); S.rip = { t: 0, from: f, to: S.now, old, fresh, up: 0.42, down: 0.12 + (S.now - f) * 0.034, late: S.once ? [] : S.poms.splice(S.poms.length - (S.sewn - sewn)) };
    const again = !S.whole && !stunned; S.said = [again ? 'The replay came out wrong: the boost was not in the cloth' : `The server said no: ${S.now - f + 1} rows ripped, ${S.now - f} knitted again`, again ? C.bad : C.yellow]; S.saidFor = 3; if (stunned) S.bump = 1;
  }

  // ---------------------------------------------------------------- yarn
  const COLS = 56, CW = 10, RH = 8, LEFT = 40, NEEDLE = 138, SHOWN = 42, BAND = [2, 6, 10], START = 15;
  const YARN = { cream: [246, 233, 208], cream2: [232, 214, 184], guess: [214, 226, 226], guess2: [198, 213, 214], fox: [226, 84, 44], gold: [246, 184, 52], stun: [176, 96, 208], ram: [58, 96, 140], navy: [40, 58, 92], navy2: [56, 80, 120], left: [70, 168, 196], right: [240, 136, 62], pine: [36, 108, 92], red: [190, 42, 52] };
  const KNIT = `varying vec2 vAt; uniform sampler2D uYarn; uniform vec2 uCells; uniform float uSlide, uSway, uTime, uSoft;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 p = vec2(vAt.x, 1.0 - vAt.y) * uCells; float down = p.y / uCells.y;
      p.x += uSway * (sin(p.y * 0.13 - uTime * 1.3) * 0.20 + sin(p.y * 0.05 + uTime * 0.7) * 0.35) * smoothstep(0.0, 0.5, down);
      float fold = uSway * (sin(p.x * 0.23 + sin(p.y * 0.06 + uTime * 0.5) * 1.4) * 0.5 + sin(p.x * 0.51 + 1.7 + p.y * 0.03) * 0.3) * smoothstep(0.0, 0.6, down);
      vec2 q = p; q.y += uSlide; float col = floor(q.x), fx = q.x - col - 0.5, side = sign(fx), ax = abs(fx);
      q.y += (noise(q * 3.0) - 0.5) * 0.10; float slant = q.y - ax * 1.15 + 0.575, row = floor(slant), fy = slant - row;
      if (col < 0.0 || col >= uCells.x) discard;
      vec4 y = texture2D(uYarn, (vec2(col, row) + 0.5) / vec2(uCells.x, 64.0));
      vec2 a = vec2((ax - 0.25) / 0.27, (fy - 0.5) / 0.60); float fuzz = noise(vec2(q.x * 9.0, q.y * 7.0)) - 0.5; float r = a.x * a.x + pow(abs(a.y), 2.6) + fuzz * 0.30;
      float body = smoothstep(1.12, 0.72, r), z = sqrt(max(0.0, 1.0 - min(r, 1.0)));
      if (y.a < 0.7) { // a thread that was never knitted: only the loose strand between its neighbors
        float s = smoothstep(0.24, 0.10, abs(fract(p.y + uSlide + 0.08 * sin(p.x * 2.0)) - 0.5)) * step(0.3, y.a); if (s < 0.05) discard; gl_FragColor = vec4(y.rgb * (0.55 + 0.4 * s), s * 0.9); return; }
      float ply = sin((a.x * side * 0.9 + fy * 3.2) * 6.283) * 0.5 + 0.5, hair = noise(vec2(q.x * 26.0 + side * fy * 9.0, q.y * 11.0));
      float light = 0.40 + 0.52 * z + 0.20 * (-a.x * side * 0.55 - a.y * 0.6) * z; light *= 0.86 + 0.14 * ply; light *= 0.88 + 0.24 * hair; light *= 1.0 + fold * 0.34;
      vec3 c = y.rgb * y.rgb; vec3 deep = c * c * 0.42; c = mix(deep, c, clamp(light, 0.0, 1.0)) * (0.72 + 0.44 * light); c = mix(deep * 0.35, c, body); c += vec3(0.055, 0.045, 0.03) * hair * body * z;
      gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0);
    }`;
  const ROOM = `varying vec2 vAt; uniform float uTime, uNeedle; float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() { vec2 p = vec2(vAt.x * 640.0, (1.0 - vAt.y) * 430.0); float lamp = exp(-dot((p - vec2(500.0, 20.0)) / vec2(330.0, 250.0), (p - vec2(500.0, 20.0)) / vec2(330.0, 250.0)));
      vec2 g = p / 34.0; g.x += mod(floor(g.y), 2.0) * 0.5; vec2 f = fract(g) - 0.5; float leaf = smoothstep(0.30, 0.24, length(f * vec2(1.7, 1.0)) + 0.12 * abs(f.x)) * 0.05 - smoothstep(0.03, 0.0, abs(f.x)) * 0.025;
      vec3 c = vec3(0.062, 0.150, 0.150) + leaf + lamp * vec3(0.34, 0.205, 0.075); vec2 q = (p - vec2(334.0, uNeedle + 160.0)) / vec2(292.0, 175.0); float shade = smoothstep(1.12, 0.92, max(abs(q.x), abs(q.y))); c *= 1.0 - 0.55 * shade; c += (hash(p) - 0.5) * 0.012; gl_FragColor = vec4(c, 1.0); }`;
  const ART = {
    fox: ['..K........K..', '.KRR......RRK.', '.RRRR....RRRR.', '.RRRRRRRRRRRR.', '.RRRRRRRRRRRR.', '.RRRKRRRRKRRR.', '.WRRKRRRRKRRW.', '.WWWWRRRRWWWW.', '..WWWWKKWWWW..', '...WWWWWWWW...', '....TTTTTT....', '...RRTWWWRR.RR', '...RRWWWWRRRRR', '...RRWWWWRRRRW', '...RRRRRRRRRW.', '...KK....KK...'],
    hurt: ['..............', '..K........K..', '.KRRR....RRRK.', '.RRRRRRRRRRRR.', '.RRRRRRRRRRRR.', '.RWKWRRRRWKWR.', '.WKWKRRRRKWKW.', '.WWWRRRRRRWWW.', '..WWWWKKWWWW..', '...WWWKKWWW...', '....TTTTTT....', '..RRRTWWWRRR..', '.RRRRWWWWRRRR.', '.R.RRWWWWRR.RR', '...RRRRRRRRRRW', '..KKK....KKK..'],
    ram: ['..GGG......GGG..', '.GGGGGSSSSGGGGG.', '.GG.GSSSSSSG.GG.', '.GG.SSBBBBSS.GG.', '.GGGSBBBBBBSGGG.', '..GG.BWBBWB.GG..', '.....BKBBKB.....', '.....BBBBBB.....', '......BPPB......', '....SSSBBSSS....', '...SSSSSSSSSS...', '...SSSSSSSSSS...', '...SSSSSSSSSS...', '....SSSSSSSS....', '....BB....BB....', '....BB....BB....'],
  };
  const INKS = { K: [44, 38, 48], R: [234, 96, 44], W: [252, 240, 220], T: [40, 150, 140], G: [240, 178, 60], S: [168, 190, 214], B: [54, 76, 118], P: [240, 150, 160] };
  let loom = null;
  function open() {
    if (loom || !T) return loom; const r = GL.get('default'); if (!r) return null;
    const scene = new T.Scene(), camera = new T.OrthographicCamera(0, W, 0, -VIEW, -10, 10);
    const add = (cols, rows, cw, rh, sway, order) => {
      const data = new Uint8Array(cols * 64 * 4), map = new T.DataTexture(data, cols, 64, T.RGBAFormat); map.magFilter = map.minFilter = T.NearestFilter;
      const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: KNIT, transparent: true, depthTest: false, uniforms: { uYarn: { value: map }, uCells: { value: new T.Vector2(cols, rows) }, uSlide: { value: 0 }, uSway: { value: sway }, uTime: { value: 0 }, uSoft: { value: 1 } } }));
      mesh.scale.set(cols * cw, rows * rh, 1); mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh); return { data, map, mesh, cols, rows, w: cols * cw, h: rows * rh, put(x, y) { mesh.position.set(x + mesh.scale.x / 2, -y - mesh.scale.y / 2, 0); }, cell(c, row, tone, a = 255) { const k = (row * cols + c) * 4; data[k] = tone[0]; data[k + 1] = tone[1]; data[k + 2] = tone[2]; data[k + 3] = a; } };
    };
    const room = new T.Mesh(new T.PlaneGeometry(W, VIEW), new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: ROOM, depthTest: false, uniforms: { uTime: { value: 0 }, uNeedle: { value: NEEDLE } } })); room.position.set(W / 2, -VIEW / 2, 0); room.renderOrder = -5; scene.add(room);
    const cloth = add(COLS, SHOWN, CW, RH, 1, 0), dolls = {};
    for (const [name, art] of Object.entries(ART)) { const d = add(art[0].length, art.length + 1, 5.6, 4.7, 0, 3); art.forEach((line, y) => [...line].forEach((ch, x) => { if (INKS[ch]) d.cell(x, y + 1, INKS[ch]); })); d.map.needsUpdate = true; d.mesh.visible = false; dolls[name] = d; }
    return (loom = { scene, camera, cloth, dolls });
  }

  const colorOf = (S, row, c, f, sure) => {
    const wide = COLS - START - 2, mark = (f + 4) % 12, at = c - START, motif = (Math.abs(((at + 3) % 13) - 6) + Math.abs(mark - 6)) % 6 === 0;
    if (c < 2 || c >= COLS - 2) return (((c + f) % 4) + 4) % 4 < 2 ? YARN.red : YARN.cream; if (c === 5 || c === 9 || c === 13 || c === 14 || c === 1) return c === 14 ? YARN.red : YARN.cream;
    if (c >= BAND[0] && c < BAND[0] + 3) { const v = clamp(Math.abs(row.v) * 1.1, 0, 1), tone = row.v < 0 ? YARN.left : YARN.right; return tone.map((t, k) => lerp(YARN.navy[k], t, v)); }
    if (c >= BAND[1] && c < BAND[1] + 3) return row.stun > 0 ? YARN.stun : YARN.navy; if (c >= BAND[2] && c < BAND[2] + 3) return row.boost == null ? null : row.boost > 0 ? YARN.gold : YARN.navy;
    if (at >= 0 && at < wide) { if (Math.abs(at + 0.5 - row.x) < 1.6) return row.stun > 0 ? YARN.stun : row.boost > 0 && Math.abs(at + 0.5 - row.x) < 0.6 ? YARN.gold : YARN.fox; if (row.ram != null && Math.abs(at + 0.5 - row.ram) < 1.1) return YARN.ram; }
    return sure ? (motif ? YARN.cream2 : YARN.cream) : motif ? YARN.guess2 : YARN.guess;
  };
  // Which rows the picture shows: during a rip the old ones first, then the new ones.
  function rowsNow(S) { const rip = S.rip; if (!rip) return (f) => S.rows.get(f); const book = rip.t < rip.up ? rip.old : rip.fresh; return (f) => (f >= rip.from ? book.get(f) : S.rows.get(f)); }

  function weave(S) {
    const { cloth } = loom, get = rowsNow(S), top = Math.floor(S.top), trusted = S.rip && S.rip.t < S.rip.up ? S.rip.from - 1 : S.ack;
    for (let r = 0; r < SHOWN + 2; r++) { const f = top - r + 1, row = f <= S.top + 1e-6 ? get(f) || (f < 1 ? { x: -9, v: 0, stun: 0, boost: S.whole ? 0 : null } : null) : null; for (let c = 0; c < COLS; c++) { if (!row) { cloth.cell(c, r, YARN.cream, 0); continue; } const tone = colorOf(S, row, c, f, f <= trusted); tone ? cloth.cell(c, r, tone) : cloth.cell(c, r, YARN.gold, 120); } }
    cloth.map.needsUpdate = true; const m = cloth.mesh.material.uniforms; m.uSlide.value = 1 - (S.top - top); m.uTime.value = S.wall; cloth.put(LEFT, NEEDLE - 1);
  }

  const POM = {};
  const TONES = [['#ff5a4e', '#b3262b'], ['#ff9ac4', '#a83a72'], ['#4fc3a8', '#1f7667'], ['#ffc64a', '#b87d16']];
  function pom(ctx, x, y, r, tone) {
    if (!POM[tone]) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), random = U.rng(9 + tone); g.lineCap = 'round'; for (let k = 0; k < 900; k++) { const u = k / 900, a = random() * TAU, d = Math.sqrt(random()) * lerp(56, 16, u), bx = 64 + Math.cos(a) * d * 0.9 - 5 * u, by = 64 + Math.sin(a) * d * 0.9 - 8 * u, len = 7 + 5 * random(), b = a + (random() - 0.5) * 1.3; g.strokeStyle = random() < 0.25 + 0.7 * u ? TONES[tone][0] : TONES[tone][1]; g.globalAlpha = 0.9; g.lineWidth = 2.6; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(b) * len * (1 - u * 0.4), by + Math.sin(b) * len * (1 - u * 0.4)); g.stroke(); } POM[tone] = cv; }
    ctx.drawImage(POM[tone], x - r * 1.08, y - r * 1.08, r * 2.16, r * 2.16);
  }
  function ball(ctx, x, y, r, tone, dark) { const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, tone); g.addColorStop(1, dark); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.save(); ctx.clip(); ctx.strokeStyle = dark; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.42; for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.ellipse(x + k * 1.2, y + k * r * 0.24, r * 1.1, r * 0.55, 0.6, 0, TAU); ctx.stroke(); } for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.ellipse(x + k * r * 0.3, y, r * 0.4, r * 1.1, -0.5, 0, TAU); ctx.stroke(); } ctx.restore(); }

  const fieldX = (x) => LEFT + (START + x) * CW, rowY = (S, f) => NEEDLE + (S.top - f) * RH + 5;
  const say = (ctx, text, x, y, size = 15, color = C.ink, align = 'left', weight = 600) => { ctx.font = U.font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); return ctx.measureText(text).width; };

  function scene(ctx, S) {
    if (!open()) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); return; }
    weave(S); const get = rowsNow(S), row = get(Math.round(S.top)) || S.move, near = get(Math.floor(S.top)) || row, next = get(Math.floor(S.top) + 1) || near, part = S.top - Math.floor(S.top), hx = fieldX(lerp(near.x, next.x, part)), stunned = row.stun > 0, busy = Math.abs(row.v) > 0.1;
    const hop = Math.abs(Math.sin(S.wall * 11)) * (busy ? 5 : 0) + Math.sin(Math.PI * S.hop) * 16, { fox, hurt, ram } = loom.dolls, me = stunned ? hurt : fox; fox.mesh.visible = !stunned; hurt.mesh.visible = stunned; me.mesh.rotation.z = stunned ? Math.sin(S.wall * 24) * 0.1 : -clamp(row.v, -1, 1) * 0.12; me.put(hx - me.w / 2, NEEDLE - me.h - 2 - hop);
    S.ramX = lerp(S.ramX ?? S.known.x, S.known.x, 0.2); ram.mesh.visible = true; const rush = S.bump > 0.4 ? 8 : 0; ram.mesh.rotation.z = -S.known.dir * (0.05 + 0.02 * Math.sin(S.wall * 9)); ram.put(fieldX(S.ramX) - ram.w / 2 + S.known.dir * rush, NEEDLE - ram.h - 1 - Math.abs(Math.sin(S.wall * 7)) * 3); ram.mesh.renderOrder = 2;
    GL.render(ctx, loom.scene, loom.camera, 0, 0, W, VIEW);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, VIEW); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round';

    // the lifeline, in and out of the row the server has confirmed
    const line = rowY(S, S.rip && S.rip.t < S.rip.up ? S.rip.from : S.ack) - RH; for (const [w, tone] of [[5, '#00000055'], [3.4, '#5fe3ff']]) { ctx.strokeStyle = tone; ctx.lineWidth = w; ctx.setLineDash([13, 7]); ctx.beginPath(); for (let x = LEFT - 22; x <= LEFT + COLS * CW + 22; x += 8) { const y = Math.max(line, NEEDLE + 3) + Math.sin(x * 0.05 + S.wall) * 1.5 + (w > 4 ? 1.6 : 0); x === LEFT - 22 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); } ctx.setLineDash([]);
    // pom-poms sewn on the cloth
    for (const q of S.poms) { const y = rowY(S, q.frame), grow = smooth(q.born / 0.16); if (y < NEEDLE - 2 || y > VIEW + 30) continue; const a = q.n * 2.4, d = q.n ? 9 + Math.sqrt(q.n) * 9 : 0, px = fieldX(q.x) + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.8; ctx.fillStyle = '#00000050'; ctx.beginPath(); ctx.ellipse(px + 3, py + 6, 15 * grow, 13 * grow, 0, 0, TAU); ctx.fill(); pom(ctx, px, py, 16 * grow * (1 + 0.5 * Math.sin(Math.PI * grow)), q.tone); }
    // the needle, with the open loops of the newest row on it
    const wood = ctx.createLinearGradient(0, NEEDLE - 9, 0, NEEDLE + 6); [[0, '#f7d9a2'], [0.3, '#e0ad66'], [1, '#7d4c22']].forEach(([a, c]) => wood.addColorStop(a, c)); ctx.fillStyle = '#00000048'; ctx.fillRect(6, NEEDLE + 2, W - 12, 7); ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(4, NEEDLE - 1.5); ctx.lineTo(30, NEEDLE - 8); ctx.lineTo(W - 20, NEEDLE - 8); ctx.lineTo(W - 20, NEEDLE + 5); ctx.lineTo(30, NEEDLE + 5); ctx.closePath(); ctx.fill(); U.circle(ctx, W - 16, NEEDLE - 1.5, 11, '#c0392f'); U.circle(ctx, W - 19, NEEDLE - 5, 3.5, '#ffffff66');
    const newest = get(Math.floor(S.top)) || row; for (let c = 0; c < COLS; c++) { const tone = colorOf(S, newest, c, Math.floor(S.top), false); if (!tone) continue; const x = LEFT + (c + 0.5) * CW; for (const [w, k] of [[5.4, 0.45], [3.6, 1]]) { ctx.strokeStyle = `rgb(${tone.map((v) => Math.round(v * k))})`; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - 2.6, NEEDLE + 6); ctx.quadraticCurveTo(x - 2, NEEDLE - 13, x + 2.4, NEEDLE - 7); ctx.stroke(); } }
    // the threads: one ball for each component
    [['speed', YARN.right, 0], ['stun', YARN.stun, 1], ['boost', YARN.gold, 2]].forEach(([name, tone, k]) => { const x = LEFT + (BAND[k] + 1.5) * CW, y = 82 + Math.sin(S.wall * 2 + k) * 1.2, cut = k === 2 && !S.whole, hex = `rgb(${tone})`, dark = `rgb(${tone.map((v) => Math.round(v * 0.55))})`; ctx.strokeStyle = hex; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 9, y + 6); if (cut) ctx.quadraticCurveTo(x + 24, y + 22, x + 13, y + 32); else ctx.bezierCurveTo(x + 18, y + 26, x - 8, y + 26, x, NEEDLE - 8); ctx.stroke(); ball(ctx, x, y, 14.5, `rgb(${tone.map((v) => Math.min(255, Math.round(v * 1.15 + 34)))})`, dark); say(ctx, name, x, 58, 13.5, C.ink, 'center'); });
    // berries on their way down
    for (const b of S.berries.values()) { const left = b.frame - S.top; if (left < -0.5 || left > 34 || S.rip) continue; const y = NEEDLE - 34 - left * 4.6; ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.moveTo(fieldX(b.x), y); ctx.lineTo(fieldX(b.x), NEEDLE - 10); ctx.stroke(); ctx.setLineDash([]); pom(ctx, fieldX(b.x), y, 14, b.tone); }
    // yarn coming off while rows are ripped
    const rip = S.rip; if (rip && rip.t < rip.up + 0.25) { const u = rip.t / rip.up, sweep = 0.5 + 0.5 * Math.sin(u * 19), x0 = LEFT + sweep * COLS * CW, fade = 1 - smooth((rip.t - rip.up) / 0.25); ctx.globalAlpha = fade; for (const [w, tone] of [[6, '#7c7365'], [4, '#f3e6cb']]) { ctx.strokeStyle = tone; ctx.lineWidth = w; ctx.beginPath(); for (let k = 0; k <= 90; k++) { const s = k / 90, x = lerp(x0, W - 30, s) + Math.sin(s * 9 + rip.t * 9) * 60 * s * (1 - s) * 2, y = lerp(NEEDLE - 8, 20 - 60 * u, s) - Math.sin(s * Math.PI) * 26 + Math.sin(k * 1.5) * 5; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); } ctx.globalAlpha = 1; }
    const label = Math.max(line, NEEDLE + 24); if (label < VIEW - 20) { ctx.font = U.font(14, 650); const text = 'server agrees up to here', w = ctx.measureText(text).width + 20, x = LEFT + COLS * CW - w - 4; ctx.fillStyle = '#0b2f3bdd'; ctx.beginPath(); ctx.roundRect(x, label + 8, w, 25, 12); ctx.fill(); say(ctx, text, x + 10, label + 25.5, 14, '#8cebff'); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- the panel
  const PICK = [[14, VIEW + 58, 150, 50], [168, VIEW + 58, 150, 50], [14, VIEW + 134, 150, 50], [168, VIEW + 134, 150, 50]], RAM = [338, VIEW + 134, 288, 50], BAR = { x: 28, y: VIEW + 214, w: 278, most: 320 };
  const inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  function panel(ctx, S) {
    ctx.fillStyle = '#12201f'; ctx.fillRect(0, VIEW, W, H - VIEW); ctx.fillStyle = '#ffffff14'; ctx.fillRect(0, VIEW, W, 1);
    const [text, tone] = S.saidFor > 0 && S.said ? S.said : ['Each row is one 16 ms frame. Pale rows are still a guess.', C.mute]; U.circle(ctx, 22, VIEW + 20, 5, tone); say(ctx, text, 34, VIEW + 25.5, 15.5, tone === C.mute ? C.ink : tone);
    say(ctx, 'The boost is kept in', 14, VIEW + 51, 14, C.mute); say(ctx, 'Pom-poms are sewn', 14, VIEW + 127, 14, C.mute);
    [['a component', S.whole, true], ['the system', !S.whole, false], ['after the frame', S.once, true], ['inside the step', !S.once, false]].forEach(([name, on, good], k) => { const b = PICK[k], edge = good ? C.good : C.bad; ctx.beginPath(); ctx.roundRect(...b, 9); ctx.fillStyle = on ? (good ? '#1d4436' : '#4a2436') : S.hover === k ? '#23393a' : '#1a2d2c'; ctx.fill(); if (on) { ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke(); } say(ctx, name, b[0] + b[2] / 2, b[1] + 31, 15.5, on ? C.ink : C.mute, 'center'); });
    ctx.beginPath(); ctx.roundRect(...RAM, 9); ctx.fillStyle = S.hover === 4 ? '#3f6697' : '#335581'; ctx.fill(); say(ctx, 'Send the ram', RAM[0] + RAM[2] / 2, RAM[1] + 31, 16, C.ink, 'center', 700);
    const recent = S.trips.filter((t) => S.wall - t < 10).length; [[String(recent), 'rip-backs in', 'the last 10 s', recent > 3 ? C.bad : C.ink, 338], [String(S.sewn), `pom-poms for`, `${S.caught} ${S.caught === 1 ? 'catch' : 'catches'}`, S.sewn > S.caught ? C.bad : C.good, 486]].forEach(([n, a, b, tint, x]) => { ctx.font = U.font(34, 750); const w = say(ctx, n, x, VIEW + 96, 34, tint, 'left', 750); say(ctx, a, x + w + 8, VIEW + 81, 13.5, C.mute); say(ctx, b, x + w + 8, VIEW + 97, 13.5, C.mute); });
    ctx.lineCap = 'round'; ctx.strokeStyle = '#2f4a49'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(BAR.x + BAR.w, BAR.y); ctx.stroke(); const x = BAR.x + S.ping / BAR.most * BAR.w; ctx.strokeStyle = '#5fe3ff'; ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(x, BAR.y); ctx.stroke(); U.circle(ctx, x, BAR.y, 13, C.ink); say(ctx, `Round trip ${S.ping} ms: ${lead(S)} rows ahead`, 338, BAR.y + 5.5, 15.5, C.ink);
  }

  const TOUR = [{ whole: true, once: true, long: 15 }, { whole: true, once: false, long: 13 }, { whole: false, once: true, long: 13 }];
  function steer(S) { let best = null; for (const b of S.berries.values()) if (b.frame > S.now && (!best || b.frame < best.frame)) best = b; if (!best) return 0; const d = best.x - S.move.x; return Math.abs(d) < 1.1 ? 0 : Math.sign(d); }

  define('ecs-netcode', {
    h: H, params: [], hint: 'Hold the left or right side of the picture to move the fox. Send the ram and watch the rows come off.', watch: 'Each row of knitting is one 16 ms frame. Pale rows are a guess, made before the server has answered. When the server says no, the wrong rows are ripped off and knitted again. Count the rows that go.',
    modelNote: 'The client and the server both run in this tab with the same code, and no packet is lost. Frames of 16 ms, a client that runs ahead by the round trip plus one frame before it hears back, and replaying from the last confirmed state follow the Overwatch talk. The game is made up and runs at a quarter of its speed. A real replay finishes within one frame.',
    play: { controls: 'hold left or right to catch pom-poms', tap: 'Side' },
    init() { const S = { wall: 0, chance: U.rng(21), ping: 176, whole: true, once: true, hover: null, drag: false, mine: false, step: 0, left: TOUR[0].long, side: 0 }; begin(S); for (let k = 0; k < 34; k++) { tick(S, steer(S)); if (S.rip) finish(S); } S.top = S.now; return S; },
    update(S, dt, P, I) {
      const m = I.mouse; S.wall += dt; S.hop = Math.max(0, S.hop - dt * 2.6); S.bump = Math.max(0, S.bump - dt * 2); S.saidFor -= dt; S.left -= dt; for (const q of S.poms) q.born += dt;
      const at = !m.inside ? -1 : [...PICK, RAM].findIndex((b) => inside(b, m)); S.hover = at === -1 ? null : at; const change = (next) => { Object.assign(S, next); S.mine = true; begin(S); };
      if (m.clicked && !I.auto) { if (at === 0 || at === 1) change({ whole: at === 0 }); else if (at === 2 || at === 3) change({ once: at === 2 }); else if (at === 4) S.ram.angry = true; else if (m.y > BAR.y - 24 && m.x < 324) S.drag = true; }
      if (!m.down) S.drag = false; if (S.drag) { const ping = Math.round(clamp((m.x - BAR.x) / BAR.w, 0, 1) * BAR.most / 16) * 16; if (ping !== S.ping) change({ ping }); }
      const keys = (I.keys.has('ArrowRight') ? 1 : 0) - (I.keys.has('ArrowLeft') ? 1 : 0), hold = m.down && m.y < VIEW ? (m.x < W / 2 ? -1 : 1) : 0; if (!I.auto && I.pressed.has('Space')) S.ram.angry = true;
      if (I.auto && !S.mine && S.left < 0 && !S.rip) { S.step = (S.step + 1) % TOUR.length; const { long, ...rest } = TOUR[S.step]; Object.assign(S, rest); S.left = long; begin(S); }
      const rip = S.rip; if (rip) { rip.t += dt; if (rip.t < rip.up) S.top = lerp(rip.to, rip.from, smooth(rip.t / rip.up)); else { S.top = Math.min(rip.to, rip.from + (rip.t - rip.up) / rip.down * (rip.to - rip.from)); for (const q of rip.late.filter((p) => p.frame <= S.top)) { S.poms.push(q); rip.late.splice(rip.late.indexOf(q), 1); } if (rip.t >= rip.up + rip.down) finish(S); } return; }
      S.gather += dt * ROWS; if (S.gather >= 1) { S.gather = Math.min(S.gather - 1, 1); S.input = I.auto ? steer(S) : keys || hold; tick(S, S.input); } S.top = S.rip ? S.now : S.now - 1 + clamp(S.gather, 0, 1);
    },
    draw(ctx, S) { scene(ctx, S); panel(ctx, S); },
  });
  function finish(S) { const rip = S.rip; for (const [f, row] of rip.fresh) S.rows.set(f, row); S.poms.push(...rip.late); S.rip = null; S.top = S.now; for (const f of S.rows.keys()) if (f < S.now - 80) { S.rows.delete(f); S.inputs.delete(f); } S.poms = S.poms.filter((q) => q.frame > S.now - 60); S.gather = 1; }
})();
