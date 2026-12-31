// KM02D overlay. Never modify KM03 dist, pins, configs or public routes.
import {build} from 'esbuild';
import {readFileSync,mkdirSync,writeFileSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {candidate} from '../apps/build.mjs';
import {freeResources} from '../storefront-local/free.ts';
import {screen,safe,sha,targets} from '../apps/asset-policy.mjs';

export async function version(id) {
  const files=await candidate(id);
  const store=id==='store'||id==='preview';
  const inputs=['motion.js','field.js','market.js'];
  const styles=['motion.css',...(store?['market.css']:[])];
  for(const n of [...inputs,...styles])safe('kwelq-motion/'+n);
  const result=await build({entryPoints:['kwelq-motion/motion.js'],bundle:true,write:false,
    define:{__MARKET__:String(store),__FREE__:JSON.stringify(store?freeResources.map(({slug,title,description,compatibility})=>({slug,title,description,compatibility,cents:0,category:'free-assets'})):[])},minify:true,platform:'browser',target:'es2022',metafile:true});
  for(const file of Object.keys(result.metafile.inputs)){
    if(file!=='<define:__FREE__>'&&!inputs.some(n=>'kwelq-motion/'+n===file)) throw Error('Unexpected input');
  }
  const js=result.outputFiles[0].text;
  const css=styles.map(n=>readFileSync('kwelq-motion/'+n,'utf8')).join('\n');
  for(const [key,data] of [['assets/site.js',js],['assets/site.css',css]]){
    const value=files.get(key)+'\n'+data;
    screen(value,key);
    files.set(key,value);
  }
  files.delete('sha256.json');
  files.set('sha256.json',JSON.stringify(Object.fromEntries([...files].map(([k,v])=>[k,sha(v)])),null,2)+'\n');
  return files;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const root='.wrangler/km02d';
  mkdirSync(root,{recursive:true});
  safe(root);
  const out=mkdtempSync(root+'/candidate-');
  for(const id of targets){
    const files=await version(id);
    mkdirSync(join(out,id,'assets'),{recursive:true});
    for(const [path,data] of files){
      writeFileSync(join(out,id,path),data,{flag:'wx'});
      if(sha(readFileSync(join(out,id,path)))!==sha(data)) throw Error('Readback mismatch');
    }
    console.log(out,id,sha(files.get('sha256.json')));
  }
}
