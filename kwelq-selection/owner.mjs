import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {createHash} from 'node:crypto';
import {z} from 'zod';
export const folder='.wrangler/selection/',owner='Mr-Dx-DEV';
export const digest=v=>createHash('sha256').update(v).digest('hex');
export function selection(){
 const bytes=readFileSync('.wrangler/owner/kwelq-selection.json');
 const file=z.strictObject({owner:z.literal(owner),mode:z.literal('local-review-only'),repositories:z.array(z.strictObject({
   id:z.string().regex(/^[1-9]\d+$/),name:z.string().regex(/^[A-Za-z0-9_.-]+$/),site:z.enum(['Agency','N3X','Review']),keep:z.boolean()
 })).length(72)}).parse(JSON.parse(bytes));
 return {hash:digest(bytes),rows:file.repositories};
}
export function validate(file,remote){
 const ids=new Map(remote.map(r=>[String(r.id),r])),names=new Set();
 if(remote.length!==72||ids.size!==72||file.rows.length!==72)throw Error('Count differs from approved snapshot');
 for(const r of file.rows){
  const actual=ids.get(r.id);
  if(!actual||names.has(r.name.toLowerCase())||actual.name!==r.name||actual.owner!==owner||actual.visibility!=='public')throw Error('Owner, identity, name or visibility mismatch');
  ids.delete(r.id);names.add(r.name.toLowerCase());
 }
 const retained=file.rows.filter(r=>r.keep);
 if(retained.length!==61||retained.filter(r=>r.site==='N3X').length!==31||retained.filter(r=>r.site==='Agency').length!==29||!retained.some(r=>r.name==='superpowers'&&r.site==='Review'))throw Error('Unexpected destination or pending state');
 return retained;
}
export const get=file=>JSON.parse(readFileSync(folder+file,'utf8'));
export function confirmed(){
 const file=selection(),verified=get('verified.json');
 if(file.hash!==verified.hash)throw Error('Revalidate the changed selection before opening the gallery');
 const retained=validate(file,verified.remote);
 return retained.map(r=>({...verified.remote.find(x=>x.id===r.id),...r}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=selection();
 const data=JSON.parse(execFileSync('gh',['api','--paginate','--slurp','users/'+owner+'/repos?type=owner&per_page=100'],{maxBuffer:4000000,encoding:'utf8',stdio:['ignore','pipe','ignore']})).flat();
 const remote=data.map(r=>({id:String(r.id),name:r.name,owner:r.owner.login,visibility:r.visibility,branch:r.default_branch,license:r.license?.spdx_id??null,fork:r.fork,size:r.size,disabled:r.disabled,archived:r.archived,language:r.language,pushed:r.pushed_at}));
 validate(file,remote);
 writeFileSync(folder+'verified.json',JSON.stringify({at:new Date().toISOString(),hash:file.hash,remote},null,2),{flag:'wx'});
 console.log('Validated',file.hash);
}