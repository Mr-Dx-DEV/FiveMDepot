import {catalogue,categoryKey,entries,itemPage,query,sectionNames} from './catalogue';
import {records} from './records';
import { terrain } from '../../kwelq-visual/terrain.mjs';
import { escapeHtml as esc } from '../../worker/src/domain/sanitize';
import { site } from '../site';
import { article, layout, link, url, type Article } from '../ui';
import { anchors, closing, reviews } from '../sections';


// Static example only. Highlight known tokens after escaping every segment.
const sample=`-- Format a category label
local game = "FiveM"
local tags = {
  "Maps",
  "Scripts",
  "Vehicles"
}

local function label(tag)
  return game .. " / " .. tag
end

-- Build a list in memory
local names = {}
for i, tag in ipairs(tags) do
  names[i] = label(tag)
end

-- Print the labels
for _, name in ipairs(names) do
  print(name)
end`;
const tokens=/(--.*|"[^"]*"|\b(?:local|function|return|end|for|in|do|ipairs|label|print)\b)/g;
const example=sample.split('\n').map((line,i)=>{
  const text=line.split(tokens).map((part,j)=>{
    if(j%2===0)return esc(part);
    const tag=part.startsWith('--')?'span':part.startsWith('"')?'i':/^(label|print|ipairs)$/.test(part)?'em':'b';
    return '<'+tag+(tag==='span'?' class="comment"':'')+'>'+esc(part)+'</'+tag+'>';
  }).join('');
  return '<span class="lua-line"><small aria-hidden="true">'+String(i+1).padStart(2,'0')+'</small>'+text+'</span>';
}).join('');
// Every slide is a real directory destination. No association with gameplay media.
const slides=entries.map(([id,[name,labels]],i)=>`<div class="game-frame" data-key="${esc(id)}"${i?' hidden':''}>
  <span class="frame-label">${labels.length} categories</span>
  <h2>${esc(name)}</h2>
  <p>${labels.map(label=>'<span>'+esc(label)+'</span>').join(' · ')}</p>
  <a href="/free/${esc(id)}" aria-label="View ${esc(name)} categories">View categories <span aria-hidden="true">↗</span></a>
</div>`).join('');
const hero=`<section class="classic-hero game-hero" aria-label="N3X game resources"><div class="wrap classic-grid">
 <div class="classic-copy">
 <span class="depot-label"><i aria-hidden="true"></i>N3X &#160; / &#160; Catalogue preview</span>
 <h1>Game assets.<br><strong>Server tools.</strong></h1>
 <p>Explore categories across ${entries.length} games. No products are listed and purchases are closed.</p>
 <div class="kq-actions">
    <a class="classic-cta" href="#games">Browse games <span aria-hidden="true">↓</span></a>
    <a href="#questions">How it works ↘</a></div>
 </div>
 <div aria-label="Game categories and Lua example" role="region" class="classic-display game-stage">
   <div class="switchbar" hidden>
     <div class="modes" role="group" aria-label="Showcase view">
       <button type="button" aria-pressed="true" data-view="showcase">Games</button>
       <button type="button" aria-pressed="false" data-view="code"><span aria-hidden="true">&gt;_</span>Code</button>
     </div>
     <div class="motion-actions"><span class="kq-still" hidden>Manual · Reduced motion</span><button class="hold" type="button" hidden>Pause</button></div>
   </div>
   <div class="artbox">
     <div class="classic-shot" role="group" aria-label="Game directory" aria-roledescription="carousel">
       <canvas class="game-field" aria-hidden="true" width="1080" height="640"></canvas>${slides}
     </div>
     <div class="inert-code" hidden>
       <div class="term-title"><i></i><i></i><i></i>example.lua <span>Example only</span></div>
       <pre aria-label="Lua example. Focus to pause and scroll manually." role="region" tabindex="0"><code>${example}</code></pre>
     </div>
   </div>
   <div class="caption-bar" hidden>
     <span class="art-caption"></span>
     <div class="n3-ticks" aria-hidden="true">${entries.map(()=>'<i></i>').join('')}</div>
     <div class="kq-steppers"><button type="button" aria-label="Previous game">←</button>
       <span></span><button type="button" aria-label="Next game">→</button></div>
   </div>
 </div></div></section>`;
const directory=`<section id="games" tabindex="-1" class="wrap n3xdir-entry"><div><span class="n3-kicker">Game directory</span><h2>Browse by game</h2></div>
    <label class="n3-filter" hidden><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input aria-label="Filter games by game or category" type="search" placeholder="Find a game or category" maxlength="50" autocomplete="off"></label>
    <div class="directory-feedback"><p role="status" class="n3-status">Category preview · 0 products</p>
    <button type="button" hidden data-clear-filter>Clear filter</button>
    <a class="market-jump" href="/store">Explore catalogue ↗</a></div>
    <nav class="n3xdir-tabs" aria-label="Games">`+
  entries.map(([id,[name,labels]],i)=>`<a href="/free/${id}" data-game="${id}" data-keywords="${esc(labels.join(' ').toLowerCase())}">
    ${terrain(i)}<small>${labels.length} categories</small><strong>${esc(name)}</strong><span aria-hidden="true">↗</span></a>`).join('')+'</nav></section>';
const help=anchors(`<section class="wrap kq-checklist"><div class="n3-intro"><span class="n3-kicker">Server checklist</span><h2>Before you install</h2></div>
    <div><h3>Check compatibility</h3><p>Compare the game version, framework and dependencies with your server setup.</p><a href="/docs/compatibility">Compatibility guide ↗</a></div>
    <div><h3>Read the licence</h3><p>Check permissions for modification, redistribution and commercial use, even for free items.</p></div>
    <div><h3>Test in isolation</h3><p>Back up your configuration and test in a private environment before changing a live server.</p><a href="/docs/installation">Installation checklist ↗</a></div>
  </section>
<div class="wrap after-collection">
    <section class="classic-faq" id="questions" tabindex="-1"><div><span class="n3-kicker">Support</span><h2>Store FAQ</h2></div><div>
      <details><summary>Can I buy or download an asset?</summary>
        <p>No. All categories are empty. Checkout and downloads are closed, including free items.</p></details>
      <details><summary>What do the game names mean?</summary>
        <p>They help you navigate the proposed categories. They don’t indicate an affiliation, approval or permission to distribute content.</p></details>
      <details><summary>Where can I ask about an existing order?</summary>
        <p>See the <a href="/support/orders">order support guide</a>. Keep payment and account details private.</p></details>
      <a href="/support/">Visit support ↗</a>
    </div></section>${reviews({site:'store',subjects:Object.fromEntries(records.filter(r=>r.path.startsWith('/products/')).map(r=>[r.path,r.title]))})}</div>`);
const summary='Preview game asset categories. No listings, downloads or purchases.';
const home=article('Game assets and server tools',summary,hero+directory+help+closing('store'));
const routes=new Map<string,Article>();
const categories=[...sectionNames.keys()];
const categoryAdvice:Record<string,string>={
  Maps:'Check map boundaries and dependencies against your existing world.',
  Scripts:'Compare the required framework and server build with your setup.',
  Vehicles:'Check model dependencies and handling settings before importing vehicles.',
  'Free items':'Check the original licence and attribution even for free downloads.',
  'Server tools':'Check the supported runtime, permissions and backup procedure.',
  Worlds:'Keep a backup and check the save format and game version.',
};
for(const [i,[id,[name,labels]]] of entries.entries()){
  function gamePage(section?:string){
    const selected=section&&sectionNames.get(section);
    const list=selected&&!labels.includes(selected)?[selected,...labels]:labels;
    const options=list.map(label=>{
      const key=categoryKey(label);
      const count=id==='fivem'?records.filter(r=>r.category===key||(key==='free-assets'&&r.cents===null)).length:0;
      return `<details id="category-${key}" name="game-category"${label===selected?' open':''}><summary><strong>${esc(label)}</strong><span>${count?count+' held':'0 items'}</span></summary>
        <p>${esc(name)} · ${esc(label)} — ${count?'Local review only.':'No listings.'} Downloads and purchases are unavailable.</p>
        <small class="category-tip">${esc(categoryAdvice[label]??'Check compatibility and the author’s usage terms before installing.')}</small>
        ${count?link('/c/'+key,'View records ↗','market-jump'):''}</details>`;
    }).join('');
    return article(name+' categories',summary,`<section class="wrap kq-categories"><a href="/#games">← All games</a>
    <div class="category-cover" data-game="${id}"><div><span class="n3-kicker">N3X / Game directory</span>
    <h1>${esc(name)} categories</h1><p>Category preview only. No products are published and purchases are closed.</p></div>${terrain(i)}</div>
    <div class="kq-options">${options}</div>
    <nav class="game-help" aria-label="Server and order help">${link('/store','Catalogue ↗')}${link(url('docs','/compatibility'),'Check compatibility ↗')}${link(url('docs','/installation'),'Installation checklist ↗')}${link(url('support','/products'),'Product support ↗')}${link(url('support','/orders'),'Existing orders ↗')}</nav></section>`);
  }
  const page=gamePage();
  routes.set('/free/'+id,page);
  routes.set('/games/'+id,page);
  if(id==='redm') for(const key of categories) routes.set('/games/redm/'+key,gamePage(key));
  if(id==='fivem') for(const key of categories) routes.set('/c/'+key,gamePage(key));
}
const aliases=new Map([
  ['/server-packs','/c/server-packs'],['/server-packs.html','/c/server-packs'],
  ['/services',url('agency','/services/games')],['/services.html',url('agency','/services/games')],
  ...['/support','/contact','/contact.html'].map((p):[string,string]=>[p,url('support')]),
  ...['/refunds','/refund','/refund-policy'].map((p):[string,string]=>[p,url('support','/refunds')]),
  ['/docs',url('docs')],['/docs/product-details',url('docs','/compatibility')],
]);
// Legacy item aliases stay unavailable. Keep known category and help routes.
const redirects=new Map(aliases);
for(const path of ['/pricing','/pricing.html','/welcome','/welcome.html'])redirects.set(path,'/store');
for(const path of ['/free-resources','/free-assets.html'])redirects.set(path,'/c/free-assets');
redirects.set('/sitemap.php','/sitemap.xml');
const legacyCategories=new Map([['script','scripts'],['prop','props'],['vehicle','vehicles'],['maps','mlos-maps'],['mlo','mlos-maps']]);
const guides=new Map([['blog','catalogue-preview'],['tutorials','filter-products'],['tools','compare-packs'],['docs','product-details']]);
for(const [prefix,slug] of guides){
  redirects.set('/'+prefix,url('docs'));
  redirects.set('/'+prefix+'/'+slug,url('docs','/compatibility'));
}
const redirect=(location:string)=>new Response(null,{status:301,headers:{Location:location}});
function unavailable(status:400|404){
  const title=status===400?'Check your filters':'Item unavailable';
  const text=status===400?'Choose a listed filter and use up to 100 characters for search.':'There is no published listing at this address. Purchases and downloads are closed.';
  const page=article(title,text,'<section class="wrap market"><h1>'+title+'</h1><p>'+text+'</p>'+link('/store','Browse catalogue ↗','market-action')+'</section>');
  return new Response(layout('store','/404',page),{status,headers:{'Content-Type':'text/html; charset=UTF-8'}});
}
export default site('store',home,{},{
  paths:['/store',...routes.keys()],
  async render(req){
    const u=new URL(req.url);
    const location=redirects.get(u.pathname);
    if(location)return redirect(location);
    const parsed=query.safeParse(Object.fromEntries(u.searchParams));
    if(/^\/product(?:\.html)?$/.test(u.pathname))return unavailable(404);
    if(!parsed.success)return unavailable(400);
    const p=parsed.data;
    if(/^\/(?:shop|category)(?:\.html)?$/.test(u.pathname)){
      const key=(p.c||p.category||'all').toLowerCase();
      const slug=legacyCategories.get(key)??key;
      const target=slug==='all'?'/store':categories.includes(slug)?'/c/'+slug:null;
      if(!target)return null;
      const params=new URLSearchParams(p);
      params.delete('c');params.delete('category');
      if(p.search&&!p.q)params.set('q',p.search);
      params.delete('search');
      return redirect(target+(params.size?'?'+params:''));
    }
    if(/^\/documentation(?:\.html)?$/.test(u.pathname)){
      const guide=guides.get(({doc:'docs',blog:'blog',tutorial:'tutorials',tool:'tools'} as Record<string,string>)[p.type||'doc']??'');
      return guide&&(!p.slug||p.slug===guide)?redirect(url('docs',p.slug?'/compatibility':'/')):null;
    }
    const item=records.find(row=>row.path===u.pathname);
    if(item)return itemPage(item,u.search);
    if(/^\/(?:products|resources)\//.test(u.pathname))return unavailable(404);
    if(u.pathname==='/store')return catalogue(p,u.search);
    if(!routes.has(u.pathname))return null;
    const category=u.pathname.startsWith('/c/')?u.pathname.slice(3):undefined;
    if(category&&(records.length||u.search)){
      const params=new URLSearchParams(u.search);
      params.set('category',category);
      return catalogue({...p,category},'?'+params);
    }
    if(u.search&&/^\/(?:games|free)\//.test(u.pathname)){
      const [, ,game,section]=u.pathname.split('/');
      const params=new URLSearchParams(u.search);
      params.set('game',game!);
      if(section)params.set('category',section);
      return catalogue({...p,game,...(section?{category:section}:{})},'?'+params);
    }
    return routes.get(u.pathname)!;
  }
});
