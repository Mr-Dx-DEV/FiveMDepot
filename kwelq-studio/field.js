/* global document,window,navigator,matchMedia,IntersectionObserver,performance,requestAnimationFrame,cancelAnimationFrame,Path2D */
// Each point owns a rectangular texel of the source. Scatter into individual
// colour samples, then resolve the next texture at the original pixel positions.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=x=>Math.max(0,Math.min(x,1));
const ease=x=>x*x*(3-2*x);
const plane=(w,h)=>{
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
};
function logo(svg){
  const box=svg.viewBox.baseVal;
  const texture=plane(box.width*4,box.height*4);
  const c=texture.getContext('2d');
  if(!c)return;
  c.scale(4,4);
  if(svg.querySelector('g'))c.transform(1,0,-.268,1,10,0);
  for(const path of svg.querySelectorAll('path')){
    c.fillStyle=path.getAttribute('fill')||window.getComputedStyle(svg).fill;
    c.fill(new Path2D(path.getAttribute('d')));
  }
  return texture;
}
function field(host,source,mode){
  const canvas=plane(1,1);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  canvas.className='grain-field';
  canvas.setAttribute('aria-hidden','true');
  const mark=mode==='logo', hero=mode==='hero';
  const paused=()=>hero&&host.classList.contains('held');
  let frame=0,visible=false,started=false,revision=0,stamp=0,lastTime=0,old,texture,target;
  let w,h,grid,nodes=[],slow=0,budget=window.innerWidth<760?1600:5200;
  const cursor={x:-2000,y:-2000,until:0,pull:false};
  function stop(){
    cancelAnimationFrame(frame);frame=0;
    canvas.remove();
    target?.classList.remove('sampling');
    host.classList.remove('resolving');
  }
  function finish(){
    stop();old=null;stamp=0;
  }
  function paint(input){
    const tile=plane(w,h),brush=tile.getContext('2d',{willReadFrequently:true});
    if(!brush)throw Error('Canvas unavailable');
    const width=input.naturalWidth||input.width,height=input.naturalHeight||input.height;
    const scale=Math.max(w/width,h/height);
    const secondary=input.closest('.feature')?.previousElementSibling?.matches('.feature');
    const align=hero?(window.innerWidth<=740 ? (secondary ? .73:.88) : secondary ? .5:.65):.5;
    brush.drawImage(input,(w-width*scale)*align,(h-height*scale)*(secondary ? .46 : .5),width*scale,height*scale);
    const rgba=brush.getImageData(0,0,w,h).data;
    const prior=old?.getContext('2d').getImageData(0,0,w,h).data;
    let lum=0,tone;
    for(const p of nodes){
      const i=(Math.min(w-1,p.x+(grid>>1))+Math.min(h-1,p.y+(grid>>1))*w)*4;
      const [r,g,b,a]=[rgba[i],rgba[i+1],rgba[i+2],rgba[i+3]];
      const weight=(Math.max(r,g,b)-Math.min(r,g,b))*a;
      if(weight>lum){lum=weight;tone=r+' '+g+' '+b;}
      p.prev=prior?'rgb('+prior[i]+' '+prior[i+1]+' '+prior[i+2]+')':null;
      p.color=a>25?'rgb('+r+' '+g+' '+b+')':null;
    }
    if(hero&&tone)host.style.setProperty('--art',tone);
    return tile;
  }
  function tick(now){
    frame=0;
    if(!visible||document.hidden||reduced.matches||paused())return finish();
    const delta=lastTime?now-lastTime:16;
    if(delta>35&&++slow>=5){budget=Math.max(620,Math.floor(budget*.64));slow=0;}
    lastTime=now;
    const t=stamp?clamp((now-stamp)/(mark?1000:hero?1140:880)):1;
    const dt=Math.min(2,delta/16.67);
    const radius=Math.max(40,Math.min(w*.18,188));
    let moving=false;
    ctx.clearRect(0,0,w,h);
    for(const p of nodes){
      const u=clamp((t-p.delay)*1.24);
      const disperse=old?Math.sin(Math.PI*u)**3:(1-ease(u))**1.65;
      const first=old&&u<.5;
      const dx=p.x-cursor.x,dy=p.y-cursor.y;
      const strength=now<cursor.until?(cursor.pull?-1.05:1.9)*Math.max(0,1-(dx*dx+dy*dy)/(radius*radius)):0;
      if(strength||p.active){
        const drag=Math.pow(.72,dt);
        p.vx=(p.vx+(strength*dx-p.ox)*.105*dt)*drag;
        p.vy=(p.vy+(strength*dy-p.oy)*.105*dt)*drag;
        p.ox+=p.vx*dt;p.oy+=p.vy*dt;
        p.active=Math.abs(p.ox)+Math.abs(p.oy)+Math.abs(p.vx)+Math.abs(p.vy)>.3;
        if(!p.active)p.ox=p.oy=p.vx=p.vy=0;
        moving=moving||p.active;
      }
      const extent=clamp(disperse*1.26+(Math.abs(p.ox)+Math.abs(p.oy))/62);
      const x=p.x+disperse*(p.a+Math.sin(p.phase+u*5)*h*.12+w*.12*(u-.5))+p.ox;
      const y=p.y+disperse*(p.b+Math.cos(p.phase+u*3)*h*.14)+p.oy;
      if(extent>.72){
        const color=first?p.prev:p.color;
        if(color){
          ctx.fillStyle=color;
          const size=Math.max(1.25,grid*(1-extent*.79));
          ctx.fillRect(x,y,size,size);
          if(p.phase>5.6)ctx.fillRect(x+5,y+9,1.5,1.5);
        }
      }else{
        const side=grid*(1-extent*.9);
        ctx.drawImage(first?old:texture,p.x,p.y,grid,grid,Math.round(x),Math.round(y),Math.ceil(side),Math.ceil(side));
      }
    }
    if(t<1||moving||now<cursor.until)frame=requestAnimationFrame(tick);
    else finish();
  }
  function wake(){
    if(frame||paused()||!visible||reduced.matches||document.hidden||!texture)return;
    target.parentElement.append(canvas);
    target.classList.add('sampling');
    host.classList.add('resolving');
    lastTime=0;frame=requestAnimationFrame(tick);
  }
  async function assemble(){
    const ticket=++revision,item=source();
    if(!item||paused()||!visible||reduced.matches)return;
    try{
      if(item.decode)await item.decode();
      if(paused()||revision!==ticket||reduced.matches||!visible)return;
      const box=item.getBoundingClientRect();
      if(box.width<1||box.height<1)return;
      stop();
      const width=Math.round(Math.min(mark?680:1550,box.width*Math.min(2,window.devicePixelRatio||1)));
      const height=Math.round(width*box.height/box.width);
      old=hero&&started?texture:null;
      target=item;started=true;
      if(!old||nodes.length>budget||Math.abs(height-h)>20||Math.abs(width-w)>15){
        if(old){
          const fit=plane(width,height);
          fit.getContext('2d').drawImage(old,0,0,width,height);
          old=fit;
        }
        canvas.width=w=width;canvas.height=h=height;
        grid=Math.max(2,Math.ceil(Math.sqrt(w*h/budget)));
        nodes=[];
        for(let y=0;y<h;y+=grid)for(let x=0;x<w;x+=grid){
          nodes.push({x,y,vx:0,vy:0,ox:0,oy:0,phase:Math.random()*6.28,
            a:(Math.random()-.48)*w*.67,b:(Math.random()-.5)*h*.94,
            delay:.155*(1-x/w)+Math.random()*.04});
        }
      }
      texture=paint(mark?logo(item):item);
      canvas.dataset.count=nodes.length;
      stamp=performance.now();wake();
    }catch{texture=null;finish();}
  }
  const observe=new IntersectionObserver(entries=>{
    visible=entries.at(-1).isIntersecting;
    if(!visible){revision++;finish();texture=null;nodes=[];started=false;}
    else if(!started)assemble();
  },{threshold:.08});
  observe.observe(host);
  if(hero){
    host.addEventListener('selection',assemble);
    host.addEventListener('motionchange',()=>{revision++;finish();texture=null;started=false;if(!paused())assemble();});
  }
  if(hero||host.matches('.drawing')){
    const replay=document.createElement('button');
    replay.type='button';
    replay.className='rebuild';
    replay.setAttribute('aria-label',hero?'Reassemble featured artwork':'Reassemble sculpture');
    replay.title=hero?'Replay particles · Hold the pointer down over artwork to attract':'Replay sculpture assembly';
    const ns='http://www.w3.org/2000/svg';
    const icon=document.createElementNS(ns,'svg');
    icon.setAttribute('viewBox','0 0 36 36');icon.setAttribute('aria-hidden','true');
    for(let i=0;i<16;i++){
      const dot=document.createElementNS(ns,'circle');
      dot.setAttribute('cx',6+8*(i%4));dot.setAttribute('cy',6+8*Math.floor(i/4));
      dot.setAttribute('r',1+((i%4)+Math.floor(i/4))*.39);
      icon.append(dot);
    }
    replay.append(icon);
    replay.addEventListener('click',assemble);
    (hero?host.querySelector('.cuts'):host).append(replay);
  }
  if(!mark){
    const point=e=>{
      if(!target||paused()||!visible||e.pointerType!=='mouse'||reduced.matches||target.hidden||host.matches('.drawing'))return;
      if(e.target.closest('a,button'))return;
      const box=target.getBoundingClientRect();
      cursor.x=(e.clientX-box.left)*w/box.width;cursor.y=(e.clientY-box.top)*h/box.height;
      cursor.pull=e.buttons===1||e.shiftKey;
      cursor.until=performance.now()+160;
      wake();
    };
    host.addEventListener('pointermove',point);
    host.addEventListener('pointerdown',point);
  }
  reduced.addEventListener('change',()=>{revision++;finish();texture=null;started=false;if(!reduced.matches)assemble();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
  window.addEventListener('pagehide',e=>{finish();if(!e.persisted){observe.disconnect();nodes=[];texture=null;}});
}
export function particles(){
  if(!window.IntersectionObserver||!window.Path2D||navigator.connection?.saveData||
    navigator.hardwareConcurrency<=2||navigator.deviceMemory<=2)return;
  const scene=document.querySelector('.night');
  if(scene)field(scene,()=>scene.querySelector('.feature:not([hidden]) img'),'hero');
  for(const el of document.querySelectorAll('.drawing,.cover,.media figure:first-child,.project-cover')){
    const source=el.querySelector('canvas:not([hidden]),img:not([hidden])');
    if(source)field(el,()=>source,'art');
  }
  const seal=document.querySelector('.seal');
  if(seal)field(seal,()=>seal.querySelector('svg'),'logo');
}
