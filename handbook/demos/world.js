// Pixel world kit: flat banded skies, quiet parallax scenery, terrain, characters and props.
// Everything is painted once at half resolution, cached, and scaled up with hard edges.
(() => {
  const { U } = window.Demo;
  const { C } = U;

  const PIXEL = 2;
  const TILE = 320;
  const CACHE_LIMIT = 400;
  const SKY_STEPS = 18;

  const THEMES = {
    dusk: {
      sky: ['#2a6570', '#4d8a84', '#9cbf97', '#f0dba8'], disc: { color: '#fff3cf', x: 0.74, y: 0.5, r: 0.12 },
      layers: [['ridge', '#6fa08d', 0.3], ['ridge', '#477f78', 0.18], ['pines', '#2b5f62', '#24545a']],
      ground: ['#b9cf6d', '#6f9a4f', '#5b4238', '#765646', '#3c2a29'],
    },
    dawn: {
      sky: ['#10172a', '#1b2f4c', '#356474', '#b9826b', '#f4bd86'], disc: { color: '#fff1cf', x: 0.86, y: 0.7, r: 0.07 }, stars: 70, cloud: '#2c4a64',
      layers: [['ridge', '#46697a', 0.4], ['ridge', '#2b4d5d', 0.28], ['pines', '#173743', '#112b36']],
      ground: ['#d8b25c', '#a67a3e', '#4a353c', '#65494f', '#2a2029'],
    },
    night: {
      sky: ['#0a1626', '#10243a', '#1a3a50', '#2f5a68'], disc: { color: '#f4efd6', x: 0.78, y: 0.36, r: 0.08 }, stars: 28,
      layers: [['ridge', '#1f4252', 0.34], ['ridge', '#173343', 0.22], ['pines', '#0f2530', '#0b1c26']],
      ground: ['#7db38c', '#467a68', '#2f3f49', '#40545f', '#1c2831'],
    },
    city: {
      sky: ['#1d1a3d', '#42305f', '#8d4f70', '#f09c70'], disc: { color: '#ffe0a3', x: 0.7, y: 0.55, r: 0.14 },
      layers: [['towers', '#6b4b78', '#7d5b85', 0.56], ['towers', '#443561', '#e0b277', 0.36]],
      ground: ['#a39ab5', '#6d6584', '#3b3550', '#4d4666', '#262238'],
    },
    cavern: {
      sky: ['#0c1218', '#101b23', '#16262f', '#1d343c'],
      layers: [['ridge', '#1b3038', 0.5], ['spikes', '#14242c', '#0f1c23'], ['crystals', '#4fc3a8', '#2a7f78']],
      ground: ['#6d8a8c', '#47616a', '#2a3a43', '#3a4d57', '#18232a'],
    },
    castle: {
      sky: ['#1a1a24', '#1e1f2b', '#242633', '#2a2d3c'],
      layers: [['bricks', '#2a2c3b', '#262836'], ['arches', '#181a24']],
      ground: ['#9a93a6', '#6a6479', '#3a3848', '#4b485c', '#23222e'],
    },
    desert: {
      sky: ['#2f6f86', '#6fa79c', '#e2cd94', '#f7b271'], disc: { color: '#fff1c9', x: 0.3, y: 0.42, r: 0.13 },
      layers: [['mesas', '#c97f5a', 0.46], ['ridge', '#a85f47', 0.18]],
      ground: ['#f0c980', '#cf9a58', '#9a5f41', '#b4744e', '#6d3f30'],
    },
    snow: {
      sky: ['#22506e', '#4f86a0', '#a5cdd0', '#f6e8d0'], disc: { color: '#fffaf0', x: 0.62, y: 0.46, r: 0.1 },
      layers: [['ridge', '#8fb8c4', 0.42], ['ridge', '#5d8ea3', 0.24], ['pines', '#2c5b70', '#1f4557']],
      ground: ['#f7fbf8', '#b7d3da', '#56717f', '#6f8d9a', '#3a4f5c'],
    },
    space: {
      sky: ['#07080f', '#0a0d1a', '#10162a', '#1a2240'], disc: { color: '#e58f6a', shade: '#a6533f', x: 0.8, y: 0.34, r: 0.16 }, stars: 60,
      layers: [],
      ground: ['#8f95b8', '#5c6288', '#30344f', '#404564', '#1d2034'],
    },
    lab: {
      sky: ['#12201f', '#142524', '#172b29', '#1b3230'],
      layers: [['panels', '#1a302d']],
      ground: ['#86a79d', '#4f7068', '#263a37', '#34504b', '#172523'],
    },
  };

  const cache = new Map();
  let theme = THEMES.night;

  function cached(key, width, height, paint) {
    let canvas = cache.get(key);
    if (canvas) return canvas;
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    paint(canvas.getContext('2d'), canvas.width, canvas.height);
    cache.set(key, canvas);
    return canvas;
  }

  function blit(ctx, image, x, y, width, height) {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, x, y, width, height);
    ctx.imageSmoothingEnabled = smooth;
  }

  const channels = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  function mix(from, to, amount) {
    const target = channels(to);
    return `#${channels(from).map((value, k) => Math.round(U.lerp(value, target[k], amount)).toString(16).padStart(2, '0')).join('')}`;
  }

  // ---- scenery ----
  const ramp = (colors, position) => {
    const at = U.clamp(position, 0, 1) * (colors.length - 1), index = Math.min(Math.floor(at), colors.length - 2);
    return mix(colors[index], colors[index + 1], at - index);
  };

  // Vertical gradient in a few flat steps.
  function bands(ctx, width, height, horizon, colors, steps = SKY_STEPS) {
    for (let k = 0; k < steps; k++) {
      const top = Math.round((k / steps) * horizon);
      ctx.fillStyle = ramp(colors, k / (steps - 1));
      ctx.fillRect(0, top, width, height - top);
    }
  }

  function disc(ctx, cx, cy, radius, color, shade) {
    for (let y = -radius; y <= radius; y++) {
      const half = Math.round(Math.sqrt(radius ** 2 - y ** 2));
      ctx.fillStyle = color;
      ctx.fillRect(cx - half, cy + y, half * 2, 1);
      if (!shade) continue;
      ctx.fillStyle = shade;
      const lit = Math.round(Math.sqrt(Math.max(0, radius ** 2 - (y + radius * 0.35) ** 2)) - radius * 0.35);
      ctx.fillRect(cx + Math.max(-half, lit), cy + y, half - Math.max(-half, lit), 1);
    }
  }

  const LAYERS = {
    ridge(ctx, w, line, [color, amplitude], seed) {
      ctx.fillStyle = color;
      for (let x = 0; x < w; x++) {
        const angle = (x / w) * Math.PI * 2;
        const shape = Math.sin(angle * 2 + seed) * 0.6 + Math.sin(angle * 5 + seed * 2.3) * 0.3;
        const top = Math.round(line - line * amplitude * (shape * 0.5 + 0.62));
        ctx.fillRect(x, top, 1, line - top);
      }
    },
    mesas(ctx, w, line, [color, amplitude], seed) {
      for (let x = 10; x < w - 40; x += 46 + Math.floor(U.hash(x, seed) * 40)) {
        const width = 20 + Math.floor(U.hash(x, seed, 1) * 26), height = Math.round(line * amplitude * (0.5 + U.hash(x, seed, 2) * 0.5));
        for (let y = 0; y < height; y++) {
          const flare = Math.round((y / height) ** 3 * 8);
          ctx.fillStyle = y < 2 ? mix(color, '#ffffff', 0.18) : color;
          ctx.fillRect(x - flare, line - height + y, width + flare * 2, 1);
        }
      }
    },
    pines(ctx, w, line, [color, shade], seed) {
      for (let x = 10; x < w - 10; x += 15 + Math.floor(U.hash(x, seed) * 20)) {
        const height = Math.round(line * (0.14 + U.hash(x, seed, 1) * 0.16)), width = Math.max(4, height * 0.24);
        for (let row = 0; row < height; row++) {
          const half = Math.round((row / height) * width);
          ctx.fillStyle = color;
          ctx.fillRect(x - half, line - height + row, half * 2 + 1, 1);
          ctx.fillStyle = shade;
          ctx.fillRect(x + 1, line - height + row, half, 1);
        }
      }
    },
    towers(ctx, w, line, [color, light, amplitude], seed) {
      for (let x = 0; x < w;) {
        const width = Math.min(w - x, 14 + Math.floor(U.hash(x, seed) * 18)), height = Math.round(line * amplitude * (0.4 + U.hash(x, seed, 1) * 0.6));
        ctx.fillStyle = color;
        ctx.fillRect(x, line - height, width, height);
        ctx.fillStyle = light;
        for (let wy = line - height + 4; wy < line - 3; wy += 7) for (let wx = x + 4; wx < x + width - 5; wx += 6) if (U.hash(wx, wy, seed) > 0.8) ctx.fillRect(wx, wy, 2, 2);
        x += width;
      }
    },
    spikes(ctx, w, line, [color, shade], seed) {
      for (let x = 0; x < w; x += 22 + Math.floor(U.hash(x, seed) * 30)) {
        const length = Math.round(line * (0.12 + U.hash(x, seed, 1) * 0.3)), width = 5 + Math.floor(U.hash(x, seed, 2) * 6);
        for (let y = 0; y < length; y++) {
          const half = Math.round((1 - y / length) * width);
          ctx.fillStyle = color;
          ctx.fillRect(x - half, y, half * 2, 1);
          ctx.fillStyle = shade;
          ctx.fillRect(x, y, half, 1);
        }
      }
    },
    crystals(ctx, w, line, [color, shade], seed) {
      for (let x = 24; x < w - 12; x += 90 + Math.floor(U.hash(x, seed) * 70)) {
        for (const [offset, height] of [[-4, 8], [0, 15], [4, 10]]) {
          for (let y = 0; y < height; y++) {
            const half = y < 3 ? y * 0.7 : 2;
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(x + offset - half), line - height + y, Math.ceil(half), 1);
            ctx.fillStyle = shade;
            ctx.fillRect(x + offset, line - height + y, Math.ceil(half), 1);
          }
        }
      }
    },
    bricks(ctx, w, line, [color, shade], seed) {
      for (let y = 0; y < line; y += 6) for (let x = (y / 6) % 2 ? -6 : 0; x < w; x += 12) {
        if (U.hash(x, y, seed) < 0.9) continue;
        ctx.fillStyle = U.hash(x, y, seed + 1) > 0.5 ? color : shade;
        ctx.fillRect(x, y, 11, 5);
      }
    },
    arches(ctx, w, line, [color]) {
      const height = Math.round(line * 0.72), half = 17;
      for (let x = 40; x < w; x += 80) {
        for (let y = 0; y < height; y++) {
          const width = y < half ? Math.round(Math.sqrt(half ** 2 - (half - y) ** 2)) : half;
          ctx.fillStyle = color;
          ctx.fillRect(x - width, line - height + y + 2, width * 2, 1);
        }
      }
    },
    panels(ctx, w, line, [color]) {
      ctx.fillStyle = color;
      for (let x = 0; x < w; x += 64) for (let y = 0; y < line; y += 40) ctx.fillRect(x + 1, y + 1, 62, 38);
    },
  };

  // Fills a rect with a themed scene. line = height of the horizon inside the rect, camera = scroll in px,
  // ground = also draw terrain from the line down, sun = draw the sun, moon or planet of the theme,
  // tile = width of the repeating scenery, for views wider than a demo.
  function world(ctx, x, y, width, height, options = {}) {
    const { theme: name = 'night', line = height * 0.75, camera = 0, seed = 1, parallax = true, ground = false, sun = true, layers = true, tile = TILE } = options;
    theme = THEMES[name] || THEMES.night;
    const w = Math.ceil(width / PIXEL), h = Math.ceil(height / PIXEL), horizon = Math.round(line / PIXEL);
    const sky = cached(`sky:${name}:${w}:${h}:${horizon}:${seed}:${sun}`, w, h, (c) => {
      bands(c, w, h, horizon, theme.sky);
      for (let k = 0; k < (theme.stars || 0); k++) {
        c.fillStyle = k % 5 ? mix(theme.sky[2], C.ink, 0.45) : C.ink;
        c.fillRect(Math.floor(U.hash(k, 1, seed) * w), Math.floor(U.hash(k, 2, seed) * horizon * 0.85), 1, 1);
      }
      const body = sun && theme.disc;
      if (body) disc(c, Math.round(w * body.x), Math.round(horizon * body.y), Math.max(4, Math.round(horizon * body.r * 1.6)), body.color, body.shade);
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    blit(ctx, sky, x, y, w * PIXEL, h * PIXEL);
    if (layers) theme.layers.forEach(([kind, ...args], k) => {
      const image = cached(`layer:${name}:${k}:${horizon}:${seed}:${tile}`, tile, horizon, (c) => LAYERS[kind](c, tile, horizon, args, seed + k * 3.1));
      const speed = parallax ? [0.1, 0.25, 0.5][k] : 1, period = tile * PIXEL;
      const offset = Math.round((((camera * speed) % period) + period) % period / PIXEL) * PIXEL;
      for (let left = -offset; left < width; left += period) blit(ctx, image, x + left, y, period, horizon * PIXEL);
    });
    if (ground) {
      const period = tile * PIXEL, offset = Math.round((((camera % period) + period) % period) / PIXEL) * PIXEL;
      for (let left = -offset; left < width; left += period) platform(ctx, x + left, y + line, period, height - line, { open: true });
    }
    ctx.restore();
  }

  // Solid terrain with a lit top edge, in the palette of the last world drawn.
  // open = no darkened ends, for terrain that continues past the view.
  function platform(ctx, x, y, width, depth = 26, { open = false } = {}) {
    const [top, topShade, rock, light, shade] = theme.ground, w = Math.round(width / PIXEL), d = Math.max(3, Math.round(depth / PIXEL));
    const image = cached(`ground:${top}:${w}:${d}:${open}`, w, d, (ctx2) => {
      const rows = [[0, rock], [Math.round(Math.max(d, 18) * 0.62), mix(rock, shade, 0.5)]];
      for (const [from, color] of rows) { ctx2.fillStyle = color; ctx2.fillRect(0, from, w, d - from); }
      ctx2.fillStyle = light;
      for (let k = 0; k < (w * Math.min(d, 24)) / 260; k++) ctx2.fillRect(Math.floor(U.hash(k, 1, 5) * (w - 4)), 5 + Math.floor(U.hash(k, 2, 5) * 14), 3, 1);
      if (!open) { ctx2.fillStyle = shade; ctx2.fillRect(0, 0, 1, d); ctx2.fillRect(w - 1, 0, 1, d); }
      ctx2.fillStyle = topShade;
      ctx2.fillRect(0, 0, w, Math.min(d, 3));
      ctx2.fillStyle = top;
      ctx2.fillRect(0, 0, w, Math.min(d, 2));
    });
    blit(ctx, image, x, y, width, d * PIXEL);
  }

  // Dark drop between two platforms.
  function pit(ctx, x, y, width, depth) {
    const shade = theme.ground[4], w = Math.round(width / PIXEL), d = Math.round(depth / PIXEL);
    const image = cached(`pit:${shade}:${w}:${d}`, w, d, (c) => bands(c, w, d, d, [mix(shade, theme.sky[0], 0.5), mix(shade, C.bg, 0.5), C.bg]));
    blit(ctx, image, x, y, width, depth);
  }

  // ---- sprites ----
  const ROBOT = [
    '..wwwwwwww..', '.wwwwwwwwws.', '.wkkkkkkkks.', '.wkkkokkoks.', '.wkkkokkoks.', '.wkkkkkkkks.',
    '.wwwwwwwwss.', '..ssssssss..', '...oooood...', '..ooooooodd.', '..ooooooodd.', '...oooood...',
  ];
  const ROBOT_HURT = ROBOT.with(3, '.wkkkkkkkks.').with(4, '.wkkookooks.');
  const ROBOT_LEGS = {
    run: [
      ['...oo..dd...', '..oo....dd..', '..o......d..'], ['...oo.dd....', '...oo.dd....', '...o..d.....'],
      ['....dooo....', '...dd.oo....', '...d..o.....'], ['...oo.dd....', '...oo.dd....', '...o..d.....'],
    ],
    idle: [['...oo.dd....', '...oo.dd....', '...oo.dd....']],
    jump: [['...oo..dd...', '...ooo..dd..', '............']],
  };
  const BRUTE = [
    '.h............h.', '.hh..........hh.', '..hhoooooooohh..', '...oooooooood...', '..oooooooooodd..', '..oeeoooooeedd..',
    '..oekoooooekdd..', '..oooooooooodd..', '..okhkhkhkhkdd..', '.ooooooooooodd..', 'oooolllllloodddd', 'oooollllllloddod',
    'oo.olllllllod.dd', 'oo.oolllllood.dd', 'kk.oooooooodd.kk', '...oooo..dddd...', '...ooo....ddd...', '..kkko....kkkd..',
  ];
  const PROPS = {
    crate: ['bbbbbbbbbbbb', 'bllllllllllb', 'blbddddddblb', 'bldbddddbdlb', 'blddbddbddlb', 'bldddbbdddlb', 'bldddbbdddlb', 'blddbddbddlb', 'bldbddddbdlb', 'blbddddddblb', 'bllllllllllb', 'bbbbbbbbbbbb'],
    chest: ['..bbbbbbbbbb..', '.bllllllllllb.', 'bllllllllllllb', 'bddddddddddddb', 'bbbbbbyybbbbbb', 'blllllyylllllb', 'blllllyylllllb', 'bllllllllllllb', 'bddddddddddddb', 'bbbbbbbbbbbbbb'],
    chestOpen: ['.bbbbbbbbbbbb.', 'bddddddddddddb', 'bdkkkkkkkkkkdb', 'bkyykyyykyykkb', 'byyyyyyyyyyyyb', 'bbbbbbyybbbbbb', 'blllllyylllllb', 'bllllllllllllb', 'bddddddddddddb', 'bbbbbbbbbbbbbb'],
    coin: ['..yyyy..', '.ywwyyo.', 'ywyyyyoo', 'ywyyyyoo', 'ywyyyyoo', 'ywyyyyoo', '.yyyyoo.', '..oooo..'],
    heart: ['.rr..rr.', 'rwrrrrrr', 'rrrrrrrr', 'rrrrrrrR', '.rrrrrR.', '..rrrR..', '...rR...'],
    flag: ['sggggggg..', 'sgggggggg.', 'sggggggggg', 'sgggggggg.', 'sggggggg..', 's.........', 's.........', 's.........', 's.........', 's.........', 's.........', 's.........', 's.........', 's.........'],
    spikes: ['...w....w....w..', '...w....w....w..', '..wws..wws..wws.', '..wws..wws..wws.', '.wwwsswwwsswwwss', '.wwwsswwwsswwwss'],
    door: ['..bbbbbbbb..', '.bllllllllb.', 'bllddddddllb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'blddddddyydb', 'blddddddyydb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb', 'bldddddddddb'],
    doorOpen: ['..bbbbbbbb..', '.bkkkkkkkkb.', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb', 'bkkkkkkkkkkb'],
    server: ['kkkkkkkkkkkk', 'kssssssssssk', 'ksgskkkkkksk', 'kssssssssssk', 'kkkkkkkkkkkk', 'kssssssssssk', 'ksgsokkkkksk', 'kssssssssssk', 'kkkkkkkkkkkk', 'kssssssssssk', 'ksgskkkkkksk', 'kssssssssssk', 'kkkkkkkkkkkk', '.kk......kk.'],
    screen: ['kkkkkkkkkkkkkkkk', 'kiiiiiiiiiiiiiik', 'kiwiiiiiiiiiiiik', 'kiiiiiiiiiiiiiik', 'kiiiiiiiiiiiiiik', 'kiiiiiiiiiiiiiik', 'kiiiiiiiiiiiiiik', 'kkkkkkkkkkkkkkkk', '......ssss......', '....ssssssss....'],
    speaker: ['kkkkkkkkkk', 'kssssssssk', 'kssskksssk', 'ksskookssk', 'kssskksssk', 'kssssssssk', 'ksskkkkssk', 'kskkookksk', 'kskoooookk', 'kskkookksk', 'ksskkkkssk', 'kssssssssk', 'kkkkkkkkkk'],
    tree: ['.....gggg.....', '...gggggggg...', '..gwgggggggG..', '.ggggggggggGG.', '.gggggGgggggG.', 'ggggggggggGGGG', 'gggGggggggggGG', '.ggggggGggGGG.', '..GGgggggGGG..', '....GGbbGG....', '......bd......', '......bd......', '......bd......', '.....bbdd.....'],
    rock: ['....llll....', '..llllsss...', '.lllllsssd..', '.llllssssdd.', 'lllsssssdddd', 'lssssssddddd', '.sssssddddd.'],
    flask: ['..kkkk..', '...ww...', '...ww...', '..wiiw..', '.wiiiiw.', 'wiwiiiiw', 'wiiiiiiw', '.wwwwww.'],
    bolt: ['....yy', '...yy.', '..yy..', '.yyyy.', '...yy.', '..yy..', '.yy...', 'yy....'],
    shield: ['iiiiiiii', 'iwwiiiit', 'iwiiiiit', 'iiiiiiit', 'iiiiiitt', '.iiiitt.', '..iitt..', '...tt...'],
    ship: ['ww........', 'iwwss.....', '.iwwwsss..', 'oiwwwkkwws', 'ooiwwkkwws', 'oiwwwwwwss', '.iwwsss...', 'iwwss.....', 'ww........'],
    sword: ['.......ww', '......wws', '.....wws.', '....wws..', 'y..wws...', 'yywws....', '.yys.....', 'bbyy.....', 'bb..y....'],
    key: ['.yyy....', 'yy.yy...', 'y...yyyy', 'yy.yy.yy', '.yyy....'],
  };
  const PROP_COLORS = {
    w: '#f8f6ea', s: '#aeb8b4', k: '#1b2226', y: '#f6d365', o: '#e08f3c', r: '#ff7d66', R: '#c24a44', b: '#4d3226', l: '#b9834f', d: '#8b5c3a',
    g: '#8fbf6a', G: '#4f8a56', i: '#6fd3cf', t: '#3a8f96',
  };
  const ROCK_COLORS = { l: '#98a7a6', s: '#6d7c7e', d: '#4a585c' };

  function paintRows(ctx, rows, colors) {
    rows.forEach((row, y) => [...row].forEach((key, x) => {
      if (!colors[key]) return;
      ctx.fillStyle = colors[key];
      ctx.fillRect(x, y, 1, 1);
    }));
  }

  function outline(rows) {
    const solid = (x, y) => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
    return rows.map((row, y) => [...row].map((_, x) => (solid(x, y) && !(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1)) ? 'o' : '.')).join(''));
  }

  function spriteRows(kind, pose, frame, hurt) {
    if (pose === 'torso') return ROBOT;
    return kind === 'brute' ? BRUTE : [...(hurt ? ROBOT_HURT : ROBOT), ...ROBOT_LEGS[pose][frame]];
  }

  // Character with its feet at (x, y). The role color tints the robot's body and eyes, or the whole brute.
  // o = { h, sx, sy, color, face, lean, run: phase, air, ghost, flash, hurt, alpha, legs, kind: 'robot' | 'brute' }
  function hero(ctx, x, y, o = {}) {
    const { color = C.info, face = 1, kind = 'robot', hurt = false } = o;
    const pose = o.legs === false ? 'torso' : o.air ? 'jump' : o.run != null ? 'run' : 'idle';
    const frame = pose === 'run' ? ((Math.floor(o.run / (Math.PI / 2)) % 4) + 4) % 4 : 0;
    const style = o.ghost ? 'ghost' : o.flash ? 'flash' : 'solid';
    const rows = spriteRows(kind, pose, frame, hurt);
    const image = cached(`hero:${kind}:${pose}:${frame}:${hurt}:${style}:${color}`, rows[0].length, rows.length, (c) => {
      const tint = color.slice(0, 7), shade = mix(tint, '#1b2226', 0.32);
      if (style === 'ghost') return paintRows(c, outline(rows), { o: tint });
      if (style === 'flash') return paintRows(c, rows, Object.fromEntries([...'wskodlhe'].map((key) => [key, '#ffffff'])));
      return paintRows(c, rows, { w: '#f8f6ea', s: '#c9cdbf', k: '#1b2226', o: tint, d: shade, l: mix(tint, '#ffffff', 0.3), h: '#f3e6bd', e: '#fff3cf' });
    });
    const scale = (o.h || 24) / (kind === 'brute' ? rows.length : 15);
    const width = image.width * scale * (o.sx || 1), height = image.height * scale * (o.sy || 1);
    ctx.save();
    ctx.translate(x, y);
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.lean) ctx.transform(1, 0, -o.lean, 1, 0, 0);
    if (face < 0) ctx.scale(-1, 1);
    blit(ctx, image, -width / 2, -height, width, height);
    ctx.restore();
  }

  // Prop standing on (x, y). size = height in px.
  function prop(ctx, name, x, y, size, o = {}) {
    const rows = PROPS[name];
    const image = cached(`prop:${name}:${o.color || ''}`, rows[0].length, rows.length, (c) =>
      paintRows(c, rows, { ...PROP_COLORS, ...(name === 'rock' && ROCK_COLORS), ...(o.color && { g: o.color, i: o.color, G: mix(o.color, '#1b2226', 0.35), t: mix(o.color, '#1b2226', 0.35) }) }));
    const height = size || image.height * PIXEL, width = (height / image.height) * image.width;
    ctx.save();
    ctx.translate(x, y);
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.rot) { ctx.translate(0, -height / 2); ctx.rotate(o.rot); ctx.translate(0, height / 2); }
    if (o.face < 0) ctx.scale(-1, 1);
    blit(ctx, image, -width / 2, -height, width, height);
    ctx.restore();
  }

  function shadow(ctx, x, groundY, altitude = 0, width = 18) {
    const size = U.clamp(1 - altitude / 140, 0.25, 1), half = width * 0.6 * size;
    ctx.fillStyle = `rgba(8, 14, 16, ${0.42 * size})`;
    ctx.fillRect(x - half, groundY, half * 2, PIXEL);
    ctx.fillRect(x - half * 0.7, groundY + PIXEL, half * 1.4, PIXEL);
  }

  // Line of square pixels: blades, ropes, beams.
  function pixelLine(ctx, x0, y0, x1, y1, color, size = PIXEL) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / size));
    ctx.fillStyle = color;
    for (let k = 0; k <= steps; k++) ctx.fillRect(Math.round(U.lerp(x0, x1, k / steps) / size) * size - size / 2, Math.round(U.lerp(y0, y1, k / steps) / size) * size - size / 2, size, size);
  }

  function blade(ctx, x, y, angle, length, { color = '#f8f6ea', grip = C.accent } = {}) {
    const at = (r, side = 0) => [x + Math.cos(angle) * r - Math.sin(angle) * side, y + Math.sin(angle) * r + Math.cos(angle) * side];
    pixelLine(ctx, ...at(4), ...at(length, 0), mix(color, '#1b2226', 0.35), 4);
    pixelLine(ctx, ...at(6, -1), ...at(length - 2, -1), color, 3);
    pixelLine(ctx, ...at(8, -6), ...at(8, 6), grip, 3);
  }

  // Soft light pool.
  function glow(ctx, x, y, radius, color = C.accent, alpha = 0.35) {
    const r = Math.max(2, Math.round(radius / PIXEL));
    const image = cached(`glow:${r}:${color}`, r * 2, r * 2, (c) => {
      const light = c.createRadialGradient(r, r, 0, r, r, r);
      light.addColorStop(0, `${color}cc`);
      light.addColorStop(0.4, `${color}55`);
      light.addColorStop(1, `${color}00`);
      c.fillStyle = light;
      c.fillRect(0, 0, r * 2, r * 2);
    });
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function torch(ctx, x, y, time, size = 1) {
    glow(ctx, x, y - 18 * size, (46 + Math.sin(time * 9) * 3) * size, '#ffa24a', 0.5);
    ctx.fillStyle = '#4d3226';
    ctx.fillRect(x - 2 * size, y - 14 * size, 4 * size, 14 * size);
    for (const [color, width, height] of [['#e0562f', 10, 14], ['#ff9d42', 7, 10], ['#ffe9a8', 3, 5]]) {
      ctx.fillStyle = color;
      for (let row = 0; row < height; row += 2) {
        const sway = Math.round(Math.sin(time * 11 + row * 0.7) * (row / height) * 2) * size;
        const half = (width / 2) * (1 - (row / height) ** 1.6);
        ctx.fillRect(x + sway - half * size, y - (16 + row) * size, half * 2 * size, 2 * size);
      }
    }
  }

  function burst(ctx, x, y, radius, color = '#ffffff', points = 8, rotation = 0) {
    for (let k = 0; k < points; k++) {
      const angle = rotation + (k / points) * Math.PI * 2, reach = radius * (k % 2 ? 0.65 : 1);
      pixelLine(ctx, x + Math.cos(angle) * radius * 0.35, y + Math.sin(angle) * radius * 0.35, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, color, 3);
    }
  }

  const fx = {
    ...U.fx,
    draw(ctx, list) {
      for (const p of list) {
        const size = Math.max(PIXEL, Math.round(p.r * 1.6 * (0.5 + (0.5 * p.life) / p.max) / PIXEL) * PIXEL);
        ctx.globalAlpha = p.life / p.max > 0.35 ? 1 : 0.6;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x / PIXEL) * PIXEL - size / 2, Math.round(p.y / PIXEL) * PIXEL - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    },
  };

  const panel = (ctx, x, y, width, height) => U.shape(ctx, x, y, width, height, C.bg, C.line);

  function keycap(ctx, x, y, label, on, width = 22) {
    ctx.fillStyle = on ? mix(C.accent, C.bg, 0.45) : C.bg;
    ctx.fillRect(x, y + 3, width, 18);
    U.shape(ctx, x, y + (on ? 2 : 0), width, 18, on ? C.accent : C.bg2, C.line);
    U.text(ctx, label, x + width / 2, y + (on ? 15 : 13), on ? C.bg : C.ink, 11, 'center');
  }

  function planet(ctx, x, y, radius, color) {
    const r = Math.round(radius / PIXEL);
    blit(ctx, cached(`planet:${r}:${color}`, r * 2 + 1, r * 2 + 1, (c) => disc(c, r, r, r, color, mix(color, C.bg, 0.5))), x - r * PIXEL, y - r * PIXEL, (r * 2 + 1) * PIXEL, (r * 2 + 1) * PIXEL);
  }

  // Brick wall, any width.
  function wall(ctx, x, y, width, height, color = '#9a93a6') {
    const w = Math.max(1, Math.round(width / PIXEL)), h = Math.round(height / PIXEL);
    blit(ctx, cached(`wall:${w}:${h}:${color}`, w, h, (c) => {
      const mortar = mix(color, C.bg, 0.42);
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const course = Math.floor(py / 5), seam = py % 5 === 4 || (px + (course % 2) * 5) % 10 === 9;
        c.fillStyle = seam ? mortar : mix(color, C.bg, U.hash(Math.floor((px + (course % 2) * 5) / 10), course, 3) * 0.12);
        c.fillRect(px, py, 1, 1);
      }
      c.fillStyle = mix(color, '#ffffff', 0.35);
      c.fillRect(0, 0, w, 1);
    }), x, y, width, h * PIXEL);
  }

  // Flat-bottomed cloud, width in px.
  function cloud(ctx, x, y, width, color, seed = 1) {
    const w = Math.round(width / PIXEL), h = Math.round(w * 0.34);
    blit(ctx, cached(`cloud:${w}:${color}:${seed}`, w, h, (c) => {
      const puffs = Array.from({ length: 5 }, (_, k) => ({ x: w * (0.18 + k * 0.16), r: h * (0.42 + U.hash(k, seed) * 0.5) * (1 - Math.abs(k - 2) * 0.16) }));
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const inside = puffs.some((puff) => Math.hypot(px - puff.x, (py - h) * 1.1) < puff.r);
        if (!inside) continue;
        c.fillStyle = py / h > 0.72 ? mix(color, '#10172a', 0.22) : color;
        c.fillRect(px, py, 1, 1);
      }
    }), x, y, w * PIXEL, h * PIXEL);
  }

  // Dotted trail of square pixels.
  function trail(ctx, points, color, step = 1) {
    ctx.fillStyle = color;
    points.forEach(([x, y], k) => { if (k % step === 0) ctx.fillRect(Math.round(x / PIXEL) * PIXEL - PIXEL, Math.round(y / PIXEL) * PIXEL - PIXEL, PIXEL * 2, PIXEL * 2); });
  }

  // ---- top-down maps ----
  const FLOORS = { grass: ['#4f7f4a', '#5c8f52', '#6f9f58'], sand: ['#c99f63', '#d9b377', '#e8c88f'], stone: ['#39414a', '#424b54', '#4e5862'], snow: ['#b7d3da', '#cfe3e6', '#e6f2f1'], dirt: ['#5b4238', '#674b3e', '#765646'] };
  function field(ctx, x, y, width, height, { kind = 'grass', seed = 1 } = {}) {
    const w = Math.ceil(width / PIXEL), h = Math.ceil(height / PIXEL), [dark, base, light] = FLOORS[kind];
    blit(ctx, cached(`field:${kind}:${w}:${h}:${seed}`, w, h, (c) => {
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        c.fillStyle = U.vnoise(px / 46, py / 30, seed) > 0.62 ? mix(base, light, 0.45) : base;
        c.fillRect(px, py, 1, 1);
      }
      c.fillStyle = mix(base, dark, 0.6);
      for (let k = 0; k < (w * h) / 900; k++) {
        const px = Math.floor(U.hash(k, 1, seed) * w), py = Math.floor(U.hash(k, 2, seed) * h);
        if (kind === 'grass') { c.fillRect(px, py, 1, 2); c.fillRect(px + 2, py, 1, 2); c.fillRect(px + 1, py + 1, 1, 1); } else c.fillRect(px, py, 2, 1);
      }
    }), x, y, w * PIXEL, h * PIXEL);
  }

  // Terrain map from a height function returning 0..1. Returns a canvas of width x height texels.
  const BIOMES = [[0.3, '#1d4e66'], [0.4, '#2f7585'], [0.45, '#e2cd94'], [0.56, '#8fae5a'], [0.66, '#5a8a4f'], [0.76, '#7b8586'], [1, '#f2f5ee']].map(([top, color]) => [top, channels(color)]);
  function biomes(canvas, width, height, sample) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height);
    for (let y = 0, at = 0; y < height; y++) for (let x = 0; x < width; x++, at += 4) {
      const value = sample(x, y);
      image.data.set((BIOMES.find(([top]) => value < top) || BIOMES[BIOMES.length - 1])[1], at);
      image.data[at + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  // Curve through points drawn with square pixels.
  function curve(ctx, points, color, size = 3) {
    for (let k = 1; k < points.length; k++) pixelLine(ctx, ...points[k - 1], ...points[k], color, size);
  }

  // Filled chart area made of columns. color = one color or (index) => color.
  function area(ctx, points, base, color, { alpha = 0.3, step = 4, edge = 3 } = {}) {
    const pick = typeof color === 'function' ? color : () => color;
    let k = 0;
    if (points.length < 2) return;
    for (let x = Math.ceil(points[0][0] / step) * step; x <= points[points.length - 1][0]; x += step) {
      while (k < points.length - 2 && points[k + 1][0] < x) k++;
      const [x0, y0] = points[k], [x1, y1] = points[k + 1];
      const y = Math.round(U.lerp(y0, y1, U.clamp((x - x0) / Math.max(1e-6, x1 - x0), 0, 1)) / PIXEL) * PIXEL;
      ctx.fillStyle = pick(k);
      ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, step - 1, Math.max(0, base - y));
      ctx.globalAlpha = 1;
      ctx.fillRect(x, y, step, edge);
    }
  }

  // Arrow pointer with its tip at (x, y).
  const POINTER = ['k.........', 'kk........', 'kwk.......', 'kwwk......', 'kwwwk.....', 'kwwwwk....', 'kwwwwwk...', 'kwwwwwwk..', 'kwwwkkkkk.', 'kwkwwk....', 'kk.kwwk...', 'k...kk....'];
  const pointer = (ctx, x, y) => blit(ctx, cached('pointer', 10, 12, (c) => paintRows(c, POINTER, PROP_COLORS)), x, y, 20, 24);

  // Flat backdrop for diagrams.
  function clear(ctx, height, color = C.bg) {
    theme = THEMES.night;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, U.W, height);
  }

  Object.assign(U, { world, platform, pit, hero, prop, shadow, pixelLine, blade, glow, torch, burst, fx, clear, mix, panel, keycap, trail, planet, cloud, wall, field, biomes, blit, curve, area, pointer, themes: THEMES });
  U.ground = (ctx, x, y, width, depth = 8) => platform(ctx, x, y, width, depth);
})();
