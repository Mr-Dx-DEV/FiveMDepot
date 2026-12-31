/* global document,window,matchMedia,IntersectionObserver,requestAnimationFrame,cancelAnimationFrame */
// Decorative topography. Coordinates, colours and dots are generated locally.
// Cache only the current surface and its destination during a short transition.
(() => {
  function drawField(canvas) {
    const ctx=canvas.getContext('2d');
    if(!ctx)return {show(){},rest(){},ripple(){}};
    const {width:w,height:h}=canvas;
    const {sin,cos,exp,PI}=Math;
    const coarse=matchMedia('(pointer:coarse)');
    const cols=coarse.matches?100:152, rows=coarse.matches?36:52;
    let current,frame=0,changing=false;
    function mesh(index,tone){
      const seed=index*2.37+.6;
      const points=[];

      for(let z=0;z<rows;z++){
        const v=z/(rows-1);
        for(let x=0;x<cols;x++){
          const u=x/(cols-1);
          const crest=u-.76+.115*sin(seed+v*3.5);
          const peak=exp(-crest*crest*22);
          const ridge=.16*sin(6*u+v*3+seed)+.045*sin(17*u+seed-v*4);
          const height=(ridge+.45*peak)*(1-.57*v);
          const y=h*(.59+.58*v-height);
          const brightness=Math.min(1,Math.max(.13,.45+height*.9+.22*cos(v*16+seed)));
          points.push({x:w*u,y,r:1.3+v*1.3+brightness*1.2,light:brightness,
            color:brightness>.88&&z%5===0?'#ffffff':tone,dx:sin(x*34+z*7)*74,dy:cos(z*39+x*9)*95});
        }
      }
      return points;
    }
    function draw(progress=1,from=current,focus=null) {
      ctx.clearRect(0,0,w,h);
      for(let i=0;i<current.length;i++){
        const a=from[i],b=current[i];
        const t=progress===1?1:Math.max(0,Math.min(1,progress*1.35-.35*b.x/w));
        const k=t*t*(3-2*t);
        const scatter=t===1?0:sin(PI*t);
        let x=b.x+b.dx*scatter;
        let y=a.y+(b.y-a.y)*k+b.dy*scatter;
        let size=b.r*(1-.56*scatter);
        let alpha=a.light+(b.light-a.light)*k;
        if(focus){
          const dx=x-focus.x,dy=y-focus.y;
          const pull=Math.max(0,1-(dx*dx+dy*dy)/40000)*focus.strength;
          x+=pull*(dx-dy)*.48;
          y+=pull*(dx+dy)*.48;
          size+=pull*3;
          alpha=Math.min(1,alpha+pull*.5);
        }
        ctx.globalAlpha=alpha;
        ctx.fillStyle=k<.5?a.color:b.color;
        ctx.fillRect(x,y,size,size);
      }
    }
    function rest(){
      const moving=Boolean(frame);
      cancelAnimationFrame(frame);
      frame=0;changing=false;
      if(current&&moving)draw();
    }
    function show(index,tone,animate){
      cancelAnimationFrame(frame);
      const from=current;
      current=mesh(index,tone);
      if(!animate||!from||coarse.matches){frame=0;changing=false;draw();return}
      changing=true;
      let start;
      function step(now){
        start??=now;
        const t=Math.min(1,(now-start)/680);
        draw(t,from);
        if(t<1)frame=requestAnimationFrame(step);
        else {frame=0;changing=false}
      }
      frame=requestAnimationFrame(step);
    }
    function ripple(x,y){
      if(!current||changing||coarse.matches)return;
      cancelAnimationFrame(frame);
      let start;
      function tick(time){
        start??=time;
        const age=Math.min(1,(time-start)/520);
        draw(1,current,{x:w*x,y:h*y,strength:(1-age)**2});
        frame=age<1?requestAnimationFrame(tick):0;
      }
      frame=requestAnimationFrame(tick);
    }
    return {show,rest,ripple};
  }

  const hero=document.querySelector('.game-stage');
  if(!hero)return;
  const get=q=>hero.querySelector(q);
  const art=get('.classic-shot'),code=get('.inert-code'),pre=get('pre');
  const slides=[...art.querySelectorAll('.game-frame')];
  const modes=[...hero.querySelectorAll('[data-view]')];
  const caption=get('.art-caption'),ticks=get('.n3-ticks'),steps=get('.kq-steppers');
  const [previous,next]=steps.querySelectorAll('button');
  const hold=get('.hold'),manual=get('.kq-still');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const field=drawField(get('.game-field'));
  const coding=()=>!code.hidden;
  let index=0,paused=false,visible=false,timer,frame,position=0,last=0;
  // Repeat exactly one copy below the real listing for a continuous seam.
  // Keep the duplicate out of the accessibility tree and manual reading mode.
  const original=pre.querySelector('code'),repeat=original.cloneNode(true);
  repeat.setAttribute('aria-hidden','true');
  repeat.hidden=true;
  pre.append(repeat);
  // Measure on activation and resize, never flush layout inside the frame loop.
  let period=0,viewport=0,drawn=-1;
  function measure(){
    period=original.offsetHeight;
    viewport=pre.clientHeight;
  }
  function scroll(time){
    if(period<=viewport){repeat.hidden=true;frame=0;return}
    // Cap the time step after a busy frame, and wrap on the matching line.
    if(last)position=(position+Math.min(60,time-last)*.025)%period;
    last=time;
    // At reading speed many consecutive frames land on the same CSS pixel.
    const pixel=Math.round(position);
    if(pixel!==drawn){pre.scrollTop=pixel;drawn=pixel}
    frame=requestAnimationFrame(scroll);
  }
  function render(animate=false){
    const still=paused||reduced.matches;
    hold.hidden=reduced.matches;
    manual.hidden=!reduced.matches;
    hold.textContent=paused?'Play':'Pause';
    hold.setAttribute('aria-pressed',String(paused));
    hold.setAttribute('aria-label',(paused?'Play ':'Pause ')+(coding()?'code scrolling':'game rotation'));
    hero.classList.toggle('held',still);
    caption.setAttribute('aria-live',still?'polite':'off');
    const active=slides[index];
    const name=active.querySelector('h2').textContent;
    caption.textContent=coding()?'Lua example':name;
    steps.querySelector('span').textContent=coding()?'Lines':(index+1)+' / '+slides.length;
    previous.setAttribute('aria-label',coding()?'Scroll code up':'Previous game');
    next.setAttribute('aria-label',coding()?'Scroll code down':'Next game');
    next.textContent=coding()?'↓':'→';
    previous.textContent=coding()?'↑':'←';
    ticks.hidden=coding();
    [...ticks.children].forEach((tick,i)=>tick.classList.toggle('showing',i===index));
    slides.forEach((slide,i)=>{slide.hidden=index!==i});
    if(!coding()&&hero.dataset.game!==active.dataset.key){
      hero.dataset.game=active.dataset.key;
      const tone=window.getComputedStyle(active).getPropertyValue('--tone').trim();
      hero.style.setProperty('--field',tone);
      field.show(index,tone,animate&&!reduced.matches);
    }
  }
  function schedule(){
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
    frame=0;last=0;
    field.rest();
    render();
    if(paused||!visible||document.hidden||reduced.matches){
      if(reduced.matches) repeat.hidden=true;
      return;
    }
    if(coding()){
      measure();
      position=pre.scrollTop;drawn=-1;
      repeat.hidden=false;
      frame=requestAnimationFrame(scroll);
    }else{
      timer=window.setInterval(()=>{
        index=(index+1)%slides.length;
        render(true);
      },3000);
    }
  }
  if('ResizeObserver' in window){
    const size=new window.ResizeObserver(()=>{
      if(!coding())return;
      measure();
      if(!frame&&period>viewport)schedule();
    });
    size.observe(original);
    size.observe(pre);
  }else window.addEventListener('resize',measure);
  function pause(){
    if(!paused){paused=true;schedule()}
  }
  function read(){
    pause();
    repeat.hidden=true;
  }
  function move(key){
    if(coding()){
      read();
      if(key==='Home'||key==='End')pre.scrollTop=key==='Home'?0:pre.scrollHeight;
      else pre.scrollTop+=key*pre.clientHeight*.68;
    }else{
      const dest=key==='Home'?0:key==='End'?slides.length-1:(index+key+slides.length)%slides.length;
      pause();
      index=dest;
      render(!reduced.matches);
    }
  }
  get('.switchbar').hidden=false;
  get('.caption-bar').hidden=false;
  previous.onclick=()=>move(-1);
  next.onclick=()=>move(1);
  steps.addEventListener('keydown',e=>{
    const delta={ArrowLeft:-1,ArrowRight:1,Home:'Home',End:'End',...(coding()?{ArrowUp:-1,ArrowDown:1}:{})}[e.key];
    if(delta){e.preventDefault();move(delta)}
  });
  hold.onclick=()=>{paused=!paused;schedule()};
  for(const [i,b] of modes.entries()){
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
  for(const type of ['focus','wheel','touchstart','pointerdown'])pre.addEventListener(type,read,{passive:true});
  // Never replace a destination under keyboard focus or a pointer about to follow it.
  art.addEventListener('focusin',pause);
  for(const link of art.querySelectorAll('a'))link.addEventListener('pointerenter',pause);
  hero.addEventListener('focusin',e=>{
    if(!coding()&&!paused&&!reduced.matches&&e.target.matches('button:focus-visible'))field.ripple(.78,.6);
  });
  art.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||paused||reduced.matches)return;
    const rect=art.getBoundingClientRect();
    field.ripple((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
  });
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',schedule);
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      const showing=entries.at(-1).intersectionRatio>=.2;
      if(visible!==showing){visible=showing;schedule()}
    },{threshold:.2}).observe(hero);
  }else visible=true;
  schedule();
})();
