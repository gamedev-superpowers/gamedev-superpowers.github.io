// One old hatchback for every car demo: its mesh, its paint, the evening it stands in, and how it drives.
// The mesh and its map come from media/demo-art/car.py and car_maps.py. Units are metres, x is forward, y is up, z is right.
// needs: gl
(() => {
  const { U, GL } = window.Demo;
  const { clamp } = U;
  const { T } = GL;
  const HERE = document.currentScript?.src || location.href;
  const at = (name) => new URL(`../assets/cars/${name}`, HERE).href;
  if (!T) { window.Demo.Cars = { T: null, ready: () => false }; return; }

  // ---------------------------------------------------------------- light: one evening, written as a formula
  const SUN = new T.Vector3(0.52, 0.36, 0.62).normalize();
  const shared = { uSun: { value: SUN }, uMap: { value: null }, uZebra: { value: 0 } };
  const LIGHT = `
    uniform vec3 uSun; uniform float uZebra;
    float hash1(float n) { return fract(sin(n * 91.345) * 47453.545); }
    float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
    // Light that arrives from direction d. soft = 0 for a mirror, 1 for a matte surface.
    vec3 around(vec3 d, float soft) {
      float warm = pow(max(dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * 0.5 + 0.5, 0.0), 2.0);
      vec3 zenith = vec3(0.055, 0.085, 0.200), middle = mix(vec3(0.150, 0.130, 0.280), vec3(0.420, 0.230, 0.300), warm), low = mix(vec3(0.420, 0.240, 0.330), vec3(1.500, 0.690, 0.300), warm);
      float h = d.y;
      vec3 sky = mix(low, middle, smoothstep(-0.02, 0.24 + soft * 0.2, h));
      sky = mix(sky, zenith, smoothstep(0.12, 0.80, h));
      sky += vec3(3.2, 1.75, 0.80) * pow(max(dot(d, uSun), 0.0), mix(60.0, 6.0, soft)) * mix(0.5, 0.18, soft);
      vec3 ground = mix(vec3(0.050, 0.045, 0.062), vec3(0.120, 0.085, 0.080), warm * 0.8);
      // a row of houses all round the place
      float spin = atan(d.z, d.x);
      if (soft < 0.3) {
        // thin evening cloud, then two rows of houses: the far one pale with haze, the near one with roofs and lit windows
        float cloud = noise2(vec2(spin * 5.0, h * 34.0)) * 0.6 + noise2(vec2(spin * 13.0 + 4.0, h * 80.0)) * 0.4;
        sky += mix(vec3(0.10, 0.05, 0.08), vec3(0.55, 0.22, 0.10), warm) * smoothstep(0.52, 0.80, cloud) * smoothstep(0.02, 0.10, h) * smoothstep(0.42, 0.14, h);
        for (int row = 0; row < 2; row++) {
          float back = 1.0 - float(row), turn = spin * mix(17.0, 26.0, back) + back * 3.7, block = floor(turn), x = fract(turn), pick = hash1(block + back * 57.0);
          float roof = mix(0.022, 0.046, back) + mix(0.034, 0.046, back) * hash1(block + 31.0 + back * 9.0);
          roof += pick > 0.45 ? 0.013 * (1.0 - abs(x - 0.5) * 2.0) : 0.006 * step(0.62, x) * step(x, 0.78);
          vec3 wall = mix(mix(vec3(0.040, 0.034, 0.060), vec3(0.085, 0.048, 0.058), warm), low * 0.42, back * 0.62) * (0.80 + 0.45 * pick);
          vec2 cell = vec2(x * 6.0, h * 118.0);
          float pane = smoothstep(0.24, 0.30, fract(cell.x)) * smoothstep(0.80, 0.74, fract(cell.x)) * smoothstep(0.26, 0.34, fract(cell.y)) * smoothstep(0.88, 0.80, fract(cell.y)) * step(h, roof - 0.013) * step(0.006, h);
          float on = hash2(floor(cell) + block * 7.0 + back * 91.0);
          wall = mix(wall, on > 0.80 ? mix(vec3(1.05, 0.52, 0.17), vec3(0.80, 0.62, 0.40), fract(on * 37.0)) * mix(0.8, 0.45, back) : wall * 0.55, pane);
          float line = max(fwidth(h) * 0.8, 0.0006);
          sky = mix(wall, sky, smoothstep(roof - line, roof + line, h));
        }
        sky = mix(sky, low * 0.30, smoothstep(0.022, 0.0, h) * 0.45);
      } else {
        float edge = 0.004 + soft * 0.14;
        sky = mix(mix(vec3(0.060, 0.048, 0.090), vec3(0.150, 0.085, 0.110), warm), sky, smoothstep(0.075 - edge, 0.075 + edge, h));
      }
      return mix(ground, sky, smoothstep(-0.006 - soft * 0.30, 0.006 + soft * 0.30, h));
    }
    // The striped tunnel car makers look at: bent stripes mean a bent surface.
    vec3 stripes(vec3 d) { float a = atan(d.z, d.y + 0.001) * 3.8; float wide = clamp(fwidth(a) * 1.1, 0.02, 0.9); float s = 0.5 + 0.5 * clamp(sin(a * 3.14159) / (3.14159 * wide), -1.0, 1.0) * smoothstep(0.9, 0.5, wide); return mix(vec3(0.015), vec3(1.05), s); }
    vec3 finish(vec3 c) {
      c = max(c, 0.0) * 1.18; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
      return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
    }
    float ggx(float nh, float r) { float a = r * r, k = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14159 * k * k); }
  `;

  // ---------------------------------------------------------------- surfaces
  // color, roughness, metal, clear coat
  const SURFACE = {
    paint: ['#c8402f', 0.50, 0.0, 1], glass: ['#0c1013', 0.04, 0.0, 1], trim: ['#17181a', 0.62, 0.0, 0], chrome: ['#cfd3d6', 0.14, 1.0, 0], lens: ['#c8ccd0', 0.05, 0.0, 1],
    red: ['#a01218', 0.10, 0.0, 1], amber: ['#d8741a', 0.10, 0.0, 1], under: ['#0b0b0c', 0.95, 0.0, 0], cabin: ['#2b2723', 0.90, 0.0, 0], plate: ['#c9c9c2', 0.45, 0.0, 0], tire: ['#141414', 0.86, 0.0, 0], rim: ['#9da2a6', 0.36, 0.75, 0],
  };
  const VERT = `
    attribute float light;
    varying vec3 vWorld, vNormal, vPlace, vOwn, vTint; varying float vLight;
    void main() {
      mat4 m = modelMatrix; vTint = vec3(1.0);
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #endif
      vec4 w = m * vec4(position, 1.0);
      vWorld = w.xyz; vNormal = mat3(m) * normal; vPlace = position; vOwn = normal; vLight = light;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG = `${LIGHT}
    varying vec3 vWorld, vNormal, vPlace, vOwn, vTint; varying float vLight;
    uniform vec3 uColor, uGlow; uniform float uRough, uMetal, uCoat, uAge, uDent, uGap, uAlpha, uMode, uPlain;
    uniform sampler2D uMap; uniform mat4 modelMatrix;
    // The map is seen from four sides, and each spot takes the views that face it.
    vec3 lookup(vec3 p, vec3 n, float bias) {
      vec3 k = pow(abs(n), vec3(6.0)); k /= k.x + k.y + k.z;
      vec2 size = vec2(1880.0, 1160.0);
      vec2 a = vec2((p.x + 1.95) * 400.0, 580.0 - p.y * 400.0), b = vec2((p.x + 1.95) * 400.0, 582.0 + abs(p.z) * 400.0), c = vec2(1562.0 + abs(p.z) * 400.0, (n.x > 0.0 ? 580.0 : 1160.0) - p.y * 400.0);
      return texture2D(uMap, a / size, bias).rgb * k.z + texture2D(uMap, b / size, bias).rgb * k.y + texture2D(uMap, c / size, bias).rgb * k.x;
    }
    void main() {
      vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld);
      #ifdef GLASS
        if (dot(N, V) < 0.0) N = -N;
      #endif
      vec3 color = uColor * vTint; float rough = uRough, metal = uMetal, coat = uCoat, occluded = vLight, gone = 0.0;
      #ifdef PAINT
        vec3 own = normalize(vOwn), m = lookup(vPlace, own, 0.0);
        if (uDent > 0.0) {
          float e = 0.012; float d0 = m.b;
          vec3 g = vec3(lookup(vPlace + vec3(e, 0, 0), own, 0.0).b - d0, lookup(vPlace + vec3(0, e, 0), own, 0.0).b - d0, lookup(vPlace + vec3(0, 0, e), own, 0.0).b - d0) / e;
          N = normalize(N + mat3(modelMatrix) * (g - own * dot(g, own)) * uDent * 0.018);
        }
        float year = uAge / 32.0;
        float grain = noise2(vPlace.xy * 210.0 + vPlace.z * 90.0), blot = noise2(vPlace.xy * 34.0 + vPlace.z * 27.0);
        // grain finer than a pixel would turn into a pattern, so it fades with distance
        vec3 cover = fwidth(vPlace) * 210.0; grain = mix(grain, 0.5, smoothstep(0.35, 1.1, max(cover.x, max(cover.y, cover.z))));
        float when = m.g + (grain - 0.5) * 0.030 + (blot - 0.5) * 0.045 + smoothstep(0.970, 1.0, m.g) * 0.5;   // white in the map means never
        // the sun burns the clear coat off whatever faces it, and the color under it turns to chalk
        float burnt = clamp(own.y * 1.3 - 0.10 + (blot - 0.5) * 0.5, 0.0, 1.0) * smoothstep(0.22, 0.85, year);
        float dull = smoothstep(0.05, 0.9, year);
        color = mix(color, mix(vec3(dot(color, vec3(0.3, 0.5, 0.2))), color, 0.55) * 1.15 + 0.045, burnt * 0.85);
        coat *= (1.0 - burnt) * (1.0 - dull * 0.45); rough = mix(rough, 0.85, burnt);
        // dust on the low parts
        float dirt = smoothstep(0.62, 0.18, vPlace.y + (blot - 0.5) * 0.25) * smoothstep(0.0, 0.5, year) * 0.62;
        color = mix(color, vec3(0.135, 0.100, 0.070), dirt); coat *= 1.0 - dirt;
        // rust, with lifted paint round it
        float depth = year - when;
        gone = smoothstep(-0.004, 0.006, depth) * step(0.001, year);
        float lifted = smoothstep(-0.055, -0.004, depth) * (1.0 - gone) * step(0.001, year);
        color = mix(color, color * 0.62 + vec3(0.050, 0.020, 0.006), lifted * 0.75); coat *= 1.0 - lifted;
        vec3 fresh = vec3(0.255, 0.078, 0.020), old = vec3(0.062, 0.025, 0.015);
        vec3 rust = mix(fresh, old, smoothstep(-0.02, 0.13, depth + (grain - 0.5) * 0.16)) * (0.62 + 0.75 * grain) * (0.75 + 0.5 * blot);
        color = mix(color, rust, gone); rough = mix(rough, 1.0, gone); metal *= 1.0 - gone; coat *= 1.0 - gone;
        N = normalize(N + gone * 0.35 * (vec3(noise2(vPlace.xy * 160.0), noise2(vPlace.yz * 160.0 + 7.0), noise2(vPlace.xz * 160.0 + 3.0)) - 0.5));
        float gap = m.r * uGap; occluded *= 1.0 - 0.92 * gap; coat *= 1.0 - gap; color *= 1.0 - 0.93 * gap;
      #endif
      vec3 R = reflect(-V, N), H = normalize(V + uSun);
      float nv = max(dot(N, V), 0.0), nl = max(dot(N, uSun), 0.0), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
      // the sun does not reach what is tucked away, so its light fades with the light from the sky
      float sun = nl * smoothstep(0.35, 0.78, vLight);
      vec3 sunlight = vec3(3.5, 2.35, 1.60);
      vec3 matte = color * (1.0 - metal) * (around(N, 1.0) * 1.05 * occluded + sunlight * sun / 3.14159 * 0.85);
      vec3 f0 = mix(vec3(0.04), color, metal);
      vec3 shine = (metal > 0.4 || uCoat < 0.5) ? f0 * around(R, rough) * occluded * mix(0.6, 1.0, metal) + f0 * sunlight * sun * min(ggx(nh, max(rough, 0.12)), 8.0) * 0.25 : vec3(0.0);
      #ifdef PAINT
        shine += color * sunlight * sun * ggx(nh, 0.42) * 0.10 * (1.0 - gone);     // broad glow under the coat
      #endif
      vec3 c = matte + shine;
      float fresnel = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
      vec3 mirror = uZebra > 0.5 ? stripes(R) : around(R, 0.0) * mix(0.30, 1.0, occluded);
      c = mix(c, mirror, fresnel * coat) + sunlight * sun * coat * min(ggx(nh, 0.07), 60.0) * 0.045;
      if (uZebra > 0.5 && coat > 0.3) c = mix(c, mirror * 0.8, 0.85);
      if (uPlain > 0.0) c = mix(c, color * (0.35 + 0.65 * max(dot(N, vec3(0.3, 0.8, 0.5)), 0.0)), uPlain);
      c += uGlow;
      gl_FragColor = vec4(finish(c), uAlpha);
      #ifdef GLASS
        gl_FragColor.a = mix(uAlpha, 1.0, clamp(fresnel * 1.5 + dot(sunlight, vec3(0.3)) * sun * min(ggx(nh, 0.07), 60.0) * 0.05, 0.0, 1.0));
      #endif
    }`;
  const linear = (hex) => new T.Color(hex);
  function surface(name, color) {
    const [base, rough, metal, coat] = SURFACE[name];
    const defines = name === 'paint' ? { PAINT: 1 } : name === 'glass' ? { GLASS: 1 } : {};
    return new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, defines, transparent: name === 'glass', side: T.DoubleSide,
      uniforms: { ...shared, uColor: { value: linear(color || base) }, uGlow: { value: new T.Vector3() }, uRough: { value: rough }, uMetal: { value: metal }, uCoat: { value: coat }, uAge: { value: 0 }, uDent: { value: 0 }, uGap: { value: 1 }, uAlpha: { value: name === 'glass' ? 0.55 : 1 }, uMode: { value: 0 }, uPlain: { value: 0 } },
    });
  }

  // The shadow is the car pressed flat onto the ground along the light. LessDepth keeps it from darkening itself.
  const shadowMaterial = new T.ShaderMaterial({
    uniforms: { uSun: shared.uSun }, transparent: true, depthFunc: T.LessDepth, side: T.DoubleSide,
    vertexShader: `uniform vec3 uSun; void main() { mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      vec4 w = m * vec4(position, 1.0); w.xz -= uSun.xz / uSun.y * max(w.y, 0.0); w.y = 0.006; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.030, 0.022, 0.050, 0.62); }',
  });
  const contactMaterial = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; void main() { vec2 d = max(abs(p) - vec2(1.45, 0.42), 0.0); gl_FragColor = vec4(0.012, 0.010, 0.020, 0.80 * exp(-dot(d, d) * 9.0)); }',
  });

  // ---------------------------------------------------------------- loading
  let info = null, geometry = null, asked = false;
  function load() {
    if (asked) return;
    asked = true;
    const picture = new Image();
    picture.src = at('car-map.webp');
    const loading = Promise.all([fetch(at('car.json')).then((r) => r.json()), fetch(at('car.bin')).then((r) => r.arrayBuffer()), picture.decode()]).then(([meta, raw]) => {
      const n = meta.vertices, place = new Int16Array(raw, 0, n * 3), extra = new Int8Array(raw, n * 6, n * 4), start = Math.ceil((n * 10) / 4) * 4;
      const index = meta.wide ? new Uint32Array(raw, start, meta.indices) : new Uint16Array(raw, start, meta.indices);
      const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), light = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) { position[i * 3 + k] = (place[i * 3 + k] / 32767) * meta.scale; normal[i * 3 + k] = extra[i * 4 + k] / 127; }
        light[i] = extra[i * 4 + 3] / 127;
      }
      const shared3 = { position: new T.BufferAttribute(position, 3), normal: new T.BufferAttribute(normal, 3), light: new T.BufferAttribute(light, 1) };
      geometry = {};
      for (const [name, g] of Object.entries(meta.groups)) {
        const part = new T.BufferGeometry();
        for (const [key, value] of Object.entries(shared3)) part.setAttribute(key, value);
        part.setIndex(new T.BufferAttribute(index.slice(g.start, g.start + g.count), 1));
        geometry[name] = part;
      }
      // Three gray sheets under each other become the three channels of one texture.
      const w = picture.naturalWidth, h = picture.naturalHeight / 3, desk = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      desk.canvas.width = w; desk.canvas.height = h * 3; desk.drawImage(picture, 0, 0);
      const gray = desk.getImageData(0, 0, w, h * 3).data, texels = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) texels[i * 4 + k] = gray[(i + k * w * h) * 4];
      const map = new T.DataTexture(texels, w, h, T.RGBAFormat);
      map.generateMipmaps = true; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.anisotropy = 4; map.needsUpdate = true;
      shared.uMap.value = map;
      info = meta;
    }).catch((error) => console.error('car', error));
    window.Demo.art?.wait('cars', loading);
  }
  const ready = () => { load(); return !!info && GL.ok(); };

  // ---------------------------------------------------------------- the car
  // root stands on the ground, body leans on its springs, wheels stay on the road.
  function make({ color, age = 0, shadow = true } = {}) {
    const root = new T.Group(), body = new T.Group(), wheels = [], materials = {}, casters = [];
    root.add(body);
    const part = (name, parent) => {
      const kind = name.split('.')[1], mesh = new T.Mesh(geometry[name], (materials[kind] ||= surface(kind, kind === 'paint' ? color : undefined)));
      mesh.frustumCulled = false;
      if (kind === 'glass') mesh.renderOrder = 5;
      parent.add(mesh);
      if (shadow && kind !== 'cabin' && kind !== 'lens' && kind !== 'amber') { const cast = new T.Mesh(geometry[name], shadowMaterial); cast.frustumCulled = false; cast.renderOrder = 2; parent.add(cast); casters.push(cast); }
      return mesh;
    };
    const names = Object.keys(geometry);
    names.filter((n) => n.startsWith('body.')).forEach((n) => part(n, body));
    for (const x of info.axles) for (const side of [-1, 1]) {
      const hub = new T.Group(), spin = new T.Group();
      hub.position.set(x, info.radius, side * info.track);
      hub.add(spin);
      if (side < 0) spin.scale.z = 1; else spin.scale.z = -1;
      names.filter((n) => n.startsWith('wheel.')).forEach((n) => part(n, spin));
      root.add(hub);
      wheels.push({ hub, spin, side, x });
    }
    const contact = new T.Mesh(new T.PlaneGeometry(6, 4), contactMaterial);
    contact.rotation.x = -Math.PI / 2; contact.position.y = 0.004; contact.renderOrder = 1;
    root.add(contact);
    const car = { root, body, wheels, materials, casters, contact };
    // pose = { x, z, yaw, heave, pitch, roll, steer, spin: [4], lift: [4] }. Nose down and leaning right are positive.
    car.pose = (p) => {
      root.position.set(p.x || 0, p.y || 0, p.z || 0); root.rotation.set(0, -(p.yaw || 0), 0);
      const h = 0.45;
      body.rotation.set(p.roll || 0, 0, -(p.pitch || 0), 'ZXY');
      body.position.set(-Math.sin(p.pitch || 0) * h, (p.heave || 0), -Math.sin(p.roll || 0) * h * 0.4);
      wheels.forEach((w, i) => {
        w.hub.position.y = info.radius + (p.lift?.[i] || 0);
        w.hub.rotation.y = i < 2 ? -(p.steer || 0) : 0;
        w.spin.rotation.z = -(p.spin?.[i] || 0);
      });
    };
    car.paint = (hex) => materials.paint.uniforms.uColor.value.set(hex);
    car.set = (key, value) => { materials.paint.uniforms[key].value = value; };
    car.age = (years) => {
      materials.paint.uniforms.uAge.value = years;
      const k = years / 32;
      materials.chrome.uniforms.uColor.value.set('#cfd3d6').lerp(linear('#4a3324'), k * 0.75); materials.chrome.uniforms.uRough.value = 0.14 + k * 0.5;
      materials.rim.uniforms.uColor.value.set('#9da2a6').lerp(linear('#5a3a28'), k * 0.85); materials.rim.uniforms.uRough.value = 0.36 + k * 0.5;
      materials.trim.uniforms.uColor.value.set('#17181a').lerp(linear('#4a4846'), k * 0.9);
    };
    car.brakes = (on) => materials.red.uniforms.uGlow.value.set(on ? 1.6 : 0, on ? 0.05 : 0, on ? 0.04 : 0);
    car.lamps = (on) => materials.lens.uniforms.uGlow.value.set(on ? 1.5 : 0, on ? 1.2 : 0, on ? 0.7 : 0);
    if (age) car.age(age);
    return car;
  }

  // ---------------------------------------------------------------- where it stands
  const PLAIN_GROUND = 'vec3 road(vec2 p, vec3 c) { return c; }';
  function stage({ ground = PLAIN_GROUND, uniforms = {}, fov = 32 } = {}) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, 2, 0.1, 600);
    const dome = new T.Mesh(new T.SphereGeometry(400, 48, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: { ...shared },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${LIGHT} varying vec3 d; void main() { gl_FragColor = vec4(finish(around(normalize(d), 0.0)), 1.0); }`,
    }));
    dome.renderOrder = -2;
    const floor = new T.Mesh(new T.PlaneGeometry(800, 800), new T.ShaderMaterial({
      uniforms: { ...shared, ...uniforms },
      vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${LIGHT} varying vec3 w; ${Object.entries(uniforms).map(([k, u]) => `uniform ${u.value.isTexture ? 'sampler2D' : u.value.isVector2 ? 'vec2' : u.value.isVector4 ? 'vec4' : 'float'} ${k};`).join(' ')}
        ${ground}
        void main() {
          vec3 V = normalize(cameraPosition - w); float far = length(cameraPosition - w), near = exp(-far * 0.045);
          float grit = mix(0.5, noise2(w.xz * 46.0) * 0.6 + noise2(w.xz * 19.0) * 0.4, near), worn = noise2(w.xz * 0.55) * 0.6 + noise2(w.xz * 2.3) * 0.4;
          vec3 c = road(w.xz, vec3(0.052, 0.050, 0.054) * (0.70 + 0.45 * worn) * (0.72 + 0.56 * grit));
          vec3 N = normalize(vec3((noise2(w.xz * 34.0) - 0.5) * 0.12 * near, 1.0, (noise2(w.xz * 34.0 + 9.0) - 0.5) * 0.12 * near));
          float f = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          vec3 l = around(vec3(0.0, 1.0, 0.0), 1.0) * 1.1 + vec3(3.5, 2.35, 1.60) * uSun.y / 3.14159 * 1.5;
          c = c * l + around(reflect(-V, N), 1.0) * f * 0.16;
          vec3 haze = around(normalize(vec3(-V.x, 0.012, -V.z)), 1.0) * 0.8;
          c = mix(haze, c, exp(-far * 0.0045));
          gl_FragColor = vec4(finish(c), 1.0);
        }`,
    }));
    floor.rotation.x = -Math.PI / 2; floor.renderOrder = -1;
    scene.add(dome, floor);
    const place = {
      scene, camera, floor,
      look(from, to) { camera.position.set(...from); camera.lookAt(...to); dome.position.copy(camera.position); floor.position.set(Math.round(camera.position.x), 0, Math.round(camera.position.z)); camera.updateMatrixWorld(); },
      draw(ctx, x, y, w, h) { GL.render(ctx, scene, camera, x, y, w, h); },
      spot: (v, x, y, w, h) => GL.toScreen(v, camera, x, y, w, h),
    };
    return place;
  }

  // Frees what one stage or car made. The mesh and the map stay for the next demo.
  function drop(scene) {
    scene?.traverse((o) => { if (o.material && o.material !== shadowMaterial && o.material !== contactMaterial) o.material.dispose(); });
  }
  function waiting(ctx, H, text = 'the car is on its way') {
    ctx.fillStyle = U.C.bg; ctx.fillRect(0, 0, U.W, H);
    U.text(ctx, GL.ok() ? text : 'WebGL is not available in this browser', U.W / 2, H / 2, U.C.mute, 13, 'center');
  }

  // ---------------------------------------------------------------- driving
  // Four wheels on springs. Every tire turns its slip into force along one curve, and the load on it sets the limit.
  const G = 9.81;
  const PEAK = Math.tan(Math.PI / (2 * 1.55));
  // slip is 1 at the best grip. A real tire falls after that; a flat one never lets go.
  const curve = (slip, falls = true) => (falls ? Math.sin(1.55 * Math.atan(PEAK * slip)) : Math.min(1, 1.25 * slip * (1 - 0.2 * Math.min(1, slip))));
  const SLIP_ANGLE = (8 * Math.PI) / 180, SLIP_RATIO = 0.10;
  const CAR = { mass: 860, height: 0.52, front: 1.08, rear: 1.36, track: 1.33, radius: 0.285, turn: 1150, grip: [1.0, 1.0], falls: true, hertz: 1.45, damping: 0.32, bars: [0.55, 0.45], power: 62000, pull: 3300, brake: 11500, bias: 0.64, drive: 'front', drag: 0.42, spare: 4 };

  function sim(options = {}) {
    const p = { ...CAR, ...options };
    const s = { p, still: null, x: 0, z: 0, yaw: 0, u: 0, v: 0, r: 0, ax: 0, az: 0, pitch: 0, dp: 0, roll: 0, dr: 0, steer: 0, omega: [0, 0, 0, 0], spin: [0, 0, 0, 0], load: [0, 0, 0, 0], slip: [0, 0, 0, 0], used: [0, 0, 0, 0], force: [[0, 0], [0, 0], [0, 0], [0, 0]], angle: [0, 0, 0, 0] };
    const long = p.front + p.rear, still = [p.rear / long / 2, p.rear / long / 2, p.front / long / 2, p.front / long / 2].map((k) => k * p.mass * G);
    s.load = [...still]; s.still = still;
    // input = { gas 0..1, brake 0..1, hand 0..1, steer in radians }
    function step(dt, input) {
      const w = 2 * Math.PI * p.hertz, lean = p.mass * p.height;
      // The body swings on its springs, and what the springs push is what the tires carry.
      const kp = (w * w * p.mass * long * long) / 5.2, kr = (w * w * p.mass * p.track * p.track) / 3.4 * (p.stiffRoll || 1);
      const cp = 2 * p.damping * Math.sqrt(kp * p.mass * 1.4), cr = 2 * p.damping * Math.sqrt(kr * p.mass * 0.45);
      const mp = kp * s.pitch + cp * s.dp, mr = kr * s.roll + cr * s.dr;
      s.dp += ((-s.ax * lean - mp) / (p.mass * 1.4)) * dt; s.pitch += s.dp * dt;
      s.dr += ((-s.az * lean - mr) / (p.mass * 0.45)) * dt; s.roll += s.dr * dt;
      for (let i = 0; i < 4; i++) {
        const nose = i < 2 ? 1 : -1, side = i % 2 ? 1 : -1;
        s.load[i] = Math.max(0, still[i] + (nose * mp) / long / 2 + (side * mr * p.bars[i < 2 ? 0 : 1]) / p.track);
      }
      s.steer = input.steer;
      let fx = 0, fz = 0, torque = 0;
      const wanted = input.gas * Math.min(p.pull, p.power / Math.max(4, Math.abs(s.u)));   // fades once a wheel outruns the road, as an engine does near its limit
      for (let i = 0; i < 4; i++) {
        const ahead = i < 2 ? p.front : -p.rear, side = (i % 2 ? 1 : -1) * p.track / 2, d = i < 2 ? s.steer : 0;
        const vx = s.u - s.r * side, vz = s.v + s.r * ahead, cos = Math.cos(d), sin = Math.sin(d);
        const roll = vx * cos + vz * sin, slide = -vx * sin + vz * cos, base = Math.max(Math.abs(roll), 1.6);
        const ratio = (s.omega[i] * p.radius - roll) / base, tan = -slide / base;
        const a = ratio / SLIP_RATIO, b = tan / Math.tan(SLIP_ANGLE), slip = Math.hypot(a, b);
        const limit = p.grip[i < 2 ? 0 : 1] * s.load[i] * (input.ground ? input.ground(i) : 1), pull = limit * curve(slip, p.falls);
        const along = slip > 1e-6 ? (pull * a) / slip : 0, across = slip > 1e-6 ? (pull * b) / slip : 0;
        const driven = p.drive === 'all' || (p.drive === 'front') === (i < 2);
        const drive = driven ? (wanted / (p.drive === 'all' ? 4 : 2)) * clamp((s.u + p.spare - s.omega[i] * p.radius) / 2, 0, 1) : 0;
        const stop = (input.brake * p.brake * (i < 2 ? p.bias : 1 - p.bias)) / 2 + (i > 1 ? (input.hand || 0) * 4200 : 0);
        const inertia = 0.9, slope = ((limit / SLIP_RATIO / base) * p.radius * p.radius) * 1.2;
        const before = s.omega[i];
        let next = before + (dt * (drive * p.radius - along * p.radius)) / (inertia + dt * slope);
        const hold = (dt * stop * p.radius) / (inertia + dt * slope);
        next = Math.abs(next) <= hold ? 0 : next - Math.sign(next) * hold;
        s.omega[i] = next; s.spin[i] += next * dt;
        s.slip[i] = slip; s.used[i] = limit > 0 ? pull / limit : 0; s.force[i][0] = along * cos - across * sin; s.force[i][1] = along * sin + across * cos; s.angle[i] = Math.atan(tan);
        fx += s.force[i][0]; fz += s.force[i][1];
        torque += s.force[i][1] * ahead - s.force[i][0] * side;
      }
      fx -= p.drag * s.u * Math.abs(s.u) + 12 * s.u;
      const ax = fx / p.mass, az = fz / p.mass;
      s.ax += (ax - s.ax) * Math.min(1, dt * 40); s.az += (az - s.az) * Math.min(1, dt * 40);
      s.u += (ax + s.r * s.v) * dt; s.v += (az - s.r * s.u) * dt; s.r += (torque / p.turn) * dt; s.yaw += s.r * dt;
      if (Math.abs(s.u) < 0.4 && input.gas < 0.01) { const calm = Math.exp(-dt * 9); s.u *= calm; s.v *= calm; s.r *= calm; }
      s.x += (s.u * Math.cos(s.yaw) - s.v * Math.sin(s.yaw)) * dt; s.z += (s.u * Math.sin(s.yaw) + s.v * Math.cos(s.yaw)) * dt;
    }
    let left = 0;
    s.update = (dt, input) => { left = Math.min(left + dt, 0.1); while (left >= 1 / 480) { step(1 / 480, input); left -= 1 / 480; } };
    s.speed = () => Math.hypot(s.u, s.v);
    s.pose = () => ({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch * 1.0, roll: s.roll * 1.0, steer: s.steer, spin: s.spin });
    return s;
  }

  window.Demo.Cars = { T, ready, make, stage, drop, waiting, sim, curve, surface, shared, LIGHT, SUN, SLIP_ANGLE, get info() { return info; }, get geometry() { return geometry; }, shadowMaterial };
})();
