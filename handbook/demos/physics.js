// The same initial conditions and the same amount of solver work on both sides.
(() => {
  const { U, define } = window.Demo;
  const { C } = U, omega = 2 * Math.PI, k = omega ** 2;

  function integrate(b, h, method) {
    const a = -k * b.x;
    if (method === 'Explicit Euler') {
      b.x += b.v * h;
      b.v += a * h;
    } else if (method === 'Semi-implicit Euler') {
      b.v += a * h;
      b.x += b.v * h;
    } else {
      b.x += b.v * h + 0.5 * a * h * h;
      b.v += 0.5 * (a - k * b.x) * h;
    }
    b.path.push(b.x);
    b.energy = b.x ** 2 + b.v ** 2 / k;
  }

  define('integrators', {
    tip: 'Pull either cart and release to set both amplitudes',
    h: 360, hint: 'No motor, no friction. The cart should stay between the two marks. The trace records displacement on the same scale in both lanes.',
    params: [{ k: 'hz', label: 'Physics rate', min: 15, max: 120, step: 5, unit: ' Hz', v: 60, reset: true },
      { k: 'method', label: 'Compare with', type: 'select', options: ['Semi-implicit Euler', 'Velocity Verlet'], v: 'Semi-implicit Euler', reset: true }],
    init: () => ({ t: 0, steps: 0, peak: 3.3, carts: [0, 1].map(() => ({ x: 1, v: 0, energy: 1, path: [1] })) }),
    update(s, dt, P, I) {
      if (I.mouse.down || I.mouse.clicked) {
        Object.assign(s, this.init(), { stop: 0 });
        const start = U.clamp((I.mouse.x - 190) * s.peak / 136, -2.8, 2.8);
        for (const b of s.carts) {
          b.x = Math.abs(start) < 0.05 ? 0.05 : start;
          b.start = b.x; b.energy = b.x ** 2;
          b.path = [b.x];
        }
        return;
      }
      s.t += dt;
      if (s.t > 5.8 || (s.stop && s.t - s.stop > 1)) Object.assign(s, this.init(), { stop: 0 });
      while (!s.stop && s.steps < Math.floor(Math.min(5, s.t) * P.hz)) {
        integrate(s.carts[0], 1 / P.hz, 'Explicit Euler');
        integrate(s.carts[1], 1 / P.hz, P.method);
        s.peak = Math.max(s.peak, Math.abs(s.carts[0].x));
        if (s.peak > 8) s.stop = s.t;
        s.steps++;
      }
    },
    draw(c, s, P, W, H) {
      U.clear(c, H);
      U.lanes(c, H, s.carts.map((b, i) => {
        const ratio = b.energy / (b.start || 1) ** 2;
        const change = Math.round((ratio - 1) * 1000) / 10, verlet = P.method === 'Velocity Verlet';
        return { label: i ? verlet ? 'Verlet · average both accelerations' : 'semi-implicit Euler · new velocity' : 'explicit Euler · old velocity',
          verdict: ratio > 10 ? `energy ×${ratio.toFixed(1)}` : `energy ${change >= 0 ? '+' : ''}${change.toFixed(1)}%`, good: !!i,
          caption: i ? verlet ? 'using the force at both ends keeps the peaks almost level' : 'updating velocity first keeps the energy oscillating near its initial value' : 'moving first adds energy at every step, even on the way back' };
      }), (ctx, w, h, i) => {
        const scale = 136 / s.peak, plot = 60 / s.peak;
        const b = s.carts[i], color = i ? C.good : C.bad, y = 140, x = 190 + b.x * scale;
        U.world(ctx, 0, 28, 382, h - 28, { theme: 'lab', line: y - 28, ground: true });
        for (const mark of [190 - scale * (b.start || 1), 190 + scale * (b.start || 1)]) {
          ctx.fillStyle = C.mute;
          for (let py = 52; py < y; py += 8) ctx.fillRect(mark - 1, py, 2, 4);
          ctx.fillStyle = C.ink; ctx.fillRect(mark - 4, y, 8, 6);
        }
        U.wall(ctx, 0, 78, 20, 62, C.mute);
        const points = [[20, 118]];
        for (let j = 0; j < 16; j++) points.push([24 + (x - 50) * j / 15, 118 + (j % 2 ? 9 : -9)]);
        points.push([x - 20, 118]);
        U.curve(ctx, points, C.info, 3);
        ctx.fillStyle = C.line; ctx.fillRect(x - 22, 114, 44, 16);
        ctx.fillStyle = color; ctx.fillRect(x - 22, 114, 44, 6);
        for (const dx of [-14, 14]) { U.planet(ctx, x + dx, 134, 6, C.mute); ctx.fillStyle = C.bg; ctx.fillRect(x + dx - 2, 132, 4, 4); }
        const beyond = Math.abs(b.x) > 3.16;
        U.hero(ctx, x, 114, { h: 42, color, face: b.v < 0 ? -1 : 1, hurt: beyond, lean: U.clamp(b.x / 10, -0.3, 0.3) });
        if (beyond) U.burst(ctx, x + Math.sign(b.x) * 23, 103, 12, C.accent, 7, s.t);
        const mid = 98, left = 400;
        ctx.fillStyle = C.line; ctx.fillRect(left, mid, 228, 1);
        for (const y0 of [mid - plot, mid + plot]) for (let j = left; j < 628; j += 8) ctx.fillRect(j, y0, 4, 1);
        for (let j = 1; j < b.path.length; j++) {
          const px = left + j * 45 / P.hz, py = index => mid - b.path[index] * plot;
          U.pixelLine(ctx, px - 45 / P.hz, py(j - 1), px, py(j), color, 2);
        }
      });
    },
  });

  const links = 13, length = 10;
  function rope(mass) {
    const nodes = Array.from({ length: links + 1 }, (_, j) => ({
      x: 160 - j * length * Math.sin(1.05), y: 54 + j * length * Math.cos(1.05),
      vx: 0, vy: 0, weight: j === 0 ? 0 : j === links ? 1 / mass : 1,
    }));
    return { nodes, peak: 0 };
  }
  function solve(chain, dt, passes) {
    const { nodes } = chain;
    for (const p of nodes) {
      if (!p.weight) continue;
      p.ox = p.x; p.oy = p.y;
      p.vy += dt * 900;
      p.x += dt * p.vx; p.y += dt * p.vy;
    }
    for (let pass = 0; pass < passes; pass++) for (let j = 1; j <= links; j++) {
      const a = nodes[j - 1], b = nodes[j], dx = b.x - a.x, dy = b.y - a.y;
      const correction = (1 - length / (Math.hypot(dx, dy) || 1)) / (a.weight + b.weight);
      a.x += dx * correction * a.weight; a.y += dy * correction * a.weight;
      b.x -= dx * correction * b.weight; b.y -= dy * correction * b.weight;
    }
    let total = 0;
    for (let j = 1; j <= links; j++) {
      const p = nodes[j], a = nodes[j - 1];
      p.vx = (p.x - p.ox) / dt; p.vy = (p.y - p.oy) / dt;
      total += Math.hypot(p.x - a.x, p.y - a.y);
    }
    chain.peak = Math.max(chain.peak, total / (links * length) - 1);
  }

  define('constraint-solvers', {
    h: 342, tip: 'Click to release both weights again',
    hint: 'Same number of passes per frame. The dotted arc is the reach of an unstretched rope. Hot links have stretched the most.',
    params: [{ k: 'budget', label: 'Passes per frame', min: 2, max: 12, step: 1, v: 4, reset: true },
      { k: 'mass', label: 'Weight at the end', min: 1, max: 20, step: 1, v: 15, unit: '×', reset: true }],
    init: P => ({ t: 0, acc: 0, ropes: [rope(P.mass), rope(P.mass)] }),
    update(s, dt, P, I) {
      if (I.mouse.clicked || s.t > 5.4) Object.assign(s, this.init(P));
      s.t += dt; s.acc += dt;
      while (s.acc >= 1 / 60) {
        s.acc -= 1 / 60;
        solve(s.ropes[0], 1 / 60, P.budget);
        for (let j = 0; j < P.budget; j++) solve(s.ropes[1], 1 / (60 * P.budget), 1);
      }
    },
    draw(c, s, P, W, H) {
      U.clear(c, H);
      U.pair(c, H, s.ropes.map((chain, i) => ({
        label: i ? `${P.budget} substeps · 1 pass each` : `1 step · ${P.budget} passes`, good: !!i,
        verdict: `peak stretch ${(100 * chain.peak).toFixed(1)}%`,
        caption: i ? 'correcting after each small move catches the stretch early' : 'the heavy ball travels a whole frame before the first correction',
      })), (ctx, w, top, base, i) => {
        const { nodes } = s.ropes[i];
        U.world(ctx, 0, top, w, base - top, { theme: 'castle', ground: true, line: base - top - 22 });
        U.torch(ctx, 38, 94, s.t); U.torch(ctx, 282, 94, s.t + 1);
        U.wall(ctx, 122, top, 76, 18, C.mute);
        for (let j = -18; j <= 18; j++) {
          ctx.fillStyle = C.mute;
          ctx.fillRect(Math.round(160 + 130 * Math.sin(j / 16)), Math.round(54 + 130 * Math.cos(j / 16)), 3, 3);
        }
        for (let j = 1; j <= links; j++) {
          const a = nodes[j - 1], b = nodes[j], strain = Math.hypot(b.x - a.x, b.y - a.y) / length - 1;
          U.pixelLine(ctx, a.x, a.y, b.x, b.y, strain > 0.08 ? C.bad : strain > 0.03 ? C.accent : C.info, 4);
          ctx.fillStyle = C.ink; ctx.fillRect(Math.round(a.x) - 3, Math.round(a.y) - 3, 6, 6);
        }
        U.planet(ctx, 160, 52, 8, C.mute);
        const p = nodes[links], radius = 12 + Math.round(P.mass / 3);
        U.planet(ctx, p.x, p.y, radius + 2, C.bg);
        U.planet(ctx, p.x, p.y, radius, i ? C.good : C.bad);
        U.prop(ctx, 'bolt', p.x, p.y + 7, 16);
      });
    },
  });
})();
