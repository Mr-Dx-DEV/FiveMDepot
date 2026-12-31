// Private loopback operator console. No remote writes or public router imports.
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {studio,resources,entry,styles} from '../kwelq-final/integration.mjs';

import {build} from 'esbuild';
import {current} from './db.mjs';
import {active} from './schema.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';
import {buildSite} from '../kwelq-desk/build.mjs';
import {run,readDesk,all} from '../kwelq-desk/db.mjs';
import {freeResources} from '../storefront-local/free.ts';
import {catalogue,stageReview} from '../kwelq-selection/catalogue.mjs';
import {cover} from '../kwelq-selection/art.mjs';
import {ingest,Hold,templates} from '../kwelq-final/imports.mjs';
import {workspace,write} from '../kwelq-final/editor.mjs';
export async function bridge(db){
const repos=catalogue();
const closed=await studio(await buildSite('preview'));
const paid=reviewItems().map(({slug,title,compatibility,description,category},i)=>({slug,title,compatibility,description,category,cents:all[i].priceCents}));
const review=new Map(closed);
review.set('assets/site.js','window.n3xWorkbench='+JSON.stringify([...freeResources.map(p=>({...p,category:'free-assets',cents:0})),...paid])+';\n'+closed.get('assets/site.js'));
const token=process.env.TEBEX_PUBLIC_TOKEN;
const source=entry();
source.contents=source.contents.replace('main,db.all.find(r=>r.packageId===id)?.title);','main,db.all.find(r=>r.packageId===id)?.title,db.wall[arg]);');
const reviewControls={name:'local-wall',setup(build){
 build.onLoad({filter:/reviews\.js$/},({path})=>{
  const contents=readFileSync(path,'utf8').replace('products,main,initialProduct){','products,main,initialProduct,config={}){')
   .replace('const lanes=[0,1,2].map','wall.hidden=config.wall===false;const lanes=Array.from({length:Number(config.rows||3)},(_,i)=>i).map')
   .replace('const positions=[0,0,0];','const positions=lanes.map(()=>0);')
   .replace('if(paused||','if(wall.hidden||paused||')
   .replace('elapsed*(i===1?-.026:.022+i*.004)','elapsed*(i%2?-1:1)*half/(1000*Number(config.speed||45))')
   .replace('const entries=matches.slice','const entries=matches.filter(x=>x.score>=Number(config.minimum||1)).slice');
  return {contents,loader:'js'};
 });
}};
const asset=await build({stdin:source,plugins:[reviewControls],bundle:true,platform:'browser',write:false,minify:true});
const js=asset.outputFiles[0].contents;
const checksum=createHash('sha256').update(js).digest('base64');
const nonce=randomBytes(32).toString('hex');
const index=readFileSync('kwelq-desk/desk.html','utf8').replace('KM02E.1','KM02E.2').replace('SESSION_NONCE',nonce).replace('SCRIPT_HASH',checksum);
const files=new Map([['/studio',[index,'text/html; charset=utf-8']],['/studio.js',[js,'text/javascript']],['/studio.css',[Buffer.concat([readFileSync('kwelq-desk/desk.css'),readFileSync('kwelq-selection/gallery.css'),Buffer.from(styles())]),'text/css']]]);
for(const path of ['dm.woff2','drive.woff2','hero-city.jpg','employment.webp','backitems.webp','scripts-640.jpg','agency.webp']){
 const file=closed.get('assets/'+path);if(file)files.set('/'+path,[file,path.endsWith('.woff2')?'font/woff2':path.endsWith('jpg')?'image/jpeg':'image/webp']);
}
for(const r of repos.rows)if(!r.approved)files.set(r.hero,[cover(r),'image/svg+xml']);
const library=resources(files,templates);
async function state(){
 const data=await readDesk(db,repos,token); data.tests=JSON.parse(readFileSync('.wrangler/km02e2/results.json','utf8'));
 data.wall={};
 for(const site of ['agency','store','docs','support']){
  const r=(await current(db,site)).find(x=>x.id==='wall');
  data.wall[site]=r&&active(r)?r.data:{wall:false};
 }
 data.history=data.history.filter(r=>r.scope!=='github');
 data.decisions=data.decisions.filter(r=>r.scope!=='github');
 data.work=await workspace(db,data,library);
 return data;
}
async function action(body){
 if(body.scope==='github')throw new Hold('Owner selection locked.');
 if(body.op==='import')return ingest(db,body);
 if(['edit','create','bulk','category'].includes(body.op))return write(db,await state(),body);
 if(body.op==='stage'){
  const current=(await state()).work.records.find(x=>x.id==='g-'+body.id);
  if(body.field==='visibility'&&current?.fields.state==='Archived')throw new Hold('Restore to Draft first.');
  return stageReview(db,repos,body);
 }
 return run(db,body,repos,token);
}
async function inventory(site,s){
 if(!['Owner','Administrator','Store Manager','Reviewer','Read-only Auditor','Documentation Editor','Support Agent'].includes(s.role))return [];
 const data=await readDesk(db,repos,token);data.work=await workspace(db,data,library);
 return data.work.records.filter(x=>!x.locked&&(site==='docs'||site==='support'?x.guard==='Approved pin only':x.site===(site==='agency'?'Agency':'N3X')&&(!['Reviewer','Support Agent','Documentation Editor'].includes(s.role)||x.guard==='Approved pin only'))).map(x=>({id:x.id,title:x.fields.title,category:x.fields.category,source:x.source,approved:x.guard==='Approved pin only',hidden:x.fields.hidden||x.fields.state==='Archived',version:x.fields.version,route:x.route,guard:x.guard,price:x.price,revision:x.revision,proof:x.proof,stamp:x.stamp,...(s.role==='Owner'||s.role==='Store Manager'||s.role==='Administrator'?{fields:x.fields,history:x.history}:{} )}));
}
return {files,closed,review,nonce,state,action,inventory};
}
