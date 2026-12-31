// Bounded, read-only default-branch inspection. Never persist source, credentials,
// personal records or README content. Only counts, safe file references and topic labels.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Buffer} from 'node:buffer';
import {existsSync,writeFileSync,mkdirSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import console from 'node:console';
import {confirmed,folder,owner,get} from './owner.mjs';
const rows=confirmed(),exec=promisify(execFile);
mkdirSync(folder+'inspection',{recursive:true});
let cursor=0;
async function query(r,path){
 for(let i=0;i<2;i++)try{
   const {stdout}=await exec('gh',['api','repos/'+owner+'/'+r.name+path],{maxBuffer:40000000,timeout:45000,windowsHide:true});
   return JSON.parse(stdout);
 }catch{if(!i)await wait(800)}
 return null;
}
const skip=/(?:^|\/)(?:node_modules|vendor|dist|cache|logs?|players?|customers?|users?|backups?|dumps?|secrets?|credentials?|identities|data|sessions?|mysql|accounts?|transactions?|__pycache__)(?:\/|$)|\.min\.|\.env|\.sql|\.log$|\.pem$|\.key$|\.pfx$/i;
const readme=/(?:^|\/)readme(?:\.[a-z]+)?$/i;
const license=/^(?:licen[cs]e|copying|notice|copyright)(?:[.-][a-z0-9.-]+)?$/i;
const source=/\.(?:lua|cfg|m?js|jsx|tsx?|cs|cpp|c|h|go|rs|java|asm|s|dart|py|html|md|sh|ps1|bat|cmd|yaml|yml|kt|php|xml|css|cfg|toml|ino|vue|sln|vhd|sv|v|m|ipynb|txt)$|(?:package|tsconfig|composer)\.json$/i;
const manifest=/(?:^|\/)(?:fxmanifest\.lua|__resource\.lua|server\.cfg|config\.lua|server\.lua|main\.lua|client\.lua|package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|pubspec\.yaml|pom\.xml|Makefile|CMakeLists\.txt|main\.dart|index\.html|recipe\.yaml|main\.py|app\.py|.*\.csproj)$/i;
const safeName=p=>p.length<220&&!/[\r\n@]|[a-f0-9]{28,}|\d{10,}/i.test(p);
const checks={
 'Key-like material':/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk_live_|rk_live_|AKIA)[\w-]{15,}|(?:discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w.-]{18,})/i,
 'Credential-like assignment':/(?:sv_licenseKey|steam_webApiKey|(?:bot|api)[_-]?(?:token|key)|(?:db[_-]?)?password|secret[_-]?key|access[_-]?token|mysql_connection_string|client[_-]?secret)\s*(?:[=:]\s*|\s+)["']?(?!example|changeme|demo|your|none|false|env|process|replace|undefined|config|null|xxx|test|placeholder)[\w./+=:@-]{7,}/i,
 'Contact or identifier pattern':/[\w.+-]{2,}@(?!example\.|users\.noreply\.github|localhost)[a-z0-9.-]+\.[a-z]{2,}|(?:identifier\.(?:license|discord|steam):|discord:|steam:)[a-z0-9]{10,}/i,
 'Connection details':/(?:postgres|mysql|mongodb|redis):\/\/[^/\s]{1,70}:[^/\s]{2,80}@|(?:endpoint_add_(?:tcp|udp)|connect)\s+["']?(?!127\.0\.0\.1|0\.0\.0\.0)\d+\.\d+\.\d+\.\d+/i
};
const tags=['FiveM','RedM','ox_inventory','ox_lib','oxmysql','es_extended','QBCore','qb-core','qb-target','qb-menu','qb-input','QBox','ESX','qb-spawn','fivem-appearance','qb-clothing','game_map','data_file','vehicles.meta','LB Phone','snipe-multijob','OneSync','txAdmin','NUI','RegisterNetEvent','qb-inventory','qb-doorlock','mysql-async','Flutter','Dart','Android','SQLite','Firebase','JavaFX','Swing','Maven','Gradle','Tkinter','Flask','Django','TensorFlow','pyttsx3','gTTS','streamlit','OpenAI','whatsapp','ESP32','ARM','AVR','MASM','8086','MIPS','Verilog','CMake','npm','pnpm','yarn','React','Next.js','Vue','Angular','Spring','Express','Node.js','Python','Docker','Rust','cargo','Discord','SDK','install','license','telemetry','database','budget','expense','income','shopping','billing','quiz','student','library','restaurant','bank','weather','hospital','github actions','packet tracer','router','vlan','inventory','spending','ticket','payment','attendance','salary','password','simulation','assembly','cache','algorithm','fuel','HUD','seatbelt','transmission','props','weapons','apartment','police','clothing','garage','housing','business','jobs','payroll','dispatch','mechanic','manual'];
function inventory(tree){
 return tree.filter(f=>f.type==='blob'&&safeName(f.path)&&!skip.test(f.path)&&f.size>0&&(f.size<185000||(!f.path.includes('/')&&readme.test(f.path)&&f.size<2500000)));
}
function sample(entries){
 const picks=new Set();
 const take=(re,n,root=false)=>{for(const e of entries.filter(x=>re.test(x.path)&&(!root||!x.path.includes('/'))).slice(0,n))picks.add(e)};
 take(readme,1,true);take(license,3,true);take(manifest,6,true);take(source,5,true);
 take(/(?:^|\/)(?:.*\.(?:ps1|reg|cmd|bat)|\.github\/workflows\/.*\.ya?ml)$/i,3);
 take(/(?:^|\/)(?:server\.cfg|permissions\.cfg|config\.cfg|.*webhook.*\.lua|server_config\.lua|sv_config\.lua|svconfig\.lua|db\.py|settings\.py)$/i,7);
 take(/(?:^|\/)(?:README|readme)\.md$/,2);
 take(/(?:^|\/)fxmanifest\.lua$/i,3);
 for(const re of [/\/(?:main\.(?:java|py|dart|c|rs)|server\.cfg|config\.lua)$/i,/\/fxmanifest\.lua$/i,/\/(?:server|client)(?:\/main)?\.lua$/i,/\.(?:py|java|go|rs|asm|cpp|ts|tsx|lua|s|js|cs|html|c|dart)$/i]){
  const list=entries.filter(e=>re.test(e.path));if(list.length){picks.add(list[0]);picks.add(list[Math.floor(list.length/2)])}
 }
 if(![...picks].some(x=>readme.test(x.path)))take(readme,1);
 if(!picks.size)take(source,4);
 return [...picks].slice(0,28);
}
async function scan(r){
 const file=folder+'inspection/'+r.id+'.json';
 if(existsSync(file))return;
 const result={id:r.id,name:r.name,head:null,parent:null,upstream:null,files:[],warnings:[],flags:{},keywords:[],root:[],truncated:false};
 const info=r.fork?await query(r,''):null;
 if(r.fork){result.parent=info?.parent?.full_name||null;result.upstream=info?.source?.full_name||result.parent}
 const pin=({'Employment-LB-Phone':'6bad454b56787e3a7cb0c37bb2511e372865824f','devyn-backitems':'a48684effb24ed54a5f25ada8217fc5ae75e2721'})[r.name];
 const tip=await query(r,'/commits/'+encodeURIComponent(pin||(existsSync(folder+'audit/'+r.id+'.json')&&get('audit/'+r.id+'.json').head)||r.branch));
 if(!tip){result.warnings.push(r.size===0?'Empty or no accessible commit':'Commit unavailable');writeFileSync(file,JSON.stringify(result));return}
 result.head=tip.sha;
 const path='/git/trees/'+tip.commit.tree.sha;
 const top=await query(r,path);
 const deep=top?.tree.some(x=>x.type==='tree')?await query(r,path+'?recursive=1'):top;
 result.truncated=!deep||deep.truncated===true;
 const index=new Map([...(top?.tree||[]),...(deep?.tree||[])].map(x=>[x.path,x]));
 const tree=[...index.values()],entries=inventory(tree).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path));
 result.root=(top?.tree||[]).filter(x=>safeName(x.path)&&!skip.test(x.path)&&!/\d{6}/.test(x.path)).map(x=>x.path).slice(0,16);
 result.paths=tree.length;
 result.sourceCount=entries.filter(x=>source.test(x.path)||manifest.test(x.path)).length;
 result.sensitivePaths=tree.filter(x=>/(?:^|\/)(?:\.env$|[^/]*\.(?:pem|key|pfx|sql|sqlite|bak|db|dump|log)$|secrets?\.|credentials?\.)/i.test(x.path)).length;
 result.licenseCount=tree.filter(x=>license.test(x.path.split('/').pop())).length;
 result.artifacts=tree.filter(x=>/\.(?:exe|msi|dll|rar|zip|7z|pak|bin|jar|apk)$/i.test(x.path)).length;
 result.formats=[...new Set(tree.filter(t=>t.type==='blob').map(t=>t.path.split('.').at(-1).toLowerCase()).filter(t=>['png','jpg','pdf','docx','zip','rar','pkt','exe','sql','lua','py','html','js','json','cs','asm','ino','cpp','java','txt','md','v','ipynb','kt','dart','pptx','sln','yml','ts','go','rs','jar','c','csproj','ymap','yft','ytd','xml','ytyp','ybn'].includes(t)))];
 const present=new Set();
 for(const f of sample(entries)){
  const b=await query(r,'/git/blobs/'+f.sha);
  if(!b?.content){result.warnings.push('Unreadable file');continue}
  const body=Buffer.from(b.content,'base64').toString('utf8');
  if(body.includes('\0'))continue;
  const type=readme.test(f.path)?'README':license.test(f.path)?'licence':'source';
  result.files.push({file:f.path,type});
  const src=body.toLowerCase();
  if(type==='licence'){
   const candidates=[r.owner,result.upstream?.split('/')[0],'Microsoft','QBCore','GitHub','Obra'].filter(Boolean);
   result.notice=[...new Set([...(result.notice||[]),...candidates.filter(c=>body.split(/\r?\n/).some(line=>/copyright|©/i.test(line)&&line.toLowerCase().includes(c.toLowerCase())))])];
   if(src.includes('permission is hereby granted, free of charge'))result.mitText=true;
  }
  for(const t of tags)if(new RegExp('(?:^|[^a-z0-9])'+t.toLowerCase().replaceAll('.','\\.')+'(?:$|[^a-z0-9])').test(src))present.add(t);
  for(const [kind,re] of Object.entries(checks))if(re.test(body))(result.flags[kind]??=[]).push(f.path);
 }
 result.keywords=[...present];
 writeFileSync(file,JSON.stringify(result,null,2),{flag:'wx'});
}
async function worker(){while(cursor<rows.length){const r=rows[cursor++];await scan(r);if(cursor%10===0)console.log(cursor)}}
await Promise.all(Array.from({length:5},worker));
console.log('Inspected',rows.length);
