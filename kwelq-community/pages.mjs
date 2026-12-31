import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {activeDirectory} from './control.mjs';
import {active} from '../kwelq-admin/schema.mjs';
const base='/store/free';
export const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const attr=(key,v)=>' data-'+key+'="'+esc(v)+'"';
const parts=(a,join=' · ')=>a.map(esc).join(join);
const time=s=>esc(s.slice(0,10));
function data(test,existing,hidden){
 const d=activeDirectory(test);
 const allowed=p=>{
  const setting=existing.find(r=>r.kind==='Game'&&r.id==='game-'+p.game);
  // A disabled native collection remains separate from an independently
  // enabled link directory. Honour explicit FiveM shutdown across both.
  return p.game!=='fivem'||(!hidden.has('/store/games/fivem')&&setting&&active(setting));
 };
 const profiles=d.profiles.filter(p=>p.enabled&&allowed(p)&&d.rows.some(r=>r.games.includes(p.game))).sort((a,b)=>a.order-b.order);
 const names=Object.fromEntries(profiles.map(p=>[p.game,p.name]));
 const rows=d.rows.map(r=>({...r,games:r.games.filter(g=>Object.hasOwn(names,g))})).filter(r=>r.games.length);
 return {profiles,rows,names};
}
function menu(profiles,game){
 const link=(path,label)=>`<a href="${base}${path?'/'+path:''}" ${game===path?'aria-current="page"':''}>${esc(label)}</a>`;
 return `<nav class="tabs n3xdir-tabs" aria-label="Community games">${link('','All games')}${profiles.map(p=>link(p.game,p.name)).join('')}</nav>`;
}
const css='<link rel="stylesheet" href="/store/free/ui.css">';
const nav=html=>html.replace(/(<nav id="navigation"[^>]*>[\s\S]*?<a[^>]*href=")\/store\/c\/free-assets(")/,'$1/store/free$2');
export function decorate(html,path,test,existing,hidden){
 if(path!=='/'&&path!=='/c/free-assets')return nav(html);
 const {profiles,rows}=data(test,existing,hidden);
 if(!profiles.length)return html;
 const {document:d}=parseHTML(nav(html));
 const spot=path==='/'?d.querySelector('.classic-categories'):d.querySelector('.listing');
 if(spot){
  d.head.insertAdjacentHTML('beforeend',css);
  spot.insertAdjacentHTML('beforebegin',`<section class="wrap n3xdir-entry"><a href="${base}">Community directory <span aria-hidden="true">↗</span></a>${profiles.length>1?menu(profiles,null):''}${rows.some(r=>r.featured)?'<a class="n3xdir-picks" href="/store/free?sort=picks">Editor picks →</a>':''}</section>`);
 }
 return d.toString();
}
const icon=kind=>`<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${kind==='Playable assets'?'M24 4 43 15v19L24 45 5 34V15zM5 15l19 11 19-11M24 26v19M15 10l19 11':kind==='Developer tools'?'m17 12-12 12 12 12m14-24 12 12-12 12M27 6l-6 36':'m24 4 20 10-20 10L4 14zM4 24l20 10 20-10M4 34l20 10 20-10'}"/></svg>`;
const art=`<svg class="n3xdir-art" aria-hidden="true" viewBox="0 0 540 290" fill="none">
 <defs><linearGradient id="rack"><stop stop-color="#a99fa7"/><stop offset=".44" stop-color="#383338"/><stop offset="1" stop-color="#19161c"/></linearGradient><linearGradient id="plate" x2="0.8" y2="1"><stop stop-color="#ff747e"/><stop offset=".45" stop-color="#dc2146"/><stop offset="1" stop-color="#61051f"/></linearGradient></defs>
 <g stroke="#744050" opacity=".62">${Array.from({length:11},(_,i)=>`<path d="M${i*44-105} 290l510-245M${i*44+240} 290-510-245"/>`).join('')}</g>
 ${[116,66,16].map((dy,i)=>`<g transform="translate(128 ${dy})"><path fill="#140c11" stroke="#ef4260" d="M0 72 141 2l142 70v25l-142 70L0 97Z"/><path fill="${i===2?'url(#plate)':'url(#rack)'}" stroke="${i===2?'#ffa9aa':'#9d939d'}" d="M0 72 141 2l142 70-142 70Z"/><path d="M141 142v25M2 89l136 67" stroke="#f3556b"/><path d="M161 142l34-17m8-4 9-4m8-4 49-24" stroke="#fa6578" stroke-width="4"/><path fill="#fff5ed" d="m93 69 62-9 12 6-62 9zm17 9 62-9 12 6-62 9zm17 9 62-9 12 6-62 9z"/></g>`).join('')}
 <path d="M400 30h38v38M103 217v38h38" stroke="#ff788b" stroke-width="2"/></svg>`;
const details=r=>base+'/resource/'+r.id;
const save=r=>`<button type="button" data-bookmark="${r.id}" aria-pressed="false" aria-label="Save ${esc(r.name)}"><svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M3 2h12v16l-6-4-6 4Z" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>`;
const outbound=r=>`<a class="source-link" target="_blank" rel="noopener noreferrer" href="${esc(r.url)}">${r.tag?'Download':'View'} on GitHub ↗</a>`;
const stars=r=>r.stars==null?'':`<span aria-label="${r.stars} GitHub stars">★ ${r.stars.toLocaleString('en-US')}</span>`;
const values=(r,names)=>({category:r.category,kind:r.kind,framework:r.frameworks,compatibility:r.compat,version:r.version,license:r.license,game:r.games.map(g=>names[g])});
export function tile(r,names){
 const [author,title]=r.name.split('/');
 return `<article class="n3xdir-row" data-id="${r.id}" data-updated="${r.updated}" data-stars="${r.stars??-1}" data-featured="${r.featured}"${Object.entries(values(r,names)).map(([key,v])=>attr(key,Array.isArray(v)?v.join('|'):v)).join('')}>
 <div class="n3xdir-mark">${icon(r.kind)}</div>
 <div class="n3xdir-copy"><small>${r.featured?'EDITOR PICK · ':''}${parts(r.games.map(g=>names[g]))}  /  ${esc(r.category)}</small>
 <h2><a class="n3xdir-title" href="${details(r)}">${esc(title)}</a></h2>
 <p>${esc(r.summary)}</p><div class="n3xdir-meta">${parts([author,r.license,...r.frameworks,...r.compat])}</div></div>
 <div class="n3xdir-actions"><div>${stars(r)}${save(r)}</div>${outbound(r)}<small>Checked ${time(r.checked)}</small></div>
 </article>`;
}
const select=(key,title,items)=>`<label>${title}<select name="${key}"><option value="">All</option>${[...new Set(items)].sort().map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`;
function catalogue(rows,names,name){
 const fields={kind:'Resource type',category:'Category',framework:'Framework',compatibility:'Compatibility',version:'Project version',license:'License'};
 return `<section class="n3xdir-banner"><div><small>EXTERNAL COMMUNITY RESOURCES &nbsp; / &nbsp; GITHUB</small><h1>${esc(name||'Community')} <em>resources.</em></h1>
 <p>Free projects from their original maintainers. Check versions and dependencies before installing.</p><a href="/store/c/free-assets">Browse N3X’s pinned resources →</a></div>${art}</section>
 <form class="n3xdir-controls" role="search"><div><input name="q" type="search" aria-label="Search community resources" maxlength="100" placeholder="Search projects, tools or maintainers">
 <select name="sort" aria-label="Sort projects"><option value="stars">Most starred</option><option value="recent">Recently updated</option>${rows.some(r=>r.featured)?'<option value="picks">Editor picks</option>':''}</select>
 <label class="saved-only"><input name="saved" type="checkbox"> Saved</label><button type="reset">Reset</button></div>
 <details><summary>Filter resources</summary><div>${Object.entries(fields).map(([key,title])=>select(key,title,rows.flatMap(r=>values(r,names)[key]))).join('')}</div></details></form>
 <div class="n3xdir-count"><strong role="status">${rows.length} projects</strong><span>GitHub stars within these results · checked ${time(rows.map(r=>r.checked).sort().at(-1)||'')}</span></div>
 <section class="n3xdir-results" aria-label="Community projects">${rows.map(r=>tile(r,names)).join('')}</section>
 <p class="n3xdir-empty" ${rows.length?'hidden':''}>No matching projects. Try another game or reset the filters.</p>`;
}
function detail(r,names){
 const [owner,name]=r.name.split('/');
 return `<section class="n3xdir-detail"><a href="${base}">← Community directory</a><div class="n3xdir-banner"><div><small>${esc(r.category)} · ${esc(r.kind)}</small><h1>${esc(name)}</h1><p>${esc(r.summary)}</p><div class="n3xdir-cta">${outbound(r)}${save(r)}${stars(r)}</div></div>${art}</div>
 <dl>${Object.entries({'Original maintainer':owner,'Overview':r.summary,'Source':'GitHub / '+r.name,'Games':r.games.map(g=>names[g]).join(', '),'Frameworks / tools':r.frameworks.join(', ')||'Confirm upstream','Compatibility':r.compat.join(', ')||'Check game edition upstream','Installation notes':r.dependencies,'License':r.license,'Project version':r.version,'Default branch checked':r.head,'Last push':time(r.updated),'Metadata checked':time(r.checked)}).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
 <p>Check the maintainer’s release notes for supported game versions and dependencies. Source revisions and release tags may differ. A game or dependent software may require its own license.</p></section>`;
}
export function directory(html,path,test,existing,hidden){
 const {profiles,rows,names}=data(test,existing,hidden);
 const route=path.match(/^\/free(?:\/([a-z][a-z0-9-]{1,35})|\/resource\/([1-9]\d{0,15}))?\/?$/);
 if(!route||hidden.has('/store'+path))return;
 const [,game,id]=route;
 const project=id&&rows.find(r=>r.id===id);
 if((game&&!Object.hasOwn(names,game))||(id&&!project))return;
 const list=game?rows.filter(r=>r.games.includes(game)):rows;
 const {document:d}=parseHTML(nav(html));
 const main=d.querySelector('main');
 if(!main)return;
 d.body.classList.add('community-page');
 main.innerHTML=`<div class="wrap n3xdir">${menu(profiles,game||'')}${project?detail(project,names):catalogue(list,names,names[game])}
 <p class="n3xdir-note">External community projects. Links open GitHub in a new tab. N3X does not audit the code or provide project support.</p></div>`;
 d.head.insertAdjacentHTML('beforeend',css);
 d.querySelector('link[rel=canonical]')?.remove();
 d.title=(project?project.name:(names[game]||'Community')+' resources')+' · N3X';
 d.body.insertAdjacentHTML('beforeend','<script src="/store/free/ui.js" defer></script>');
 return d.toString();
}
