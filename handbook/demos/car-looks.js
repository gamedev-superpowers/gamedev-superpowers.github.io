// How a car looks: the shell that has to be smooth before it is cut, and thirty years of rust.
// needs: cars
(() => {
  const { U, define, GL, Cars } = window.Demo;
  const { C, clamp, lerp } = U;
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const PAINTS = { red: '#a81f1a', teal: '#0f5f6b', yellow: '#d08c14', white: '#c9c6bd' };

  // ---------------------------------------------------------------- the shell
  define('car-body-modeling', {
    h: 400, fidelity: 'model',
    hint: 'Stripes show what paint hides. Where they run straight across the gap of a door, the surface was finished before the door was cut. Where they pinch, the doors came first. Switch to the evening street and see how much of the mistake still shows.',
    params: [
      { k: 'light', label: 'Look at it in', type: 'select', options: ['Striped tunnel', 'Evening street'], v: 'Striped tunnel' },
      { k: 'early', label: 'Cut the doors too early', type: 'bool', v: false },
      { k: 'dent', label: 'How rough the early cut is', min: 0.2, max: 1.5, step: 0.1, v: 0.9 },
    ],
    tip: 'drag to walk round the car',
    init: () => ({ t: 0, mix: 0 }),
    update(S, dt, P, I) {
      S.t += dt; GL.orbitInput(S, I);
      // Left alone, the car shows both ways of working, one after the other.
      const early = P.early || (I.auto && S.t % 9 > 4.5);
      S.mix = clamp(S.mix + (early ? dt : -dt) * 2.2, 0, 1);
    },
    draw(ctx, S, P, W, H) {
      if (!Cars.ready()) return Cars.waiting(ctx, H);
      if (!S.stage) {
        S.stage = Cars.stage({ fov: 26 });
        S.car = Cars.make({ color: PAINTS.teal });
        S.stage.scene.add(S.car.root);
      }
      const yaw = 0.62 + (S.orbit?.yaw || 0) + Math.sin(S.t * 0.28) * 0.34, pitch = clamp(0.105 + (S.orbit?.pitch || 0), 0.02, 1.2), far = 8.4;
      S.stage.look([Math.cos(yaw) * Math.cos(pitch) * far, 0.62 + Math.sin(pitch) * far, Math.sin(yaw) * Math.cos(pitch) * far], [0.05, 0.60, 0]);
      const striped = P.light === 'Striped tunnel';
      Cars.shared.uZebra.value = striped ? 1 : 0;
      S.car.set('uDent', S.mix * P.dent);
      S.car.pose({});
      S.stage.draw(ctx, 0, 0, W, H);
      Cars.shared.uZebra.value = 0;
      const bad = S.mix > 0.5;
      ctx.fillStyle = C.bg; ctx.fillRect(0, H - 34, W, 34);
      U.circle(ctx, 18, H - 17, 4, bad ? C.bad : C.good);
      U.text(ctx, bad ? 'Doors cut first: the stripes pinch at every gap' : 'Shell finished first: the stripes run straight across the gaps', 32, H - 13, C.ink, 13);
    },
    dispose: (S) => Cars.drop(S.stage?.scene),
  });

  // ---------------------------------------------------------------- thirty years
  define('rust-growth', {
    h: 400, fidelity: 'model',
    hint: 'Rust starts where water stays: in the wheel arches, then at the bottom of the doors, then in the seams. Drag the age and watch each place join in. Try another paint too.',
    params: [
      { k: 'age', label: 'Age of the car', min: 0, max: 32, step: 0.5, v: 0, unit: ' years' },
      { k: 'paint', label: 'Paint', type: 'select', options: Object.keys(PAINTS), v: 'red' },
      { k: 'play', label: 'Let time run', type: 'bool', v: true },
    ],
    tip: 'drag to walk round the car',
    init: (P) => ({ t: 0, age: P.age, shown: P.age }),
    update(S, dt, P, I) {
      S.t += dt; GL.orbitInput(S, I);
      if (P.age !== S.shown) { S.shown = P.age; S.age = P.age; S.hold = 6; }
      S.hold = Math.max(0, (S.hold || 0) - dt);
      if (P.play && !S.hold) { S.run = (S.run ?? S.age / 32 * 11) + dt; if (S.run > 14.5) S.run = 0; S.age = clamp(S.run / 11, 0, 1) * 32; } else S.run = (S.age / 32) * 11;
    },
    draw(ctx, S, P, W, H) {
      if (!Cars.ready()) return Cars.waiting(ctx, H);
      if (!S.stage) {
        S.stage = Cars.stage({ fov: 26 });
        S.car = Cars.make({ color: PAINTS[P.paint] });
        S.stage.scene.add(S.car.root);
      }
      const yaw = 0.95 + (S.orbit?.yaw || 0) + Math.sin(S.t * 0.2) * 0.30, pitch = clamp(0.085 + (S.orbit?.pitch || 0), 0.02, 1.2), far = 7.7;
      S.stage.look([Math.cos(yaw) * Math.cos(pitch) * far, 0.66 + Math.sin(pitch) * far, Math.sin(yaw) * Math.cos(pitch) * far], [0.05, 0.62, 0]);
      S.car.paint(PAINTS[P.paint]); S.car.age(S.age);
      const flat = smooth(20, 31, S.age);
      S.car.pose({ pitch: 0.012 * flat, roll: 0.012 * flat });
      S.stage.draw(ctx, 0, 0, W, H);
      ctx.fillStyle = C.bg; ctx.fillRect(0, H - 42, W, 42);
      const x0 = 112, x1 = W - 24, X = (y) => lerp(x0, x1, y / 32), y = H - 24;
      ctx.fillStyle = C.line; ctx.fillRect(x0, y, x1 - x0, 3); ctx.fillStyle = '#c8742e'; ctx.fillRect(x0, y, X(S.age) - x0, 3);
      for (const [year, label] of [[4, 'arches'], [10, 'door bottoms'], [17, 'roof and seams'], [26, 'hood']]) { ctx.fillStyle = S.age >= year ? C.ink : C.mute; ctx.fillRect(X(year), y - 4, 1, 11); U.text(ctx, label, X(year) + 5, y + 16, S.age >= year ? C.ink : C.mute, 11); }
      U.circle(ctx, X(S.age), y + 1.5, 6, C.ink);
      U.text(ctx, `${Math.round(S.age)} years`, 20, H - 17, C.ink, 16);
    },
    dispose: (S) => Cars.drop(S.stage?.scene),
  });
})();
