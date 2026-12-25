// needs: glow
// Frame data as a balance tool: a heron pecks, a cat holds up the lid of a pot, and every frame of the peck stays in the air
// as a line of light, the way Marey photographed movement. The meter below is the same move, one cell for each frame. Drag its
// edges and the table is computed again: who acts first, what can be punished, and what never ends.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT, pill } = Glow;
  const W = U.W, VIEW = 376, PANEL = 200, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- the rules, in frames of 1/60 s. Frame 1 is the first frame of a move
  const SWIPE = { first: 5, active: 2, recovery: 9 }, ACTIVE = 3, NEAR = 2.35, BEAK = 3.95, PAW = 2.85;
  // move: { startup, recovery, hit, block, push }. The first active frame comes right after the startup.
  function table({ startup, recovery, hit, block }) {
    const first = startup + 1, total = first - 1 + ACTIVE + recovery, onHit = hit - (total - first), onBlock = block - (total - first);
    return { first, total, onHit, onBlock, links: first <= onHit, locks: first <= onBlock, punished: SWIPE.first <= -onBlock };
  }
  // One exchange. The cat has been pushed `pushed` times already. After a hit the heron pecks again at once and the cat
  // guards as soon as it can. After a block the cat swipes at once and the heron guards as soon as it can.
  function plan(move, hits, pushed) {
    const t = table(move), stun = hits ? move.hit : move.block, from = NEAR + move.push * pushed, to = from + move.push, free = t.first + stun, adv = hits ? t.onHit : t.onBlock, again = hits || t.locks;
    if (from > BEAK) return { ...t, adv, stun, from, to: from, free: 0, hits, end: t.total + 8, what: 'whiff' };
    if (again) { const at = t.total + t.first; return { ...t, adv, stun, from, to, free, hits, who: 'heron', start: t.total, at, end: at + 22, what: to > BEAK ? 'far' : t.first <= adv ? (hits ? 'link' : 'lock') : 'guarded' }; }
    const at = free + SWIPE.first; return { ...t, adv, stun, from, to, free, hits, who: 'cat', start: free, at, end: at + 22, what: to > PAW ? 'short' : at <= t.total ? 'punish' : 'safe' };
  }

  // ---------------------------------------------------------------- shapes
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  function horn(solid, from, way, length, r0, r1, bend, tint, { n = 10, rings = 7, flat = 1, belly = 0 } = {}) {
    const right = V().crossVectors(way, bend).normalize(), p = from.clone(), dir = way.clone().normalize(), loops = [];
    for (let j = 0; j <= rings; j++) {
      const u = j / rings, r = lerp(r0, r1, u) + belly * Math.sin(u * Math.PI), up = V().crossVectors(right, dir).normalize(), loop = [];
      for (let k = 0; k < n; k++) { const a = k / n * TAU, out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a) / flat).normalize(); loop.push([p.clone().addScaledVector(up, Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r * flat).toArray(), out.toArray()]); }
      loops.push(loop); p.addScaledVector(dir, length / rings); dir.addScaledVector(bend, 1 / rings).normalize();
    }
    const paint = (j) => (Array.isArray(tint[0]) ? tint[Math.min(tint.length - 1, Math.floor(j / rings * tint.length))] : tint);
    for (let j = 0; j < rings; j++) for (let k = 0; k < n; k++) { const a = loops[j][k], b = loops[j][(k + 1) % n], c = loops[j + 1][(k + 1) % n], d = loops[j + 1][k]; for (const q of [a, b, c, a, c, d]) solid.push(q[0], q[1], paint(j), 0); }
    for (const [loop, face, tone] of [[loops[rings], dir.toArray(), paint(rings - 1)], [loops[0], way.clone().negate().toArray(), paint(0)]]) for (let k = 1; k + 1 < n; k++) for (const q of [loop[0], loop[k], loop[k + 1]]) solid.push(q[0], face, tone, 0);
    return solid;
  }
  function blob(solid, x, y, z, rx, ry, rz, tint, paint, glow = 0) {
    const ball = new T.SphereGeometry(1, 28, 20).toNonIndexed().attributes.position, n = V();
    for (let i = 0; i < ball.count; i++) { const at = [ball.getX(i), ball.getY(i), ball.getZ(i)]; n.set(at[0] / rx, at[1] / ry, at[2] / rz).normalize(); solid.push([x + at[0] * rx, y + at[1] * ry, z + at[2] * rz], n.toArray(), paint ? paint(...at) : tint, glow); }
    return solid;
  }
  const WHITE = light('#eef2f6'), GREY = light('#8fa3b8'), SLATE = light('#43546b'), INK = light('#10131a'), BILL = light('#ffa22e'), LEG = light('#c9a04a'), RED = light('#e0342b'), FUR = light('#f08a2c'), DARK = light('#b04f12'), CREAM = light('#fff0d8'), PINK = light('#ff8f8a'), STEEL = light('#c4ccd4'), EYE = light('#ffe14a');
  const shapes = {
    // the heron looks along x
    body: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.56, 0.36, 0.32, WHITE, (x, y) => (y > 0.25 ? GREY : WHITE)); for (let k = -2; k < 3; k++) horn(s, V(-0.40, 0.03, k * 0.05), V(-1, -0.28, k * 0.10), 0.42, 0.10, 0.03, V(0, -0.25, 0), k % 2 ? SLATE : GREY, { flat: 1.3 }); for (let k = 0; k < 9; k++) horn(s, V(0.40 - 0.03 * (k % 3), 0.02 - 0.03 * k, (k % 3 - 1) * 0.10), V(0.45, -1, 0), 0.26, 0.05, 0.008, V(-0.2, 0, 0.01), WHITE, { n: 6, rings: 4 }); return s; },
    wing: () => { const s = blob(new Glow.Solid(), -0.12, -0.02, 0, 0.42, 0.25, 0.09, GREY); for (let k = 0; k < 7; k++) horn(s, V(-0.05 - k * 0.055, 0.10 - k * 0.045, 0.02), V(-1, -0.42 - k * 0.05, 0), 0.62 - k * 0.045, 0.075, 0.02, V(0, -0.12, 0.01), k < 4 ? SLATE : GREY, { flat: 0.4, n: 8 }); return s; },
    head: () => { const s = blob(new Glow.Solid(), 0.02, 0, 0, 0.17, 0.125, 0.115, WHITE, (x, y) => (y > 0.25 ? INK : WHITE)); for (const k of [-1, 1]) { blob(s, 0.09, 0.022, k * 0.092, 0.034, 0.034, 0.022, EYE); blob(s, 0.10, 0.024, k * 0.108, 0.018, 0.020, 0.010, INK); horn(s, V(-0.08, 0.075, k * 0.03), V(-1, 0.05, k * 0.10), 0.50, 0.030, 0.006, V(0, -0.55, 0), INK, { n: 6 }); horn(s, V(0.04, 0.07, k * 0.095), V(1, -0.25, 0), 0.12, 0.014, 0.008, V(0, -0.1, 0.001), INK, { n: 6, rings: 2 }); } return s; },
    beak: () => horn(new Glow.Solid(), V(0.13, 0.0, 0), V(1, -0.02, 0), 0.62, 0.062, 0.006, V(0, -0.05, 0), [BILL, BILL, BILL, light('#e8761a')], { n: 10, rings: 8 }),
    bead: () => blob(new Glow.Solid(), 0, 0, 0, 1, 1, 1, WHITE),
    bone: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.034, 0.028, V(0, 0.001, 0), LEG, { n: 8, rings: 2 }),
    toes: () => { const s = blob(new Glow.Solid(), 0, 0.03, 0, 0.05, 0.035, 0.05, LEG); for (const a of [-0.5, 0, 0.5, Math.PI]) horn(s, V(0, 0.03, 0), V(Math.cos(a), -0.04, Math.sin(a)), a > 1 ? 0.16 : 0.27, 0.026, 0.012, V(0, -0.04, 0), LEG, { n: 6, rings: 3 }); return s; },
    scarf: () => { const s = new Glow.Solid(); s.turned([[0.13, -0.05], [0.165, -0.02], [0.165, 0.03], [0.13, 0.06]], 16, RED); return s; },
    knot: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.06, 0.06, 0.05, RED); for (const [k, l] of [[0, 0.46], [1, 0.34]]) horn(s, V(0, 0, k * 0.03), V(-1, -0.45 - k * 0.4, 0.1), l, 0.035, 0.085, V(0, -0.35, 0.05), k ? light('#b8221c') : RED, { flat: 0.22, n: 8 }); return s; },
    // the cat stands up and looks the other way, along -x
    belly: () => { const s = blob(new Glow.Solid(), 0, 0.62, 0, 0.34, 0.46, 0.33, FUR, (x, y, z) => (x < -0.45 && Math.abs(z) < 0.72 ? CREAM : Math.sin(y * 13 + Math.abs(z) * 2) > 0.45 && x > -0.35 ? DARK : FUR)); for (const k of [-1, 1]) { blob(s, 0.02, 0.24, k * 0.17, 0.20, 0.24, 0.15, FUR); blob(s, -0.10, 0.07, k * 0.18, 0.22, 0.075, 0.11, CREAM); } return s; },
    face: () => {
      const s = blob(new Glow.Solid(), 0, 0, 0, 0.33, 0.29, 0.35, FUR, (x, y, z) => (y > 0.35 && x < 0.3 && Math.abs(Math.abs(z) - 0.22) < 0.09 ? DARK : y > 0.45 && x < 0.3 && Math.abs(z) < 0.06 ? DARK : FUR));
      for (const k of [-1, 1]) { blob(s, -0.27, -0.10, k * 0.075, 0.095, 0.085, 0.10, CREAM); horn(s, V(0.0, 0.20, k * 0.19), V(-0.05, 1, k * 0.35), 0.25, 0.12, 0.015, V(0, 0, k * -0.12), FUR, { flat: 0.6, n: 8 }); horn(s, V(-0.05, 0.21, k * 0.19), V(-0.05, 1, k * 0.35), 0.18, 0.075, 0.01, V(0, 0, k * -0.12), PINK, { flat: 0.5, n: 8 }); for (let j = 0; j < 3; j++) horn(s, V(-0.30, -0.10 - j * 0.025, k * 0.10), V(-0.30, 0.18 - j * 0.16, k), 0.34, 0.007, 0.003, V(0, -0.1, 0.001), CREAM, { n: 5, rings: 3 }); }
      blob(s, -0.365, -0.055, 0, 0.03, 0.026, 0.038, PINK); return s;
    },
    eye: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.05, 0.085, 0.07, light('#d9f26a')); return blob(s, -0.03, 0, 0, 0.03, 0.068, 0.026, INK); },
    shut: () => { const s = new Glow.Solid(); for (const k of [-1, 1]) horn(s, V(-0.02, 0, 0), V(-0.05, k * 0.7, 1), 0.10, 0.014, 0.012, V(0, 0.001, 0), INK, { n: 6, rings: 2 }), horn(s, V(-0.02, 0, 0), V(-0.05, k * 0.7, -1), 0.10, 0.014, 0.012, V(0, 0.001, 0), INK, { n: 6, rings: 2 }); return s; },
    limb: () => horn(new Glow.Solid(), V(), V(1, 0, 0), 1, 0.105, 0.085, V(0, 0.001, 0), [FUR, FUR, DARK, FUR, DARK, FUR, FUR], { n: 12, rings: 7 }),
    paw: () => { const s = blob(new Glow.Solid(), 0, 0, 0, 0.12, 0.11, 0.12, CREAM); for (const k of [-1, 0, 1]) horn(s, V(-0.08, 0.02, k * 0.055), V(-1, -0.1, k * 0.3), 0.13, 0.018, 0.003, V(0, -0.6, 0), WHITE, { n: 6, rings: 4 }); return s; },
    tail: () => blob(new Glow.Solid(), 0, 0, 0, 1, 1, 1, FUR),
    tip: () => blob(new Glow.Solid(), 0, 0, 0, 1, 1, 1, DARK),
    band: () => { const s = new Glow.Solid(); s.turned([[0.20, -0.05], [0.26, -0.02], [0.26, 0.03], [0.20, 0.06]], 20, light('#2a6fd0')); s.middle = [0, 0, 0]; s.face([[-0.20, 0, -0.20], [-0.20, 0, 0.20], [-0.33, -0.26, 0]], light('#2a6fd0')); return s; },
    lid: () => { const s = new Glow.Solid(); s.turned([[0.0, -0.02], [0.44, -0.02], [0.47, 0.0], [0.46, 0.03], [0.30, 0.09], [0.0, 0.12]], 36, STEEL); s.turned([[0.03, 0.10], [0.03, 0.17], [0.075, 0.19], [0.075, 0.23], [0, 0.25]], 16, INK); return s; },
  };

  // ---------------------------------------------------------------- the dark studio
  const GRID = `uniform vec3 uFlash; void main() { vec2 p = vAt; vec3 c = mix(vec3(0.006, 0.010, 0.022), vec3(0.020, 0.032, 0.066), smoothstep(1.0, 0.15, length((p - vec2(0.5, 0.55)) * vec2(1.3, 1.1)))); gl_FragColor = vec4(c + uFlash * smoothstep(0.7, 0.0, length(p - vec2(0.55, 0.55))), 1.0); }`;
  const SPOT_V = 'varying vec3 vSpot; varying vec4 vClip; void main() { vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vClip = projectionMatrix * viewMatrix * vec4(vSpot, 1.0); gl_Position = vClip; }';
  const WALL = `varying vec3 vSpot; varying vec4 vClip; uniform vec3 uFlash; float rule(float x, float w) { float d = abs(fract(x + 0.5) - 0.5), e = fwidth(x) * 0.9; return smoothstep(w + e, w, d); }
    void main() { vec2 p = vSpot.xy, g = p / 0.5; float fine = max(rule(g.x, 0.010), rule(g.y, 0.010)), bold = max(rule(g.x / 4.0, 0.006), rule(g.y / 4.0, 0.006)), near = smoothstep(4.6, 0.6, length((p - vec2(0.9, 1.6)) * vec2(0.8, 1.0))); vec3 c = mix(vec3(0.002, 0.003, 0.008), vec3(0.010, 0.017, 0.040), near); c += vec3(0.10, 0.17, 0.30) * (0.16 * fine + 0.26 * bold) * (0.10 + 0.90 * near); c += uFlash * near * (0.5 + fine); gl_FragColor = vec4(c, 1.0); }`;
  const GROUND = `${Glow.NOISE} varying vec3 vSpot; varying vec4 vClip; uniform sampler2D uMirror; uniform vec3 uFlash; uniform vec4 uFeet;
    void main() {
      vec2 p = vSpot.xz, at = vClip.xy / vClip.w * 0.5 + 0.5; at.y = 1.0 - at.y; float far = clamp((0.4 - p.y) * 0.12, 0.0, 1.0); vec3 m = vec3(0.0); float sum = 0.0; for (int k = -3; k <= 3; k++) { float f = float(k), w = exp(-f * f * 0.22); m += texture2D(uMirror, clamp(at + vec2((noise(p * 40.0) - 0.5) * 0.003, f * 0.0042), 0.002, 0.998)).rgb * w; sum += w; } m /= sum;
      float near = smoothstep(5.0, 0.5, length((p - vec2(0.9, 0.2)) * vec2(0.8, 1.0))); vec3 c = mix(vec3(0.002, 0.003, 0.007), vec3(0.008, 0.013, 0.028), near) + m * 0.42; c += uFlash * near * 0.4;
      // a rule on the floor: every black or white field is half a unit
      float band = smoothstep(0.012, 0.0, abs(p.y - 0.62) - 0.055), field = step(0.5, fract(p.x)), inside = step(-0.5, p.x) * step(p.x, 4.5); c = mix(c, mix(vec3(0.012), vec3(0.50, 0.56, 0.66), field) * (0.35 + 0.65 * near), band * inside);
      for (int k = 0; k < 2; k++) { vec2 q = (p - (k == 0 ? uFeet.xy : uFeet.zw)) * vec2(1.0, 1.7); c *= 1.0 - 0.6 * smoothstep(0.62, 0.05, length(q)); }
      gl_FragColor = vec4(c, 1.0);
    }`;
  const GRADE = 'vec3 grade(vec3 c, vec2 at) { vec2 q = at - vec2(0.5, 0.5); c *= 1.0 - dot(q, q) * 0.9; float l = dot(c, vec3(0.3, 0.6, 0.1)); return max(mix(vec3(l), c, 1.08), 0.0); }';
  const LENS = 24.5;
  let stage = null;
  function open() {
    if (stage || !T) return stage;
    const view = Glow.view({ grade: GRADE, shadows: true }); if (!view) return null;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, W / VIEW, 0.5, 60); const flash = { value: V() };
    const key = new T.DirectionalLight(0xfff0dc, 3.0); key.position.set(-1.5, 6, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 6, top: 5, bottom: -3, near: 1, far: 16 }); key.shadow.bias = -0.001; key.shadow.normalBias = 0.03; const cold = new T.DirectionalLight(0x6fa8ff, 2.6), warm = new T.DirectionalLight(0xff9a5a, 1.5); cold.position.set(-5, 3, -5); warm.position.set(7, 2.5, -4); scene.add(key, cold, warm, new T.HemisphereLight(0x9fc0ff, 0x1a2030, 0.55));
    const feather = Glow.clay({ rough: 0.62, grain: 0.10, scale: 9, rim: [0.14, 0.22, 0.42] }), fur = Glow.clay({ rough: 0.78, grain: 0.22, scale: 16, rim: [0.40, 0.20, 0.10] }), shiny = Glow.clay({ rough: 0.25, metal: 0.7, grain: 0.04, rim: [0.25, 0.32, 0.45] }), hard = Glow.clay({ rough: 0.35, grain: 0.05, rim: [0.14, 0.16, 0.24], side: T.DoubleSide });
    const geo = Object.fromEntries(Object.entries(shapes).map(([k, make]) => [k, make().build()])), mesh = (g, m) => { const q = new T.Mesh(geo[g], m); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; return q; }, group = (...list) => { const g = new T.Group(); g.add(...list); return g; };
    const wall = new T.Mesh(new T.PlaneGeometry(30, 14), new T.ShaderMaterial({ vertexShader: SPOT_V, fragmentShader: WALL, uniforms: { uFlash: flash } })); wall.position.set(1.4, 7, -3.4); scene.add(Glow.cover(GRID, { uFlash: flash }), wall);
    const mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }), back = new T.PerspectiveCamera(LENS, W / VIEW, 0.5, 60); back.matrixAutoUpdate = back.matrixWorldAutoUpdate = false;
    const flat = new T.PlaneGeometry(30, 14); flat.rotateX(-Math.PI / 2); flat.translate(1.4, 0, 3.6); const ground = new T.Mesh(flat, new T.ShaderMaterial({ vertexShader: SPOT_V, fragmentShader: GROUND, uniforms: { uMirror: { value: mirror.texture }, uFlash: flash, uFeet: { value: new Float32Array(4) } } })); scene.add(ground);
    const neck = new T.InstancedMesh(geo.bead, feather, 34); neck.frustumCulled = false; neck.castShadow = true; const heron = { body: mesh('body', feather), wings: [mesh('wing', feather), mesh('wing', feather)], head: group(mesh('head', feather), mesh('beak', hard)), neck, bones: [0, 1, 2, 3].map(() => mesh('bone', hard)), toes: [mesh('toes', hard), mesh('toes', hard)], scarf: mesh('scarf', hard), knot: mesh('knot', hard) }; heron.body.add(...heron.wings); scene.add(heron.body, heron.head, neck, ...heron.bones, ...heron.toes, heron.scarf, heron.knot);
    const eyes = [-1, 1].map((k) => { const q = mesh('eye', hard); q.position.set(-0.285, 0.055, k * 0.135); q.rotation.y = k * -0.35; return q; }), shut = [-1, 1].map((k) => { const q = mesh('shut', hard); q.position.set(-0.33, 0.055, k * 0.135); return q; }), tail = new T.InstancedMesh(geo.tail, fur, 18), tip = mesh('tip', fur); tail.frustumCulled = false; tail.castShadow = true;
    const cat = { root: new T.Group(), belly: mesh('belly', fur), head: group(mesh('face', fur), ...eyes, ...shut), eyes, shut, band: mesh('band', hard), arms: [mesh('limb', fur), mesh('limb', fur)], paws: [mesh('paw', fur), mesh('paw', fur)], lid: mesh('lid', shiny), tail, tip }; cat.root.add(cat.belly, cat.head, cat.band); scene.add(cat.root, ...cat.arms, ...cat.paws, cat.lid, tail, tip);
    const lines = Glow.lines(1500, W, VIEW), dots = Glow.sprites(400); scene.add(lines, dots);
    return (stage = { view, scene, camera, back, mirror, ground, flash, heron, cat, lines, dots });
  }
  // The floor mirrors what a camera below it would see. Its picture is upside down, so that faces keep their front side.
  const DOWN = T && new T.Matrix4().makeScale(1, -1, 1);
  function look(s, x, far, shake, t) {
    const { camera, back } = s; camera.position.set(x - 0.75 + Math.sin(t * 71) * shake, 2.1 + Math.sin(t * 57) * shake, far); camera.lookAt(x, 1.42, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    back.matrixWorld.copy(DOWN).multiply(camera.matrixWorld); back.matrixWorldInverse.copy(back.matrixWorld).invert(); back.projectionMatrix.copy(camera.projectionMatrix).multiply(DOWN); back.projectionMatrixInverse.copy(back.projectionMatrix).invert();
  }
  const project = (x, y, z = 0) => { const q = V(x, y, z).project(stage.camera); return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * VIEW]; };
  const X = T && V(1, 0, 0), tmp = T && V(), one = T && new T.Matrix4(), from = T && V(), to = T && V();
  function span(mesh, a, b, wide = 1) { tmp.copy(b).sub(a); const len = Math.max(tmp.length(), 1e-3); mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(X, tmp.divideScalar(len)); mesh.scale.set(len, wide, wide); }

  // ---------------------------------------------------------------- the two moves as shapes in the air. f counts frames from 0
  const mix2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const REST = [0.98, 2.62], COIL = [0.10, 2.42];
  // Where the heron's head is at frame f of a peck that has to reach x, how straight the neck is, and how far the body leans.
  function peck(f, move, x) {
    const F = move.startup + 1, hit = [x - 0.74, 1.42]; if (f <= 0) return { head: REST, straight: 0 };
    if (f < F) { const u = f / F, turn = 0.56; if (u < turn) { const v = ease(u / turn); return { head: mix2(REST, COIL, v), straight: -0.5 * v }; } const v = ((u - turn) / (1 - turn)) ** 1.7, p = mix2(COIL, hit, v); p[1] += 0.34 * Math.sin(v * Math.PI); return { head: p, straight: lerp(-0.5, 1, v) }; }
    if (f <= F + ACTIVE) { const v = (f - F) / ACTIVE; return { head: [hit[0] + 0.05 * Math.sin(v * Math.PI), hit[1] - 0.06 * v], straight: 1 }; }
    const v = ease((f - F - ACTIVE) / Math.max(1, move.recovery - 1)), p = mix2([hit[0], hit[1] - 0.06], REST, v); p[1] -= 0.42 * Math.sin(Math.min(1, v * 1.25) * Math.PI); p[0] += 0.12 * Math.sin(v * Math.PI); return { head: p, straight: 1 - v };
  }
  const NECK = 11;
  function neckOf({ head, straight }, shift = 0) {
    const base = [0.42 + shift + 0.16 * Math.max(0, straight), 1.72 - 0.10 * Math.max(0, straight)], s = clamp(straight, -0.6, 1), S1 = [base[0] + 0.62 + 0.15 * s, base[1] + 0.02], S2 = [head[0] - 0.80 - 0.1 * s, head[1] - 0.18 + 0.05 * s], L1 = mix2(base, head, 0.33), L2 = mix2(base, head, 0.70), u = Math.max(0, s), A = mix2(S1, [L1[0], L1[1] + 0.10], u), B = mix2(S2, [L2[0], L2[1] + 0.12], u), list = [];
    for (let k = 0; k < NECK; k++) { const t = k / (NECK - 1), v = 1 - t; list.push([0, 1].map((i) => v * v * v * base[i] + 3 * v * v * t * A[i] + 3 * v * t * t * B[i] + t * t * t * head[i])); } return list;
  }
  const beakOf = (p) => { const tilt = p.straight > 0 ? -0.12 * p.straight : 0.05; return [p.head[0] + Math.cos(tilt) * 0.74, p.head[1] + Math.sin(tilt) * 0.74 - 0.02]; };
  // The cat's paw at frame f of its swipe, measured from its shoulder, and how far the cat has jumped forward by then.
  const ARM = 0.78, hop = (f) => (f < SWIPE.first ? ease(f / SWIPE.first) : 1 - ease((f - SWIPE.first - SWIPE.active) / (SWIPE.recovery + 3)));
  function swipe(f) {
    const F = SWIPE.first, rest = [-0.42, -0.20], back = [0.30, 0.52], hit = [-ARM, 0.16]; if (f <= 0) return rest; if (f < F) { const u = f / F; if (u < 0.5) return mix2(rest, back, ease(u * 2)); const v = ((u - 0.5) * 2) ** 1.5, p = mix2(back, hit, v); p[1] += 0.42 * Math.sin(v * Math.PI); return p; }
    if (f < F + SWIPE.active) return [hit[0], hit[1] - 0.10 * (f - F)]; const v = ease((f - F - SWIPE.active) / SWIPE.recovery), p = mix2([hit[0], hit[1] - 0.2], rest, v); p[1] -= 0.45 * Math.sin(v * Math.PI); return p;
  }
  const phase = (f, first, active) => (f < first ? 0 : f < first + active ? 1 : 2);
  const TRACE = [light('#ffc23a', 1.0), light('#ff3f3a', 1.7), light('#3f8cff', 1.05)], CELL = ['#e9b84a', '#ff5a4e', '#4f8fe8'];

  // ---------------------------------------------------------------- the picture
  const SPARK = [2.2, 1.9, 1.3], HURT = [2.4, 0.7, 0.5];
  const now = (S) => plan(S.move, S.hits, S.pushed);
  // Where the cat stands: a contact slides it back over six frames.
  const catAt = (p, f) => lerp(p.from, p.to, p.what === 'whiff' ? 0 : 1 - (1 - clamp((f - p.first) / 7, 0, 1)) ** 2);
  const aim = (p, d) => (p.hits ? Math.min(d, BEAK) - 0.36 : Math.min(d, BEAK) - 0.60);
  function render(ctx, S) {
    const s = open(); if (!s) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, VIEW); U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, dt = S.lag; S.lag = 0; const p = now(S), f = S.f, F = p.first, again = p.who === 'heron' && f > p.start, d = catAt(p, f), done = p.at && f >= p.at, h = s.heron, c = s.cat, { lines, dots } = s; S.wide = toward(S.wide, d, 5, dt); look(s, lerp(1.04, 1.86, (S.wide - 2.35) / 1.6), lerp(8.5, 10.4, (S.wide - 2.35) / 1.6), S.shake, t); lines.begin(); dots.begin();

    // the heron
    const own = again ? f - p.start : f, x1 = again ? aim({ hits: p.what !== 'guarded' && p.what !== 'lock' && p.hits }, p.to) : aim(p, p.from), pose = peck(own, S.move, x1), hurt = p.what === 'punish' && done ? Math.exp(-(f - p.at) / 7) : 0, guard = p.what === 'safe' && f > p.total && f > p.start - 2 ? ease((f - Math.max(p.total, p.start - 2)) / 3) * (1 - ease((f - p.at - 10) / 8)) : 0; S.guard = guard;
    const lean = Math.max(0, pose.straight), shift = 0.22 * Math.max(pose.straight, -0.4) - 0.34 * hurt - 0.10 * guard; if (own <= 0 || own > p.total) pose.head = [pose.head[0] + 0.03 * Math.sin(t * 1.7), pose.head[1] + 0.035 * Math.sin(t * 2.3)]; if (hurt) { pose.head = mix2(pose.head, [-0.25, 2.55 + 0.1 * Math.sin(f)], Math.min(1, hurt * 1.3)); pose.straight = -0.4 * hurt; } if (guard) pose.head = mix2(pose.head, [0.35, 2.45], guard);
    const list = neckOf(pose, shift), tilt = pose.straight > 0 ? -0.12 * pose.straight : 0.05 + hurt * 0.7;
    h.body.position.set(-0.04 + shift, 1.46 + 0.02 * Math.sin(t * 2.3) - 0.06 * lean, 0); h.body.rotation.z = 0.36 - 0.36 * lean + 0.25 * hurt; h.wings.forEach((w, k) => { const side = k ? -1 : 1, flare = hurt * (0.9 + 0.5 * Math.sin(f * 1.3)) + 0.25 * lean; w.position.set(0.06 + 0.36 * guard * (k ? 0 : 1), 0.06 + 0.12 * guard, side * (0.27 + 0.10 * flare)); w.scale.set(1, 1, side); w.rotation.set(side * -(flare * 1.1), side * 0.25 * flare, k ? 0 : -1.75 * guard + 0.4 * flare); });
    const at = (u) => { const q = u * (NECK - 1), i = Math.min(NECK - 2, Math.floor(q)); return mix2(list[i], list[i + 1], q - i); }; for (let k = 0; k < 34; k++) { const u = k / 33, q = at(u), r = lerp(0.175, 0.088, Math.min(1, u * 2.2)); one.makeScale(r, r, r).setPosition(q[0], q[1], 0); h.neck.setMatrixAt(k, one); } h.neck.instanceMatrix.needsUpdate = true;
    h.head.position.set(pose.head[0], pose.head[1], 0); h.head.rotation.z = tilt; { const q = at(0.17), r = at(0.24); h.scarf.position.set(q[0], q[1], 0); h.scarf.rotation.z = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.PI / 2; h.scarf.scale.setScalar(1.05); h.knot.position.set(q[0] - 0.06, q[1] - 0.02, 0.15); h.knot.rotation.z = 0.12 * Math.sin(t * 2.7) - 0.5 * lean - 0.4 * hurt; }
    [0, 1].forEach((k) => { const z = k ? -0.13 : 0.13, step = k ? 0 : 0.62 * lean, foot = [0.05 + (k ? -0.10 : 0.10) + step - 0.12 * hurt * k, 0.02 + 0.14 * Math.sin(Math.min(1, lean) * Math.PI) * (k ? 0 : 1)], hip = [-0.02 + shift, 1.22 - 0.06 * lean], knee = [(foot[0] + hip[0]) / 2 - 0.17, 0.66]; span(h.bones[k * 2], from.set(hip[0], hip[1], z), to.set(knee[0], knee[1], z), 1.35); span(h.bones[k * 2 + 1], from.set(knee[0], knee[1], z), to.set(foot[0], foot[1] + 0.03, z)); h.toes[k].position.set(foot[0], foot[1] - 0.01, z); });

    // the cat
    const struck = p.hits && p.what !== 'whiff' && f >= F && f < p.free, blocks = !p.hits && f >= F && f < p.free, swiping = p.who === 'cat' && f > p.start, own2 = swiping ? f - p.start : 0, late = p.hits ? p.free && f >= p.free : f < F + p.stun, jolt = (struck || blocks) ? Math.exp(-(f - F) / 6) : p.what === 'guarded' && done ? Math.exp(-(f - p.at) / 6) : p.what === 'lock' && done ? 1 : 0;
    S.cover = toward(S.cover, late && !swiping ? 1 : 0, 18, dt); S.dizzy = toward(S.dizzy, struck ? 1 : 0, struck ? 40 : 10, dt); const up = S.cover, daze = S.dizzy, leap = Math.min(p.to, PAW) - 0.36 - ARM - 0.50, high = (q) => 0.26 * Math.sin(clamp(q / (SWIPE.first + 1), 0, 1) * Math.PI), cx = d - (swiping ? leap * hop(own2) : 0); c.root.position.set(cx, swiping ? high(own2) : 0, 0); c.root.rotation.z = -0.16 * daze - 0.14 * jolt * (p.hits ? 1.4 : 1) + (swiping ? 0.12 * Math.sin(clamp(own2 / 12, 0, 1) * Math.PI) : 0); c.root.scale.set(1 + 0.05 * jolt, 1 - 0.06 * jolt + 0.012 * Math.sin(t * 3), 1);
    c.belly.rotation.y = c.band.rotation.y = 0.42; c.head.position.set(-0.04 + 0.10 * daze, 1.29 - 0.08 * up, 0); c.head.rotation.set(0.10 * daze * Math.sin(t * 9), 0.62, -0.42 * jolt * (p.hits ? 1 : 0.3) + 0.12 * up + 0.05 * Math.sin(t * 1.9)); c.band.position.set(-0.02, 1.02, 0); c.eyes.forEach((q) => { q.visible = daze < 0.5; q.scale.y = Math.sin(t * 0.9) > 0.985 ? 0.15 : 1; }); c.shut.forEach((q) => { q.visible = daze >= 0.5; }); c.root.updateMatrixWorld();
    const sh = [0.20, -0.20].map((z) => V(-0.14, 0.92, z * 1.2).applyMatrix4(c.root.matrixWorld)), paw = swipe(own2), free1 = [sh[0].x + paw[0], sh[0].y + paw[1], 0.24]; if (daze > 0.05) { free1[0] = lerp(free1[0], cx - 0.15, daze); free1[1] = lerp(free1[1], 1.45, daze); free1[2] = lerp(free1[2], 0.55, daze); } if (up > 0.02 && !swiping) { free1[0] = lerp(free1[0], cx - 0.46, up); free1[1] = lerp(free1[1], 1.05, up); }
    const lid = [lerp(cx - 0.34, cx - 0.52, up) + 0.16 * jolt * up, lerp(0.62, 1.16, up) + 0.35 * daze, lerp(-0.42, 0.0, up)]; c.lid.position.set(...lid); c.lid.rotation.set(lerp(0.3, 0, up) + daze * 0.8, lerp(0.7, 0.16, up), Math.PI / 2 + 0.10 * up - 0.4 * jolt * up); span(c.arms[0], sh[0], to.set(...free1)); c.paws[0].position.set(...free1); c.paws[0].rotation.z = swiping ? 0.2 : -0.5; to.set(lid[0] + 0.10, lid[1] - 0.02, lid[2] - 0.02); span(c.arms[1], sh[1], to); c.paws[1].position.copy(to);
    for (let k = 0; k < 18; k++) { const u = k / 17, sway = Math.sin(t * 2.4 - u * 2.6) * 0.16 * u + daze * 0.2 * Math.sin(t * 14 - u * 5) * u, a = 0.2 + u * 2.1 + sway, r = 0.095 - 0.02 * u; tmp.set(cx + 0.22 + 0.60 * Math.sin(a * 0.72), 0.20 + 0.92 * u * u + 0.10 * u, -0.16 + sway * 0.6); one.makeScale(r, r, r).setPosition(tmp); c.tail.setMatrixAt(k, one); } c.tail.instanceMatrix.needsUpdate = true; c.tip.position.copy(tmp); c.tip.scale.setScalar(0.10); s.ground.material.uniforms.uFeet.value.set([0.12 + shift, 0, cx - 0.02, 0]);

    // One line of light for every frame that has passed. Older frames lie farther back.
    const trace = (from0, count, x) => { for (let i = 1; i <= count; i++) { const q = peck(i, S.move, x), n = neckOf(q), tone = TRACE[phase(i, F, ACTIVE)], z = -0.32 - (own - i) * 0.032, hot = 1 + 1.6 * Math.exp(-(own - i) / 1.5), a = (phase(i, F, ACTIVE) === 1 ? 0.95 : 0.55) * from0 * hot, b = beakOf(q); for (let k = 0; k + 1 < NECK; k++) lines.put([n[k][0], n[k][1], z], [n[k + 1][0], n[k + 1][1], z], 1.7, tone, a * (0.25 + 0.75 * (k + 1) / NECK)); lines.put([q.head[0], q.head[1], z], [b[0], b[1], z], 2.6, tone, a * 1.35); dots.put(b[0], b[1], z, i % 5 ? 0.030 : 0.050, tone, Math.min(1, a * 2), DOT.disc); } };
    trace(S.glow, Math.floor(clamp(own, 0, p.total)), x1); if (again && S.glow > 0) { /* the first peck stays, fainter */ for (let i = 2; i <= p.total; i += 2) { const q = beakOf(peck(i, S.move, aim(p, p.from))); dots.put(q[0], q[1], -1.5, 0.022, TRACE[phase(i, F, ACTIVE)], 0.4 * S.glow, DOT.disc); } }
    if (swiping) for (let i = 1; i <= Math.min(own2, 15); i++) { const q = swipe(i), tone = TRACE[phase(i, SWIPE.first, SWIPE.active)], z = 0.34 - (own2 - i) * 0.03, a = (phase(i, SWIPE.first, SWIPE.active) === 1 ? 0.9 : 0.45) * S.glow * (1 + 1.5 * Math.exp(-(own2 - i) / 1.5)), x = p.to - 0.30 - leap * hop(i), y = 0.94 + high(i); for (const k of [-0.05, 0, 0.05]) lines.put([x, y + k * 0.5, z], [x + q[0] - 0.1, y + q[1] + k, z], 1.8, tone, a * 0.8); dots.put(x + q[0] - 0.1, y + q[1], z, 0.035, tone, Math.min(1, a * 1.6), DOT.disc); }
    for (const e of S.bits) { const age = e.t / e.long; if (e.kind === 'line') lines.put([e.x, e.y, 0.3], [e.x - e.vx * 0.05, e.y - e.vy * 0.05, 0.3], 1.6, e.tint, (1 - age) ** 1.5, 0); else dots.put(e.x, e.y, e.z, e.size, e.tint, Math.min(1, (1 - age) * 3), DOT.disc, { solid: 1, turn: e.turn + e.t * 4, tall: 0.35 }); }
    for (const e of S.rings) { const age = e.t / 0.35; dots.put(e.x, e.y, 0.35, 0.10 + age * 0.55, e.tint, 0.8 * (1 - age) ** 2, DOT.ring); dots.put(e.x, e.y, 0.35, 0.6, e.tint, 0.6 * (1 - age) ** 3); }
    if (daze > 0.1) for (let k = 0; k < 5; k++) { const a = t * 5 + k / 5 * TAU; dots.put(cx + 0.06 + 0.36 * Math.cos(a), 1.72 + 0.05 * Math.sin(a * 2), 0.32 * Math.sin(a), 0.055, [2.2, 1.7, 0.5], daze, DOT.disc); dots.put(cx + 0.06 + 0.36 * Math.cos(a), 1.72 + 0.05 * Math.sin(a * 2), 0.32 * Math.sin(a), 0.16, [1.2, 0.8, 0.2], daze * 0.6); }
    for (let k = 0; k < 60; k++) dots.put(-2 + 7 * U.hash(k, 1) + 0.2 * Math.sin(t * 0.3 + k), 0.2 + ((3.4 * U.hash(k, 2) + t * 0.03 * (1 + U.hash(k, 4))) % 3.4), -2 + 3 * U.hash(k, 3), 0.010, [0.7, 0.85, 1.2], 0.35 + 0.3 * Math.sin(t + k));
    lines.end(); dots.end(); s.flash.value.copy(S.flash);

    const r = s.view.r, k = Math.min(ctx.getTransform().a || 1, 2) * 0.6, pw = Math.round(W * k), ph = Math.round(VIEW * k); if (s.mirror.width !== pw || s.mirror.height !== ph) s.mirror.setSize(pw, ph); s.ground.visible = false; r.setRenderTarget(s.mirror); r.setClearColor(0x000000, 1); r.shadowMap.enabled = false; r.toneMapping = T.NoToneMapping; r.render(s.scene, s.back); r.setRenderTarget(null); s.ground.visible = true;
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.42, expose: 1.12, time: t });
  }

  // ---------------------------------------------------------------- the panel: the meter, and the table it makes
  const CELLS = 70, CW = (W - 32) / CELLS, ROW = [VIEW + 26, VIEW + 82], TALL = 30, PICK = [[16, VIEW + 136, 92, 46], [112, VIEW + 136, 82, 46]], BAR = { x: 216, y: VIEW + 168, w: 168, most: 0.8 }, SPEED = [W - 126, 12, 114, 31], cell = (n) => 16 + n * CW, inside = ([x, y, w, h], m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  const EDGE = { startup: [0, (v) => v.startup, 3, 18], recovery: [0, (v) => v.startup + ACTIVE + v.recovery, 4, 26], stun: [1, (v, hits) => v.startup + 1 + (hits ? v.hit : v.block), 4, 44] };
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
  function panel(ctx, S) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, VIEW, W, PANEL); ctx.fillStyle = C.rule; ctx.fillRect(0, VIEW, W, 1); const p = now(S), v = S.move, f = S.f, F = p.first;
    const strip = (row, a, n, color, label, lit = true) => { for (let k = Math.max(0, a); k < Math.min(CELLS, a + n); k++) { ctx.globalAlpha = lit && k < f ? 1 : 0.40; ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(cell(k) + 0.6, ROW[row], CW - 1.2, TALL, 2); ctx.fill(); } ctx.globalAlpha = 1; if (label && n * CW > String(label).length * 7 + 4) { const x = cell(a + n / 2), w = String(label).length * 8.4 + 9; ctx.fillStyle = C.bg + 'd8'; ctx.beginPath(); ctx.roundRect(x - w / 2, ROW[row] + TALL / 2 - 9.5, w, 19, 5); ctx.fill(); U.text(ctx, String(label), x, ROW[row] + TALL / 2 + 5, C.ink, 14, 'center'); } };
    for (const y of ROW) { ctx.fillStyle = C.bg2; for (let k = 0; k < CELLS; k++) { ctx.beginPath(); ctx.roundRect(cell(k) + 0.6, y, CW - 1.2, TALL, 2); ctx.fill(); } }
    strip(0, 0, v.startup, CELL[0], v.startup); strip(0, v.startup, ACTIVE, CELL[1], ACTIVE); strip(0, v.startup + ACTIVE, v.recovery, CELL[2], v.recovery); if (p.who === 'heron') { strip(0, p.start, v.startup, CELL[0]); strip(0, p.start + v.startup, ACTIVE, CELL[1]); }
    if (p.what !== 'whiff') strip(1, F, p.stun, C.violet, p.stun); if (p.who === 'cat') { strip(1, p.start, SWIPE.first - 1, CELL[0], 4); strip(1, p.start + SWIPE.first - 1, SWIPE.active, CELL[1]); strip(1, p.start + SWIPE.first - 1 + SWIPE.active, SWIPE.recovery, CELL[2]); }
    U.text(ctx, 'Heron', 16, ROW[0] - 7, C.ink, 13.5); [['startup', v.startup / 2, CELL[0], 4], ['active', v.startup + ACTIVE / 2, CELL[1], 0], ['recovery', v.startup + ACTIVE + v.recovery / 2, CELL[2], 9]].forEach(([text, at, tone, most]) => { const n = text === 'startup' ? v.startup : text === 'active' ? 99 : v.recovery; if (n > most + 5 && (text !== 'startup' || v.startup > 11)) U.text(ctx, text, cell(at) + (text === 'startup' ? 14 : 0), ROW[0] - 7, tone, 12.5, 'center'); }); U.text(ctx, 'Cat', 16, ROW[1] - 7, C.ink, 13.5); if (p.what !== 'whiff') U.text(ctx, p.hits ? 'stunned' : 'holding the lid', cell(F) - 8, ROW[1] + 20, C.mute, 12.5, 'right');
    // who is free first
    if (p.what !== 'whiff') { const a = Math.min(p.total, p.free), b = Math.max(p.total, p.free), y = ROW[0] + TALL + 3, tone = p.adv < 0 ? C.bad : p.adv > 0 ? C.good : C.mute; ctx.fillStyle = tone; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.roundRect(cell(a), y + 7, Math.max(2, cell(b) - cell(a)), 6, 3); ctx.fill(); ctx.globalAlpha = 1; for (const [n, q] of [[p.total, -3], [p.free, 13]]) { ctx.fillStyle = tone; ctx.fillRect(cell(n) - 1, y + q, 2, 10); } const text = p.adv ? `${Math.abs(p.adv)} ${p.adv < 0 ? 'behind' : 'ahead'}` : 'even', right = cell(b) + 84 < W - 8; U.text(ctx, text, right ? cell(b) + 9 : cell(a) - 9, y + 15, tone, 14.5, right ? 'left' : 'right'); }
    if (f > 0.05 && f < CELLS) { ctx.fillStyle = C.ink; ctx.fillRect(cell(f) - 1, ROW[0] - 3, 2, ROW[1] + TALL - ROW[0] + 6); }
    for (const [name, [row, at]] of Object.entries(EDGE)) { if (name === 'stun' && p.what === 'whiff') continue; const x = cell(at(v, S.hits)), hot = S.drag === name || S.hover === name; ctx.fillStyle = C.bg; ctx.beginPath(); ctx.roundRect(x - 7, ROW[row] - 6, 14, TALL + 12, 7); ctx.fill(); ctx.fillStyle = hot ? C.yellow : C.ink; ctx.beginPath(); ctx.roundRect(x - 5, ROW[row] - 4, 10, TALL + 8, 5); ctx.fill(); ctx.fillStyle = C.bg; for (const q of [-1.8, 0.8]) ctx.fillRect(x + q, ROW[row] + 8, 1.1, TALL - 16); }
    // the switch, the push and the table
    [['Blocked', false], ['It hits', true]].forEach(([text, hits], k) => { const [x, y, w, h] = PICK[k], on = S.hits === hits; ctx.fillStyle = on ? '#2b2924' : S.hover === k ? C.grid : C.bg2; ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); if (on) { ctx.strokeStyle = C.yellow; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1; } U.text(ctx, text, x + w / 2, y + 28, on ? C.ink : C.mute, 14.5, 'center'); });
    U.text(ctx, 'Push back', BAR.x, BAR.y - 14, C.ink, 14.5); U.text(ctx, v.push ? v.push.toFixed(1) : 'none', BAR.x + 76, BAR.y - 14, C.yellow, 14.5); ctx.fillStyle = C.grid; ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, BAR.w, 8, 4); ctx.fill(); const gx = BAR.x + v.push / BAR.most * BAR.w; ctx.fillStyle = '#e2b03c'; ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, Math.max(8, gx - BAR.x), 8, 4); ctx.fill(); U.circle(ctx, clamp(gx, BAR.x + 7, BAR.x + BAR.w - 7), BAR.y + 4, 11, C.ink);
    [[p.first, 'peck lands', 'on frame', C.ink, 474], [signed(p.onBlock), 'on block', '', p.punished ? C.bad : C.good, 548], [signed(p.onHit), 'on hit', '', p.links ? C.bad : C.good, W - 16]].forEach(([n, a, b, tone, x]) => { U.text(ctx, String(n), x, VIEW + 158, tone, 24, 'right'); U.text(ctx, a, x, VIEW + 175, C.mute, 12.5, 'right'); if (b) U.text(ctx, b, x, VIEW + 189, C.mute, 12.5, 'right'); });
  }
  function verdict(S) {
    const p = plan(S.move, S.hits, 0), n = Math.abs(p.adv), frames = n === 1 ? '1 frame' : `${n} frames`;
    if (S.hits) { if (!p.links) return [C.good, p.adv > 0 ? `${signed(p.adv)} on hit, but the next peck needs ${p.first}` : `${signed(p.adv)} on hit: the cat is free in time`]; const most = S.move.push ? Math.floor((BEAK - NEAR) / S.move.push + 1e-6) + 1 : 0; return most ? [C.yellow, `${signed(p.adv)} on hit: ${most} pecks, then it no longer reaches`] : [C.bad, `${signed(p.adv)} on hit, and a peck needs ${p.first}: it never ends`]; }
    if (p.locks) return [C.bad, S.move.push ? 'The cat waits until the push frees it' : 'The cat never gets a turn']; if (p.adv >= 0) return [C.good, p.adv ? `${frames} ahead, even when blocked` : 'Blocked, and both are free at once']; if (!p.punished) return [C.good, `${frames} behind: a ${SWIPE.first}-frame swipe is too late`];
    return NEAR + S.move.push > PAW ? [C.yellow, `${frames} behind, but pushed out of reach`] : [C.bad, `${frames} behind: the ${SWIPE.first}-frame swipe lands`];
  }

  const BASE = { startup: 13, recovery: 20, hit: 26, block: 14, push: 0.2 };
  const TOUR = [{ hits: false, long: 8 }, { recovery: 17, hits: false, long: 7 }, { recovery: 16, hits: false, long: 7 }, { push: 0.6, hits: false, long: 7 }, { hits: true, long: 8 }, { hit: 36, push: 0, hits: true, long: 11 }, { hit: 36, push: 0.3, hits: true, long: 13 }];
  const pick = ({ hits, long, ...rest }) => { void hits; void long; return { ...BASE, ...rest }; };
  const LIFE = { punish: ['Punished', C.bad], safe: ['Guarded', C.good], short: ['Too far', C.yellow], guarded: ['Blocked', C.good], far: ['Too far', C.yellow], whiff: ['Too far', C.yellow] };
  function hitAt(S, x, y, tint, strong, feather) { S.rings.push({ x, y, t: 0, tint }); for (let k = 0; k < 16; k++) { const a = S.random() * TAU, v = (2.5 + 4 * S.random()) * strong; S.bits.push({ kind: 'line', x, y, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, long: 0.22 + 0.2 * S.random(), tint }); } if (feather) for (let k = 0; k < 14; k++) S.bits.push({ x, y, z: (S.random() - 0.5) * 0.6, vx: (S.random() - 0.7) * 3, vy: 1 + S.random() * 2.4, t: 0, long: 1.4 + S.random(), size: 0.05 + 0.05 * S.random(), tint: feather, turn: S.random() * 6 }); S.shake = 0.035 * strong; S.flash?.set(...tint).multiplyScalar(0.045 * strong); S.stop = 0.10 * strong; }
  const restart = (S) => { S.f = 0; S.pushed = 0; S.count = 0; S.wait = 0; S.said = null; S.glow = 1; S.heard = 0; };

  define('frame-data-balance', {
    h: H, params: [], hint: 'Drag the white handles in the meter to give the peck more or fewer frames.', watch: 'The heron pecks and the cat blocks. With 20 frames of recovery the heron is 8 frames behind, and the cat\'s 5-frame swipe lands. Watch the recovery get shorter. At 4 frames behind, the swipe comes too late and the peck is safe.',
    modelNote: 'The peck, the swipe and the stuns are made up. Only the counting is the real rule: 60 frames a second, frame 1 is the first frame of a move, and the first frame that can hit comes right after the startup. After a hit the heron always pecks again at once. After a block the cat always swipes at once. Real games add walking, cancels, and stun that shrinks as a combo grows.',
    play: { controls: 'drag a white handle in the meter', tap: 'Handle' },
    init() { const S = { t: 0, lag: 0, random: U.rng(8), move: { ...BASE }, hits: false, flash: T && V(), shake: 0, stop: 0, wide: 2.4, real: false, cover: 1, dizzy: 0, bits: [], rings: [], step: 0, left: TOUR[0].long, mine: false, drag: null, hover: null, key: 'recovery' }; restart(S); return S; },
    update(S, dt, P, I) {
      if (!T) return; open(); const m = I.mouse; S.t += dt; S.lag += dt;
      const handle = () => { if (m.y < ROW[0] - 14 || m.y > ROW[1] + TALL + 12) return null; const row = m.y > (ROW[0] + ROW[1] + TALL) / 2 ? 1 : 0; let best = null, far = 34; for (const [name, [r, at]] of Object.entries(EDGE)) { const d = Math.abs(m.x - cell(at(S.move, S.hits))) + (r === row ? 0 : 14); if (d < far) { far = d; best = name; } } return best; };
      S.hover = !m.inside ? null : inside(SPEED, m) ? 'speed' : PICK.findIndex((q) => inside(q, m)); if (S.hover === -1) S.hover = handle();
      const change = (next) => { if (JSON.stringify(next) !== JSON.stringify(S.move)) { S.move = next; restart(S); } S.mine = true; };
      if (m.clicked && !I.auto) { if (S.hover === 'speed') S.real = !S.real; else if (S.hover === 0 || S.hover === 1) { S.hits = !!S.hover; S.mine = true; restart(S); } else if (m.y > BAR.y - 26 && m.x > BAR.x - 14 && m.x < BAR.x + BAR.w + 14) S.drag = 'push'; else { S.drag = handle(); if (S.drag) S.key = S.drag; } }
      if (!m.down) S.drag = null; const set = (name, value) => { const [, , low, high] = EDGE[name], v = clamp(Math.round(value), low, high); change({ ...S.move, [name === 'stun' ? (S.hits ? 'hit' : 'block') : name]: v }); };
      if (S.drag === 'push') change({ ...S.move, push: Math.round(clamp((m.x - BAR.x) / BAR.w, 0, 1) * BAR.most * 10) / 10 }); else if (S.drag) { const n = (m.x - 16) / CW, v = S.move; set(S.drag, S.drag === 'startup' ? n : S.drag === 'recovery' ? n - v.startup - ACTIVE : n - v.startup - 1); }
      const nudge = (I.pressed.has('ArrowRight') ? 1 : 0) - (I.pressed.has('ArrowLeft') ? 1 : 0); if (nudge && !I.auto) set(S.key, (S.key === 'stun' ? S.move[S.hits ? 'hit' : 'block'] : S.move[S.key]) + nudge);

      const p = now(S); S.left -= dt; S.stop -= dt; const rate = S.drag && S.drag !== 'push' ? 0 : S.real ? 60 : 15 * (S.count > 2 ? 1.7 : 1);
      if (S.wait > 0) { S.wait -= dt; S.glow = toward(S.glow, 0, 3.4, dt); if (S.wait <= 0) { if (I.auto && !S.mine && S.left < 0) { S.step = (S.step + 1) % TOUR.length; const q = TOUR[S.step]; S.move = pick(q); S.hits = q.hits; S.left = q.long; } restart(S); } }
      else if (S.stop <= 0) {
        const was = S.f; S.f += rate * dt; const past = (n) => n && was < n && S.f >= n;
        if (past(p.first) && p.what !== 'whiff') { const x = catAt(p, p.first) - (p.hits ? 0.34 : 0.58); hitAt(S, x, p.hits ? 1.38 : 1.34, p.hits ? HURT : SPARK, p.hits ? 1.2 : 0.8, p.hits ? light('#f7a24a') : null); if (p.hits) S.count++; }
        if (past(p.at)) {
          if (p.what === 'link' || p.what === 'lock') { S.f -= p.total; S.pushed += S.move.push ? 1 : 0; const q = now(S); if (p.what === 'link') S.count++; hitAt(S, q.from - (p.hits ? 0.34 : 0.58), 1.38, p.hits ? HURT : SPARK, 1.1, p.hits ? light('#f7a24a') : null); }
          else { S.said = LIFE[p.what]; if (p.what === 'punish') hitAt(S, 0.48, 1.3, HURT, 1.3, light('#eef2f6')); else if (p.what === 'safe') hitAt(S, 0.56, 1.35, SPARK, 0.7, null); else if (p.what === 'guarded') hitAt(S, p.to - 0.58, 1.34, SPARK, 0.8, null); }
        }
        const over = now(S); if (S.f >= over.end) S.wait = S.real ? 1.3 : 0.7; if (over.what === 'whiff' && S.f > over.first) S.said = LIFE.whiff;
      }
      S.shake = toward(S.shake, 0, 10, dt); S.flash.multiplyScalar(Math.exp(-9 * dt)); for (const e of S.bits) { e.t += dt; if (e.kind !== 'line') { e.vy -= 3.2 * dt; e.vx *= Math.exp(-2 * dt); e.vy = Math.max(e.vy, -0.7); } e.x += e.vx * dt; e.y += e.vy * dt; } S.bits = S.bits.filter((e) => e.t < e.long && e.y > 0.02).slice(-160); for (const e of S.rings) e.t += dt; S.rings = S.rings.filter((e) => e.t < 0.35);
    },
    draw(ctx, S) {
      render(ctx, S); panel(ctx, S); if (!stage) return; const [tone, text] = verdict(S); pill(ctx, 12, 12, text, { size: 16, color: tone });
      const [x, y, w, h] = SPEED; ctx.fillStyle = S.hover === 'speed' ? C.grid : C.bg + 'cc'; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); U.text(ctx, S.real ? 'real speed' : 'slow, 1/4', x + w / 2, y + 20.5, S.real ? C.yellow : C.ink, 14.5, 'center');
      const p = now(S), d = catAt(p, S.f); if (S.count > 1) { const [cx, cy] = project(d + 0.55, 2.35); U.text(ctx, `${S.count} hits`, clamp(cx, 60, W - 60), cy, C.bad, 30, 'center'); }
      if (S.said) { const cat = S.said === LIFE.punish || S.said === LIFE.safe, [cx, cy] = project(cat ? -0.75 : d, cat ? 0.95 : 2.05); pill(ctx, clamp(cx, 60, W - 60), clamp(cy - 14, 52, VIEW - 60), S.said[0], { align: 'center', size: 16, ink: S.said[1] }); }
    },
  });
})();
