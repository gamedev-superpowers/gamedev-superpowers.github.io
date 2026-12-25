// What the level design demos share: the sets modelled in media/demo-art/levels.py, their vertex shader, and the passes
// that turn a scene into a picture (shadow, light, glow, film).
(() => {
  const { GL } = window.Demo;
  const { T } = GL;
  const from = document.currentScript?.src || '', at = (name) => new URL(`../assets/levels/${name}`, from || location.href).href;

  // ---------------------------------------------------------------- sets
  const sets = {};
  // Starts loading a set the first time. Returns its parts, { name: { geo, joint } }, once they are here.
  function load(name) {
    if (name in sets) return sets[name];
    sets[name] = null;
    const loading = Promise.all([fetch(at(`${name}.json`)).then((r) => r.json()), fetch(at(`${name}.bin`)).then((r) => r.arrayBuffer())]).then(([info, raw]) => {
      const n = info.vertices, place = new Int16Array(raw, 0, n * 4), turn = new Int8Array(raw, n * 8, n * 4), paint = new Uint8Array(raw, n * 12, n * 4), index = new Uint16Array(raw, n * 16, info.indices);
      const linear = Float32Array.from({ length: 256 }, (_, k) => (k / 255) ** 2.2), parts = {};
      for (const [part, g] of Object.entries(info.parts)) {
        const geo = new T.BufferGeometry();
        const give = (key, size, read) => {
          const data = new Float32Array(g.vertices * size);
          for (let i = 0; i < g.vertices; i++) for (let k = 0; k < size; k++) data[i * size + k] = read((g.first + i) * 4, k);
          geo.setAttribute(key, new T.BufferAttribute(data, size));
        };
        const unit = info.scale / 32767;
        give('position', 3, (i, k) => place[i + k] * unit * g.size); give('more', 1, (i) => place[i + 3] * unit);
        give('normal', 3, (i, k) => turn[i + k] / 127); give('light', 1, (i) => turn[i + 3] / 127);
        give('paint', 3, (i, k) => linear[paint[i + k]]); give('kind', 1, (i) => paint[i + 3]);
        geo.setIndex(new T.BufferAttribute(index.slice(g.start, g.start + g.count), 1));
        parts[part] = { geo, joint: g.joint };
      }
      sets[name] = parts;
    }).catch((error) => console.error('levels', name, error));
    window.Demo.art?.wait(`levels:${name}`, loading);
    return null;
  }
  // Gives a plain three.js shape the attributes that the parts of a set have.
  function dress(geo, color, kind = 0, more = () => 0) {
    const n = geo.attributes.position.count, tone = new T.Color(color), p = geo.attributes.position;
    const fill = (size, read) => new T.BufferAttribute(Float32Array.from({ length: n * size }, (_, i) => read(i)), size);
    geo.setAttribute('more', fill(1, (i) => more(p.getX(i), p.getY(i), p.getZ(i)))); geo.setAttribute('light', fill(1, () => 1)); geo.setAttribute('kind', fill(1, () => kind));
    geo.setAttribute('paint', fill(3, (i) => [tone.r, tone.g, tone.b][i % 3]));
    return geo;
  }

  // ---------------------------------------------------------------- shaders
  const NOISE = `
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float cloudy(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.3) * 0.15 + noise(p * 8.3 + 1.7) * 0.08; }`;
  // vAt is the place in the world, vOwn the place in the part, vTint the color given to the copy.
  const VERTEX = `
    attribute float more, light, kind; attribute vec3 paint;
    uniform float uTime, uWind;
    varying vec3 vAt, vOwn, vNormal, vPaint, vTint; varying float vLight, vKind;
    void main() {
      vec4 p = vec4(position, 1.0); vec3 n = normal; vTint = vec3(1.0);
      #ifdef WINGS
        p.y += more * sin(uTime * 5.0 + instanceMatrix[3].x) * 0.55 - more * more * 0.15;
      #endif
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #endif
      p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
      #ifndef WINGS
        p.xyz += more * uWind * vec3(sin(uTime * 1.9 + p.x * 0.7 + p.y * 1.6), 0.35 * sin(uTime * 2.7 + p.x * 1.3), 0.9 * sin(uTime * 2.3 + p.x * 2.1 + p.y * 2.2));
      #endif
      vAt = p.xyz; vOwn = position; vNormal = n; vPaint = paint; vLight = light; vKind = kind;
      gl_Position = projectionMatrix * viewMatrix * p;
    }`;
  // bump(): turns a height in metres into a bent normal, from how it changes between pixels.
  const BUMP = `
    vec3 bump(vec3 p, vec3 N, float h, float amount) {
      vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, N), b = cross(N, dx); float det = dot(dx, a);
      vec3 n = abs(det) * N - sign(det) * amount * (dFdx(h) * a + dFdy(h) * b); float l = dot(n, n); return l > 1e-24 ? n / sqrt(l) : N;
    }`;
  const SHADOW = `
    uniform highp sampler2D uShadow; uniform mat4 uShadowView; uniform float uShadowSize;
    float sunlit(vec3 p, vec3 N) {
      vec4 q = uShadowView * vec4(p + N * 0.05, 1.0); vec3 s = q.xyz / q.w * 0.5 + 0.5; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
      float sum = 0.0, turn = hash(gl_FragCoord.xy) * 6.2832; mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
      vec2 tap[6] = vec2[6](vec2(-0.9, -0.3), vec2(0.4, -0.8), vec2(0.9, 0.4), vec2(-0.3, 0.9), vec2(0.1, 0.1), vec2(-0.4, -0.1));
      for (int k = 0; k < 6; k++) sum += step(s.z - 0.0006, texture2D(uShadow, s.xy + spin * tap[k] * 1.7 / uShadowSize).r);
      return sum / 6.0;
    }`;
  const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const BLUR = `uniform sampler2D uColor; uniform vec2 uStep; uniform float uCut; varying vec2 vUv;
    void main() { vec3 c = vec3(0.0); float w[5] = float[5](0.227, 0.194, 0.121, 0.054, 0.016);
      for (int i = -4; i <= 4; i++) c += min(max(texture2D(uColor, vUv + uStep * float(i)).rgb - uCut, 0.0), 6.0) * w[i < 0 ? -i : i]; gl_FragColor = vec4(c, 1.0); }`;
  const FILM = `${NOISE} uniform sampler2D uColor, uGlow, uWide; uniform vec3 uFilm; uniform float uGray; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uColor, vUv).rgb + texture2D(uGlow, vUv).rgb * uFilm.x + texture2D(uWide, vUv).rgb * uFilm.x * 0.7;
      c = max(c, 0.0) * uFilm.y; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      c = mix(c, vec3(dot(c, vec3(0.30, 0.59, 0.11))), uGray); vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * uFilm.z; gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 200.0, 1.0); }`;

  // ---------------------------------------------------------------- passes
  // One set of targets for a demo. shoot() draws the scene at (x, y, w, h) of the 2D canvas, develop() into a target.
  // before() renders shadows, between() may work on the picture before the glow and returns the texture to go on with.
  function camera2D() { return Object.assign(new T.Scene(), { eye: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) }); }
  function studio({ widest = 1280, shadow = 2048, depth = false, samples = 4 } = {}) {
    const target = (depth, samples = 0) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: depth, samples });
    const main = target(true, samples), small = [target(false), target(false)], wide = [target(false), target(false)];
    const dark = shadow ? new T.WebGLRenderTarget(shadow, shadow, { depthBuffer: true, samples: 0 }) : null;
    if (dark) dark.depthTexture = new T.DepthTexture(shadow, shadow, T.UnsignedIntType);
    if (depth) main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    const flat = camera2D(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; flat.add(quad);
    const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const blur = pass(BLUR, { uColor: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } });
    const film = pass(FILM, { uColor: { value: null }, uGlow: { value: null }, uWide: { value: null }, uFilm: { value: new T.Vector3(0.5, 1, 0.5) }, uGray: { value: 0 } });
    const size = (t, w, h) => { if (t.width !== w || t.height !== h) t.setSize(w, h); };
    const draw = (r, material, to) => { quad.material = material; r.setRenderTarget(to); r.render(flat, flat.eye); };
    const soften = (r, source, pair, w, h, cut) => {
      pair.forEach((t) => size(t, w, h));
      blur.uniforms.uColor.value = source; blur.uniforms.uCut.value = cut; blur.uniforms.uStep.value.set(1 / w, 0); draw(r, blur, pair[0]);
      blur.uniforms.uColor.value = pair[0].texture; blur.uniforms.uCut.value = 0; blur.uniforms.uStep.value.set(0, 1 / h); draw(r, blur, pair[1]);
    };
    function develop(r, scene, camera, pw, ph, to, { before, between, cut = 1, glow = 0.5, light = 1, edge = 0.5, gray = 0 } = {}) {
      const auto = r.autoClear; r.autoClear = true;
      size(main, pw, ph);
      before?.(r, dark);
      r.setRenderTarget(main); r.render(scene, camera);
      const picture = between?.(r, main, pw, ph) || main.texture, u = film.uniforms;
      soften(r, picture, small, Math.ceil(pw / 4), Math.ceil(ph / 4), cut);
      soften(r, small[1].texture, wide, Math.ceil(pw / 14), Math.ceil(ph / 14), 0);
      u.uColor.value = picture; u.uGlow.value = small[1].texture; u.uWide.value = wide[1].texture; u.uFilm.value.set(glow, light, edge); u.uGray.value = gray;
      if (!to) r.setSize(pw, ph, false);
      draw(r, film, to); r.autoClear = auto;
    }
    // A computer that cannot keep up gets a smaller picture, in steps.
    let fine = 1, last = 0, pace = 16, slow = 0;
    function watch() {
      const now = performance.now(), gap = now - last; last = now; if (gap > 90) return;
      pace += (gap - pace) * 0.06; slow = pace > 21 ? slow + 1 : 0;
      if (slow > 40 && fine > 0.45) { fine *= 0.82; slow = 0; pace = 16; }
    }
    const pixels = (ctx, w, h) => { const scale = Math.min(ctx.getTransform().a || 1, widest / w) * fine; return [Math.round(w * scale), Math.round(h * scale)]; };
    function shoot(ctx, scene, camera, x, y, w, h, options) {
      const r = GL.get(); if (!r) return;
      watch();
      develop(r, scene, camera, ...pixels(ctx, w, h), null, options); ctx.drawImage(r.domElement, x, y, w, h);
    }
    return { shoot, develop, pixels, draw, pass, target, size, shadow: dark, shadowSize: shadow };
  }

  // The copy of three.js on this site leaves out the names of these blend modes.
  const OVER = { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 205 }; // color already times alpha; alpha 0 adds light
  const soft = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
  const near = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // A rounded label on the picture: a dot in its color, then the text.
  function pill(ctx, label, x, y, color, { align = 'left', dot = true, size = 12.5 } = {}) {
    const { U } = window.Demo;
    ctx.font = U.font(size, 600);
    const w = ctx.measureText(label).width + (dot ? 34 : 20), h = size + 12, left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    ctx.beginPath(); ctx.roundRect(left, y, w, h, h / 2); ctx.fillStyle = '#101112d9'; ctx.fill();
    if (dot) U.circle(ctx, left + 13, y + h / 2, 3.6, color);
    ctx.fillStyle = dot ? U.C.ink : color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, left + (dot ? 23 : 10), y + h / 2 + 1); ctx.textBaseline = 'alphabetic';
    return w;
  }

  window.Demo.Levels = { load, dress, studio, NOISE, VERTEX, BUMP, SHADOW, FULL, OVER, soft, near, pill };
})();
