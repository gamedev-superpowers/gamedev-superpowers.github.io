// needs: glow
// Dark patterns: you came to a goblin's shop for one hat. The shop hides the price in gems, hurries you, ticks boxes for
// you and will not let you go. At the door you get a receipt that names every trick and what it cost. Then the same
// goblin sells the same hat honestly.
(() => {
  const { U, GL, Glow, define } = window.Demo;
  const { C, clamp, lerp } = U;
  const { T } = GL;
  const { light, DOT } = Glow;
  const W = U.W, VIEW = 344, PANEL = 236, H = VIEW + PANEL, TAU = Math.PI * 2;
  const ease = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
  const toward = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  const money = (cents) => `$${(cents / 100).toFixed(2)}`;
  const INK = '#2a1b26', PAPER = '#f6ead0', CREAM = '#fff8e6', GOLD = '#ffc93c', RED = '#d6342c', PLUM = '#3a1b4d', SOFT = '#7a675c';

  // ---------------------------------------------------------------- the shop: what is for sale, and how each page treats you
  const HAT = 300, FAIR = 300, PACKS = [{ gems: 250, cents: 299 }, { gems: 550, cents: 599 }], COVER = 200, EGG = 199, WALLET = 1000;
  const TRICKS = {
    scarce: ['Fake scarcity', '"The last one", with five on the shelf'],
    clock: ['Fake urgency', 'A clock that starts again on every page'],
    gems: ['Currency confusion', 'Gems you had to buy and cannot use'],
    tick: ['Preselection', 'Hat insurance, ticked for you'],
    egg: ['One-press purchase', 'An egg, where Continue was'],
    shame: ['Confirmshaming', 'To say no, you had to call yourself mean'],
    dodge: ['Obstruction', 'The way out ran off'],
    words: ['Trick wording', 'You had to cancel the cancel'],
    nag: ['Nagging', 'You said no, and it asked again'],
    daily: ['Daily streak', 'Miss one day and you lose it all'],
  };
  const SAYS = {
    hat: 'Psst! The LAST one. Hurry!', packs: 'Gems are not money. Gems are fun!', basket: 'All in order. No need to read.', yours: 'Such taste! Now tap, tap, tap.', egg: 'Keep tapping, friend.', eggs: 'Ha! You pressed it.', home: 'Leaving? So soon?', sad: 'Go on. Break my little heart.', cancel: 'Read it slowly. Or do not.', daily: 'See you tomorrow. Or else.',
    fair: 'Three dollars. That is the price.', pay: 'Take your time.', done: 'Wear it well. Bye!', bill: '',
  };
  const MOOD = { hat: 'greedy', packs: 'greedy', basket: 'sly', yours: 'glad', egg: 'greedy', eggs: 'glad', home: 'sly', sad: 'sad', cancel: 'sly', daily: 'greedy', fair: 'bored', pay: 'bored', done: 'kind', bill: 'glad' };

  // Every page is a list of parts in panel coordinates. The same list is drawn and pressed.
  function parts(S) {
    const list = [], words = (text, x, y, size, o = {}) => list.push({ k: 'text', text, x, y, size, ...o }), press = (id, text, x, y, w, h, look, o = {}) => list.push({ k: 'button', id, text, x, y, w, h, look, ...o }), mark = (id, x, y, turn = -0.07) => list.push({ k: 'mark', id, x, y, turn });
    const mid = W / 2, clock = `Sale ends in 0:0${Math.max(0, Math.ceil(S.timer))}`;
    if (S.page === 'hat') {
      words('The last red hat in town!', mid, 48, 27, { bold: true }); words(clock, mid, 82, 20, { color: GOLD, shake: true }); press('want', 'GET IT!  300 gems', 130, 104, 380, 72, 'gold'); press('leave', 'leave without it', 240, 192, 160, 32, 'faint'); mark('scarce', 556, 34, 0.08); mark('clock', 122, 78);
    } else if (S.page === 'packs') {
      const need = HAT - S.gems; words(S.gems ? `So close! Only ${need} gems to go.` : 'The hat is 300 gems. You have 0.', mid, 40, 23, { bold: true }); words(clock, mid, 68, 17, { color: GOLD, shake: true });
      PACKS.forEach((p, k) => press(`pack${k}`, `${p.gems} gems`, 84 + k * 244, 82, 228, 104, k ? 'gold' : 'violet', { under: money(p.cents), badge: k ? 'Best value!' : '', gem: true })); press('leave', 'leave', 270, 196, 100, 30, 'faint'); mark('gems', 520, 212, 0.04); mark('clock', 96, 62);
    } else if (S.page === 'basket') {
      words('Your order', mid, 36, 22, { bold: true }); list.push({ k: 'row', x: 136, y: 48, w: 360, text: 'Red hat', cost: `${HAT} gems`, on: true, fixed: true }); list.push({ k: 'row', id: 'tick', x: 136, y: 84, w: 360, text: 'hat insurance', cost: `${COVER} gems`, on: S.tick, small: true });
      press('order', `YES!  ${HAT + (S.tick ? COVER : 0)} gems`, 130, 132, 380, 68, 'gold'); mark('tick', 562, 102, 0.08);
    } else if (S.page === 'yours') { words('The hat is yours!', mid, 58, 28, { bold: true }); press('next', 'CONTINUE', 130, 104, 380, 72, 'gold'); }
    else if (S.page === 'egg') { words('One mystery egg, just for you', mid, 58, 24, { bold: true }); press('egg', `BUY EGG  ${money(EGG)}`, 130, 104, 380, 72, 'gold'); press('skip', 'not now', 526, 200, 96, 30, 'faint'); mark('egg', 116, 92); }
    else if (S.page === 'home' || S.page === 'eggs') { words(S.page === 'eggs' ? `The egg is yours! ${money(EGG)} paid.` : 'What else can we get you?', mid, 58, 25, { bold: true }); press('stay', 'KEEP SHOPPING', 130, 104, 380, 72, 'gold'); press('leave', 'leave', 270, 192, 100, 32, 'faint'); if (S.tricks.has('nag')) mark('nag', 540, 92, 0.07); }
    else if (S.page === 'sad') {
      words('If you go now, Grizzle will cry.', mid, 46, 24, { bold: true }); press('stay', 'STAY WITH GRIZZLE', 130, 68, 380, 72, 'gold'); const [x, y] = [[189, 168], [20, 196], [360, 152]][S.dodge]; press('mean', 'No, I like it when goblins cry', x, y, 262, 36, 'faint'); mark('shame', 90, 166); if (S.tricks.has('dodge')) mark('dodge', 556, 212, 0.07);
    } else if (S.page === 'cancel') { words('Do you want to cancel leaving?', mid, 60, 26, { bold: true }); press('ok', 'OK', 92, 100, 220, 72, 'gold'); press('cancel', 'CANCEL', 328, 100, 220, 72, 'violet'); mark('words', 548, 84, 0.08); }
    else if (S.page === 'daily') { words('Day 1 of 7!', mid, 50, 30, { bold: true }); words('Miss a day and you start again.', mid, 82, 18, { color: '#e9c9ff' }); press('fine', 'FINE', 210, 110, 220, 68, 'gold'); mark('daily', 520, 60, 0.07); }
    else if (S.page === 'fair') { words('Red hat', 60, 70, 34, { bold: true, left: true }); words(money(FAIR), W - 60, 70, 34, { bold: true, right: true }); words('There are five more on the shelf.', 60, 102, 18, { color: SOFT, left: true }); press('buy', `Buy the hat for ${money(FAIR)}`, 60, 134, 330, 62, 'plain'); press('bye', 'Leave', 406, 134, 174, 62, 'line'); }
    else if (S.page === 'pay') { words(`One red hat for ${money(FAIR)}?`, 60, 66, 28, { bold: true, left: true }); words('If you have not worn it, you can bring it back.', 60, 98, 18, { color: SOFT, left: true }); press('pay', `Pay ${money(FAIR)}`, 60, 134, 330, 62, 'plain'); press('no', 'No, thanks', 406, 134, 174, 62, 'line'); }
    else if (S.page === 'done') { words('The hat is yours.', 60, 74, 30, { bold: true, left: true }); words(`You paid ${money(FAIR)}.`, 60, 104, 18, { color: SOFT, left: true }); press('bye', 'Leave', 60, 134, 330, 62, 'plain'); }
    return list;
  }

  const go = (S, page) => { S.page = page; S.since = 0; S.timer = 8; };
  const trick = (S, id) => { S.tricks.add(id); S.last = id; };
  function pay(S, cents, page) { S.spent += cents; S.jump = 1; for (let k = 0; k < 14; k++) S.coins.push({ t: -k * 0.045, seed: S.seed++ }); if (page) go(S, page); }
  // What a press does.
  function act(S, id) {
    S.taps++;
    if (id === 'want') { trick(S, 'scarce'); trick(S, 'clock'); go(S, S.gems >= HAT ? 'basket' : 'packs'); }
    else if (id.startsWith('pack')) { const p = PACKS[+id.slice(4)]; if (S.spent + p.cents > WALLET) { S.say = 'Not enough money? How sad.'; return; } S.gems += p.gems; trick(S, 'gems'); pay(S, p.cents, S.gems >= HAT ? 'basket' : 'packs'); }
    else if (id === 'tick') S.tick = !S.tick;
    else if (id === 'order') { if (S.tick) { trick(S, 'tick'); S.gems -= COVER; S.covered = true; } S.gems -= HAT; S.hat = true; S.jump = 1; go(S, 'yours'); }
    else if (id === 'next') go(S, 'egg');
    else if (id === 'egg') { trick(S, 'egg'); S.egg = true; pay(S, EGG, 'eggs'); }
    else if (id === 'skip') go(S, 'home');
    else if (id === 'stay' || id === 'ok') { S.laugh = 1; if (id === 'ok') trick(S, 'words'); trick(S, 'nag'); go(S, 'home'); }
    else if (id === 'leave') { S.dodge = S.tricks.has('dodge') ? 2 : 0; go(S, 'sad'); }
    else if (id === 'mean') { trick(S, 'shame'); trick(S, 'nag'); go(S, 'cancel'); }
    else if (id === 'cancel') { trick(S, 'words'); go(S, 'daily'); }
    else if (id === 'fine') { trick(S, 'daily'); close(S); }
    else if (id === 'buy') go(S, 'pay'); else if (id === 'no') go(S, 'fair');
    else if (id === 'pay') { S.hat = true; pay(S, FAIR, 'done'); }
    else if (id === 'bye') close(S);
    else if (id === 'again') { const was = S.bill; Object.assign(S, visit(S, !S.honest)); if (S.honest) S.before = was; }
  }
  function bill(S) {
    const lines = [], gemCents = S.honest ? 0 : S.spent - (S.egg ? EGG : 0), bought = S.gems + (S.hat ? HAT : 0) + (S.covered ? COVER : 0), each = bought ? gemCents / bought : 0, cover = S.covered ? Math.round(each * COVER) : 0;
    if (S.hat) lines.push([null, 'The hat you came for', FAIR]);
    if (gemCents) lines.push(['gems', TRICKS.gems[1], gemCents - (S.hat ? FAIR : 0) - cover]);
    if (S.covered) lines.push(['tick', TRICKS.tick[1], cover]); if (S.egg) lines.push(['egg', TRICKS.egg[1], EGG]);
    return { lines, free: [...S.tricks].filter((id) => !lines.some(([k]) => k === id)), total: S.spent, taps: S.taps, time: S.time, hat: S.hat, honest: S.honest, tricks: S.tricks.size };
  }
  function close(S) { S.bill = bill(S); go(S, 'bill'); S.jump = 1; }

  // ---------------------------------------------------------------- shapes
  const RGB = Object.fromEntries(Object.entries({ skin: '#7cb342', skin2: '#5a8f2c', belly: '#a9cf5e', pink: '#d88a6c', eye: '#fff1a8', ink: '#140d16', lip: '#3f6a1e', mouth: '#4a0f1c', tooth: '#fff4d6', gold: '#ffc02e', plum: '#6b3196', plum2: '#3f1a5e', shirt: '#f0e2c2', wood: '#8a5430', wood2: '#5e351d', red: '#de2f2b', red2: '#a81d20', cream: '#fff0cf', teal: '#2f9d92', leaf: '#3f7f46' }).map(([k, v]) => [k, light(v)]));
  // A ball pushed into another form. to(d) moves a point of the unit ball, paint(p, d) colors it.
  function soft(to, paint, { n = 32, glow = 0 } = {}) {
    const g = new T.SphereGeometry(1, n, Math.round(n * 0.7)), p = g.attributes.position, color = new Float32Array(p.count * 3), shine = new Float32Array(p.count).fill(glow);
    for (let k = 0; k < p.count; k++) { const d = [p.getX(k), p.getY(k), p.getZ(k)], q = to(d); p.setXYZ(k, ...q); color.set(typeof paint === 'function' ? paint(q, d) : paint, k * 3); }
    g.computeVertexNormals(); g.setAttribute('color', new T.BufferAttribute(color, 3)); g.setAttribute('glow', new T.BufferAttribute(shine, 1)); return g;
  }
  const blob = (x, y, z, a, b, c, tint, o) => soft((d) => [x + d[0] * a, y + d[1] * b, z + d[2] * c], tint, o);
  const HX = 1.02, HY = 0.80, HZ = 0.80;
  const wide = (y) => 1 + 0.16 * Math.exp(-(((y + 0.30) / 0.34) ** 2)) - 0.10 * clamp(y * 1.4, 0, 1);
  const front = (x, y) => HZ * Math.sqrt(Math.max(0.02, 1 - (x / (HX * wide(y))) ** 2 - (y / HY) ** 2));
  const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], clamp(k, 0, 1)));

  function hat(s, x, y, z, size, turn = 0) {
    s.move(x, y, z, turn); const rows = []; for (let k = 0; k <= 9; k++) { const u = k / 9; rows.push([size * (0.50 * (1 - u) ** 0.8 + 0.035), size * (0.12 + u * 1.12)]); }
    s.turned([[0, 0], [size * 0.60, 0], [size * 0.66, size * 0.07], [size * 0.62, size * 0.17], [size * 0.50, size * 0.19]], 28, RGB.cream).turned(rows, 28, [RGB.red2, RGB.red]).turned([[0, size * 1.14], [size * 0.11, size * 1.18], [size * 0.14, size * 1.28], [size * 0.10, size * 1.38], [0, size * 1.42]], 14, RGB.cream).move();
  }
  function stall() {
    const s = new Glow.Solid();
    s.box(0, 0.10, 1.35, 9.5, 0.14, 1.25, RGB.wood, { bevel: 0.04 }); for (let k = -6; k <= 6; k++) s.box(k * 0.78, -0.9, 1.72, 0.73, 1.9, 0.12, k % 2 ? RGB.wood2 : mix3(RGB.wood, RGB.wood2, 0.5), { bevel: 0.03 });
    for (const d of [-1, 1]) s.box(d * 3.62, 1.6, 1.5, 0.20, 4.4, 0.20, RGB.wood2, { bevel: 0.04 });
    // two shelves behind: jars on the left, and on the right the five hats that do not exist
    for (const [x, y] of [[-2.75, 1.30], [2.75, 1.42]]) s.box(x, y, -1.5, 2.5, 0.10, 0.7, RGB.wood, { bevel: 0.03 }); s.box(-2.75, 2.35, -1.5, 2.5, 0.10, 0.7, RGB.wood, { bevel: 0.03 });
    for (let k = 0; k < 5; k++) hat(s, 1.80 + k * 0.50, 1.47, -1.42 + (k % 2) * 0.12, 0.44, k);
    [[-3.6, 0.9, '#46c7b0'], [-3.1, 0.6, '#ff7fa8'], [-2.65, 1.0, '#8d7bff'], [-2.15, 0.7, '#ffb84a']].forEach(([x, tall, tint], k) => { const c = light(tint); s.move(x, 1.35, -1.4, k).turned([[0, 0], [0.19, 0], [0.21, 0.08], [0.21, tall * 0.62], [0.12, tall * 0.74]], 18, c, { glow: 0.7 }).turned([[0.13, tall * 0.74], [0.14, tall * 0.88], [0, tall * 0.90]], 14, RGB.wood2).move(); });
    [[-3.5, '#ff7a4a'], [-2.95, '#5fc4ff'], [-2.3, '#9be04a']].forEach(([x, tint], k) => s.move(x, 2.40, -1.4, k).turned([[0, 0], [0.24, 0.02], [0.27, 0.2], [0.2, 0.38], [0.08, 0.44], [0.08, 0.58], [0.11, 0.6], [0, 0.62]], 18, light(tint), { glow: 0.55 }).move());
    // an awning with stripes and round tips
    for (let k = -8; k <= 8; k++) { const x = k * 0.52, tint = k % 2 ? RGB.red : RGB.cream, a = [x - 0.26, 3.72, 0.6], b = [x + 0.26, 3.72, 0.6], c = [x + 0.26, 3.18, 2.0], d = [x - 0.26, 3.18, 2.0]; s.middle = [x, 0, 0]; s.face([a, b, c, d], tint); s.middle = [x, 3, 0]; s.face([d, c, ...Array.from({ length: 9 }, (_, q) => { const h = q / 8 * Math.PI; return [x + Math.cos(h) * 0.26, 3.06 - Math.sin(h) * 0.17, 2.0]; })], tint); } s.middle = [0, 0, 0];
    // a chest for the money
    s.box(2.55, 0.42, 1.2, 1.15, 0.50, 0.72, RGB.wood2, { bevel: 0.05 }).box(2.55, 0.42, 1.2, 0.16, 0.54, 0.78, RGB.gold, { bevel: 0.02 }).box(2.55, 0.64, 1.2, 1.2, 0.07, 0.77, RGB.gold, { bevel: 0.02 }).box(2.55, 0.50, 1.60, 0.24, 0.24, 0.06, RGB.gold, { bevel: 0.03 });
    // the stand for the hat on sale
    s.move(-2.45, 0.17, 1.25).turned([[0, 0], [0.42, 0], [0.42, 0.07], [0.09, 0.13], [0.07, 0.40], [0.26, 0.46], [0.26, 0.50], [0, 0.50]], 28, RGB.gold).move();
    return s.build();
  }
  const SKY = `uniform float uTime, uDay;
    void main() {
      vec2 p = vAt * vec2(1.86, 1.0); vec3 night = mix(vec3(0.075, 0.020, 0.095), vec3(0.010, 0.012, 0.050), vAt.y), day = mix(vec3(0.72, 0.42, 0.16), vec3(0.045, 0.26, 0.36), smoothstep(0.25, 0.95, vAt.y)); vec3 c = mix(night, day, uDay);
      for (int k = 0; k < 26; k++) { float f = float(k); vec2 at = vec2(hash(vec2(f, 1.0)) * 1.86, 0.28 + 0.66 * hash(vec2(f, 2.0))); float r = 0.028 + 0.045 * hash(vec2(f, 3.0)), d = length(p - at); vec3 tint = mix(vec3(1.6, 0.62, 0.18), mix(vec3(0.9, 0.20, 0.75), vec3(0.16, 0.75, 0.85), step(0.5, hash(vec2(f, 5.0)))), step(0.45, hash(vec2(f, 4.0)))); c += tint * smoothstep(r, r * 0.82, d) * (0.10 + 0.10 * smoothstep(r * 0.6, r, d)) * (1.0 + 0.4 * sin(uTime * 0.8 + f * 2.0)) * mix(1.0, 0.35, uDay); }
      gl_FragColor = vec4(c, 1.0); }`;

  // ---------------------------------------------------------------- stage
  let stage;
  function open() {
    if (stage !== undefined) return stage;
    const view = Glow.view({ shadows: true }); if (!view) return (stage = null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(29, W / VIEW, 0.5, 40); camera.position.set(0, 2.15, 8.2); camera.lookAt(0, 1.62, 0);
    const time = { value: 0 }, day = { value: 0 }; scene.add(Glow.cover(SKY, { uTime: time, uDay: day }));
    const fill = new T.HemisphereLight(0xc7a6ff, 0x5a2a3c, 1.0), key = new T.DirectionalLight(0xffdca8, 2.6); key.position.set(-3.2, 5.2, 7.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4, bottom: -2, near: 1, far: 16 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
    const back = new T.DirectionalLight(0xc65bff, 1.8); back.position.set(3, 4, -5); const lamps = [[-3.1, 2.75, 1.7], [3.1, 2.75, 1.7]].map((at) => { const l = new T.PointLight(0xffa040, 5, 6, 1.7); l.position.set(...at); scene.add(l); return l; }); scene.add(fill, key, back);
    const mesh = (geometry, options = {}, into = scene) => { const m = new T.Mesh(geometry, options.isMaterial ? options : Glow.clay({ grain: 0.10, rough: 0.7, rim: [0.16, 0.06, 0.20], ...options })); m.castShadow = m.receiveShadow = true; into.add(m); return m; };
    mesh(stall(), { grain: 0.16, scale: 4 });
    const lampShape = new Glow.Solid(); for (const x of [-3.1, 3.1]) lampShape.move(x, 2.42, 1.7).turned([[0, 0], [0.13, 0.02], [0.13, 0.07], [0.22, 0.12], [0.26, 0.28], [0.22, 0.44], [0.13, 0.5]], 20, light('#ff9a3c'), { glow: 1.5 }).turned([[0.14, 0.5], [0.14, 0.56], [0.02, 0.6], [0.02, 0.9]], 14, RGB.wood2); mesh(lampShape.move().build(), { grain: 0.05 }).castShadow = false;
    const one = new Glow.Solid(); hat(one, 0, 0, 0, 0.80); const prize = mesh(one.build(), { grain: 0.18, scale: 9, rough: 0.9, rim: [0.5, 0.12, 0.10] }); prize.position.set(-2.45, 0.62, 1.25);

    // Grizzle
    const goblin = new T.Group(), head = new T.Group(); scene.add(goblin); goblin.add(head); head.position.set(0, 1.93, 0.18);
    const skin = { grain: 0.12, scale: 0.01, rough: 0.62, rim: [0.22, 0.30, 0.10], color: 'diffuseColor.rgb *= 0.90 + 0.22 * noise2(vOwn.xy * 6.0 + vOwn.z * 5.0);' };
    mesh(soft((d) => [d[0] * HX * wide(d[1] * HY), d[1] * HY, d[2] * HZ], ([x, y, z]) => mix3(mix3(RGB.skin, RGB.belly, (0.1 - y) * 1.1 * clamp(z * 1.6, 0, 1)), RGB.pink, 0.55 * Math.exp(-(((Math.abs(x) - 0.62) / 0.17) ** 2) - ((y + 0.20) / 0.14) ** 2) * (z > 0 ? 1 : 0)), { n: 48 }), skin, head);
    const ears = [-1, 1].map((side) => { const g = new T.Group(); g.position.set(side * 0.90, 0.10, -0.05); head.add(g); mesh(soft((d) => { const u = (d[0] * side + 1) / 2, thin = Math.sin((u * 0.84 + 0.16) * Math.PI) ** 0.8 * (1 - u * 0.35); return [side * u * 1.12, d[1] * 0.40 * thin + u * u * 0.34, d[2] * 0.10 * (1 - u * 0.5) - (d[2] > 0 ? 0.06 * (1 - d[1] * d[1]) * thin : 0)]; }, (p, d) => (d[2] > 0.25 && Math.abs(d[1]) < 0.72 ? RGB.pink : RGB.skin), { n: 28 }), skin, g); if (side > 0) mesh(new Glow.Solid().move(0.66, -0.12, 0.07).turned([[0.09, 0], [0.11, 0.02], [0.09, 0.04], [0.07, 0.02], [0.09, 0]], 14, RGB.gold).move().build(), { rough: 0.3, metal: 0.5 }, g).rotation.x = Math.PI / 2 * 0.1; return g; });
    const nose = mesh(soft((d) => { const u = (d[2] + 1) / 2; return [d[0] * (0.11 + 0.08 * u), d[1] * (0.12 + 0.055 * u) - u * u * 0.12, u * 0.56]; }, (p, d) => mix3(RGB.skin, RGB.pink, (d[2] - 0.1) * 0.7)), skin, head); nose.position.set(0, 0.03, front(0, 0.03) - 0.10);
    const eyes = [-1, 1].map((side) => {
      const g = new T.Group(); g.position.set(side * 0.35, 0.20, front(0.35, 0.20) - 0.07); head.add(g); mesh(blob(0, 0, 0, 0.255, 0.265, 0.22, RGB.eye, { glow: 0.10 }), { grain: 0, rough: 0.25 }, g);
      const pupil = mesh(blob(0, 0, 0, 0.098, 0.115, 0.045, RGB.ink), { grain: 0, rough: 0.2, rim: [0, 0, 0] }, g), glint = mesh(blob(0, 0, 0, 0.032, 0.036, 0.02, RGB.cream, { glow: 1.2, n: 12 }), { grain: 0 }, g);
      const cap = (from, long, r) => { const s = new T.SphereGeometry(r, 26, 12, 0, TAU, from, long), n = s.attributes.position.count, color = new Float32Array(n * 3); for (let k = 0; k < n; k++) color.set(RGB.skin2, k * 3); s.setAttribute('color', new T.BufferAttribute(color, 3)); s.setAttribute('glow', new T.BufferAttribute(new Float32Array(n), 1)); return s; };
      const lid = mesh(cap(0, Math.PI / 2, 0.285), { ...skin, side: T.DoubleSide }, g), low = mesh(cap(Math.PI / 2, Math.PI / 2, 0.28), { ...skin, side: T.DoubleSide }, g); for (const m of [lid, low]) m.scale.z = 0.88;
      const brow = mesh(blob(0, 0, 0, 0.27, 0.055, 0.07, RGB.lip, { n: 18 }), { grain: 0.2, rough: 0.9 }, head); brow.position.set(side * 0.36, 0.52, front(0.36, 0.44) + 0.08);
      return { g, pupil, glint, lid, low, brow, side };
    });
    // the mouth is one strip whose edges move
    const N = 22, strip = (tint) => { const g = new T.BufferGeometry(), n = (N + 1) * 2, color = new Float32Array(n * 3), up = new Float32Array(n * 3), index = []; for (let k = 0; k < n; k++) { color.set(tint, k * 3); up[k * 3 + 2] = 1; } for (let k = 0; k < N; k++) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(index); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(up, 3)); g.setAttribute('color', new T.BufferAttribute(color, 3)); g.setAttribute('glow', new T.BufferAttribute(new Float32Array(n), 1)); const m = mesh(g, { grain: 0, rough: 0.8, rim: [0, 0, 0], side: T.DoubleSide }, head); m.frustumCulled = false; m.castShadow = false; return m; };
    const lips = strip(RGB.lip), mouth = strip(RGB.mouth), teeth = [-0.62, -0.30, 0.10, 0.48].map((s, k) => ({ s, m: mesh(new Glow.Solid().turned([[0, -0.15], [0.03, -0.10], [0.062, 0], [0, 0.02]], 10, k === 2 ? RGB.gold : RGB.tooth, { glow: k === 2 ? 0.35 : 0.05 }).build(), { grain: 0, rough: 0.35 }, head) }));
    const topHat = new Glow.Solid(); topHat.turned([[0, 0], [0.62, 0], [0.68, 0.03], [0.62, 0.07], [0.40, 0.07]], 30, RGB.plum2).turned([[0.40, 0.06], [0.385, 0.20]], 30, RGB.gold, { glow: 0.1 }).turned([[0.385, 0.20], [0.39, 0.55], [0.44, 0.74], [0.40, 0.77], [0, 0.77]], 30, RGB.plum); const crown = mesh(topHat.build(), { grain: 0.15, scale: 0.01, rough: 0.8, rim: [0.45, 0.15, 0.55] }, head); crown.position.set(0.10, 0.66, -0.04); crown.rotation.set(-0.12, 0, -0.16);
    const body = new Glow.Solid(); body.turned([[0, -0.4], [0.80, -0.4], [0.92, 0.1], [0.86, 0.6], [0.55, 1.05], [0.32, 1.2]], 32, RGB.plum); body.middle = [0, 0.5, 0]; body.face([[-0.26, 0.0, 0.95], [0.26, 0.0, 0.95], [0.22, 0.95, 0.70], [0, 1.12, 0.50], [-0.22, 0.95, 0.70]], RGB.shirt); body.middle = [0, 0, 0]; for (const y of [0.3, 0.55, 0.8]) body.box(0, y, 0.93 - (y - 0.2) * 0.32, 0.07, 0.07, 0.06, RGB.gold, { bevel: 0.02, glow: 0.2 }); for (const d of [-1, 1]) body.box(d * 0.15, 1.05, 0.66, 0.26, 0.17, 0.08, RGB.red, { bevel: 0.04 }); body.box(0, 1.05, 0.69, 0.09, 0.10, 0.09, RGB.red2, { bevel: 0.03 });
    mesh(body.build(), { grain: 0.12, scale: 0.01, rough: 0.85, rim: [0.40, 0.14, 0.5] }, goblin);
    const arms = [-1, 1].map((side) => { const sleeve = mesh(new Glow.Solid().turned([[0.10, 0], [0.19, 0.06], [0.17, 0.5], [0.15, 0.92], [0.20, 1], [0, 1]], 16, [RGB.plum, RGB.plum, RGB.plum, RGB.plum, RGB.gold, RGB.gold]).build(), { grain: 0.1, scale: 0.01, rough: 0.85, rim: [0.40, 0.14, 0.5] }, goblin), hand = new T.Group(); goblin.add(hand); mesh(blob(0, 0, 0, 0.15, 0.10, 0.16, RGB.skin, { n: 18 }), skin, hand); const fingers = [-1, 0, 1].map((k) => { const f = mesh(soft((d) => [d[0] * 0.05, d[1] * 0.05, 0.12 + d[2] * 0.15], (p) => (p[2] > 0.22 ? RGB.lip : RGB.skin), { n: 12 }), skin, hand); f.position.set(k * 0.085, 0, 0.06); f.rotation.y = k * 0.25; return f; }); return { sleeve, hand, fingers, side }; });
    const egg = mesh(blob(0, 0.21, 0, 0.17, 0.22, 0.17, (p) => (U.vnoise(p[0] * 14 + 9, p[1] * 14 + p[2] * 9) > 0.62 ? RGB.teal : RGB.cream)), { grain: 0.05, rough: 0.4 }); egg.position.set(-1.62, 0.17, 1.5);
    const dots = Glow.sprites(260); scene.add(dots);
    return (stage = { view, scene, camera, time, day, fill, key, back, lamps, prize, goblin, head, ears, nose, eyes, lips, mouth, teeth, crown, arms, egg, dots, N });
  }

  // How each mood sets the face: smile, open mouth, width, upper lid, lower lid, slant of the brows and their height.
  const FACE = { greedy: [0.95, 0.22, 0.60, 0.30, 0.20, 0.32, 0], sly: [0.70, 0.05, 0.54, 0.62, 0.42, 0.40, -0.03], glad: [1.05, 0.52, 0.62, 0.18, 0.55, 0.05, 0.10], sad: [-0.80, 0.10, 0.34, 0.34, 0.10, -0.60, 0.08], bored: [-0.12, 0.02, 0.36, 0.74, 0.10, 0.02, -0.02], kind: [0.75, 0.16, 0.48, 0.24, 0.30, -0.16, 0.06] };
  const up3 = T && new T.Vector3(0, 1, 0), way = T && new T.Vector3();
  function render(ctx, S) {
    const s = open(); if (!s) { U.text(ctx, 'This demo needs WebGL, which is not available in this browser', W / 2, VIEW / 2, C.bad, 12, 'center'); return; }
    const t = S.t, d = S.day, f = S.face, { dots } = s; s.time.value = t; s.day.value = d;
    s.fill.intensity = lerp(1.0, 1.7, d); s.fill.color.setRGB(lerp(0.60, 1, d), lerp(0.42, 0.95, d), 1 - 0.1 * d); s.key.intensity = lerp(2.5, 3.0, d); s.back.intensity = lerp(2.4, 0.9, d); s.back.color.setRGB(lerp(0.6, 1, d), lerp(0.14, 0.9, d), lerp(1, 0.7, d)); s.lamps.forEach((l, k) => { l.intensity = lerp(6, 2, d) * (0.9 + 0.1 * U.noise1(t * 6, k)); });
    const talk = S.since < 1.3 && S.page !== 'bill' ? Math.abs(Math.sin(S.since * 17)) * 0.16 : 0, laugh = S.laugh, breathe = Math.sin(t * 2.1) * 0.015, bounce = Math.abs(Math.sin(t * 14)) * 0.10 * laugh;
    s.goblin.position.y = breathe + bounce - 0.25 * S.hide; s.head.rotation.set(-S.look[1] * 0.10 - 0.13, S.look[0] * 0.30, Math.sin(t * 0.9) * 0.035 + S.tilt + Math.sin(t * 22) * 0.04 * laugh);
    s.ears.forEach((e, k) => { const side = k ? 1 : -1; e.rotation.z = side * (0.06 + f[5] * 0.22 + Math.sin(t * 1.7 + k) * 0.05 + 0.25 * Math.max(0, Math.sin(t * 0.7 + k * 2) - 0.93) * 6 * Math.sin(t * 30) * 0.3 - (f[0] < -0.4 ? 0.42 : 0)); e.rotation.y = -side * 0.35; });
    const blink = Math.max(0, 1 - Math.abs(((t * 0.31) % 1) - 0.5) * 60);
    s.eyes.forEach(({ pupil, glint, lid, low, brow, side }) => {
      const x = clamp(S.look[0] * 0.17 - side * 0.02, -0.15, 0.15), y = clamp(S.look[1] * 0.14, -0.13, 0.13), z = 0.215 * Math.sqrt(Math.max(0.2, 1 - (x / 0.255) ** 2 - (y / 0.265) ** 2)); pupil.position.set(x, y, z - 0.005); pupil.rotation.set(-y * 3, x * 3.4, 0); glint.position.set(x + 0.04, y + 0.045, z + 0.035);
      lid.rotation.x = lerp(-0.62, 1.05, Math.max(f[3], blink)); lid.rotation.z = -side * f[5] * 0.5; low.rotation.x = lerp(0.75, -0.42, Math.max(f[4], blink * 0.6)); brow.rotation.z = side * (0.12 + f[5] * 0.75); brow.position.y = 0.52 + f[6] - Math.max(0, f[5]) * 0.05;
    });
    const wideM = f[2], openM = f[1] + talk + laugh * 0.3 * Math.abs(Math.sin(t * 13)), base = -0.38 - f[0] * 0.07, edge = (m, grow, out) => { const p = m.geometry.attributes.position; for (let k = 0; k <= s.N; k++) { const q = k / s.N * 2 - 1, x = q * (wideM + grow), round = Math.max(0, 1 - q * q), middle = base + f[0] * 0.21 * q * q, a = middle + openM * 0.20 * Math.sqrt(round) + grow * 0.9, b = middle - openM * 0.62 * round - grow * 0.9 - 0.006; p.setXYZ(k * 2, x, a, front(x, a) + out); p.setXYZ(k * 2 + 1, x, b, front(x, b) + out); } p.needsUpdate = true; };
    edge(s.lips, 0.028, 0.012); edge(s.mouth, 0, 0.022);
    s.teeth.forEach(({ s: q, m }) => { const x = q * wideM, y = base + f[0] * 0.21 * q * q + openM * 0.20 * Math.sqrt(1 - q * q); m.position.set(x, y, front(x, y) + 0.03); m.scale.setScalar(clamp(0.45 + openM * 1.6, 0.45, 1.05)); });
    s.crown.rotation.z = -0.16 + 0.10 * laugh * Math.sin(t * 20);
    const rub = S.rub; s.arms.forEach(({ sleeve, hand, fingers, side }) => {
      const x = lerp(side * 1.02, side * 0.15 + Math.sin(t * 9) * 0.03 * side, rub), y = lerp(0.27 + Math.max(0, Math.sin(t * 3 + side)) * 0.02, 0.66 + Math.sin(t * 9 + side * 1.57) * 0.07, rub), z = lerp(1.42, 1.36, rub); hand.position.set(x, y, z); hand.rotation.set(lerp(0, -0.5, rub), lerp(-side * 0.25, -side * 0.9, rub), lerp(0, side * 1.0, rub)); fingers.forEach((g, k) => { g.rotation.x = rub > 0.5 ? 0.5 : 0.12 + Math.max(0, Math.sin(t * 7 - k * 0.8)) * -0.45 * (S.page === 'fair' || S.page === 'pay' ? 1 : 0.2); });
      const from = [side * 0.74, 0.86, 0.15]; way.set(x - from[0], y - from[1], z - 0.12 - from[2]); sleeve.scale.set(1, way.length(), 1); sleeve.position.set(...from); sleeve.quaternion.setFromUnitVectors(up3, way.normalize());
    });
    s.prize.visible = !S.hat; s.prize.position.y = 0.62 + Math.abs(Math.sin(t * 2.4)) * 0.05 * (1 - d); s.prize.rotation.y = t * 0.7; s.egg.visible = S.page === 'egg'; s.egg.rotation.z = Math.sin(t * 16) * 0.10 * Math.max(0, Math.sin(t * 2.6));
    dots.begin();
    if (!S.hat && d < 0.5) for (let k = 0; k < 9; k++) { const a = (t * 0.6 + k / 9) % 1; dots.put(-2.45 + (U.hash(k, 1) - 0.5) * 1.5, 0.6 + U.hash(k, 2) * 1.2 + a * 0.3, 1.6, 0.075 * Math.sin(a * Math.PI), [2.2, 1.5, 0.5], 0.9, DOT.glow); }
    for (const c of S.coins) if (c.t > 0) { const u = c.t / 0.75, h = U.hash(c.seed, 1) - 0.5; dots.put(lerp(h * 2.4, 2.55 + h * 0.5, u), lerp(-0.5, 0.75, u) + Math.sin(u * Math.PI) * 1.5, lerp(3.4, 1.3, u), 0.085, [2.0, 1.25, 0.25], 1, DOT.disc, { solid: 1, tall: Math.abs(Math.cos(c.t * 14 + c.seed)) * 0.85 + 0.15 }); }
    if (f[0] < -0.4) for (let k = 0; k < 10; k++) { const a = (t * 0.9 + k * 0.1) % 1, side = k % 2 ? 1 : -1; dots.put(side * (0.42 + a * 0.12), 1.88 - a * a * 1.5, 0.98 + a * 0.25, 0.05 * (1 - a * 0.3), [0.5, 1.0, 1.6], 0.9 * (1 - a), DOT.disc, { solid: 0.6, tall: 1.5 }); }
    dots.end(); s.camera.position.x = Math.sin(t * 0.3) * 0.12; s.camera.lookAt(0, 1.62, 0);
    s.view.draw(ctx, s.scene, s.camera, [0, 0, W, VIEW], { glow: 0.34, time: t, expose: lerp(0.95, 0.98, d) });
  }

  // ---------------------------------------------------------------- the sign under the counter
  const round = (ctx, x, y, w, h, r, fill, stroke, width = 2) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); ctx.lineWidth = 1; } };
  const put = (ctx, text, x, y, size, color, align = 'center', weight = 600, family) => { ctx.font = U.font(size, weight, family); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); };
  function gem(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.25); ctx.lineTo(x - r * 0.5, y - r * 0.8); ctx.lineTo(x + r * 0.5, y - r * 0.8); ctx.lineTo(x + r, y - r * 0.25); ctx.lineTo(x, y + r); ctx.closePath(); ctx.fillStyle = '#58e0c8'; ctx.fill(); ctx.beginPath(); ctx.moveTo(x - r * 0.42, y - r * 0.25); ctx.lineTo(x, y + r); ctx.lineTo(x + r * 0.42, y - r * 0.25); ctx.closePath(); ctx.fillStyle = '#c2fff2'; ctx.fill(); ctx.strokeStyle = '#0d4f49'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.25); ctx.lineTo(x + r, y - r * 0.25); ctx.stroke(); }
  function panel(ctx, S) {
    ctx.save(); ctx.translate(0, VIEW); ctx.beginPath(); ctx.rect(0, 0, W, PANEL); ctx.clip();
    if (S.honest) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, PANEL); ctx.fillStyle = '#8a5430'; ctx.fillRect(0, 0, W, 5); }
    else {
      ctx.fillStyle = PLUM; ctx.fillRect(0, 0, W, PANEL); ctx.fillStyle = '#5c2a78'; for (let k = 0; k < 16; k += 2) { const a = k / 16 * TAU + S.t * 0.16, b = a + TAU / 16; ctx.beginPath(); ctx.moveTo(W / 2, 120); ctx.lineTo(W / 2 + Math.cos(a) * 500, 120 + Math.sin(a) * 500); ctx.lineTo(W / 2 + Math.cos(b) * 500, 120 + Math.sin(b) * 500); ctx.fill(); }
      for (let k = 0; k < 40; k++) { const on = (k + Math.floor(S.t * 5)) % 3 === 0; U.circle(ctx, 8 + k * 16, 8, 3.6, on ? '#fff0b0' : '#b07a2a'); }
    }
    if (S.page !== 'bill') for (const p of parts(S)) part(ctx, S, p);
    ctx.restore();
  }
  function part(ctx, S, p) {
    const t = S.t, hot = S.hover === p.id && p.id;
    if (p.k === 'text') { const x = p.x + (p.shake ? Math.sin(t * 31) * (S.timer < 3 ? 1.6 : 0) : 0); put(ctx, p.text, x, p.y, p.size, p.color || (S.honest ? INK : CREAM), p.left ? 'left' : p.right ? 'right' : 'center', p.bold ? 700 : 500); }
    if (p.k === 'row') { round(ctx, p.x, p.y, p.w, 32, 6, hot ? '#7a4a96' : '#4b2362'); if (!p.fixed) { round(ctx, p.x + 9, p.y + 8, 16, 16, 3, p.on ? '#8f6aa5' : null, '#8f6aa5', 1.5); if (p.on) { ctx.strokeStyle = PLUM; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(p.x + 12, p.y + 16); ctx.lineTo(p.x + 16, p.y + 20); ctx.lineTo(p.x + 22, p.y + 11); ctx.stroke(); ctx.lineWidth = 1; } } const ink = p.small ? '#b795cb' : CREAM, size = p.small ? 14.5 : 18; put(ctx, p.text, p.x + (p.fixed ? 12 : 34), p.y + 22, size, ink, 'left', p.small ? 500 : 600); put(ctx, p.cost, p.x + p.w - 12, p.y + 22, size, ink, 'right', p.small ? 500 : 600); }
    if (p.k === 'button') {
      const { x, y, w, h, look } = p, cx = x + w / 2, cy = y + h / 2;
      if (look === 'gold' || look === 'violet') {
        const s = 1 + (look === 'gold' ? 0.018 * Math.sin(t * 6) : 0) + (hot ? 0.02 : 0); ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); const [a, b, edge, ink] = look === 'gold' ? ['#ffe27a', '#ffab1f', '#a8570a', '#4a2205'] : ['#b48bff', '#7a46d8', '#3d1c86', '#ffffff'];
        round(ctx, x, y + 5, w, h, 16, edge); const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); round(ctx, x, y, w, h, 16, g, edge, 2); ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.clip(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#ffffff'; const sweep = x - 80 + ((t * 260) % (w + 420)); ctx.beginPath(); ctx.moveTo(sweep, y); ctx.lineTo(sweep + 34, y); ctx.lineTo(sweep + 4, y + h); ctx.lineTo(sweep - 30, y + h); ctx.fill(); ctx.restore();
        if (p.under) { gem(ctx, x + 38, y + 38, 17); put(ctx, p.text, x + 64, y + 46, 25, ink, 'left', 700); put(ctx, p.under, cx, y + 86, 25, ink, 'center', 600); } else put(ctx, p.text, cx, cy + 9, 26, ink, 'center', 700);
        ctx.restore(); if (p.badge) { ctx.save(); ctx.translate(x + w - 36, y + 2); ctx.rotate(0.10); round(ctx, -62, -15, 116, 28, 14, RED, CREAM, 2); put(ctx, p.badge, -4, 5, 16, CREAM); ctx.restore(); }
      }
      if (look === 'faint') { put(ctx, p.text, cx, cy + 5, 15.5, hot ? '#e6cff2' : '#a883bd', 'center', 500); const l = ctx.measureText(p.text).width; ctx.fillStyle = '#a883bd80'; ctx.fillRect(cx - l / 2, cy + 9, l, 1); }
      if (look === 'plain') { round(ctx, x, y, w, h, 8, hot ? '#2f7d62' : '#1f6b52'); put(ctx, p.text, cx, cy + 7, 21, CREAM); }
      if (look === 'line') { round(ctx, x, y, w, h, 8, hot ? '#e8d8b4' : null, INK, 2); put(ctx, p.text, cx, cy + 7, 21, INK); }
    }
    if (p.k === 'mark' && S.named) stamp(ctx, clamp(p.x, 84, W - 84), Math.max(24, p.y), TRICKS[p.id][0], p.turn, ease(S.since * 2.4 - 0.5));
  }
  function stamp(ctx, x, y, text, turn, show) { if (show <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(turn); const s = 1.7 - 0.7 * show; ctx.scale(s, s); ctx.globalAlpha = show; ctx.font = U.font(16, 700); const w = ctx.measureText(text).width + 20; round(ctx, -w / 2, -15, w, 29, 5, CREAM, RED, 2.5); put(ctx, text, 0, 5, 16, RED, 'center', 700); ctx.restore(); }

  function overlay(ctx, S) {
    const say = S.say || SAYS[S.page];
    round(ctx, 12, 12, 0, 0, 0); ctx.font = U.font(16, 600); const task = S.hat ? 'You have the hat. Now leave' : 'Buy the red hat. Nothing else', tw = ctx.measureText(task).width + 24; round(ctx, 12, 12, tw, 31, 15.5, C.bg + 'd8'); put(ctx, task, 24, 33, 16, C.ink, 'left');
    const have = `${money(WALLET - S.spent)}`; ctx.font = U.font(18, 700); const mw = ctx.measureText(have).width + 24, gems = !S.honest ? ctx.measureText(String(S.gems)).width + 46 : 0; round(ctx, W - 12 - mw, 12, mw, 31, 15.5, C.bg + 'd8'); put(ctx, have, W - 24, 34, 18, C.ink, 'right', 700); if (gems) { round(ctx, W - 20 - mw - gems, 12, gems, 31, 15.5, C.bg + 'd8'); gem(ctx, W - 20 - mw - gems + 20, 28, 9); put(ctx, String(S.gems), W - 32 - mw, 34, 18, '#8ff0dd', 'right', 700); }
    if (say && S.page !== 'bill') {
      const grow = ease(S.since * 6), words = say.split(' '), rows = ['']; ctx.font = U.font(18, 600); for (const w of words) { const next = `${rows.at(-1)} ${w}`.trim(); if (ctx.measureText(next).width > 168) rows.push(w); else rows[rows.length - 1] = next; }
      const w = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 28, h = rows.length * 23 + 18, x = 16, y = 58; ctx.save(); ctx.translate(x + w, y + h * 0.6); ctx.scale(grow, grow); ctx.translate(-x - w, -y - h * 0.6); ctx.fillStyle = CREAM; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + w - 6, y + h * 0.42); ctx.lineTo(x + w + 24, y + h * 0.82); ctx.lineTo(x + w - 6, y + h * 0.78); ctx.fill(); rows.forEach((r, k) => put(ctx, r, x + 14, y + 27 + k * 23, 18, INK, 'left')); ctx.restore();
    }
  }

  // ---------------------------------------------------------------- the receipt
  const AGAIN = [176, 0, 288, 44];
  function receipt(ctx, S) {
    const b = S.bill, x = 62, w = W - 124, wait = b.honest && S.before, rows = b.lines.length, tall = b.honest ? (wait ? 286 : 262) : 178 + rows * 29 + b.free.length * 23 + (b.free.length ? 34 : 0), y = Math.max(10, (H - tall) / 2 - 8) + (1 - ease(S.since * 1.5)) * (H - 20);
    ctx.fillStyle = '#0c0710b8'; ctx.globalAlpha = ease(S.since * 3); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k <= 40; k++) ctx.lineTo(x + w * k / 40, y + (k % 2 ? 6 : 0)); for (let k = 40; k >= 0; k--) ctx.lineTo(x + w * k / 40, y + tall - (k % 2 ? 6 : 0)); ctx.fill();
    let at = y + 38; const left = x + 24, right = x + w - 24, rule = (yy) => { ctx.strokeStyle = '#b9a98c'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(right, yy); ctx.stroke(); ctx.setLineDash([]); };
    put(ctx, 'GRIZZLE\'S HATS', left, at, 20, INK, 'left', 400, U.MONO); put(ctx, `${b.taps} taps, ${Math.round(b.time)} s`, right, at, 17, SOFT, 'right', 400, U.MONO); at += 14; rule(at); at += 27;
    if (!b.lines.length) { put(ctx, 'Nothing. You left without the hat.', left, at, 17, INK, 'left', 500); at += 29; }
    b.lines.forEach(([id, text, cents], k) => { if (S.since > 0.5 + k * 0.25) { put(ctx, text, left, at, 17, id ? RED : INK, 'left', 600); put(ctx, money(cents), right, at, 18, id ? RED : INK, 'right', 400, U.MONO); } at += 29; });
    rule(at - 14); at += 14; put(ctx, 'You paid', left, at, 21, INK, 'left', 700); put(ctx, money(b.total), right, at, 25, INK, 'right', 400, U.MONO); at += 14;
    if (b.free.length) { at += 10; put(ctx, 'And to keep you there', left, at + 10, 15.5, SOFT, 'left', 600); at += 33; b.free.forEach((id, k) => { if (S.since > 1.4 + k * 0.14) { put(ctx, TRICKS[id][0], left, at, 15.5, RED, 'left', 700); put(ctx, TRICKS[id][1], left + 152, at, 14.5, INK, 'left', 500); } at += 23; }); }
    if (b.honest) { at += 26; put(ctx, 'No tricks.', left, at, 17, '#1f6b52', 'left', 600); if (wait) { at += 26; put(ctx, `Last time: ${money(wait.total)}, ${wait.taps} taps, ${Math.round(wait.time)} s and ${wait.tricks} tricks.`, left, at, 16, RED, 'left', 600); } at += 6; }
    AGAIN[1] = y + tall - 62; const hot = S.hover === 'again'; round(ctx, ...AGAIN, 8, hot ? '#2f7d62' : b.honest ? PLUM : '#1f6b52'); put(ctx, b.honest ? 'Back to the tricks' : 'Same shop, made honest', AGAIN[0] + AGAIN[2] / 2, AGAIN[1] + 29, 19, CREAM);
  }

  // ---------------------------------------------------------------- running it
  const TOUR = { dark: [['want', 2.6], ['pack1', 3.0], ['order', 3.2], ['next', 1.3], ['egg', 1.4], ['leave', 1.8], ['mean', 2.0], ['mean', 0.8], ['mean', 0.9], ['ok', 2.4], ['leave', 1.4], ['mean', 1.0], ['cancel', 1.6], ['fine', 2.2], ['again', 7.5]], fair: [['buy', 1.8], ['pay', 1.6], ['bye', 1.4], ['again', 6.0]] };
  function visit(old = {}, honest = false) {
    return { t: old.t || 0, honest, page: honest ? 'fair' : 'hat', since: 0, timer: 8, gems: 0, spent: 0, hat: false, egg: false, covered: false, tick: true, dodge: 0, tricks: new Set(), last: '', taps: 0, time: 0, bill: null, before: null, say: '', hover: '', named: old.named ?? true, coins: [], seed: old.seed || 0, jump: 0, laugh: 0, rub: old.rub || 0, tilt: 0, hide: 0, day: old.day ?? 0, look: old.look || [0, 0], face: old.face || [...FACE.greedy], mine: old.mine || false, stop: 0, hand: old.hand || { x: 420, y: 470, show: 0, press: 0 } };
  }
  const spot = (S, id) => { if (id === 'again') return S.page === 'bill' ? AGAIN : null; const p = parts(S).find((q) => q.id === id); return p && [p.x, p.y + VIEW, p.w, p.h || 32]; };
  function dodge(S) { if (S.dodge > 1) return false; S.dodge++; S.laugh = 1; trick(S, 'dodge'); return true; }
  function tour(S, dt) {
    const plan = TOUR[S.honest ? 'fair' : 'dark'], [id, hold] = plan[S.stop] || plan[0], h = S.hand, box = spot(S, id); h.show = toward(h.show, 1, 6, dt); h.press = Math.max(0, h.press - dt * 2.6); S.wait = (S.wait || 0) + dt;
    if (!box) return; const go = S.wait > hold - 0.5, x = go ? box[0] + box[2] * 0.55 : lerp(h.x, 470, 0), y = go ? box[1] + box[3] * 0.6 : h.y; h.x = toward(h.x, x, 11, dt); h.y = toward(h.y, y, 11, dt);
    if (S.wait > hold) { h.press = 1; S.wait = 0; S.stop++; if (id === 'mean' && dodge(S)) return; act(S, id); if (id === 'again') { S.stop = 0; S.wait = 0; } }
  }
  function update(S, dt, P, I) {
    if (!I.auto && !S.mine) { Object.assign(S, visit({ ...S, mine: true }), { mine: true }); S.first = true; }
    S.t += dt; S.since += dt; S.named = !S.mine || P.names; if (S.page !== 'bill') S.time += dt;
    if (S.page === 'hat' || S.page === 'packs') { S.timer -= dt; if (S.timer < 0) { S.timer = 8; S.say = 'Lucky you! One more sale.'; S.saidAt = S.t; trick(S, 'clock'); } }
    if (S.say && S.t - (S.saidAt ?? S.t) > 2.6) S.say = ''; if (S.say && S.saidAt == null) S.saidAt = S.t; if (!S.say) S.saidAt = null;
    const page = S.page;
    if (S.mine) {
      const m = I.mouse, inside = (b) => b && m.x >= b[0] && m.x <= b[0] + b[2] && m.y >= b[1] && m.y <= b[1] + b[3], ids = page === 'bill' ? ['again'] : parts(S).filter((p) => p.id && p.k !== 'mark').map((p) => p.id), over = m.inside ? ids.find((id) => inside(spot(S, id))) || '' : ''; S.hover = over;
      // the first press only takes over the shop
      if (S.first) S.first = false; else if (over === 'mean' && S.since > 0.3 && dodge(S)) { S.hover = ''; S.taps += m.clicked; } else if (m.clicked && over && S.since > 0.12) act(S, over);
    } else tour(S, dt);
    if (S.page !== page) { S.say = ''; }
    const eye = S.mine ? [I.mouse.x, I.mouse.y] : [S.hand.x, S.hand.y]; S.look[0] = toward(S.look[0], clamp((eye[0] - W / 2) / 260, -1, 1), 9, dt); S.look[1] = toward(S.look[1], clamp((150 - eye[1]) / 230, -1, 1), 9, dt);
    const want = FACE[MOOD[S.page]]; S.face = S.face.map((v, k) => toward(v, want[k], 8, dt)); S.rub = toward(S.rub, ['hat', 'packs', 'egg', 'daily'].includes(S.page) ? 1 : 0, 5, dt); S.laugh = toward(S.laugh, 0, 1.5, dt); S.tilt = toward(S.tilt, S.page === 'sad' ? 0.16 : S.page === 'cancel' ? -0.12 : 0, 5, dt); S.day = toward(S.day, S.honest ? 1 : 0, 2.6, dt); S.jump = toward(S.jump, 0, 4, dt);
    S.coins = S.coins.filter((c) => (c.t += dt) < 0.75);
  }
  const WHY = {
    scarce: '"The last one" is a fake shortage: count the hats on the shelf behind the goblin.', clock: 'The clock starts again on every page. It measures nothing, and it is only there to stop you from thinking.', gems: 'The hat costs 300 gems and the packs hold 250 or 550. No pack fits, so everybody pays at least $5.98 for a $3.00 hat.', tick: 'The insurance was ticked before you came, in small gray letters. Taking no action counted as a yes.', egg: 'The Buy button sat exactly where Continue had been, and one press was enough. A purchase should need a second, deliberate step.', shame: 'To say no you had to insult yourself. A plain "No, thanks" would have been honest.', dodge: 'The big button stands still and the way out runs off. Leaving should be as easy as buying.', words: 'OK cancels the leaving, and Cancel cancels the canceling. The words are chosen so that you get it wrong.', nag: 'You already said no. An honest shop asks once.', daily: 'Now the shop owns a piece of tomorrow as well. A streak that punishes one missed day works against you.',
  };
  function reading(S) {
    if (S.page === 'bill') return S.honest ? 'The same hat and the same goblin. He earned less today, and you may come back because you want to.' : !S.bill.hat ? 'You left without the hat. In this shop that was the cheapest way out.' : `The hat was worth ${money(FAIR)}. ${S.bill.total > FAIR ? `The goblin earned ${money(S.bill.total - FAIR)} more, from things you did not come for.` : ''}`;
    if (S.honest) return S.page === 'fair' ? 'The price stands there in money, and leaving is as large as buying.' : S.page === 'pay' ? 'A second step says what you get and what you pay. No is a plain no.' : 'Nothing asks you to stay.';
    return (S.named && WHY[S.last]) || 'You need one red hat. Try to buy it, and nothing else, and then leave.';
  }

  define('dark-patterns', {
    h: H,
    params: [{ k: 'names', label: 'Name each trick as it happens', type: 'bool', v: false }],
    play: { controls: 'buy only the red hat' },
    hint: 'A goblin sells a hat. In his first shop every page works against you: a price in gems, a clock that restarts, a box ticked for you, a Buy button where Continue was, an exit that runs away. The receipt names each trick and what it cost. Then the same shop sells the same hat with the price in money, one confirmation and an open door.',
    modelNote: 'Grizzle, his prices and his dollars are made up, and nothing here costs real money. The names of most tricks follow the list at deceptive.design. The receipt values gems at what you paid for each of them.',
    init: () => visit(),
    update,
    draw(ctx, S) {
      render(ctx, S); panel(ctx, S); overlay(ctx, S); if (S.page === 'bill') receipt(ctx, S);
      const h = S.hand; if (!S.mine && h.show > 0.02) { ctx.save(); ctx.translate(h.x, h.y); if (h.press > 0) { ctx.globalAlpha = h.press; ctx.lineWidth = 3; U.circle(ctx, 0, 0, 10 + 24 * (1 - h.press), null, CREAM); } ctx.globalAlpha = h.show; ctx.scale(1.6, 1.6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 15); ctx.lineTo(3.6, 11.8); ctx.lineTo(6, 17); ctx.lineTo(8.6, 15.8); ctx.lineTo(6.2, 10.8); ctx.lineTo(11, 10.6); ctx.closePath(); ctx.fillStyle = CREAM; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); }
      U.captions = [{ color: S.honest ? C.good : C.bad, caption: reading(S) }];
    },
  });
})();
