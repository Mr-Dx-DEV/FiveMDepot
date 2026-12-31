import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { test,after } from 'node:test';
import { build } from 'esbuild';
import { local } from './local.mjs';
import { drafts,listings,reviewed } from '../catalogue.ts';
import { freeResources } from '../free.ts';
import inventory from '../inventory.json' with {type:'json'};
import store from '../../apps/store/app.json' with {type:'json'};

const site = await local();
after(()=>site.close());
const get = (path,method='GET') => globalThis.fetch(site.origin+path,{method,redirect:'manual'});
const external = 'https://www.tebex.io/support';
const base = 'https://store.kwelq.com';
const github='https://github.com/Mr-Dx-DEV/';
const employment=github+'Employment-LB-Phone';
const backitems=github+'devyn-backitems';
const commit='a48684effb24ed54a5f25ada8217fc5ae75e2721';
const approvedLinks=[employment,employment+'/releases/tag/v1.2.0',employment+'/blob/v1.2.0/LICENSE',
  backitems,backitems+'/tree/'+commit,backitems+'/blob/'+commit+'/LICENSE','https://github.com/devin-monro/devyn-backitems'];
const paths = ['/','/store','/server-packs','/contact','/services','/pricing','/welcome',
  '/resources/employment-lb-phone','/resources/devyn-backitems',
  ...['scripts','props','mlos-maps','vehicles','clothing','server-packs','free-assets'].map(s=>'/c/'+s),
  '/docs','/docs/product-details','/tools','/tools/compare-packs','/tutorials','/tutorials/filter-products','/blog','/blog/catalogue-preview'];
test('12 exact assets, binary equality, no templates or product media',async()=>{
  const expected = ['/css/store.css','/css/design-system.css','/css/standalone.css','/favicon.svg','/images/photos/hero-city.jpg',
    ...['hero-city','scripts','mlos-maps','vehicles','clothing','server-packs','free-assets'].map(n=>'/images/photos/'+n+'-640.jpg')];
  assert.deepEqual([...site.files.keys()].sort(),expected.sort());
  for (const [path,{bytes,type}] of site.files) {
    const res = await get(path);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type'),type);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes);
  }
});
test('closed pages, navigation, metadata, escaped JSON-LD, no executable JS, cookies or checkout',async()=>{
  for(const path of paths){
    const r=await get(path),html=await r.text();
    assert.equal(r.status,200,path);
    assert.equal(r.headers.get('set-cookie'),null);
    assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
    assert.match(r.headers.get('content-security-policy'),/default-src 'none'.*frame-ancestors 'none'.*form-action 'self'/);
    assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.ok(html.includes('<link rel="canonical" href="'+base+path+'">'));
    assert.ok(html.includes('<meta property="og:site_name" content="N3X — A Kwelq Brand">'));
    assert.ok(html.includes('<meta property="og:url" content="'+base+path+'">'));
    assert.ok(html.includes('N3X — A Kwelq Brand</span>'));
    assert.doesNotMatch(html,/FiveMDepot/i);
    assert.ok(html.includes('og:title') && html.includes('twitter:card'));
    assert.doesNotMatch(html,/<script(?! type="application\/ld\+json")|<iframe|\son\w+=|\/api\/|\/checkout|\/cart|\/account|\/staff|\/package\/|mailto:/i);
    for(const m of html.matchAll(/<script type="application\/ld\+json" data-ssr>(.*?)<\/script>/gs)) JSON.parse(m[1]);
    for(const [,url] of html.matchAll(/(?:href|src|action)="([^"]*)"/g)) {
      assert.ok(url===base+path || url===external || url==='#main' || approvedLinks.includes(url) || paths.includes(url) || site.files.has(url),url);
    }
  }
});
test('preview crawl denial, clean sitemap and HEAD',async()=>{
  const xml=await (await get('/sitemap.xml')).text();
  const locs=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]).sort();
  assert.deepEqual(locs,paths.filter(p=>!['/pricing','/welcome'].includes(p)).map(p=>base+p).sort());
  assert.match(await (await get('/robots.txt')).text(),/Disallow: \/\s*$/);
  const head=await get('/store','HEAD');
  assert.equal(head.status,200);assert.equal(await head.text(),'');
});
test('legacy URLs use internal 301 targets, no open redirect',async()=>{
  for(const [path,to] of Object.entries({'/index.html':'/','/shop.html?category=mlo&search=night':'/c/mlos-maps?q=night',
    '/category.html?c=all':'/store','/category?c=scripts&q=x':'/c/scripts?q=x','/product.html?slug=not-listed':'/products/not-listed',
    '/category?c=prop':'/c/props','/shop?category=maps':'/c/mlos-maps','/services.html':'/services','/contact.html':'/contact','/free-resources':'/c/free-assets',
    '/free-assets.html':'/c/free-assets','/documentation.html?type=doc&slug=product-details':'/docs/product-details',
    '/server-packs.html':'/server-packs','/sitemap.php':'/sitemap.xml','/support':'/contact','/refund-policy':'/refunds'})) {
    const res=await get(path);assert.equal(res.status,301,path);assert.equal(res.headers.get('location'),to);
  }
  for(const path of ['/category?c=//example.invalid','/product?slug=//example.invalid','/documentation?type=doc&slug=bad'])
    assert.equal((await get(path)).status,404);
});
test('no application routes, credentials, unpublished texts, downloads, webhooks or writes',async()=>{
  for(const path of ['/admin','/admin/index.html','/staff','/account','/dashboard/buyer.html','/cart','/cart.html','/checkout','/checkout.html',
    '/js/store.js','/js/checkout.js','/auth','/auth.html','/wishlist','/api','/api/v1.php','/api/v2/store/checkout',
    '/api/v2/webhooks/tebex','/api/v2/auth/session','/api/v2/account/orders','/api/v2/admin','/download','/products/not-listed','/terms',
    '/privacy','/refunds','/images/products/item.jpg','/images/photos/police.jpg','/css/identity.css','/uploads/','/.dev.vars',
    '/apps/store/app.json','/apps/hosts.mjs','/docs/project/KWELQ_FOUNDATION.md',
    '/worker.ts','/catalogue.ts','/free.ts','/resources/qb-inventory','/resources/dxdiscord','/inventory.json','/storefront-local/inventory.json','/database.sql','/config.php','/wrangler.jsonc','/docs/project/MANUAL_SETUP.md','/storefront-local/standalone.css']) {
    assert.equal((await get(path)).status,404,path);
  }
  for(const method of ['PUT','POST','PATCH','DELETE','OPTIONS']) for(const path of ['/','/store','/api/v2/webhooks/tebex','/checkout'])
    assert.equal((await get(path,method)).status,405);
});

test('owner selection, release, community credit and licence links are exact',async()=>{
  const read=async path=>(await get(path)).text();
  const free=await read('/c/free-assets');
  assert.match(await read('/'),/Featured free resource/);
  assert.equal(freeResources.length,2);
  const pages=[];
  for(const entry of freeResources){
    const url='/resources/'+entry.slug;
    assert.ok(free.includes('href="'+url+'"'));
    const html=await read(url);
    for(const s of [entry.credit,entry.licence,entry.compatibility,'SoftwareSourceCode']) assert.ok(html.includes(s));
    pages.push(html);
  }
  for(const url of approvedLinks) assert.ok(pages.join('').includes('href="'+url+'"'));
  assert.match(pages[0],/observe mode/);
  assert.match(pages[1],/Community fork/);
  assert.doesNotMatch(free,/dxdiscord|qb-inventory|Essential-HUD|fivem-artifacts-db/);
  assert.match(await read('/store?kind=free&framework=qbox&q=phone'),/Employment for LB Phone/);
  assert.doesNotMatch(await read('/store?kind=paid'),/Employment for LB Phone|Devyn Backitems/);
  assert.match(await read('/store?category=free-assets&q=GPL'),/Devyn Backitems/);
  assert.match(await read('/c/free-assets?framework=esx'),/No matching/);
  assert.match(await read('/services'),/New requests are closed/);
  assert.match(await read('/contact'),/www.tebex.io\/support/);
});

test('preserve the public N3X package IDs, cents and currency from 18 December',()=>{
  const prices=inventory.categories.flatMap(c=>c.products.map(p=>[p.packageId,p.priceCents,p.currency].join(':'))).sort().join(',');
  assert.equal(createHash('sha256').update(prices).digest('hex'),'05e26efa741f7ee05e64eaeda7625a3d97d3a33a50141acfb30e75e72ef3cc78');
});

test('closed store bundle excludes paid inventory, other applications and private routes',async()=>{
  const result=await build({entryPoints:[store.entry],bundle:true,platform:'browser',format:'esm',
    target:'es2022',metafile:true,write:false});
  const sources=Object.keys(result.metafile.inputs).map(path=>path.replaceAll('\\','/'));
  for (const path of sources.filter(path=>!path.startsWith('node_modules/'))) {
    assert.match(path,/^(apps\/store\/app\.json|storefront-local\/(worker|catalogue|free)\.ts|worker\/src\/domain\/(catalogue|seo|sanitize|resources)\.ts)$/);
  }
  const code=result.outputFiles[0].text;
  assert.ok(code.includes(base));
  assert.equal(listings.length,0);
  for (const product of inventory.categories.flatMap(c=>c.products)) {
    assert.ok(!code.includes(String(product.packageId)));
  }
  assert.doesNotMatch(code,/\/api\/v2\/|COMMERCE_ENABLED|TEBEX_WEBHOOK_SECRET|SESSION_SECRET/);
});

test('observations cannot authorise sales, inject destinations or silently drop duplicates',()=>{
  const group=inventory.categories[0], first=group.products[0];
  const sample=(...products)=>({...inventory,categories:[{...group,products}]});
  assert.deepEqual(reviewed(inventory,'n3x.tebex.io'),[]);
  assert.throws(()=>drafts(sample(first,first)));
  for (const changes of [{url:first.url+'1'},{url:first.url+'?tracking=x'},{rights:'approved'},
    {url:first.url.replace('n3x.', 'other.')},{images:['https://example.invalid/x']},
    {priceCents:1.2},{priceCents:-1},{priceCents:0},{currency:'EUR'},{rightsReview:'unused'}])
    assert.throws(()=>drafts(sample({...first,...changes})));
  const partial=drafts(sample({...first,priceCents:null,title:null,images:[],url:null}))[0];
  assert.equal(partial.price,'Price pending');
  assert.ok(['title','images','url','priceCents'].every(k=>partial.gaps.includes(k)));
  assert.doesNotMatch(JSON.stringify(drafts(inventory)),/https?:|cloudfront/);
});

test('all observed packages have local-only details, category and search, without offers or checkout',async t=>{
  const review=await local(0,true);
  t.after(()=>review.close());
  const read=async path=>{
    const res=await globalThis.fetch(review.origin+path);
    assert.equal(res.status,200,path);
    assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');
    const html=await res.text();
    assert.doesNotMatch(html,/n3x\.tebex|cloudfront|\/package\/|\/checkout|\/account|\/cart|\/download|"Offer"|"Product"|View on Tebex/i);
    return html;
  };
  const all=await read('/store?kind=paid');
  const closed=await (await get('/store')).text();
  const records=drafts(inventory);
  assert.equal(records.length,29);
  for (const id of ['7147700','7147731']) assert.equal(records.find(p=>p.slug==='n3x-'+id).price,'USD 14.99');
  const hud=await read('/store?kind=paid&category=scripts&framework=qbcore&q=HUD');
  assert.match(hud,/Packman HUD/);
  assert.doesNotMatch(hud,/ShieldX|Devyn Backitems/);
  assert.match(await read('/store?framework=standalone&q=FPS'),/FPS Boost/);
  assert.match(await read('/store?kind=paid&framework=qbox'),/No matching/);
  assert.equal((all.match(/<article>/g)||[]).length,records.length);
  assert.doesNotMatch(await read('/sitemap.xml'),/\/products\//);
  assert.doesNotMatch(closed,/\/products\/n3x-/);
  for(const {key} of inventory.categories){
    const html=await read('/c/'+key);
    for(const p of records) assert.equal(html.includes('href="/products/'+p.slug+'"'),p.category===key);
  }
  for(const p of records){
    const path='/products/'+p.slug;
    assert.equal((await get(path)).status,404);
    const html=await read(path);
    assert.ok(html.includes(p.price) && html.includes('Unavailable') && html.includes('unverified'));
    assert.equal(html.includes('Missing information'),p.gaps.length>0);
    assert.ok((await read('/store?q='+p.slug)).includes('href="'+path+'"'));
  }
  const compatible=records.find(p=>!p.gaps.includes('compatibility'));
  if(compatible) assert.ok((await read('/store?q='+encodeURIComponent(compatible.compatibility.slice(0,80))))
    .includes('href="/products/'+compatible.slug+'"'));
  for (const path of ['/inventory.json','/checkout','/account','/download','/api/v2/store/checkout'])
    assert.equal((await globalThis.fetch(review.origin+path)).status,404);
  assert.equal((await get('/store?review=true')).status,400);
});
test('query injection, duplicate fields and unsigned link overrides fail safely',async()=>{
  const r=await get('/store?q='+encodeURIComponent('"><script>alert(1)</script>'));
  const html=await r.text();assert.equal(r.status,200);assert.doesNotMatch(html,/<script>alert/);assert.match(html,/&lt;script&gt;/);
  for(const url of ['/store?category=unknown','/store?framework=bad','/store?kind=paid&kind=free','/store?kind=unknown','/store?q=a&q=b','/store?url=https://example.invalid','/store?q='+'a'.repeat(101),'/store?COMMERCE_ENABLED=true'])
    assert.equal((await get(url)).status,400);
});

// Entirely in memory. No real host is selected, queried or opened.
const host='synthetic-test-only.tebex.io';
const item={slug:'fixture',category:'scripts',title:'Local <fixture>',description:'Synthetic </script> & text',packageId:'123',
  compatibility:'Standalone',priceCents:999,currency:'USD',
  url:'https://'+host+'/package/123',rightsReview:'TEST-only',deliveryReview:'TEST-only',packageReview:'TEST-only'};
const record={host,ownerReview:'TEST-only',policyReview:'TEST-only',sellerReview:'TEST-only',products:[item]};
test('absent or mismatched review and ambiguous product links stay hidden',()=>{
  assert.deepEqual(listings,[]);
  assert.deepEqual(reviewed(record,null),[]);
  assert.deepEqual(reviewed(record,'other.tebex.io'),[]);
  assert.deepEqual(reviewed(record,host),[item]);
  for(const key of Object.keys(record))assert.deepEqual(reviewed({...record,[key]:undefined},host),[]);
  for(const key of Object.keys(item))assert.deepEqual(reviewed({...record,products:[{...item,[key]:undefined}]},host),[]);
  for(const url of ['http://'+host+'/package/123','https://'+host+'.invalid/package/123','https://'+host+'@other.invalid/package/123',
    item.url+'?next=anything',item.url+'#x',item.url+'4','javascript:alert(1)','https://'+host+'/checkout','https://pay.tebex.io/anything'])
    assert.deepEqual(reviewed({...record,products:[{...item,url}]},host),[]);
  assert.deepEqual(reviewed({...record,products:[item,item]},host),[]);
});
test('synthetic link renders only on its matching product and escapes text in memory',async()=>{
  const result=await build({entryPoints:['storefront-local/worker.ts'],bundle:true,format:'esm',platform:'browser',write:false,
    plugins:[{name:'test-only',setup(b){b.onLoad({filter:/catalogue\.ts$/},async args=>{
      if(!args.path.replaceAll('\\','/').endsWith('/storefront-local/catalogue.ts'))return;
      const {readFile}=await import('node:fs/promises');
      const source=await readFile(args.path,'utf8');
      return {loader:'ts',contents:source.replace('reviewed(null, null)','reviewed('+JSON.stringify(record)+','+JSON.stringify(host)+')')};
    });}}]});
  const app=(await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))).default;
  const read=async path=>(await app.request(new URL(path,'http://localhost').href)).text();
  const html=await read('/products/fixture');
  assert.ok(html.includes('href="'+item.url+'"'));assert.doesNotMatch(html,/<fixture>|Synthetic <\/script>/);
  assert.ok((await read('/store?q=fixture')).includes('href="/products/fixture"'));
  assert.ok((await read('/sitemap.xml')).includes('/products/fixture'));
  assert.ok(!(await read('/c/vehicles')).includes('/products/fixture'));
  assert.ok(!(await read('/store')).includes(item.url));
});
