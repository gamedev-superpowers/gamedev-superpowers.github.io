// An engine you can rev, played three ways: one loop that is pitched up, loops that fade into each other, and grains cut from a sweep.
// There is no recording here. The "recordings" are made first, one bang per cylinder ringing in an exhaust pipe, and then played back.
// needs: cars
(() => {
  const { U, define, Cars } = window.Demo;
  const { C, clamp, lerp } = U;
  const RATE = 22050, IDLE = 850, TOP = 6400, STEPS = [900, 1500, 2300, 3300, 4600, 6200];
  // What the exhaust rings at: frequency, how long it rings, how loud. It stays put whatever the engine does.
  const PIPE = [[96, 0.020, 1.0], [188, 0.013, 0.75], [410, 0.008, 0.55], [890, 0.0045, 0.34], [1900, 0.0025, 0.20]];
  const ring = (f) => PIPE.reduce((sum, [at, time, loud]) => sum + loud / Math.sqrt(1 + ((f - at) * time * 6.28) ** 2), 0);
  const bang = (rpm, cylinders) => (rpm / 60) * (cylinders / 2);      // a four-stroke cylinder fires every second turn

  // A stretch of engine: rpm(t) in, samples out. Also notes where every full cycle (two turns) starts.
  function record(seconds, rpm, load, cylinders) {
    const n = Math.floor(seconds * RATE), out = new Float32Array(n), cycles = [], r = U.rng(11);
    const each = Array.from({ length: cylinders }, () => 0.82 + r() * 0.36);
    const tail = Math.floor(0.07 * RATE), shot = new Float32Array(tail);
    for (let i = 0; i < tail; i++) { const t = i / RATE; for (const [f, time, loud] of PIPE) shot[i] += Math.sin(6.283 * f * t) * Math.exp(-t / time) * loud * (f > 600 ? 0.35 + load * 0.9 : 1); }
    let phase = 0, count = 0;
    for (let i = 0; i < n; i++) {
      const before = phase; phase += bang(rpm(i / RATE), cylinders) / RATE;
      if (Math.floor(phase) !== Math.floor(before) || i === 0) {
        if (count % cylinders === 0) cycles.push([i, rpm(i / RATE)]);
        const loud = each[count % cylinders] * (0.94 + r() * 0.12) * (0.45 + load * 0.55); count++;
        for (let k = 0; k < tail && i + k < n; k++) out[i + k] += shot[k] * loud;
      }
      out[i] += (r() - 0.5) * 0.05 * (0.3 + load);
    }
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i])); for (let i = 0; i < n; i++) out[i] *= 0.85 / peak;
    return { out, cycles };
  }

  const sound = {
    start(S, cylinders) {
      const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return;
      sound.ac ||= new Audio(); const ac = sound.ac; ac.resume?.().catch(() => {});
      sound.stop(S);
      const buffer = (data) => { const b = ac.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0); return b; };
      const out = ac.createGain(), rumble = ac.createBiquadFilter(), shade = ac.createBiquadFilter(); shade.type = 'lowpass'; shade.frequency.value = 900; out.gain.value = 0; rumble.type = 'highpass'; rumble.frequency.value = 28; shade.connect(rumble).connect(out); out.connect(ac.destination);
      // Loops start and end on a full cycle, so they close without a click.
      const loops = STEPS.map((rpm) => {
        const made = record(1.6, () => rpm, 0.8, cylinders), from = made.cycles[1][0], to = made.cycles.at(-2)[0], source = ac.createBufferSource(), gain = ac.createGain();
        source.buffer = buffer(made.out.slice(from, to)); source.loop = true; gain.gain.value = 0; source.connect(gain).connect(shade); source.start(); return { rpm, source, gain };
      });
      const sweep = record(7, (t) => lerp(700, 6600, t / 7), 0.8, cylinders);
      S.audio = { ac, out, shade, loops, sweep: buffer(sweep.out), cycles: sweep.cycles, next: ac.currentTime + 0.05, cylinders, seen: performance.now() };
      // The page stops calling update() when the demo scrolls away, so the sound watches for that itself.
      S.audio.watch = setInterval(() => { if (performance.now() - S.audio?.seen > 350) sound.stop(S); }, 200);
    },
    stop(S) {
      const a = S.audio; if (!a) return; S.audio = null; clearInterval(a.watch);
      a.out.gain.setTargetAtTime(0, a.ac.currentTime, 0.03); setTimeout(() => { a.loops.forEach((l) => l.source.stop()); a.out.disconnect(); }, 200);
    },
    play(S, way) {
      const a = S.audio, now = a.ac.currentTime, soft = (param, v) => param.setTargetAtTime(v, now, 0.03); a.seen = performance.now();
      soft(a.out.gain, lerp(0.24, 0.62, S.load)); soft(a.shade.frequency, lerp(750, 7000, S.load * 0.75 + (S.rpm / TOP) * 0.25));
      const one = way === 'One loop', k = clamp(STEPS.findIndex((r) => r >= S.rpm), 1, STEPS.length - 1), u = clamp(Math.log(S.rpm / STEPS[k - 1]) / Math.log(STEPS[k] / STEPS[k - 1]), 0, 1);
      a.loops.forEach((l, i) => {
        const level = way === 'Grains' ? 0 : one ? (i === 1 ? 1 : 0) : i === k - 1 ? Math.cos(u * Math.PI / 2) : i === k ? Math.sin(u * Math.PI / 2) : 0;
        soft(l.gain.gain, level); l.source.playbackRate.setTargetAtTime(S.rpm / l.rpm, now, 0.015);
      });
      if (way !== 'Grains') { a.next = now + 0.03; return; }
      // Two cycles at a time from the place in the sweep that has the right speed, each faded into the next.
      if (a.next < now) a.next = now + 0.02;
      while (a.next < now + 0.12) {
        const near = a.cycles.reduce((best, c, i) => (Math.abs(c[1] - S.rpm) < Math.abs(a.cycles[best][1] - S.rpm) ? i : best), 0), pick = clamp(near + Math.floor(Math.random() * 5) - 2, 0, a.cycles.length - 4);
        const [from, was] = a.cycles[pick], long = (a.cycles[pick + 2][0] - from) / RATE, rate = S.rpm / was, last = long / rate, source = a.ac.createBufferSource(), gain = a.ac.createGain();
        source.buffer = a.sweep; source.playbackRate.value = rate; gain.gain.setValueAtTime(0, a.next); gain.gain.linearRampToValueAtTime(1, a.next + last / 2); gain.gain.linearRampToValueAtTime(0, a.next + last);
        source.connect(gain).connect(a.shade); source.start(a.next, from / RATE, long); a.next += last / 2;
      }
    },
  };

  define('engine-sound', {
    h: 420, fidelity: 'model', play: { controls: 'hold Space or press on the car to rev', tap: 'Space' },
    hint: 'Switch the sound on and rev the car. One loop has to be stretched over the whole range of the engine. Loops that fade are each stretched only a little. Change the number of cylinders and watch how many bangs a second the engine makes.',
    params: [
      { k: 'sound', label: 'Sound', type: 'bool', v: false },
      { k: 'way', label: 'Played as', type: 'select', options: ['One loop', 'Loops that fade', 'Grains'], v: 'Loops that fade' },
      { k: 'cylinders', label: 'Cylinders', type: 'select', options: ['3', '4', '6', '8'], v: '4' },
    ],
    init: () => ({ t: 0, rpm: IDLE, load: 0.1, turn: 0, shake: 0 }),
    update(S, dt, P, I) {
      S.t += dt;
      const show = U.beat(S.t, [['idle', 1.2], ['rev', 2.6], ['off', 1.8], ['blip', 0.35], ['off', 0.7], ['blip', 0.35], ['off', 1.4]]);
      const gas = I.auto ? show.name === 'rev' || show.name === 'blip' : I.keys.has('Space') || (I.mouse.down && I.mouse.y < 300);
      S.load += ((gas ? 1 : 0.08) - S.load) * (1 - Math.exp(-dt * 14));
      // Without a car to push, the engine speeds up quickly and falls more slowly.
      S.rpm = clamp(S.rpm + (gas ? 5200 * (1 - S.rpm / 7400) : -(S.rpm - IDLE) * 1.7) * dt, IDLE, TOP) + (S.rpm < IDLE + 60 ? Math.sin(S.t * 21) * 5 : 0);
      S.turn += (S.rpm / 60) * dt;
      if (P.sound) { if (!S.audio || S.audio.cylinders !== +P.cylinders) sound.start(S, +P.cylinders); if (S.audio) sound.play(S, P.way); } else if (S.audio) sound.stop(S);
    },
    draw(ctx, S, P, W, H) {
      if (!Cars.ready()) return Cars.waiting(ctx, H);
      if (!S.stage) { S.stage = Cars.stage({ fov: 25 }); S.body = Cars.make({ color: '#5a1f6b' }); S.body.lamps(true); S.stage.scene.add(S.body.root); }
      const cylinders = +P.cylinders, hz = bang(S.rpm, cylinders), rough = Math.exp(-(S.rpm - IDLE) / 900);
      S.body.pose({ roll: Math.sin(S.turn * 6.283) * 0.0045 * rough + S.load * 0.010, heave: Math.sin(S.turn * 12.566 + 1) * 0.0022 * rough });
      S.stage.look([5.9, 0.92, 4.6], [0.55, 0.52, 0.02]);
      const chart = 150; S.stage.draw(ctx, 0, 0, W, H - chart);
      ctx.fillStyle = C.bg; ctx.fillRect(0, H - chart, W, chart); ctx.fillStyle = C.rule; ctx.fillRect(0, H - chart, W, 1);
      // The spectrum the listener gets. Bars are the bangs and their overtones; the curve is what a real pipe would ring at.
      const x0 = 24, x1 = W - 176, base = H - 24, tall = chart - 54, F = 2400, X = (f) => lerp(x0, x1, f / F), one = P.way === 'One loop', shift = one ? S.rpm / STEPS[1] : 1;
      const level = (f, s) => Math.min(1, ring(f / s) / 1.75);
      ctx.fillStyle = C.line; ctx.fillRect(x0, base, x1 - x0, 1);
      for (let k = 1; k * hz / cylinders < F && k < 400; k++) { const f = (k * hz) / cylinders, main = k % cylinders === 0, h = level(f, shift) * tall * (main ? 1 : 0.22) * lerp(0.62, 1, S.load); ctx.fillStyle = main ? (one ? C.bad : C.good) : C.line; ctx.fillRect(X(f) - (main ? 1.5 : 0.5), base - h, main ? 3 : 1, h); }
      const envelope = (s, color, dash) => { ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash(dash); ctx.beginPath(); for (let f = 0; f <= F; f += 12) ctx[f ? 'lineTo' : 'moveTo'](X(f), base - level(f, s) * tall - 4); ctx.stroke(); ctx.setLineDash([]); };
      envelope(1, C.ink, [4, 4]); if (one) envelope(shift, C.bad, []);
      U.text(ctx, one ? 'One loop: the pipe seems to shrink as the engine revs' : P.way === 'Grains' ? 'Grains: real cycles from the right speed' : 'Six loops: each is only stretched a little', x0, H - chart + 20, one ? C.bad : C.good, 12.5);
      U.text(ctx, 'low', x0, base + 15, C.mute, 10.5); U.text(ctx, '2400 Hz', x1, base + 15, C.mute, 10.5, 'right');
      const cx = W - 84, cy = H - 74, r = 52, A = (rpm) => Math.PI * (0.80 + 1.40 * clamp(rpm / 7000, 0, 1)), a = A(S.rpm);
      ctx.lineWidth = 5; ctx.strokeStyle = C.line; ctx.beginPath(); ctx.arc(cx, cy, r, A(0), A(6200)); ctx.stroke(); ctx.strokeStyle = C.accent; ctx.beginPath(); ctx.arc(cx, cy, r, A(6200), A(7000)); ctx.stroke();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); ctx.stroke(); U.circle(ctx, cx, cy, 5, C.ink);
      U.text(ctx, `${Math.round(S.rpm / 50) * 50} rpm`, cx, cy + 36, C.ink, 13, 'center'); U.text(ctx, `${Math.round(hz)} bangs a second`, cx, cy + 56, C.mute, 11.5, 'center');
      if (!P.sound) U.tag(ctx, W - 16, 26, 'Sound is off: switch it on in Options', C.ink, 'right');
    },
    dispose(S) { sound.stop(S); Cars.drop(S.stage?.scene); },
  });
})();
