import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPreview } from './check-preview.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import { local, runtime } from './local.mjs';
import { check, output } from './build.mjs';
import { targets, screen, sha } from './asset-policy.mjs';
import inventory from '../storefront-local/inventory.json' with {type:'json'};

const packages=inventory.categories.flatMap(c=>c.products);
const sites=targets.slice(0,4);
const origin=id=>'https://'+(id==='agency'?'':id+'.')+'kwelq.com';
const get=(mf,url,options={})=>mf.dispatchFetch(url,{redirect:'manual',...options});
const read=async(mf,url,status=200)=>{
  const r=await get(mf,url);
  assert.equal(r.status,status,url);
  assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.ok(r.headers.get('content-security-policy')?.includes("default-src 'none'"));
  assert.ok(!r.headers.has('set-cookie'));
  return r.text();
};
test('independent reproducible packages, exact assets, closed configs and leak checks',async()=>{
  assert.throws(()=>screen('SESSION_SECRET = synthetic-example','fixture'));
  assert.throws(()=>screen('synthetic-demo','fixture'));
  assert.throws(()=>screen('inventory.json','fixture'));
  const manifest=id=>sha(readFileSync(output(id)+'/sha256.json'));
  const before=targets.map(manifest);
  for(const id of targets){
    assert.equal(await check(id,true),manifest(id));
    assert.deepEqual(targets.map(manifest),before);
    const config=JSON.parse(readFileSync(id==='preview'?'apps/preview.jsonc':'apps/'+id+'/wrangler.jsonc','utf8'));
    assert.equal(config.workers_dev,false);
    assert.equal(config.preview_urls,false);
    assert.deepEqual(config.assets,{binding:'ASSETS',directory:'dist/assets',run_worker_first:true,html_handling:'none',not_found_handling:'none'});
    assert.ok(!config.routes&&!config.d1_databases&&!config.services&&!config.vars);
    const names=readdirSync(output(id)+'/assets').sort();
    const expected=['site.css','site.js','appearance.js','dm.woff2','dm-license.txt'];
    if(['agency','preview'].includes(id)) expected.push('agency.webp');
    if(['store','preview'].includes(id)) expected.push('drive.woff2','drive-license.txt');
    assert.deepEqual(names,expected.sort());
    const code=readFileSync(output(id)+'/index.js','utf8');
    for(const p of packages) assert.ok(!code.includes(p.packageId));
    if(!['store','preview'].includes(id)) assert.ok(!code.includes('View on Tebex'));
  }
});
test('all sitemap pages and cross-site navigation resolve on their exact hosts',async t=>{
  const all=new Map(),links=new Set();
  for(const id of sites) {
    const mf=await runtime(id);
    try{
      const host=origin(id);
      const sitemap=await read(mf,host+'/sitemap.xml');
      const paths=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
      assert.ok(paths.includes(host+'/'));
      for(const url of paths){
        assert.ok(!all.has(url)&&url.startsWith(host+'/'));
        const html=await read(mf,url);
        all.set(url,html);
        assert.ok(html.includes('rel="canonical" href="'+url+'"'),url);
        assert.equal(html.match(/<h1>/g)?.length,1,url);
        assert.doesNotMatch(html.replaceAll('href="https://www.tebex.io/support"',''),/href="[^"]*(?:checkout|\/api\/|\.tebex\.io|\/account|\/download|\/cart|\/admin|mailto:)/i);
        for(const [,href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)){
          if(href==='#main') continue;
          const dest=new URL(href,url);
          if(['github.com','www.tebex.io'].includes(dest.host)) {
            assert.ok(/^https:\/\/(?:github\.com\/(?:Mr-Dx-DEV\/(?:Employment-LB-Phone|devyn-backitems)|devin-monro\/devyn-backitems)|www\.tebex\.io\/support)/.test(dest.href));
          }else links.add(dest.href);
        }
      }
      for(const path of ['/site.js','/site.css','/favicon.svg']) await read(mf,host+path);
      for(const path of ['/admin','/auth','/account','/checkout','/api/v2/orders','/webhooks','/.dev.vars','/images/products/cayo-perico-bridge-1.webp','/images/articles/account-and-security.webp','/inventory.json','/docs/project/MASTER_PLAN.md','/index.js','/sha256.json','/wrangler.jsonc']) await read(mf,host+path,404);
      for(const h of ['https://preview.kwelq.com','https://admin.kwelq.com','https://unknown.invalid']) await read(mf,h+'/',404);
      for(const path of ['/','/quote','/contact','/api','/site.js']) assert.equal((await get(mf,host+path,{method:'POST'})).status,405);
      if(id==='agency'){
        for(const method of ['GET','HEAD']){
          const r=await get(mf,'https://www.kwelq.com//elsewhere.invalid/x?q=abc',{method});
          assert.equal(r.status,301);
          assert.equal(r.headers.get('location'),'https://kwelq.com//elsewhere.invalid/x?q=abc');
        }
      }
      if(id==='docs'||id==='support'){
        assert.match(await read(mf,host+'/search?q=%3Cem%3E'),/&lt;em&gt;/);
        await read(mf,host+'/search?q=a&q=b',400);
        await read(mf,host+'/search?q='+('x'.repeat(81)),400);
      }
      if(id==='store'){
        for(const p of packages) await read(mf,host+'/products/n3x-'+p.packageId,404);
        await read(mf,host+'/product.html?slug=n3x-'+packages[0].packageId,404);
        assert.match(await read(mf,host+'/games/minecraft'),/Minecraft categories/);
        await read(mf,host+'/games/unknown',404);
        await read(mf,host+'/store?framework=unknown',400);
        for(const filter of ['kind=free&framework=qbox','kind=paid']){
          const html=await read(mf,host+'/store?'+filter);
          assert.match(html,/No published products match these filters/);
          assert.doesNotMatch(html,/Employment for LB Phone|data-item=|Paid package/i);
        }
        for(const [path,to] of [['/contact?ref=test',origin('support')+'/'],['/documentation.html?slug=product-details',origin('docs')+'/compatibility'],['/services',origin('agency')+'/services/games'],['/category?c=script','/c/scripts']]){
          const r=await get(mf,host+path);
          assert.equal(r.status,301);
          assert.equal(r.headers.get('location'),to);
        }
      }
      t.diagnostic(id+' pages '+paths.length);
    }finally{await mf.dispose();}
  }
  for(const link of links){
    const [page,fragment]=link.split('#');
    assert.ok(all.has(page),link);
    if(fragment)assert.ok(all.get(page).includes('id="'+fragment+'"'),link);
  }
  t.diagnostic(all.size+' pages, '+links.size+' unique internal targets');
});
test('protected preview denies by default including assets, then checks signed synthetic app claims',async()=>{
  const host=origin('preview');
  const locked=await runtime('preview');
  try{
    for(const path of ['/','/store/','/agency/site.css','/docs/','/support/','/store/hero-city.jpg']) await read(locked,host+path,403);
  }finally{await locked.dispose();}
  await checkPreview(bindings=>runtime('preview',undefined,bindings));
});
test('private review keeps all observed prices and descriptions out of default builds',async()=>{
  const l=await local(0,true);
  try {
    const home=l.origin+'/store';
    const catalogue=[];
    for(let page=1;page<=Math.ceil(packages.length/9);page++){
      const response=await globalThis.fetch(home+'/store?kind=paid&page='+page,{redirect:'error'});
      assert.equal(response.status,200);
      catalogue.push(...[...(await response.text()).matchAll(/data-item="([^"]+)"/g)].map(m=>m[1]));
    }
    assert.equal(catalogue.length,packages.length);
    assert.equal(packages.length,29);
    assert.equal(sha(packages.map(p=>[p.packageId,p.priceCents,p.currency].join(':')).sort().join(',')),'05e26efa741f7ee05e64eaeda7625a3d97d3a33a50141acfb30e75e72ef3cc78');
    for(const p of packages){
      const path='/products/n3x-'+p.packageId;
      assert.ok(catalogue.includes(path));
      const response=await globalThis.fetch(home+path,{redirect:'error'});
      assert.equal(response.status,200);
      const detail=await response.text();
      assert.ok(detail.includes('Tebex · Recorded ')&&detail.includes('Unavailable'));
      assert.ok(detail.includes('<strong>USD '+(p.priceCents/100).toFixed(2)+'</strong>'));
      assert.doesNotMatch(detail,/\.tebex\.io|cloudfront|\/checkout|\/package\//);
    }
  }finally{await l.close();}
});
