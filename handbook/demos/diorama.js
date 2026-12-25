// Small props share unit geometry. Bake static groups into a single vertex-colored mesh.
(() => {
  const { GL, U } = Demo;
  const { T } = GL,
    { C, themes } = U;
  if (!T) return;

  const paint = {
    snow: '#f8f6ea',
    steel: '#aeb8b4',
    visor: '#182539',
    enamel: '#e98033',
    brass: '#f3bd68',
    wood: '#b9834f',
    bark: '#603b32',
    slate: '#53536b',
    stone: '#918da1',
    ivy: '#327362',
    pine: '#195458',
    tip: '#77aa67',
    key: '#ffe2ad',
    fill: '#c7e4ff',
    bounce: '#a08cae',
    ember: '#ff7547',
  };
  const cache = new Map();
  const keep = (key, make) => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  };
  const cube = new T.BoxGeometry();
  const boulder = new T.DodecahedronGeometry(0.5);
  const cone = new T.ConeGeometry(0.5, 1, 7);
  const lit = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  class Batch {
    positions = [];
    normals = [];
    colors = [];
    add(geometry, color, x, y, z, w = 1, h = w, d = w, yaw = 0, roll = 0) {
      const { position, normal, color: tint } = geometry.attributes;
      const rotation = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, roll));
      const transform = new T.Matrix4().compose(new T.Vector3(x, y, z), rotation, new T.Vector3(w, h, d));
      const normalMatrix = new T.Matrix3().getNormalMatrix(transform);
      const rgb = new T.Color(color),
        v = new T.Vector3();
      const count = geometry.index?.count ?? position.count;
      for (let i = 0; i < count; i++) {
        const k = geometry.index ? geometry.index.getX(i) : i;
        v.fromBufferAttribute(position, k).applyMatrix4(transform);
        this.positions.push(v.x, v.y, v.z);
        v.fromBufferAttribute(normal, k).applyNormalMatrix(normalMatrix);
        this.normals.push(v.x, v.y, v.z);
        if (tint) this.colors.push(tint.getX(k) * rgb.r, tint.getY(k) * rgb.g, tint.getZ(k) * rgb.b);
        else this.colors.push(rgb.r, rgb.g, rgb.b);
      }
      return this;
    }
    box(...args) {
      return this.add(cube, ...args);
    }
    prop(model, x, y, z, size = 1, yaw = 0) {
      return this.add(model, 0xffffff, x, y, z, size, size, size, yaw);
    }
    geometry() {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
      return geo;
    }
    build(scene, material = lit) {
      return place(scene, this.geometry(), 0, 0, 0, 1, 0, material);
    }
  }
  function place(scene, geometry, x = 0, y = 0, z = 0, size = 1, yaw = 0, material = lit) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    mesh.rotation.y = yaw;
    scene.add(mesh);
    return mesh;
  }
  function robot(color = paint.enamel) {
    return keep('robot' + color, () => {
      const { snow, steel, visor } = paint,
        b = new Batch();
      b.box(color, 0, 0.36, 0, 0.41, 0.28, 0.33);
      b.box(steel, 0, 0.51, 0, 0.35, 0.11, 0.27);
      b.box(snow, 0, 0.73, 0, 0.7, 0.44, 0.51);
      b.box(snow, 0, 0.965, 0, 0.56, 0.07, 0.44);
      b.box(visor, 0, 0.743, 0.26, 0.58, 0.27, 0.05);
      b.box(visor, 0, 0.36, 0.17, 0.22, 0.11, 0.03);
      b.box(C.yellow, 0, 0.36, 0.19, 0.12, 0.045, 0.02);
      for (const side of [-1, 1]) {
        b.box(color, side * 0.13, 0.75, 0.294, 0.067, 0.145, 0.025);
        b.box(steel, side * 0.355, 0.72, 0, 0.056, 0.2, 0.16);
        b.box(color, side * 0.273, 0.37, 0, 0.115, 0.21, 0.22);
        b.box(visor, side * 0.27, 0.24, 0.035, 0.12, 0.1, 0.19);
        b.box(visor, side * 0.122, 0.14, 0, 0.13, 0.22, 0.16);
        b.box(color, side * 0.122, 0.065, 0.045, 0.165, 0.13, 0.26);
      }
      return b.geometry();
    });
  }
  function brute() {
    return keep('brute', () => {
      const { ember, visor, key, bark } = paint,
        b = new Batch();
      b.box(bark, 0, 0.37, 0, 0.6, 0.46, 0.37);
      b.box(ember, 0, 0.65, 0, 0.72, 0.44, 0.47);
      b.box(visor, 0, 0.514, 0.24, 0.46, 0.09, 0.04);
      for (const s of [-1, 1]) {
        b.box(ember, 0.38 * s, 0.34, 0, 0.18, 0.33, 0.32);
        b.box(visor, 0.38 * s, 0.17, 0.025, 0.18, 0.13, 0.29);
        b.box(visor, 0.18 * s, 0.09, 0.05, 0.2, 0.18, 0.3);
        b.box(visor, 0.19 * s, 0.69, 0.24, 0.145, 0.095, 0.05, 0, 0.23 * s);
        b.box(C.yellow, 0.18 * s, 0.68, 0.27, 0.06, 0.044, 0.02);
        b.box(key, 0.14 * s, 0.54, 0.27, 0.067, 0.094, 0.02);
        b.box(key, 0.31 * s, 0.882, 0, 0.108, 0.26, 0.14, 0, -0.43 * s);
      }
      return b.geometry();
    });
  }
  function pine(snow = false) {
    return keep('pine' + snow, () => {
      const b = new Batch().box(paint.bark, 0, 0.16, 0, 0.085, 0.32, 0.085);
      [paint.pine, paint.ivy, snow ? themes.snow.ground[0] : paint.tip].forEach((color, i) => {
        const width = 0.59 - i * 0.104;
        b.add(cone, color, 0, 0.408 + i * 0.182, 0, width, 0.46, width, 0.43 * i);
      });
      return b.geometry();
    });
  }
  function rock(b, x, y, z, size, color = paint.stone) {
    b.add(boulder, color, x, y + 0.22 * size, z, size, 0.78 * size, 0.89 * size, x, 0.24);
  }
  function crate() {
    return keep('crate', () => {
      const b = new Batch().box(paint.bark, 0, 0.5, 0, 0.94, 0.95, 0.94);
      for (const s of [-1, 1]) {
        b.box(paint.wood, 0, 0.5 + 0.42 * s, 0, 1, 0.16, 1);
        b.box(paint.wood, 0.405 * s, 0.5, 0, 0.145, 0.7, 0.976);
        b.box(paint.brass, 0, 0.5, 0.48 * s, 0.115, 0.89, 0.04, 0, 0.78 * s);
        b.box(paint.brass, 0, 0.5, 0.481 * s, 0.115, 0.89, 0.04, 0, -0.78 * s);
        b.box(paint.wood, 0, 0.981, 0.28 * s, 0.85, 0.05, 0.06);
      }
      return b.geometry();
    });
  }
  function lantern(color = paint.key) {
    return keep('lantern' + color, () => {
      const b = new Batch().box(paint.bark, 0, 0.32, 0, 0.071, 0.64, 0.071);
      b.box(paint.slate, 0, 0.055, 0, 0.25, 0.11, 0.25);
      b.box(paint.brass, 0, 0.616, 0, 0.265, 0.08, 0.265);
      b.box(color, 0, 0.758, 0, 0.203, 0.22, 0.203);
      b.box(paint.visor, 0, 0.9, 0, 0.29, 0.074, 0.29);
      b.add(cone, paint.ember, 0, 0.96, 0, 0.253, 0.115, 0.253);
      return b.geometry();
    });
  }
  function island(b, x, y, z, w, d, theme = 'dusk') {
    const [top, grass, soil, light, shade] = themes[theme].ground;
    b.box(soil, x, y - 0.39, z, w - 0.18, 0.56, d - 0.18);
    b.box(grass, x, y - 0.134, z, w, 0.23, d);
    b.box(top, x, y - 0.03, z, w + 0.02, 0.06, d + 0.02);
    const rng = U.rng(32);
    for (let k = 0; k < Math.ceil(w * 1.5); k++) {
      const px = x - w / 2 + 0.36 + k * 0.655;
      b.box(k % 3 === 0 ? shade : light, px, y - 0.54, z + d / 2 - 0.35, 0.63, 0.34 + rng() * 0.58, 0.6);
      b.box(grass, px, y - 0.215, z + d / 2, 0.32 + rng() * 0.25, 0.1 + rng() * 0.23, 0.055);
    }
  }
  function grove(b, span, z, theme = 'dusk', height = 3) {
    const rng = U.rng(52);
    for (let i = 0; i < 24; i++) {
      const x = (i / 23 - 0.5) * span,
        depth = z - rng() * 1.8;
      b.prop(pine(theme === 'snow'), x, 0, depth, height * (0.4 + 0.72 * rng()), x);
      rock(b, x, 0, depth + 0.62, 0.17 + 0.5 * rng());
    }
  }
  function sky(theme = 'dusk', aspect = 3.5) {
    return keep('sky' + theme + aspect, () => {
      const paint = (c, w, h) => U.world(c, 0, 0, w, h, { theme, line: h, seed: 6 });
      const texture = GL.canvasTex(Math.round(240 * aspect), 240, paint, { nearest: true, mips: false });
      // Scenes hold on to this texture, so it is painted again in place once the art is there.
      Demo.art.settled().then(() => { const { image } = texture; paint(image.getContext('2d'), image.width, image.height); texture.needsUpdate = true; });
      return texture;
    });
  }
  function stage(theme = 'dusk', aspect, near = 11, far = 38) {
    const scene = new T.Scene();
    scene.background = sky(theme, aspect);
    scene.fog = new T.Fog(themes[theme].sky[2], near, far);
    const sun = new T.DirectionalLight(paint.key, 2.38);
    sun.position.set(-4, 7, 3);
    const fill = new T.HemisphereLight(paint.fill, paint.bounce, 1.94);
    scene.add(sun, fill);
    return { scene, sun, fill };
  }
  function shadow(scene, x, z, width, depth = width, y = 0.008) {
    const material = keep(
      'shadow',
      () =>
        new T.MeshBasicMaterial({
          map: GL.canvasTex(64, 64, (c) => {
            const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
            g.addColorStop(0, paint.visor + 'b0');
            g.addColorStop(0.52, paint.visor + '75');
            g.addColorStop(1, paint.visor + '00');
            c.fillStyle = g;
            c.fillRect(0, 0, 64, 64);
          }),
          transparent: true,
          depthWrite: false,
        }),
    );
    const mesh = place(
      scene,
      keep('plane', () => new T.PlaneGeometry().rotateX(-Math.PI / 2)),
      x,
      y,
      z,
      1,
      0,
      material,
    );
    mesh.scale.set(width, 1, depth);
    return mesh;
  }
  function dispose(scene) {
    if (!scene) return;
    const shared = new Set([...cache.values(), lit]);
    const release = (obj) => {
      if (obj && !shared.has(obj)) {
        obj.dispose();
        shared.add(obj);
      }
    };
    scene.traverse((o) => {
      release(o.geometry);
      release(o.material?.map);
      release(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
  }
  Demo.Diorama = {
    Batch,
    paint,
    lit,
    place,
    robot,
    brute,
    pine,
    rock,
    crate,
    lantern,
    island,
    grove,
    sky,
    stage,
    shadow,
    dispose,
  };
})();
