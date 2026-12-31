// Owner-only metadata. No cloning, rendering of remote HTML or attachment downloads.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import console from 'node:console';
const get=(...args)=>JSON.parse(execFileSync('gh',['api',...args],{encoding:'utf8',maxBuffer:16000000,stdio:['ignore','pipe','ignore']}));
const owner='Mr-Dx-DEV';
if(get('user').login!==owner)throw Error('Owner sign-in required');
const owned=get('--paginate','--slurp','user/repos?affiliation=owner&visibility=all&per_page=100').flat();
const pub=get('--paginate','--slurp','users/'+owner+'/repos?type=owner&per_page=100').flat();
const repos=[...new Map([...pub,...owned].filter(r=>r.owner.login===owner).map(r=>[r.id,r])).values()];
const out=[];
const clean=s=>(s||'').replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|\b\S{42,}\b/g,'[omitted]').slice(0,350);
let cursor=0;
async function scan(){
 while(cursor<repos.length){
 const r=repos[cursor++],base='repos/'+r.full_name;
 const row={name:r.name,url:r.html_url,private:r.private||r.visibility!=='public',fork:r.fork,creator:r.fork?null:owner,description:clean(r.description),license:r.license?.spdx_id??null,language:r.language,pushed:r.pushed_at,archived:r.archived,disabled:r.disabled,topics:r.topics,release:null,media:[],readme:false,flags:[]};
 out.push(row);
 const read=async (tail,flag)=>{
 try{return await new Promise((resolve,reject)=>exec('gh',['api',base+tail],{encoding:'utf8',maxBuffer:6500000,windowsHide:true},(err,s)=>{if(err)reject();else{try{resolve(JSON.parse(s))}catch{reject()}}}))}catch{row.flags.push(flag)}};
 if(r.fork){const info=await read('','upstream');row.parent=info?.parent?.full_name;row.creator=info?.source?.owner?.login||info?.parent?.owner?.login;row.upstream=info?.source?.full_name}
 if(r.disabled||r.size===0){row.flags.push('empty or disabled');continue}
 const releases=await read('/releases?per_page=100','release lookup');
 const release=releases?.filter(x=>!x.draft&&!x.prerelease).sort((a,b)=>b.published_at.localeCompare(a.published_at))[0];
 if(release)row.release=clean(release.tag_name);
 if(releases?.length===100)row.flags.push('release window limited');
 const files=await read('/contents','root listing');
 if(!Array.isArray(files))continue;
 const names=files.map(f=>f.name);
 row.readme=names.some(n=>/^readme/i.test(n));
 row.media=files.filter(f=>/\.(png|jpe?g|webp|gif)$/i.test(f.name)).slice(0,8).map(f=>f.html_url);
 row.manifest=names.filter(n=>/^(fxmanifest\.lua|__resource\.lua|package\.json|requirements\.txt|composer\.json|Cargo.toml|Dockerfile|pyproject.toml|go.mod)$/i.test(n));
 if(row.readme){
 const raw=await read('/readme','readme');
 const src=raw?.content?Buffer.from(raw.content,'base64').toString('utf8'):'';
 row.mentions=[...new Set((src.match(/\b(?:q[bB]-?core|QBox|ESX|qb-spawn|ox_lib|oxmysql|OneSync|LB Phone|snipe-multijob|qb-clothing|fivem-appearance|NUI|FiveM|RedM|Discord\.js|Discord|npm|pnpm|yarn|Docker|Python|Node\.js|WordPress|React|Vite|Laravel|TypeScript|GTA V|Lua)\b/gi)||[]).map(x=>x.toLowerCase()))];
 row.install=/^#+\s*(?:installation|setup|getting started|quick start)/im.test(src);
 row.readmeMedia=/!\[.*?\]\(|<img\b/i.test(src);
 }
 }
}
import {execFile as exec} from 'node:child_process';
await Promise.all(Array.from({length:4},scan));
writeFileSync('.wrangler/km02e1/repos.json',JSON.stringify({at:new Date().toISOString(),visible:pub.length,owned:owned.length,rows:out.sort((a,b)=>a.name.localeCompare(b.name))},null,2),{flag:'wx'});
console.log(pub.length,owned.length,out.length,out.filter(r=>r.private).length,out.filter(r=>r.flags.length).length);
