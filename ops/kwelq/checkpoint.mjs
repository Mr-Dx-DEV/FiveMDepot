// Build a local review export from explicit, Git-normalized files. No Git writes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {Buffer} from 'node:buffer';
import {SECRET_PATTERNS} from '../../scripts/asset-policy.mjs';

const base='dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
assert.equal(git('rev-parse','HEAD'),base);
assert.equal(git('branch','--show-current'),'develop');
assert.equal(git('diff','--cached','--name-only'),'');
assert.equal(process.version,'v22.24.0');
const dir='.wrangler/km03-local';
assert.equal(fs.realpathSync.native(dir),resolve(dir));
assert.equal(git('check-ignore',dir+'/review.json'),dir+'/review.json');
const work=fs.mkdtempSync(dir+'/review-');
const repo=join(work,'regression'),scope=join(work,'checkpoint');
fs.mkdirSync(repo);
const sources=[
 '.github/workflows/ci.yml',
 ...['catalogue.ts','free.ts','worker.ts'].map(f=>'storefront-local/'+f),
 ...['.gitattributes','asset-policy.mjs','build.mjs','forms.ts','hosts.mjs','hosts.test.mjs','media.json',
 'preview.jsonc','preview.ts','providers.ts','route.ts','site.css','site.js','site.ts','ui.ts',
 'agency/art.ts','agency/theme.js','store/theme.js','verify-closed.mjs','check-preview.mjs'].map(f=>'apps/'+f),
 ...['agency','docs','support','store'].flatMap(id=>['app.json','index.ts','theme.css','wrangler.jsonc'].map(f=>'apps/'+id+'/'+f)),
 ...['.gitattributes','agency.webp','employment.webp','backitems.webp','n3x.webp','dm-license.txt','drive-license.txt','dm.woff2','drive.woff2'].map(f=>'apps/media/'+f)
].sort();
assert.equal(new Set(sources).size,49);
const digest=b=>createHash('sha256').update(b).digest('hex');
const write=(p,bytes)=>{
 fs.mkdirSync(dirname(p),{recursive:true});
 fs.writeFileSync(p,bytes,{flag:'wx'});
};
const blobs={};
for(const f of sources){
 assert.equal(fs.realpathSync.native(f),resolve(f));
 const binary=/\.(txt|woff2|webp)$/.test(f);
 const raw=fs.readFileSync(f);
 const data=binary?raw:Buffer.from(raw.toString('utf8').replaceAll('\r\n','\n'));
 const oid=git('hash-object','--path='+f,f);
 assert.equal(execFileSync('git',['hash-object','--stdin'],{input:data,encoding:'utf8'}).trim(),oid,f);
 const text=data.toString('utf8');
 const filtered=f==='apps/hosts.test.mjs'?text.replace('user@www.kwelq.com','').replace('www.kwelq.com@other.invalid',''):text;
 if(SECRET_PATTERNS.some(re=>re.test(text))||
   /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i.test(filtered.replaceAll('name@example.com',''))||
   /(?:nextauth_secret|admin_password|resend_api_key)\s*[:=]/i.test(text)){
   throw Error('Manual source review required for '+f);
 }
 blobs[f]={oid,sha256:digest(data)};
 write(join(scope,f),data);
}
const manifest=JSON.stringify({base,blobs},null,2)+'\n';
write(join(work,'manifest.json'),manifest);
const archive=resolve(work,'checkpoint.zip');
execFileSync('tar.exe',['-a','-cf',archive,'-C',resolve(scope),...sources]);
assert.deepEqual(execFileSync('tar.exe',['-tf',archive],{encoding:'utf8'}).trim().split(/\r?\n/).sort(),sources);
const verify=join(work,'readback');
fs.mkdirSync(verify);
execFileSync('tar.exe',['-xf',archive,'-C',verify]);
for(const f of sources)assert.equal(digest(fs.readFileSync(join(verify,f))),blobs[f].sha256);
const baseArchive=resolve(work,'base.tar');
git('archive','--format=tar','--output='+baseArchive,base);
execFileSync('tar.exe',['-xf',baseArchive,'-C',repo]);
for(const f of sources){
 const path=join(repo,f);
 fs.mkdirSync(dirname(path),{recursive:true});
 if(f!=='.github/workflows/ci.yml')assert(!fs.existsSync(path));
 fs.copyFileSync(join(verify,f),path);
}
const info={work,base,files:sources.length,manifest:digest(manifest),archive:digest(fs.readFileSync(archive))};
write(join(work,'identity.json'),JSON.stringify(info,null,2)+'\n');
console.log(info);
