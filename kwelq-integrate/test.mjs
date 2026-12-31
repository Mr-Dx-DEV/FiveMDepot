import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {enhance,missing,directoryPaths,evidence,social,classicEdits} from './site.mjs';
const html='<!doctype html><html><head><title>Test &amp; note · N3X</title><meta name="description" content="A useful guide"></head><body><main>Hello</main></body></html>';
test('planned URLs use approved hostname and preserve output escaping',()=>{
 const p=enhance(html,'docs','/products/test',true,new Set(['/docs/products']),{canonical:'https://else.invalid/page'});
 const d=parseHTML(p).document;
 assert.equal(d.querySelector('link[rel=canonical]').getAttribute('href'),'https://docs.kwelq.com/products/test');
 assert.match(d.querySelector('meta[name=robots]').content,/noindex/);
 const json=JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent);
 assert.equal(json[0].itemListElement.length,2);
});
test('unlisted and drafts carry no discovery metadata',()=>{
 const p=enhance(html,'store','/resources/devyn-backitems',false,new Set());
 assert.doesNotMatch(p,/canonical|application\/ld|og:/);
 assert.match(p,/noindex/);
});
test('only pins get minimal product schema, no ratings or payment data',()=>{
 for(const path of ['/resources/employment-lb-phone','/resources/devyn-backitems','/free/resource/123']){
  const out=enhance(html,'store',path,true,new Set());
  assert.equal(out.includes('"@type":"Product"'),!path.startsWith('/free'));
  assert.doesNotMatch(out,/aggregateRating|offers|reviewCount/);
 }
});
test('directory listing maps only available routes',()=>{
 assert.deepEqual(directoryPaths({profiles:[],rows:[]}),[]);
 assert.deepEqual(directoryPaths({profiles:[{game:'game'}],rows:[{id:23}]}),['/free','/free/game','/free/resource/23']);
});
test('classic homepage edits survive reconstruction and escape text',()=>{
 const orig=html.replace('Hello','<section class="night"></section>'),after=html.replace('Hello','<section class="classic-copy"><h1>Default</h1></section>');
 const rows=[{id:'block-0',v:2,data:{title:'A <b> title'}}];
 const r=classicEdits(after,orig,rows,new Map([['store/block-0',{data:{title:'Old'}}]]));
 assert.match(r,/A &lt;b&gt; title/);
});
test('review path cannot fetch arbitrary local files',()=>{
 for(const path of ['/acceptance/../owner.key','/acceptance/operator/owner.key','/acceptance/desktop/1234.webp','/acceptance/report.json.tmp'])assert.equal(evidence(path),undefined);
});
test('non-indexable error pages and branded social images',async()=>{
 for(const site of ['store','docs','agency','support']){
  assert.match(missing(site),/noindex/);
  const data=await social(site);
  assert.equal(data.readUInt32BE(16),1200);assert.equal(data.readUInt32BE(20),630);
 }
});
