import { build } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import process from 'node:process';
import console from 'node:console';
import { assets, targets, safe, screen, sha } from './asset-policy.mjs';

export const root=fileURLToPath(new URL('../',import.meta.url));
export const output=id=>id==='preview'?'apps/dist':'apps/'+id+'/dist';
// Apply the closed release profile even when just one package is built or
// verified outside CI. Never include input values or parse excerpts in errors.
export function verifyClosedConfig(id,raw){
  if(!targets.includes(id))throw Error('Unknown app');
  const expected={
    name:'kwelq-'+id,main:'dist/index.js',compatibility_date:'2026-12-08',
    workers_dev:false,preview_urls:false,
    assets:{directory:'dist/assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
    build:{command:'node apps/build.mjs verify '+id}
  };
  let config;
  try{config=JSON.parse(raw)}catch{throw Error('Invalid configuration for '+id)}
  if(!isDeepStrictEqual(config,expected))throw Error('Closed configuration required for '+id);
}
const shared=['apps/public-media.mjs','apps/identity.ts','apps/hosts.mjs','apps/site.ts','apps/ui.ts','worker/src/domain/sanitize.ts',...targets.slice(0,4).map(n=>'apps/'+n+'/app.json')];
const visual=(...modules)=>modules.map(name=>'kwelq-visual/'+name+'.mjs');
const perSite={
  agency:['apps/agency/enquiry.ts','apps/providers.ts','apps/agency/art.ts','apps/forms.ts','apps/sections.ts','apps/review-panel.mjs',...visual('developers','ribbons','contact','services')],
  support:['apps/forms.ts'],
  docs:visual('guides'),
  store:['apps/store/catalogue.ts','apps/store/records.ts','apps/sections.ts','apps/review-panel.mjs',...visual('developers','categories','showcase','terrain')],
};
const entry=id=>'apps/'+id+(['store','docs'].includes(id)?'/public.ts':'/index.ts');
export function workerInputs(id){
  if(!targets.includes(id)) throw Error('Unknown app');
  const preview=id==='preview';
  return new Set([...shared,...(preview?['apps/preview.ts','apps/route.ts']:[]),
    ...(preview?Object.keys(perSite):[id]).flatMap(key=>[entry(key),...perSite[key]])]);
}
export async function candidate(id){
  const allowed=workerInputs(id);
  const preview=id==='preview';
  // Catalogue, private drafts and old resource renderers are outside this graph.
  const result=await build({entryPoints:[preview?'apps/preview.ts':entry(id)],
    bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,metafile:true,write:false});
  for(const input of Object.keys(result.metafile.inputs)){
    const path=input.replace(/ with \{ type: 'json' \}$/,'');
    if(/^node_modules\/(hono|zod)\//.test(path)) continue;
    if(!allowed.has(path)) throw Error('Unexpected input '+path);
    safe(path);
  }
  const files=assets(id);
  const code=result.outputFiles[0].text;
  screen(code,id);
  for(const [name,content] of [['index.js',code],...files]){
    if(/\.(?:js|css)$/.test(name)&&/employment|backitems|lb phone|hero-city\.jpg|\/portfolio\/employment|syntheticInbox|TEST DATA/i.test(String(content)))
      throw Error('Held content in '+id+'/'+name);
  }
  files.set('index.js',code);
  const hashes=Object.fromEntries([...files].map(([name,data])=>[name,sha(data)]));
  files.set('sha256.json',JSON.stringify(hashes,null,2)+'\n');
  return files;
}
export async function check(id,write=false) {
  if(!targets.includes(id))throw Error('Unknown app');
  const config=id==='preview'?'apps/preview.jsonc':'apps/'+id+'/wrangler.jsonc';
  safe(config);
  verifyClosedConfig(id,readFileSync(config,'utf8'));
  const files=await candidate(id);
  const out=output(id);
  for(const dir of [out,out+'/assets']){
    if(write&&!existsSync(dir)) {
      safe(join(dir,'..'));
      mkdirSync(dir);
    }
    safe(dir);
    for(const name of readdirSync(dir)){
      const full=join(dir,name);
      safe(full);
      if(dir===out&&name==='assets'&&lstatSync(full).isDirectory()) continue;
      if(!files.has((dir===out?'':'assets/')+name)||!lstatSync(full).isFile()||lstatSync(full).nlink!==1)
        throw Error('Unlisted output for '+id);
    }
  }
  verifyOutput(out,files,write);
  return sha(files.get('sha256.json'));
}

// Existing packages are evidence. Refuse stale or partially populated output
// before writing anything. Identical packages may be verified repeatedly.
export function verifyOutput(out,files,write=false){
  const present=[...files.keys()].filter(name=>existsSync(join(out,name)));
  if(present.length&&present.length!==files.size)throw Error('Incomplete output. Use a fresh directory.');
  for(const [name,data] of files){
    const path=join(out,name);
    if(write&&!present.length)writeFileSync(path,data,{flag:'wx'});
    if(sha(readFileSync(path))!==sha(data))throw Error('Output mismatch. Use a fresh directory.');
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  process.chdir(root);
  const [command,...ids]=process.argv.slice(2);
  if(!['build','verify'].includes(command)) throw Error('Specify build or verify');
  for(const id of ids.length?ids:targets) console.log(id,await check(id,command==='build'));
}
