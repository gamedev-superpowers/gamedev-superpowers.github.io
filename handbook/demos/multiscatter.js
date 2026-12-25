// Multiple-scattering energy compensation: a rough metal in a white furnace, with and without the added lobe.
// The directional albedo E(mu) is integrated numerically for GGX (single scattering), then the Kulla-Conty lobe is built from it.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp } = U;
  const { sqrt, cos, max, min, PI, round } = Math;
  const HEADER = 28, FOOTER = 12;
  const N = 33; // table nodes in mu = cos(theta)
  const MU = Array.from({ length: N }, (_, k) => max(0.02, k / (N - 1)));
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const ink = rgb(C.ink);
  const METALS = {
    'Neutral mirror': [1, 1, 1],
    'Warm tinted metal': [1, 0.78, 0.4], // an illustrative tint, not a measured metal
    'Dark neutral metal': [0.5, 0.5, 0.5],
  };
  const FRESNEL = ['Corrected (appendix)', 'Original slides', 'Left out'];
  const pct = (x) => round(100 * x) + '%';

  // GGX with alpha = roughness^2, height-correlated Smith visibility, Schlick Fresnel.
  const visibility = (nv, nl, a2) => 0.5 / (nl * sqrt(nv * nv * (1 - a2) + a2) + nv * sqrt(nl * nl * (1 - a2) + a2));
  const schlick = (f, c) => f + (1 - f) * (1 - c) ** 5;

  // Integrate the lobe over all light directions for one view direction. Sample the half vector with
  // pdf D(h) n.h, so D cancels and the Jacobian 4 v.h / n.h remains. out[0] is Fresnel = 1, out[1..3] are per channel.
  function albedo(nv, rough, f0, out) {
    const vx = sqrt(1 - nv * nv), a2 = max(0.045, rough) ** 4, S = 1024;
    let e = 0, r = 0, g = 0, b = 0;
    for (let k = 0; k < S; k++) {
      const u = (k + 0.5) / S, nh = sqrt((1 - u) / (1 + (a2 - 1) * u));
      const vh = vx * sqrt(1 - nh * nh) * cos(k * 2.39996323) + nv * nh;
      const nl = 2 * vh * nh - nv;
      if (nl <= 0 || vh <= 0) continue;
      const w = visibility(nv, nl, a2) * nl * 4 * vh / nh;
      e += w; r += w * schlick(f0[0], vh); g += w * schlick(f0[1], vh); b += w * schlick(f0[2], vh);
    }
    out[0] = min(1, e / S); out[1] = r / S; out[2] = g / S; out[3] = b / S;
  }

  // Build E(mu), the Fresnel-weighted albedo per channel, E_avg and the Fresnel factor of the added lobe.
  function bake(rough, f0, mode) {
    const E = [], EF = [[], [], []], tmp = [0, 0, 0, 0];
    MU.forEach((mu) => {
      albedo(min(0.9999, mu), rough, f0, tmp);
      E.push(tmp[0]); for (let c = 0; c < 3; c++) EF[c].push(min(tmp[0], tmp[c + 1]));
    });
    // E_avg = 2 * integral of E(mu) mu dmu, by the trapezoid rule on the table nodes
    let sum = 0;
    for (let k = 1; k < N; k++) sum += 0.5 * (E[k] * MU[k] + E[k - 1] * MU[k - 1]) * (MU[k] - MU[k - 1]);
    const Eavg = 2 * sum;
    // F_avg = 2 * integral of Schlick Fresnel mu dmu = F0 + (1 - F0) / 21 exactly
    const Favg = f0.map((f) => f + (1 - f) / 21);
    // Corrected: F^2 E / (1 - F (1 - E)). Original slides: F E / (1 - F (1 - E)). Left out: the Fresnel = 1 lobe as is.
    const Fms = Favg.map((f) => (mode === FRESNEL[2] ? 1 : (mode === FRESNEL[1] ? f : f * f) * Eavg / (1 - f * (1 - Eavg))));
    return { E, EF, Eavg, Favg, Fms };
  }

  const look = (arr, mu) => {
    const t = clamp((mu - MU[0]) / (1 - MU[0]), 0, 1) * (N - 1), i = min(N - 2, t | 0), f = t - i;
    return arr[i] + (arr[i + 1] - arr[i]) * f;
  };

  // The added lobe's own directional albedo, integrated on a finer grid than the table:
  // 2 pi * integral of (1-E(mu_o))(1-E(mu_i)) / (pi (1-E_avg)) mu_i dmu_i. Equals 1-E(mu_o) when Fresnel is 1.
  function lobeReturn(T, mu) {
    let s = 0; const n = 200;
    for (let k = 0; k < n; k++) { const mi = (k + 0.5) / n; s += (1 - look(T.E, mi)) * mi / n; }
    return 2 * (1 - look(T.E, mu)) * s / max(1e-6, 1 - T.Eavg);
  }

  function paint(S, T, P) {
    const R = 56, size = 2 * R, sum = [0, 0];
    let count = 0;
    for (let i = 0; i < 2; i++) {
      const d = S.discs[i].data;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = (x + 0.5 - R) / R, v = (y + 0.5 - R) / R, z2 = 1 - u * u - v * v, j = (y * size + x) * 4;
        if (z2 <= 0) { d[j + 3] = 0; continue; }
        const z = sqrt(z2), miss = 1 - look(T.E, z);
        for (let c = 0; c < 3; c++) {
          const e = look(T.EF[c], z), total = i ? e + T.Fms[c] * miss : e;
          d[j + c] = ink[c] * sqrt(min(1, total));
          if (c === 1) sum[i] += total;
        }
        d[j + 3] = 255;
        if (!i) count++;
      }
      S.discs[i].put();
    }
    S.mean = [sum[0] / count, sum[1] / count];
  }

  function disc() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 112;
    const c = cv.getContext('2d'), img = c.createImageData(112, 112);
    return { cv, data: img.data, put() { c.putImageData(img, 0, 0); } };
  }

  define('multiscatter-energy', {
    h: 420, fidelity: 'live-sim',
    modelNote: 'Integrates the GGX single-scatter albedo numerically (1024 samples per angle) and builds the Kulla-Conty lobe from that table. It shows the energy balance only: there is no multiple-bounce reference to compare against, the Fresnel factor is the slides\u2019 average-Fresnel approximation, and the tinted metal is a made-up tint.',
    tip: 'Hover the lower plot to pick a viewing angle',
    hint: 'A metal sphere sits in a uniform white room, so a lossless surface would look exactly as bright as the room and vanish. Left disc: one bounce off GGX microfacets only. Right disc: the same surface plus the extra lobe built from the missing energy. Lower left: for each viewing angle, the single-bounce reflectance E, the light the extra lobe adds, and their sum. Lower right: the shape of that added lobe, which pulls light from the directions where single scattering loses the most. Try the neutral mirror first: the right disc should disappear into the room. Then switch to the tinted metal and change the Fresnel factor.',
    params: [
      { k: 'rough', label: 'Roughness', min: 0.05, max: 1, step: 0.01, v: 0.85 },
      { k: 'metal', label: 'Metal', type: 'select', options: Object.keys(METALS), v: 'Neutral mirror' },
      { k: 'fres', label: 'Fresnel factor on the added lobe', type: 'select', options: FRESNEL, v: FRESNEL[0] },
    ],
    init: () => ({ t: 0, key: '', discs: [disc(), disc()], T: null, mean: [0, 0], mu: 0.5 }),
    update(S, dt, P, I) {
      S.t += dt;
      const key = [P.rough, P.metal, P.fres].join('|');
      if (key !== S.key) {
        S.key = key;
        S.T = bake(P.rough, METALS[P.metal], P.fres);
        paint(S, S.T, P);
      }
      const m = I.mouse;
      if (m.inside && m.y > 210 + HEADER && m.x < 360) S.mu = clamp((m.x - 52) / 290, 0.02, 1);
      else S.mu = 0.5 + 0.46 * Math.sin(S.t * 0.6);
    },
    draw(ctx, S, P, W, H) {
      U.clear(ctx, H);
      const T = S.T, mu = S.mu, f0 = METALS[P.metal];
      const neutral = f0[0] === 1;
      const missing = 1 - look(T.E, mu), added = lobeReturn(T, mu);
      const fix = neutral ? Math.abs(added - missing) < 0.02 : S.mean[1] <= 1.0001;
      U.lanes(ctx, H, [
        {
          label: 'White furnace, ' + P.metal.toLowerCase() + ', roughness ' + P.rough.toFixed(2),
          good: S.mean[1] <= 1.0001, verdict: 'Mean ' + pct(S.mean[0]) + ' \u2192 ' + pct(S.mean[1]),
          caption: 'a sphere in a uniform white room; mean is the green channel averaged over the disc, where 100% would match the room. Left: GGX with one bounce. Right: the same lobe plus the added multiple-scattering lobe',
        },
        {
          label: 'Added lobe at \u03BC = ' + mu.toFixed(2),
          good: fix, verdict: 'Missing ' + missing.toFixed(2) + ' \u00B7 lobe returns ' + added.toFixed(2),
          caption: 'for the chosen viewing angle: the single-bounce reflectance (blue), the energy it misses, and what the added lobe returns before its Fresnel factor, integrated on a finer grid than the table. With Fresnel = 1 the two match; the green area is the lobe after the Fresnel factor',
        },
      ], (c, w, h, i) => {
        if (i === 0) {
          // furnace backdrop and discs
          c.fillStyle = C.ink; c.fillRect(0, HEADER, 360, h - HEADER - FOOTER);
          c.fillStyle = C.bg2; c.fillRect(360, HEADER, w - 360, h - HEADER - FOOTER);
          c.imageSmoothingEnabled = true;
          [0, 1].forEach((k) => {
            const cx = 96 + 168 * k, cy = HEADER + 78;
            c.drawImage(S.discs[k].cv, cx - 72, cy - 72, 144, 144);
            c.setLineDash([3, 4]); c.strokeStyle = '#0d141355'; c.lineWidth = 1;
            c.beginPath(); c.arc(cx, cy, 72, 0, 2 * PI); c.stroke(); c.setLineDash([]);
            U.tag(c, cx, HEADER + 14, k ? 'With added lobe' : 'Single bounce', k ? C.good : C.blue);
          });
          const lines = [
            ['E avg', T.Eavg.toFixed(3), 'cosine-weighted mean of E'],
            ['F avg', T.Favg[1].toFixed(3), 'green channel'],
            ['F ms', T.Fms[1].toFixed(3), 'factor on the lobe'],
            ['Gap', pct(1 - S.mean[0]) + ' \u2192 ' + pct(max(0, 1 - S.mean[1])), 'below the room, green; a tint absorbs some'],
          ];
          lines.forEach(([k, v, note], r) => {
            const y = HEADER + 28 + r * 28;
            U.text(c, k, 376, y, C.mute, 10.5, 'left', U.MONO);
            U.text(c, v, 438, y, C.ink, 12.5, 'left', U.MONO);
            U.text(c, note, 376, y + 13, C.mute, 9.5);
          });
        } else {
          // left: albedo versus mu; right: shape of the added lobe
          const px = 52, pw = 290, top = HEADER + 20, ph = h - HEADER - FOOTER - 48, y = (v) => top + ph * (1 - v);
          U.text(c, 'reflectance', 12, top - 9, C.mute, 9.5);
          [0, 0.5, 1].forEach((g) => {
            c.fillStyle = C.grid; c.fillRect(px, y(g), pw, 1);
            U.text(c, g.toFixed(1), px - 8, y(g) + 4, C.mute, 9.5, 'right');
          });
          const X = (m) => px + pw * m;
          U.text(c, 'grazing, \u03BC = 0', px, top + ph + 14, C.mute, 9.5, 'left');
          U.text(c, '0.5', X(0.5), top + ph + 14, C.mute, 9.5, 'center');
          U.text(c, 'head-on, \u03BC = 1', px + pw, top + ph + 14, C.mute, 9.5, 'right');
          // stacked area: single bounce, then the added lobe on top
          const g = 1, ec = (m) => look(T.EF[g], m), tc = (m) => min(1.2, ec(m) + T.Fms[g] * (1 - look(T.E, m)));
          const steps = 72;
          c.beginPath(); c.moveTo(X(0), y(0));
          for (let s = 0; s <= steps; s++) { const m = s / steps; c.lineTo(X(m), y(ec(m))); }
          c.lineTo(X(1), y(0)); c.closePath(); c.fillStyle = C.blue + '55'; c.fill();
          c.beginPath();
          for (let s = 0; s <= steps; s++) { const m = s / steps; c.lineTo(X(m), y(ec(m))); }
          for (let s = steps; s >= 0; s--) { const m = s / steps; c.lineTo(X(m), y(tc(m))); }
          c.closePath(); c.fillStyle = C.good + '55'; c.fill();
          [[ec, C.blue], [tc, C.good]].forEach(([fn, col]) => {
            c.beginPath();
            for (let s = 0; s <= steps; s++) { const m = s / steps; (s ? c.lineTo : c.moveTo).call(c, X(m), y(fn(m))); }
            c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
          });
          c.fillStyle = C.ink; c.fillRect(round(X(mu)), top, 1, ph);
          U.circle(c, X(mu), y(ec(mu)), 3.5, C.blue); U.circle(c, X(mu), y(tc(mu)), 3.5, C.good);
          U.text(c, 'added lobe', X(0.62), y(1) + 14, C.good, 9.5, 'center');
          U.text(c, 'one bounce', X(0.62), y(0) - 8, C.blue, 9.5, 'center');
          // shape of the added lobe, cosine-weighted, the same for every viewing angle
          const qx = 392, qw = 220, w2 = (m) => (1 - look(T.E, m)) * m;
          let top2 = 0; for (let s = 0; s <= 40; s++) top2 = max(top2, w2(s / 40));
          U.text(c, 'where the added lobe takes light from', qx, top - 9, C.mute, 9.5);
          c.beginPath(); c.moveTo(qx, top + ph);
          for (let s = 0; s <= 40; s++) { const m = s / 40; c.lineTo(qx + qw * m, top + ph * (1 - (top2 > 1e-6 ? w2(m) / top2 : 0))); }
          c.lineTo(qx + qw, top + ph); c.closePath(); c.fillStyle = C.info + '44'; c.fill();
          c.beginPath();
          for (let s = 0; s <= 40; s++) { const m = s / 40; const yy = top + ph * (1 - (top2 > 1e-6 ? w2(m) / top2 : 0)); (s ? c.lineTo : c.moveTo).call(c, qx + qw * m, yy); }
          c.strokeStyle = C.info; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
          U.text(c, 'grazing', qx, top + ph + 14, C.mute, 9.5, 'left');
          U.text(c, 'head-on', qx + qw, top + ph + 14, C.mute, 9.5, 'right');
          U.text(c, '(1 \u2212 E(\u03BC\u1D62)) \u03BC\u1D62', qx + qw / 2, top + ph + 14, C.mute, 9.5, 'center');
        }
      });
    },
  });
})();
