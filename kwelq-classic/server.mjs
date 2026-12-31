// Local composition layer. Frozen KM02F inputs remain read-only.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {hostingFields} from './model.mjs';
import process from 'node:process';
const read=file=>readFileSync(file,'utf8');
const dir='.wrangler/km02f1/';
const runtime=dir+(process.argv.includes('--qa')?'qa-runtime/':'runtime/');
mkdirSync(runtime,{recursive:true});
mkdirSync(dir+'qa',{recursive:true});
const hashes=JSON.parse(read('.wrangler/km02f/acceptance.json'));
const edits={
 'db.mjs':[[ "root='.wrangler/km02f/'","root='.wrangler/km02f1/'" ]],
 'bridge.mjs':[['const token=process.env.TEBEX_PUBLIC_TOKEN;', 'const token=undefined;']],
 'schema.mjs':[
  ["store:['Product',","store:['Hosting plan','Product',"],
  ["restricted=['Ticket'","restricted=['Hosting plan','Ticket'"],
  ["'Store Manager':['Product'","'Store Manager':['Hosting plan','Product'"],
  ["export const extras={","export const extras={'Hosting plan':"+JSON.stringify(hostingFields)+","],
  ["if(role==='Read-only Auditor')","if(kind==='Hosting plan'&&!['Administrator','Store Manager'].includes(role))return false;\n if(role==='Read-only Auditor')"]
 ],
 'engine.mjs':[
  ["const d=r.data;",`const d=r.data;
  if(r.site==='store')check(d.path!=='/hosting'&&!d.path?.startsWith('/hosting/'),'Hosting is reserved.');
  if(r.kind==='Hosting plan')check(['Draft','Archived','Hidden'].includes(r.status)&&/^[A-Z]{3}$/.test(d.currency),'Use a private draft and a three-letter currency.');`]
 ],
 'client.js':[['km02f','km02f1']],
 'edit.js':[
  ["const simple=['Theme'","const simple=['Hosting plan','Theme'"],
  ["const internal=['Product'","const internal=['Hosting plan','Product'"],
  ["if(kind==='Product'||kind==='Resource')","if(kind==='Hosting plan')form.append(note('Private planning only. No publishing or credentials.'));\n if(kind==='Product'||kind==='Resource')"],
  ["const choice=select('Publication status',","const choice=select('Publication status',kind==='Hosting plan'?['Draft','Hidden','Archived']:"]
 ],
 'desk.js':[
  ["const names=","import {storeTools} from './panel.js';\nconst names="],
  ['const titles={',"const titles={classic:'Classic review',games:'Games & hosting',"],
  ["['Workspace'],","['Workspace'],['classic','gallery',site==='store'&&auth.role==='Owner'],['games','layers',site==='store'&&can(auth.role,site,'Game',true)],"],
  ["const record=db.records.find(x=>x.id===arg);","const record=db.records.find(x=>x.id===arg);\n if(site==='store')storeTools(c,page);"],
  ["else if(page==='home')home();","else if(page==='home')home();\n else if(site==='store'&&['classic','games'].includes(page))return;"],
  ["auth.role,site,k,true)&&!['Settings'","auth.role,site,k,true)&&k!=='Game'&&!['Settings'"],
  ["const allowed=group.filter(k=>c.types.includes(k))","const allowed=group.filter(k=>c.types.includes(k)&&k!=='Game')"]
 ],
 'server.mjs':[
  ["import {github,recoverFeed,preserveFeed}","import {recoverFeed,preserveFeed}"],
  ["const test=process.argv",`import {preset,setPreset,initializeStore} from '../../../kwelq-classic/catalogue.mjs';
import {design,classicAssets,guardGames,discoverable} from '../../../kwelq-classic/store.mjs';
const test=process.argv`],
  ["await seed(db,defaults.rows);","await seed(db,defaults.rows);await initializeStore(db);"],
  ["entryPoints:['kwelq-admin/client.js']","entryPoints:['"+runtime+"client.js']"],
  ["exposed(rows).filter(r=>pages.includes(r.kind)", "exposed(rows).filter(r=>(!classic||discoverable(r.data.path||'',rows,hidden))&&pages.includes(r.kind)"],
  ["const js=String(desk.closed.get('assets/site.js'));",`let js=String(desk.closed.get('assets/site.js'));
 if(classic)js=js.replace('.drawing,.cover,.media figure:first-child,.project-cover','.drawing,.media figure:first-child,.project-cover').replace('querySelector(".seal")','querySelector(".classic-unused")');`],
  ["const theme=themeOf(rows);",`const theme=themeOf(rows);
 const classic=site==='store'&&(await preset(db)).classic;
 if(classic){
  if(sub==='/classic.css')return send(classicAssets.css,'text/css');
  if(sub==='/classic.js')return send(classicAssets.js,'text/javascript');
  if(guardGames(rows,hidden,sub))return respond(res,404);
 }`],
  ["const result=render({...ctx,hidden},site,sub,rows,",`let templates=ctx.templates;
 if(site==='store'&&sub==='/store'&&u.searchParams.size){
  const query=new URL(base.origin+path);
  for(const k of ['q','kind','framework','category'])if(u.searchParams.has(k))query.searchParams.set(k,u.searchParams.get(k));
  const listing=await fetch(query,{redirect:'manual'});
  if(!listing.ok)return respond(res,400,'Invalid filters.');
  templates=new Map(templates);templates.set(path,await listing.text());
 }
 const result=render({...ctx,templates,hidden},site,sub,rows,`],
  ["if(!result)return respond(res,404,'Page unavailable');","if(!result)return respond(res,404,'Page unavailable');\n if(classic&&result.html)result.html=design(result.html,sub,rows,hidden,theme);"],
  ["if(path==='/api/view')return json(await view(ctx,s,u.searchParams.get('site')));",`if(path==='/api/view'){
   const response=await view(ctx,s,u.searchParams.get('site'));
   if(response.site==='store'&&['Owner','Administrator'].includes(s.role))response.look=await preset(db);
   return json(response);
  }`],
  ["const bytes=readFileSync(root+path.slice(10));","const bytes=readFileSync('.wrangler/km02f/'+path.slice(10));"],
  ["if(path==='/state'&&",String.raw`if(/^\/classic-review\/(?:(?:before|after)-(?:home|fivem)(?:1366|390)\.png|motion\.mp4)$/.test(path)){
   const file=readFileSync(root+path.split('/').at(-1));
   return send(200,file,path.endsWith('.png')?'image/png':'video/mp4',{'Content-Length':file.length});
  }
  if(path==='/state'&&`],
  ["if(path==='/api/github'){","if(path==='/api/look')return json(await setPreset(db,s,q));\n  if(path==='/api/github'){return json('Provider calls are offline.',403);"],
  ["const bodyData=await body(req);","const bodyData=await body(req);check(bodyData.scope!=='headless','Provider calls are offline.');"]
 ]
};
for(const file of ['server.mjs','db.mjs','engine.mjs','auth.mjs','schema.mjs','media.mjs','sources.mjs','bridge.mjs','render.mjs','client.js','ui.js','operations.js','desk.js','edit.js']){
 const path='kwelq-admin/'+file;
 const source=read(path);
 if(createHash('sha256').update(source).digest('hex')!==hashes[path])throw Error('KM02F input changed: '+file);
 let code=source.replace("check(s.role==='Owner'&&auth.allow('github',4));return json(await github(db));","").replaceAll("from '../","from '../../../");
 if(file==='desk.js'){
  const start=code.indexOf("if(page==='github')main.append");
  const end=code.indexOf("if(page==='tebex')main.append",start);
  if(start<0||end<0)throw Error('Missing provider controls');
  code=code.slice(0,start)+"if(page==='github')main.append(note('Offline review · metadata refresh is disabled.'));\n  "+code.slice(end);
 }
 for(const [base,replacement] of edits[file]||[]){
  if(!code.includes(base))throw Error('Adapter mismatch '+file+' '+base);
  code=code.replace(base,()=>replacement);
 }
 writeFileSync(runtime+file,code);
}
writeFileSync(runtime+'panel.js',read('kwelq-classic/panel.js'));
await import('../'+runtime+'server.mjs');
