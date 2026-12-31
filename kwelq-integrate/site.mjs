import {readFileSync,existsSync} from 'node:fs';
import {TextEncoder} from 'node:util';
import sharp from 'sharp';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
export const sites={
 agency:['kwelq.com','Kwelq','Technology agency','#f6f7ff','#132147','#254be1'],
 docs:['docs.kwelq.com','Kwelq Docs','Developer documentation','#eaf3ff','#0d2346','#1855ca'],
 store:['store.kwelq.com','N3X','Gaming resources','#09090c','#f5f1f2','#ed3158'],
 support:['support.kwelq.com','Kwelq Help','Customer support','#fff8e8','#13382e','#ec692b']
};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pictures=new Map();
export function social(site){
 if(!pictures.has(site)){
  const [,name,topic,bg,ink,accent]=sites[site];
  const lines=Array.from({length:16},(_,i)=>'<rect x="'+(684+i*10)+'" y="'+(105+i*10)+'" width="'+(420-i*20)+'" height="'+(420-i*20)+'" transform="rotate('+(i*3-22)+' 894 315)" rx="42" stroke="'+accent+'" stroke-width="'+(2+i/6)+'" fill="none"/>').join('');
  const image='<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="630" fill="'+bg+'"/>'+lines+'<g font-family="Arial" fill="'+ink+'"><text x="66" y="322" font-size="96" font-weight="bold">'+name+'</text><text x="71" y="394" font-size="38">'+topic+'</text><text x="72" y="555" font-size="25">'+sites[site][0]+'</text></g></svg>';
  pictures.set(site,sharp(new TextEncoder().encode(image)).png().toBuffer());
 }
 return pictures.get(site);
}
export function directoryPaths({profiles,rows}){
 return profiles.length?['/free',...profiles.map(x=>'/free/'+x.game),...rows.map(x=>'/free/resource/'+x.id)]:[];
}
export function enhance(html,site,path,listed,hidden,record={}){
 const end=html.indexOf('</head>');if(end<0)return html;
 const {document:d}=parseHTML(html.slice(0,end)+'</head><body></body></html>');
 const [host,name]=sites[site],base='https://'+host;
 const head=d.head;
 const root='/'+site;
 const preferred=record.canonical||'';
 const canonical=preferred.startsWith(base+'/')&&!hidden.has(root+preferred.slice(base.length))?preferred:base+path;
 const meta=prop=>head.querySelector('meta[property="'+prop+'"]')?.getAttribute('content');
 const share=meta('og:image')||'';
 const useCustom=share.startsWith(root+'/__media/');
 const ogTitle=meta('og:title'),ogDesc=meta('og:description');
 if(path==='/search')d.title='Search · '+name;
 const detail=path.startsWith('/free/resource/');
 const collection=/^\/free\/[a-z0-9-]+$/.test(path);
 const short=d.title.replace(/ · (?:N3X|Kwelq).*$/,'').trim();
 if(collection&&d.title.endsWith(' resources · N3X'))d.title=short+' on GitHub · N3X';
 let desc=head.querySelector('meta[name=description]')?.content||'';
 if(!desc||desc==='Explore N3X game resources.'||desc.startsWith('No approved resources for RedM')){
  if(detail)desc='Review '+short+' on GitHub, including its maintainer, compatibility notes, licence and original source.';
  else if(path==='/free'||collection)desc=short+' on GitHub. Filter by category, framework, version and licence, then open the original project.';
  else if(desc.startsWith('No approved'))desc=d.title.replace(/ · N3X.*$/,'')+' — '+desc;
  else desc=short+' from '+name+'. '+(path.startsWith('/c/')?'Check current availability or browse approved free resources.':'Explore the catalogue, compatibility information and setup guides.');
 }
 if(path==='/search')desc='Search published '+name+' pages for answers and related guides.';
 if(site==='docs'&&path.startsWith('/products/')&&!desc.startsWith('Installation'))desc='Installation and configuration guidance. '+desc;
 for(const el of head.querySelectorAll('meta[property^="og:"],meta[name=description],link[rel=canonical],meta[name=robots],script[type="application/ld+json"]'))el.remove();
 let tags='<meta name="robots" content="noindex,nofollow"><meta name="description" content="'+esc(desc)+'"><link rel="stylesheet" href="'+root+'/integration.css"><script defer src="'+root+'/network.js"></script>';
 if(listed){
  const shared={'og:title':collection||detail||!ogTitle?d.title:ogTitle,'og:description':ogDesc||desc,'og:site_name':name,'og:type':'website','og:url':canonical,'og:image':useCustom?base+share.slice(root.length):base+'/social.png','og:image:alt':name+' · '+sites[site][2],'og:image:width':'1200','og:image:height':'630'};
  if(useCustom){delete shared['og:image:width'];delete shared['og:image:height'];delete shared['og:image:alt']}
  tags+='<link rel="canonical" href="'+esc(canonical)+'">'+Object.entries(shared).map(([k,v])=>'<meta property="'+k+'" content="'+esc(v)+'">').join('');
  const crumbs=[];
  const item=(label,target)=>crumbs.push({'@type':'ListItem',position:crumbs.length+1,name:label,item:base+target});
  if(path!=='/'&&!hidden.has(root+'/'))item(name,'/');
  if((detail||collection)&&!hidden.has('/store/free'))item('Community resources','/free');
  if(path.startsWith('/services/')&&!hidden.has('/agency/services'))item('Services','/services');
  if(path.startsWith('/products/')&&!hidden.has('/docs/products'))item('Products','/products');
  item(short,path);
  const data=[{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs}];
  if(site==='store'&&['/resources/employment-lb-phone','/resources/devyn-backitems'].includes(path)){
   data.push({'@context':'https://schema.org','@type':'Product',name:short,description:desc,url:canonical});
  }
  tags+='<script type="application/ld+json">'+JSON.stringify(data).replaceAll('<','\\u003c')+'</script>';
 }
 return '<!DOCTYPE html>'+d.documentElement.outerHTML.split('</head>')[0]+tags+html.slice(end);
}
// Classic replaces the original hero and band. Carry forward only authorized
// record overrides from the rendered source before the per-page layer runs.
export function classicEdits(html,before,rows,builtins){
 let doc,original;
 for(const [id,from,to] of [['block-0','.night','.classic-copy'],['block-1','.band','.classic-band']]){
  const r=rows.find(x=>x.id===id),base=builtins.get('store/'+id);
  if(!base||!r||r.v===1||r.data.replace)continue;
  const changed=r.data.title!==base.data.title;
  if(!changed&&(!r.data.body&&!r.data.summary&&!r.data.image&&!r.data.url||id==='block-1'))continue;
  original??=parseHTML(before).document;
  const section=original.querySelector(from);if(!section)continue;
  doc??=parseHTML(html).document;
  const target=doc.querySelector(to);if(!target)continue;
  const heading=target.querySelector('h1,h2');
  if(changed&&heading)heading.textContent=r.data.title;
  if(id==='block-0'){
   const extra=section.querySelector(':scope > .managed');
   if(extra)target.append(extra.cloneNode(true));
  }
 }
 return doc?doc.toString():html;
}
export function missing(site){
 const [,name,topic,,,accent]=sites[site];
 const svg='<svg width="172" height="84" viewBox="0 0 172 84" aria-hidden="true">'+[0,36,72].map(x=>'<path d="M'+(x+16)+' 65l28-46h38L'+(x+54)+' 65Z" stroke="'+accent+'" fill="none" stroke-width="5"/>').join('')+'</svg>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page unavailable · '+name+'</title><link rel="stylesheet" href="/'+site+'/integration.css"></head><body class="notfound '+site+'"><main>'+svg+'<p>'+name+' &nbsp; / &nbsp; 404</p><h1>Page unavailable</h1><p>Check the address or return to '+topic.toLowerCase()+'.</p><a href="/'+site+'/">Back to '+name+' →</a></main></body></html>';
}
// Owner session is required by the admin router before this allowlist runs.
export function evidence(path){
 const key=path.slice('/acceptance'.length)||'/index.html';
 if(key==='/ecosystem-desktop.mp4'||key==='/ecosystem-mobile.mp4'){
  const clip='.wrangler/km02h'+key;
  if(existsSync(clip))return [readFileSync(clip),'video/mp4'];
  return;
 }
 const files={'/index.html':'text/html; charset=utf-8','/index.js':'text/javascript','/index.css':'text/css','/report.json':'application/json','/tebex.csv':'text/csv'};
 const image=/^\/(desktop|mobile)\/\d{3}\.webp$/.test(key);
 if(!Object.hasOwn(files,key)&&!image)return;
 const file='.wrangler/km02h/review'+key;
 if(existsSync(file))return [readFileSync(file),image?'image/webp':files[key]];
}
