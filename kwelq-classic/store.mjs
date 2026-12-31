import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {collections,resources,reserved} from './model.mjs';
import {esc} from '../kwelq-admin/render.mjs';
import {active} from '../kwelq-admin/schema.mjs';
const read=f=>readFileSync(f,'utf8');
const field=read('kwelq-studio/field.js').split('export function particles()')[0].replace('secondary ? .5:.65','secondary ? .5:.88').replace("host.querySelector('.cuts')","host.querySelector('.motion-actions')");
const result=await build({stdin:{contents:field+'\n'+read('kwelq-classic/display.js')},bundle:true,platform:'browser',minify:true,write:false});
export const classicAssets={js:result.outputFiles[0].text,css:read('kwelq-classic/classic.css')};
export function discoverable(path,rows,hidden){
 if(path.startsWith('/games/'))return collections(rows,hidden).some(c=>path==='/games/'+c.game);
 if(path.startsWith('/c/'))return ['/c/scripts','/c/free-assets'].includes(path)&&collections(rows,hidden).length>0;
 return true;
}
export function guardGames(rows,hidden,path){
 if(path===reserved||path.startsWith(reserved+'/'))return true;
 if(rows.some(x=>x.id==='game-fivem'&&active(x)))return false;
 for(const r of resources)hidden.add('/store/resources/'+r.slug);
 return path==='/games/fivem'||/^\/(?:employment|backitems)\.webp$/.test(path);
}
const artwork=[
 ['n3x','FiveM','Sunset over the city, with a sports car in the foreground'],
 ['employment','Employment for LB Phone','Illustrated city scene for Employment for LB Phone'],
 ['backitems','Devyn Backitems','Illustrated cover for Devyn Backitems']
];
const geometry=`<svg class="horizon-line" viewBox="0 0 1500 510" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 128Q390 -2 821 147T1550 234"/><path d="M-20 476Q270 486 942 311T1560 110"/></svg>`;
const lua=`<span class="comment">-- Lua example</span>
<b>local</b> game = <i>"FiveM"</i>
<b>local</b> tags = { <i>"Lua"</i>, <i>"UI"</i> }

<b>local function</b> <em>label</em>(tag)
  <b>return</b> game .. <i>" / "</i> .. tag
<b>end</b>

<b>local</b> title = <em>label</em>(tags[1])`;
function hero(items){
 const art=artwork.filter(([name],i)=>!i||items.some(x=>x.slug.startsWith(name)||x.slug.endsWith(name)));
 return `<section class="classic-hero" aria-label="N3X game resources">${geometry}<div class="wrap classic-grid">
 <div class="classic-copy">
 <span class="depot-label"><i></i>N3X <span>//</span> Game resources</span>
 <h1>Build your next <br><strong>game</strong> server.<svg viewBox="0 0 360 19" aria-hidden="true"><path d="M3 16Q135 -5 358 10Q147 3 3 16" /></svg></h1>
 <p>Discover free FiveM scripts, check framework compatibility and follow the installation guides.</p>
 <a class="classic-cta" href="/store/store">Browse resources <span aria-hidden="true">→</span></a>
 </div>
 <div class="classic-display">
 <div class="switchbar"><div class="modes" role="group" aria-label="Artwork view">
 <button type="button" aria-pressed="true" data-view="showcase"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="m2 14 5-5 4 4 2-2 5 4"/><circle cx="13" cy="7.5" r="1"/></svg>Showcase</button>
 <button type="button" aria-pressed="false" data-view="code"><span aria-hidden="true">&gt;_</span>Code</button></div>
 <div class="motion-actions"><button type="button" class="hold" aria-label="Pause motion" aria-pressed="false">Ⅱ</button></div></div>
 <div class="artbox">
 <div class="classic-shot">${art.map(([name,,alt],i)=>`<img ${i?'hidden loading="lazy"':'fetchpriority="high"'} src="/store/${name}.webp" alt="${alt}" width="960" height="540">`).join('')}</div>
 <div class="inert-code" hidden><div class="term-title"><i></i><i></i><i></i> example.lua <span>Example only</span></div><pre><code>${lua.split('\n').map((s,i)=>`<span class="lua-line"><small aria-hidden="true">${String(i+1).padStart(2,'0')}</small>${s}</span>`).join('')}</code></pre></div>
 </div>
 <div class="caption-bar"><span aria-live="polite" class="art-caption"><b>FiveM</b> / Collection artwork</span>
 <div class="art-picker" role="group" aria-label="Showcase slides">${art.map(([,name],i)=>`<button data-name="${name}" aria-label="${String(i+1).padStart(2,'0')} · Show ${name} artwork" aria-pressed="${i===0}">${String(i+1).padStart(2,'0')}</button>`).join('')}</div>
 </div></div></div></section>`;
}
function ending(items){
 return `<div class="wrap after-collection">
 <section class="compat"><div><span class="depot-label">FiveM frameworks</span><h2>Check your setup</h2></div><p>${items.map(x=>x.slug==='devyn-backitems'?'Devyn Backitems requires QBCore and a spawn hook.':'Employment supports QBCore or QBox and requires LB Phone.').join(' ')}</p><a href="/docs/compatibility">Compatibility guide ↗</a></section>
 <section class="classic-faq"><h2>Common questions</h2><div>
 <details><summary>Where do I get the files?</summary><p>Open a resource and follow its GitHub link. Use the release or revision listed on the resource page. No checkout is required.</p></details>
 <details><summary>How do I install a script?</summary><p>Check the framework and dependencies first. Then follow the <a href="/docs/installation">installation guide</a> and test on a private server.</p></details>
 <details><summary>What if a resource does not load?</summary><p>Check your startup order, configuration and required versions. Use the <a href="/docs/troubleshooting">troubleshooting guide</a> to narrow down the cause.</p></details>
 </div></section></div>`;
}
export function design(html,path,rows,hidden,theme){
 const {document:doc}=parseHTML(html);
 const one=s=>doc.querySelector(s),all=s=>[...doc.querySelectorAll(s)];
 const groups=collections(rows,hidden),items=groups.flatMap(x=>x.items);
 doc.body.classList.add('classic');
 const css=doc.createElement('link');css.rel='stylesheet';css.href='/store/classic.css';doc.head.append(css);
 const client=doc.createElement('script');client.src='/store/classic.js';client.defer=true;doc.body.append(client);
 if(theme?.intensity==='Off')doc.body.classList.add('static-classic');
 for(const el of all('a[href^="/store/games/"]')){
  const game=el.getAttribute('href').split('/')[3];
  if(!groups.some(g=>g.game===game))el.remove();
 }
 for(const nav of all('nav.tabs')){
  if(groups.length<2)nav.remove();
  else nav.innerHTML=groups.map(g=>`<a href="/store/games/${g.game}">${esc(g.title)}</a>`).join('');
 }
 for(const chip of all('.chips a')){
  const slug=chip.getAttribute('href').split('/').at(-1);
  if(!items.some(p=>p.assetType===slug||slug==='free-assets'&&p.provider==='GitHub'))chip.remove();
 }
 for(const card of all('.results .resource')){
  const item=items.find(x=>card.querySelector('a')?.getAttribute('href')?.endsWith('/'+x.slug));
  if(!item)card.remove();
  else if(item.release)card.setAttribute('data-release',item.release);
 }

 if(path==='/search'){
  one('meta[name=description]')?.setAttribute('content','Search available game resources.');
  for(const el of all('.managed p'))if(!el.textContent.trim())el.remove();
 }
 if(path==='/'){
  doc.title='Game server resources · N3X';
  one('meta[name=description]')?.setAttribute('content','Explore game server resources, compatibility and installation guides.');
  one('meta[property="og:title"]')?.setAttribute('content','Build your next game server.');
  const night=one('.night'),band=one('.band'),strip=one('.category-strip'),games=one('.games');
  if(night){
   if(items.length)night.outerHTML=hero(items);
   else night.outerHTML='<div class="wrap no-collection"><h1>Game resources</h1><p>No collections are available.</p></div>';
  }
  if(games){if(groups.length>1&&strip)strip.before(games);else games.remove()}
  if(strip){
   if(items.length){strip.classList.add('classic-categories');strip.insertAdjacentHTML('afterbegin','<div><span class="depot-label">Browse by type</span><h2>FiveM categories</h2></div>')}
   else strip.remove();
  }
  if(band&&items.length){
   band.classList.add('classic-band');
   const heading=band.querySelector('h2');
   if(heading)heading.textContent='Resource picks';
   const results=band.querySelector('.results');
   if(results)results.insertAdjacentHTML('beforebegin',`<div class="pick-controls"><div class="pick-tabs" role="group" aria-label="Resource selection">
   <button aria-pressed="true" data-pick="featured">Featured</button>${items.some(p=>p.release)?'<button aria-pressed="false" data-pick="new">New releases</button>':''}<button aria-pressed="false" data-pick="free">Free</button></div><span aria-live="polite" class="pick-status">FiveM</span></div>`);
   band.insertAdjacentHTML('afterend',ending(items));
  }else band?.remove();
 }
 if(path==='/games/fivem'){
  const title=one('.horizon h1');if(title)title.textContent='FiveM resources';
  const listing=one('.listing'),banner=one('.horizon');
  if(listing&&banner){
   listing.prepend(banner);listing.classList.add('game-landing');
  }
  doc.title='FiveM resources · N3X';
 }
 if(groups.length===0){
  one('.chips')?.remove();
  for(const link of all('a[href="/store/c/free-assets"],a[href="/store/c/scripts"]'))link.remove();
 }
 for(const el of all('select[name=category] option')){
  if(!['all','scripts','free-assets'].includes(el.value)&&!el.hasAttribute('selected'))el.remove();
 }
 return doc.toString();
}
