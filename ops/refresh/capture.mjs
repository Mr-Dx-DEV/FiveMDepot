// Privileged local export only. Never include the renderer or its database in a Worker.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {Buffer} from 'node:buffer';
import {build} from 'esbuild';
import {screen} from '../../apps/asset-policy.mjs';
import {root,read,json,write,sha,dump,nameOK} from './common.mjs';
import {parseHTML} from '../../.wrangler/km02f/node_modules/linkedom/esm/index.js';
const label=process.argv[2];assert(nameOK(label));
const dest=root+label+'/input/';assert(!fs.existsSync(dest));
const h='.wrangler/km02h/',r=h+'runtime/';
const sealed=json(h+'acceptance.json');
for(const [p,d] of Object.entries(sealed))if(p.startsWith('kwelq-integrate/')||p.endsWith('/routes.json')||p.endsWith('/reconciliation.json'))assert.equal(sha(fs.readFileSync(p)),d,p);
const routes=json(h+'routes.json').rows.map(x=>x.route);
const privateList=json(h+'reconciliation.json');
assert.equal(routes.length,127);assert.equal(new Set(routes).size,127);
const active=privateList.community.filter(x=>x.status==='Active');
assert.equal(active.length,52);
const held=privateList.community.filter(x=>x.status!=='Active').map(x=>x.id);
const files={};
function add(key,body,mime){
 assert(/^[a-z]+\/[a-z0-9_./-]*$/.test(key)&&!key.includes('..')&&!files[key],key);
 const bytes=Buffer.from(typeof body==='string'?body.replaceAll('\r\n','\n'):body);
 if(!key.endsWith('license.txt'))screen(bytes,key);
 const text=bytes.toString('utf8');
 assert(!/owner\.key|\.wrangler|(?:synthetic|fixture)[- ](?:review|feedback)|MP34B|n3x\.tebex\.io|cloudfront\.net|private catalogue|\/acceptance\//i.test(text)&&(key.startsWith('admin/')||!text.includes('/api/command')),'Forbidden output '+key);
 for(const id of held)assert(!text.includes('/resource/'+id),key);
 for(const x of privateList.packages)assert(!text.includes('/package/'+x.id),key);
 const hash=sha(bytes);
 if(!fs.existsSync(dest+'objects/'+hash))write(dest+'objects/'+hash,bytes);
 files[key]={hash,mime:mime.split(';')[0]};
}
// Reuse the approved managed projection with an in-memory database, no listeners,
// no operator session and no mutable operator media or customer records.
let s=read(r+'server.mjs');
s=s.slice(0,s.indexOf('async function router('))
 .replaceAll("from './","from '../km02h/runtime/").replaceAll("from '../../../","from '../../")
 .replace(/const worker=await build[\s\S]*?const defaults=/,'const defaults=')
 .replace(/const assets=await build[\s\S]*?const adminCSP=/,'const adminCSP=')
 .replace("database(resolve(dir+'d1'))","database()")
 .replace('const auth=sessions(db,dir),media=localMedia(dir);','const auth={list:[]},media={data:new Map()};')
 .replace(/const guide=assistant[\s\S]*?function respond/,'function respond');
assert(!s.includes('sessions(db,dir)')&&!s.includes('await runtime(')&&s.includes('await database()'));
const temp=root+label+'-projection.mjs';
write(temp,s+`
export async function get(path){
 if(path.endsWith('/__guide.css'))return {bytes:skin,type:'text/css',status:200};
 if(path.endsWith('/__guide.js'))return {bytes:widget,type:'text/javascript',status:200};
 let answer={};
 await managed(null,{writeHead(status,h){answer.status=status;answer.type=h['Content-Type']},end(b){answer.bytes=b}},path,new URL(path,origin(8841)),null);
 return answer;
}
export const close=async()=>{await base.close();await mf.dispose()};
export const staticFile=key=>desk.closed.get("assets/"+key);
`);
const api=await import(pathToFileURL(temp).href);
try{
 const assets=new Set();
 for(const key of routes){
  const {status,type,bytes}=await api.get('/'+key);
  assert.equal(status,200,key);
  const doc=parseHTML(bytes).document;
  for(const el of doc.querySelectorAll('img[src],script[src],link[rel=stylesheet],link[rel=icon],source[src],video[src]')){
   const raw=el.getAttribute('src')||el.getAttribute('href');
   assert(raw.startsWith('/'+key.split('/')[0]+'/'),key);
   assets.add(raw.slice(1));
  }
  if(key.includes('/free/resource/')){
   const link=active.find(x=>key.endsWith('/'+x.id));
   assert(link&&doc.querySelector('.source-link')?.getAttribute('href')===link.url,key);
  }
  add(key,bytes,type);
 }
 for(const site of ['agency','store','docs','support']){
  for(const name of ['__guide.css','robots.txt','sitemap.xml','social.png'])assets.add(site+'/'+name);
  const x=await api.get('/'+site+'/missing-page');assert.equal(x.status,404);
  add(site+'/404.html',x.bytes,x.type);
 }
 for(const x of json('apps/media.json'))for(const site of x.sites){
  if(x.file.endsWith('license.txt')){const b=api.staticFile(x.file);assert(b,x.file);add(site+'/'+x.file,b,'text/plain');continue}
  assets.add(site+'/'+x.file);
 }
 assets.add('store/hero-city.jpg');
 for(const key of [...assets].sort()){
  const x=await api.get('/'+key);assert.equal(x.status,200,key);
  const bytes=key.endsWith('/site.js')?String(x.bytes)
    .replace('window.location.hostname==="127.0.0.1"&&Array.isArray(window.n3xWorkbench)','false')
    .replaceAll('window.n3xWorkbench','undefined'):key.endsWith('/sitemap.xml')?String(x.bytes).replaceAll('http://127.0.0.1:8841','https://preview.kwelq.com'):x.bytes;
  add(key,bytes,x.type);
 }
 // Build the production-facing client without local file authentication,
 // operator grant generation or local paths. All data operations require a private service.
 const admin=await build({entryPoints:[r+'client.js'],bundle:true,minify:true,platform:'browser',write:false,plugins:[{name:'access-only',setup(ctx){
  ctx.onLoad({filter:/\.js$/},arg=>{
   let code=read(arg.path).replace('Local synthetic feedback only.','Private moderation.');
   if(arg.path.endsWith('client.js'))code=code.replace(/if\(!session\)\{[\s\S]*?Object\.assign\(auth,session\);/,"if(!session)throw Error('Access session required');Object.assign(auth,session);");
   if(arg.path.endsWith('desk.js'))code=code.replace(/\['tour','gallery',auth\.role==='Owner'\],/,'').replace(/else if\(page==='tour'[\s\S]*?\n \}\s*else if\(page==='activity'/,"else if(page==='activity'");
   if(arg.path.endsWith('operations.js'))code=code.replace(/const role=select\('Role',db.roleNames[\s\S]*?box\('Active sessions'/,"main.append(n('h1','','People & access'),note('Access and MFA are managed separately.'),box('Active sessions'");
   code=code.replace("'http://127.0.0.1:'+__PORT__","'https://preview.kwelq.com'");
   return {contents:code,loader:'js'};
  });
 }}]});
 const panel=admin.outputFiles[0].text;
 assert(!/\/acceptance|\/evidence\/|\.key["']|\/login["']|Create access file|one-time access|__PORT__|127\.0\.0\.1|\.wrangler/i.test(panel),'Admin boundary');
 add('admin/',read('kwelq-admin/index.html'),'text/html');
 add('admin/panel.js',panel,'text/javascript');
 add('admin/panel.css',['kwelq-admin/admin.css','kwelq-community/admin.css','kwelq-compose/layout.css'].map(read).join('\n'),'text/css');
 for(const f of ['dm.woff2','drive.woff2','dm-license.txt','drive-license.txt'])add('admin/'+f,api.staticFile(f),f.endsWith('txt')?'text/plain':'font/woff2');
 write(dest+'files.json',dump(files));
 console.log(label,Object.keys(files).length,'files captured');
}finally{await api.close()}
