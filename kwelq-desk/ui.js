/* global document,window */
export const $=s=>document.querySelector(s);
export function n(tag,cls='',...children){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 for(const child of children)if(child!==null&&child!==undefined)el.append(child);
 return el;
}
export const p=(...c)=>n('p','',...c);
export const label=t=>n('small','eyebrow',t);
export const pill=(t,c='')=>n('span','pill '+c,t);
export function link(text,url,c=''){
 const a=n('a',c,text);
 if(url.startsWith('#'))a.href=url;
 else{
  const dest=new window.URL(url);
  if(!(dest.protocol==='https:'||dest.origin==='http://127.0.0.1:8833'||dest.origin==='http://127.0.0.1:8832'))throw Error('Unapproved link');
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 }
 return a;
}
export function btn(title,fn,cls=''){
 const b=n('button',cls,title);b.type='button';b.onclick=fn;return b;
}
export function input(title,fn){
 const el=n('input');el.type='search';el.placeholder=title;el.setAttribute('aria-label',title);el.maxLength=80;el.oninput=()=>fn(el.value);return el;
}
export function select(name,values,fn,saved){
 const el=n('select');
 el.setAttribute('aria-label',name);
 for(const v of values){
 const [value,text]=Array.isArray(v)?v:[v,v];const op=n('option','',text);op.value=value;el.append(op);
 }
 if(saved!==undefined)el.value=saved;
 el.onchange=()=>fn(el.value);return el;
}
export function say(t){
 const out=$('dialog[open] .message')||$('#notice');out.textContent=t;
 window.clearTimeout(say.timer);say.timer=window.setTimeout(()=>out.textContent='',5000);
}
export function pairs(items){
 const dl=n('dl','facts');
 for(const [k,v] of items)dl.append(n('div','',n('dt','',k),n('dd','',v||'Unconfirmed')));
 return dl;
}
export function dialog(...contents){
 const el=$('dialog');el.replaceChildren(btn('Close ×',()=>el.close(),'close'),n('div','message'),...contents);
 if(!el.open)el.showModal();el.scrollTop=0;
}
export function section(title,...items){return n('section','panel',n('h2','',title),...items)}
export const row=(...c)=>n('div','row',...c);
export const empty=text=>n('div','empty',text);
