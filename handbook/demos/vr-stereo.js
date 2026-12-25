// Hidden-area mesh and adaptive quality. Both eyes are rendered live; only the GPU milliseconds are modeled.
// needs: gl, diorama
(() => {
  const { U, GL, Diorama: D, define } = Demo;
  const { C, clamp } = U;
  const T = GL.T;

  // The shape of the eye buffer in Valve's 2015 talk, 1512 x 1680.
  const EYE_W = 144, EYE_H = 160, ASPECT = EYE_W / EYE_H, REAL_PIXELS = 1512 * 1680;
  const VSYNC = 1000 / 90, HIGH = 0.9 * VSYNC, PREDICT = 0.85 * VSYNC, LOW = 0.7 * VSYNC;
  // The lens shows a circle one half-height in radius, moved a little toward the nose.
  const NOSE = 0.036, SEGMENTS = 32, BEND = 0.32;
  // The lens stops 2% short of the mesh. Texture filtering and MSAA read past their own pixel and would pick up its black edge.
  const SHOWN = 0.98;
  const HISTORY = 160, FRAMES_PER_SECOND = 45, BURST_EVERY = 270;

  // The Lab Renderer: each step shades 15% more pixels, from 0.8 up to 1.4. The lowest size is there twice:
  // level 0 may also ask the headset to show every frame twice.
  const LEVELS = [0.8];
  for (let scale = 0.8; scale <= 1.4; scale *= Math.sqrt(1.15)) LEVELS.push(scale);
  const TOP = LEVELS[LEVELS.length - 1], START = LEVELS.findIndex((scale) => scale >= 1);

  // A ring of triangles from just outside the visible circle to far past the corners. The polygon goes around
  // the circle, not inside it, so no edge can cut into a pixel the lens shows.
  function hiddenAreaMesh() {
    const inner = 1 / Math.cos(Math.PI / SEGMENTS), corners = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const [a, b] = [i, i + 1].map((k) => (2 * Math.PI * k) / SEGMENTS);
      const at = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r, 0];
      corners.push(...at(a, inner), ...at(a, 3), ...at(b, 3), ...at(a, inner), ...at(b, 3), ...at(b, inner));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
    const material = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { uNose: { value: 0 }, uColor: { value: new T.Color(C.bg) } },
      // z = -w puts the mesh on the near plane, so the depth test rejects everything drawn behind it.
      vertexShader: `uniform float uNose; void main() { gl_Position = vec4((position.x + uNose) / ${ASPECT.toFixed(4)}, position.y, -1.0, 1.0); }`,
      fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }

  // Copies both eyes to the screen, straight or through a lens. The lens never reads outside its circle.
  function screenPass() {
    const material = new T.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { uEyes: { value: null }, uUsed: { value: new T.Vector2() }, uLens: { value: false }, uBlank: { value: new T.Color(C.bg) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D uEyes; uniform vec2 uUsed; uniform bool uLens; uniform vec3 uBlank; varying vec2 vUv;
        void main() {
          float eye = step(0.5, vUv.x);
          vec2 uv = vec2(vUv.x * 2.0 - eye, vUv.y);
          bool blank = false;
          if (uLens) {
            vec2 aspect = vec2(${ASPECT.toFixed(4)}, 1.0), center = vec2(mix(${NOSE}, -${NOSE}, eye), 0.0);
            vec2 p = (uv * 2.0 - 1.0) * aspect - center;
            float r2 = dot(p, p);
            uv = ((p * (1.0 + ${BEND} * r2) / ${(1 + BEND).toFixed(2)} + center) / aspect) * 0.5 + 0.5;
            blank = r2 > ${(SHOWN * SHOWN).toFixed(4)} || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)));
          }
          vec3 color = texture2D(uEyes, vec2((uv.x + eye) * 0.5, uv.y) * uUsed).rgb;
          gl_FragColor = vec4(blank ? uBlank : color, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const scene = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);
    return { scene, uniforms: material.uniforms };
  }

  function clearing() {
    const { scene } = D.stage('dusk', 3.5, 14, 48);
    // A sky mesh instead of scene.background, which is drawn without a depth test and would ignore the mask.
    const map = scene.background.clone();
    scene.background = null;
    map.wrapS = T.RepeatWrapping; map.repeat.x = 2;
    const sky = new T.Mesh(new T.CylinderGeometry(46, 46, 62, 40, 1, true), new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false }));
    sky.position.y = 30;
    scene.add(sky);
    const b = new D.Batch(), [, grass] = U.themes.dusk.ground;
    b.box(grass, 0, -0.2, 0, 100, 0.4, 100);
    for (let i = 0; i < 130; i++) {
      const angle = i * 2.4, r = 6.5 + U.hash(i, 1) * 22, x = Math.sin(angle) * r, z = Math.cos(angle) * r;
      b.prop(D.pine(), x, 0, z, 3 + U.hash(i, 2) * 4, angle);
      D.rock(b, x + 1, 0, z + 0.6, 0.3 + U.hash(i, 3) * 0.7);
    }
    for (let i = -2; i <= 2; i++) b.prop(D.lantern(), i * 2.1, 0, -5 - (i % 2 ? 0.6 : 0), 1.9);
    b.prop(D.robot(), -0.95, 0, -2.7, 1.35, 0.3);
    b.prop(D.robot(C.teal), 1.75, 0, -3.5, 1.35, -0.4);
    b.prop(D.brute(), 0.5, 0, -4.4, 1.9, -0.1);
    b.prop(D.crate(), -2.3, 0, -3.3, 0.8, 0.5);
    b.build(scene);
    const puff = GL.canvasTex(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, C.ink + 'e0'); g.addColorStop(0.55, C.ink + '88'); g.addColorStop(1, C.ink + '00');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    });
    const quad = new T.PlaneGeometry();
    const smoke = Array.from({ length: 22 }, (_, i) => {
      const tint = U.mix(C.mute, C.accent, i % 3 ? 0.12 : 0.5);
      const sprite = new T.Mesh(quad, new T.MeshBasicMaterial({ map: puff, color: tint, transparent: true, depthWrite: false, fog: false }));
      scene.add(sprite);
      return sprite;
    });
    const mask = hiddenAreaMesh();
    scene.add(mask);
    const eyes = [-1, 1].map(() => new T.PerspectiveCamera(84, ASPECT, 0.1, 90));
    return { scene, smoke, mask, eyes, screen: screenPass(), flat: new T.Camera(), targets: [] };
  }

  // Share of the eye buffer the mesh covers, counted from a real draw.
  function countHidden(g, r) {
    const w = 378, h = 420, target = GL.target('vr-stereo-count', w, h), only = new T.Scene();
    const mask = hiddenAreaMesh(), color = r.getClearColor(new T.Color()), alpha = r.getClearAlpha();
    mask.material.uniforms.uNose.value = NOSE;
    only.add(mask);
    r.setClearColor(0, 0); r.setRenderTarget(target); r.clear(); GL.now(() => r.render(only, g.flat));
    const pixels = GL.read(r, target, w, h);
    r.setRenderTarget(null); r.setClearColor(color, alpha);
    mask.geometry.dispose(); mask.material.dispose();
    let covered = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) covered++;
    return covered / (w * h);
  }

  function renderEyes(g, r, i, { scale, mesh, lens, d }) {
    const maxW = Math.ceil(EYE_W * d * TOP) * 2, maxH = Math.ceil(EYE_H * d * TOP);
    let target = g.targets[i];
    if (!target) target = g.targets[i] = new T.WebGLRenderTarget(maxW, maxH, { type: T.HalfFloatType, samples: 4 });
    else if (target.width !== maxW || target.height !== maxH) target.setSize(maxW, maxH);
    // Only the viewport changes size. A new target every few frames would cost far more than it saves.
    const w = Math.round(EYE_W * d * scale), h = Math.round(EYE_H * d * scale);
    const auto = r.autoClear;
    r.autoClear = false;
    g.mask.visible = mesh;
    g.eyes.forEach((camera, eye) => {
      target.viewport.set(eye * w, 0, w, h);
      g.mask.material.uniforms.uNose.value = eye ? -NOSE : NOSE;
      r.setRenderTarget(target);
      if (!eye) r.clear();
      r.render(g.scene, camera);
    });
    r.setRenderTarget(null);
    r.autoClear = auto;
    const { uEyes, uUsed, uLens } = g.screen.uniforms;
    uEyes.value = target.texture; uUsed.value.set((2 * w) / maxW, h / maxH); uLens.value = lens;
    r.setSize(Math.round(EYE_W * 2 * d), Math.round(EYE_H * d), false);
    r.render(g.screen.scene, g.flat);
  }

  // One 90 Hz frame. The controller sees the timer of the last finished frame, and its choice reaches the frame after this one.
  function tick(S, P) {
    S.frame++;
    if (S.frame - S.burst > BURST_EVERY) S.burst = S.frame;
    const age = S.frame - S.burst;
    S.smoke = age < 0 ? 0 : Math.min(1, age / 14) * clamp(1 - (age - 70) / 60, 0, 1);
    S.lanes.forEach((lane, i) => {
      const own = i === 1, adaptive = own && P.adaptive, ms = (back) => lane.ms[(S.frame - back + HISTORY) % HISTORY];
      lane.level = lane.next;
      if (adaptive) {
        const waited = S.frame - lane.changed, last = ms(1), drop = lane.level === 2 ? 1 : lane.level - 2;
        let level = lane.level;
        if (waited >= 3 && last > HIGH) level = drop;
        else if (waited >= 4 && last > PREDICT && last + Math.max(last - ms(2), waited >= 5 ? (last - ms(3)) / 2 : 0) > HIGH) level = drop;
        else if (waited >= 5 && Math.max(last, ms(2), ms(3)) < LOW) level = lane.level + 1;
        level = clamp(level, 0, LEVELS.length - 1);
        if (level !== lane.level) { lane.next = level; lane.changed = S.frame; }
        // The last resort: at the lowest level, ask the headset to show every frame twice.
        lane.half = lane.level === 0 && last > (lane.half ? 0.85 : 0.925) * VSYNC;
      } else { lane.next = START; lane.half = false; }
      lane.scale = adaptive ? LEVELS[lane.level] : 1;
      lane.seen = own && P.mesh ? 1 - S.hidden : 1;
      const at = S.frame % HISTORY;
      // 15% of the cost does not depend on pixels. Smoke covers most pixels again.
      lane.ms[at] = P.load * (0.15 + 0.85 * lane.scale ** 2 * lane.seen * (1 + 0.9 * S.smoke));
      lane.size[at] = lane.scale;
    });
  }

  function late(lane) {
    let count = 0;
    for (const ms of lane.ms) if (ms > VSYNC) count++;
    return count;
  }

  function graph(c, S, lane, adaptive, x, y, w, h) {
    const Y = (ms) => y + h - (Math.min(ms, 22) / 22) * h, step = w / HISTORY;
    if (adaptive) { c.fillStyle = C.good + '22'; c.fillRect(x, Y(HIGH), w, Y(LOW) - Y(HIGH)); }
    for (let k = 0; k < HISTORY; k++) {
      const ms = lane.ms[(S.frame + 1 + k) % HISTORY];
      if (!ms) continue;
      c.fillStyle = ms > VSYNC ? C.bad : C.info;
      c.fillRect(x + k * step, Y(ms), Math.max(1, step - 0.5), y + h - Y(ms));
    }
    c.fillStyle = C.ink; c.fillRect(x, Math.round(Y(VSYNC)), w, 1);
    U.tag(c, x + 4, Y(VSYNC) - 9, '11.1 ms', C.ink, 'left');
    c.strokeStyle = C.yellow; c.lineWidth = 2; c.beginPath();
    for (let k = 0; k < HISTORY; k++) {
      const size = lane.size[(S.frame + 1 + k) % HISTORY] || lane.scale;
      c.lineTo(x + k * step, y - 8 - ((size - 0.8) / (TOP - 0.8)) * 26);
    }
    c.stroke();
    U.text(c, (lane.half ? 'Shown twice  ·  ' : '') + 'Render scale ' + lane.scale.toFixed(2), x + w, y - 42, C.yellow, 12, 'right');
    U.text(c, 'GPU ' + lane.ms[S.frame % HISTORY].toFixed(1) + ' ms', x, y - 42, C.ink, 12);
  }

  define('vr-stereo-tricks', {
    h: 440,
    fidelity: 'model',
    modelNote: 'Both eyes, the hidden-area mesh, the lens warp and the changing render size run live on your GPU, and the hidden share is counted from a real draw. The milliseconds are modeled from the pixel count, because a browser on an unknown GPU cannot stand in for a 90 Hz headset. Shown at half speed.',
    tip: 'Click to set off a burst of smoke',
    hint: 'Smoke makes every pixel cost more. Switch to the lens view to see that the black corners never reach the eye. The yellow line is the render scale, and a pink bar is a frame that came too late.',
    params: [
      { k: 'view', label: 'Picture', type: 'select', options: ['What the game draws', 'What the lens shows'], v: 'What the game draws' },
      { k: 'mesh', label: 'Hidden-area mesh', type: 'bool', v: true },
      { k: 'adaptive', label: 'Adaptive quality', type: 'bool', v: true },
      { k: 'load', label: 'Full frame cost', min: 5, max: 14, step: 0.5, v: 9.5, unit: ' ms' },
    ],
    init(P) {
      const lane = () => ({ level: START, next: START, changed: -9, half: false, scale: 1, seen: 1, ms: new Float32Array(HISTORY), size: new Float32Array(HISTORY) });
      const S = { t: 0, frame: 0, budget: 0, burst: Infinity, smoke: 0, hidden: this._hidden ?? 0.16, lanes: [lane(), lane()] };
      // Start with a full graph and a controller that has settled.
      while (S.frame < 2 * HISTORY) tick(S, P);
      S.burst = S.frame + 40;
      return S;
    },
    update(S, dt, P, I) {
      S.t += dt;
      S.hidden = this._hidden ?? S.hidden;
      if (I.mouse.clicked) S.burst = S.frame;
      S.budget += dt * FRAMES_PER_SECOND;
      while (S.budget >= 1) { S.budget--; tick(S, P); }
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const r = GL.get();
      if (!r) return void U.text(ctx, 'WebGL is not available in this browser', W / 2, H / 2, C.bad, 12, 'center');
      const g = (this._g ||= clearing());
      this._hidden ??= countHidden(g, r);
      const yaw = 0.2 * Math.sin(S.t * 0.4), pitch = -0.1 + 0.04 * Math.sin(S.t * 0.27);
      g.eyes.forEach((camera, eye) => {
        const side = eye ? 0.032 : -0.032;
        camera.rotation.set(pitch, yaw, 0, 'YXZ');
        camera.position.set(side * Math.cos(yaw), 1.45, -side * Math.sin(yaw));
      });
      const age = (S.frame - S.burst) / 90;
      g.smoke.forEach((sprite, i) => {
        const a = i * 2.4, spread = 0.3 + Math.max(0, age) * 1.1;
        sprite.visible = S.smoke > 0;
        const size = 0.5 + Math.max(0, age) * 1.3 + U.hash(i, 7) * 0.5;
        const rise = 0.9 + Math.cos(a) * spread * 0.6 + Math.max(0, age) * 0.35;
        sprite.scale.setScalar(size);
        sprite.quaternion.copy(g.eyes[0].quaternion);
        sprite.position.set(0.3 + Math.sin(a) * spread * (0.5 + U.hash(i, 5)), Math.max(rise, size * 0.5), -2.3 - U.hash(i, 6) * 1.4);
        sprite.material.opacity = 0.62 * S.smoke;
      });
      const lens = P.view === 'What the lens shows', d = ctx.getTransform().a || 1;
      const name = P.mesh && P.adaptive ? 'Hidden-area mesh + adaptive quality' : P.mesh ? 'Hidden-area mesh' : P.adaptive ? 'Adaptive quality' : 'Both tricks off';
      const lanes = [{ label: 'Every pixel, fixed size' }, { label: name }].map((lane, i) => {
        const n = late(S.lanes[i]);
        const pixels = (REAL_PIXELS * S.lanes[i].scale ** 2 * S.lanes[i].seen) / 1e6;
        return { ...lane, good: n === 0, verdict: `${pixels.toFixed(2)} M pixels per eye  ·  ${n} of ${HISTORY} frames late` };
      });
      U.lanes(ctx, H, lanes, (c, w, h, i) => {
        const lane = S.lanes[i], top = 34;
        renderEyes(g, r, i, { scale: lane.scale, mesh: i === 1 && P.mesh, lens, d });
        c.drawImage(r.domElement, 12, top, EYE_W * 2, EYE_H);
        c.fillStyle = C.bg; c.fillRect(12 + EYE_W - 1, top, 2, EYE_H);
        graph(c, S, lane, i === 1 && P.adaptive, 320, top + 58, 308, EYE_H - 58);
      });
    },
  });
})();
