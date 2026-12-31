// Read the existing frozen site export without touching the operator runtime.
// Use the public Workers' normal routing, search, headers and asset binding in memory.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {URL,pathToFileURL} from 'node:url';
/* global Request, Response */
import process from 'node:process';
import {build,transformSync} from 'esbuild';
import {safe,sha} from '../apps/asset-policy.mjs';
import {destination} from '../ops/km041/aliases.mjs';
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {searchSummary} from './guides.mjs';
import {render} from './render.mjs';

const input = '.wrangler/km03-refresh/handoff/review/input/';
const policy = JSON.parse(readFileSync('ops/km041/approved.json','utf8'));
function checked(path) {
  safe(input+path);
  const data = readFileSync(input+path);
  if (sha(data) !== policy.files[path]) throw Error('Kwelq review input does not match KM04.1');
  return data;
}
const files = JSON.parse(checked('files.json'));
const sites = ['agency','store','docs','support'];
const storeAssets = new Set(['site.css','site.js','__theme.css','integration.css','network.js',
  'classic.css','classic.js','free/ui.css','favicon.svg','dm.woff2','drive.woff2','n3x.webp',
  'dm-license.txt','drive-license.txt','robots.txt']);
const read = name => readFileSync('ops/km041/'+name,'utf8');

// Build just the existing agency controls and model. The frozen shared client
// also carries catalogue records, guide suggestions and product shortcuts.
async function agencyScript() {
  const agency = readFileSync('apps/site.js','utf8')+'\n;'+readFileSync('kwelq-studio/sculpture.js','utf8');
  const motion = readFileSync('kwelq-studio/motion.js','utf8')
    .replace("import {learn} from './learn.js';",'')
    .replace("import {market} from './market.js';",'')
    .replace("if(__MARKET__&&$('.store'))market();",'')
    .replace("if($('.docs,.support'))learn();",'');
  const bundle = await build({stdin:{contents:agency+'\n;'+motion,resolveDir:'kwelq-studio'},
    plugins:[{name:'omit-legacy-case-study',setup(builder) {
      builder.onLoad({filter:/[\\/]studio\.js$/},({path})=>{
        const source=readFileSync(path,'utf8');
        const marker=source.indexOf("  const work=$('.spotlight');");
        if (marker<0) throw Error('Review studio portfolio controls before bundling');
        return {contents:source.slice(0,marker)+'}'};
      });
    }}],bundle:true,platform:'browser',minify:true,write:false});
  return Buffer.from(bundle.outputFiles[0].contents);
}

async function application(site,origin) {
  const assets = new Map(), routes = {}, index = [];
  // Keep the frozen map as private input to search. Its URLs point at the
  // historical preview, and no page is approved for a public sitemap.
  const xml = site === 'store' ? '' : checked('objects/'+files[site+'/sitemap.xml'].hash).toString();
  for (const [key,{hash,mime}] of Object.entries(files)) {
    if (!key.startsWith(site+'/')) continue;
    const path = key.slice(site.length);
    if (path === '/sitemap.xml') continue;
    if (site==='agency' && ['/portfolio/employment','/employment.webp','/__guide.js'].includes(path)) continue;
    const help = site==='docs' || site==='support';
    if (help && (path==='/__guide.js' || site==='docs' && path.startsWith('/products/'))) continue;
    const store = site === 'store';
    const html = mime === 'text/html';
    if (store && !html && !storeAssets.has(path.slice(1))) continue;
    const shell = store && html && path !== '/404.html';
    let data = key === 'agency/site.js' ? await agencyScript() :
      help && path==='/site.js' ? readFileSync('apps/site.js') :
      key === 'store/classic.js' ? Buffer.concat(['game-filter','showcase'].map(file=>readFileSync('kwelq-visual/'+file+'.js'))) :
      key === 'store/site.js' ? Buffer.alloc(0) : checked('objects/'+(shell ? files['store/'].hash : hash));
    if (html && path !== '/404.html' || path === '/integration.css' || path === '/network.js' || key === 'store/site.js') {
      data = Buffer.from(render(key,data.toString()));
    }
    if (mime==='text/css') {
      const source = data.toString().replace(/url\((?:employment|backitems)\.webp\)/g,'none');
      data = Buffer.from(transformSync(source,{loader:'css',minify:true,target:'es2022'}).code);
    }
    if (help && /(?:html|javascript|css)/.test(mime) && /employment|backitems|lb phone/i.test(data.toString())) {
      throw Error('Resource reference in held preview content '+key);
    }
    const digest = sha(data);
    assets.set('/objects/'+digest+'.bin',data);
    routes[path] = {mime,hash:digest};
    if (!store && html && key!=='agency/portfolio' && path!=='/search' && xml.includes('<loc>https://preview.kwelq.com/'+key+'</loc>')) {
      const {document:page}=parseHTML(data.toString());
      const title=page.title;
      const desc=page.querySelector('meta[name=description]')?.content||'';
      const topics=page.querySelector('main h1')?.textContent+' '+(page.querySelector('main select')?.textContent||'');
      const label = title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
      index.push({site,words:[title,desc,key,topics].join(' ').toLowerCase(),anchor:`<p><a href="/${key}">${label}</a></p>`});
    }
  }
  const constants = {ADMIN:false,PREVIEW:false,ORIGIN:origin,TARGET:site,MAP:routes,INDEX:index};
  const contents = [read('aliases.mjs'),read('gateway.source'),read('worker.source')].join('\n');
  const bundle = await build({stdin:{contents,loader:'ts'},platform:'browser',format:'esm',bundle:true,write:false,
    define:Object.fromEntries(Object.entries(constants).map(([k,v])=>[k,JSON.stringify(v)]))});
  const worker = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const ASSETS = {fetch(req) {
    const asset = assets.get(new URL(req.url).pathname);
    return asset ? new Response(asset) : new Response(null,{status:404});
  }};
  return req => worker.default.fetch(req,{ASSETS});
}

export async function local(port=8864) {
  const host = '127.0.0.1:'+port, origin = 'http://'+host;
  const handlers = new Map(await Promise.all(sites.map(async site=>[site,await application(site,origin)])));
  const server = createServer(async (req,res)=>{
    const end = status => {res.writeHead(status); res.end()};
    if (req.headers.host !== host || !req.url.startsWith('/') || req.url.startsWith('//')) return end(403);
    if (!['GET','HEAD'].includes(req.method)) return end(405);
    const url = new URL(req.url,origin);
    const site = url.pathname.split('/')[1];
    if (!handlers.has(site) || url.origin !== origin) return end(404);
    const path = url.pathname.slice(site.length+1);
    const alias = site === 'store' && destination(path,true);
    if (!path || alias) {
      res.writeHead(301,{location:alias || '/'+site+'/'});
      return res.end();
    }
    try {
      const headersIn = req.headers['x-guide']==='local' ? {'X-Guide':'local'} : {};
      const r = await handlers.get(site)(new Request(origin+path+url.search,{method:req.method,headers:headersIn}));
      const headers = Object.fromEntries(r.headers);
      if (headers.location) {
        if (!/^\/(?!\/)/.test(headers.location)) return end(404);
        headers.location = '/'+site+headers.location;
      }
      const showQuery=site==='docs' && path==='/search' && req.method==='GET' && r.status===200;
      const body = showQuery ? Buffer.from(searchSummary(await r.text(),url.searchParams.get('q'))) :
        Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status,headers);
      res.end(body);
    } catch {end(503)}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {origin, close:()=>server.close()};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {origin} = await local();
  process.stdout.write('Local review only\n'+origin+'/agency/\n'+origin+'/store/\n');
}
