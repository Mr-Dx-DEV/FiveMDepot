// Private loopback operator console. No remote writes or public router imports.
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import console from 'node:console';
import {build} from 'esbuild';
import {local} from '../apps/local.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';
import {buildSite} from './build.mjs';
import {database,root,run,readDesk,repositories,baseline,all} from './db.mjs';
import {snapshot,sync} from './sync.ts';
import {freeResources} from '../storefront-local/free.ts';
const closed=await buildSite('preview');
const paid=reviewItems().map(({slug,title,compatibility,description,category},i)=>({slug,title,compatibility,description,category,cents:all[i].priceCents}));
const review=new Map(closed);
review.set('assets/site.js','window.n3xWorkbench='+JSON.stringify([...freeResources.map(p=>({...p,category:'free-assets',cents:0})),...paid])+';\n'+closed.get('assets/site.js'));
const sites=await Promise.all([local(8832,false,closed),local(8833,true,review)]);
const {mf,db}=await database(true);
if(!(await snapshot(db,'baseline')).state.version){
 const imported=await sync(db,'baseline','import',()=>Promise.resolve(baseline),false);
 if(!imported.ok)throw Error('Local import held');
}
const repos=repositories(),token=process.env.TEBEX_PUBLIC_TOKEN;
const asset=await build({entryPoints:['kwelq-desk/desk.js'],bundle:true,platform:'browser',write:false,minify:true});
const js=asset.outputFiles[0].contents;
const checksum=createHash('sha256').update(js).digest('base64');
const host='127.0.0.1:8834',origin='http://'+host,nonce=randomBytes(32).toString('hex');
const index=readFileSync('kwelq-desk/desk.html','utf8').replace('SESSION_NONCE',nonce).replace('SCRIPT_HASH',checksum);
const files=new Map([['/',[index,'text/html; charset=utf-8']],['/studio.js',[js,'text/javascript']],['/studio.css',[readFileSync('kwelq-desk/desk.css'),'text/css']]]);
for(const path of ['dm.woff2','drive.woff2','hero-city.jpg','employment.webp','backitems.webp','scripts-640.jpg','agency.webp']){
 const file=closed.get('assets/'+path);if(file)files.set('/'+path,[file,path.endsWith('.woff2')?'font/woff2':path.endsWith('jpg')?'image/jpeg':'image/webp']);
}
let busy=false;
const server=createServer(async(req,res)=>{
 function respond(status,data='',mime='application/json'){
  res.writeHead(status,{'Content-Type':mime,'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':`default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'sha256-${checksum}'; connect-src 'self'; img-src 'self'; style-src 'self'; font-src 'self'`});
  res.end(data);
 }
 const json=(status,value)=>respond(status,JSON.stringify(value));
 const reject=()=>json(403,{error:{code:'HELD',message:'Local access required.'}});
 if(req.headers.host!==host||!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
    (req.headers.origin&&req.headers.origin!==origin))return reject();
 const path=req.url;
 if(req.method==='GET'&&files.has(path))return respond(200,...files.get(path));
 if(path==='/favicon.ico')return respond(204);
 if(path!=='/state'&&path!=='/action')return respond(404);
 if(req.headers['x-desk']!==nonce||req.headers['sec-fetch-site']!=='same-origin')return reject();
 try{
  if(req.method==='GET'&&path==='/state'){
   const data=await readDesk(db,repos,token);
   data.tests=existsSync(root+'results.json')?JSON.parse(readFileSync(root+'results.json','utf8')):null;
   return json(200,{data});
  }
  if(path!=='/action'||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reject();
  const bytes=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>4096)return respond(413);bytes.push(chunk)}
  if(busy)return json(409,{error:{code:'BUSY',message:'Refresh already in progress.'}});
  busy=true;
  try{return json(200,{data:await run(db,JSON.parse(Buffer.concat(bytes).toString()),repos,token)})}finally{busy=false}
 }catch{return json(400,{error:{code:'INVALID',message:'Action held. Check evidence, selection and revision.'}})}
});
server.listen(8834,'127.0.0.1',()=>console.log('KM02E.1 loopback 8832 / 8833 / 8834'));
process.once('SIGINT',async()=>{server.close();await Promise.all([mf.dispose(),...sites.map(s=>s.close())])});
