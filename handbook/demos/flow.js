// Flow and difficulty: the same player walks through two versions of one level.
// Difficulty is the size of the monster ahead. Boredom, flow and panic are things the robot does, and the light follows them.
(() => {
  const { U, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const FIGHTS = 12, LAST = 2.5, LOOP = FIGHTS * LAST, HERE = 196, TALL = 46;
  const MOODS = { bored: C.blue, 'in flow': C.good, panic: C.bad, rest: C.yellow };
  const ease = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };

  const skill = (k, P) => 0.2 + 0.62 * (1 - Math.exp(-(k * 10) / P.learn));
  // Left alone, difficulty is a straight line. Designed, it is a sawtooth just above the skill with a campfire after each peak.
  function level(lane, P) {
    let hearts = 3, over = false;
    return Array.from({ length: FIGHTS }, (_, k) => {
      const s = skill(k, P), rest = lane === 1 && k % 4 === 3;
      const hard = lane === 0 ? 0.06 + 0.115 * k * P.ramp : (P.dda ? s : 0.2 + 0.62 * (1 - Math.exp(-k / 4))) + [0.01, 0.07, 0.14, 0][k % 4];
      const mood = rest ? 'rest' : hard - s > 0.17 ? 'panic' : hard - s < -0.05 ? 'bored' : 'in flow';
      const before = hearts;
      if (rest) hearts = 3; else if (mood === 'panic' && !over) hearts -= 1;
      const out = { hard, mood, rest, before, after: hearts, over, height: 16 + clamp(hard, 0, 1.25) * 88 };
      if (hearts <= 0) over = true;
      return out;
    });
  }

  function campfire(ctx, x, y, t) {
    U.glow(ctx, x, y - 14, 74 + Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2, '#ff9a3c', 0.62);
    ctx.fillStyle = '#5a3a2a';
    for (const [dx, dy, w] of [[-13, -4, 26], [-9, -7, 18]]) ctx.fillRect(x + dx, y + dy, w, 4);
    for (const [color, wide, high, speed] of [['#e2502c', 20, 30, 9], ['#ff9a3c', 14, 22, 12], ['#ffe49a', 7, 12, 15]]) {
      ctx.fillStyle = color;
      for (let row = 0; row < high; row += 2) {
        const k = row / high, half = wide / 2 * Math.sin(Math.PI * Math.min(1, 0.32 + k * 0.68)) * (1 - k * 0.45);
        ctx.fillRect(Math.round(x + Math.sin(t * speed + row * 0.35) * k * 4 - half), y - 6 - row, Math.max(1, Math.round(half * 2)), 2);
      }
    }
    for (let k = 0; k < 6; k++) { const life = (t * 0.6 + k / 6) % 1; ctx.fillStyle = `rgba(255, 190, 90, ${1 - life})`; ctx.fillRect(Math.round(x + Math.sin(k * 5 + life * 6) * 9), Math.round(y - 30 - life * 44), 2, 2); }
  }

  function lane(ctx, w, h, i, t, fights) {
    const k = Math.min(FIGHTS - 1, Math.floor(t / LAST)), u = t - k * LAST, now = fights[k], ground = h - 58, mood = now.mood;
    const quit = now.over, slow = mood === 'bored';
    // The camera walks between fights and stands still while one happens.
    const stops = fights.findIndex((f) => f.over), walked = (n, v) => (n + (ease(v / 1.05) * 0.6 + ease((v - 1.9) / 0.6) * 0.4)) * 150;
    const camera = Math.round(quit ? walked(stops, 0) : walked(k, u));
    U.world(ctx, 0, 0, w, h, { theme: 'night', line: ground, ground: true, seed: 3, camera });
    const walking = !quit && (u < 1.0 || u > 1.95), stride = t * (slow ? 6 : 11), hit = u - 1.2, near = ease(u / 1.12);
    const size = now.height, meet = HERE + 26 + size * 0.42, from = w + 70;
    let x = HERE, y = ground, bx = lerp(from, meet, near), by = ground;
    const hero = { h: TALL, color: MOODS[mood === 'rest' ? 'in flow' : mood], run: walking ? stride : null }, brute = { kind: 'brute', h: size, color: C.violet, face: -1 };

    if (quit) {
      // Nobody is playing any more. The monster has the forest to itself.
      const jump = Math.abs(Math.sin(t * 5));
      U.glow(ctx, HERE + 90, ground - 50, 90, '#ff4d5a', 0.35);
      U.shadow(ctx, HERE + 96, ground, jump * 30, 62);
      U.hero(ctx, HERE + 96, ground - jump * 12, { ...brute, h: 104, sy: 1 - (1 - jump) * 0.06 });
      ctx.save(); ctx.translate(HERE - 30, ground - 9); ctx.rotate(-Math.PI / 2); U.hero(ctx, 0, 0, { h: TALL, color: C.bad, hurt: true }); ctx.restore();
      U.tag(ctx, HERE - 20, ground - 44, 'quits the game', C.bad);
    } else if (now.rest) {
      const at = lerp(from, HERE + 58, ease(u / 1.05)) - ease((u - 1.9) / 0.6) * 230, sits = u > 1.0 && u < 1.9;
      campfire(ctx, at, ground, t);
      U.shadow(ctx, x, ground);
      if (sits) U.hero(ctx, x, ground + 11, { ...hero, legs: false, run: null }); else U.hero(ctx, x, ground, hero);
      for (let n = 0; n < 3; n++) { const life = clamp((u - 0.95 - n * 0.22) / 0.8, 0, 1); if (life > 0 && life < 1) U.prop(ctx, 'heart', x - 14 + n * 14, ground - 48 - life * 18, 11, { alpha: 1 - life * life }); }
    } else {
      let alpha = 1, spin = 0;
      if (mood === 'in flow') {
        const leap = clamp((u - 0.92) / 0.5, 0, 1), arc = Math.sin(leap * Math.PI);
        x += arc * 26; y -= arc * (24 + size * 0.28);
        if (leap > 0 && leap < 1) Object.assign(hero, { air: true, run: null });
        if (hit > 0) { const f = clamp(hit / 0.7, 0, 1); bx += f * 330; by -= Math.sin(f * Math.PI) * 70; spin = f * 7; alpha = 1 - f ** 3; }
        U.glow(ctx, x, y - 26, 46, '#7dffc0', 0.34 + arc * 0.2);
        if (hit > -0.05 && hit < 0.3) U.glow(ctx, meet - 8, ground - 34, 110, '#fff0b0', 0.9 * (1 - Math.abs(hit) / 0.3));
      } else if (mood === 'panic') {
        const rear = ease((u - 0.8) / 0.4), slam = clamp(hit / 0.12, 0, 1);
        if (hit < 0) { brute.lean = rear * 0.24; brute.sy = 1 + rear * 0.1; } else { bx -= slam * 26 * (1 - ease((hit - 0.2) / 0.5)); brute.lean = -0.22 * (1 - ease((hit - 0.2) / 0.5)); }
        if (u > 1.95) bx += ease((u - 1.95) / 0.55) * 380;
        U.glow(ctx, bx - 10, ground - size * 0.6, 60 + size * 0.7, '#ff3f52', 0.30 + 0.25 * rear);
        if (hit > 0) { const f = clamp(hit / 0.55, 0, 1); x -= Math.sin(f * Math.PI * 0.5) * 74 * (1 - ease((u - 1.95) / 0.5)); y -= Math.sin(f * Math.PI) * 30; if (u < 1.95) Object.assign(hero, { hurt: true, air: f < 1, run: null }); }
        else { hero.lean = -0.12 * rear; x += Math.sin(t * 46) * rear * 1.6; }
      } else {
        // Too easy: the robot does not even stop walking.
        hero.run = stride;
        if (hit > 0) { alpha = 1 - clamp(hit / 0.2, 0, 1); brute.sy = 0.35; }
      }
      if (alpha > 0.02 && bx < w + 80) {
        U.shadow(ctx, bx, ground, ground - by, size * 0.7);
        ctx.save(); ctx.translate(bx, by - size / 2); ctx.rotate(spin); U.hero(ctx, 0, size / 2, { ...brute, alpha }); ctx.restore();
      }
      U.shadow(ctx, x, ground, ground - y);
      if (mood !== 'bored') {
        const swing = mood === 'in flow' ? (u < 0.92 ? -0.95 : lerp(-2.3, 0.75, ease((u - 1.06) / 0.16))) : -0.4 - ease((u - 0.8) / 0.4) * 0.5;
        if (!hero.hurt) U.blade(ctx, x + 12, y - 17, swing, 40);
        if (mood === 'in flow' && hit > -0.12 && hit < 0.12) { ctx.fillStyle = '#fff6d0'; for (let n = 0; n < 12; n++) { const a = -2.1 + n * 0.24; ctx.globalAlpha = (n / 12) * (1 - Math.abs(hit) / 0.12); ctx.fillRect(x + 12 + Math.cos(a) * 46 - 2, y - 17 + Math.sin(a) * 46 - 2, 5, 5); } ctx.globalAlpha = 1; }
      }
      U.hero(ctx, x, y, hero);
      if (mood === 'in flow' && hit > 0 && hit < 0.35) U.burst(ctx, meet - 6, ground - 32, 20 + hit * 90, '#fff0b0', 10, hit * 2);
      if (mood === 'panic' && hit > 0 && hit < 0.3) U.burst(ctx, HERE - 6, ground - 24, 22 + hit * 50, C.bad, 8, 0.3);
      if (slow) {
        // Boredom drains the colour out of the world.
        ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = 0.72; ctx.fillStyle = '#808080'; ctx.fillRect(0, 28, w, h - 28); ctx.restore();
        for (let n = 0; n < 3; n++) { const life = (t * 0.55 + n / 3) % 1; ctx.globalAlpha = Math.sin(life * Math.PI); U.text(ctx, 'z', x + 16 + life * 20, ground - 44 - life * 34, C.ink, 11 + life * 9, 'center', U.MONO); ctx.globalAlpha = 1; }
      }
      if (mood === 'panic') { const edge = ctx.createRadialGradient(w / 2, h / 2, h * 0.5, w / 2, h / 2, w * 0.62), beat = 0.28 + 0.14 * Math.sin(t * 9); edge.addColorStop(0, '#ff2f4500'); edge.addColorStop(1, `rgba(255, 47, 69, ${beat})`); ctx.fillStyle = edge; ctx.fillRect(0, 28, w, ground - 28); }
    }
    const left = quit ? 0 : hit > 0 ? now.after : now.before;
    for (let n = 0; n < 3; n++) U.prop(ctx, 'heart', 24 + n * 19, 54, 14, { alpha: n < left ? 1 : 0.22 });
    if (!quit) U.tag(ctx, HERE, 58, mood === 'rest' ? 'takes a breath' : mood, MOODS[mood]);

    // The level from start to end: every monster at its size, every campfire, coloured once the robot has been there.
    window.Demo.art?.enter('');
    const top = ground + 10, slot = (w - 28) / FIGHTS;
    ctx.fillStyle = C.bg; ctx.fillRect(0, ground + 8, w, h - ground);
    fights.forEach((f, n) => {
      const cx = 14 + slot * (n + 0.5), base = h - 14, past = n < k || (n === k && hit > 0), color = f.over ? U.mix(C.mute, C.bg, 0.45) : MOODS[f.mood];
      ctx.fillStyle = past ? color : C.line; ctx.fillRect(cx - slot / 2 + 2, base + 2, slot - 4, 3);
      if (f.rest) { for (const [c, a, b] of [['#e2502c', 10, 14], ['#ffb14a', 6, 9]]) { ctx.fillStyle = past || n === k ? c : U.mix(c, C.bg, 0.55); for (let r = 0; r < b; r += 2) { const half = a / 2 * (1 - r / b); ctx.fillRect(Math.round(cx - half), base - 2 - r, Math.max(2, Math.round(half * 2)), 2); } } } else U.hero(ctx, cx, base, { kind: 'brute', h: 8 + clamp(f.hard, 0, 1.25) * 24, color: past ? color : U.mix(C.violet, C.bg, 0.35), face: -1 });
    });
    ctx.fillStyle = C.ink; ctx.fillRect(Math.round(14 + slot * (quit ? stops : t / LAST)) - 1, top, 2, h - top - 8);
  }

  define('flow-and-difficulty', {
    h: 440, duration: LOOP, fidelity: 'model',
    modelNote: 'A model of one player. Skill grows along a learning curve, and the mood comes from the gap between the monster and the skill.',
    hint: 'Difficulty is the size of the next monster. Top: every monster is bigger than the last one. Bottom: they stay just above what the player can do, with a campfire after each peak.',
    params: [
      { k: 'ramp', label: 'Top: how fast monsters grow', min: 0.4, max: 2, step: 0.1, v: 1 },
      { k: 'learn', label: 'Player learns', min: 15, max: 90, step: 5, v: 40, unit: ' s to get good' },
      { k: 'dda', label: 'Bottom: monsters follow the skill', type: 'bool', v: true },
    ],
    init: () => ({ t: 0 }),
    update(S, dt) { S.t = (S.t + dt) % LOOP; },
    draw(ctx, S, P, W, H) {
      const plans = [level(0, P), level(1, P)];
      const share = plans.map((plan) => { const played = plan.filter((f) => !f.rest); return Math.round(played.filter((f) => f.mood === 'in flow' && !f.over).length / played.length * 100); });
      U.clear(ctx, H);
      U.lanes(ctx, H, [
        { label: 'every monster is bigger than the last', good: false, verdict: `${share[0]}% of the fights in flow`, caption: 'Asleep at the start, crushed at the end. Only a few fights in the middle fit the player.' },
        { label: 'just above your skill, then a rest', good: true, verdict: `${share[1]}% of the fights in flow`, verdictGood: share[1] > share[0] + 10, caption: 'Every fight asks a little more than the player can do, and each campfire is a rest.' },
      ], (c, w, h, i) => lane(c, w, h, i, S.t, plans[i]));
    },
  });
})();
