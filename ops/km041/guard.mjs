import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export function verify(dir){
 const index='manifest.json';
 const files=fs.readdirSync(dir,{recursive:true}).map(x=>x.replaceAll('\\','/')).sort().filter(x=>{
  const st=fs.lstatSync(path.join(dir,x));assert(!st.isSymbolicLink()&&(st.isDirectory()||st.isFile()&&st.nlink===1),'Unexpected entry');return st.isFile()&&x!==index;
 });
 assert(!fs.lstatSync(path.join(dir,index)).isSymbolicLink());
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,index),'utf8'));
 assert.deepEqual(files,Object.keys(manifest.files).sort(),'Package file list changed');
 for(const f of files){
  const b=fs.readFileSync(path.join(dir,f));
  assert.equal(createHash('sha256').update(b).digest('hex'),manifest.files[f],f);
  if(f==='verify.mjs')continue;
  assert(!/owner\.key|\.dev\.vars|\.wrangler|(?:synthetic|fixture)[- ](?:review|feedback)|review-demo|__N3X_DRAFTS__|BEGIN [A-Z ]*PRIVATE KEY|(?:sk_live_|gh[pousr]_|github_pat_)[\w-]{12,}|\b[a-z]+:\/\/[^/\s:@"'<>]{1,120}:[^/\s@"'<>]{1,200}@|n3x\.tebex\.io|cloudfront\.net|127\.0\.0\.1|localhost/i.test(b.toString('utf8')),'Package screen failed '+f);
  assert(b.length<=2097152,'Per-file local budget exceeded');
 }
 const cfg=JSON.parse(fs.readFileSync(path.join(dir,'wrangler.jsonc'),'utf8'));
 assert(!cfg.workers_dev&&!cfg.preview_urls&&cfg.assets.run_worker_first&&cfg.no_bundle&&cfg.assets.directory==='assets');
 assert(!['routes','route','d1_databases','services','vars','triggers','account_id','env','r2_buckets'].some(k=>k in cfg));
 return manifest;
}
verify(path.dirname(fileURLToPath(import.meta.url)));
