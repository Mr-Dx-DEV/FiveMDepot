import {n,btn,api,box,toast,p,spread,small,stack} from './ui.js';

export function motionControls(c){
 const {main,db}=c;
 let version=db.look.v;
 const switches=[];
 function toggle(id,title,help){
  const button=btn(db.look[id]?'On':'Off',async()=>{
   const value=button.getAttribute('aria-checked')!=='true';
   switches.forEach(el=>el.disabled=true);
   try{
    const next=await api('/api/look',{[id]:value,v:version});
    db.look=next;version=next.v;
    button.setAttribute('aria-checked',String(next[id]));
    button.textContent=next[id]?'On':'Off';
    button.classList.toggle('primary',next[id]);
    toast(title+' saved. Reload the storefront.');
   }finally{switches.forEach(el=>el.disabled=false)}
  },db.look[id]?'primary':'');
  switches.push(button);
  button.setAttribute('role','switch');
  button.setAttribute('aria-label',title);
  button.setAttribute('aria-checked',String(db.look[id]));
  return spread(stack(n('strong','',title),small(help)),button);
 }
 main.append(box('Classic Motion',p('Saved independently for the store. Reduced motion always takes priority.'),
  toggle('letters','Letter dance','Navigation, collection headings, tabs and card labels'),
  toggle('particles','Image particles','Reconstruct artwork on entry and slide changes')));
}
export function motionEvidence(main){
 const section=box('Motion detail',p('Compare the same interactions in Chrome. Watch the artwork rebuild, then follow the pointer across All categories, Scripts and Free resources.'));
 for(const [file,title] of [['sweep','Category sweep and artwork'],['reduced','Reduced motion']]){
  const video=n('video','demo');video.src='/motion-review/'+file+'.mp4';video.controls=true;video.preload='none';
  video.poster='/motion-review/'+file+'-close.png';
  video.setAttribute('aria-label',title);
  section.append(n('h3','',title),video);
 }
 main.append(section);
}
