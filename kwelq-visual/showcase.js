/* global document,window,matchMedia,IntersectionObserver,requestAnimationFrame,cancelAnimationFrame */
(() => {
  const hero=document.querySelector('.classic-display');
  if (!hero) return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const get=q=>hero.querySelector(q);
  const hold=get('.hold'), art=get('.classic-shot'), code=get('.inert-code'), pre=get('pre');
  const slides=[...art.children], labels=['City drive','Red canyons','Alpine night'];
  const caption=get('.art-caption'), steps=get('.kq-steppers');
  const [previous,next]=steps.querySelectorAll('button');
  const modes=[...hero.querySelectorAll('[data-view]')];
  let index=0,paused=false,visible=false,timer,frame,last=0,position=0;
  const coding=()=>!code.hidden;
  // Sample only our three local scenes, once each. No external textures,
  // page captures or data URLs. The image is the fallback if canvas is unavailable.
  const dust=document.createElement('canvas');
  dust.className='kq-dissolve';
  dust.setAttribute('aria-hidden','true');
  dust.width=864; dust.height=486;
  const ctx=dust.getContext('2d');
  if(ctx)art.append(dust);
  const cache=new Map();
  function samples(slide) {
    if(cache.has(slide))return cache.get(slide);
    const grid=document.createElement('canvas');
    grid.width=144;grid.height=81;
    const g=grid.getContext('2d');
    if(!g)return;
    if(slide.tagName==='IMG') {
      if(!slide.naturalWidth)return;
      const scale=Math.max(144/slide.naturalWidth,81/slide.naturalHeight);
      const w=slide.naturalWidth*scale,h=slide.naturalHeight*scale;
      g.drawImage(slide,(144-w)*.88,(81-h)*.5,w,h);
    } else {
      // Rasterize the limited paths from scene() at particle resolution.
      g.scale(.15,.15);
      const sky=g.createLinearGradient(0,0,0,540);
      slide.querySelectorAll('linearGradient stop, lineargradient stop').forEach(stop=>sky.addColorStop(Number(stop.getAttribute('offset')),stop.getAttribute('stop-color')));
      g.fillStyle=sky;g.fillRect(0,0,960,540);
      for(const shape of slide.querySelectorAll('circle,path')){
        const fill=shape.getAttribute('fill')||shape.parentNode.getAttribute('fill');
        if(!fill||fill.startsWith('url'))continue;
        g.save();
        const matrix=shape.transform.baseVal.consolidate()?.matrix;
        if(matrix)g.transform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f);
        g.fillStyle=fill;
        if(shape.tagName==='circle'){
          g.beginPath();g.arc(shape.cx.baseVal.value,shape.cy.baseVal.value,shape.r.baseVal.value,0,Math.PI*2);g.fill();
        } else g.fill(new window.Path2D(shape.getAttribute('d')));
        g.restore();
      }
    }
    const pixels=g.getImageData(0,0,144,81).data;
    const points=[];
    for(let i=0;i<pixels.length;i+=8) {
      const n=i/4+Math.floor(i/576)%2;
      points.push([n%144*6,Math.floor(n/144)*6,Math.sin(n*53)*90,Math.cos(n*41)*66,
        'rgb('+pixels[i]+','+pixels[i+1]+','+pixels[i+2]+')']);
    }
    cache.set(slide,points);return points;
  }
  let dissolve=0, wake=0;
  // A brief local swirl follows the pointer or a keyboard focus entry.
  function scatter(x,y) {
    if(paused||reduced.matches||dissolve||coding()||!ctx||!window.Path2D||stillPointer.matches)return;
    const points=samples(slides[index]);
    if(!points)return;
    cancelAnimationFrame(wake);
    const nearby=points.filter(([a,b])=>(a-x)**2+(b-y)**2<12000);
    let start;
    dust.hidden=false;
    function drift(t) {
      start??=t;
      const age=Math.min(1,(t-start)/640);
      ctx.clearRect(0,0,864,486);
      ctx.globalAlpha=(1-age)*.86;
      for(const [a,b,v,u,color] of nearby){
        const pull=1-((a-x)**2+(b-y)**2)/12000;
        const turn=(.45+age)*pull;
        ctx.fillStyle=color;
        ctx.fillRect(a+(v*.65+y-b)*turn,b+(u*.65+a-x)*turn,4,4);
      }
      if(age<1)wake=requestAnimationFrame(drift);
      else {dust.hidden=true;wake=0}
    }
    wake=requestAnimationFrame(drift);
  }
  hero.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))scatter(620,225)});

  const stillPointer=matchMedia('(pointer:coarse)');
  const settle=()=>{
    cancelAnimationFrame(dissolve);
    cancelAnimationFrame(wake);
    dissolve=wake=0;
    dust.hidden=true;
    for(const s of slides)s.style.removeProperty('opacity');
  };
  function change(target) {
    const from=slides[index],to=slides[target];
    index=target;settle();render();
    if(!ctx||!window.Path2D||paused||reduced.matches||stillPointer.matches)return;
    const a=samples(from),b=samples(to);
    if(!a||!b)return;
    dust.hidden=false;
    let epoch;
    function paint(t){
      epoch??=t;
      const u=Math.min(1,(t-epoch)/840);
      const spread=Math.sin(Math.PI*u);
      ctx.clearRect(0,0,864,486);
      to.style.opacity=String(Math.max(0,(u-.61)/.39));
      ctx.globalAlpha=1-Math.max(0,(u-.78)/.22);
      for(const [x,y,dx,dy,color] of u<.5?a:b){
        ctx.fillStyle=color;
        const size=7-4.8*spread;
        ctx.fillRect(x+spread*(dx+54*Math.sin(y*.016+u*4)),y+spread*dy,size,size);
      }
      if(u<1)dissolve=requestAnimationFrame(paint);
      else settle();
    }
    dissolve=requestAnimationFrame(paint);
  }
  if(matchMedia('(hover:hover) and (pointer:fine)').matches) {
    const resetPointer=()=>{art.style.removeProperty('translate')};
    hero.addEventListener('pointermove',e=>{
      if(paused||reduced.matches||coding()||e.pointerType!=='mouse')return;
      const r=hero.getBoundingClientRect();
      const box=art.getBoundingClientRect();
      scatter(864*(e.clientX-box.left)/box.width,486*(e.clientY-box.top)/box.height);
      art.style.translate=((e.clientX-r.left)/r.width-.5)*12+'px '+((e.clientY-r.top)/r.height-.5)*8+'px';
    });
    hero.addEventListener('pointerleave',resetPointer);
    reduced.addEventListener('change',resetPointer);
  }
  function render(){
    const manual=paused||reduced.matches;
    caption.setAttribute('aria-live',manual?'polite':'off');
    caption.textContent=coding()?'Lua · Example only':labels[index]+' · Illustration';
    steps.querySelector('span').textContent=coding()?'Lines':(index+1)+' / '+slides.length;
    previous.setAttribute('aria-label',coding()?'Scroll code up':'Previous illustration');
    next.setAttribute('aria-label',coding()?'Scroll code down':'Next illustration');
    slides.forEach((slide,i)=>{slide.hidden=index!==i});
    get('.kq-still').hidden=!reduced.matches;
    get('.kq-still').textContent='Manual · Reduced motion';
    get('.kq-still').title='Reduced motion is enabled. Use the arrows to browse.';
    get('.n3-ticks').hidden=coding();
    get('.n3-ticks').querySelectorAll('i').forEach((tick,i)=>tick.classList.toggle('showing',i===index));
    hold.hidden=reduced.matches;
    hold.textContent=paused?'Play':'Pause';
    hold.setAttribute('aria-pressed',String(paused));
    hold.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    hero.classList.toggle('held',manual);
  }
  function scroll(time){
    if(last)position+=Math.min(50,time-last)*.019;
    last=time;
    pre.scrollTop=position;
    if(position>=pre.scrollHeight-pre.clientHeight) {pause();return}
    frame=requestAnimationFrame(scroll);
  }
  function schedule(){
    settle();
    art.style.removeProperty('translate');
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
    last=0;
    render();
    if(paused||!visible||document.hidden||reduced.matches)return;
    if(coding()) {
      position=pre.scrollTop;
      frame=requestAnimationFrame(scroll);
    } else timer=window.setInterval(()=>change((index+1)%slides.length),3000);
  }
  function pause(){paused=true;schedule()}
  function move(delta){
    if(coding())pre.scrollTop+=delta*pre.clientHeight*.68;
    else index=(index+delta+slides.length)%slides.length;
    pause();
  }
  steps.hidden=false;
  previous.onclick=()=>move(-1);
  next.onclick=()=>move(1);
  steps.addEventListener('keydown',e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    move(e.key==='ArrowLeft'?-1:1);
  });
  hold.onclick=()=>{
    if(paused&&coding()&&pre.scrollTop>=pre.scrollHeight-pre.clientHeight-1)pre.scrollTop=0;
    paused=!paused;
    schedule();
  };
  for (const [i,b] of modes.entries()) {
    b.onclick=()=>{
      if(coding()===Boolean(i))return;
      code.hidden=!i;art.hidden=Boolean(i);
      modes.forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
      schedule();
    };
    b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      const target=modes[e.key==='Home'?0:e.key==='End'?1:1-i];
      target.focus();target.click();
    };
  }
  for(const event of ['focus','wheel','touchstart','pointerdown'])pre.addEventListener(event,pause,{passive:true});
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',schedule);
  new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;schedule()},{threshold:.2}).observe(hero);
  schedule();
})();
