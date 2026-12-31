import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {join} from 'node:path';
import {URL} from 'node:url';
import {digest,read,exactTree,sites} from './verify-15b.mjs';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {screen} from '../apps/asset-policy.mjs';
import {verifyClosedConfig} from '../apps/build.mjs';

const pages={agency:18,store:34,docs:7,support:9};
export async function verify(base,candidate,notices){
  exactTree(base,candidate);
  const urls=new Map(),links=new Set(),results={};
  let outbound=0;
  for(const [id,host] of Object.entries(sites)){
    const prefix=host+'/dist/';
    const dist=Object.fromEntries(Object.entries(candidate).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
    const folder=join(base,host);
    const config=read(join(folder,'wrangler.jsonc')).toString();
    verifyClosedConfig(id,config);
    const files=new Map();
    for(const [path,hash] of Object.entries(dist)){
      const bytes=read(join(folder,'dist',path));
      assert.equal(digest(bytes),hash);
      screen(bytes,path);
      if(path==='index.js')assert.ok(bytes.toString().startsWith('/*!\n'+notices+'\n*/\n'));
      if(path.endsWith('.js')||path.endsWith('.css'))assert.ok(!/\bN3X\b|Asia\/Dhaka|Bangladesh|Retry sample submission|data-intake="capture"/.test(bytes.toString()),host+' '+path);
      files.set(path,bytes);
    }
    const {'sha256.json':manifestHash,...listed}=dist;
    assert.equal(digest(files.get('sha256.json')),manifestHash);
    assert.deepEqual(JSON.parse(files.get('sha256.json')),listed);
    const origin='https://'+host;
    const mf=new Miniflare(convertV4MiniflareOptions({
      host:'127.0.0.1',port:0,compatibilityDate:JSON.parse(config).compatibility_date,
      modules:[{type:'ESModule',path:'index.js',contents:files.get('index.js').toString()}],
      outboundService(){outbound++;return new Response(null,{status:403})},
      serviceBindings:{ASSETS:req=>{
        const url=new URL(req.url);
        const data=url.origin===origin&&files.get('assets'+url.pathname);
        const mime={js:'text/javascript',css:'text/css',webp:'image/webp',woff2:'font/woff2',txt:'text/plain'};
        return new Response(data||null,{status:data?200:404,headers:{'content-type':mime[url.pathname.split('.').pop()]||'application/octet-stream'}});
      }}
    }));
    let checks=0;
    const check=async(path,status,method='GET')=>{
      const response=await mf.dispatchFetch(new URL(path,origin).href,{method,redirect:'manual'});
      assert.equal(response.status,status,host+' '+method+' '+path);
      assert.equal(response.headers.get('cache-control'),'no-store');
      assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
      assert.equal(response.headers.get('x-content-type-options'),'nosniff');
      assert.equal(response.headers.get('x-frame-options'),'DENY');
      assert.equal(response.headers.get('referrer-policy'),'no-referrer');
      assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
      assert.ok(!response.headers.has('set-cookie'));
      const bytes=Buffer.from(await response.arrayBuffer());
      if(method==='HEAD')assert.equal(bytes.length,0);
      checks++;
      return {bytes,headers:response.headers};
    };
    try{
      for(const [file,bytes] of files)if(file.startsWith('assets/')){
        assert.equal(digest((await check(file.slice(6),200)).bytes),digest(bytes));
      }
      const sitemap=(await check('/sitemap.xml',200)).bytes.toString();
      const routes=Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
      assert.equal(routes.length,pages[id]);
      for(const url of routes){
        assert.ok(url.startsWith(origin+'/')&&!urls.has(url));
        const html=(await check(url,200)).bytes.toString();
        assert.ok(html.includes('rel="canonical" href="'+url+'"'));
        assert.doesNotMatch(html,/href="[^"]*(?:checkout|\/api\/|n3x\.tebex|\/account|\/download|\/cart|\/admin|mailto:)|synthetic-demo|private_cv|TEST DATA/i);
        const visible=html.replace(/<[^>]+>/g,' ');
        assert.ok(!/\bN3X\b|pending confirmation|Bangladesh|Dhaka|Email delivery is unverified|company information/i.test(visible),url);
        assert.ok(html.includes('>support@kwelq.com<')&&html.includes('id="main"')&&html.includes('<h1'),url);
        for(const key of ['privacy','legal','terms','contact']){
          assert.ok(html.slice(html.lastIndexOf('<footer')).includes('href="https://kwelq.com/'+key+'"'),url+' '+key);
        }
        if(html.includes('class="kq-application"')){
          const section=html.split('class="kq-application"')[1].split('</details>')[0];
          assert.equal((section.match(/<fieldset disabled>/g)||[]).length,3);
        }
        assert.ok(!visible.includes('Kwelq email and ticket submission are unavailable'));
        urls.set(url,html);
        for(const [,href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)){
          const dest=new URL(href,url);
          if(!Object.values(sites).includes(dest.host))assert.equal(dest.href,'https://www.tebex.io/support');
          else links.add(dest.href);
        }
        await check(url,200,'HEAD');
        await check(url,405,'POST');
      }
      for(const path of ['/admin','/auth','/account','/checkout','/inventory.json','/api/v2/orders',
        '/images/products/cayo-perico-bridge-1.webp','/images/articles/account-and-security.webp',
        '/review-demo.html','/index.js','/sha256.json','/.dev.vars','/.env','/wrangler.jsonc','/owner.js',
        '/cv/1','/api/enquiries','/assistant','/employment.webp','/n3x.webp','/hero-city.jpg','/backitems.webp'])
        await check(path,404);
      for(const other of ['admin.kwelq.com','preview.kwelq.com','fivemdepot.com','alternate.invalid']){
        await check('https://'+other+'/',404);
        await check('https://'+other+'/site.css',404);
      }
      for(const path of ['/enquiries','/api/reviews','/api/applications','/api/tickets','/api/meetings','/checkout'])
        await check(path,405,'POST');
      if(id==='agency')assert.equal((await check('https://www.kwelq.com/quote',301)).headers.get('location'),origin+'/quote');
      if(id==='docs'||id==='support'){
        await check('/search?q=project',200);
        await check('/search?q=a&q=b',400);
      }
      results[host]={checks,routes:routes.map(url=>new URL(url).pathname)};
    }finally{await mf.dispose()}
  }
  for(const link of links){
    const [url,fragment]=link.split('#');
    assert.ok(urls.has(url)&&(!fragment||urls.get(url).includes('id="'+fragment+'"')),'Unresolved link '+link);
  }
  assert.ok(links.size>=68);
  for(const [key,phrase] of Object.entries({privacy:'kwelq.appearance',legal:'Hono and Zod',terms:'mandatory consumer rights',contact:'Contact Kwelq'}))assert.ok(urls.get('https://kwelq.com/'+key).includes(phrase));
  assert.equal(outbound,0);
  return {pages:urls.size,links:links.size,outbound,results,checks:Object.values(results).reduce((n,x)=>n+x.checks,0)};
}
