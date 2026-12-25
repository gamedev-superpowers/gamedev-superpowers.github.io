// needs: glow
// Lockstep, by a marching band of 1,500 at a halftime show. Four computers run the same show and send each other only the
// orders. An order runs two turns after it was given, a turn waits for the slowest link, and one random number too many
// on one machine is enough to pull the four shows apart.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const W = U.W, VIEW = 446, H = 684, TAU = Math.PI * 2;
  const smooth = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- the simulation. Whole numbers, and nothing from outside
  const GX = 112, GY = 52, CROWD = 1500, STEP = 1 / 15, AHEAD = 2;
  const PLAYERS = [['You', '#ff5f52'], ['Computer 2', '#4fa8ff'], ['Computer 3', '#ffc83d'], ['Computer 4', '#4be08a']];
  // Neighbors on this curve are neighbors on the field, so a marcher gets a place on its own side.
  const CURVE = (() => { const list = new Uint16Array(GX * GY); for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { let d = 0, a = x, b = y; for (let s = 64; s > 0; s >>= 1) { const rx = a & s ? 1 : 0, ry = b & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { a = 127 - a; b = 127 - b; } [a, b] = [b, a]; } a &= 127; b &= 127; } list[y * GX + x] = d; } return list; })();
  // The 1,500 places nearest to a line somebody drew. The line is a list of whole numbers, as it was sent.
  function places(line) {
    const far = new Int32Array(GX * GY), order = Array.from({ length: GX * GY }, (_, k) => k);
    for (let c = 0; c < far.length; c++) { const x = (c % GX) * 16, y = Math.floor(c / GX) * 16; let best = 1 << 30; for (let k = 0; k + 3 < line.length || k === 0; k += 2) { const ax = line[k] * 16, ay = line[k + 1] * 16, bx = (line[k + 2] ?? line[k]) * 16, by = (line[k + 3] ?? line[k + 1]) * 16, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy, t = len ? clamp(Math.floor(((x - ax) * dx + (y - ay) * dy) * 256 / len), 0, 256) : 0, px = ax + ((dx * t) >> 8) - x, py = ay + ((dy * t) >> 8) - y; best = Math.min(best, px * px + py * py); } far[c] = best * 64 + (c * 7 & 63); }
    return order.sort((a, b) => far[a] - far[b] || a - b).slice(0, CROWD).sort((a, b) => CURVE[a] - CURVE[b]);
  }
  // Which marchers hold up a white card: stripes, squares, rings or slants. The dice of the show choose.
  const pattern = (kind, wide, c) => { const x = c % GX, y = Math.floor(c / GX), far = Math.floor(Math.sqrt((x - 56) ** 2 + (y - 26) ** 2)); return [x, y, x + y, far, Math.floor(x / wide) * wide + Math.floor(y / wide) * wide][kind] % (wide * 2) < wide ? 0 : 1; };
  const apart = (a, b) => (a % GX - b % GX) ** 2 + (Math.floor(a / GX) - Math.floor(b / GX)) ** 2;
  class Show {
    constructor() { this.cell = new Int32Array(CROWD); this.goal = new Int32Array(CROWD); this.wait = new Uint8Array(CROWD); this.tone = new Uint8Array(CROWD); this.was = new Int32Array(CROWD); this.next = new Uint8Array(CROWD); this.at = new Int32Array(GX * GY).fill(-1); this.dice = 90210; this.card = new Uint8Array(CROWD); this.hue = new Uint8Array(CROWD); for (let k = 0; k < CROWD; k++) { const c = (6 + (k % 50) * 2) + (11 + Math.floor(k / 50)) * GX; this.cell[k] = this.goal[k] = this.was[k] = c; this.at[c] = k; } }
    roll() { let r = this.dice; r ^= r << 13; r ^= r >>> 17; r ^= r << 5; this.dice = r; return r >>> 1; }
    order({ line, player }) { const goals = places(line), kind = this.roll() % 5, wide = 3 + (this.roll() % 3), ids = Array.from({ length: CROWD }, (_, k) => k).sort((a, b) => CURVE[this.cell[a]] - CURVE[this.cell[b]] || a - b); ids.forEach((id, k) => { this.goal[id] = goals[k]; this.wait[id] = 1 + (this.roll() % 7); this.next[id] = player; this.hue[id] = pattern(kind, wide, goals[k]); }); }
    toward(id) { const c = this.cell[id], g = this.goal[id], dx = Math.sign(g % GX - c % GX), dy = Math.sign(Math.floor(g / GX) - Math.floor(c / GX)); return c + dx + dy * GX; }
    step() {
      this.was.set(this.cell);
      for (let id = 0; id < CROWD; id++) {
        if (this.wait[id]) { if (!--this.wait[id]) { this.tone[id] = this.next[id]; this.card[id] = this.hue[id]; } continue; } const c = this.cell[id]; if (c === this.goal[id]) continue; let n = this.toward(id); const other = this.at[n];
        // Somebody is in the way. Everybody looks the same, so the two trade places on the list instead of walking round each other.
        if (other >= 0) { const mine = this.goal[id], its = this.goal[other]; if (its === n || apart(c, its) + apart(n, mine) < apart(c, mine) + apart(n, its)) { const g = this.goal[id], h = this.hue[id]; this.goal[id] = this.goal[other]; this.goal[other] = g; this.hue[id] = this.hue[other]; this.hue[other] = h; this.card[id] = this.hue[id]; if (!this.wait[other]) this.card[other] = h; continue; } if (mine === n || this.roll() & 3) continue; const side = this.roll() & 1 ? 1 : -1, d = n - c, x = c % GX; n = Math.abs(d) === 1 ? c + side * GX : Math.abs(d) === GX ? (x + side < 0 || x + side >= GX ? -1 : c + side) : side > 0 ? c + Math.sign(d) * GX : c + (n % GX - x); if (n < 0 || n >= GX * GY || this.at[n] >= 0) continue; }
        this.at[c] = -1; this.at[n] = id; this.cell[id] = n;
      }
    }
    sum() { let h = 2166136261; for (let k = 0; k < CROWD; k++) h = Math.imul(h ^ this.cell[k], 16777619); return (h ^ this.dice) >>> 0; }
  }

  // ---------------------------------------------------------------- the turns, shared by the four computers
  function begin(S) { Object.assign(S, { shows: PLAYERS.map(() => new Show()), turn: 0, inTurn: 0, orders: new Map(), length: S.adapts ? Math.max(0.2, S.ping / 1000 * 1.1) : 0.2, ends: 0.2, lag: 0, stuck: 0, pause: 0, bytes: [], delay: null, broken: null, look: 0, differ: 0, extra: false, ink: null, bots: 3.2, tick: 0, given: [], raise: null, clock: 0, beat: 0 }); S.arrive = 0; }
  function give(S, player, line) { const turn = S.turn + AHEAD, order = { player, line, turn, at: S.clock }; if (!S.orders.has(turn)) S.orders.set(turn, []); S.orders.get(turn).push(order); S.bytes.push([S.clock, 6 + line.length]); return order; }
  const linkNow = (S) => S.ping / 1000 * (0.85 + 0.3 * S.chance());
  function nextTurn(S) {
    S.turn++; const slowest = linkNow(S); S.worst = slowest;
    // The end-of-turn messages set off now. The turn after this one cannot start before the slowest of them is here.
    S.arrive = S.clock + slowest; S.bytes.push([S.clock, 24]);
    if (S.adapts) { const want = clamp(slowest * 1.12, 0.1, 1); S.length += (want - S.length) * (want > S.length ? 0.7 : 0.06); } else S.length = 0.2;
    S.inTurn = 0;
    for (const order of S.orders.get(S.turn) || []) { for (const show of S.shows) show.order(order); S.delay = S.clock - order.at; if (!order.player) S.ink = null; S.last = order.player; } S.orders.delete(S.turn - 3);
    if (S.extra) { S.extra = false; S.shows[2].roll(); }
    const sums = S.shows.map((s) => s.sum()); if (S.broken == null && sums.some((v) => v !== sums[0])) S.broken = S.turn;
  }
  function advance(S, dt) {
    S.clock += dt; S.stuck = 0;
    if (S.inTurn >= S.length) { if (S.clock >= S.arrive) { S.pause = Math.max(S.pauseNow || 0, S.pause * 0.6); S.pauseNow = 0; nextTurn(S); } else { S.stuck = 1; S.pauseNow = (S.pauseNow || 0) + dt; return; } }
    S.inTurn += dt; S.tick += dt; S.beat += dt; while (S.tick >= STEP) { S.tick -= STEP; for (const show of S.shows) show.step(); }
    let differ = 0; if (S.broken != null) for (let k = 0; k < CROWD; k++) if (S.shows[2].cell[k] !== S.shows[0].cell[k]) differ++; S.differ = differ;
  }

  // Lines for the players who are not there.
  const trace = (n, fn) => Array.from({ length: n }, (_, k) => fn(k / (n - 1))).flatMap(([x, y]) => [Math.round(clamp(x, 2, GX - 3)), Math.round(clamp(y, 2, GY - 3))]);
  const SHAPES = [
    trace(34, (u) => { const a = u * TAU; return [56 + 25 * Math.sin(a) ** 3, 25 - 1.42 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; }),
    trace(11, (u) => { const a = -Math.PI / 2 + u * TAU, k = Math.round(u * 10); return [56 + Math.cos(a) * (k % 2 ? 11 : 27), 28 + Math.sin(a) * (k % 2 ? 9.5 : 24)]; }),
    trace(44, (u) => { const a = u * TAU * 2.6, r = 3 + 21 * u; return [56 + Math.cos(a) * r * 1.6, 26 + Math.sin(a) * r]; }),
    trace(40, (u) => { const a = u * TAU, d = 1 + Math.sin(a) ** 2; return [56 + 46 * Math.cos(a) / d, 26 + 48 * Math.sin(a) * Math.cos(a) / d]; }),
    [16, 40, 16, 12, 34, 34, 52, 12, 52, 40, 60, 40, 60, 12, 78, 12, 78, 26, 60, 26, 80, 40, 96, 40, 96, 12],
    trace(42, (u) => [8 + 96 * u, 26 + 17 * Math.sin(u * TAU * 2.5)]),
    trace(40, (u) => { const a = u * TAU; return [58 + 34 * Math.cos(a) + (Math.cos(a) < -0.7 ? -14 * (-0.7 - Math.cos(a)) * 3 : 0), 26 + 17 * Math.sin(a) * (1 - 0.75 * smooth((-Math.cos(a) - 0.55) / 0.3)) + (Math.cos(a) < -0.86 ? 15 * Math.sign(Math.sin(a)) : 0)]; }),
  ];

  // ---------------------------------------------------------------- the stadium, four times
  const { light } = Glow, toneRow = PLAYERS.map(([, hex]) => light(hex, 0.82));
  let stage = null;
  function open() {
    if (stage || !T) return stage; const view = Glow.view({ levels: 5, grade: 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.4); return mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.12) * (1.0 - dot(q, q) * 0.55); }' }); if (!view) return null;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, W / VIEW, 1, 900); camera.position.set(0, 118, 118); camera.lookAt(0, 0, -11);
    // one marcher: legs, coat, head and hat, and the card (glow 1), which is held low while walking and overhead in place
    const body = new Glow.Solid(); body.box(-0.13, 0.22, 0, 0.17, 0.46, 0.2, [0.05, 0.05, 0.09], { bevel: 0 }); body.box(0.13, 0.22, 0, 0.17, 0.46, 0.2, [0.05, 0.05, 0.09], { bevel: 0 }); body.box(0, 0.72, 0, 0.52, 0.6, 0.34, [0.75, 0.74, 0.7], { bevel: 0, top: 0.8 }); body.box(0, 1.15, 0, 0.28, 0.28, 0.28, [0.55, 0.32, 0.2], { bevel: 0 }); body.box(0, 1.38, 0, 0.34, 0.24, 0.34, [0.06, 0.06, 0.12], { bevel: 0 }); body.box(0, 0, 0, 0.92, 0.07, 0.92, [1, 1, 1], { bevel: 0, glow: 1 });
    const marcher = body.build(), WALK = `attribute vec3 color; attribute float glow; varying vec3 vTone; varying float vLit; uniform float uBeat; uniform vec3 uTones[5];
      void main() { vec4 iPlace = instanceMatrix[0], iLook = instanceMatrix[1]; vec3 p = position; float walk = iPlace.w, up = iLook.y, step = sin(uBeat + 0.0) * mix(0.35, 1.0, walk); vec3 n = normal;
        if (glow > 0.5) { float a = mix(1.15, 0.42, up); p.yz = vec2(p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a)); n.yz = vec2(n.y * cos(a) - n.z * sin(a), n.y * sin(a) + n.z * cos(a)); p *= mix(0.62, 0.99, up); p += vec3(0.0, mix(0.95, 1.86, up), mix(0.34, 0.12, up)); }
        else if (p.y < 0.46) p.z += step * sign(p.x) * 0.30 * (0.46 - p.y) * 2.0; p.y += abs(step) * 0.10;
        if (glow < 0.5) { float c = cos(iPlace.z), s = sin(iPlace.z); p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x); }
        vec3 tone = iLook.x < 0.5 ? uTones[0] : iLook.x < 1.5 ? uTones[1] : iLook.x < 2.5 ? uTones[2] : iLook.x < 3.5 ? uTones[3] : uTones[4]; if (iLook.w > 0.5) tone = mix(tone, vec3(0.95, 0.90, 0.80), 0.86); if (iLook.z > 0.5) tone = mix(tone, vec3(1.3, 0.04, 0.75), 0.26 + 0.26 * sin(uBeat));
        tone *= 0.90 + 0.2 * fract(sin(dot(iPlace.xy, vec2(12.99, 78.23))) * 43758.5) ; float wave = pow(0.5 + 0.5 * sin(iPlace.x * 0.14 + iPlace.y * 0.07 - uBeat * 0.5), 6.0) * up; tone *= 0.82 + 0.55 * wave; p.y += wave * 0.5;
        float sun = 0.34 + 0.75 * max(dot(n, normalize(vec3(0.3, 0.9, 0.5))), 0.0); vTone = glow > 0.5 ? tone * mix(0.34, 1.0, up) * (0.72 + 0.42 * sun) : color * sun * vec3(0.95, 1.0, 1.15); vLit = glow;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + vec3(iPlace.x, 0.0, iPlace.y), 1.0); }`;
    const crew = new T.ShaderMaterial({ vertexShader: WALK, fragmentShader: 'varying vec3 vTone; varying float vLit; void main() { gl_FragColor = vec4(vTone, 1.0); }', uniforms: { uBeat: { value: 0 }, uTones: { value: [...toneRow, [1, 1, 1]].map((c) => new T.Vector3(...c)) } } });
    // under floodlights everybody has four shadows
    const shade = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vAt; void main() { vec4 iPlace = instanceMatrix[0]; vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * 3.6 + iPlace.x, 0.03, position.y * 3.6 + iPlace.y, 1.0); }', fragmentShader: 'varying vec2 vAt; void main() { vec2 p = abs(vAt); float along = (p.x + p.y) * 0.5, off = abs(p.x - p.y) * 0.5; float a = smoothstep(0.17, 0.05, off) * smoothstep(0.62, 0.05, along) * 0.34 + smoothstep(0.30, 0.0, length(vAt)) * 0.4; gl_FragColor = vec4(0.0, 0.01, 0.02, a); }' });
    const lawn = new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', uniforms: { uTime: { value: 0 }, uAlarm: { value: 0 } }, fragmentShader: `varying vec2 vAt; uniform float uTime; ${Glow.NOISE}
      float bar(float d, float w) { return 1.0 - smoothstep(w, w + max(fwidth(d), 0.04), abs(d)); }
      void main() { vec2 p = vAt, half_ = vec2(56.0, 26.0); vec2 q = abs(p) - half_; float out_ = max(q.x, q.y); vec3 c;
        float mow = step(0.5, fract(p.x / 14.0 + 0.25)); c = mix(vec3(0.030, 0.150, 0.052), vec3(0.048, 0.205, 0.070), mow) * (0.80 + 0.45 * noise(p * vec2(2.3, 5.1))); 
        float inner = step(out_, 0.0), line = bar(mod(p.x + 7.0, 14.0) - 7.0, 0.13) * inner + bar(out_, 0.30) + bar(length(p) - 9.0, 0.16) + bar(p.x, 0.2) * inner; float hash_ = bar(abs(p.y) - 8.5, 0.5) * bar(mod(p.x + 1.4, 2.8) - 1.4, 0.10) * inner; c = mix(c, vec3(0.62, 0.66, 0.62), clamp(line + hash_, 0.0, 1.0) * 0.62);
        float lamp = 0.0; for (int k = 0; k < 4; k++) { vec2 at = vec2(k < 2 ? -44.0 : 44.0, mod(float(k), 2.0) < 0.5 ? -20.0 : 20.0); lamp += 1.0 / (1.0 + dot(p - at, p - at) * 0.0016); } c *= 0.34 + 0.42 * lamp;
        if (out_ > 1.6) { // the track, then the stands
          c = vec3(0.17, 0.052, 0.036) * (0.7 + 0.3 * noise(p * 4.0)) * (1.0 - 0.45 * bar(fract(out_ / 1.05) - 0.5, 0.05)); if (out_ > 5.0) { vec2 s = p * vec2(1.35, 1.35); vec2 id = floor(s), f = fract(s) - 0.5; float h = hash(id), g = hash(id + 7.3); vec3 coat = h < 0.25 ? vec3(0.5, 0.12, 0.10) : h < 0.5 ? vec3(0.12, 0.2, 0.42) : h < 0.7 ? vec3(0.5, 0.42, 0.16) : vec3(0.36); float bob = sin(uTime * 5.0 + g * 6.28) * 0.1; c = mix(vec3(0.012, 0.014, 0.024), coat * 0.34, smoothstep(0.36, 0.22, length(f + vec2(0.0, bob))) * step(0.12, g)); c *= smoothstep(17.0, 5.0, out_) * 0.9 + 0.08; float flash = step(0.9985, hash(id + floor(uTime * 7.0) * 1.7)); c += flash * vec3(5.0, 5.4, 6.0) * smoothstep(0.4, 0.0, length(f)) * smoothstep(16.0, 7.0, out_); } }
        gl_FragColor = vec4(c, 1.0); }` });
    const ground = new T.PlaneGeometry(160, 100), fields = PLAYERS.map((_, k) => {
      const group = new T.Group();
      const grass = new T.Mesh(ground, lawn), marks = new T.InstancedMesh(new T.PlaneGeometry(1, 1), shade, CROWD), people = new T.InstancedMesh(marcher, crew, CROWD); marks.instanceMatrix = people.instanceMatrix; people.instanceMatrix.setUsage(T.DynamicDrawUsage ?? 35048); grass.rotation.x = -Math.PI / 2; shade.side = T.DoubleSide; for (const m of [marks, people]) m.frustumCulled = false; marks.renderOrder = 1; people.renderOrder = 2; group.add(grass, marks, people); scene.add(group); return { group, data: people.instanceMatrix, high: new Float32Array(CROWD), turn: new Float32Array(CROWD), k };
    });
    // the other three hang over the far side, each turned to the camera like a screen
    const eye = camera.position; fields.slice(1).forEach(({ group }, k) => { group.scale.setScalar(0.25); const right = new T.Vector3(1, 0, 0), up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), ahead = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), far = 150; const at = eye.clone().addScaledVector(ahead, far).addScaledVector(right, (k - 1) * 32.4).addScaledVector(up, 26.6); group.position.copy(at); group.rotation.x = 0.34; });
    stage = { view, scene, camera, crew, lawn, fields }; return stage;
  }
  function pointed(m) { const eye = stage.camera.position, hit = new T.Vector3(m.x / W * 2 - 1, 1 - m.y / VIEW * 2, 0.5).unproject(stage.camera).sub(eye); if (hit.y > -0.01) return null; hit.multiplyScalar(-eye.y / hit.y).add(eye); return [Math.round(clamp(hit.x + GX / 2, 1, GX - 2)), Math.round(clamp(hit.z + GY / 2, 1, GY - 2))]; }

  function fill(S, dt) {
    const u = clamp(S.tick / STEP, 0, 1), rate = 1 - Math.exp(-9 * dt);
    S.shows.forEach((_, f) => {
      const at = f === 0 ? S.look : f === S.look ? 0 : f, show = S.shows[at], { data, high, turn } = stage.fields[f], a = data.array, mine = S.shows[0];
      for (let k = 0; k < CROWD; k++) {
        const c = show.cell[k], w = show.was[k], x0 = w % GX, y0 = (w / GX) | 0, x1 = c % GX, y1 = (c / GX) | 0, moving = c !== w, home = c === show.goal[k] && !show.wait[k]; if (moving) { const want = Math.atan2(x1 - x0, y1 - y0), d = ((want - turn[k] + Math.PI * 3) % TAU) - Math.PI; turn[k] += d * rate * 1.6; } else if (home) turn[k] += (((0 - turn[k] + Math.PI * 3) % TAU) - Math.PI) * rate * 0.5;
        high[k] += ((home ? 1 : 0) - high[k]) * rate; const q = k * 16; a[q] = lerp(x0, x1, u) - GX / 2 + 0.5; a[q + 1] = lerp(y0, y1, u) - GY / 2 + 0.5; a[q + 2] = turn[k]; a[q + 3] = moving ? 1 : 0; a[q + 4] = show.tone[k]; a[q + 5] = high[k]; a[q + 7] = show.card[k]; a[q + 6] = at === 2 && S.broken != null && c !== mine.cell[k] ? 1 : 0;
      }
      data.needsUpdate = true;
    });
  }
  function picture(ctx, S) {
    if (!open()) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); return; }
    if (stage.owner !== S) { stage.owner = S; stage.fields.forEach((f) => { f.high.fill(1); f.turn.fill(0); }); } fill(S, Math.min(S.dt || 0.016, 0.2)); S.dt = 0; stage.crew.uniforms.uBeat.value = S.beat * TAU * 1.9; stage.lawn.uniforms.uTime.value = S.wall;
    stage.view.draw(ctx, stage.scene, stage.camera, [0, 0, W, VIEW], { glow: 0.42, expose: 1.25, time: S.wall });
    // the line you are drawing, and then the order on its way
    const line = S.draft || S.ink; if (line && line.length > 2) { const v = new T.Vector3(); ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; for (const [w, tone, a] of [[13, PLAYERS[0][1], 0.35], [4, '#fff', 0.95]]) { ctx.globalAlpha = a; ctx.strokeStyle = tone; ctx.lineWidth = w; if (S.ink && !S.draft) ctx.setLineDash([2, 11]); ctx.lineDashOffset = -S.wall * 40; ctx.beginPath(); for (let k = 0; k < line.length; k += 2) { const p = GL.toScreen(v.set(line[k] - GX / 2, 0.5, line[k + 1] - GY / 2), stage.camera, 0, 0, W, VIEW); if (p) k ? ctx.lineTo(...p) : ctx.moveTo(...p); } ctx.stroke(); } ctx.restore(); }
  }

  // ---------------------------------------------------------------- the panel
  const say = (ctx, text, x, y, size = 15, color = C.ink, align = 'left', weight = 600) => { ctx.font = U.font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); return ctx.measureText(text).width; };
  const inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  const TABS = [[14, VIEW + 124, 132, 48], [150, VIEW + 124, 132, 48]], CHEER = [298, VIEW + 124, 328, 48], BAR = { x: 28, y: VIEW + 216, w: 240, most: 700 };
  function sentRate(S) { S.bytes = S.bytes.filter(([t]) => S.clock - t < 5); return S.bytes.reduce((n, [, b]) => n + b, 0) / Math.min(5, Math.max(1, S.clock)); }
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, H - VIEW); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1);
    // turns: the one that runs now, and the two that orders wait for
    const w = 75, y = VIEW + 14, part = clamp(S.inTurn / S.length, 0, 1); for (let k = -1; k < 7; k++) { const n = S.turn + k, x = 14 + (k + 1) * (w + 2.6); if (n < 0) continue; const now = k === 0; ctx.beginPath(); ctx.roundRect(x, y, w, 46, 7); ctx.fillStyle = now ? '#2b2924' : C.bg2; ctx.fill(); if (now) { ctx.save(); ctx.clip(); ctx.fillStyle = S.stuck ? C.bad + '55' : C.yellow + '40'; ctx.fillRect(x, y, w * part, 46); ctx.restore(); ctx.strokeStyle = S.stuck ? C.bad : C.yellow; ctx.lineWidth = 2; ctx.stroke(); } say(ctx, now ? 'now' : k === 2 ? 'new order' : `${n}`, x + 8, y + 17, 12.5, now ? C.ink : k === 2 ? C.ink : C.mute); (S.orders.get(n) || []).forEach((o, i) => { const ex = x + 9 + i * 25, ey = y + 24; ctx.fillStyle = PLAYERS[o.player][1]; ctx.beginPath(); ctx.roundRect(ex, ey, 22, 15, 2.5); ctx.fill(); ctx.strokeStyle = '#00000088'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(ex + 1, ey + 1.5); ctx.lineTo(ex + 11, ey + 9); ctx.lineTo(ex + 21, ey + 1.5); ctx.stroke(); }); }
    const slow = S.stuck || S.pause > 0.06; const cells = [[`${Math.round(S.length * 1000)} ms`, 'one turn', C.ink], [S.pause > 0.03 ? `${Math.round(S.pause * 1000)} ms` : 'none', 'everybody waits', slow ? C.bad : C.good], [S.delay == null ? '...' : `${S.delay.toFixed(1)} s`, 'order to first step', C.ink], [`${Math.round(sentRate(S))} B/s`, 'to send orders', C.good], ['30 kB/s', 'to send positions', C.bad]];
    cells.forEach(([n, text, tone], k) => { const x = 14 + k * 124.5; say(ctx, n, x, VIEW + 90, 21, tone, 'left', 750); say(ctx, text, x, VIEW + 108, 12.5, C.mute, 'left', 550); });
    [['Turn: 200 ms', !S.adapts], ['Turn adapts', S.adapts]].forEach(([name, on], k) => { const b = TABS[k]; ctx.beginPath(); ctx.roundRect(...b, 9); ctx.fillStyle = on ? '#2b2924' : S.hover === k ? C.grid : C.bg2; ctx.fill(); if (on) { ctx.strokeStyle = C.yellow; ctx.lineWidth = 1.6; ctx.stroke(); } say(ctx, name, b[0] + b[2] / 2, b[1] + 30, 15.5, on ? C.ink : C.mute, 'center'); });
    const broken = S.broken != null; ctx.beginPath(); ctx.roundRect(...CHEER, 9); ctx.fillStyle = broken ? '#4a2436' : S.hover === 2 ? C.grid : C.bg2; ctx.fill(); ctx.strokeStyle = broken ? C.bad : C.line; ctx.lineWidth = 1.6; ctx.stroke(); say(ctx, broken ? 'Start the show again' : 'Cheer with a game random number', CHEER[0] + CHEER[2] / 2, CHEER[1] + 30, 15.5, C.ink, 'center');
    say(ctx, `Slowest link ${S.ping} ms`, 14, BAR.y - 20, 15.5); ctx.lineCap = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(BAR.x + BAR.w, BAR.y); ctx.stroke(); const x = BAR.x + S.ping / BAR.most * BAR.w; ctx.strokeStyle = C.yellow; ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(x, BAR.y); ctx.stroke(); U.circle(ctx, x, BAR.y, 12.5, C.ink);
    const [a, b, tone] = broken ? [`Checksums differ since turn ${S.broken}.`, `${S.differ.toLocaleString('en-US')} of 1,500 stand somewhere else.`, C.bad] : S.stuck || (S.pause > 0.06 && S.length < S.ping / 1000) ? ['The turn is shorter than the link.', 'All four stop until every order is here.', C.bad] : ['Four computers, one show: only', 'the orders travel, not the marchers.', C.mute]; say(ctx, a, 298, BAR.y - 16, 15, tone === C.mute ? C.ink : tone); say(ctx, b, 298, BAR.y + 5, 15, tone === C.mute ? C.ink : tone);
  }
  const nameOf = (S, at) => at === 2 && S.broken != null ? ['Computer 3 went its own way', C.bad] : [PLAYERS[at][0], C.ink];
  const SCREENS = [[0, 0, 208, 126], [212, 0, 216, 126], [432, 0, 208, 126]];
  function labels(ctx, S) {
    for (let f = 0; f < 4; f++) { const at = f === 0 ? S.look : f === S.look ? 0 : f, [name, ink] = nameOf(S, at); if (f) Glow.pill(ctx, W / 2 + (f - 2) * 210, 108, f && at === 2 && S.broken != null ? 'Computer 3: tap to look' : name, { align: 'center', size: 13, color: PLAYERS[at][1], ink }); else Glow.pill(ctx, W - 14, VIEW - 36, name, { align: 'right', size: 15, color: PLAYERS[at][1], ink }); }
    if (S.stuck && S.pauseNow > 0.05) Glow.pill(ctx, W / 2, 268, 'Waiting for the slowest link', { align: 'center', size: 19, color: C.bad });
  }

  const TOUR = [{ ping: 160, adapts: false, long: 17 }, { ping: 480, adapts: false, long: 10 }, { ping: 480, adapts: true, long: 12 }, { ping: 160, adapts: true, long: 15, cheer: 4 }];
  define('lockstep-architecture', {
    h: H, params: [], hint: 'Draw a line on the field. All 1,500 marchers on all four computers will form it, two turns later. Tap a small screen to see it large.', watch: 'One player draws a shape, and 1,500 marchers form it on four computers at once. Only the order travels, around a hundred bytes a second. Sending every position would take 30 kB. Watch what happens when the slowest link takes longer than one turn: all four computers stop and wait.',
    modelNote: 'The four shows are four separate simulations in this tab, fed with the same orders. The links between them are modeled as one delay, the slowest. Turns, orders that run two turns later, and turns that lengthen fast and shorten slowly follow the article about Age of Empires. Both rates are what one computer receives from the other three, with 8 bytes from each of them to end a turn. The 30 kB/s counts 4 bytes for each marcher, five times a second. A 28.8k modem carried about 3.6 kB/s.',
    play: { controls: 'draw a shape on the field', tap: 'Pen' },
    init() { const S = { wall: 0, chance: U.rng(4), ping: TOUR[0].ping, adapts: false, hover: null, drag: false, mine: false, step: 0, left: TOUR[0].long, cheer: null, shape: 0 }; begin(S); for (const show of S.shows) { show.order({ line: SHAPES[0], player: 1 }); for (let k = 0; k < 90; k++) show.step(); } S.shape = 1; S.bots = 1.2; S.who = 1; return S; },
    update(S, dt, P, I) {
      const m = I.mouse; S.wall += dt; S.dt = (S.dt || 0) + dt; S.left -= dt; const at = !m.inside ? -1 : [...TABS, CHEER].findIndex((b) => inside(b, m)); S.hover = at === -1 ? null : at;
      const cheer = () => { if (S.broken != null) begin(S); else S.extra = true; }, adapt = (on) => { S.adapts = on; S.mine = true; };
      if (!I.auto) { if (I.pressed.has('Space')) { give(S, 0, SHAPES[S.shape++ % SHAPES.length]); S.quiet = 12; } if (I.pressed.has('ArrowUp') || I.pressed.has('ArrowDown')) adapt(!S.adapts); const nudge = (I.pressed.has('ArrowRight') ? 40 : 0) - (I.pressed.has('ArrowLeft') ? 40 : 0); if (nudge) { S.ping = clamp(S.ping + nudge, 0, BAR.most); S.mine = true; } }
      if (m.clicked && !I.auto) { if (at === 0 || at === 1) adapt(at === 1); else if (at === 2) { cheer(); S.mine = true; } else if (m.y > BAR.y - 26 && m.x < BAR.x + BAR.w + 16) S.drag = true; else if (m.y < 126) { const f = SCREENS.findIndex((b) => inside(b, m)) + 1; if (f) { S.look = f === S.look ? 0 : f; S.mine = true; } } else if (m.y < VIEW && open()) { const p = pointed(m); if (p) S.draft = p; } }
      if (S.draft) { if (m.down) { const p = pointed(m), n = S.draft.length; if (p && Math.hypot(p[0] - S.draft[n - 2], p[1] - S.draft[n - 1]) >= 2.4 && n < 240) S.draft.push(...p); } else { S.ink = S.draft; S.draft = null; if (S.ink.length === 2) S.ink.push(S.ink[0] + 1, S.ink[1]); give(S, 0, S.ink); S.quiet = 14; S.mine = true; } }
      if (!m.down) S.drag = false; if (S.drag) { S.ping = Math.round(clamp((m.x - BAR.x) / BAR.w, 0, 1) * BAR.most / 20) * 20; S.mine = true; }
      if (I.auto && !S.mine) { if (S.cheer != null && (S.cheer -= dt) < 0) { S.cheer = null; S.extra = true; S.peek = 5; } if (S.peek > 0 && (S.peek -= dt) <= 0) S.look = 2; if (S.left < 0) { S.step = (S.step + 1) % TOUR.length; const t = TOUR[S.step]; S.ping = t.ping; S.adapts = t.adapts; S.left = t.long; S.cheer = t.cheer ?? null; if (S.broken != null) begin(S); } }
      S.quiet = (S.quiet || 0) - dt; if (S.quiet < 0 && !S.draft && (S.bots -= dt) < 0) { S.who = ((S.who || 0) + 1) % 4; const line = SHAPES[S.shape++ % SHAPES.length]; if (S.who === 0) S.ink = line; give(S, S.who, line); S.bots = 6.8; }
      advance(S, dt);
    },
    draw(ctx, S) { picture(ctx, S); panel(ctx, S); if (stage) labels(ctx, S); },
  });
})();
