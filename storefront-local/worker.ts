// Standalone catalogue. No application router, storage, session or scheduled handler.
import { Hono } from 'hono';
import { z } from 'zod';
import { escapeHtml as esc } from '../worker/src/domain/sanitize';
import { headHtml, robotsTxt, sitemapXml, breadcrumbJsonLd, collectionJsonLd, truncate } from '../worker/src/domain/seo';
import { resources } from '../worker/src/domain/resources';
import { listings, sections, type Draft, type Listing } from './catalogue';
import { freeResources, type FreeResource } from './free';
import store from '../apps/store/app.json';

const { origin, brand: siteName } = store;
const app = new Hono<{Bindings: {ASSETS: Fetcher}}>();
const guides = resources.map(g => ({...g, article: g.path + '/' + g.slug}));
const categories = sections.map(([slug,name]) => ({slug,name,path:'/c/'+slug}));
declare const __N3X_DRAFTS__: Draft[];
const reviewing = typeof __N3X_DRAFTS__ !== 'undefined';
type Product = Listing | Draft;
const catalogue: Product[] = reviewing ? __N3X_DRAFTS__ : listings;
const route = (p: Product) => '/products/' + p.slug;
const freeRoute = (p:FreeResource) => '/resources/'+p.slug;
const sitemap = ['/', '/store', '/server-packs', '/services', '/contact', ...categories.map(c => c.path),
  ...freeResources.map(freeRoute),
  ...guides.flatMap(g => [g.path,g.article]), ...(reviewing ? [] : listings.map(route))];
const parameters = z.strictObject({
  q: z.string().trim().max(100).optional(), search: z.string().trim().max(100).optional(),
  kind:z.enum(['all','free','paid']).optional(),
  framework:z.enum(['all','qbcore','qbox','esx','standalone']).optional(),
  category: z.string().max(100).optional(), c: z.string().max(100).optional(),
  type: z.string().max(20).optional(), slug: z.string().max(200).optional(), product: z.string().max(200).optional(),
});

app.use('*', async (c,next) => {
  c.header('Content-Security-Policy', "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
  c.header('X-Content-Type-Options','nosniff');
  c.header('Referrer-Policy','no-referrer');
  c.header('X-Frame-Options','DENY');
  c.header('Cache-Control','no-store');
  c.header('X-Robots-Tag','noindex, nofollow');
  if (!['GET','HEAD'].includes(c.req.method)) return c.text('Method not allowed',405,{Allow:'GET, HEAD'});
  await next();
});
app.onError((_,c) => c.text('Catalogue unavailable',503));
app.get('/robots.txt', c => c.text(robotsTxt(false,origin)));
app.get('/sitemap.xml', c => c.body(sitemapXml(sitemap.map(path => ({loc:origin+path}))),200,{'Content-Type':'application/xml; charset=utf-8'}));

// The local asset service exposes only scripts/asset-policy.mjs entries.
for (const pattern of ['/css/*','/images/photos/*','/favicon.svg']) {
  app.get(pattern, async c => {
    const asset = await c.env.ASSETS.fetch(new Request(origin+c.req.path));
    if (!asset.ok || !asset.body) return c.notFound();
    return c.body(asset.body,200,{'Content-Type':asset.headers.get('Content-Type')!});
  });
}

const brand = '<a class="logo" href="/" aria-label="'+esc(siteName)+' home"><span class="logo-mark" aria-hidden="true">' +
  '<svg viewBox="0 0 40 40"><path d="M11 29V12l9 7 9-7v17" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
  '<span class="logo-text">'+esc(siteName)+'</span></a>';
const link = (href:string,label:string) => '<a href="'+esc(href)+'">'+esc(label)+'</a>';
const nav = '<header class="mast container">'+brand+'<nav aria-label="Main">'+link('/store','Store')+link('/c/free-assets','Free resources')+link('/services','Services')+link('/docs','Guides')+link('/contact','Contact')+'</nav></header>';
const footer = '<footer class="end container"><div>'+brand+'<p>Independent of Rockstar Games and Cfx.re.</p></div><nav aria-label="Footer">'+
  link('/store','Catalogue')+link('/c/free-assets','Free resources')+link('/services','Services')+guides.map(g=>link(g.path,g.label)).join('')+link('/contact','Contact')+'</nav></footer>';
const tiles = categories.map(c => '<a class="tile" href="'+c.path+'"><img width="640" height="400" alt="" src="/images/photos/'+(c.slug==='props'?'hero-city':c.slug)+
  '-640.jpg"><span>'+esc(c.name)+'<b aria-hidden="true">↗</b></span></a>').join('');
const grid = '<div class="tiles">'+tiles+'</div>';
const intro = '<section class="banner"><div class="container"><p class="kicker">FiveM resource store</p>'+
  '<h1>Build your <span>FiveM server</span></h1><p>Explore scripts, props, vehicles and maps for your next server build.</p>'+
  '<a class="btn btn-primary btn-lg" href="/store">Browse the store <span aria-hidden="true">→</span></a></div></section>';
const pause = '<p class="availability">'+(reviewing ? 'Local N3X review · All purchases disabled. Package details are seller claims pending owner verification.' :
  'The store is closed for purchases. You can still browse categories and read the guides.')+'</p>';

function page(path:string,title:string,description:string,content:string,ld:object[] = [],type:'article'|'website'|'product'='website') {
  const name = title+' — '+siteName;
  // The frozen shared helper has a fixed site name. Override only that static tag here.
  const tags = headHtml({title:name,description:truncate(description),canonical:origin+path,ogType:type,
    image:origin+'/images/photos/hero-city.jpg',robots:'noindex, nofollow',jsonLd:ld})
    .replace('<meta property="og:site_name" content="FiveMDepot">',()=>'<meta property="og:site_name" content="'+esc(siteName)+'">');
  return '<!doctype html><html lang="en" data-theme="dark" data-accent="crimson"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(name)+'</title>'+tags+
    '<link rel="icon" href="/favicon.svg">'+['store','design-system','standalone'].map(n=>'<link rel="stylesheet" href="/css/'+n+'.css">').join('')+
    '</head><body><a class="skip" href="#main">Skip to content</a>'+nav+'<main id="main">'+content+'</main>'+footer+'</body></html>';
}
const block = (title:string,body:string) => '<section class="container copy"><h1>'+esc(title)+'</h1>'+body+'</section>';
const status = (p:Product) => '<p class="review">'+esc('price' in p ? p.price : p.currency+' '+(p.priceCents/100).toFixed(2))+
  ' · '+esc(p.compatibility)+('price' in p ? ' · Unavailable' : '')+'</p>';
const rows = (items:Product[]) => items.map(p => '<article><h2>'+link(route(p),p.title)+'</h2>'+
  status(p)+'<p>'+esc(truncate(p.description))+'</p></article>').join('');
const byline = (r:FreeResource) => '<p class="review">'+(r.upstream?'Community fork':'Free resource')+
  ' · '+esc(r.credit)+' · '+esc(r.licence)+' · '+esc(r.compatibility)+'</p>';
const freeCard = (r:FreeResource) => '<article class="'+(r.slug==='employment-lb-phone'?'featured':'fork-card')+'">'+
  (r.slug==='employment-lb-phone'?'<strong>Featured free resource</strong>':'<strong>Community resource</strong>')+
  '<h2>'+link(freeRoute(r),r.title)+'</h2>'+byline(r)+'<p>'+esc(r.description)+'</p></article>';
const featured = freeResources.find(r=>r.slug==='employment-lb-phone');
function freePage(r:FreeResource) {
  const path=freeRoute(r);
  const repo='https://github.com/Mr-Dx-DEV/'+r.repository;
  const licence=repo+'/blob/'+(r.release??r.revision)+'/LICENSE';
  const source=r.release ? repo+'/releases/tag/'+r.release : repo+'/tree/'+r.revision;
  return page(path,r.title,r.description,block(r.title,link('/c/free-assets','Free resources')+byline(r)+
    '<p>'+esc(r.description)+'</p><h2>Requirements</h2><p>'+esc(r.requirements)+'</p>'+
    '<h2>Before installing</h2><p>'+esc(r.note)+'</p><nav class="sources" aria-label="GitHub sources">'+
    '<a class="btn btn-primary" href="'+esc(source)+'">'+(r.release?'View release '+esc(r.release):'View reviewed source')+' ↗</a>'+
    link(repo,'GitHub repository')+link(licence,r.licence+' licence')+
    (r.upstream?link('https://github.com/'+r.upstream,'Original project by '+r.credit):'')+'</nav>'),
    [breadcrumbJsonLd([{name:'Free resources',url:origin+'/c/free-assets'},{name:r.title,url:origin+path}]),
      {'@context':'https://schema.org','@type':'SoftwareSourceCode',name:r.title,description:r.description,
        url:origin+path,codeRepository:repo,license:licence,isAccessibleForFree:true}]);
}
function select(name:string,label:string,values:[string,string][],selected='all') {
  return '<select name="'+name+'" aria-label="'+label+'">'+values.map(([key,title])=>
    '<option value="'+esc(key)+'"'+(key===selected?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select>';
}
const normalize = (text:string)=>text.toLowerCase().replaceAll('qb-core','qbcore');
const help = [
  'Browse by category. Check individual listings for supported frameworks and dependencies before choosing a resource.',
  'Choose a category and search for your framework or resource name. Check the listing for the exact version you use.',
  'Compare the included scripts, maps and dependencies. Check whether the pack supports your framework and server version.',
  guides[3]!.body,
];

app.get('*', c => {
  const path = c.req.path;
  const query = parameters.safeParse(c.req.query());
  if (!query.success || Object.values(c.req.queries()).some(v => v?.length !== 1)) return c.text('Invalid query',400);
  const p = query.data;
  const q = p.q ?? p.search ?? '';
  const suffix = q ? '?q='+encodeURIComponent(q) : '';
  const aliases = new Map([['/index.html','/'],['/sitemap.php','/sitemap.xml'],['/support','/contact'],
    ['/server-packs.html','/server-packs'],['/free-assets.html','/c/free-assets'],['/pricing.html','/pricing'],
    ['/services.html','/services'],['/contact.html','/contact'],['/free-resources','/c/free-assets'],
    ['/welcome.html','/welcome'],['/refund','/refunds'],['/refund-policy','/refunds']]);
  const to = aliases.get(path);
  if (to) return c.redirect(to,301);
  if (path === '/shop.html' || path === '/shop' || path === '/category.html' || path === '/category') {
    const key = (p.c || p.category || 'all').toLowerCase();
    const slug = new Map([['script','scripts'],['prop','props'],['vehicle','vehicles'],['maps','mlos-maps'],['mlo','mlos-maps']]).get(key) ?? key;
    const target = slug === 'all' ? '/store' : categories.find(cat => cat.slug === slug)?.path;
    return target ? c.redirect(target+suffix,301) : c.notFound();
  }
  if (path === '/product' || path === '/product.html') {
    const slug = p.slug || p.product || '';
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? c.redirect('/products/'+slug,301) : c.notFound();
  }
  if (path === '/documentation' || path === '/documentation.html') {
    const guide = guides.find(g=>g.type===(p.type ?? 'doc'));
    return guide && (!p.slug || guide.slug===p.slug) ? c.redirect(p.slug ? guide.article : guide.path,301) : c.notFound();
  }
  if (path === '/') return c.html(page(path,'FiveM resources','Explore FiveM scripts, free GitHub resources, compatibility guides and development services.',
    intro+'<section class="container browse">'+(featured?freeCard(featured):'')+
      '<h2>Browse by category</h2>'+grid+(reviewing || !listings.length ? pause : '')+'</section>',
    [{'@context':'https://schema.org','@type':'WebSite',name:siteName,url:origin+'/'}]));
  const resource = freeResources.find(r=>freeRoute(r)===path);
  if(resource) return c.html(freePage(resource));
  const cat = categories.find(s => s.path===path || (path==='/server-packs' && s.slug==='server-packs'));
  if (path === '/store' || cat) {
    const title = cat?.name ?? 'Resource catalogue';
    const selected=cat?.slug??p.category??p.c??'all';
    if(selected!=='all' && !categories.some(s=>s.slug===selected)) return c.text('Invalid category',400);
    const match=(item:Product|FreeResource)=>{
      if(p.framework && p.framework!=='all' && !normalize(item.compatibility).includes(p.framework)) return false;
      const words=normalize([item.title,item.description,item.slug,item.compatibility,
        ...('repository' in item?[item.repository,item.licence,item.credit,item.requirements]:[])].join(' '));
      return normalize(q).split(/\s+/).every(term=>words.includes(term));
    };
    const free=selected==='free-assets';
    const items=p.kind==='free'?[]:catalogue.filter(i=>(selected==='all'||i.category===selected)&&match(i));
    const extras=p.kind==='paid'||(!free && selected!=='all')?[]:freeResources.filter(match);
    const description=free?'Free FiveM resources with GitHub sources, author credits, licences and installation requirements.':
      'Browse FiveM '+(cat?.name.toLowerCase() ?? 'resources by category and framework')+'.';
    const search='<form role="search" action="'+esc(path)+'" method="get"><input type="search" aria-label="Search resources" name="q" maxlength="100" placeholder="Search resources" value="'+esc(q)+'">'+
      (cat?'':select('category','Category',[['all','All categories'],...categories.map((s):[string,string]=>[s.slug,s.name])],selected)+
        select('kind','Price type',[['all','Paid and free'],['paid','Paid'],['free','Free']],p.kind))+
      select('framework','Framework',[['all','All frameworks'],['qbcore','QBCore'],['qbox','QBox'],['esx','ESX'],['standalone','Standalone']],p.framework)+
      '<button class="btn btn-primary">Search</button>'+link(path,'Reset')+'</form>';
    const count=items.length+extras.length;
    return c.html(page(path,title,description,block(title,search+
      (free||p.kind==='free'?'<p>Review dependencies and licence terms on GitHub before installing. Community forks credit the original project.</p>':
        reviewing || !listings.length ? pause : '')+
      (count?'<p>'+count+' resource'+(count===1?'':'s')+'</p><div class="results">'+extras.map(freeCard).join('')+rows(items)+'</div>':
        '<p>No matching resources. Try another framework or clear the filters.</p>')+
      (cat ? link('/store','All categories') : '')),
      [collectionJsonLd(title,description,origin+path,[...extras.map(r=>({name:r.title,url:origin+freeRoute(r)})),
        ...items.filter(i=>'url' in i).map(i=>({name:i.title,url:origin+route(i)}))])]));
  }
  const product = catalogue.find(item=>route(item)===path);
  if (product) {
    const category = categories.find(s=>s.slug===product.category)!;
    if ('price' in product) {
      return c.html(page(path,product.title,product.description,block(product.title,
        link(category.path,category.name)+status(product)+'<p>'+esc(product.description)+'</p>'+pause+
        '<h2>Owner review</h2><p>'+esc(product.slug)+' · Observed '+esc(product.observed)+' · '+product.imageCount+' image references</p>'+
        '<p>Distribution and image rights, package mapping and delivery are unverified.</p>'+
        (product.gaps.length ? '<p>Missing information · '+esc(product.gaps.join(', '))+'</p>' : '')+
        (product.issue ? '<p class="review">'+esc(product.issue)+'</p>' : ''))));
    }
    return c.html(page(path,product.title,product.description,block(product.title,link(category.path,category.name)+status(product)+
      '<p>'+esc(product.description)+'</p><p>Check the final price and your Cfx.re account on Tebex before paying.</p>'+
      '<a class="btn btn-primary" rel="noopener noreferrer" href="'+esc(product.url)+'">View on Tebex ↗</a>'),
      [breadcrumbJsonLd([{name:'Store',url:origin+'/store'},{name:category.name,url:origin+category.path},{name:product.title,url:origin+path}]),
       {'@context':'https://schema.org','@type':'Product',name:product.title,description:product.description,url:origin+path}],'product'));
  }
  for (const [i,g] of guides.entries()) {
    if (path===g.path) return c.html(page(path,g.label,help[i]!,block(g.label,'<h2>'+link(g.article,g.title)+'</h2><p>'+esc(help[i]!)+'</p>')));
    if (path===g.article) return c.html(page(path,g.title,help[i]!,block(g.title,'<p>'+esc(help[i]!)+'</p>'+link(g.href,g.action)),
      [{'@context':'https://schema.org','@type':'Article',headline:g.title,url:origin+path}],'article'));
  }
  if (path==='/services') return c.html(page(path,'FiveM development services','Plan FiveM script development, maps, vehicle handling and server optimisation.',
    block('FiveM development services','<p>New requests are closed. Use this guide to prepare a project brief.</p>'+
      '<h2>Custom scripts</h2><p>Describe the player interaction, framework version and resources that need to work together.</p>'+
      '<h2>Maps and vehicle handling</h2><p>Specify the location or vehicle, the intended changes and the rights you hold to the source assets.</p>'+
      '<h2>Server optimisation</h2><p>Record the server build, typical player count and steps that reproduce the slowdown. Remove player data from examples.</p>'+
      link('/contact','Contact and existing project support'))));
  if (path==='/contact') return c.html(page(path,'Contact and support','Get help with FiveM resources, existing projects and Tebex purchases.',
    block('Contact and support','<h2>Existing projects and service requests</h2><p>Use the contact thread from your original project for ongoing work. New enquiries are closed.</p>'+
      link('/services','Service guide')+'<h2>Free resources</h2><p>Open the repository from the '+link('/c/free-assets','free catalogue')+' for setup instructions and available support options.</p>'+
      '<h2>Payment or receipt issue?</h2><p>Use the help link on your Tebex receipt or visit <a href="https://www.tebex.io/support" rel="noreferrer noopener">Tebex Support ↗</a>. If a payment is pending, check with Tebex before paying again.</p>'+
      '<h2>Installation and compatibility</h2><p>See the <a href="/docs/product-details">product guide</a>. For an existing purchase, use the creator contact on the original listing. Never share passwords, verification codes or full card details.</p>')));
  if (path==='/pricing' || path==='/welcome') return c.html(page(path,'Store information','N3X catalogue information.',
    block('Store information','<p>Subscription plans are unavailable.</p>'+link('/store','Browse the store'))));
  return c.notFound();
});
app.notFound(c => c.html(page('/','Page unavailable','This page is unavailable.',
  block('Page unavailable',link('/store','Browse the catalogue'))),404));
export default app;
