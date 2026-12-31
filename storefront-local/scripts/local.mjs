// Test-only workerd harness. No Wrangler configuration, persisted data, or outbound services.
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import console from 'node:console';
import process from 'node:process';
import { readFile } from 'node:fs/promises';
import { assets } from './asset-policy.mjs';

export async function local(port=0, review=false) {
  const files = assets();
  const define = {};
  if (review) {
    const { drafts } = await import('../catalogue.ts');
    const input = JSON.parse(await readFile(new URL('../inventory.json',import.meta.url),'utf8'));
    define.__N3X_DRAFTS__ = JSON.stringify(drafts(input));
  }
  const bundle = await build({entryPoints:[fileURLToPath(new URL('../worker.ts',import.meta.url))],
    define,bundle:true,format:'esm',platform:'browser',target:'es2022',metafile:true,write:false});
  const inputs = Object.keys(bundle.metafile.inputs).map(s=>s.replaceAll('\\','/'));
  if (inputs.some(s=>s.includes('worker/src/') && !/worker\/src\/domain\/(catalogue|seo|sanitize|resources)\.ts$/.test(s)))
    throw Error('Unexpected Worker dependency');
  const mf = new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port,
    modules:[{type:'ESModule',path:'catalogue.js',contents:bundle.outputFiles[0].text}],
    compatibilityDate:'2026-06-01',outboundService:()=>new Response(null,{status:403}),
    serviceBindings:{ASSETS:request=>{
      const file = files.get(new URL(request.url).pathname);
      return file ? new Response(file.bytes,{headers:{'Content-Type':file.type}}) : new Response(null,{status:404});
    }}}));
  const origin = (await mf.ready).origin;
  return {origin,files,close:()=>mf.dispose()};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const site = await local(8796,process.argv.includes('--review'));
  console.log('Local catalogue',site.origin);
  process.once('SIGINT',()=>site.close());
}
