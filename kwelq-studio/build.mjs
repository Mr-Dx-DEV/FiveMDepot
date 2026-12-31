// KM02E overlay. Never modify KM03 dist, pins, configs or public routes.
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
  const inputs=['motion.js','field.js','market.js','shop.js','learn.js','studio.js'];
  const styles=['motion.css',...(store?['market.css','shop.css']:[]),'studio.css'];
  for(const n of [...inputs,...styles])safe('kwelq-studio/'+n);
  const result=await build({entryPoints:['kwelq-studio/motion.js'],bundle:true,write:false,
    define:{__MARKET__:String(store),__FREE__:JSON.stringify(store?freeResources.map(({slug,title,description,compatibility,requirements,release,revision,licence})=>({slug,title,description,compatibility,requirements,release,revision,licence,cents:0,category:'free-assets'})):[])},minify:true,platform:'browser',target:'es2022',metafile:true});
  for(const file of Object.keys(result.metafile.inputs)){
    if(file!=='<define:__FREE__>'&&!inputs.some(n=>'kwelq-studio/'+n===file)) throw Error('Unexpected input');
  }
  const js=result.outputFiles[0].text;
  const css=styles.map(n=>readFileSync('kwelq-studio/'+n,'utf8')).join('\n');
  for(const [key,data] of [['assets/site.js',js],['assets/site.css',css]]){
    let source=files.get(key);
    if(key.endsWith('.js')&&(id==='agency'||id==='preview')){
      safe('kwelq-studio/sculpture.js');
      const previous=readFileSync('apps/agency/theme.js','utf8');
      if(!source.includes(previous))throw Error('Agency source drift');
      source=source.replace(previous,()=>readFileSync('kwelq-studio/sculpture.js','utf8'));
    }
    const value=source+'\n'+data;
    screen(value,key);
    files.set(key,value);
  }
  files.delete('sha256.json');
  files.set('sha256.json',JSON.stringify(Object.fromEntries([...files].map(([k,v])=>[k,sha(v)])),null,2)+'\n');
  return files;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const root='.wrangler/km02e';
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
