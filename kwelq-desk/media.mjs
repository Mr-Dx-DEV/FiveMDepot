// References only. No remote image requests or media redistribution.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root='.wrangler/km02e1/';
const {rows}=JSON.parse(readFileSync(root+'repos.json','utf8'));
const index={};
let cursor=0;
async function list(base,path){
 const {stdout}=await run('gh',['api','repos/Mr-Dx-DEV/'+base+'/contents/'+path],{maxBuffer:4000000,windowsHide:true});
 return JSON.parse(stdout);
}
async function collect(){
 while(cursor<rows.length){
  const r=rows[cursor++];
  if(r.disabled||!r.readme)continue;
  const found=new Set(r.media);
  let budget=6;
  async function scan(path){
    if(!budget--)return;
    let files;
    try{files=await list(r.name,path)}catch{return}
    if(!Array.isArray(files))return;
    const dirs=files.filter(f=>f.type==='dir'&&/^(?:docs?|screenshots?|images?|media|assets?|examples?|preview|pictures?|\.github|gallery)$/i.test(f.name));
    for(const f of files)if(f.type==='file'&&/\.(?:png|webp|jpe?g|gif)$/i.test(f.name)&&/^[a-z0-9._ -]{1,80}$/i.test(f.name)&&f.html_url?.startsWith(r.url+'/blob/'))found.add(f.html_url);
    if(path.split('/').length<3)for(const dir of dirs)if(budget>0)await scan(dir.path);
  }
  await scan(''); index[r.name]=[...found].slice(0,12);
 }
}
await Promise.all(Array.from({length:3},collect));
writeFileSync(root+'media.json',JSON.stringify(index),{flag:'wx'});