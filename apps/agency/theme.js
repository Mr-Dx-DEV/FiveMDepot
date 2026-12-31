/* global document, window, matchMedia, requestAnimationFrame, performance */
// Orthographic model. Draw only while the camera or a layer is moving.
(() => {
  const plot = document.querySelector('.sculpture');
  const canvas = plot?.querySelector('canvas');
  const c = canvas?.getContext('2d');
  if (!c || !window.Path2D) return;
  // Project the actual header artwork onto the plate, in its own viewBox units.
  const mark=document.querySelector('header .kq-monogram');
  if (!mark) return;
  const inlay=['orbit','initial','tail'].map(part=>new window.Path2D(mark.querySelector('.'+part).getAttribute('d')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  const {cos, sin} = Math;
  c.scale(2,2);
  const gradient = (x,y,w,h,colors) => {
    const g = c.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
    return g;
  };
  const line = (points,stroke,width=1,fill=null) => {
    c.beginPath();
    for (const [x,y] of points) c.lineTo(x,y);
    if (fill) {
      c.closePath();
      c.fillStyle=fill;
      c.fill();
    }
    c.lineWidth=width;
    c.strokeStyle=stroke;
    c.stroke();
  };
  const light = (x,y,w,h,color) => {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    c.fillStyle=g;
    c.fillRect(-1,-1,2,2);
    c.restore();
  };
  const palettes = {
    glass:[['#ffffffb8','#97c2ffcc','#fcffffda','#7198ff9c'],['#6484edab','#fff','#8baeffcc','#416bdfbb'],['#3057c3bb','#9fbfffaa','#e2f4ff','#759dffbb']],
    blue:[['#1232e5','#4678ff','#2141ff','#0924bd'],['#1620a3','#304eff','#0b26cc','#061376'],['#04115e','#142aae','#0a159d','#324ff8']],
    ice:[['#fff','#f9feff','#c2d7ff'],['#91ade9','#c7deff','#eefaff','#96b3fb'],['#5680d8','#aec9ff','#f6faff']],
  };
  const stages = [
    // angle, spacing, middle plane offset, inner tile elevations
    [.68,86,0, [0,0,0,0,0,0,0,0,0]],
    [1.02,102,-12,[0,11,0,11,28,11,0,11,0]],
    [.43,70,32,[28,22,16,14,10,6,4,0,-3]],
    [.84,110,0,[9,12,7,12,43,12,7,12,9]],
    [.32,83,-15,[32,0,32,0,21,0,32,0,32]],
    [1.12,78,23,[0,0,0,19,19,19,30,30,30]],
  ];
  let highlight=-1;
  function paint(angle,space,offset,heights,tilt,pan,scroll,progress) {
    const a=angle+pan*.105;
    const pitch=.48+tilt*.048;
    const dx=cos(a),dy=sin(a),sy=sin(pitch),sz=cos(pitch);
    const origin=215+scroll*12;
    const point=(x,y,z)=>[275+dx*x-dy*y,origin+(dy*x+dx*y)*sy-z*sz];
    c.clearRect(0,0,550,420);
    c.lineJoin='round';
    light(280,354,173,39,'#1938c949');
    function block(x,y,z,r,h,kind,engrave=false){
      const corner = (u,v,w) => point(x+r*u,y+r*v,z+w);
      const face=height=>[corner(-1,-1,height),corner(1,-1,height),corner(1,1,height),corner(-1,1,height)];
      const [b,t,l,s]=face(0), [,bt,bl,bs]=face(-h);
      const colors=palettes[kind];
      const tint=(p,q,j)=>gradient(p[0],p[1],q[0]-p[0],q[1]-p[1],colors[j]);
      line([s,l,bl,bs],'#7195ff',.65,tint(s,bl,1));
      line([l,t,bt,bl],'#5679ec',.65,tint(l,bt,2));
      if(kind==='glass'){
        for(const level of [-2,-h+2,-h+4]){
          const [,right,front,left]=face(level);
          line([left,front,right],'#ffffffbd',.8);
        }
        line([bs,bl,bt],'#305fff',1.4);
      }
      line([b,t,l,s],kind==='blue'?'#80bcff':'#ffffff',1.2,tint(s,t,0));
      line([s,b,t],'#5f88ec9c',.76);
      line([s,l,t],'#fff',1.05);
      if(engrave){
        const p=(u,v)=>corner(u,v,0);
        for(let j=0;j<4;j++){
          const d=.88-j*.029;
          line([p(-d,-d),p(d,-d),p(d,d),p(-d,d),p(-d,-d)],j%2?'#fff':'#204ce378',.64);
        }
        for(let i=0;i<18;i++){
          const u=-.72+i*.085;
          line([p(u,.89),p(u,.97)],'#1034aa9c',.78);
          line([p(.9,u),p(.98,u)],'#ffffff',1.3);
        }
      }
    }
    // Dashed construction lines extend into the surrounding field.
    c.setLineDash([3,4]);
    for(const n of [-122,122]){
      line([point(n,-310,-space),point(n,310,-space)],'#284fc350',.8);
      line([point(-310,n,-space),point(310,n,-space)],'#284fc350',.8);
      for(const m of [-122,122])line([point(n,m,-space),point(n,m,space+40)],'#2e56bb78',.8);
    }
    c.setLineDash([]);
    block(0,0,-space,133,16,'glass',true);
    block(0,0,-space+12,110,9,'blue');
    const tiles=Array.from({length:9},(_,i)=>({i,x:(i%3-1)*73+offset,y:(Math.floor(i/3)-1)*73-offset/2}));
    tiles.sort((u,v)=>dy*(u.x-v.x)+dx*(u.y-v.y));
    for(const {x,y,i} of tiles)block(x,y,12+heights[i],34,53,i===4||i===highlight?'ice':'blue');
    block(0,0,space,130,17,'glass',true);
    // A short reflection travels over the glass only when the example changes.
    c.save();
    const [cx,cy]=point(0,0,space);
    c.transform(dx,dy*sy,-dy,dx*sy,cx,cy);
    c.save();
    // Align the engraving toward the viewer, even at the steepest camera angle.
    c.rotate(-.45);
    c.scale(.52,.52);c.translate(-137,-134);
    c.fillStyle=gradient(0,0,240,220,['#0b1120','#18398b']);
    c.fill(inlay[0]);c.fill(inlay[1]);
    c.fillStyle='#1653eb';
    c.fill(inlay[2]);
    c.restore();
    if(progress<1){
      const edge=440*progress-220;
      c.fillStyle=gradient(edge-39,-8,78,16,['#ffffff00','#ffffff55','#ffffff00']);
      c.fillRect(-128,-128,256,256);
    }
    c.restore();
    // Detached elements follow separate camera depths.
    for(const [x,y,size,mat] of [[72,133,19,'ice'],[427,65,15,'blue'],[468,263,23,'glass'],[135,333,12,'blue'],[53,245,6,'blue'],[395,351,7,'ice']]){
      c.save();
      const depth=size/20;
      c.translate(x-275+pan*12*depth,y-origin+tilt*14*depth-scroll*26*depth);
      block(0,0,size,size,size*2,mat);
      c.restore();
    }
    light(275+pan*85,origin+6,125,34,'#99dcff38');
  }
  const scene=plot.closest('.hero');
  let target=[0,0,0], camera=[0,0,0], frame=0;
  let model=stages[0], from=model, to=model, start=-1000;
  function update(now){
    frame=0;
    const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/620));
    const k=t*t*(3-2*t);
    const mix=(x,y)=>x+(y-x)*k;
    model=[mix(from[0],to[0]),mix(from[1],to[1]),mix(from[2],to[2]),from[3].map((v,i)=>mix(v,to[3][i]))];
    camera=camera.map((v,i)=>reduced.matches?0:v+.17*(target[i]-v));
    paint(...model,...camera,t);
    if(!reduced.matches && (t<1||camera.some((v,i)=>Math.abs(target[i]-v)>.003))) schedule();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  plot.addEventListener('workflow',e=>{
    highlight=[0,5,8][e.detail]??-1;
    schedule();
  });
  plot.addEventListener('selection',e=>{
    from=model;to=stages[e.detail];start=performance.now();schedule();
  });
  scene.addEventListener('pointermove',e=>{
    if(reduced.matches||!mouse.matches||e.pointerType!=='mouse')return;
    const box=scene.getBoundingClientRect();
    target[0]=2*(e.clientY-box.top)/box.height-1;
    target[1]=2*(e.clientX-box.left)/box.width-1;
    schedule();
  });
  function centre(){target[0]=target[1]=0;schedule();}
  scene.addEventListener('pointerleave',centre);
  scene.addEventListener('pointercancel',centre);
  plot.addEventListener('focusin',centre);
  window.addEventListener('scroll',()=>{
    if(reduced.matches||!mouse.matches)return;
    const value=Math.min(1,window.scrollY/650);
    if(value!==target[2]){target[2]=value;schedule();}
  },{passive:true});
  const reset=()=>{target=[0,0,0];start=-1000;schedule();};
  reduced.addEventListener('change',reset);
  mouse.addEventListener('change',reset);
  update(performance.now());
  plot.querySelector('img').hidden=true;
  canvas.hidden=false;
})();

// The text walkthrough works even when the canvas is unavailable.
for(const box of document.querySelectorAll('.agency .sculpture, .agency .process')){
  const controls=box.querySelector('.walkthrough');
  if(!controls)continue;
  const button=controls.querySelector('button'),status=controls.querySelector('[role=status]');
  let index=-1;
  function show(next){
    const panel=box.querySelector('[data-panel]:not([hidden])')||box;
    const steps=panel.querySelectorAll('[data-step]');
    index=next<steps.length?next:-1;
    box.querySelector('[aria-current="step"]')?.removeAttribute('aria-current');
    const step=steps[index];
    step?.setAttribute('aria-current','step');
    button.textContent=!step?'Start example →':index===steps.length-1?'Reset example ↺':'Next step →';
    status.textContent=step?`Step ${index+1} of ${steps.length} · ${step.dataset.step}`:'Step through the example at your own pace.';
    box.dispatchEvent(new window.CustomEvent('workflow',{detail:index}));
  }
  button.addEventListener('click',()=>show(index+1));
  box.addEventListener('selection',()=>show(-1));
  show(-1);
  controls.hidden=false;
}

// Match only rendered service anchors. The private intake form is independent.
(() => {
  const guides=document.querySelector('.agency .brief-guides');
  if(!guides)return;
  const form=document.querySelector('.intake-draft .draft');
  const topic=form.querySelector('select');
  const items=[...guides.children];
  const label=item=>item.querySelector('strong').textContent;
  function update(){
    for(const item of items)item.classList.toggle('selected',label(item)===topic.value);
  }
  function follow(){
    const item=items.find(item=>'#'+item.id===window.location.hash);
    if(!item)return;
    topic.value=label(item);
    topic.dispatchEvent(new window.Event('input',{bubbles:true}));
  }
  guides.classList.add('interactive');
  topic.addEventListener('input',update);
  form.addEventListener('reset',()=>window.requestAnimationFrame(update));
  window.addEventListener('hashchange',follow);
  window.addEventListener('pageshow',e=>{if(e.persisted)follow();});
  follow();
})();

/* Mark the service nearest the reading line, including mouse and keyboard focus. */
(() => {
  const index=document.querySelector('.practice');
  if(!index)return;
  const rows=[...index.querySelectorAll('.directory a')];
  const icons=index.querySelectorAll('.sequence svg');
  function mark(i){
    rows.forEach((row,j)=>{
      row.classList.toggle('in-view',i===j);
      icons[j].classList.toggle('in-view',i===j);
    });
  }
  let queued=false;
  function read(){
    queued=false;
    const rect=index.getBoundingClientRect();
    if(rect.bottom<0 || rect.top>window.innerHeight) return;
    const line=window.innerHeight*.45;
    const i=rows.findIndex(row=>row.getBoundingClientRect().bottom>line);
    mark(i===-1?rows.length-1:i);
  }
  rows.forEach((row,i)=>{
    row.addEventListener('pointerenter',()=>mark(i));
    row.addEventListener('focus',()=>mark(i));
  });
  window.addEventListener('scroll',()=>{
    if(!queued){queued=true;requestAnimationFrame(read);}
  },{passive:true});
  mark(0);
})();

// The public Worker renders this fieldset closed. Only the loopback capture
// harness enables the sample experience. No draft content goes into storage.
(() => {
  const section=document.querySelector('.kq-intake[data-intake="capture"]');
  if(!section)return;
  const form=section.querySelector('form'),output=form.querySelector('output');
  const button=form.querySelector('button'),fields=Array.from(form.querySelectorAll('fieldset'));
  const field=name=>form.elements.namedItem(name);
  const value=name=>field(name).value.trim();
  const disable=state=>fields.forEach(f=>{f.disabled=state});
  let requestId,previous='',busy=false,done=false;
  function clearError(){
    form.querySelector('.field-error')?.remove();
    form.querySelectorAll('[aria-invalid]').forEach(el=>{
      el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
    });
  }
  function explain(message,invalid){
    clearError();
    output.textContent=invalid?'':message;
    if(invalid){
      const el=field(invalid);
      const hint=document.createElement('span');
      hint.className='field-error';
      hint.id='intake-error';
      hint.textContent=message;
      el.closest('label').after(hint);
      el.setAttribute('aria-invalid','true');
      el.setAttribute('aria-describedby',hint.id);
      el.focus();
    }else output.focus();
  }
  field('name').placeholder='Test Client';
  field('email').placeholder='client@example.invalid';
  field('description').placeholder='Sample request for a custom project…';
  disable(false);
  button.textContent='Submit sample enquiry';
  form.addEventListener('input',()=>{
    output.textContent='';
    clearError();
  });
  window.addEventListener('pagehide',()=>{form.reset();clearError();previous='';requestId=null});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||done)return;
    if(!value('name').startsWith('Test '))return explain('Use a fictional full name starting with Test.','name');
    if(!field('email').validity.valid||!value('email').toLowerCase().endsWith('@example.invalid'))
      return explain('Use a sample email ending in @example.invalid.','email');
    const description=value('description');
    if(description.length<20||!description.startsWith('Sample '))
      return explain('Start with Sample and use at least 20 characters.','description');
    const links=value('links').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(links.length>3||links.some(link=>{
      try {
        const u=new window.URL(link);
        return link.length>500||u.protocol!=='https:'||u.hostname!=='example.invalid'||u.search||u.hash||u.username||u.password;
      }catch{return true}
    }))return explain('For this test use up to three https://example.invalid/ links, one per line.','links');
    if(!field('privacy').checked)return explain('Read and acknowledge the storage notice.','privacy');
    const data={description,links,privacy:true};
    for(const k of ['name','email','company','category','budget','timeline','website'])data[k]=value(k);
    const fingerprint=JSON.stringify(data);
    if(previous!==fingerprint){requestId=window.crypto.randomUUID();previous=fingerprint}
    busy=true;
    disable(true);
    form.setAttribute('aria-busy','true');
    output.textContent='Saving your sample enquiry…';
    const controller=new window.AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),12000);
    try {
      const response=await window.fetch('/enquiries',{method:'POST',credentials:'omit',redirect:'error',
        signal:controller.signal,headers:{'Content-Type':'application/json','X-Kwelq-Form':'agency-v1'},
        body:JSON.stringify({...data,requestId})});
      const result=await response.json();
      if(!response.ok||!/^KQ-[a-f0-9-]{36}$/.test(result.data?.reference||'')){
        explain(response.status===429?'A similar submission was received or the limit was reached. Wait before trying again.':
          response.status===400?'Check your sample entries and try again.':'Storage could not be confirmed. Retry without changing the form.');
        return;
      }
      done=true;
      form.reset();
      previous='';
      explain('Saved in local test storage. Reference '+result.data.reference+'. No real email was sent.');
      button.textContent='Sample saved';
    }catch{explain('Could not confirm storage. Retry without changing the form.')}
    finally{
      window.clearTimeout(timeout);
      form.removeAttribute('aria-busy');
      if(!done){disable(false);button.textContent='Retry sample submission'}
      busy=false;
    }
  });
})();
