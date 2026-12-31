/* global fetch */
import assert from 'node:assert/strict';
import {URL} from 'node:url';
import {readFileSync} from 'node:fs';
import {after,before,test} from 'node:test';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {local} from './local.mjs';
import {games} from './categories.mjs';
import {reviewPanel} from './reviews.mjs';
import {isAllowed} from '../scripts/asset-policy.mjs';

let server;
before(async()=>{ server=await local(8866); });
after(()=>server?.close());

async function page(path) {
  const response = await fetch(server.origin+path,{redirect:'error'});
  assert.equal(response.status,200,path);
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  assert.match(response.headers.get('content-security-policy'),/script-src 'self'/);
  const html = await response.text();
  const {document:d} = parseHTML(html);
  assert.equal(d.querySelectorAll('main h1').length,1);
  if (path.startsWith('/store/')) {
    assert.equal(d.querySelectorAll('form,dialog,.resource,.n3xdir-row,[download],a[href^="http"]').length,0,path);
    assert.doesNotMatch(html,/aggregateRating|reviewCount|"@type":"Product"|github\.com|tebex\.io|Employment for LB Phone|Devyn Backitems/i);
    assert.match(d.querySelector('main').textContent,/purchases are closed|purchases and downloads are closed/i);
  }
  return d;
}

test('both homepages include native FAQ, support and an honest review state',async()=>{
  for (const path of ['/agency/','/store/']) {
    const d = await page(path);
    assert.ok(d.querySelectorAll('main details summary').length>=3);
    assert.match(d.querySelector('.kq-reviews').textContent,/No verified reviews/);
    assert.ok(d.querySelector('main a[href^="/support/"]'));
  }
});

test('all game links resolve to their own complete, empty category set',async()=>{
  const home = await page('/store/');
  const cards = [...home.querySelectorAll('#games nav a')];
  assert.equal(cards.length,Object.keys(games).length);
  assert.deepEqual(games.fivem[1],['Maps','Scripts','Vehicles','Clothing','Free items']);
  assert.ok(games.redm[1].includes('Wagons') && !games.redm[1].includes('Vehicles'));
  for (const card of cards) {
    const [name,labels] = games[card.dataset.game];
    const d = await page(card.getAttribute('href'));
    assert.equal(d.querySelector('h1').textContent,name+' categories');
    const items = [...d.querySelectorAll('.kq-options details')];
    assert.deepEqual(items.map(item=>item.querySelector('strong').textContent),labels);
    for (const item of items) {
      assert.equal(item.querySelector('summary span').textContent,'0 items');
      assert.match(item.querySelector('p').textContent,/No listings/);
    }
  }
});

test('old catalogue, search and resource paths have no purchase or inventory surface',async()=>{
  for (const path of ['store','free','games/fivem','games/redm','c/scripts','search?q=phone','resources/devyn-backitems','free/resource/183337178']) {
    await page('/store/'+path);
  }
  for (const path of ['site.js','classic.js','network.js']) {
    const r = await fetch(server.origin+'/store/'+path);
    assert.equal(r.status,200);
    assert.doesNotMatch(await r.text(),/n3xWorkbench|Employment for LB Phone|Devyn Backitems|tebex\.io/);
  }
});

test('preview stays closed to crawlers and serves no public sitemap',async()=>{
  for (const site of ['agency','store','support','docs']) {
    const prefix = server.origin+'/'+site+'/';
    const robots = await fetch(prefix+'robots.txt');
    assert.equal(robots.status,200);
    assert.match(await robots.text(),/User-agent: \*\s+Disallow: \/\s*$/i);
    assert.equal((await fetch(prefix+'sitemap.xml')).status,404);
  }
});

test('the former case study, navigation, search and client carry no Employment promotion',async()=>{
  for (const path of ['portfolio/employment','employment.webp']) {
    assert.equal((await fetch(server.origin+'/agency/'+path)).status,404);
  }
  for (const path of ['','portfolio','search','search?q=employment','site.js','site.css']) {
    const r = await fetch(server.origin+'/agency/'+path);
    assert.equal(r.status,200);
    assert.doesNotMatch(await r.text(),/employment|selected work|backitems|read the study|lb phone|first paycheck/i);
  }
});

test('held resources are absent from docs, help, search and related scripts',async()=>{
  for (const path of ['docs/products/employment-lb-phone','docs/products/devyn-backitems','docs/__guide.js','support/__guide.js']) {
    assert.equal((await fetch(server.origin+'/'+path)).status,404,path);
  }
  for (const path of ['docs/','docs/products','docs/versions','docs/search?q=phone','support/products','support/agency','support/site.js','docs/site.js']) {
    const r=await fetch(server.origin+'/'+path);
    assert.equal(r.status,200,path);
    assert.doesNotMatch(await r.text(),/employment|backitems|lb phone/i);
  }
});

test('developer applications and review submissions stay closed in each workspace',async()=>{
  for (const site of ['agency','store']) {
    const d = await page('/'+site+'/');
    const section=d.querySelector('#developers');
    assert.match(section.textContent,/Applications are closed/);
    assert.ok(section.querySelector('input[type=file][disabled]'));
    assert.ok(section.querySelector('input[type=url]:not([required])'));
    assert.equal(section.querySelectorAll('[data-field][type=url]').length,3);
    assert.ok(section.querySelector('input[data-field=rosterConsent][type=checkbox][required]'));
    assert.ok(section.querySelector('select[data-field=availability]'));
    assert.ok(section.querySelector('textarea[data-field=introduction]'));
    const options=section.querySelector('[data-field=specialization]').textContent;
    assert.match(options,site==='agency'?/Web applications/:/FiveM scripting/);
    assert.doesNotMatch(options,site==='agency'?/FiveM scripting/:/Web applications/);
    assert.ok(!section.querySelector('form,[name],input[type=submit]'));
    assert.ok(section.querySelector('button[disabled]'));
    assert.ok(d.querySelector('#reviews button[disabled]'));
    assert.doesNotMatch(d.querySelector('#reviews').textContent,/TEST DATA/);
    assert.ok(!d.querySelector('a[href*="/admin"]'));
  }
  const contact=await page('/agency/contact');
  assert.match(contact.querySelector('#meeting').textContent,/Booking unavailable/);
  assert.ok(!contact.querySelector('form,a[href^="tel:"],a[href^="mailto:"]'));
});

test('agency enquiries have an optional email and no delivery fields',async()=>{
  const quote=await page('/agency/quote');
  const form=quote.querySelector('.draft');
  assert.ok(form.querySelector('input[type=email]:not([required])'));
  assert.match(form.querySelector('input[type=email]').parentElement.textContent,/optional/);
  assert.equal(form.querySelectorAll('[name],[type=submit]').length,0);
  assert.match(form.querySelector('select').textContent,/Other need or problem/);
  assert.ok((await page('/agency/contact')).querySelector('.kq-enquiry a[href="/agency/quote"]'));
});

test('a private 1,029-row review fixture fits 206 pages with no personal identities',()=>{
  // Internal layout markers only. No fixture data is imported by the preview.
  const rows=Array.from({length:1029},(_,i)=>({text:'TEST DATA · layout marker '+i,eligible:true,state:'approved',score:4,title:'TEST DATA service',display:'TEST DATA alias'}));
  const seen=[];
  for (let page=1;page<=206;page++) {
    const section=parseHTML(reviewPanel({page,pages:206,total:1029,average:4,counts:[0,0,0,1029,0],items:rows.slice((page-1)*5,page*5)})).document;
    const quotes=section.querySelectorAll('blockquote');
    assert.ok(quotes.length<=5);
    seen.push(...[...quotes].map(el=>el.textContent));
    assert.equal(section.querySelectorAll('nav a').length,page===1||page===206?1:2);
  }
  assert.deepEqual(seen,rows.map(row=>row.text));
  assert.throws(()=>reviewPanel({items:[{verified:false,text:'TEST DATA'}]}));
  assert.doesNotMatch(reviewPanel({items:[{...rows[0],text:'TEST DATA <b>text</b>'}],total:1,average:4,counts:[0,0,0,1,0]}),/<b>/);
});

test('106 pages stay noindex, with accurate discovery metadata on 22 distinct previews',async()=>{
  const files = JSON.parse(readFileSync('.wrangler/km03-refresh/handoff/review/input/files.json','utf8'));
  const unique = {title:new Set(),description:new Set(),canonical:new Set()};
  let total = 0, homes = 0;
  for (const [key,{mime}] of Object.entries(files)) {
    if (!/^(agency|store)\//.test(key) || mime!=='text/html' || key.endsWith('404.html') || key==='agency/portfolio/employment') continue;
    total++;
    const d = await page('/'+key);
    assert.equal(d.querySelectorAll('title').length,1);
    assert.equal(d.querySelectorAll('meta[name=description]').length,1);
    assert.match(d.querySelector('meta[name=robots]').content,/noindex.*nofollow/);
    const [site,...parts] = key.split('/');
    const path = parts.join('/');
    const eligible = site==='agency' ? /^(?:|about|services(?:\/[^/]+)?|blog(?:\/[^/]+)?)$/.test(path)
      : !path || Object.keys(games).some(id=>path==='free/'+id);
    const ld = d.querySelectorAll('script[type="application/ld+json"]');
    assert.equal(ld.length,Number(eligible),key);
    assert.equal(d.querySelectorAll('link[rel=canonical]').length,Number(eligible),key);
    if (!eligible) {
      assert.equal(d.querySelectorAll('meta[property^="og:"]').length,0,key);
      continue;
    }
    const canonical = (site==='store'?'https://store.kwelq.com/':'https://kwelq.com/')+path;
    assert.equal(d.querySelector('link[rel=canonical]').href,canonical);
    const description = d.querySelector('meta[name=description]').content;
    for (const [name,value] of Object.entries({title:d.title,description,url:canonical})) {
      assert.ok(value);
      assert.equal(d.querySelector('meta[property="og:'+name+'"]').content,value,key);
    }
    unique.title.add(d.title);
    unique.description.add(description);
    unique.canonical.add(canonical);
    const schema = JSON.parse(ld[0].textContent);
    if (!path) {
      homes++;
      assert.equal(schema['@type'],'WebSite');
      assert.equal(schema.url,canonical);
    } else {
      assert.equal(schema['@type'],'BreadcrumbList');
      assert.equal(schema.itemListElement.at(-1).item,canonical);
      assert.ok(schema.itemListElement.every((it,i)=>it.position===i+1 && it.name));
    }
  }
  assert.equal(total,106);
  assert.equal(homes,2);
  for (const set of Object.values(unique)) assert.equal(set.size,22);
});

test('guide search uses current titles and never lists held products',async()=>{
  const docs=await page('/docs/');
  assert.equal(docs.querySelectorAll('.kq-index a').length,5);
  const results=await page('/docs/search?q=crash');
  const target=results.querySelector('.kq-results a').getAttribute('href');
  assert.equal(target,'/docs/troubleshooting');
  const guide=await page(target);
  assert.equal(guide.querySelectorAll('fieldset label input[type=checkbox]').length,3);
  assert.equal(guide.querySelectorAll('fieldset input[name]').length,0);
  const enquiry=await page('/agency/search?q=enquiry');
  assert.ok(enquiry.querySelector('main a[href="/agency/quote"]'));
  for(const path of ['/support/','/support/faq','/support/knowledge','/support/products']){
    assert.doesNotMatch((await page(path)).querySelector('main').textContent,/resources link to|free resources on|find dependencies and troubleshoot/i);
  }
});

test('guide search preserves literal punctuation in the accessible result summary and input',async()=>{
  const query='Tools & "guides" <check> $&';
  const result=await page('/docs/search?q='+encodeURIComponent(query));
  assert.equal(result.querySelector('input[name=q]').getAttribute('value'),query);
  assert.equal(result.querySelector('#query-summary bdi').textContent,query);
  assert.equal(result.querySelectorAll('.kq-results a').length,0);
  assert.match(result.querySelector('.kq-results').textContent,/No matches/);
});

test('the four-site local draft has intact internal links and defensive headers',async()=>{
  const files=JSON.parse(readFileSync('.wrangler/km03-refresh/handoff/review/input/files.json','utf8'));
  const pages=new Map(),links=new Set();
  for(const [key,file] of Object.entries(files)){
    if(!/^(agency|store|docs|support)\//.test(key)||file.mime!=='text/html'||key.endsWith('404.html'))continue;
    const r=await fetch(server.origin+'/'+key,{redirect:'manual'});
    if(['docs/products/employment-lb-phone','docs/products/devyn-backitems','agency/portfolio/employment'].includes(key)){
      assert.equal(r.status,404,key);continue;
    }
    assert.equal(r.status,200,key);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.equal(r.headers.get('x-content-type-options'),'nosniff');
    assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    assert.equal(r.headers.has('set-cookie'),false);
    assert.match(r.headers.get('x-robots-tag'),/noindex/);
    const policy=r.headers.get('content-security-policy');
    for(const directive of ["default-src 'none'","frame-ancestors 'none'","script-src 'self'","object-src 'none'","form-action 'self'"]) assert.ok(policy.includes(directive));
    const text=await r.text();
    assert.doesNotMatch(text,/employment-lb-phone|devyn-backitems|employment\.webp|backitems\.webp/i);
    const {document:d}=parseHTML(text);
    pages.set('/'+key,d);
    for(const a of d.querySelectorAll('a[href]')){
      const u=new URL(a.getAttribute('href'),r.url);
      if(u.origin!==server.origin){
        assert.equal(u.origin,'https://www.tebex.io');continue;
      }
      links.add(u.pathname+u.hash);
    }
  }
  for(const link of links){
    const [path,id]=link.split('#');
    assert.ok(pages.has(path),link);
    if(id)assert.ok(pages.get(path).getElementById(id),link);
  }
  assert.equal(pages.size,124);
  assert.equal(links.size>150,true);
});

test('the review files stay outside the FiveMDepot asset policy',()=>{
  for (const file of ['local.mjs','categories.mjs','render.mjs','site.css','motion.js','test.mjs','metadata.mjs','browser.mjs','audit.mjs','guides.mjs','guides.css','showcase.js','storefront.css','enquiry.mjs','brand/kq-light.svg','brand/index.html']) {
    assert.equal(isAllowed('kwelq-visual/'+file),false);
  }
});
