import catalogue from '../../storefront-local/worker';
import { listings, sections, type Draft } from '../../storefront-local/catalogue';
import { routeFor } from '../providers';
import { freeResources, type FreeResource } from '../../storefront-local/free';
import { resources } from '../../worker/src/domain/resources';
import { article, buttons, icon, link, switcher, section, url, type Pages, type Icon } from '../ui';
import { site, type Bindings } from '../site';
import { escapeHtml as esc } from '../../worker/src/domain/sanitize';

// Only the in-memory loopback harness defines this constant.
declare const __N3X_DRAFTS__: (Draft & {assigned:'tebex'})[];
const review = typeof __N3X_DRAFTS__ !== 'undefined';
const visible = review ? __N3X_DRAFTS__ : listings;
const games = [
  {key:'fivem',name:'FiveM',active:true},
  {key:'redm',name:'RedM',active:true},
  {key:'gta-v',name:'GTA V',active:false},
  {key:'minecraft',name:'Minecraft',active:false},
];
const tabs='<nav class="tabs" aria-label="Games">'+games.filter(g=>g.active).map(g=>link('/games/'+g.key,g.name)).join('')+'</nav>';
const extras=freeResources.map(r=>'/resources/'+r.slug);
const glyphs:Icon[]=['code','box','vehicle','map','shirt','server','gift'];
const photo=(slug:string)=>slug==='free-assets'?'employment.webp':(slug==='props'?'default':slug)+'-640.jpg';
const categories=(prefix:string)=>'<nav class="chips" aria-label="Categories">'+sections.map(([key,title],i)=>
  '<a href="'+prefix+key+'">'+(prefix==='/c/'?'<img loading="lazy" alt="" width="320" height="180" src="/'+photo(key)+'">':'')+icon(glyphs[i]!)+'<span>'+esc(title)+'</span></a>').join('')+'</nav>';
const status=review?'Private review · Seller information unverified. Purchases disabled.':'Purchases are closed. Free resources link to GitHub.';
const cover=(r:FreeResource)=>r.slug==='employment-lb-phone'?'employment':'backitems';
function resourceCard(r:FreeResource,filterable=false){
  if(routeFor(r.slug).provider!=='free') throw Error('Missing resource classification');
  const terms=[r.title,r.description,r.slug,r.compatibility,r.repository,r.licence,r.credit,r.requirements];
  const index=filterable?' data-terms="'+esc(terms.join(' '))+'" data-framework="'+esc(r.compatibility)+'"':'';
  return `<article class="resource"${index}><a href="/resources/${esc(r.slug)}"><div class="cover">
    <img loading="lazy" src="/${cover(r)}.webp" alt="" width="960" height="540">
    <b>${r.release?'LB Phone · OneSync':'qb-core · qb-spawn'}<br>View resource ↗</b><span>FiveM / ${r.upstream?'Community fork':'Script'}</span></div>
    <div class="card-body"><div><h2>${esc(r.title)}</h2><strong>Free</strong></div>
    <p>${esc(r.description)}</p><div><small>${esc(r.compatibility)} · ${esc(r.licence)}</small>${icon('arrow')}</div></div></a></article>`;
}
function feature(r:FreeResource){
  return `<div class="feature" data-panel hidden>
    <img class="boulevard" loading="lazy" src="/${cover(r)}.webp" alt="" width="960" height="540">
    <div class="wrap"><span class="overline">FiveM · Free · Cover illustration</span>
    <h2>${r.release?'Employment<br><em>for LB Phone</em>':'Devyn<br><em>Backitems</em>'}</h2>
    <p>${esc(r.compatibility)} · ${esc(r.licence)}<br>${esc(r.description.split('.')[0]!)}.</p>
    ${buttons(link('/resources/'+r.slug,'View resource →','button'),link(url('docs','/products/'+r.slug),'Product guide ↗','outline'))}</div></div>`;
}
// Preview files stay with their credited source. Do not embed upstream media.
function originals(r:FreeResource) {
  const repo='https://github.com/Mr-Dx-DEV/'+r.repository;
  const frames=[
    ['Dashboard','dashboard.png'],['Job details','job-sheet.png'],
    ['Earnings','earnings.png'],['Pay history','history.png']
  ] as const;
  const items=r.release?frames.map(([name,file])=>
    link(repo+'/blob/'+r.release+'/docs/images/'+file,name+' ↗')).join(''):
    link(repo+'/tree/'+r.revision+'#readme','View images in the README ↗');
  return '<div class="originals"><b>'+icon(r.release?'phone':'box')+'Project screenshots</b><div>'+items+'</div></div>';
}
function gallery(r:FreeResource){
  const image='<img src="/'+cover(r)+'.webp" alt="'+(r.release?'Illustrated phone overlooking a city':'Illustrated character with equipment at sunset')+'" width="960" height="540">';
  const requirements=r.release?['LB Phone','ox_lib','oxmysql','OneSync']:['qb-core','qb-spawn'];
  return `<div class="media" data-switch="0">
    <div aria-live="polite"><figure data-panel>${image}<figcaption>Cover illustration</figcaption></figure>
    <figure data-panel>${originals(r)}<figcaption>Opens on GitHub · ${esc(r.credit)} · ${esc(r.release??r.revision.slice(0,7))}</figcaption></figure>
    <figure data-panel><div class="dependency">${icon(r.release?'phone':'box')}
    <b>${esc(r.compatibility)}</b><div>${requirements.map(label=>'<code>'+label+'</code>').join('')}</div>
    </div><figcaption>Required components · See guide for version notes</figcaption></figure></div>
    ${switcher('Resource preview',['Artwork','Screenshots','Dependencies'])}
    <button class="expand" aria-haspopup="dialog" hidden>Enlarge ↗</button>
    <dialog class="viewer" aria-label="Cover illustration"><button type="button" class="close" aria-label="Close viewer">×</button>${image}<p>Cover illustration · ${esc(r.title)}</p></dialog></div>`;
}
const home=article('Game resources','FiveM and RedM resources by N3X.',
  `<section class="night" data-switch="0" aria-label="FiveM highlights">
    <h1>FiveM resources</h1><div class="reel" aria-live="polite"><div class="feature" data-panel>
    <img class="boulevard" src="/n3x.webp" width="1942" height="809" fetchpriority="high" alt="">
    <div class="wrap"><span class="overline">N3X · Server collection</span>
    <h2>FiveM<br><em>resources.</em></h2>
    <p>Build your world with scripts and tools for your server. Check compatibility before you install.</p>
    ${buttons(link('/store','Browse catalogue →','button'),link('/c/free-assets','Free resources','outline'))}
    </div></div>${freeResources.map(feature).join('')}</div>
    <div class="wrap cuts">${switcher('Featured collection',['FiveM','Employment','Backitems'])}</div></section>
    <div class="wrap category-strip">${categories('/c/')}</div>`+
  section('Free resources','<div class="results">'+freeResources.map(r=>resourceCard(r)).join('')+'</div>',link('/c/free-assets','All free resources ↗'))+
  '<div class="wrap games">'+tabs+'<p class="terminal">'+esc(status)+'</p></div>');
const desert=`<svg class="mesa" viewBox="0 0 1100 350" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
  <defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#611c2a"/><stop offset=".65" stop-color="#fa7531"/><stop offset="1" stop-color="#fdbe63"/></linearGradient></defs>
  <path fill="url(#dusk)" d="M0 0h1100v350H0z"/><circle cx="786" cy="164" r="104" fill="#ffd487"/>
  <path fill="#ffc887" opacity=".48" d="M403 107h230l-70 6h204l-164 7zM864 83h175l-42 5h-82zm-121 97h344l-233 9z"/>
  <path fill="#c35533" d="M0 161l465 36 127-51 19-41 10-4 4-22h51l8 51 14 11 6 21 26 19 88 29 100-14 182-42v196H0z"/>
  <path fill="#762331" d="M0 205l375-25 105-68 8-49 19-3 4-26 63 1 11 88 17 19 6 25 65 37 80 23 130-17 50-43 13-71 27-4 8 63 24 20 95 3v172H0z"/>
  <path fill="#3a1524" d="M0 203l447 23 141-11 104 35 82-10 50-18 112-3 113-71 18-82 33-28v312H0z"/>
  <path fill="#130f18" d="M0 170l364 10 180 73 157 28 108 4 136-34 155-23v122H0z"/>
  <path stroke="#130f18" fill="none" stroke-width="8" stroke-linecap="round" d="M879 279v-90m-1 55q-22 0-22-16v-21m25 19q18-1 18-14v-12m112 68V150m1 58q26 0 26-20v-19m-28 56q-19 0-19-16v-18"/>
  </svg>`;
const pages:Pages={};
for(const game of games.filter(g=>g.active && g.key!=='fivem')){
  const prefix='/games/'+game.key;
  const empty='No approved resources for '+game.name+' are available.';
  pages[prefix]=article(game.name+' resources',empty,desert+tabs+categories(prefix+'/'));
  for(const [key,title] of sections) pages[prefix+'/'+key]=article(game.name+' · '+title,empty,desert+tabs+categories(prefix+'/')+buttons(link(prefix,'All '+game.name+' categories'),link('/store','Explore FiveM →')));
}
const aliases=new Map([
  ['/server-packs','/c/server-packs'],['/server-packs.html','/c/server-packs'],
  ['/services',url('agency','/services/games')],['/services.html',url('agency','/services/games')],
  ...['/support','/contact','/contact.html'].map((p):[string,string]=>[p,url('support')]),
  ...['/refunds','/refund','/refund-policy'].map((p):[string,string]=>[p,url('support','/refunds')]),
  ['/docs',url('docs')],['/docs/product-details',url('docs','/compatibility')],
]);
const paths=['/store','/games/fivem',...sections.map(([k])=>'/c/'+k),...extras,
  ...listings.map(p=>'/products/'+p.slug),...resources.slice(0,3).flatMap(g=>[g.path,g.path+'/'+g.slug])];
const legacy=['/shop','/shop.html','/category','/category.html','/product','/product.html','/documentation','/documentation.html',
  '/server-packs','/server-packs.html','/free-resources','/free-assets.html','/welcome','/welcome.html','/pricing','/pricing.html','/sitemap.php'];

// The original Hono router owns validation, search, licence credits, prices and
// the exact reviewed Tebex link. Reuse its bounded, escaped main fragment only.
async function render(req:Request,env:Bindings) {
  const u=new URL(req.url);
  const path=u.pathname;
  const target=aliases.get(path);
  if(target) return new Response(null,{status:301,headers:{Location:target}});
  const product=visible.find(p=>path==='/products/'+p.slug);
  if(!paths.includes(path)&&!legacy.includes(path)&&!product) return null;
  if(path==='/games/fivem') u.pathname='/store';
  const response=await catalogue.request(u.href,{},env);
  if(response.status===301){
    const dest=response.headers.get('location')!;
    if(dest.startsWith('/products/')&&!visible.some(p=>dest==='/products/'+p.slug)) return null;
    const to=aliases.get(dest)??dest;
    return new Response(null,{status:301,headers:{Location:to}});
  }
  if(response.status===400) return new Response('Invalid filters',{status:400});
  if(!response.ok) return null;
  const html=await response.text();
  let fragment=html.match(/<main id="main">([\s\S]*?)<\/main>/)?.[1];
  if(!fragment) throw Error('Catalogue layout changed');
  const resource=freeResources.find(r=>path==='/resources/'+r.slug);
  const category=sections.find(([key])=>path==='/c/'+key);
  const heading=fragment.match(/<h1>([^<]+)<\/h1>/)?.[1];
  const title=product?.title??resource?.title??category?.[1]??(path==='/games/fivem'?'FiveM':heading??'Catalogue');
  if(resource) {
    if(routeFor(resource.slug).provider!=='free') return null;
    const others=freeResources.filter(r=>r.slug!==resource.slug);
    const copy=fragment.slice(fragment.indexOf('</h1>')+5,fragment.lastIndexOf('</section>'));
    const split=copy.indexOf('<h2>Requirements</h2>');
    if(split<0) throw Error('Review resource layout');
    const body=`<div class="atmosphere"><img src="/${cover(resource)}.webp" alt="" width="960" height="540"></div><div class="wrap detail"><div class="crumb">${link('/store','Catalogue')} / FiveM / Free resources</div>
      <div class="product-head">${gallery(resource)}
      <div><span class="overline">FiveM · ${esc(resource.licence)}</span><h1>${esc(resource.title)}</h1>
      <div class="facts"><div><small>Framework</small><b>${esc(resource.compatibility)}</b></div>
      <div><small>Price</small><strong>Free</strong></div></div>
      <p class="access">Source on GitHub · No checkout required</p>
      ${buttons(link(url('docs','/products/'+resource.slug),'Product guide ↗','button'),link(url('support','/products'),'Product support ↗'))}
      </div></div><section class="spec"><div><h2>Resource details</h2>${copy.slice(0,split)}</div><div>${copy.slice(split)}</div></section>
      <section class="feedback-note">${icon('message')}<div><h2>Product reviews</h2>
      <p>No published reviews yet. Review submissions are closed.</p></div>${link(url('support','/products'),'Get product help ↗')}</section></div>`;
    return article(resource.title,resource.description,body+
      section('More for FiveM','<div class="results related">'+others.map(r=>resourceCard(r)).join('')+'</div>',link('/c/free-assets','All free resources →')));
  }
  // Never pass through a legacy checkout action without a matching release.
  if(product && 'url' in product && routeFor(product.slug).href!==product.url) return null;
  if(product && 'assigned' in product && product.assigned==='tebex'){
    fragment=fragment.replace('<p class="review">','<p class="review">Tebex · ');
  }
  const related=product?
    buttons(link(url('docs','/compatibility'),'Compatibility guide ↗','button'),link(url('support','/products'),'Product support ↗')):'';
  const filters=path==='/store'||path==='/games/fivem'||category;
  if(filters) {
    const art=category?photo(category[0]):'n3x.webp';
    fragment=fragment.replace('<h1>', '<div class="horizon"><img alt="" width="960" height="540" src="/'+art+'"><h1>').replace('</h1>','</h1></div>');
    fragment=fragment.replace('<p>No matching resources. Try another framework or clear the filters.</p>',
      '<div class="no-results">'+icon('search')+'<h2>No matching resources</h2><p>Try another framework or clear the filters.</p>'+link('/store','See all resources →')+'</div>');
    // Replace the original matched rows only, retaining the router's validated filters.
    fragment=fragment.replace(/<article\b[^>]*>[\s\S]*?<\/article>/g,row=>{
      const r=freeResources.find(r=>row.includes('href="/resources/'+r.slug+'"'));
      if(r) return resourceCard(r,!review&&!u.search&&!category&&visible.length===0);
      const draft=visible.find(p=>row.includes('href="/products/'+p.slug+'"'));
      if(!draft) throw Error('Unknown catalogue item');
      return row.replace('<article>','<article class="paid"><a class="placeholder" href="/products/'+esc(draft.slug)+'"><span>FiveM / Tebex</span>'+icon('code')+'<small>Artwork pending</small></a>');
    });
  }
  if(!filters && !product){
    const art=path.startsWith('/tools')?'server-packs-640.jpg':path.startsWith('/tutorials')?'scripts-640.jpg':'hero-city.jpg';
    fragment='<div class="journal"><img class="guide-art" src="/'+art+'" alt="" width="640" height="380">'+fragment+
      buttons(link('/store','Browse catalogue →','button'),link(url('docs','/compatibility'),'Check compatibility ↗'))+'</div>';
  }
  return article(title,product?.description??'Explore N3X game resources.',
    '<div class="wrap listing">'+(filters?tabs+categories('/c/'):'')+(review?'<p class="availability">'+esc(status)+'</p>':'')+
    fragment.replaceAll('href="/server-packs"','href="/c/server-packs"')+related+'</div>');
}
export default site('store',home,pages,{paths,render});
