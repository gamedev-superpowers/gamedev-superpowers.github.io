// Shared three.js renderers: one WebGL context per depth mode, reused by every 3D demo
// (browsers cap live WebGL contexts at ~16). A demo renders into the shared canvas,
// copies the pixels into a rectangle of its own 2D canvas, then draws annotations on top.
(() => {
  const { U } = window.Demo; const T = window.THREE;
  const pool = {}, rts = {};
  const _size = T ? new T.Vector2() : null;
  const _bg = T ? new T.Color() : null;
  const _vec = T ? new T.Vector3() : null;
  const SOFTWARE_RE = /SwiftShader|llvmpipe|Software|Microsoft Basic Render|Apple Software/i;

  function get(kind = 'default') {
    if (!T) return null;
    if (!(kind in pool)) {
      try {
        const opts = { antialias: kind !== 'noaa', alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false };
        if (kind === 'log') opts.logarithmicDepthBuffer = true;
        const r = new T.WebGLRenderer(opts); r.setPixelRatio(1); r.outputColorSpace = T.SRGBColorSpace;
        pool[kind] = r;
      } catch (e) { console.warn('[demos] WebGL unavailable', e); pool[kind] = null; }
    }
    return pool[kind];
  }

  function isSoftwareRenderer(kind = 'default') {
    const r = get(kind);
    if (!r) return false;
    if (r._isSoftware == null) {
      try {
        const gl = r.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
        r._isSoftware = SOFTWARE_RE.test(name);
      } catch {
        r._isSoftware = false;
      }
    }
    return r._isSoftware;
  }

  const dprOf = (ctx) => ctx.getTransform().a || 1;
  function fit(r, camera, w, h, pw, ph) {
    r.getSize(_size);
    if (_size.x !== pw || _size.y !== ph) r.setSize(pw, ph, false);
    if (camera.isPerspectiveCamera && Math.abs(camera.aspect - w / h) > 1e-3) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }
  function noGL(ctx, x, y, w, h) { U.text(ctx, 'WebGL is not available in this browser', x + w / 2, y + h / 2, U.C.bad, 12, 'center'); return null; }
  function submitScene(r, scene, camera) {
    const sort = r.sortObjects,
      reset = r.info.autoReset;
    if (scene.userData.unsortedOpaque) r.sortObjects = false;
    r.info.reset();
    r.info.autoReset = false;
    try {
      const start = performance.now();
      r.render(scene, camera);
      return { calls: r.info.render.calls, triangles: r.info.render.triangles, submit: performance.now() - start };
    } finally {
      r.sortObjects = sort;
      r.info.autoReset = reset;
    }
  }
  // render scene/camera into ctx at (x, y, w, h) in logical px; returns draw stats
  function render(ctx, scene, camera, x, y, w, h, kind) {
    const r = get(kind);
    if (!r) return noGL(ctx, x, y, w, h);
    const d = dprOf(ctx),
      pw = Math.round(w * d),
      ph = Math.round(h * d);
    fit(r, camera, w, h, pw, ph);
    const stats = submitScene(r, scene, camera);
    ctx.drawImage(r.domElement, x, y, w, h);
    return stats;
  }
  // several viewports in one pass (one canvas size, one copy): views = [[scene, camera, vx, vy, vw, vh], ...] in logical px inside the rect
  function renderViews(ctx, x, y, w, h, views, kind) {
    const r = get(kind); if (!r) return noGL(ctx, x, y, w, h);
    const d = dprOf(ctx), pw = Math.round(w * d), ph = Math.round(h * d);
    r.getSize(_size);
    if (_size.x !== pw || _size.y !== ph) r.setSize(pw, ph, false);
    r.getClearColor(_bg); r.setClearColor(U.C.bg); r.setScissorTest(true); r.setViewport(0, 0, pw, ph); r.setScissor(0, 0, pw, ph); r.clear();
    const out = views.map(([scene, cam, vx, vy, vw, vh]) => {
      if (cam.isPerspectiveCamera && Math.abs(cam.aspect - vw / vh) > 1e-3) { cam.aspect = vw / vh; cam.updateProjectionMatrix(); }
      const rect = [Math.round(vx * d), Math.round((h - vy - vh) * d), Math.round(vw * d), Math.round(vh * d)]; r.setViewport(...rect); r.setScissor(...rect);
      return submitScene(r, scene, cam);
    });
    r.setScissorTest(false); r.setViewport(0, 0, pw, ph); r.setClearColor(_bg); ctx.drawImage(r.domElement, x, y, w, h); return out;
  }
  // offscreen render target with an explicit depth format ('16' or '24' bit); color stored linear (the blit encodes to sRGB)
  function target(key, pw, ph, bits = 24) {
    const k = `${key}:${bits}`; // key must include the renderer kind: a target belongs to one context
    if (rts[k]) {
      if (rts[k].width !== pw || rts[k].height !== ph) rts[k].setSize(pw, ph);
      return rts[k];
    }
    const rt = new T.WebGLRenderTarget(pw, ph, { depthBuffer: true, samples: 0 });
    rt.depthTexture = new T.DepthTexture(pw, ph, bits === 16 ? T.UnsignedShortType : T.UnsignedIntType);
    return (rts[k] = rt);
  }
  const blitScene = T && new T.Scene(), blitCam = T && new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blitQuad = T && new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ depthTest: false, depthWrite: false })); if (T) blitScene.add(blitQuad);
  // render via a target (custom depth bits); optional before(rt, r) hook can render/read extra passes into the same target
  function renderVia(ctx, scene, camera, x, y, w, h, { kind, bits = 24, key = 'rt', before } = {}) {
    const r = get(kind); if (!r) return noGL(ctx, x, y, w, h);
    const d = dprOf(ctx), pw = Math.round(w * d), ph = Math.round(h * d); fit(r, camera, w, h, pw, ph);
    const rt = target(key, pw, ph, bits); const out = before ? before(rt, r, pw, ph) : null;
    r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(null);
    blitQuad.material.map = rt.texture; r.render(blitScene, blitCam); ctx.drawImage(r.domElement, x, y, w, h);
    return { rt, r, pw, ph, out };
  }
  function read(r, rt, pw, ph) { const buf = new Uint8Array(pw * ph * 4); r.readRenderTargetPixels(rt, 0, 0, pw, ph, buf); return buf; }
  // world point -> logical px inside the (x, y, w, h) rect; null if behind the camera
  function toScreen(v, camera, x, y, w, h) {
    if (v.isVector3) _vec.copy(v);
    else _vec.set(v[0], v[1], v[2]);
    _vec.project(camera);
    if (_vec.z > 1 || _vec.z < -1) return null;
    return [x + (_vec.x * 0.5 + 0.5) * w, y + (-_vec.y * 0.5 + 0.5) * h];
  }
  // CanvasTexture from a 2D drawing callback
  function canvasTex(w, h, paint, { srgb = true, nearest = false, mips = true } = {}) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d'), w, h);
    const t = new T.CanvasTexture(cv); if (srgb) t.colorSpace = T.SRGBColorSpace; if (nearest) { t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; }
    if (!mips) { t.generateMipmaps = false; if (!nearest) t.minFilter = T.LinearFilter; } return t;
  }
  window.Demo.GL = { T, get, isSoftwareRenderer, render, renderViews, renderVia, target, read, toScreen, canvasTex, ok: () => !!get() };
})();
