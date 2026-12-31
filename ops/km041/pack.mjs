// Offline deterministic packer. Requires a frozen export and local esbuild.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {read,sha,json,dump,tree,write,hosts} from './common.mjs';
const here=path.dirname(fileURLToPath(import.meta.url))+'/';
const input=path.resolve(process.argv[2])+'/',output=path.resolve(process.argv[3])+'/';
const policy=json(here+'approved.json');
assert.deepEqual(tree(input),policy.files,'Unexpected input bytes');
assert(!fs.existsSync(output),'Use an empty new output path');
const map=json(input+'files.json');
const origin=Object.fromEntries(Object.entries(hosts).map(([id,h])=>[id,'https://'+h]));
const filter=x=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function prepare(text,site,key,preview){
 if(key.endsWith('__guide.js'))text=text.replace("if(!response.ok)","if(response.status===204)throw Error('Disabled');if(!response.ok)");
 if(preview)return text;
 if(key.endsWith('site.js'))text=text.replace(/\(location\.origin\+"\/"\+([a-z])\)/g,(_,name)=>'('+JSON.stringify(Object.fromEntries(Object.entries(origin).slice(0,4)))+'['+name+'])');
 if(key.endsWith('__guide.js')){
  text=text.replace("site=location.pathname.split('/')[1],home='/'+site+'/'","site='"+site+"',home='/'")
  .replace('new URL(src.href,location.origin)',"new URL(src.href.startsWith('/'+site+'/')?src.href.slice(site.length+1):src.href,location.origin)");
 }
 if(key.endsWith('.xml'))return text.replaceAll('https://preview.kwelq.com/'+site+'/',origin[site]+'/');
 // Only root-relative application paths. Never rewrite external URLs or text.
 return text.replace(/((?:href|src|action|poster|data-href|data-url)=["']|url\(["']?)\/(agency|docs|support|store)\//g,(_,start,target)=>start+(target===site?'':origin[target])+'/');
}
const included=new Set();
for(const site of ['agency','docs','support','store']){
 const xml=read(input+'objects/'+map[site+'/sitemap.xml'].hash);
 for(const [,key] of xml.matchAll(/<loc>https:\/\/preview\.kwelq\.com\/([^<]+)<\/loc>/g)){
  assert(policy.pages[key]);included.add(key);
 }
}
assert.equal(included.size,110);
const results=[];
for(const [target,host] of Object.entries(hosts)){
 const preview=target==='preview',admin=target==='admin',gate=preview||admin;
 const dir=output+target+'/',routes={},index=[];
 let bytes=0,html=0;
 const wanted=Object.keys(map).sort().filter(key=>preview?!key.startsWith('admin/'):key.startsWith(target+'/'));
 for(const key of wanted){
  const {hash,mime}=map[key],site=key.split('/')[0];
  const url=preview?'/'+key:key.slice(site.length);
  const raw=fs.readFileSync(input+'objects/'+hash);
  assert.equal(sha(raw),hash);
  const text=/^(text\/|application\/xml)/.test(mime);
  const buf=text?Buffer.from(prepare(raw.toString('utf8').replaceAll('\r\n','\n'),site,key,preview)):raw;
  if(mime==='text/html'&&!key.endsWith('404.html')){
   html++;
   if(!admin&&included.has(key)){
    const row=policy.pages[key];
    assert(row,'Unapproved route');
    index.push({site,words:(row.title+' '+row.desc+' '+key).toLowerCase(),anchor:'<p><a href="'+filter(url)+'">'+filter(row.title)+'</a></p>'});
   }
  }
  const digest=sha(buf),f=dir+'assets/objects/'+digest+'.bin';
  if(!fs.existsSync(f)){write(f,buf);bytes+=buf.length}
  routes[url]={mime,hash:digest};
 }
 assert(html&&bytes<10000000,'Asset limit');
 const revision=sha(dump(routes));
 const snapshots={};
 for(const id of (preview?['agency','store','docs','support']:[target])){
  const entries=Object.entries(routes).filter(([key])=>!preview||key.startsWith('/'+id+'/'));
  snapshots[id]=sha(dump([target,id,entries]));
 }
 const constants={SNAPSHOTS:snapshots,ORIGIN:origin[target],TARGET:target,ADMIN:admin,PREVIEW:preview,MAP:routes,INDEX:index,REVISION:revision};
 const contents=read(here+'aliases.mjs').replace('export function destination','function destination')+'\n'+(gate?read(here+'access.source'):'')+'\n'+read(here+'gateway.source')+'\n'+read(here+'worker.source');
 const worker=(await build({stdin:{contents,resolveDir:process.cwd(),loader:'ts'},define:Object.fromEntries(Object.entries(constants).map(([k,v])=>[k,JSON.stringify(v)])),bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'inline',write:false})).outputFiles[0].contents;
 assert(gzipSync(worker).length<350000,'Worker size budget');
 write(dir+'worker.mjs',worker);
 const config={name:'kwelq-'+target+'-review',main:'worker.mjs',compatibility_date:'2026-12-08',no_bundle:true,workers_dev:false,preview_urls:false,rules:[{type:'Text',globs:[],fallthrough:false},{type:'Data',globs:[],fallthrough:false}],assets:{directory:'assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'},build:{command:'node verify.mjs'}};
 write(dir+'wrangler.jsonc',dump(config));
 write(dir+'verify.mjs',read(here+'guard.mjs'));
 const record={version:'KM04.1-local.1',target,host,revision,html,entries:wanted.length,assetBytes:bytes,workerBytes:worker.length,gzipBytes:gzipSync(worker).length,files:tree(dir)};
 write(dir+'manifest.json',dump(record));
 const {pathToFileURL}=await import('node:url');
 await import(pathToFileURL(dir+'verify.mjs').href);
 results.push({target,manifest:sha(dump(record)),html,bytes});
}
console.log(results);
