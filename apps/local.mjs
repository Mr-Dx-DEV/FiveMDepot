// Local harness only. No remote bindings, disk sessions or network egress.
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { URL, pathToFileURL } from 'node:url';
import console from 'node:console';
import process from 'node:process';
import { output, check } from './build.mjs';
import { assets } from './asset-policy.mjs';

export async function runtime(id,code,bindings={},port=0,files=assets(id)) {
  const mf=new Miniflare(convertV4MiniflareOptions({
    host:'127.0.0.1',port,compatibilityDate:'2026-12-08',bindings,
    modules:[{type:'ESModule',path:'index.js',contents:code??readFileSync(output(id)+'/index.js','utf8')}],
    outboundService:()=>new Response(null,{status:403}),
    serviceBindings:{ASSETS:request=>{
      const path='assets'+new URL(request.url).pathname;
      const data=files.get(path);
      return data?new Response(data,{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.webp')?'image/webp':path.endsWith('.woff2')?'font/woff2':path.endsWith('.txt')?'text/plain':'image/jpeg'}}):new Response(null,{status:404});
    }}
  }));
  await mf.ready;
  return mf;
}
export async function local(port=0,review=false,files) {
  const plugins=[];
  if(review){
    const {reviewRecords}=await import('./catalogue-review.mjs');
    const records=reviewRecords();
    plugins.push({name:'loopback-catalogue',setup(builder){
      builder.onLoad({filter:/[\\/]apps[\\/]store[\\/]records\.ts$/},()=>({
        contents:'export const records='+JSON.stringify(records),loader:'js'
      }));
    }});
  }
  const bundle=await build({stdin:{contents:`
    import {route} from './apps/route';
    export default {fetch(req,env){
      if(new URL(req.url).hostname!=='127.0.0.1') return new Response(null,{status:403});
      return route(req,env);
    }}`,resolveDir:process.cwd()},bundle:true,plugins,write:false,platform:'browser',format:'esm',target:'es2022'});
  const mf=await runtime('preview',bundle.outputFiles[0].text,{},port,files);
  return {origin:(await mf.ready).origin,close:()=>mf.dispose()};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  await check('preview');
  const review=process.argv.includes('--review');
  const running=await local(review?8801:8802,review);
  console.log(review?'Private review · purchases disabled':'Local only',running.origin+'/agency/');
  process.once('SIGINT',()=>running.close());
}
