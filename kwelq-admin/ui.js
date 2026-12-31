/* global window,document,fetch,URL,Blob,XMLHttpRequest,__PORT__ */
export const origin='http://127.0.0.1:'+__PORT__;
export const $=q=>document.querySelector(q);
export function n(tag,css='',...children){
 const x=document.createElement(tag);if(css)x.className=css;
 for(const v of children.flat())if(v!==null&&v!==undefined&&v!==false)x.append(v);return x;
}
export const row=(...c)=>n('div','row',...c),stack=(...c)=>n('div','stack',...c),spread=(...c)=>n('div','spread',...c);
export const p=(...c)=>n('p','',...c),small=t=>n('small','',t),h=t=>n('h2','',t),label=t=>n('span','kicker',t),pill=(t,ok)=>n('span','pill'+(ok?' good':''),t);
export const box=(title,...c)=>n('section','panel',typeof title==='string'?h(title):title,...c);
export const field=(name,x,wide=false)=>n('label','field'+(wide?' wide':''),name,x);
export const pair=(name,value)=>n('div','tally',p(name),n('strong','',String(value)));
export const note=t=>n('div','warn',t);
export function icon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 const paths={
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  pages:'M6 3h9l4 4v14H6zM14 3v6h5M9 13h7M9 17h5',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  gallery:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M15 8h1',
  heart:'M12 20L4 12C-2 4 8 0 12 7c4-7 14-3 8 5Z',
  bolt:'M13 2L4 14h6l-1 8 11-13h-7Z',
  box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  menu:'M3 4h18v16H3zM9 4v16',star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  guard:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  palette:'M3 3h7v15a3.5 3.5 0 1 1-7 0zM10 11l6-6 5 5-11 10M13 16h8v5H7M6 17h1',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
  chat:'M4 4h16v13h-8l-5 4v-4H4zM8 9h8M8 13h5',
  logo:'M1 2h4v20H1zM7 2h4v20H7zM12 11l7-9h5l-8 10 8 10h-5l-7-9z',
  plus:'M12 4v16M4 12h16',moon:'M20 15A9 9 0 0 1 9 3a9.4 9.4 0 1 0 11 12Z',
  lock:'M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
  link:'M9 15l6-6M10 6l2-2a5.5 5.5 0 0 1 8 8l-2 2M14 18l-2 2a5.5 5.5 0 0 1-8-8l2-2'
 };
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 for(const [k,v] of Object.entries({d:paths[key]||paths.layers,fill:key==='logo'?'currentColor':'none',stroke:key==='logo'?'none':'currentColor','stroke-width':'1.8','stroke-linejoin':'round','stroke-linecap':'round'}))path.setAttribute(k,v);
 if(key==='logo')svg.setAttribute('class','logo');svg.append(path);return svg;
}
export function btn(title,fn,css='',symbol){
 const el=n('button',css,symbol?icon(symbol):null,title);el.type='button';el.onclick=async e=>{try{await fn(e)}catch(err){toast(err.message)}};return el;
}
export function control(name,key,fn){const b=btn('',fn,'quiet',key);b.title=name;b.setAttribute('aria-label',name);return b}
export function a(text,url,css=''){
 const el=n('a',css,text);el.href=url;
 if(!url.startsWith('#')){el.target='_blank';el.rel='noopener noreferrer'}return el;
}
export function select(name,choices,value,change){
 const el=n('select');el.setAttribute('aria-label',name);
 for(const x of choices){const [id,t]=Array.isArray(x)?x:[x,x],opt=n('option','',t);opt.value=id;el.append(opt)}
 if(value!==undefined)el.value=value;if(change)el.onchange=()=>change(el.value);return el;
}
export function input(name,value='',type='text'){
 const x=n(type==='area'?'textarea':'input');if(type!=='area')x.type=type;
 if(type==='checkbox')x.checked=!!value;else x.value=value||'';
 x.setAttribute('aria-label',name);return x;
}
export function toast(t){const el=$('#toast');el.textContent=t;window.clearTimeout(toast.timer);toast.timer=window.setTimeout(()=>el.textContent='',5000)}
export function dialog(title,...children){
 const d=$('dialog');d.replaceChildren(spread(h(title),btn('Close ×',()=>d.close())),...children);
 if(!d.open)d.showModal();return d;
}
export const auth={};
export async function api(path,body){
 const r=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-CSRF':auth.csrf||''},body:body?JSON.stringify(body):undefined});
 const j=await r.json();
 if(!r.ok){if(r.status===401)window.location.reload();throw Error(j.error.message)}return j.data;
}
export function upload(site,file,bar){
 return new Promise((ok,fail)=>{
  const x=new XMLHttpRequest();x.open('POST','/api/upload?site='+site);x.setRequestHeader('X-CSRF',auth.csrf);
  x.upload.onprogress=e=>{bar.value=e.loaded/e.total};
  x.onload=()=>{const j=JSON.parse(x.responseText);if(x.status===200)ok(j.data);else fail(Error(j.error.message))};
  x.onerror=()=>fail(Error('Upload failed'));x.send(file);
 });
}
export function download(name,content){
 const url=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'})),l=n('a');l.href=url;l.download=name;l.click();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export const table=(cols,rows)=>{
 const grid=n('table','',n('thead','',n('tr','',...cols.map((c,i)=>n('th','',i===1?n('div','',c):c)))),n('tbody','',...rows));
 const wrap=n('div','scroll',grid);wrap.tabIndex=0;return wrap;
};
export const tr=(...cols)=>n('tr','',...cols.map(c=>n('td','',c)));
export const stamp=v=>v?.slice(0,16).replace('T',' ')+' UTC';
export function media(site,id,mime){
 const el=n(mime.startsWith('image/')?'img':mime.startsWith('audio/')?'audio':'video','card-media');
 if(el.tagName==='IMG')el.alt='Local media preview';else{el.controls=true;el.preload='metadata'}
 el.src='/file/'+site+'/'+id;return el;
}