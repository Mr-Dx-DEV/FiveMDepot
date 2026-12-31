/* global document,window,MutationObserver,matchMedia */
// Keep the original nodes, hit areas, accessible names, line wrapping and kerning.
// The only split text is a decorative, short-lived overlay at the shaped positions.
(()=>{
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const css=window.CSS;
 if(document.body.dataset.letters!=='on'||!window.Intl?.Segmenter||!css?.highlights||!window.Highlight||!window.Element.prototype.animate)return;
 const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
 const links='#navigation a,.tabs a,.chips a,.pick-tabs button,.classic-categories h2 a,.classic-band .row h2 a,.horizon h1 a,.resource>a,.shelf-row .item-link,.paid>a';
 const key='n3x-letter-ink';
 let current,animations=[],layer,watcher,origin;
 function clear(){
  watcher?.disconnect();
  current=null;
  css.highlights.delete(key);
  for(const animation of animations)animation.cancel();
  animations=[];
  layer?.remove();layer=null;
 }
 const target=el=>el?.closest?.(links);
 const effect=(node,touch=false)=>{
  if(!node||node===current)return;
  clear();
  if(media.matches||document.hidden||document.body.matches('.static-classic')||document.querySelector('.classic-display .hold[aria-pressed=true]'))return;
  const label=node.querySelector('.card-body h2,.card-body h3,.chips a > span,h2')||node;
  const tree=document.createTreeWalker(label,window.NodeFilter.SHOW_TEXT);
  const glyphs=[],ranges=[];
  let index=0;
  for(let text=tree.nextNode();text;text=tree.nextNode()){
   if(text.parentElement.closest('svg,[hidden],[aria-hidden="true"]'))continue;
   const cs=window.getComputedStyle(text.parentElement);
   const whole=document.createRange();
   whole.selectNodeContents(text);
   ranges.push(whole);
   for(const item of segmenter.segment(text.data)){
    const i=index++;
    if(!item.segment.trim())continue;
    const range=document.createRange();
    range.setStart(text,item.index);range.setEnd(text,item.index+item.segment.length);
    const rect=range.getBoundingClientRect();
    if(!rect.width||!rect.height)continue;
    const ch=document.createElement('span');
    ch.textContent=item.segment;
    for(const prop of ['fontFamily','fontWeight','fontStyle','fontSize','fontStretch','fontVariationSettings','letterSpacing','textTransform','direction','color'])ch.style[prop]=cs[prop];
    ch.style.left=rect.left+'px';ch.style.top=rect.top+'px';ch.style.lineHeight=rect.height+'px';
    glyphs.push({ch,i});
   }
  }
  if(!glyphs.length||glyphs.length>96)return;
  current=node;
  origin=node.getBoundingClientRect();
  layer=document.createElement('div');
  layer.className='n3x-dance';
  layer.setAttribute('aria-hidden','true');
  layer.inert=true;
  for(const {ch} of glyphs)layer.append(ch);
  (node.closest('dialog[open]')||document.body).append(layer);
  // Range rectangles already include CSS zoom. A fixed child inherits it again.
  const zoom=layer.currentCSSZoom||1;
  if(zoom!==1){
   layer.style.zoom=String(1/zoom);
   for(const {ch} of glyphs)ch.style.fontSize=parseFloat(ch.style.fontSize)*zoom+'px';
  }
  css.highlights.set(key,new window.Highlight(...ranges));
  const ease='cubic-bezier(.3,1.6,.5,1)';
  const atRest='translateY(0px) rotate(0deg) scale(1)';
  for(const {ch,i} of glyphs){
   const glow=i%2===0,sign=glow?1:-1;
   const rise=touch?2:6;
   const frames=[
    {offset:0,transform:atRest,textShadow:'none',easing:ease},
    {offset:.35,transform:'translateY(-'+rise+'px) rotate('+sign*rise+'deg) scale('+(touch?1.04:1.12)+')',easing:ease,
     ...(glow?{color:'#ff607b',textShadow:'0 0 10px #ff607b'}:{})},
    {offset:.65,transform:'translateY('+(touch?1:2)+'px) rotate('+(-sign*(touch?1:3))+'deg) scale(1)',easing:ease},
    {offset:1,transform:atRest,textShadow:'none'}
   ];
   animations.push(ch.animate(frames,{duration:touch?230:550,delay:i*(touch?9:32),fill:'both',id:glow?'n3x-glow':'n3x-step'}));
  }
  const last=animations.at(-1);
  last.onfinish=()=>{if(animations.at(-1)===last)clear()};
  watcher=new MutationObserver(records=>{
   if(!node.isConnected||records.some(r=>node.contains(r.target)||[...r.removedNodes].some(n=>n.contains(node))))clear();
  });
  watcher.observe(document.body,{childList:true,subtree:true,characterData:true});
 };
 document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')effect(target(e.target))});
 document.addEventListener('pointerout',e=>{if(e.pointerType==='mouse'&&current&&current!==target(e.relatedTarget))clear()});
 document.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')effect(target(e.target),true)},{passive:true});
 document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))effect(target(e.target))});
 document.addEventListener('focusout',e=>{if(current&&current===target(e.target))clear()});
 document.addEventListener('pointercancel',clear);
 document.addEventListener('visibilitychange',clear);
 document.addEventListener('scroll',()=>{
  if(!current)return;
  const bounds=current.getBoundingClientRect();
  if(Math.abs(origin.top-bounds.top)>.5||Math.abs(origin.left-bounds.left)>.5)clear();
 },true);
 window.addEventListener('resize',clear);
 window.addEventListener('pagehide',clear);
 window.addEventListener('blur',clear);
 media.addEventListener('change',clear);
})();
