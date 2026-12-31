// Operator-only job. No raw READMEs, release files, personal data or tokens are stored.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';
import {writeFileSync,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {Buffer} from 'node:buffer';
import {seeds} from './profiles.mjs';
import {prefs,read as loadFile,save as storeFile,root,validRepo,date} from './io.mjs';
import {confirmed,selection,get} from '../kwelq-selection/owner.mjs';
const exec=promisify(execFile);
export function limit(status,headers,now=Date.now()){
 const after=Number(headers['retry-after']);
 const reset=Number(headers['x-ratelimit-reset'])*1000;
 return status===429||(status===403&&(headers['x-ratelimit-remaining']==='0'||after>0))?
 Math.max(1000,after*1000||0,(reset-now+1100)||0,after||reset?0:61000):0;
}
export async function request(path){
 const result=await exec('gh',['api','--hostname','github.com','--method','GET','--include',path],{maxBuffer:4000000,windowsHide:true,timeout:22000,env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}}).catch(e=>({stdout:e.stdout||''}));
 const raw=result.stdout.replace(/\r\n/g,'\n');
 const cut=raw.indexOf('\n\n');
 const headers=Object.fromEntries(raw.slice(0,cut).split('\n').slice(1).map(x=>[x.split(':')[0].toLowerCase(),x.slice(x.indexOf(':')+1).trim()]));
 const status=Number(raw.match(/^HTTP\/[\d.]+ (\d+)/)?.[1])||0;
 let body;
 if(status===200)try{body=JSON.parse(raw.slice(cut+2))}catch{return {status:502,headers}}
 return {headers,status,body};
}
const norm=s=>String(s||'').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').slice(0,240);
export function signals(text){
 const words=['FiveM','RedM','Cfx.re','ESX','QBCore','qb-core','Qbox','qbx_core','standalone','VORP','RSG','rsg-core','ox_lib','oxmysql','OneSync','ox_inventory','qb-target','ox_target','PolyZone','MariaDB','MySQL','Node.js','Lua','Minecraft','Java','Bedrock','Bukkit','Spigot','Paper','Forge','Fabric','NeoForge','Velocity','PocketMine','Minestom','Terraria','tModLoader','TShock','Valheim','BepInEx','Minetest','Luanti','Rust','RustDedicated','uMod','Oxide','Facepunch','SteamCMD','ARK','Survival Evolved','Survival Ascended','Factorio','Docker','Linux','Windows','macOS','server','plugin','mod','framework','resource','inventory','install','license','free','open source','dedicated','deprecated','unsupported','discontinued','unmaintained','no longer maintained','paid','premium','purchase','commercial','crack','cheat','exploit','bypass','piracy','leaked','hack','reverse engineering'];
 return words.filter(w=>new RegExp('(?:^|[^a-z0-9])'+w.replaceAll('.','\\.')+'(?:$|[^a-z0-9])','i').test(text));
}
export const key=(game,category,q,page,size)=>JSON.stringify([game,category,q,page,size]);
export const query=(q,page,size)=>'search/repositories?q='+encodeURIComponent(q+' is:public archived:false fork:false')+'&sort=stars&order=desc&per_page='+size+'&page='+page;
export async function run({pages=1,size=5,budget=640,refresh=false,incremental=false,only=[],getAPI=request,pause=sleep,read=loadFile,save=storeFile}={}){
 const config=prefs(),cache=read('cache',{search:{},items:{}}),current=read('catalogue',{items:{}});
 const previous=read('cursor');
 if(previous?.pending&&previous.reason?.startsWith('Access denied'))throw Error('Review the refused source before further discovery.');
 if(previous?.next&&Date.parse(previous.next)>Date.now())throw Error('Waiting for GitHub reset');
 const job=(!refresh&&!only.length&&previous?.pending)?previous:{started:date(),pending:true,only,requests:0,failures:[],pages,size};
 if(job.next&&Date.parse(job.next)>Date.now())throw Error('Cooling down until '+job.next);
 job.since??=incremental?new Date(Date.now()-86400000).toISOString():job.started;
 const owners=selection().rows;
 const blocked=confirmed().map(r=>get('inspection/'+r.id+'.json').upstream).filter(Boolean);
 for(const r of owners)blocked.push('Mr-Dx-DEV/'+r.name);
 const excluded=new Set(owners.map(r=>r.id));
 const leads=new Map();
 const add=(id,name,game,category,via)=>{
  if(!/^[1-9]\d{0,15}$/.test(id)||!validRepo(name))return;
  const lead=leads.get(id)||{id,name,matches:[]};
  if(!lead.matches.some(x=>x.game===game&&x.category===category&&x.via===via))lead.matches.push({game,category,via});
  leads.set(id,lead);
 };
 for(const [game,category,id,name] of seeds)add(id,name,game,category,'seed');
 const checkpoint=()=>{save('cache',cache);save('cursor',job)};
 const stop=async(reason,delay=0)=>{
  job.reason=reason;job.next=delay?new Date(Date.now()+delay).toISOString():null;checkpoint();throw Error(reason);
 };
 let spent=0;
 async function api(path,label){
  for(let attempt=0;attempt<3;attempt++){
   if(spent>=budget)return stop('Request budget reached. Resume the cursor.');
   spent++;job.requests++;
   const {status,headers,body}=await getAPI(path);
   if(status===200)return body;
   const delay=limit(status,headers);
   if(delay){
    job.next=new Date(Date.now()+delay).toISOString();checkpoint();
    if(delay>90000||attempt===2)return stop('Rate limited. Resume after reset.',delay);
    await pause(delay);continue;
   }
   if(status===403||status===401){job.failures.push({label,status});return stop('Access denied. Stop and review the affected source.');}
   if(status===0||status>=500){
    if(attempt<2){await pause(1000*2**attempt);continue}
    job.failures.push({label,status});return stop('Network or server failure. Resume later.');
   }
   job.failures.push({label,status});return null;
  }
 }
 // Bind exclusions to immutable source IDs, even after a repository rename.
 cache.origins??={};
 for(const owner of get('verified.json').remote.filter(r=>r.fork&&!r.disabled)){
  if(!cache.origins[owner.id]||(!job.only.length&&cache.origins[owner.id].checked<job.since)){
   const meta=await api('repositories/'+owner.id,owner.id+' lineage');
   if(!meta||meta.private||meta.visibility!=='public'||!meta.source?.id) {
    if(!cache.origins[owner.id])return stop('Missing public upstream for owner fork '+owner.id);
   }else cache.origins[owner.id]={source:String(meta.source.id),checked:date()};
   checkpoint();
  }
  excluded.add(cache.origins[owner.id].source);
 }
 for(const {game,queries} of config.profiles){
  for(const entry of queries){
   const [category,q]=entry.split('|');
   for(let page=1;page<=job.pages;page++){
    const k=key(game,category,q,page,job.size);
    let result=cache.search[k];
    if(!job.only.length&&(!result||result.at<job.since)){
     job.step='Search '+game+' / '+category+' · '+page;save('cursor',job);
     const body=await api(query(q,page,job.size),job.step);
     if(body?.incomplete_results)job.failures.push({label:job.step,status:'partial'});
     if(body?.items){
      result={at:date(),partial:!!body.incomplete_results,items:body.items.filter(r=>r.visibility==='public'&&!r.private&&validRepo(r.full_name)).map(r=>[String(r.id),r.full_name])};
      cache.search[k]=result;checkpoint();
     }
    }
    if(!result)break;
    for(const [id,name] of result.items)add(id,name,game,category,q);
    if(result.items.length<job.size)break;
   }
  }
 }
 for(const r of Object.values(current.items))if(!leads.has(r.id))leads.set(r.id,{id:r.id,name:r.name,matches:r.matches});
 const items={};job.total=leads.size;job.done=0;
 for(const lead of leads.values()){
  const {id,name}=lead;job.step='Public metadata '+id;
  let row=cache.items[id];
  if(!row||row.checked<job.since){
   if(job.only.length&&!job.only.includes(id)){if(!row)continue}
   else if(owners.some(o=>o.id===id))row={id,name,blocked:true,checked:date()};
   else{
    const r=await api('repositories/'+id,id+' metadata');
    if(!r||r.private!==false||r.visibility!=='public'||String(r.id)!==id||!validRepo(r.full_name)||r.html_url!=='https://github.com/'+r.full_name){
     row={id,name,missing:true,checked:date()};
    }else{
     row={id,name:r.full_name,upstream:r.source?.full_name||r.parent?.full_name||r.full_name,canonical:String(r.source?.id||r.parent?.id||r.id),fork:r.fork,stars:r.stargazers_count,updated:r.pushed_at,archived:r.archived,disabled:r.disabled,license:r.license?.spdx_id||'',description:norm(r.description),topics:r.topics.slice(0,20).map(norm),checked:date()};
     if(!r.disabled&&!r.archived){
      const hold=excluded.has(id)||r.fork||/cheat|crack|leak|piracy|bypass|exploit|malware|\bhack\b/i.test([row.name,row.description,...row.topics].join(' '));
      const apiRoot='repos/'+row.name;
      const doc=await api(apiRoot+'/readme',id+' README');
      if(doc?.encoding==='base64'&&doc.size<850000&&doc.content){
       const text=Buffer.from(doc.content,'base64').toString('utf8');
       row.readme=doc.sha;row.signals=signals(text);
       row.versions=[...new Set(text.match(/\b(?:1\.(?:1[0-9]|2[0-9])(?:\.\d{1,2})?|[0-9]\.[0-9]\.[0-9])\b/g)||[])].slice(0,10);
      }
      if(!hold&&row.readme&&row.license&&row.license!=='NOASSERTION'){
       const latest=await api(apiRoot+'/releases?per_page=1',id+' releases');
       const release=latest?.[0];
       if(release&&!release.draft&&!release.prerelease&&/^[\w.+-]{1,64}$/.test(release.tag_name)&&release.assets?.some(a=>a.state==='uploaded'&&a.size>0&&!/\.(sha256|asc|sig|md5|txt)$/i.test(a.name))&&release.html_url==='https://github.com/'+row.name+'/releases/tag/'+release.tag_name)row.tag=release.tag_name;
       const ref=await api(apiRoot+'/'+'git/ref/heads/'+encodeURIComponent(r.default_branch),id+' revision');
       if(/^[a-f0-9]{40}$/.test(ref?.object?.sha))row.head=ref.object.sha;
      }
     }
    }
   }
  }
  if(row?.fork&&row.canonical&&validRepo(row.upstream)&&row.canonical!==id){
   for(const m of lead.matches)add(row.canonical,row.upstream,m.game,m.category,'upstream');
   job.total=leads.size;
   if(!cache.items[row.canonical]&&job.only.length&&!job.only.includes(row.canonical))job.only.push(row.canonical);
  }
  if(excluded.has(id)||excluded.has(row.canonical)||blocked.some(n=>n.toLowerCase()===row.name.toLowerCase()))row={...row,blocked:true};
  const prior=current.items[id];
  if(prior&&(prior.sourceChanged||(prior.name!==row.name||prior.license!==row.license)&&!prior.missing))row.sourceChanged=true;
  cache.items[id]=row;items[id]={...row,matches:lead.matches,seed:seeds.find(s=>s[2]===id)?.[3]};
  job.done++;checkpoint();
 }
 delete job.reason;job.pending=false;job.completed=date();job.next=null;job.step='Preview ready';
 const snapshot={items,job,blocked};
 save('preview',snapshot);checkpoint();
 save('runs',[{...job,only:undefined},...read('runs',[])].slice(0,80));
 console.log('Preview ready',job.done,job.requests,job.failures.length);
 return snapshot;
}
export async function discover(options){
 const lock=root+'running';
 writeFileSync(lock,date(),{flag:'wx'});
 try{return await run(options)}finally{unlinkSync(lock)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const option=(flag,def,max)=>Math.max(1,Math.min(max,Number.parseInt(process.argv.find(a=>a.startsWith(flag+'='))?.split('=')[1])||def));
 discover({incremental:process.argv.includes('--incremental'),refresh:process.argv.includes('--refresh'),budget:option('--budget',640,1400),pages:option('--pages',1,4),size:option('--size',5,25)}).catch(e=>{console.error(e.message.slice(0,120));process.exitCode=1});
}
