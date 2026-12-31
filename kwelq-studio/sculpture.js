/* global document, window, matchMedia, requestAnimationFrame, performance */
// Orthographic model. Draw only while the camera or a layer is moving.
(() => {
  const plot = document.querySelector('.sculpture');
  const canvas = plot?.querySelector('canvas');
  const c = canvas?.getContext('2d');
  if (!c) return;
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
    [.43,76,31,[34,27,19,16,10,5,2,0,-5]],
    [.84,110,0,[9,12,7,12,43,12,7,12,9]],
    [.32,83,-15,[32,0,32,0,21,0,32,0,32]],
    [1.12,78,23,[0,0,0,19,19,19,30,30,30]],
  ];
  function paint(angle,space,offset,heights,tilt,pan,scroll) {
    const open=1-Math.min(1,scroll*1.8);
    const apart=Math.max(0,scroll-.58)*2.38;
    space=49+(space-49)*open+apart*58;
    const a=angle+pan*.135+scroll*.42;
    const pitch=.48+tilt*.048;
    const dx=cos(a),dy=sin(a),sy=sin(pitch),sz=cos(pitch);
    const origin=213+scroll*6;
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
    for(const {x,y,i} of tiles){
      const d=1+apart*(.22+.035*i);
      const [px,py]=point(x,y,12+heights[i]);
      const influence=Math.max(0,1-Math.hypot(px-localX,py-localY)/142)*proximity;
      const elevation=heights[i]*(.25+.75*open)+influence*22+apart*(i%3-1)*19;
      block(x*d+influence*pan*10,y*d+influence*tilt*12,12+elevation,34,53,i===4||i===highlight?'ice':'blue');
    }
    block(0,0,space,130,17,'glass',true);
    // Inlaid K on the top plate, foreshortened with the same projection.
    c.save();
    const [cx,cy]=point(0,0,space);
    c.transform(dx,dy*sy,-dy,dx*sy,cx,cy);
    c.scale(2.5,2.5);c.translate(-20,-20);
    c.fillStyle='#1634ce';
    c.fill(new window.Path2D('M0 2h10v36H0zM13 2h9v12l9-12h9L27 20l13 18H29L13 17zM13 22l12 16H13z'));
    c.restore();
    // Detached elements follow separate camera depths.
    for(const [x,y,size,mat] of [[72,133,19,'ice'],[427,65,15,'blue'],[468,263,23,'glass'],[135,333,12,'blue'],[53,245,6,'blue'],[395,351,7,'ice']]){
      c.save();
      const depth=size/20;
      const strength=Math.max(0,1-Math.hypot(x-localX,y-localY)/200)*proximity;
      const arc=sin((angle-.68)*5+depth*6)*12;
      c.translate(x-275+pan*18*depth+(localX-x)*strength*.41+arc,
        y-origin+tilt*23*depth-scroll*34*depth+(localY-y)*strength*.41+arc*.68);
      block(0,0,size,size,size*2,mat);
      c.restore();
    }
    light(275+pan*85,origin+6,125,34,'#99dcff38');
  }
  const scene=plot.closest('.hero');
  let target=[0,0,0], camera=[0,0,0], frame=0,highlight=-1,localX=0,localY=0,proximity=0;
  let near=0,active=true,previous=0;
  const velocity=[0,0,0];
  if(window.IntersectionObserver)new window.IntersectionObserver(entries=>{
    active=entries[0].isIntersecting;if(active)schedule();
  }).observe(plot);
  plot.addEventListener('workflow',e=>{highlight=e.detail;schedule();});
  let model=stages[0], from=model, to=model, start=-1000;
  function update(now){
    frame=0;
    if(!active||document.hidden)return;
    const dt=Math.min(1.6,Math.max(.35,(now-previous)/16.67));previous=now;
    const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/620));
    const k=t*t*(3-2*t);
    const mix=(x,y)=>x+(y-x)*k;
    model=[mix(from[0],to[0]),mix(from[1],to[1]),mix(from[2],to[2]),from[3].map((v,i)=>mix(v,to[3][i]))];
    camera=camera.map((v,i)=>{
      velocity[i]=(velocity[i]+(target[i]-v)*.115*dt)*Math.pow(.62,dt);
      return reduced.matches?0:v+velocity[i]*dt;
    });
    proximity=reduced.matches?0:proximity+(near-proximity)*Math.min(1,dt*.17);
    paint(...model,...camera);
    if(!reduced.matches && (t<1||Math.abs(near-proximity)>.002||camera.some((v,i)=>Math.abs(target[i]-v)+Math.abs(velocity[i])>.002))) schedule();
  }
  function schedule(){if(!frame&&active&&!document.hidden)frame=requestAnimationFrame(update);}
  plot.addEventListener('selection',e=>{
    highlight=-1;from=model;to=stages[e.detail];start=performance.now();schedule();
  });
  scene.addEventListener('pointermove',e=>{
    if(reduced.matches||!mouse.matches||e.pointerType!=='mouse')return;
    const box=scene.getBoundingClientRect();
    const r=canvas.getBoundingClientRect();localX=550*(e.clientX-r.left)/r.width;localY=420*(e.clientY-r.top)/r.height;near=1;
    target[0]=2*(e.clientY-box.top)/box.height-1;
    target[1]=2*(e.clientX-box.left)/box.width-1;
    schedule();
  });
  scene.addEventListener('pointerleave',()=>{near=0;target[0]=target[1]=0;schedule();});
  window.addEventListener('scroll',()=>{
    if(reduced.matches)return;
    const value=Math.min(1,Math.max(0,(130-plot.getBoundingClientRect().top)/Math.max(300,plot.offsetHeight)));
    if(value!==target[2]){target[2]=value;schedule();}
  },{passive:true});
  reduced.addEventListener('change',()=>{target=[0,0,0];start=-1000;schedule();});
  document.addEventListener('visibilitychange',schedule);
  if(!window.Path2D)return;
  update(performance.now());
  plot.querySelector('img').hidden=true;
  canvas.hidden=false;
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
