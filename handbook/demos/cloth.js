// Hanging cloth. All lengths are measured in world space before projecting the mesh.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp } = U;
  const cols = 21, rows = 11, spacing = 20, hz = 120;
  const byDepth = (a, b) => a.depth - b.depth;

  function weave() {
    const points = [], edges = [], diagonals = [], bends = [], faces = [];
    // Start with a pleat. Every segment still has its full rest length.
    const profile = [0];
    for (let i = 1; i < cols; i++) {
      const dz = 17 * Math.cos((i - .5) * Math.PI / 5);
      profile.push(profile[i - 1] + Math.sqrt(spacing * spacing - dz * dz));
    }
    for (let j = 0; j < rows; j++) {
      let z = 0;
      for (let i = 0; i < cols; i++) {
        if (i) z += 17 * Math.cos((i - .5) * Math.PI / 5);
        const x = profile[i] - profile[10], y = j * spacing;
        const w = j === 0 && i % 10 === 0 ? 0 : 1;
        const a = { x, y, z, oldX: x, oldY: y, oldZ: z, w, col: i, row: j };
        const k = points.length;
        points.push(a);
        if (i) edges.push({ a, b: points[k - 1], rest: spacing });
        if (j) edges.push({ a, b: points[k - cols], rest: spacing });
        if (i > 1) bends.push({ a, b: points[k - 2], rest: 2 * spacing });
        if (j > 1) bends.push({ a, b: points[k - 2 * cols], rest: 2 * spacing });
        if (!i || !j) continue;
        const left = points[k - 1], up = points[k - cols], corner = points[k - cols - 1];
        diagonals.push({ a, b: corner, rest: spacing * Math.SQRT2 });
        const diamond = Math.abs(i - 10.5) + Math.abs(j - 5.5);
        const dye = diamond === 3 || j === 10 || i === 1 || i === 20 ? 1 : diamond <= 1 ? 2 : 0;
        faces.push({ a: corner, b: up, c: a, dye }, { a: corner, b: a, c: left, dye });
      }
    }
    const dyes = [C.teal, C.yellow, C.ink].map(tint =>
      Array.from({ length: 32 }, (_, i) => U.mix(C.bg, tint, .26 + .74 * i / 31)));
    return { points, edges, diagonals, bends, faces, dyes, ticks: 0, budget: 0, grab: null };
  }

  function project(links, strength) {
    for (const { a, b, rest } of links) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-8 || a.w + b.w === 0) continue;
      const move = strength * (1 - rest / d) / (a.w + b.w);
      a.x += a.w * move * dx; a.y += a.w * move * dy; a.z += a.w * move * dz;
      b.x -= b.w * move * dx; b.y -= b.w * move * dy; b.z -= b.w * move * dz;
    }
  }

  function step(s, p, mouse) {
    const t = ++s.ticks / hz;
    const wind = p.wind * Math.sin(2.4 * t);
    for (const a of s.points) {
      if (!a.w) continue;
      const { x, y, z } = a;
      a.x += .987 * (x - a.oldX) + wind / (hz * hz);
      a.y += .987 * (y - a.oldY) + 850 / (hz * hz);
      a.z += .987 * (z - a.oldZ) + p.wind * Math.sin(3 * t - a.col * .5 - a.row * .23) / (hz * hz);
      a.oldX = x; a.oldY = y; a.oldZ = z;
    }
    for (let pass = 0; pass < p.passes; pass++) {
      if (p.bend) project(s.bends, .22);
      if (p.brace) project(s.diagonals, 1);
      project(s.edges, 1);
      if (s.grab) {
        // Move in the camera plane. Limit the correction for fast pointer motion.
        const a = s.grab;
        const pull = clamp(mouse.x - 320 - a.x * s.cos - a.z * s.sin, -12, 12);
        a.x += pull * s.cos * .32;
        a.z += pull * s.sin * .32;
        a.y += .32 * clamp(mouse.y - 64 - a.y, -12, 12);
      }
    }
  }

  function error(links) {
    let worst = 0;
    for (const { a, b, rest } of links) {
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      worst = Math.max(worst, Math.abs(d / rest - 1));
    }
    return (100 * worst).toFixed(1) + '%';
  }

  function paint(c, s, p) {
    U.world(c, 0, 28, 640, 294, { theme: 'dusk', line: 266, ground: true });
    const span = 246 * s.cos;
    U.shape(c, 320 - span, 51, span * 2, 7, C.ink, C.bg);
    for (const a of s.points) {
      a.sx = 320 + a.x * s.cos + a.z * s.sin;
      a.sy = 64 + a.y;
      a.depth = a.z * s.cos - a.x * s.sin;
    }
    for (const f of s.faces) f.depth = f.a.depth + f.b.depth + f.c.depth;
    s.faces.sort(byDepth);
    for (const { a, b, c: d, dye } of s.faces) {
      // Light each side of the fabric using the triangle normal.
      const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
      const u = d.x - a.x, v = d.y - a.y, w = d.z - a.z;
      const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
      const light = Math.abs(-.58 * nx - .32 * ny + .75 * nz) / (Math.hypot(nx, ny, nz) || 1);
      c.fillStyle = s.dyes[dye][Math.round(31 * light)];
      c.beginPath(); c.moveTo(a.sx, a.sy); c.lineTo(b.sx, b.sy); c.lineTo(d.sx, d.sy); c.closePath();
      c.fill();
      c.strokeStyle = c.fillStyle; c.lineWidth = 1; c.stroke();
      c.beginPath(); c.moveTo(a.sx, a.sy); c.lineTo(b.sx, b.sy); c.lineTo(d.sx, d.sy);
      if (p.brace) c.closePath();
      c.strokeStyle = C.bg + '44'; c.lineWidth = .7; c.stroke();
    }
    for (const a of s.points) if (!a.w) U.shape(c, a.sx - 5, 48, 10, 21, C.accent, C.bg);
    if (s.grab) U.circle(c, s.grab.sx, s.grab.sy, 7, C.accent, C.ink);
  }

  define('cloth-simulation', {
    h: 330, fidelity: 'live-sim', tip: 'Drag the hem upward and turn the view to see the folds',
    hint: 'Three pins hold a gathered sheet. Turn off diagonal threads to let the squares skew. Bend resistance connects points two edges apart. The readout shows the largest length errors in 3D. The sheet can pass through itself.',
    params: [
      { k: 'brace', type: 'bool', label: 'Diagonal threads', v: true },
      { k: 'bend', type: 'bool', label: 'Bend resistance', v: true },
      { k: 'wind', label: 'Wind', min: 0, max: 900, step: 50, v: 450 },
      { k: 'passes', label: 'Constraint passes', min: 1, max: 9, step: 1, v: 4 },
      { k: 'angle', label: 'View angle', min: -75, max: 75, step: 1, v: 18, unit: '°' },
    ],
    init: weave,
    update(s, dt, p, { mouse }) {
      s.cos = Math.cos(p.angle * Math.PI / 180);
      s.sin = Math.sin(p.angle * Math.PI / 180);
      if (!mouse.down && !mouse.clicked) s.grab = null;
      else if (!s.grab) {
        let best = Infinity;
        for (const a of s.points) {
          if (!a.w) continue;
          const d = Math.hypot(mouse.x - 320 - a.x * s.cos - a.z * s.sin, mouse.y - 64 - a.y);
          if (d < best) { best = d; s.grab = a; }
        }
      }
      s.budget += dt * hz;
      while (s.budget >= 1) { step(s, p, mouse); s.budget--; }
    },
    draw(c, s, p, w, h) {
      U.clear(c, h);
      const verdict = 'Max error  ·  edge ' + error(s.edges) + '  ·  diagonal ' + error(s.diagonals);
      U.lanes(c, h, [{ label: '3D cloth  ·  120 Hz', verdict }], () => paint(c, s, p));
    },
  });
})();
