// Exercise the real source adapter with and without the private in-memory projection.
import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {local} from './local.mjs';
import {candidate} from './build.mjs';
import {packageRoutes,reviewRecords} from './catalogue-review.mjs';
/* global fetch */
const rows=reviewRecords();
let closed,review;
before(async()=>{closed=await local(0);review=await local(0,true);});
after(async()=>{await Promise.all([review.close(),closed.close()]);});
async function read(server,path,status=200){
  const result=await fetch(server.origin+'/store'+path,{redirect:'manual'});
  assert.equal(result.status,status,path);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.match(result.headers.get('x-robots-tag'),/noindex/);
  const html=await result.text();
  assert.doesNotMatch(html,/n3x\.tebex\.io|cloudfront\.net|github\.com|\/checkout|stripe\.com/i);
  return parseHTML(html).document;
}
test('the 31 held records never enter either public bundle or sitemap',async()=>{
  assert.equal(rows.length,31);
  const sitemap=await read(review,'/sitemap.xml');
  for(const id of ['store','preview']){
    const source=(await candidate(id)).get('index.js');
    for(const row of rows){
      assert.ok(!source.includes(row.path)&&!sitemap.toString().includes(row.path));
    }
  }
  for(const row of rows)await read(closed,row.path,404);
  await read(review,'/products/not-a-package',404);
  await read(review,'/store?review=true',400);
  for(const server of [review,closed]){
    assert.equal((await fetch(server.origin+'/store/store',{method:'POST'})).status,405);
  }
});
test('all details preserve source descriptions, compatibility and recorded prices without purchase or delivery',async()=>{
  const prices=packageRoutes();
  for(const row of rows){
    const d=await read(review,row.path);
    const main=d.querySelector('.market-item');
    assert.equal(main.querySelector('h1').textContent,row.title);
    for(const value of [row.description,row.compatibility,row.notice,'Unavailable',row.source])assert.ok(main.textContent.includes(value),row.path);
    const price=prices.find(item=>'/products/'+item.id===row.path);
    assert.equal(main.querySelector('.market-head strong').textContent,price?'USD '+(price.cents/100).toFixed(2):'Free');
    assert.equal(main.querySelectorAll('img,form,button,[download],iframe').length,0);
    assert.ok(main.querySelector('a[href="/docs/installation"]'));
    assert.ok(main.querySelector('a[href="/docs/compatibility"]'));
  }
  const entry=await read(review,'/resources/employment-lb-phone');
  for(const value of ['FiveM / Scripts','Free resource','Third-party resource · Mr-Dx-DEV','MIT','omits the root licence','ox_lib','OneSync'])
    assert.ok(entry.querySelector('.market-item').textContent.includes(value),value);
});
const paths=async filter=>[...(await read(review,'/store?'+filter)).querySelectorAll('[data-item]')].map(el=>el.dataset.item);
test('pagination is complete and stable across both price and name sorts',async()=>{
  for(const sort of ['directory','low','high','az','za']){
    const actual=[];
    for(let page=1;page<=4;page++)actual.push(...await paths('sort='+sort+'&page='+page));
    const targets=rows.slice();
    if(sort==='az'||sort==='za')targets.sort((a,b)=>a.title.localeCompare(b.title,'en')*(sort==='az'?1:-1));
    if(sort==='high'||sort==='low')targets.sort((a,b)=>((a.cents??0)-(b.cents??0))*(sort==='low'?1:-1));
    assert.deepEqual(actual,targets.map(row=>row.path));
  }
});
test('combined search, kind, framework and cents filters respect source limitations',async()=>{
  assert.equal((await paths('q=shop&sort=relevance'))[0],rows.find(row=>row.title.startsWith('Shop System')).path);
  assert.equal((await paths('q=shop&sort=directory'))[0],rows.find(row=>row.title.startsWith('Car Shop')).path);
  assert.equal((await paths('q=n3x-7147700')).length,1);
  assert.deepEqual(await paths('kind=free&framework=qbox'),['/resources/employment-lb-phone']);
  assert.equal((await paths('q=HUD+qb-core&kind=paid&max=9.99&framework=esx')).length,5);
  assert.equal((await paths('category=free-assets')).length,2);
  assert.equal((await paths('q=shieldx&framework=qbcore')).length,0);
  assert.equal((await paths('q=shieldx&min=14.99&max=14.99')).length,1);
  assert.equal((await paths('q=shieldx&max=14.98')).length,0);
  assert.equal((await paths('game=redm')).length,0);
  assert.equal((await paths('min=100&max=1')).length,0);
  for(const path of ['/c/free-assets','/games/fivem?kind=free','/free/fivem?kind=free']){
    assert.equal((await read(review,path)).querySelectorAll('[data-item]').length,2);
  }
  assert.equal((await read(review,'/games/redm/scripts?q=HUD')).querySelectorAll('[data-item]').length,0);
});
