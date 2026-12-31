import {z} from 'zod';
import {escapeHtml as esc} from '../../worker/src/domain/sanitize';
import {games} from '../../kwelq-visual/categories.mjs';
import {terrain} from '../../kwelq-visual/terrain.mjs';
import {article,icon,link,url,type Icon} from '../ui';
import {records,type RecordView} from './records';

export const entries=Object.entries(games) as [string,[string,string[]]][];
export const sectionNames=new Map([
  ['scripts','Scripts'],['props','Props'],['vehicles','Vehicles'],['mlos-maps','Maps'],
  ['clothing','Clothing'],['server-packs','Server packs'],['free-assets','Free items']
]);
export const categoryKey=(label:string)=>[...sectionNames].find(([,name])=>name===label)?.[0]??label.toLowerCase().replaceAll(' ','-');
const kinds=[...new Set(entries.flatMap(([, [,labels]])=>labels))];
const topics=new Map(kinds.map(name=>[categoryKey(name),name] as const));
const icons:Record<string,Icon>={Maps:'map',Scripts:'code',Clothing:'shirt',Outfits:'shirt',Vehicles:'vehicle','Free items':'gift','Server tools':'server',Blueprints:'nodes',Worlds:'cloud'};
const frameworks=new Map([['qbcore','QBCore'],['qbox','QBox'],['esx','ESX'],['standalone','Standalone']]);
const term=z.string().trim().max(100).optional();
export const query=z.strictObject({
  q:term,search:term,category:term,c:term,type:term,slug:term,
  game:z.string().refine(s=>s==='all'||Object.hasOwn(games,s)).optional(),
  kind:z.enum(['all','free','paid']).optional(),
  framework:z.enum(['all','qbcore','qbox','esx','standalone']).optional(),
  sort:z.enum(['directory','relevance','az','za','low','high']).optional(),
  page:z.string().regex(/^[1-9]\d{0,2}$/).optional(),
  min:z.string().regex(/^(?:\d{1,6}(?:\.\d{1,2})?)?$/).optional(),
  max:z.string().regex(/^(?:\d{1,6}(?:\.\d{1,2})?)?$/).optional()
});
type Filters=z.infer<typeof query>;
const review=records.length>0;
const normal=(s:string)=>s.toLowerCase().replace(/qb[- ]core/g,'qbcore').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const price=(item:RecordView)=>item.cents===null?'Free':'USD '+(item.cents/100).toFixed(2);
const summary='Explore resource categories. Purchases and downloads are closed.';
const guides=`<nav class="game-help" aria-label="Preparation guides">${link(url('docs','/compatibility'),'Check compatibility ↗')}${link(url('docs','/installation'),'Installation checklist ↗')}${link(url('support','/products'),'Product support ↗')}</nav>`;
const select=(name:string,title:string,options:Map<string,string>,value?:string)=>
  `<label>${title}<select name="${name}">${[...options].map(([key,label])=>`<option value="${esc(key)}"${key===value?' selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
const choices=(title:string,items:Map<string,string>)=>new Map([['all',title],...items] as [string,string][]);
function tools(p:Filters){
  const sorts=new Map([['directory','Directory order'],['relevance','Best match'],['az','Name A–Z'],['za','Name Z–A']]);
  if(review){sorts.set('low','Price low to high');sorts.set('high','Price high to low');}
  const cost=(key:'min'|'max',label:string)=>`<label>${label} USD<input name="${key}" type="number" min="0" max="999999.99" step="0.01" inputmode="decimal" value="${p[key]??''}"></label>`;
  const options=new Map(topics);
  if(review||p.category&&sectionNames.has(p.category))for(const [id,name] of sectionNames)options.set(id,name);
  return `<form class="market-tools" role="search" method="get" action="/store" autocomplete="off">
    <label class="market-query">${icon('search')}<input aria-label="Search catalogue" placeholder="${review?'Search resources':'Search the directory'}" name="q" type="search" maxlength="100" value="${esc(p.q??'')}"><kbd aria-hidden="true">/</kbd></label>
    <button class="market-toggle" type="button" aria-expanded="false" hidden>Filters &amp; sort</button>
    ${select('game','Game',choices('All games',new Map(entries.map(([id,[name]])=>[id,name]))),p.game)}
    ${select('category','Category',choices('All categories',options),p.category)}
    ${select('sort','Sort by',sorts,p.sort)}
    ${review?`<div class="market-extras">
      ${select('kind','Price type',new Map([['all','Free & paid'],['free','Free'],['paid','Paid']]),p.kind)}
      ${select('framework','Framework',choices('All frameworks',frameworks),p.framework)}
      ${cost('min','Min') }${cost('max','Max')}</div>`:''}
    <button type="submit">Search</button>
    <a class="market-clear" href="/store">Reset</a>
  </form>`;
}
const note=(r:RecordView)=>`<dl><div><dt>Source</dt><dd>${esc(r.source)}</dd></div>
  <div><dt>Reported compatibility</dt><dd>${esc(r.compatibility)}</dd></div>
  ${r.licence?`<div><dt>Declared licence</dt><dd>${esc(r.licence)} · ${esc(r.revision??'')}</dd></div>`:''}</dl>`;
const label=(r:RecordView)=>`<div class="market-tags"><span>${r.cents===null?'Free resource':'Paid package'}</span><span>Unavailable</span></div>`;
function artwork(r:RecordView){
  const index=records.indexOf(r);
  return `<div class="market-art tone-${index%5}">${terrain(index%9)}${icon(r.cents===null?'gift':'code')}<span>FiveM / Scripts</span></div>`;
}
function card(r:RecordView,search:string){
  const title=r.title.split(' | ')[0]!;
  const id='view-'+records.indexOf(r);
  const path=r.path+search;
  return `<article class="market-card" data-item="${esc(r.path)}">
    <a href="${esc(path)}">${artwork(r)}<div class="market-copy">${label(r)}
      <h2>${esc(title)}</h2><p>${esc(r.description)}</p>
      <small>${r.cents===null?esc(r.source)+'<br>':''}${esc(r.compatibility)}</small></div></a>
    <div class="market-foot"><strong>${price(r)}</strong>
      <button hidden type="button" aria-haspopup="dialog" aria-controls="${id}" aria-label="Quick view of ${esc(title)}">Quick view</button>
      <a href="${esc(path)}" aria-label="Details for ${esc(title)}">Details ↗</a></div>
    <dialog id="${id}" aria-labelledby="${id}-title">
      <button type="button" class="market-dismiss" aria-label="Close preview">×</button>
      ${label(r)}<h2 id="${id}-title">${esc(r.title)}</h2><p>${esc(r.description)}</p>
      ${note(r)}<p>${price(r)} · Local review only. Purchases and downloads are closed.</p>
      ${link(path,'Full details ↗','market-action')}</dialog></article>`;
}
export function itemPage(r:RecordView,search:string){
  const related=records.filter(other=>other!==r&&other.category===r.category).slice(0,3);
  return article(r.title,summary,`<article class="wrap market market-item">
    ${link('/store'+search,'← Back to catalogue','market-back')}
    <div class="market-head"><div>${artwork(r)}<small>Category illustration · Product media withheld</small></div>
    <div>${label(r)}<h1>${esc(r.title)}</h1><p>${esc(r.description)}</p>
    <strong>${price(r)}</strong><p>Local review only. No purchase, download or delivery is available.</p></div></div>
    <div class="market-facts"><section><h2>Compatibility</h2>${note(r)}</section>
    <section><h2>Before installation</h2>
    <p>${esc(r.requirements??'No verified installation guide is available for this package. Confirm the required versions and dependencies with the author.')}</p>
    <p>Check the licence, back up your configuration and test on a separate server.</p>
    <h3>Review pending</h3><p>${esc(r.notice)}</p></section></div>
    ${guides}</article>
    <section class="wrap market market-related"><h2>Other FiveM scripts</h2><div class="market-grid">${related.map(x=>card(x,search)).join('')}</div></section>`);
}
function groupCard(name:string,group:typeof entries){
  return `<article class="market-topic"><div>${icon(icons[name]??'box')}<h2>${esc(name)}</h2></div>
    <div>${group.map(([id,[game]])=>link('/free/'+id+'#category-'+categoryKey(name),game+' ↗')).join('')}</div></article>`;
}
function pager(p:Filters,count:number,page:number){
  const pages=Math.ceil(count/9);
  if(pages<2)return '';
  return `<nav aria-label="Catalogue pages" class="market-pages">${Array.from({length:pages},(_,i)=>{
    const params=new URLSearchParams({...p,page:String(i+1)});
    return link('/store?'+params,String(i+1),i+1===page?'current':'');
  }).join('')}</nav>`;
}
export function catalogue(raw:Filters,search:string){
  const p={...raw};
  if(p.search&&!p.q)p.q=p.search;
  if(p.c&&!p.category)p.category=p.c;
  delete p.search;delete p.c;
  const {game='all',category='all',framework='all',kind='all',sort='directory'}=p;
  const term=normal(p.q??'');
  const words=term.split(' ');
  const matches=(text:string)=>{
    const value=normal(text);
    return (!p.q||!!term)&&words.every(word=>value.includes(word));
  };
  // Rank title matches only. Ties keep source order, including an empty query.
  const rank=(title:string)=>{
    const value=normal(title);
    return value===term?4:value.startsWith(term)?3:value.includes(term)?2:matches(value)?1:0;
  };
  const compare=(a:string,b:string)=>sort==='relevance'?rank(b)-rank(a):
    sort==='az'?a.localeCompare(b,'en'):sort==='za'?b.localeCompare(a,'en'):0;
  const page=Number(p.page??1),start=(page-1)*9;
  const cents=(amount:string)=>{
    const [whole,fraction='']=amount.split('.');
    return Number(whole)*100+Number(fraction.padEnd(2,'0'));
  };
  const min=cents(p.min||'0'),max=p.max?cents(p.max):Infinity;
  const invalid=min>max?'The minimum price exceeds the maximum.':category!=='all'&&!topics.has(category)&&!sectionNames.has(category)?'Unknown category.':'';
  const products=records.filter(r=>{
    const cost=r.cents??0;
    return (game==='all'||game==='fivem')&&(category==='all'||category===r.category||(category==='free-assets'&&r.cents===null))&&
      (kind==='all'||kind===(r.cents===null?'free':'paid'))&&cost>=min&&cost<=max&&
      (framework==='all'||normal(r.compatibility).includes(framework))&&
      matches([r.title,r.description,r.compatibility,r.requirements,r.source,r.licence,r.path.split('/').pop(),'FiveM',r.category,r.cents===null?'free':'paid'].join(' '));
  }).sort((a,b)=>sort==='low'?(a.cents??0)-(b.cents??0):sort==='high'?(b.cents??0)-(a.cents??0):compare(a.title,b.title));
  const groups=kinds.map(name=>({name,group:entries.filter(([id,[title,labels]])=>
    labels.includes(name)&&(game==='all'||game===id)&&matches(title+' '+name))}))
    .filter(({name,group})=>group.length&&(category==='all'||categoryKey(name)===category))
    .sort((a,b)=>compare(a.name,b.name));
  const count=review?products.length:groups.length;
  const cards=review?products.slice(start,start+9).map(item=>card(item,search)):
    groups.map(({name,group})=>groupCard(name,group));
  const gameName=entries.find(([key])=>key===game)?.[1][0];
  const title=(gameName??(review?'FiveM':'Game'))+' catalogue';
  const result=invalid||(!cards.length?(count?'Page unavailable':review?'No matching records':'No matching categories'):
    count+' '+(review?(count===1?'record':'records'):(count===1?'category':'categories')));
  const priceFilter=kind!=='all'||framework!=='all'||p.min||p.max;
  return article(title,summary,`<section class="wrap market">
    <div class="market-intro"><div><span class="n3-kicker">N3X / ${review?'Local review':'Directory'}</span>
    <h1>${title}</h1></div><p>${review?'Local records only. Rights and compatibility need review. Purchases and downloads are closed.':'Explore categories by game. No products are published. Purchases and downloads are closed.'}</p></div>
    ${tools(p)}
    <div class="market-count"><div role="status"><h2>${esc(result)}</h2></div>
    ${gameName?link('/free/'+game,gameName+' categories ↗'):link('/#games','Browse games ↗')}</div>
    ${!review&&priceFilter?'<p class="market-hint">No published products match these filters. Browse the category directory below.</p>':''}
    ${cards.length&&!invalid?`<div class="market-grid">${cards.join('')}</div>`:
      `<div class="market-empty">${icon('search')}<p>Try a shorter search or change the filters.</p>${link('/store','Clear all filters','market-action')}</div>`}
    ${review&&!invalid?pager(p,count,page):''}
    ${guides}</section>`);
}
