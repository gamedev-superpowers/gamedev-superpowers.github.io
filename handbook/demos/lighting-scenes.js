// Rendered experiments: the path tracer, with the light.js version as its analysis view, and the denoiser.
// needs: light
(() => {
  const {GL, U, defs} = Demo;
  const {C} = U;
  const vertexShader = `
    varying vec2 coord;
    void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const sampleShader = `
    varying vec2 coord;
    uniform int frame, bounces;
    uniform float lamp, size;
    uint seed;
    float rnd(){
      seed=seed*1664525u+1013904223u;
      uint x=seed;
      x=(x^(x>>16u))*2246822519u;
      x=(x^(x>>13u))*3266489917u;
      return float(x^(x>>16u))/4294967296.;
    }
    const vec4 a=vec4(-.44,-.54,-.19,.46);
    const vec4 b=vec4(.43,-.68,.36,.32);
    float sphere(vec3 ro,vec3 rd,vec4 s){
      vec3 d=ro-s.xyz;
      float h=dot(d,rd), disc=h*h-dot(d,d)+s.w*s.w;
      if(disc<=0.) return 100.;
      float t=-h-sqrt(disc);
      return t>.0001?t:100.;
    }
    vec3 radiance(vec2 uv) {
      vec3 ro=vec3(0.,0.,3.1);
      vec3 rd=normalize(vec3(uv*2.-1.,-2.16));
      vec3 light=vec3(0.), throughput=vec3(1.);
      bool specular=true;
      for(int k=0;k<7;k++){
        if(k>bounces) break;
        // The room spans [-1,1] with an open front. Find its nearest exit plane.
        vec3 t=(sign(rd)-ro)/rd;
        float wall=min(t.x,min(t.y,t.z));
        float ta=sphere(ro,rd,a), tb=sphere(ro,rd,b);
        float distanceToHit=min(wall,min(ta,tb));
        vec3 p=ro+rd*distanceToHit;
        vec3 n, albedo=vec3(.73);
        bool mirror=false;
        if(distanceToHit==ta) {
          n=normalize(p-a.xyz);
          albedo=vec3(.9,.73,.48);
        } else if(distanceToHit==tb) {
          n=normalize(p-b.xyz);
          mirror=true;
          albedo=vec3(.92);
        } else if(wall==t.x) {
          n=vec3(-sign(rd.x),0.,0.);
          albedo=p.x<0.?vec3(.86,.115,.055):vec3(.045,.57,.54);
        } else if(wall==t.y) {
          n=vec3(0.,-sign(rd.y),0.);
          if(p.y>0. && abs(p.x-lamp)<size && abs(p.z)<size){
            // Diffuse hits already include a sampled connection to the emitter.
            if(specular) light+=throughput*vec3(12.,11.,9.5);
            break;
          }
        } else {
          if(rd.z>0.) break;
          n=vec3(0.,0.,1.);
        }
        ro=p+n*.001;
        throughput*=albedo;
        specular=mirror;
        if(mirror) { rd=reflect(rd,n); continue; }
        // Uniform area-light sampling with cosine factors and distance falloff.
        vec3 toLight=vec3(lamp+(rnd()*2.-1.)*size,.999,(rnd()*2.-1.)*size)-ro;
        float dist=length(toLight);
        vec3 wi=toLight/dist;
        float cosine=max(0.,dot(n,wi))*max(0.,wi.y);
        if(cosine>0. && min(sphere(ro,wi,a),sphere(ro,wi,b))>dist)
          light+=throughput*vec3(12.,11.,9.5)*(cosine*4.*size*size/(3.141593*dist*dist));
        // A uniform sphere direction added to the normal yields a cosine-weighted bounce.
        float z=2.*rnd()-1., angle=6.283185*rnd();
        rd=normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(angle),sin(angle)),z));
      }
      return light;
    }
    void main(){
      seed=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*1024u+uint(frame)*1048573u;
      gl_FragColor=vec4(radiance(coord+(vec2(rnd(),rnd())-.5)/resolution),1.);
    }`;
  function createTracer(res) {
    const T=GL.T;
    const target=()=>new T.WebGLRenderTarget(res,res,{type:T.HalfFloatType,depthBuffer:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    const raw=target(), history=[target(),target()];
    const scene=new T.Scene(), camera=new T.Camera();
    const uniforms={};
    for (const name of ['frame','bounces','lamp','size','resolution','raw','previous','weight']) uniforms[name]={value:null};
    const pass=fragmentShader=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false});
    const sample=pass('uniform float resolution;\n'+sampleShader);
    const blend=pass(`
      varying vec2 coord;
      uniform sampler2D raw,previous;
      uniform float weight;
      void main(){
        vec3 now=texture2D(raw,coord).rgb;
        if(weight<1.) now=mix(texture2D(previous,coord).rgb,now,weight);
        gl_FragColor=vec4(now,1.);
      }`);
    const display=pass(`
      varying vec2 coord;
      uniform sampler2D raw,previous;
      void main(){
        vec2 p=vec2(fract(coord.x*2.),coord.y);
        vec3 value=coord.x<.5?texture2D(raw,p).rgb:texture2D(previous,p).rgb;
        value*=1.35;
        gl_FragColor=vec4(pow(value/(1.+value),vec3(1./2.2)),1.);
      }`);
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),sample);
    quad.frustumCulled=false;
    scene.add(quad);
    let count=0;
    return {
      reset() { count=0; },
      draw(ctx,p,advance) {
        const r=GL.get(), old=r.getRenderTarget();
        const render=(material,rt)=>{
          quad.material=material;
          r.setRenderTarget(rt);
          r.render(scene,camera);
        };
        try {
          if(!count || (advance && count<p.limit)){
            uniforms.resolution.value=res;
            uniforms.lamp.value=p.lamp;
            uniforms.size.value=p.size;
            uniforms.frame.value=count;
            uniforms.bounces.value=p.bounces;
            render(sample,raw);
            uniforms.raw.value=raw.texture;
            uniforms.previous.value=history[count%2].texture;
            uniforms.weight.value=1/(count+1);
            render(blend,history[(count+1)%2]);
            count++;
          }
          uniforms.previous.value=history[count%2].texture;
          if(r.domElement.width!==res*2 || r.domElement.height!==res) r.setSize(2*res,res,false);
          render(display,null);
          return {count,image:r.domElement};
        } finally { r.setRenderTarget(old); }
      },
      dispose() {
        for(const resource of [raw,...history,quad.geometry,sample,blend,display]) resource.dispose();
      }
    };
  }

  // A moving analytic test image gives an exact reference for every pixel.
  const WARMUP=8;
  const W=106,H=122, N=W*H, BALL=20, FLOOR=86;
  const SHADES=Array.from({length:33},(_,k)=>(k<17?U.mix('#10191c','#a5704c',k/16):U.mix('#a5704c','#fff3cf',(k-16)/16))).map(color=>[1,3,5].map(at=>parseInt(color.slice(at,at+2),16)));
  function film(){
    const canvas=document.createElement('canvas');
    canvas.width=W; canvas.height=H;
    const ctx=canvas.getContext('2d');
    return {canvas,ctx,pixels:ctx.createImageData(W,H),values:new Float32Array(N)};
  }
  function histories(){
    return {raw:film(),blend:film(),clean:film(),truth:film(),prev:new Float32Array(N),
      mask:new Uint8Array(N),oldMask:new Uint8Array(N),ages:new Uint16Array(N),
      oldAges:new Uint16Array(N),frame:0,time:0,acc:0};
  }
  function filterFrame(s,p) {
    const rnd=U.rng(34519 + s.frame++);
    const x0=Math.round(53+27*Math.sin(s.time*1.1*p.speed));
    const shift=x0-(s.lastX??x0), light=s.time%8<5;
    const reset=p.grad && s.light!==light;
    s.light=light; s.lastX=x0;
    const noisy=s.raw.values, truth=s.truth.values, blurred=s.blend.values;
    const next=s.clean.values;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      const k=y*W+x, dx=x-x0, dy=y-58;
      const z=Math.sqrt(Math.max(0,BALL*BALL-dx*dx-dy*dy))/BALL;
      const surface=s.mask[k]=z>0?1:y>=FLOOR?2:0;
      const base=surface===1 ? .23+.65*Math.max(0,z*.63-dx*.019-dy*.025) :
        surface===2 ? .24+.08*((Math.floor(x/15)+Math.floor(y/9))%2) : .085+.13*y/H;
      const intensity=truth[k]=base*(light?1:.3);
      noisy[k]=rnd()<intensity?1:0;
      blurred[k]=s.frame===1?noisy[k]:U.lerp(blurred[k],noisy[k],p.alpha);
      // Reproject moving foreground and reject newly uncovered background.
      const from=surface===1?k-shift:k;
      const valid=!reset && s.frame>1 && s.oldMask[from]===surface;
      const age=s.ages[k]=valid?Math.min(255,s.oldAges[from]+1):1;
      const weight=Math.max(p.alpha,1/age);
      next[k]=valid?U.lerp(s.prev[from],noisy[k],weight):noisy[k];
    }
    s.prev.set(next); s.oldMask.set(s.mask); s.oldAges.set(s.ages);
    // Filter only within the current surface, retaining a sharp silhouette.
    const radius=p.radius;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      const k=y*W+x;
      let sum=0, n=0;
      for(let j=Math.max(0,y-radius);j<=Math.min(H-1,y+radius);j++)
        for(let i=Math.max(0,x-radius);i<=Math.min(W-1,x+radius);i++){
          const idx=j*W+i;
          if(s.mask[idx]===s.mask[k]) { sum+=s.prev[idx]; n++; }
        }
      next[k]=sum/n;
    }
    for(const f of [s.raw,s.blend,s.clean,s.truth]){
      let error=0;
      for(let k=0;k<N;k++){
        const v=f.values[k], [red,green,blue]=SHADES[Math.round(Math.sqrt(U.clamp(v,0,1))*32)], rgb=f.pixels.data;
        error+=(v-truth[k])**2;
        rgb[4*k]=red; rgb[4*k+1]=green; rgb[4*k+2]=blue; rgb[4*k+3]=255;
      }
      f.error=Math.sqrt(error/N);
      f.ctx.putImageData(f.pixels,0,0);
    }
  }
  function denoise(ctx,s,p,w,h){
    const off=film=>`${Math.round(film.error*100)}% off`;
    U.clear(ctx,h);
    U.pair(ctx,h,[
      {label:'one sample per pixel',good:false,verdict:off(s.raw),caption:'right on average, but every single frame is noise'},
      {label:'blend old frames',good:s.blend.error<.04,verdict:off(s.blend),caption:'smooth while nothing moves, then the ball leaves a trail'},
      {label:'blend and follow the ball',good:true,verdict:off(s.clean),caption:'old pixels move with the ball, and new pixels borrow from their neighbors'},
    ],(c,width,top,base,i)=>U.blit(c,[s.raw,s.blend,s.clean][i].canvas,0,top,width,base-top));
  }

  function sceneView(slug,params,hint,init,advance,draw,available=()=>true) {
    const graph=defs[slug];
    let supported;
    const check=()=>supported??=available();
    const sceneKeys=new Set(params.map(p=>p.k));
    const graphKeys=new Set(graph.params.map(p=>p.k));
    Demo.define(slug,{
      h:graph.h, hint,
      params:[{k:'view',type:'select',label:'View',options:['Scene','Analysis'],v:'Scene',reset:true},
        ...params,...graph.params.filter(p=>!sceneKeys.has(p.k))],
      visible(p,values) {
        if(p.k==='view') return check();
        return (values.view==='Scene'?sceneKeys:graphKeys).has(p.k);
      },
      prepare(p) { if(!check()) p.view='Analysis'; },
      help(p) {
        if(!check()) return 'Analysis only · WebGL floating-point rendering unavailable. '+graph.hint;
        return p.view==='Analysis'?graph.hint:hint;
      },
      init(p) {
        const analysis=p.view==='Analysis'||!check();
        return {analysis,data:analysis?graph.init(p):init(p),started:false};
      },
      update(s,dt,p,input) {
        s.started=true;
        if(s.analysis) graph.update(s.data,dt,p,input);
        else advance(s.data,dt,p,input);
      },
      draw(ctx,s,p,w,h,input){
        if(!s.started) this.update(s,1/30,p,input);
        if(!s.analysis) return draw(ctx,s.data,p,h);
        graph.draw(ctx,s.data,p,w,h,input);

      },
      dispose(s) {s.data.tracer?.dispose();}
    });
  }
  sceneView('path-tracing',[
    {k:'bounces',label:'Indirect bounces',min:0,max:6,step:1,v:3},
    {k:'lamp',label:'Light position',min:-.5,max:.5,step:.05,v:-.15},
    {k:'size',label:'Light half-width',min:.12,max:.48,step:.02,v:.34},
    {k:'limit',label:'Sample limit',min:8,max:512,step:8,v:128}
  ],'Move the lamp to start again. Set the bounces to zero: the color on the floor and in the shadows disappears. The Analysis view compares two ways to choose rays.',
  ()=>({time:0}), (s,dt)=>{s.time+=dt;},
  (ctx,s,p,h)=>{
    const key=[p.bounces,p.lamp,p.size].join('/');
    const advance=s.time-s.last>=1/30-.0001;
    if(s.key!==key || s.count>p.limit){
      s.tracer ||= createTracer(192);s.tracer.reset();s.key=key;s.last=-1;
    }
    let result=s.tracer.draw(ctx,p,advance);
    while(result.count<WARMUP) result=s.tracer.draw(ctx,p,true);
    const {count,image}=result;
    s.count=count;
    if(advance || count===WARMUP) s.last=s.time;
    U.clear(ctx,h);
    U.pair(ctx,h,[
      {label:'one light path per pixel',good:false,verdict:'noisy',caption:'each pixel followed a single random path of light'},
      {label:'many paths averaged',good:true,verdict:`${count} paths per pixel`,caption:'the walls tint the floor and the shadows, with no extra trick'},
    ],(c,w,top,base,i)=>{
      const size=base-top, left=(w-size)/2;
      c.fillStyle=C.bg2; c.fillRect(0,top,w,size);
      c.drawImage(image,i*192,0,192,192,left,top,size,size);
    });
  },()=>GL.ok() && !!GL.get().extensions.has('EXT_color_buffer_float'));

  Demo.define('denoising',{
    h:300, hint:'All three pictures get the same noise. Set the ball speed to zero and watch what happens when the lamp dims.',
    params:[
      {k:'alpha',label:'Weight of the new frame',min:.02,max:.5,step:.01,v:.1},
      {k:'speed',label:'Ball speed',min:0,max:3,step:.1,v:1},
      {k:'grad',label:'Restart when the light changes',type:'bool',v:true},
      {k:'radius',label:'Blur radius',min:0,max:4,step:1,v:2,unit:' px'},
    ],
    init:histories,
    update(s,dt,p){
      s.acc+=dt;
      if(s.frame && s.acc<1/30-.0001) return;
      s.time+=s.acc;s.acc=0;filterFrame(s,p);
    },
    draw(ctx,s,p,w,h){ if(!s.frame) filterFrame(s,p); denoise(ctx,s,p,w,h); },
  });
})();
