import {version} from '../kwelq-studio/build.mjs';
import {freeResources} from '../storefront-local/free.ts';
import {screen,safe,sha} from '../apps/asset-policy.mjs';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
export async function buildSite(id){
 const files=await version(id);
 const pins=freeResources.map(r=>r.revision);
 assert.deepEqual(pins,['6bad454b56787e3a7cb0c37bb2511e372865824f','a48684effb24ed54a5f25ada8217fc5ae75e2721']);
 const js='kwelq-desk/collection.js',css='kwelq-desk/collection.css';
 safe(js);safe(css);
 if(id!=='support'){
  const result=await build({entryPoints:[js],metafile:true,bundle:true,write:false,minify:true,define:{__RESOURCES__:JSON.stringify(freeResources)},platform:'browser'});
  for(const f of Object.keys(result.metafile.inputs))assert([js,'<define:__RESOURCES__>'].includes(f));
  for(const [key,extra] of [['assets/site.js',result.outputFiles[0].text],['assets/site.css',readFileSync(css,'utf8')]]){
   const data=files.get(key)+'\n'+extra;screen(data,key);files.set(key,data);
  }
 }
 files.delete('sha256.json');
 files.set('sha256.json',JSON.stringify(Object.fromEntries([...files].map(([k,v])=>[k,sha(v)])),null,2)+'\n');
 return files;
}