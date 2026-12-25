// More than one cue. Beetles walk to a cake on a picnic blanket. Red ones eat it, green ones are friends, and a wasp
// can only be heard. Change whose eyes you look through and the color is gone: the two shells were picked so that they
// come out the same in the simulation of deuteranopia. Lightness, shape and pattern bring the difference back.
(() => {
  const { U, GL, define } = window.Demo, T = window.THREE;
  const { C, clamp, lerp } = U;
  const W = U.W, H = 540, PICTURE = 452, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  // ---------------------------------------------------------------- eyes
  // Machado, Oliveira and Fernandes 2009, severity 1.0, for linear RGB. The last one is luminance only.
  const EYES = [
    { name: 'All colors', long: 'full color vision', m: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
    { name: 'Deutan', long: 'deuteranopia, no green cones', m: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881] },
    { name: 'Protan', long: 'protanopia, no red cones', m: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] },
    { name: 'Tritan', long: 'tritanopia, no blue cones', m: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900] },
    { name: 'Gray', long: 'grayscale, no color at all', m: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] },
  ];
  const RED = [0.62, 0.03, 0.04], GREEN = [0.03, 0.28, 0.03]; // linear. Both become (0.24, 0.20, 0.04) through the second matrix
  const DARKER = 0.16, LIGHTER = 1.9;
  const seen = (rgb, eyes) => [0, 3, 6].map((r) => clamp(rgb[0] * EYES[eyes].m[r] + rgb[1] * EYES[eyes].m[r + 1] + rgb[2] * EYES[eyes].m[r + 2], 0, 1));
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast between the two shells and how far apart their colors are, as this pair of eyes gets them.
  function apart(eyes, light) {
    const a = seen(RED.map((v) => v * (light ? DARKER : 1)), eyes), b = seen(GREEN.map((v) => v * (light ? LIGHTER : 1)), eyes), la = lum(a), lb = lum(b);
    return { ratio: (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05), hue: Math.hypot(...[0, 1, 2].map((k) => a[k] ** 0.4545 - b[k] ** 0.4545)) };
  }

  // ---------------------------------------------------------------- shaders
  const LIGHT = `
    uniform float uTime; uniform vec4 uCake;
    const vec3 SUN = normalize(vec3(-0.55, 1.0, -0.42));
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }
    // sun through leaves
    float leaves(vec3 p) { vec2 q = p.xz + SUN.xz / SUN.y * -p.y; q += vec2(sin(uTime * 0.5), cos(uTime * 0.37)) * 0.12; float n = fbm(q * 0.42 + 3.0) + 0.16 * noise(q * 2.2 + sin(uTime * 0.7) * 0.2); return smoothstep(0.42, 0.60, n + 0.10); }
    // the cake is a cylinder, so its shadow can be worked out
    float cakeShade(vec3 p) { if (uCake.w < 0.01) return 1.0; float s = 1.0; for (int k = 0; k < 9; k++) { float h = (float(k) + 0.5) / 9.0 * uCake.z; if (h < p.y + 0.02) continue; vec2 q = p.xz + SUN.xz / SUN.y * (h - p.y); s = min(s, smoothstep(-0.16, 0.10, length(q) - uCake.x)); } return s; }
    vec3 lit(vec3 albedo, vec3 n, vec3 p, float sun) { float d = max(dot(n, SUN), 0.0); return albedo * (d * sun * 2.15 * vec3(1.0, 0.90, 0.72) + mix(vec3(0.36, 0.37, 0.30), vec3(0.42, 0.52, 0.68), n.y * 0.5 + 0.5) * 0.80); }`;
  const GROUND_VERT = 'varying vec3 vPos; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
  const GROUND_FRAG = LIGHT + `
    uniform vec3 uProps[4]; varying vec3 vPos;
    float fold(vec2 p) { return 0.55 * sin(p.x * 0.55 + sin(p.y * 0.6) * 1.3) + 0.5 * fbm(p * 0.7) + 0.16 * fbm(p * 1.9); }
    void main() {
      vec2 p = vPos.xz; float edge = max(abs(p.x) - 8.3, abs(p.y + 0.2) - 6.0) + 0.10 * sin(p.x * 3.0) * 0.4; vec3 col, n = vec3(0, 1, 0);
      float e = 0.06; float f = fold(p); n = normalize(vec3((f - fold(p + vec2(e, 0))) / e * 0.20, 1.0, (f - fold(p + vec2(0, e))) / e * 0.20));
      float a = step(0.5, fract(p.x / 1.5)), b = step(0.5, fract(p.y / 1.5)), aa = fwidth(p.x) / 1.5;
      a = smoothstep(0.5 - aa, 0.5 + aa, fract(p.x / 1.5)) * (1.0 - smoothstep(1.0 - aa, 1.0, fract(p.x / 1.5))); b = smoothstep(0.5 - aa, 0.5 + aa, fract(p.y / 1.5)) * (1.0 - smoothstep(1.0 - aa, 1.0, fract(p.y / 1.5)));
      vec3 cream = vec3(0.56, 0.49, 0.37), blue = vec3(0.045, 0.12, 0.27); col = mix(cream, blue, (a + b) * 0.5 * 0.92);
      vec2 w = p * 26.0; float seenThread = 1.0 - smoothstep(0.25, 0.7, fwidth(w.x)); float over = step(0.5, fract((floor(w.x) + floor(w.y)) * 0.5)); float thread = over > 0.0 ? sin(fract(w.x) * 3.1416) : sin(fract(w.y) * 3.1416); col *= 1.0 + (thread - 0.62) * 0.40 * seenThread; col *= 0.93 + 0.14 * fbm(p * 3.0);
      float hem = smoothstep(-0.34, -0.30, edge) - smoothstep(-0.24, -0.20, edge); col = mix(col, vec3(0.60, 0.53, 0.40), hem * 0.7);
      float grass = smoothstep(-0.02, 0.05, edge); vec2 g = p * vec2(9.0, 3.2); vec3 lawn = mix(vec3(0.045, 0.10, 0.035), vec3(0.15, 0.24, 0.07), fbm(g) * 0.8 + 0.4 * noise(p * 22.0) - 0.1); lawn *= 0.45 + 0.55 * smoothstep(0.0, 0.7, edge); col = mix(col, lawn, grass);
      float sun = mix(0.26, 1.0, leaves(vPos)) * cakeShade(vPos); for (int k = 0; k < 4; k++) { float q = length(p - uProps[k].xy - vec2(0.16, 0.12)) - uProps[k].z; sun *= smoothstep(-0.1, 0.35, q); } float plate = smoothstep(1.2, 0.0, length(p) - uCake.x - 0.35); col = lit(col, n, vPos, sun) * (1.0 - 0.34 * plate * step(0.01, uCake.w));
      gl_FragColor = vec4(col, 1.0);
    }`;
  const THING_VERT = 'attribute vec3 tint; varying vec3 vPos, vNormal2, vTint, vLocal; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; vLocal = position; vTint = tint; vNormal2 = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }';
  const THING_FRAG = LIGHT + `
    uniform float uGloss; varying vec3 vPos, vNormal2, vTint, vLocal;
    void main() {
      vec3 n = normalize(vNormal2), v = normalize(cameraPosition - vPos), col = vTint; float sun = mix(0.35, 1.0, leaves(vPos));
      if (uGloss < 0.0) { float crumb = noise(vLocal.xz * 24.0 + vLocal.y * 31.0) * 0.6 + noise(vLocal.xy * 40.0 + vLocal.z * 17.0) * 0.4; if (col.r > col.b * 1.9) col *= 0.72 + 0.5 * crumb; }
      float gloss = abs(uGloss); vec3 h = normalize(SUN + v); float s = pow(max(dot(n, h), 0.0), 60.0) * gloss * sun * 2.0, rim = pow(1.0 - max(dot(n, v), 0.0), 4.0) * gloss * 0.35;
      gl_FragColor = vec4(lit(col, n, vPos, sun) + s + rim * vec3(0.8, 0.9, 1.0), 1.0);
    }`;
  // One mesh for every insect. part: 0 body, 1 leg, 2 horn, 3 wing, 4 shell half, 5 eye. Legs, horns, wings and shells turn around their own hinge.
  const BUG_VERT = `
    attribute vec4 part, iPlace, iState; attribute vec3 hinge, iFlip; uniform float uTime, uShape; varying vec3 vPos, vNormal2, vLocal; varying float vPart, vKind, vGlow;
    vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
    vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
    vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
    void main() {
      vec3 p = position, n = normal; float kind = iState.x, walk = iState.y, open = iState.z, wasp = step(1.5, kind), side = part.z;
      if (part.x > 0.5 && part.x < 1.5) { float swing = sin(walk + part.y) * 0.42 * (1.0 - open); p = hinge + turnY(p - hinge, swing); p.y += max(cos(walk + part.y), 0.0) * 0.10 * smoothstep(0.1, 0.5, length(position - hinge)) * (1.0 - open); n = turnY(n, swing); }
      if (part.x > 1.5 && part.x < 2.5) p = hinge + (p - hinge) * (kind > 0.5 && kind < 1.5 ? uShape : 0.0);
      if (part.x > 2.5 && part.x < 3.5) { float beat = sin(uTime * 62.0 + iPlace.x) * 0.75; p = hinge + turnZ(turnY(p - hinge, side * -0.2), side * beat) * open; n = vec3(0, 1, 0); }
      if (part.x > 3.5 && part.x < 4.5) { float a = open * (1.0 - wasp); p = hinge + turnZ(turnY(p - hinge, side * a * 1.0), side * a * 0.7); n = turnY(n, side * a); }
      if (wasp > 0.5) { p.x *= part.x < 0.5 || part.x > 3.5 ? 0.62 : 1.0; if (p.z < -0.05 && part.x > 3.5) p.z *= 1.35; }
      vLocal = position; vPart = part.x; vKind = kind; vGlow = iFlip.z;
      p = turnX(p, iFlip.x); n = turnX(n, iFlip.x); p = turnZ(p, iFlip.y); n = turnZ(n, iFlip.y); p = turnY(p * iState.w, iPlace.w); n = turnY(n, iPlace.w);
      vPos = p + iPlace.xyz; vNormal2 = n; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
    }`;
  const BUG_FRAG = LIGHT + `
    uniform float uLight, uPattern; uniform vec3 uRed, uGreen; varying vec3 vPos, vNormal2, vLocal; varying float vPart, vKind, vGlow;
    void main() {
      vec3 n = normalize(vNormal2), v = normalize(cameraPosition - vPos); if (!gl_FrontFacing) n = -n; float pest = step(0.5, vKind) * step(vKind, 1.5), wasp = step(1.5, vKind);
      if (vPart > 2.5 && vPart < 3.5) { gl_FragColor = vec4(vec3(0.75, 0.85, 0.95) * 0.9, 0.34); return; }
      vec3 shell = mix(uGreen, uRed, pest) * mix(1.0, mix(${LIGHTER.toFixed(2)}, ${DARKER.toFixed(2)}, pest), uLight), col = vec3(0.022, 0.024, 0.032); float glossy = 0.55;
      bool hard = (vPart > 3.5 && vPart < 4.5) || (vPart < 0.5 && vLocal.z > 0.28 && vLocal.z < 0.70);
      if (hard) {
        col = shell; glossy = 1.0; float ribs = sin(vLocal.x * 62.0); if (vPart > 3.5) col *= 0.93 + 0.07 * ribs;
        float band = smoothstep(-0.10, 0.10, sin(vLocal.z * 15.0 + 0.6)); col = mix(col, vec3(0.80, 0.76, 0.62), band * uPattern * pest * step(3.5, vPart));
        if (wasp > 0.5) col = mix(vec3(0.75, 0.42, 0.02), vec3(0.02), smoothstep(-0.15, 0.15, sin(vLocal.z * 13.0)));
        col *= smoothstep(0.0, 0.035, abs(vLocal.x)) * 0.75 + 0.25;
      }
      if (vPart > 4.5) { col = vec3(0.01); glossy = 1.6; }
      float sun = mix(0.35, 1.0, leaves(vPos)) * cakeShade(vPos); vec3 h = normalize(SUN + v); float nh = max(dot(n, h), 0.0), fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0); vec3 r = reflect(-v, n);
      float sky = smoothstep(0.1, 0.9, r.y) * (0.45 + 0.55 * smoothstep(0.35, 0.65, noise(r.xz * 3.5 + 2.0)));
      vec3 c = lit(col, n, vPos, sun); c += (pow(nh, 260.0) * 7.0 + pow(nh, 26.0) * 0.30) * glossy * sun; c += (0.05 + fresnel * 0.8) * sky * vec3(0.62, 0.78, 1.0) * glossy; c += vGlow * vec3(0.7);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const SHADOW_VERT = 'attribute vec4 iPlace, iState; varying vec2 vUv2; varying float vHigh; void main() { vUv2 = position.xz; vHigh = iPlace.y; float c = cos(iPlace.w), s = sin(iPlace.w); vec3 p = position * vec3(0.72, 0.0, 0.92) * iState.w * (1.0 + iPlace.y * 0.16); p = vec3(c * p.x + s * p.z, 0.0, -s * p.x + c * p.z); p += vec3(iPlace.x + 0.55 * (iPlace.y + 0.18), 0.012, iPlace.z + 0.42 * (iPlace.y + 0.18)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }';
  const SHADOW_FRAG = 'varying vec2 vUv2; varying float vHigh; void main() { float d = length(vUv2); gl_FragColor = vec4(0.02, 0.03, 0.07, smoothstep(1.0, 0.35, d) * 0.62 / (1.0 + vHigh * 0.5)); }';
  // The last pass changes the eyes, after the picture has become screen colors. The change spreads from the button.
  const EYE_VERT = 'varying vec2 vUv2; void main() { vUv2 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const EYE_FRAG = `
    uniform sampler2D uPicture; uniform mat3 uFrom, uTo; uniform vec3 uSpread; uniform vec2 uPixel; varying vec2 vUv2;
    vec3 film(vec3 x) { x *= 0.82; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec2 q = (vUv2 - 0.5) * vec2(${(W / PICTURE).toFixed(4)}, 1.0); float off = smoothstep(0.42, 0.85, length(q)); vec3 c = texture2D(uPicture, vUv2).rgb;
      if (off > 0.01) { vec3 sum = c; for (int k = 0; k < 8; k++) { float a = float(k) * 0.7854; sum += texture2D(uPicture, vUv2 + vec2(cos(a), sin(a)) * uPixel * off * 1.5).rgb; } c = sum / 9.0; }
      c = film(c * (1.0 - 0.38 * off)); float d = length((vUv2 - uSpread.xy) * vec2(${(W / PICTURE).toFixed(4)}, 1.0)) - uSpread.z; float s = smoothstep(0.006, -0.006, d);
      c = clamp(mix(uFrom * c, uTo * c, s), 0.0, 1.0); c = mix(c, vec3(1.0), exp(-d * d * 9000.0) * 0.8 * step(uSpread.z, 1.9)); c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(c, 1.0);
    }`;

  // ---------------------------------------------------------------- models
  // Collects simple solids into one mesh with a color per vertex.
  class Solid {
    d = { position: [], normal: [], tint: [], part: [], hinge: [] };
    add(g, tint, at, size = [1, 1, 1], { turn = [0, 0, 0], part = [0, 0, 0, 0], hinge = [0, 0, 0], bend } = {}) {
      const m = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(...size)), nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3(), n = g.index?.count ?? g.attributes.position.count;
      for (let i = 0; i < n; i++) { const k = g.index ? g.index.getX(i) : i; v.fromBufferAttribute(g.attributes.position, k).applyMatrix4(m); if (bend) bend(v); this.d.position.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, k).applyNormalMatrix(nm).normalize(); this.d.normal.push(v.x, v.y, v.z); this.d.tint.push(...tint); this.d.part.push(...part); this.d.hinge.push(...hinge); }
      return this;
    }
    bone(g, tint, a, b, r0, options) { const A = new T.Vector3(...a), B = new T.Vector3(...b), way = B.clone().sub(A), long = way.length(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize())), mid = A.add(B).multiplyScalar(0.5); return this.add(g, tint, [mid.x, mid.y, mid.z], [r0, long, r0], { ...options, turn: [e.x, e.y, e.z] }); }
    quad(a, b, c, d, n, tint) { for (const p of [a, b, c, a, c, d]) { this.d.position.push(...p); this.d.normal.push(...n); this.d.tint.push(...tint); this.d.part.push(0, 0, 0, 0); this.d.hinge.push(0, 0, 0); } return this; }
    into(g) { for (const [k, size] of [['position', 3], ['normal', 3], ['tint', 3], ['part', 4], ['hinge', 3]]) g.setAttribute(k, new T.Float32BufferAttribute(this.d[k], size)); return g; }
  }
  function beetle() {
    const s = new Solid(), orb = new T.SphereGeometry(1, 20, 14), rod = new T.CylinderGeometry(0.7, 1, 1, 6), dark = [0, 0, 0];
    for (const side of [-1, 1]) {
      const half = new T.SphereGeometry(1, 16, 16, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, Math.PI * 0.56); s.add(half, dark, [0, 0.16, -0.32], [0.50, 0.36, 0.68], { part: [4, 0, side, 0], hinge: [side * 0.06, 0.34, 0.26] });
      s.add(orb, dark, [side * 0.17, 0.26, 0.86], [0.075, 0.075, 0.075], { part: [5, 0, side, 0] });
      const wing = new T.CircleGeometry(1, 18); s.add(wing, dark, [side * 0.72, 0.40, -0.36], [0.70, 0.30, 1], { turn: [-Math.PI / 2, 0, side * 0.45], part: [3, 0, side, 0], hinge: [side * 0.08, 0.38, 0.1] });
      [[0.34, 0.42, 0.62, 0.0], [0.05, 0.46, 0.02, 2.1], [-0.30, 0.42, -0.72, 4.2]].forEach(([z, x, to, phase]) => { const hinge = [side * x * 0.7, 0.16, z], part = [1, phase + (side > 0 ? Math.PI : 0), side, 0], knee = [side * (x + 0.24), 0.30, lerp(z, to, 0.5)], foot = [side * (x + 0.46), 0.0, to]; s.bone(rod, dark, hinge, knee, 0.045, { part, hinge }).bone(rod, dark, knee, foot, 0.032, { part, hinge }).add(orb, dark, knee, [0.045, 0.045, 0.045], { part, hinge }); });
      s.bone(rod, dark, [side * 0.10, 0.22, 0.90], [side * 0.34, 0.30, 1.20], 0.018, {}).add(orb, dark, [side * 0.35, 0.30, 1.22], [0.045, 0.045, 0.045]);
      // stag horns
      const horn = { part: [2, 0, side, 0], hinge: [side * 0.12, 0.22, 0.88] }; s.bone(rod, dark, [side * 0.12, 0.22, 0.86], [side * 0.46, 0.27, 1.26], 0.085, horn).bone(rod, dark, [side * 0.46, 0.27, 1.24], [side * 0.40, 0.30, 1.74], 0.066, horn).bone(rod, dark, [side * 0.40, 0.30, 1.72], [side * 0.14, 0.31, 1.94], 0.048, horn).bone(rod, dark, [side * 0.45, 0.28, 1.42], [side * 0.20, 0.29, 1.50], 0.045, horn).add(orb, dark, [side * 0.46, 0.27, 1.25], [0.085, 0.085, 0.085], horn);
    }
    s.add(orb, dark, [0, 0.12, -0.28], [0.44, 0.17, 0.62]).add(orb, dark, [0, 0.20, 0.44], [0.40, 0.24, 0.27]).add(orb, dark, [0, 0.19, 0.80], [0.23, 0.16, 0.19]); return s;
  }
  const SLICES = 8, CAKE = { r: 1.55, h: 1.22, y: 0.12 };
  function slice(k) {
    const s = new Solid(), a0 = k / SLICES * TAU + 0.012, a1 = (k + 1) / SLICES * TAU - 0.012, n = 12, { r, h, y } = CAKE, cream = [0.70, 0.60, 0.44], sponge = [0.78, 0.46, 0.16], jam = [0.10, 0.03, 0.20], cocoa = [0.085, 0.032, 0.016];
    const at = (a, d, v) => [Math.cos(a) * d, v, Math.sin(a) * d];
    for (let i = 0; i < n; i++) { const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n), m = (p + q) / 2, out = [Math.cos(m), 0, Math.sin(m)]; s.quad(at(p, 0.02, y + h), at(q, 0.02, y + h), at(q, r - 0.07, y + h), at(p, r - 0.07, y + h), [0, 1, 0], cocoa).quad(at(p, r - 0.07, y + h), at(q, r - 0.07, y + h), at(q, r, y + h - 0.08), at(p, r, y + h - 0.08), [out[0] * 0.7, 0.7, out[2] * 0.7], cocoa).quad(at(p, r, y + h - 0.08), at(q, r, y + h - 0.08), at(q, r, y), at(p, r, y), out, cream); }
    const layers = [[0, 0.30, sponge], [0.30, 0.36, cream], [0.36, 0.41, jam], [0.41, 0.70, sponge], [0.70, 0.76, cream], [0.76, 0.81, jam], [0.81, 1.08, sponge], [1.08, h, cocoa]];
    for (const [a, side] of [[a0, -1], [a1, 1]]) for (const [lo, hi, dye] of layers) s.quad(at(a, 0.02, y + lo), at(a, r - 0.05, y + lo), at(a, r - 0.05, y + hi), at(a, 0.02, y + hi), [-Math.sin(a) * side, 0, Math.cos(a) * side], dye);
    for (let i = 0; i < 3; i++) { const a = lerp(a0, a1, (i + 0.5) / 3), long = 0.16 + U.hash(k, i, 4) * 0.34; s.add(new T.SphereGeometry(1, 12, 10), cocoa, at(a, r - 0.02, y + h - long * 0.6), [0.10, long, 0.10]); }
    const orb = new T.SphereGeometry(1, 14, 10), mid = (a0 + a1) / 2, bite = at(mid, r * 0.70, y + h); for (let j = 0; j < 4; j++) s.add(orb, [0.74, 0.66, 0.52], [bite[0], bite[1] + 0.03 + j * 0.065, bite[2]], [0.27 - j * 0.06, 0.075, 0.27 - j * 0.06]); s.add(orb, [0.05, 0.07, 0.26], [bite[0], bite[1] + 0.33, bite[2]], [0.15, 0.14, 0.15]);
    for (let i = 0; i < 5; i++) { const a = lerp(a0, a1, (i + 0.5) / 5); s.add(orb, [0.74, 0.66, 0.52], at(a, r + 0.015, y + 0.09), [0.115, 0.10, 0.115]); }
    return s.into(new T.BufferGeometry());
  }

  // x, z, radius of what else is on the blanket
  const PROPS = [[-5.5, -3.7, 1.15], [5.9, 3.5, 0.95], [-6.3, 3.9, 0.5], [6.6, -3.9, 0.5]];
  let stage = null; const MOST = 40;
  function open() {
    if (stage) return stage; if (!T || !GL.ok()) return null;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(33, W / PICTURE, 1, 60); camera.position.set(0, 14.2, 9.4); camera.lookAt(0, 0, 0.1); camera.updateMatrixWorld();
    const shared = { uTime: { value: 0 }, uCake: { value: null } }; shared.uCake.value = { x: CAKE.r, y: 0, z: CAKE.h + CAKE.y, w: 1 };
    const put = (g, m) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh; }, shader = (vertexShader, fragmentShader, more = {}, extra = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...more }, ...extra });
    const ground = new T.PlaneGeometry(40, 34); ground.rotateX(-Math.PI / 2); put(ground, shader(GROUND_VERT, GROUND_FRAG, { uProps: { value: PROPS.map((v) => new T.Vector3(...v)) } })).renderOrder = -2;
    // grass over the hem of the blanket
    const lawn = new Solid(), blade = new T.ConeGeometry(1, 1, 3), random = U.rng(5); for (let k = 0; k < 1100; k++) { const onX = random() < 0.42, side = random() < 0.5 ? -1 : 1, far = 0.05 + random() ** 1.5 * 2.6, x = onX ? side * (8.35 + far) : (random() - 0.5) * 22, z = onX ? (random() - 0.5) * 15 : side * (6.05 + far) - 0.2, tall = 0.4 + random() * 0.55, g = 0.6 + random() * 0.7; lawn.add(blade, [0.10 * g + random() * 0.05, 0.19 * g, 0.05 * g], [x, tall / 2, z], [0.045, tall, 0.045], { turn: [(random() - 0.5) * 0.9, random() * 6, (random() - 0.5) * 0.9] }); }
    put(lawn.into(new T.BufferGeometry()), shader(THING_VERT, THING_FRAG, { uGloss: { value: 0.1 } }));
    const plate = new Solid().add(new T.CylinderGeometry(1, 0.8, 1, 56), [0.72, 0.76, 0.80], [0, 0.05, 0], [2.05, 0.10, 2.05]).add(new T.TorusGeometry(2.02, 0.05, 8, 56), [0.18, 0.32, 0.55], [0, 0.10, 0], [1, 1, 1], { turn: [Math.PI / 2, 0, 0] }); put(plate.into(new T.BufferGeometry()), shader(THING_VERT, THING_FRAG, { uGloss: { value: 0.7 } }));
    // a cup of tea, a jar of jam, two daisies
    const extras = new Solid(), tube = new T.CylinderGeometry(1, 1, 1, 36), cone = new T.CylinderGeometry(1, 0.72, 1, 36), orb = new T.SphereGeometry(1, 18, 12), ringed = new T.TorusGeometry(1, 0.09, 8, 40), china = [0.66, 0.70, 0.74], navy = [0.05, 0.12, 0.30]; { const [x, z] = PROPS[0];
      extras.add(cone, china, [x, 0.05, z], [1.15, 0.09, 1.15]).add(ringed, navy, [x, 0.10, z], [1.12, 1.12, 0.5], { turn: [Math.PI / 2, 0, 0] }).add(cone, china, [x, 0.48, z], [0.74, 0.80, 0.74]).add(tube, [0.17, 0.055, 0.012], [x, 0.875, z], [0.67, 0.02, 0.67]).add(ringed, china, [x, 0.89, z], [0.70, 0.70, 0.6], { turn: [Math.PI / 2, 0, 0] }).add(new T.TorusGeometry(0.28, 0.065, 8, 20), china, [x + 0.86, 0.5, z + 0.1], [1, 1, 1], { turn: [0, -0.1, 0] }).add(orb, china, [x + 0.15, 0.12, z + 0.94], [0.09, 0.05, 0.24]).bone(tube, china, [x + 0.1, 0.12, z + 0.9], [x - 0.75, 0.14, z + 1.02], 0.035);
      const [jx, jz] = PROPS[1]; extras.add(tube, [0.10, 0.03, 0.20], [jx, 0.5, jz], [0.72, 1.0, 0.72]).add(tube, [0.60, 0.53, 0.40], [jx, 0.5, jz], [0.735, 0.42, 0.735]).add(tube, [0.05, 0.12, 0.30], [jx, 1.08, jz], [0.76, 0.2, 0.76]); for (let k = 0; k < 9; k++) extras.add(tube, [0.60, 0.53, 0.40], [jx - 0.6 + k * 0.15, 1.186, jz], [0.028, 0.01, Math.sqrt(Math.max(0.02, 0.54 - (k * 0.15 - 0.6) ** 2))]);
      for (const [dx, dz] of PROPS.slice(2)) { for (let k = 0; k < 13; k++) { const a = k / 13 * TAU; extras.add(orb, [0.72, 0.72, 0.68], [dx + Math.cos(a) * 0.34, 0.10 + (k % 2) * 0.03, dz + Math.sin(a) * 0.34], [0.25, 0.03, 0.085], { turn: [0, -a, 0.12] }); } extras.add(orb, [0.62, 0.34, 0.02], [dx, 0.14, dz], [0.16, 0.10, 0.16]).bone(tube, [0.06, 0.15, 0.03], [dx, 0.05, dz], [dx + 0.6, 0.04, dz + 1.1], 0.03); }
    } put(extras.into(new T.BufferGeometry()), shader(THING_VERT, THING_FRAG, { uGloss: { value: 0.8 } }));
    const soft = shader(THING_VERT, THING_FRAG, { uGloss: { value: -0.6 } }, { side: T.DoubleSide }), slices = Array.from({ length: SLICES }, (_, k) => put(slice(k), soft));
    // insects
    const looks = { uLight: { value: 0 }, uShape: { value: 0 }, uPattern: { value: 0 }, uRed: { value: new T.Vector3(...RED) }, uGreen: { value: new T.Vector3(...GREEN) } };
    const each = (g, name, size) => { const a = new T.BufferAttribute(new Float32Array(MOST * size), size); a.isInstancedBufferAttribute = true; a.meshPerAttribute = 1; g.setAttribute(name, a); return a; };
    const bug = beetle().into(new T.InstancedBufferGeometry()), place = each(bug, 'iPlace', 4), state = each(bug, 'iState', 4), flip = each(bug, 'iFlip', 3), blob = new T.InstancedBufferGeometry(), disk = new T.CircleGeometry(1, 20); disk.rotateX(-Math.PI / 2); blob.setIndex(disk.index); blob.setAttribute('position', disk.attributes.position); blob.setAttribute('iPlace', place); blob.setAttribute('iState', state);
    put(blob, shader(SHADOW_VERT, SHADOW_FRAG, {}, { transparent: true, depthWrite: false })).renderOrder = -1; put(bug, shader(BUG_VERT, BUG_FRAG, looks, { transparent: true, side: T.DoubleSide })).renderOrder = 2;
    const target = new T.WebGLRenderTarget(W, PICTURE, { samples: 4, type: T.HalfFloatType }), last = new T.Scene(), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), eyes = { uPicture: { value: target.texture }, uFrom: { value: new T.Matrix3() }, uTo: { value: new T.Matrix3() }, uSpread: { value: new T.Vector3() }, uPixel: { value: new T.Vector2() } };
    const screen = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: EYE_VERT, fragmentShader: EYE_FRAG, uniforms: eyes, depthTest: false })); screen.frustumCulled = false; last.add(screen);
    return (stage = { scene, camera, shared, looks, slices, bug, blob, place, state, flip, target, last, flat, eyes, sharp: 2, slow: 0, at: 0, v: new T.Vector3() });
  }

  function render(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, PICTURE / 2, C.bad, 14, 'center'); return; }
    const r = GL.get(), now = performance.now(), gap = now - s.at; s.at = now; if (gap < 200) s.slow = toward(s.slow, gap > 21 ? 1 : 0, 1, 0.02); if (s.slow > 0.75 && s.sharp > 0.9) { s.sharp *= 0.8; s.slow = 0; } // a slow computer gets a softer picture instead of a slower one
    s.shared.uTime.value = S.t; const left = S.cake.filter((v) => v > 0).length; s.shared.uCake.value.w = left ? 1 : 0;
    s.slices.forEach((mesh, k) => { const v = S.cake[k], mid = (k + 0.5) / SLICES * TAU, wob = S.wobble * 0.03 * Math.sin(S.t * 30 + k); mesh.visible = v > 0.01; const u = ease(v), up = (1 - u) * 1.4; mesh.scale.setScalar(Math.max(u, 0.01)); mesh.position.set(Math.cos(mid) * (1 - u) * 1.9, up + wob, Math.sin(mid) * (1 - u) * 1.9); });
    s.looks.uLight.value = S.show.light; s.looks.uShape.value = S.show.shape; s.looks.uPattern.value = S.show.pattern;
    let n = 0; for (const b of S.bugs) { if (n >= MOST) break; s.place.setXYZW(n, b.x, b.y, b.z, b.face); s.state.setXYZW(n, b.kind, b.walk, b.open, b.size); s.flip.setXYZ(n, b.tumble, b.roll, b.glow); n++; } s.bug.instanceCount = s.blob.instanceCount = n; for (const a of [s.place, s.state, s.flip]) a.needsUpdate = true;
    const d = Math.min(ctx.getTransform().a || 1, s.sharp), w = Math.round(W * d), h = Math.round(PICTURE * d); if (s.target.width !== w || s.target.height !== h) s.target.setSize(w, h);
    const tone = r.toneMapping; r.toneMapping = T.NoToneMapping ?? 0; r.setRenderTarget(s.target); r.clear(); r.render(s.scene, s.camera); r.setRenderTarget(null);
    s.eyes.uFrom.value.set(...EYES[S.from].m); s.eyes.uTo.value.set(...EYES[S.eyes].m); s.eyes.uSpread.value.set(0.1, 0, S.spread); s.eyes.uPixel.value.set(1 / w * d, 1 / h * d); r.setSize(w, h, false); r.setViewport(0, 0, w, h); r.render(s.last, s.flat); r.toneMapping = tone; ctx.drawImage(r.domElement, 0, 0, W, PICTURE);
  }
  // The same camera, worked out by hand, so that taps and marks do not need WebGL.
  const CAM = (() => { const p = [0, 14.2, 9.4], f = [0, -14.2, 0.1 - 9.4], l = Math.hypot(...f), z = f.map((v) => v / l), up = [0, -z[2], z[1]].map((v) => -v); if (up[1] < 0) up.forEach((v, k) => (up[k] = -v)); return { p, z, up, k: PICTURE / 2 / Math.tan(33 * Math.PI / 360) }; })();
  function onScreen(x, y, z) { const q = [x - CAM.p[0], y - CAM.p[1], z - CAM.p[2]], deep = q[1] * CAM.z[1] + q[2] * CAM.z[2]; return { x: W / 2 + q[0] / deep * CAM.k, y: PICTURE / 2 - (q[1] * CAM.up[1] + q[2] * CAM.up[2]) / deep * CAM.k, k: CAM.k / deep }; }

  // ---------------------------------------------------------------- rules
  const FRIEND = 0, PEST = 1, WASP = 2, CUES = [['light', 'Shade'], ['shape', 'Horns'], ['pattern', 'Stripes'], ['mark', 'Sound']];
  const RIM = { x: 7.4, back: -6.2, front: 5.2 };
  function arrive(S) {
    const random = S.random, kind = S.bag.length ? S.bag.pop() : (S.bag = [0, 1, 1, 0, 1, 0, 1, 0].sort(() => random() - 0.5)).pop(), side = random(), b = { kind, y: 0, walk: random() * 6, open: 0, tumble: 0, roll: 0, glow: 0, size: 0.76 + random() * 0.12, pace: 1.2 + random() * 0.45, phase: 'in', clock: 0, lean: (random() - 0.5) * 1.1, vx: 0, vy: 0, vz: 0, id: S.count++ };
    if (side < 0.36) { b.x = -RIM.x; b.z = lerp(-3.6, 3.6, random()); } else if (side < 0.72) { b.x = RIM.x; b.z = lerp(-3.6, 3.6, random()); } else if (side < 0.86) { b.x = lerp(-5, 5, random()); b.z = RIM.back; } else { b.x = lerp(-1, 5, random()); b.z = RIM.front; }
    b.face = Math.atan2(-b.x, -b.z); S.bugs.push(b);
  }
  function wasp(S) { const side = S.random() < 0.5 ? -1 : 1, z = -1.8 + S.random() * 2.6; S.bugs.push({ kind: WASP, x: side * 8.8, y: 1.9, z, home: z, side, walk: 0, open: 1, tumble: 0.25, roll: 0, glow: 0, size: 0.95, phase: 'heard', clock: 0, face: side < 0 ? Math.PI / 2 : -Math.PI / 2, vx: 0, vy: 0, vz: 0, id: S.count++ }); S.buzz = true; }
  function eat(S, b) { const k = S.cake.findIndex((v, i) => v >= 1 && !S.bitten.has(i)); if (k < 0) return; const near = S.cake.map((v, i) => [i, v]).filter(([i, v]) => v >= 1 && !S.bitten.has(i)).sort((p, q) => { const d = ([i]) => Math.abs(((i + 0.5) / SLICES * TAU - Math.atan2(b.z, b.x) + Math.PI * 5) % TAU - Math.PI); return d(p) - d(q); })[0][0]; S.bitten.add(near); S.wobble = 1; S.eaten++; if (!b.counted) { b.counted = true; S.missed++; } }
  function hit(S, b) {
    if (b.phase === 'gone') return; const away = Math.hypot(b.x, b.z) || 1; b.phase = 'gone'; b.clock = 0; b.glow = 0.7; b.vx = b.x / away * 6 + (S.random() - 0.5) * 3; b.vz = b.z / away * 4 - 1; b.vy = 9; b.spin = (S.random() < 0.5 ? -1 : 1) * 13;
    const good = b.kind !== FRIEND; S.score[good ? 0 : 1]++; const p = onScreen(b.x, b.y + 0.3, b.z); S.marks.push({ x: clamp(p.x, 40, W - 40), y: clamp(p.y, 60, PICTURE - 20), age: 0, good }); if (!good) S.sorry = 1;
  }
  function tap(S, x, y) {
    let best = null, close = 40; for (const b of S.bugs) { if (b.phase === 'gone') continue; let p = onScreen(b.x, b.y + 0.15, b.z); if (b.kind === WASP) { if (b.phase === 'heard' && !S.on.mark) continue; p = { x: clamp(p.x, 46, W - 46), y: p.y }; } const d = Math.hypot(p.x - x, p.y - y) - (b.kind === WASP ? 16 : 0); if (d < close) { close = d; best = b; } }
    S.net = { x, y, age: 0 }; if (best) hit(S, best); return best;
  }
  function look(S, eyes) { if (eyes === S.eyes) return; S.from = S.eyes; S.eyes = eyes; S.spread = 0; S.score = [0, 0]; S.missed = 0; S.pop[0] = 1; }
  function cue(S, k) { const key = CUES[k][0]; S.on[key] = !S.on[key]; S.score = [0, 0]; S.missed = 0; S.pop[k + 1] = 1; }
  // Can these eyes tell the two apart from what is switched on now?
  const clear = (S) => { const a = apart(S.eyes, S.on.light); return S.on.shape || S.on.pattern || a.ratio >= 3 || a.hue > 0.35; };

  // What plays when nobody does. [second, what happens]. The hand only knows what these eyes can see.
  const SHOW = [[8.5, 'eyes', 1], [20, 'cue', 0], [27, 'eyes', 4], [30, 'cue', 1], [36, 'cue', 2], [41, 'eyes', 0], [50, 'cue', 3], [60, 'end']], WASPS = [43.5, 52];
  function selfPlay(S, dt) {
    const bot = (S.bot ||= { x: W * 0.7, y: PICTURE * 0.7, wait: 0.5 }), before = S.clock; S.clock += dt; bot.wait -= dt; const due = SHOW.find(([at]) => S.clock > at - 0.9 && S.clock <= at + dt * 2);
    for (const at of WASPS) if (before < at && S.clock >= at) wasp(S);
    if (due && due[1] !== 'end') { const b = box(due[1] === 'eyes' ? 0 : due[2] + 1); bot.x = toward(bot.x, b.x + b.w / 2, 7, dt); bot.y = toward(bot.y, b.y + b.h / 2 + 4, 7, dt); if (before < due[0] && S.clock >= due[0]) due[1] === 'eyes' ? look(S, due[2]) : cue(S, due[2]); return; }
    if (S.clock > 60) { S.clock = 0; S.on = { light: false, shape: false, pattern: false, mark: false }; look(S, 0); S.score = [0, 0]; return; }
    let goal = S.bugs.find((b) => b.id === bot.target && b.phase !== 'gone' && b.phase !== 'out');
    if (!goal && bot.wait <= 0) { const ready = S.bugs.filter((b) => b.kind !== WASP && (b.phase === 'in') && Math.hypot(b.x, b.z) < 6.2 && (clear(S) ? b.kind === PEST : true)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), loud = S.bugs.find((b) => b.kind === WASP && b.phase === 'heard' && b.clock > 0.7 && S.on.mark); goal = loud || ready[0]; bot.target = goal?.id; bot.held = 0; }
    if (goal) { const p = onScreen(goal.x, goal.y + 0.1, goal.z); p.x = clamp(p.x, 46, W - 46); bot.x = toward(bot.x, p.x + 3, 9, dt); bot.y = toward(bot.y, p.y + 3, 9, dt); bot.held += dt; if (Math.hypot(bot.x - p.x, bot.y - p.y) < 12 && bot.held > 0.45) { S.net = { x: p.x, y: p.y, age: 0 }; hit(S, goal); bot.target = -1; bot.wait = 0.25; } }
  }

  function live(S, dt) {
    S.next -= dt; const about = S.bugs.filter((b) => b.kind !== WASP && b.phase === 'in').length; if (S.next <= 0 && about < 15) { arrive(S); S.next = S.gap * (0.7 + S.random() * 0.6); }
    for (const b of S.bugs) {
      b.clock += dt; b.glow = Math.max(0, b.glow - dt * 4); const d = Math.hypot(b.x, b.z);
      if (b.phase === 'gone') { b.vy -= 7 * dt; b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt; b.tumble += b.spin * dt * Math.max(0, 1 - b.clock * 0.9); b.open = toward(b.open, 1, 9, dt); if (b.clock > 0.55) b.vy = toward(b.vy, 6, 5, dt); if (b.clock > 1.7) b.dead = true; continue; }
      if (b.kind === WASP) {
        b.y = 1.9 + Math.sin(S.t * 7) * 0.12; b.roll = Math.sin(S.t * 9) * 0.12;
        if (b.phase === 'heard') { b.x = b.side * 8.8; b.z = b.home + Math.sin(S.t * 2) * 0.3; if (b.clock > 3.4) { b.phase = 'dive'; b.clock = 0; } }
        else if (b.phase === 'dive') { const u = ease(b.clock / 0.75); b.x = lerp(b.side * 8.8, b.side * 0.9, u); b.z = lerp(b.home, 0, u); b.y = lerp(1.9, 2.0, u); if (b.clock > 1.15) { eat(S, b); b.phase = 'out'; b.clock = 0; } }
        else { b.x += -b.side * 9 * dt; b.y += 1.2 * dt; if (b.clock > 1.3) b.dead = true; }
        continue;
      }
      let gx, gz, pace = b.pace; const a = Math.atan2(b.z, b.x), ring = CAKE.r + 1.25;
      if (b.phase === 'in') { const w = clamp((d - 2.6) / 4, 0, 1), t = a + Math.PI + b.lean * w; gx = Math.cos(t); gz = Math.sin(t); if (d < ring + 0.12) { b.phase = 'at'; b.clock = 0; b.way = b.lean > 0 ? 1 : -1; b.stay = b.kind === PEST ? 2.4 : 2.2 + S.random() * 1.5; } }
      if (b.phase === 'at') { if (b.kind === PEST) { gx = -Math.cos(a); gz = -Math.sin(a); pace = 0; b.y = Math.abs(Math.sin(b.clock * 14)) * 0.05; if (b.clock > b.stay) { eat(S, b); b.phase = 'out'; b.y = 0; b.lean = 0.5 * b.way; } } else { const t = a + b.way * (Math.PI / 2 + (d - ring) * 0.8); gx = Math.cos(t); gz = Math.sin(t); if (b.clock > b.stay) b.phase = 'out'; } }
      if (b.phase === 'out') { gx = Math.cos(a + 0.35 * b.way); gz = Math.sin(a + 0.35 * b.way); pace *= 1.5; if (d > 8.6) b.dead = true; }
      for (const o of S.bugs) if (o !== b && o.kind !== WASP && o.phase !== 'gone') { const x = b.x - o.x, z = b.z - o.z, q = Math.hypot(x, z); if (q < 1.6 && q > 0.01) { gx += x / q * (1.6 - q) * 1.8; gz += z / q * (1.6 - q) * 1.8; } }
      for (const [px, pz, pr] of PROPS) { const x = b.x - px, z = b.z - pz, q = Math.hypot(x, z), near = pr + 1.1; if (q < near && q > 0.01) { gx += x / q * (near - q) * 3 - z / q * (near - q); gz += z / q * (near - q) * 3 + x / q * (near - q); } }
      const want = Math.atan2(gx, gz), turn = ((want - b.face + Math.PI * 5) % TAU) - Math.PI; b.face += clamp(turn, -4 * dt, 4 * dt); const v = pace * (0.8 + 0.2 * Math.sin(b.clock * 3 + b.id)); b.x += Math.sin(b.face) * v * dt; b.z += Math.cos(b.face) * v * dt; b.walk += v * dt * 9; const now = Math.hypot(b.x, b.z); if (now < ring - 0.05) { b.x *= (ring - 0.05) / now; b.z *= (ring - 0.05) / now; }
    }
    S.bugs = S.bugs.filter((b) => !b.dead);
    S.cake = S.cake.map((v, k) => S.bitten.has(k) ? Math.max(0, v - dt * 2) : Math.min(1, v + dt * 1.6)); if (S.bitten.size >= SLICES && S.cake.every((v) => v <= 0)) { S.empty += dt; if (S.empty > 1.6) { S.empty = 0; S.bitten.clear(); S.cakes++; } }
  }

  // ---------------------------------------------------------------- drawn over the picture
  const box = (k) => k === 0 ? { x: 8, y: PICTURE + 8, w: 164, h: 72 } : { x: 180 + (k - 1) * 114, y: PICTURE + 8, w: 109, h: 72 };
  const ICON = {
    light: (c, ink) => { c.beginPath(); c.arc(0, 0, 12, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 12, Math.PI / 2, -Math.PI / 2); c.fill(); void ink; },
    shape: (c) => { for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 4, 11); c.quadraticCurveTo(s * 20, 4, s * 7, -12); c.moveTo(s * 13, 0); c.lineTo(s * 6, -2); c.stroke(); } },
    pattern: (c) => { c.beginPath(); c.ellipse(0, 0, 17, 12, 0, 0, 7); c.stroke(); for (const x of [-8, 0, 8]) { c.beginPath(); c.moveTo(x, -9); c.lineTo(x, 9); c.stroke(); } },
    mark: (c) => { c.beginPath(); c.moveTo(-15, -4); c.lineTo(-9, -4); c.lineTo(-2, -11); c.lineTo(-2, 11); c.lineTo(-9, 4); c.lineTo(-15, 4); c.closePath(); c.fill(); for (const r of [7, 14]) { c.beginPath(); c.arc(0, 0, r, -0.8, 0.8); c.stroke(); } },
  };
  function panel(c, S) {
    c.fillStyle = C.bg; c.fillRect(0, PICTURE, W, H - PICTURE); c.fillStyle = C.rule; c.fillRect(0, PICTURE, W, 1);
    for (let k = 0; k <= CUES.length; k++) {
      const { x, y, w, h } = box(k), on = k > 0 && S.on[CUES[k - 1][0]], pop = 1 + S.pop[k] * 0.06; c.save(); c.translate(x + w / 2, y + h / 2); c.scale(pop, pop); c.translate(-w / 2, -h / 2); c.fillStyle = on ? C.good : k ? C.bg2 : C.ink; c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill(); if (k && !on) { c.strokeStyle = C.line; c.lineWidth = 2; c.beginPath(); c.roundRect(1, 1, w - 2, h - 2, 13); c.stroke(); }
      const ink = k && !on ? C.ink : C.bg; c.fillStyle = c.strokeStyle = ink; c.lineWidth = 2.8; c.lineCap = c.lineJoin = 'round'; c.save(); c.translate(w / 2, 25); if (k) ICON[CUES[k - 1][0]](c, ink); else { c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(0, -25, 26, 0); c.quadraticCurveTo(0, 25, -26, 0); c.stroke(); const dye = [[RED, GREEN, [0.05, 0.12, 0.6]]][0]; dye.forEach((v, i) => { const q = seen(v, S.eyes).map((n) => Math.round(255 * n ** 0.4545)); c.fillStyle = `rgb(${q.join(',')})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 11, i / 3 * TAU - 1.57, (i + 1) / 3 * TAU - 1.57); c.fill(); }); } c.restore();
      c.fillStyle = ink; c.font = U.font(20, 650); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(k ? CUES[k - 1][1] : EYES[S.eyes].name, w / 2, h - 12); c.restore();
    }
  }
  const tick = (c, x, y, s, good) => { c.beginPath(); if (good) { c.moveTo(x - s, y); c.lineTo(x - s * 0.25, y + s * 0.75); c.lineTo(x + s, y - s * 0.75); } else { c.moveTo(x - s * 0.75, y - s * 0.75); c.lineTo(x + s * 0.75, y + s * 0.75); c.moveTo(x + s * 0.75, y - s * 0.75); c.lineTo(x - s * 0.75, y + s * 0.75); } c.stroke(); };
  function overlay(c, S) {
    // the sound, as something to see: what it is, where it is, how soon
    for (const b of S.bugs) if (b.kind === WASP && b.phase === 'heard' && S.on.mark) {
      const p = onScreen(b.x, b.y, b.z), x = b.side < 0 ? 58 : W - 58, y = clamp(p.y, 100, PICTURE - 60), u = clamp(b.clock / 3.4, 0, 1), beat = 1 + 0.05 * Math.sin(S.t * 10); c.save(); c.translate(x, y); c.scale(beat, beat); c.fillStyle = C.bg + 'ee'; c.beginPath(); c.arc(0, 0, 32, 0, 7); c.fill(); c.strokeStyle = C.yellow; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - u)); c.stroke(); c.fillStyle = C.yellow; c.beginPath(); c.moveTo(b.side * 40, -13); c.lineTo(b.side * 54, 0); c.lineTo(b.side * 40, 13); c.fill();
      c.fillStyle = C.ink + 'aa'; for (const s of [-1, 1]) { c.save(); c.rotate(s * 0.5); c.beginPath(); c.ellipse(s * 9, -10, 6, 13, 0, 0, 7); c.fill(); c.restore(); } c.fillStyle = C.yellow; c.beginPath(); c.ellipse(0, 5, 9, 16, 0, 0, 7); c.fill(); c.fillStyle = C.bg; for (const q of [-1, 6, 13]) c.fillRect(-8, q, 16, 3.5); c.restore();
      c.font = U.font(20, 700); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const wide = c.measureText('buzz').width + 18; c.fillStyle = C.bg + 'ee'; c.beginPath(); c.roundRect(x - wide / 2, y + 38, wide, 26, 8); c.fill(); c.fillStyle = C.ink; c.fillText('buzz', x, y + 58);
    }
    for (const m of S.marks) { const u = m.age / 0.9, a = clamp(3 - u * 3, 0, 1); c.globalAlpha = a; U.circle(c, m.x, m.y - u * 26, 17, m.good ? C.good : C.bad); c.strokeStyle = C.bg; c.lineWidth = 4.5; c.lineCap = c.lineJoin = 'round'; tick(c, m.x, m.y - u * 26, 8, m.good); c.globalAlpha = 1; }
    if (S.net) { const u = S.net.age / 0.3; c.globalAlpha = clamp(1 - u, 0, 1); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(S.net.x, S.net.y, 14 + u * 26, 0, 7); c.stroke(); c.globalAlpha = 1; }
    const [right, wrong] = S.score, x = W - 12, w = 216; c.fillStyle = C.bg + 'dc'; c.beginPath(); c.roundRect(x - w, 10, w, 40, 20); c.fill(); [[right, C.good, true, 'pests'], [wrong, C.bad, false, 'friends']].forEach(([n, dye, good, word], k) => { const at = x - w + 20 + k * 98; c.strokeStyle = dye; c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; tick(c, at, 30, 7, good); c.font = U.font(20, 700); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = C.ink; c.fillText(String(n), at + 14, 37); const q = c.measureText(String(n)).width; c.font = U.font(16, 550); c.fillStyle = C.ink2 ?? C.ink; c.fillText(word, at + 19 + q, 36.5); });
    if (S.bot && !S.mine) U.pointer(c, S.bot.x, S.bot.y);
  }

  define('more-than-one-cue', {
    h: H, fidelity: 'playable',
    modelNote: 'The views are a mathematical simulation (Machado and others, 2009, at full severity). It helps to find problems and does not show what a person really sees, so ask colorblind players as well. The red and the green were picked to come out nearly the same in the deutan view, which is the worst case. The contrast given is between the two shell colors before light and shine.',
    play: { controls: 'tap the red pests', tap: 'Tap' },
    hint: 'Red beetles eat the cake. Green ones are friends, so leave them alone. Press the eye to look through other eyes, then give the beetles a second cue: a lighter and a darker shell, horns, or stripes. A wasp comes too, and it can only be heard until Sound puts a mark at the edge: tap the mark. Keys: 1 changes the eyes, 2 to 5 switch the cues.',
    params: [
      { k: 'eyes', label: 'Start with', type: 'select', options: EYES.map((e) => e.name), v: EYES[0].name },
      { k: 'crowd', label: 'Beetles a minute', min: 20, max: 90, step: 5, v: 45 },
    ],
    init(P) {
      const eyes = Math.max(0, EYES.findIndex((e) => e.name === P.eyes)), S = { t: 0, clock: 0, random: U.rng(12), bag: [], bugs: [], count: 1, next: 0, gap: 60 / P.crowd, cake: Array(SLICES).fill(1), bitten: new Set(), eaten: 0, missed: 0, cakes: 0, empty: 0, wobble: 0, sorry: 0, eyes, from: eyes, spread: 2, on: { light: false, shape: false, pattern: false, mark: false }, show: { light: 0, shape: 0, pattern: 0 }, score: [0, 0], marks: [], net: null, pop: [0, 0, 0, 0, 0], wasp: 9, mine: false };
      for (let k = 0; k < 7; k++) { arrive(S); const b = S.bugs[k]; const u = 0.25 + 0.45 * S.random(); b.x *= 1 - u; b.z *= 1 - u; if (Math.hypot(b.x, b.z) < 3.4) { b.x *= 1.5; b.z *= 1.5; } } return S;
    },
    update(S, dt, P, I) {
      S.t += dt; S.gap = 60 / P.crowd; if (S.mine === I.auto) { S.mine = !I.auto; S.score = [0, 0]; S.clock = 0; S.wasp = 9; S.on = { light: false, shape: false, pattern: false, mark: false }; }
      if (S.mine) {
        if (I.pressed.size || I.mouse.clicked) I.pinned = true; const m = I.mouse; if (m.clicked) { if (m.y > PICTURE) { for (let k = 0; k <= CUES.length; k++) { const b = box(k); if (m.x >= b.x - 3 && m.x <= b.x + b.w + 3) k ? cue(S, k - 1) : look(S, (S.eyes + 1) % EYES.length); } } else tap(S, m.x, m.y); }
        if (I.pressed.has('Digit1')) look(S, (S.eyes + 1) % EYES.length); CUES.forEach((_, k) => { if (I.pressed.has('Digit' + (k + 2))) cue(S, k); }); S.wasp -= dt; if (S.wasp <= 0) { wasp(S); S.wasp = 11 + S.random() * 5; }
      } else selfPlay(S, dt);
      live(S, dt); S.spread = Math.min(2, S.spread + dt * (0.5 + S.spread * 2.2)); S.wobble *= Math.exp(-4 * dt); S.pop = S.pop.map((v) => v * Math.exp(-9 * dt)); for (const [k] of CUES) if (k !== 'mark') S.show[k] = toward(S.show[k], S.on[k] ? 1 : 0, 7, dt);
      for (const m of S.marks) m.age += dt; S.marks = S.marks.filter((m) => m.age < 0.9); if (S.net && (S.net.age += dt) > 0.3) S.net = null;
    },
    draw(ctx, S) {
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); render(ctx, S); overlay(ctx, S); panel(ctx, S);
      const a = apart(S.eyes, S.on.light), more = [S.on.shape && 'horns', S.on.pattern && 'stripes'].filter(Boolean).join(' and '), buzz = S.bugs.some((b) => b.kind === WASP && b.phase === 'heard') && !S.on.mark;
      U.captions = [{ color: buzz || !clear(S) ? C.bad : C.good, caption: buzz ? 'Something is buzzing. Nothing on screen says so.' : `${EYES[S.eyes].long[0].toUpperCase() + EYES[S.eyes].long.slice(1)}. The two shells have a contrast of ${a.ratio.toFixed(1)} to 1${more ? `, and the pests have ${more}` : clear(S) ? '' : a.ratio < 1.5 ? ': color was the only cue and it is gone' : ': a little lightness is all that is left'}.` }];
    },
  });
})();
