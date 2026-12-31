import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {design as classic,classicAssets as original} from '../kwelq-classic/store.mjs';
import {resources} from '../kwelq-classic/model.mjs';
export {discoverable,guardGames} from '../kwelq-classic/store.mjs';
const read=file=>readFileSync(file,'utf8');
const source=read('kwelq-studio/field.js').split('export function particles()')[0]
 .replace('secondary ? .5:.65','secondary ? .5:.88')
 .replace("host.querySelector('.cuts')","host.querySelector('.motion-actions')");
const display=read('kwelq-classic/display.js').replace("field(hero,","if(document.body.dataset.particles==='on')field(hero,");
if(!display.includes("dataset.particles==='on'"))throw Error('Particle integration changed');
const output=await build({stdin:{contents:[source,display,read('kwelq-dance/dance.js')].join('\n;\n')},bundle:true,write:false,platform:'browser',minify:true});
export const classicAssets={js:output.outputFiles[0].text,css:original.css+'\n'+read('kwelq-dance/dance.css')};

// The two approved free scripts have both a price class and a separate asset type.
// Use the same approved rows before the normal visibility pass, never a private catalogue.
export function scriptListing(base,free){
 const {document:doc}=parseHTML(base);
 const empty=doc.querySelector('.listing .no-results');
 if(!empty)return base;
 const list=parseHTML(free).document.querySelector('.listing .results');
 if(!list)return base;
 for(const card of [...list.children]){
  const path=card.querySelector('a')?.getAttribute('href');
  if(!resources.some(r=>r.visibility==='approved'&&r.assetType==='scripts'&&'/store/resources/'+r.slug===path))card.remove();
 }
 if(!list.children.length)return base;
 const count=doc.createElement('p');count.textContent=list.children.length+' resources';
 empty.replaceWith(count,list);
 return doc.toString();
}
export function design(html,path,rows,hidden,theme,look){
 const {document:doc}=parseHTML(classic(html,path,rows,hidden,theme));
 doc.body.setAttribute('data-letters',look.letters?'on':'off');
 doc.body.setAttribute('data-particles',look.particles?'on':'off');
 const link=(selector,href)=>{
  const heading=doc.querySelector(selector);
  if(!heading||heading.querySelector('a')||hidden.has(href))return;
  const anchor=doc.createElement('a');anchor.setAttribute('href',href);
  anchor.append(...Array.from(heading.childNodes));heading.append(anchor);
 };
 link('.classic-categories h2','/store/games/fivem');
 link('.classic-band .row h2','/store/store');
 if(path.startsWith('/c/')||path==='/games/fivem')link('.horizon h1','/store/store');
 // Move the existing return link into the collection rail. Never add a dummy product type.
 const rail=doc.querySelector('.chips');
 const back=doc.querySelector('.listing .copy > a[href="/store/store"]');
 if(path.startsWith('/c/')&&rail?.children.length&&back&&!hidden.has('/store/store')){
  back.innerHTML='<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke-width="1.6"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg><span>All categories</span>';
  rail.prepend(back);
  rail.classList.add('with-index');
  for(const chip of rail.children)if(chip.getAttribute('href')==='/store'+path)chip.setAttribute('aria-current','page');
 }
 if(path==='/c/scripts'||path==='/store'){
  const list=doc.querySelector('.listing .results');
  if(list?.previousElementSibling?.tagName==='P'&&/^\d+ resources?$/.test(list.previousElementSibling.textContent)){
   const n=list.children.length;
   list.previousElementSibling.textContent=n+' resource'+(n===1?'':'s');
  }
 }
 return doc.toString();
}
