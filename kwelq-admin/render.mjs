/* global fetch */
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {read} from './db.mjs';
import {sites,pages,active,restricted} from './schema.mjs';
export const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const origins={agency:'kwelq.com',store:'store.kwelq.com',docs:'docs.kwelq.com',support:'support.kwelq.com'};
export function markdown(text){
 let code=false;
 const lines=String(text||'').split('\n').map(line=>{
  if(line.startsWith('```')){code=!code;return code?'<pre><code>':'</code></pre>'}
  const safe=esc(line);
  if(code)return safe.replace(/\b(let|const|if|else|function|local|return|import|true|false|end|class|await|from|def)\b/g,'<b>$1</b>')+'\n';
  const rich=safe.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\[([^\]]+)\]\((\/[a-z0-9_-][a-z0-9_/-]*)\)/gi,'<a href="$2">$1</a>');
  return line.startsWith('## ')?'<h3>'+rich.slice(3)+'</h3>':line.startsWith('# ')?'<h2>'+rich.slice(2)+'</h2>':line.startsWith('- ')?'<ul><li>'+rich.slice(2)+'</li></ul>':line?'<p>'+rich+'</p>':'';
 });
 return lines.join('')+(code?'</code></pre>':'');
}
export function identify(site,path){
 if(site==='agency'&&path.startsWith('/services/'))return 'Service';
 if(site==='agency'&&path.startsWith('/portfolio/'))return 'Portfolio';
 if(site==='docs'&&path!=='/')return 'Article';
 if(site==='support'&&path!=='/')return 'Knowledge base';
 if(path.startsWith('/blog/'))return 'Blog';
 if(path==='/legal')return 'Legal';
 return 'Page';
}
export async function originals(origin){
 const templates=new Map(),builtins=new Map(),rows=[];
 function add(site,id,kind,data){const r={site,id,kind,data};builtins.set(site+'/'+id,r);rows.push(r)}
 for(const [i,item] of JSON.parse(read('.wrangler/km02e/paths.json')).entries()){
  const site=item.split('/')[0],path=item.slice(site.length),res=await fetch(origin+'/'+item);
  if(!res.ok)throw Error('Missing baseline '+item);
  const text=await res.text(),{document}=parseHTML(text);
  templates.set('/'+item,text);
  const title=document.querySelector('main h1')?.textContent.trim().replace(/\s+/g,' ')||document.title;
  add(site,'base-'+i,identify(site,path),{title,path,seoTitle:document.title,description:document.querySelector('meta[name=description]')?.content||''});
  if(path!=='/')continue;
  for(const [j,a] of [...document.querySelectorAll('#navigation a')].entries()){
   const url=a.getAttribute('href')||'';
   add(site,'link-'+j,'Navigation',{title:a.textContent.trim(),url:url.startsWith('/'+site+'/')?url.slice(site.length+1):url,location:'Main'});
  }
  const candidates=[...document.querySelectorAll('main section')].filter(s=>!s.parentElement.closest('section')&&s.querySelector('h1,h2'));
  for(const [j,node] of candidates.entries()){
   const heading=node.querySelector('h1,h2');
   add(site,'block-'+j,heading.tagName==='H1'?'Hero':'Section',{title:heading.textContent.trim().replace(/\s+/g,' '),path:'/'});
  }
 }
 return {templates,builtins,rows};
}
export function sheet(t){
 const css=read('kwelq-admin/managed.css');
 if(!t)return css;
 const bg=t.mode==='Dark'?'#111723':t.mode==='Light'?'#ffffff':t.paper,ink=t.mode==='Dark'?'#f5f7fe':t.mode==='Light'?'#14213b':t.ink;
 const accent=t.mode==='Dark'?'#9abaff':t.mode==='Light'?t.brand:t.accent;
 const font=({Serif:'Georgia,serif',System:'system-ui',Monospace:'monospace'})[t.font];
 return css+`
 body[class]{--ink:${ink};--paper:${bg};--brand:${t.brand};--blue:${accent};background-color:${bg};color:${ink};${font?'font-family:'+font+'!important':''}}
 body main :is(h1,h2,h3,p,.lead){color:inherit}
 body main :is(.card,.managed){background:${bg};color:${ink};border-radius:${t.radius}px;padding:${t.spacing}px;box-shadow:${t.card==='Shadow'?'0 8px 24px #1232':'none'};border:${t.card==='Border'?'1px solid '+accent:'0'}}
 body main :is(.button,.btn,.managed a){background:${t.brand};color:white;border-radius:${t.button==='Pill'?99:t.button==='Square'?0:t.radius}px}
 body main h2{color:${accent}}
 body>header{${t.navigation==='Original'?'':'position:'+t.navigation.toLowerCase()+'!important;top:0'}}
 body>footer{${t.footer==='Compact'?'padding-block:12px':t.footer==='Contrast'?'background:#10172a;color:white':''}}
 ${t.intensity==='Off'?'*,*:before,*:after{animation:none!important;transition:none!important}':t.intensity==='Subtle'?'*{animation-duration:.16s!important}':''}
 ${!t.hover?'main :hover{transform:none!important;translate:none!important}':''}
 ${!t.scroll?'.in-view,.reveal,[data-reveal]{opacity:1!important;transform:none!important;animation:none!important}':''}
 ${!t.transitions?'body.arriving,body.leaving,main{animation:none!important;transition:none!important}':''}
 ${t.sculpture==='Off'?'.sculpture{display:none}':t.sculpture==='Static'?'.sculpture,.sculpture *{pointer-events:none;animation:none!important;transition:none!important}':''}
 `;
}
export function themeOf(rows){return rows.filter(x=>x.kind==='Theme'&&x.id!=='default'&&active(x)).sort((a,b)=>b.at.localeCompare(a.at))[0]?.data}
export function exposed(rows){
 const visible=rows.filter(r=>active(r)&&!restricted.includes(r.kind));
 return visible.filter(r=>!['Game','Category','Service category'].includes(r.kind)||visible.some(p=>p.data.category===r.data.title||p.data.category===r.id));
}
export function render(ctx,site,path,rows,query=''){
 const hidden=ctx.hidden||new Set();
 if(!Object.hasOwn(sites,site)||hidden.has('/'+site+path))return null;
 if(rows.some(r=>r.kind==='Settings'&&active(r)&&!r.data.online))return null;
 const visible=exposed(rows).filter(x=>!pages.includes(x.kind)||!hidden.has('/'+site+x.data.path)),entry=visible.find(x=>pages.includes(x.kind)&&x.data.path===path);
 const redir=visible.find(x=>x.kind==='Redirect'&&x.data.path===path);
 if(redir)return {redirect:'/'+site+redir.data.destination};
 const search=path==='/search';
 if(!entry&&!search)return null;
 const base=ctx.templates.get('/'+site+path),{document:doc}=parseHTML(base||ctx.templates.get('/'+site+'/'));
 const main=doc.querySelector('main'),t=themeOf(rows);
 const create=html=>{const div=doc.createElement('div');div.innerHTML=html;return div.firstElementChild};
 const url=value=>value?.startsWith('/')&&!/^\/(agency|store|support|docs)\//.test(value)?'/'+site+value:value;
 const settings=visible.find(r=>r.kind==='Settings')?.data;
 if(settings?.locale&&/^[a-z]{2}(-[A-Za-z]{2})?$/.test(settings.locale))doc.documentElement.lang=settings.locale;
 const asset=id=>visible.some(x=>x.kind==='Media'&&id===x.id)?'/'+site+'/__media/'+id:'';
 const link=(href,text)=>'<a href="'+esc(url(href))+'">'+esc(text)+'</a>';
 const picture=d=>asset(d.image)?'<img loading="lazy" src="'+asset(d.image)+'" alt="'+esc(d.alt)+'">':'';
 const clip=id=>asset(id)?'<video controls preload="none" src="'+asset(id)+'"></video>':'';
 const format=(d,heading='h2')=>'<section class="managed wrap">'+picture(d)+'<'+heading+'>'+esc(d.icon)+' '+esc(d.title)+'</'+heading+'><p>'+esc(d.summary)+'</p>'+markdown(d.body)+markdown(d.steps)+clip(d.video)+(d.cost?'<p>'+esc(d.cost)+'</p>':'')+(d.url?link(d.url,d.action||d.title):'')+'</section>';
 const original=x=>ctx.builtins.get(site+'/'+x.id);
 const meta=(name,content,attr='name')=>{
  if(!content)return;
  const tag=doc.querySelector('meta['+attr+'="'+name+'"]')||doc.createElement('meta');tag.setAttribute(attr,name);tag.setAttribute('content',content);doc.head.append(tag);
 };
 if(search){
  const hits=visible.filter(x=>pages.includes(x.kind)&&[x.data.title,x.data.summary,x.data.body,x.data.tags].join(' ').toLowerCase().includes(query.toLowerCase()));
  main.innerHTML='<section class="wrap managed"><h1>Search results</h1>'+hits.map(r=>'<p>'+link(r.data.path,r.data.title)+'</p>').join('')+(hits.length?'':'No matches')+'</section>';
 }else{
  const d=entry.data;
  if(!base||d.replace)main.innerHTML=format(d,'h1');
  else{
   if(original(entry)?.data.title!==d.title){const el=main.querySelector('h1');if(el)el.textContent=d.title}
   if(d.body||d.summary||d.image||d.url||d.video||d.steps)main.append(create(format({...d,title:d.action||'Details'})));
  }
  doc.title=d.seoTitle||d.title;meta('description',d.description||d.summary);meta('og:title',d.ogTitle||d.title,'property');
  if(asset(d.social))meta('og:image',asset(d.social),'property');
  const canonical=doc.querySelector('link[rel=canonical]')||doc.createElement('link');
  canonical.setAttribute('rel','canonical');canonical.setAttribute('href',d.canonical||(settings?.canonical?.startsWith('https://')?settings.canonical.replace(/\/$/,''):'https://'+origins[site])+path);doc.head.append(canonical);
 }
 const nav=doc.querySelector('#navigation'),foot=doc.querySelector('footer')||main;
 if(nav){
  nav.innerHTML='';
  for(const r of visible.filter(x=>x.kind==='Navigation')){
   if(!r.data.url)continue;
   const el=create(link(r.data.url,r.data.title));
   if(r.data.url===path)el.className='current';
   (r.data.location==='Footer'?foot:nav).append(el);
  }
 }
 if(base&&path==='/'&&!entry?.data.replace){
  const blocks=[...main.querySelectorAll('section')].filter(x=>!x.parentElement.closest('section')&&x.querySelector('h1,h2'));
  for(const [i,el] of blocks.entries()){
   const r=rows.find(x=>x.id==='block-'+i);
   if(!r)continue;
   if(!active(r)){el.remove();continue}
   if(r.data.replace){
    const replacement=create(format(r.data,r.kind==='Hero'?'h1':'h2'));
    if(el.id)replacement.id=el.id;
    el.replaceWith(replacement);blocks[i]=replacement;continue;
   }
   if(r.data.title!==original(r)?.data.title)el.querySelector('h1,h2').textContent=r.data.title;
   if(r.data.body||r.data.summary||r.data.url||r.data.image)el.append(create(format({...r.data,title:r.data.action||'Details'})));
  }
  const order=visible.filter(x=>x.id.startsWith('block-')).map(x=>blocks[Number(x.id.slice(6))]).filter(Boolean);
  if(order.length>1&&order.every(el=>el.parentElement===order[0].parentElement)&&order.some((el,i)=>i&&blocks.indexOf(el)<blocks.indexOf(order[i-1])))for(const el of order)el.parentElement.append(el);
 }
 for(const r of visible){
  if(original(r)||['Theme','Navigation','Media','Redirect','Settings'].includes(r.kind))continue;
  const d=r.data;
  if(pages.includes(r.kind)){
   if(path==='/'&&r!==entry)main.append(create('<section class="wrap managed">'+link(d.path,d.title)+'</section>'));continue;
  }
  if((d.path||'/')!==path)continue;
  const el=create(format(d));
  if(['Footer','Social','Contact'].includes(r.kind))foot.append(el);
  else if(['Hero','Banner','Announcement'].includes(r.kind)||d.featured)main.prepend(el);
  else main.append(el);
 }
 if(t){
  for(const [selector,key] of [['link[rel=icon]','favicon'],['header .brand','logo']]){
   const tag=doc.querySelector(selector);if(!tag||!asset(t[key]))continue;
   if(key==='favicon')tag.setAttribute('href',asset(t[key]));else tag.innerHTML=picture({image:t.logo,alt:sites[site]});
  }
  if(asset(t.hero))main.prepend(create(picture({image:t.hero,alt:'Hero artwork'})));
  if(asset(t.film))main.prepend(create(clip(t.film)));
  if(asset(t.music))foot.append(create('<label>Music <audio preload="none" controls loop src="'+asset(t.music)+'"></audio></label>'));
  if(asset(t.sound))foot.append(create('<label data-click-sound><input type="checkbox"> Button sounds<audio preload="none" src="'+asset(t.sound)+'"></audio></label>'));
 }
 for(const a of doc.querySelectorAll('a[href]')){
  const h=a.getAttribute('href');
  if(hidden.has(h?.split(/[?#]/)[0]))(a.closest('.card,.resource,.project,[data-panel]')||a).remove();
 }
 for(const [slug,name] of [['devyn-backitems',/backitems/i],['employment-lb-phone',/employment/i]]){
  if(!hidden.has('/store/resources/'+slug))continue;
  for(const node of doc.querySelectorAll('main [data-panel],main article.resource,main .project,main tr,main p,main pre,main li,main h2,main h3,main button,main a,main img,main option')){
   const value=node.nodeName==='IMG'?node.getAttribute('src'):node.textContent+' '+(node.getAttribute('href')||'');
   if(name.test(value))node.remove();
  }
 }
 const strict=entry?.data.replace||rows.some(x=>x.id.startsWith('block-')&&x.data.replace)||hidden.size>0||rows.some(x=>x.id.startsWith('block-')&&!active(x));
 if(strict||t?.intensity==='Off'){
  for(const s of doc.querySelectorAll('script'))s.remove();
  const menu=doc.querySelector('button.menu');
  if(menu&&nav){menu.setAttribute('data-local-menu','');nav.classList.add('local-nav')}
 }
 if(strict||t?.intensity==='Off'||t?.sound)doc.body.append(create('<script defer src="/'+site+'/__controls.js"></script>'));
 doc.head.append(create('<link rel="stylesheet" href="/'+site+'/__theme.css">'));
 return {html:doc.toString()};
}
