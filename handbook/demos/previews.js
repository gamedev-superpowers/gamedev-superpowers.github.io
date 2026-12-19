// Animate only visible tiles. Each preview owns its simulation, never the lesson's settings.
(() => {
  const active = new Map();
  let timer = 0, cursor = 0;
  function stop(canvas) {
    const entry = active.get(canvas);
    if (entry?.state) entry.def.dispose?.(entry.state);
    active.delete(canvas);
    if (!active.size) { clearInterval(timer); timer = 0; }
  }
  function tick() {
    if (document.hidden) return;
    const entries = [...active];
    // Round robin to bound the number of GPU renders per tick in a long gallery.
    for (let i=0; i<Math.min(4, entries.length); i++) {
      const [canvas, entry] = entries[cursor++ % entries.length];
      if (!canvas.isConnected) { stop(canvas); continue; }
      const {def, params, input} = entry;
      try {
        if (!entry.state) {
          canvas.width = Demo.U.W; canvas.height = def.h || 300;
          entry.state = def.init(params);
        }
        const now = performance.now();
        const dt = Math.min(.2, (now - (entry.last || now-50))/1000);
        entry.last = now;
        Demo._mouse = input.mouse;
        const steps = Math.max(1,Math.ceil(dt * 60));
        for(let n=0; n<steps; n++) def.update(entry.state,dt/steps,params,input);
        def.draw(canvas.getContext('2d'),entry.state,params,canvas.width,canvas.height,input);
        canvas.classList.add('on');
      } catch(err) { stop(canvas); console.error(canvas.dataset.poster,err); }
    }
  }
  const observer = new IntersectionObserver(entries => {
    for(const {target:canvas,isIntersecting} of entries) {
      if(!isIntersecting || !canvas.isConnected) { stop(canvas); continue; }
      const slug = canvas.dataset.poster, def = Demo.defs[slug];
      if(paused) {
        if(!canvas.classList.contains('on') && Demo.poster(canvas,slug)) canvas.classList.add('on');
        continue;
      }
      if(active.has(canvas)) continue;
      active.set(canvas,{def,params:{...(Demo.tuned[slug] || Object.fromEntries(def.params.map(p=>[p.k,p.v])))},
        input:{keys:new Set(),pressed:new Set(),mouse:{x:-1,y:-1,down:false,clicked:false,inside:false},auto:true}});
      if (!timer) timer = setInterval(tick, 65);
    }
  });
  let paused = false;
  function clear() { observer.disconnect(); for(const cv of active.keys()) stop(cv); }
  function mount() {
    clear();
    document.querySelectorAll('canvas[data-poster]').forEach(cv=>observer.observe(cv));
    const button = document.querySelector('[data-previews]');
    if(button) {
      button.textContent = paused ? 'Play previews' : 'Pause previews';
      button.onclick = () => { paused=!paused; mount(); };
    }
  }
  Demo.previews = {clear,mount};
})();
