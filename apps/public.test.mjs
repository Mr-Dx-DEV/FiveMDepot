// Exercise exactly the upload candidates in memory without replacing frozen outputs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {URL} from 'node:url';
import {runtime} from './local.mjs';
import {candidate,verifyClosedConfig} from './build.mjs';
import {targets,sha,screen} from './asset-policy.mjs';
import {publicMedia} from './public-media.mjs';

const origin=id=>'https://'+(id==='agency'?'':id+'.')+'kwelq.com';
const held=/employment|backitems|lb phone|\/admin|\/checkout|mailto:|\/api\/|syntheticInbox|TEST DATA|private_cv|fictionalPDF|%PDF-1|window\.(ownerSettings|projectsDesk|overviewDesk|recruitment|moderation|sampleFeedback|requestsDesk)|owner\.invalid|sample\.pdf|private_notes|brief_terms|projectStore|reviewDispatch/i;
test('only the approved footer contact is allowed in place of a private address',()=>{
  screen('>support@kwelq.com<','footer');
  for(const address of ['support2@kwelq.com','someone@kwelq.com','support@kwelq.com.other.net'])
    assert.throws(()=>screen('>'+address+'<','footer'));
});
test('single-package verification requires the full closed profile and keeps rejected values private',()=>{
  for(const id of targets){
    const raw=readFileSync(id==='preview'?'apps/preview.jsonc':'apps/'+id+'/wrangler.jsonc','utf8');
    const config=JSON.parse(raw);
    verifyClosedConfig(id,raw);
    const changes=[
      {workers_dev:true},{preview_urls:true},{routes:['fixture.invalid']},{main:'other.js'},
      {vars:{test:'synthetic-private'}},{services:[]},{d1_databases:[]},{r2_buckets:[]},
      {assets:{...config.assets,run_worker_first:false}},{assets:{...config.assets,directory:'other'}},
      {build:{...config.build,cwd:'other'}},{build:{command:'other'}}
    ];
    for(const change of changes)assert.throws(()=>verifyClosedConfig(id,JSON.stringify({...config,...change})),
      {message:'Closed configuration required for '+id});
    assert.throws(()=>verifyClosedConfig(id,'synthetic-private'),{message:'Invalid configuration for '+id});
  }
});
const all=new Map(),links=new Set();
const legacyBrand=/\b(?:five|5)[\s._-]*m[\s._-]*depot|storefront-local|N3X Store/i;
const siteNames={agency:'Kwelq Technology Agency',store:'Kwelq Store',docs:'Kwelq Docs',support:'Kwelq Support'};
for(const id of targets)test('closed build and routes · '+id,async t=>{
  const config=JSON.parse(readFileSync(id==='preview'?'apps/preview.jsonc':'apps/'+id+'/wrangler.jsonc','utf8'));
  assert.equal(config.main,'dist/index.js');
  assert.equal(config.workers_dev,false);
  assert.equal(config.preview_urls,false);
  assert.deepEqual(config.assets,{binding:'ASSETS',directory:'dist/assets',run_worker_first:true,html_handling:'none',not_found_handling:'none'});
  for(const key of ['routes','d1_databases','services','vars','kv_namespaces','r2_buckets'])assert.ok(!config[key]);
  const files=await candidate(id),manifest=files.get('sha256.json');
  assert.equal((await candidate(id)).get('sha256.json'),manifest);
  const expected=id==='preview'?[...new Set(Object.values(publicMedia).flat())]:publicMedia[id];
  assert.deepEqual([...files.keys()].sort(),['index.js','sha256.json','assets/site.js','assets/site.css','assets/appearance.js',...expected.map(x=>'assets/'+x)].sort());
  const hashes=JSON.parse(manifest);
  for(const [path,data] of files){
    if(path==='sha256.json')continue;
    screen(data,path);
    assert.equal(hashes[path],sha(data));
    if(/\.(?:js|css)$/.test(path))assert.doesNotMatch(String(data),legacyBrand);
    if(/\.(css|js)$/.test(path))assert.ok(!held.test(String(data)),path);
  }
  const mf=await runtime(id,files.get('index.js'),{},0,files);
  t.after(()=>mf.dispose());
  const host=origin(id);
  async function read(path,status=200,method='GET'){
    const r=await mf.dispatchFetch(host+path,{method,redirect:'manual'});
    assert.equal(r.status,status,id+path);
    for(const [name,value] of Object.entries({'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','x-frame-options':'DENY'}))assert.equal(r.headers.get(name),value);
    assert.equal(r.headers.has('set-cookie'),false);
    for(const part of ["frame-ancestors 'none'","default-src 'none'","script-src 'self'","form-action 'self'"])assert.ok(r.headers.get('content-security-policy').includes(part));
    return r.text();
  }
  t.diagnostic('manifest '+sha(manifest));
  if(id==='preview'){
    for(const p of ['/','/agency/','/agency/site.css','/store/','/docs/','/support/','/store/n3x.webp','/admin'])await read(p,403);
    await read('/agency/',403,'POST');
    return;
  }
  assert.match(await read('/robots.txt'),/Disallow: \//);
  const xml=await read('/sitemap.xml');
  assert.doesNotMatch(xml,legacyBrand);
  assert.ok(!held.test(xml));
  const pages=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.ok(pages.includes(host+'/'));
  for(const address of pages){
    assert.ok(address.startsWith(host+'/')&&!all.has(address));
    const html=await read(address.slice(host.length));
    assert.doesNotMatch(html,legacyBrand);
    assert.ok(html.includes(' · '+siteNames[id]+'</title>'));
    assert.ok(html.includes('property="og:site_name" content="'+siteNames[id]+'"'));
    assert.ok(html.includes('property="og:url" content="'+address+'"'));
    assert.ok(html.includes('>Kwelq Store</a>'));
    for(const target of Object.keys(siteNames))assert.ok(html.includes('data-site="'+target+'" href="'+origin(target)+'/"'));
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1,address);
    assert.ok(html.includes('rel="canonical" href="'+address+'"'));
    assert.ok(!held.test(html),address);
    const schema=html.match(/<script type="application\/ld\+json">(.*?)<\/script>/);
    if(address===host+'/'){
      if(id==='agency'||id==='store'){
        assert.equal((html.match(/name="rating"/g)??[]).length,5);
        assert.match(html,/disabled data-submit-review/);
        assert.doesNotMatch(html,/kq-opinion|kq-stats|aggregateRating|verified (purchase|service)/i);
        assert.equal((html.match(/<option value="\/products\//g)??[]).length,0);
        await read('/reviews',404);
        await read('/reviews.js',404);
      }
      if(id==='store'){
        assert.match(html,/N3X game resources/);
        assert.match(html,/aria-label="Kwelq Store home"/);
        assert.doesNotMatch(html,/n3x\.webp|kq-landscape|<img\b/);
        assert.doesNotMatch(String(files.get('assets/site.css')),/n3x\.webp/);
        assert.equal(files.has('assets/n3x.webp'),false);
        await read('/n3x.webp',404);
      }
      const website=JSON.parse(schema[1]);
      assert.equal(website['@type'],'WebSite');
      assert.equal(website.url,address);
      assert.equal(website.name,siteNames[id]);
      assert.deepEqual(Object.keys(website).sort(),['@context','@type','description','name','url']);
    }else assert.equal(schema,null);
    assert.ok(!/<form[^>]+method="post"|<script(?! src="\/(?:site|appearance)\.js")/i.test(html.replace(schema?.[0]??'','')));
    assert.ok(html.includes('<script src="/appearance.js"></script>'));
    assert.ok(html.includes('>support@kwelq.com<'));
    assert.doesNotMatch(html.replaceAll('support@kwelq.com','').replaceAll('name@example.com',''),/[\w.%+-]+@[\w.-]+\.(com|net|org)\b/i);
    all.set(address,html);
    for(const [,href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)){
      if(href==='https://www.tebex.io/support')continue;
      links.add(new URL(href,address).href);
    }
  }
  t.diagnostic(pages.length+' sitemap routes');
  for(const path of ['/site.js','/site.css','/appearance.js','/favicon.svg',...expected.map(x=>'/'+x)])await read(path);
  for(const path of ['/admin','/overview','/projects','/owner.js','/shell.js','/owner.css','/applications','/recruitment','/sample.pdf','/cv/1','/api','/account','/checkout','/auth','/private','/inventory.json','/sha256.json','/index.js','/wrangler.jsonc','/employment.webp','/backitems.webp','/hero-city.jpg','/portfolio/employment','/products/employment-lb-phone','/products/devyn-backitems','/resources/employment-lb-phone','/resources/devyn-backitems'])await read(path,404);
  for(const path of ['/','/contact','/quote','/applications','/reviews','/admin','/upload','/site.js'])await read(path,405,'POST');
  assert.equal((await mf.dispatchFetch('https://unknown.invalid/')).status,404);
  if(id==='docs'||id==='support'){
    await read('/search?q=a&q=b',400);
    await read('/search?q='+'x'.repeat(81),400);
    const html=await read('/search?q=%22%3Cem%3E');
    assert.ok(html.includes('&quot;&lt;em&gt;'));
  }
  for(const path of ['/requests','/requests.js','/requests.css','/meetings','/tickets']){
    await read(path,404);
    await read(path,405,'POST');
  }
  if(id==='docs'){
    assert.match(await read('/search?q=player+identifiers'),/id="query-summary"[^>]*>1 result [^]*?href="\/troubleshooting"/);
    assert.match(await read('/search?q=permissions+order'),/id="query-summary"[^>]*>1 result [^]*?href="\/compatibility"/);
    for(const slug of ['installation','compatibility','configuration','troubleshooting','versions']){
      const html=await read('/'+slug);
      assert.match(html,/aria-label="Breadcrumb"/);
      assert.match(html,/aria-label="On this page"/);
      const fields=JSON.parse(html.match(/<pre><code>([^<]+)<\/code><\/pre>/)[1]);
      assert.ok(Object.keys(fields).length>=5&&Object.values(fields).every(v=>v===''));
    }
  }
  if(id==='support'){
    assert.match(await read('/search?q=resource+crashes'),/href="\/faq"/);
    assert.match(await read('/search?q=meeting'),/href="\/agency"/);
  }
  if(id==='store'){
    const catalogue=await read('/store');
    assert.match(catalogue,/18 categories/);
    assert.doesNotMatch(catalogue,/data-item=|Paid package|Third-party resource/);
    assert.match(await read('/store?q=redm+wagons'),/1 category</);
    assert.match(await read('/store?game=redm&category=vehicles'),/No matching categories/);
    assert.match(await read('/c/scripts'),/id="category-scripts" name="game-category" open/);
    assert.match(await read('/store?q=%22%3Cem%3E'),/value="&quot;&lt;em&gt;"/);
    for(const filter of ['q=a&q=b','game=other','sort=rating','min=-1','page=0','review=true','q='+'a'.repeat(101)])
      await read('/store?'+filter,400);
    await read('/store?kind=free&framework=qbox');
    await read('/store?framework=unknown',400);
    for(const [from,to] of [['/category?c=script','/c/scripts'],['/contact',origin('support')+'/'],['/documentation.html?slug=product-details',origin('docs')+'/compatibility'],['/services',origin('agency')+'/services/games']]){
      const r=await mf.dispatchFetch(host+from,{redirect:'manual'});
      assert.equal(r.status,301);
      assert.equal(r.headers.get('location'),to);
    }
  }
});
test('all internal links and section targets resolve without making network requests',t=>{
  assert.ok(all.size>0&&links.size>0);
  for(const href of links){
    const dest=new URL(href),fragment=dest.hash.slice(1);
    dest.hash='';
    assert.ok(all.has(dest.href),href);
    if(fragment)assert.ok(all.get(dest.href).includes('id="'+fragment+'"'),href);
  }
  t.diagnostic(all.size+' pages / '+links.size+' unique links');
});
