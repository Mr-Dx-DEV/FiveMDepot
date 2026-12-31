import {spawnSync} from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {tree,files,hosts,write,dump,sha} from './common.mjs';
const [source,output]=process.argv.slice(2);
const dir=path.resolve(output);fs.mkdirSync(dir);
const result={};
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(?:systemroot|comspec|pathext|path|windir|tmp|temp|userprofile|appdata|localappdata|homedrive|homepath|os)$/i.test(k)));
Object.assign(env,{CI:'true',WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',WRANGLER_LOG_PATH:dir+'/dry.log'});
for(const site of Object.keys(hosts)){
 const cwd=dir+'/copy/'+site,out=dir+'/emitted/'+site;
 fs.cpSync(source+'/'+site,cwd,{recursive:true});
 const refs=tree(cwd);
 const r=spawnSync(process.execPath,[path.resolve('node_modules/wrangler/bin/wrangler.js'),'deploy','--dry-run','--outdir',out],{cwd,env,encoding:'utf8',windowsHide:true});
 const log=r.stdout+'\n'+r.stderr;write(dir+'/'+site+'.log',log);
 assert.equal(r.status,0,site+' dry run failed');
 const emitted=files(out);
 const workerMatch=emitted.some(k=>sha(fs.readFileSync(out+'/'+k))===refs['worker.mjs']);
 console.log(site,emitted,workerMatch);
 assert(workerMatch);
 assert(emitted.every(k=>k==='README.md'||k==='worker.mjs'));
 result[site]={workerMatch,emitted,warnings:(log.match(/WARNING/gi)||[]).length};
}
write(dir+'/result.json',dump(result));
