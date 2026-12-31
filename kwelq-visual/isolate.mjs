// Run from the checkout root. Copy only the inputs for the requested local check.
import {constants,copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve,relative,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import process from 'node:process';
import {createRequire} from 'node:module';
import console from 'node:console';
import assert from 'node:assert/strict';
import {LOCAL_IDENTITY,PUBLIC_FILES} from '../scripts/asset-policy.mjs';
import {publicMedia} from '../apps/public-media.mjs';
import {workerInputs,output} from '../apps/build.mjs';
import {targets,sha,safe} from '../apps/asset-policy.mjs';

const mode=process.argv[2];
assert.ok(['apps','clean','restore','admin','legacy','preview','workers','diagnostics'].includes(mode));
const base=resolve('.wrangler');
assert.equal(realpathSync.native(base),base);
const clean=mode==='clean'||mode==='restore';
const root=mkdtempSync(join(base,(clean?'prompt15a-':'prompt13-')+mode+'-'));
console.log(relative('.',root));
const scratch=join(root,'scratch');
mkdirSync(scratch);
const env={};
for(const key of ['PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','NUMBER_OF_PROCESSORS'])
  if(process.env[key])env[key]=process.env[key];
for(const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME','TEMP','TMP','WRANGLER_HOME'])env[key]=scratch;
Object.assign(env,{WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:join(scratch,'wrangler.log'),
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',npm_config_offline:'true',npm_config_update_notifier:'false',
  NO_COLOR:'1',NODE_OPTIONS:'--require="'+join(root,'local-only.cjs').replaceAll('\\','/')+'"'});
writeFileSync(join(root,'local-only.cjs'),String.raw`
const {Socket}=require('node:net');
const connect=Socket.prototype.connect;
Socket.prototype.connect=function(...args){
  const [opt,second]=Array.isArray(args[0])?args[0]:args;
  const host=typeof opt==='object'?opt.host:typeof second==='string'?second:undefined;
  if(host&&!['localhost','127.0.0.1','::1','[::1]'].includes(host))throw Error('Nonlocal socket blocked');
  return connect.apply(this,args);
};
`,{flag:'wx'});
const inputs={};
function copy(path){
  const dest=resolve(root,path);
  assert.ok(dest.startsWith(root+sep)&&resolve(path).startsWith(process.cwd()+sep));
  assert.equal(realpathSync.native(path),resolve(path));
  assert.ok(lstatSync(path).isFile());
  if(existsSync(dest))return;
  mkdirSync(dirname(dest),{recursive:true});
  copyFileSync(path,dest,constants.COPYFILE_EXCL);
  if(clean&&!path.startsWith('node_modules'))inputs[path]=sha(readFileSync(dest));
}
function tree(dir,pattern){
  assert.equal(realpathSync.native(dir),resolve(dir));
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.name==='dist'&&dir.startsWith('apps'))continue;
    const path=join(dir,entry.name);
    if(entry.isDirectory())tree(path,pattern);
    else if(pattern.test(entry.name))copy(path);
  }
}
function run(...args){
  console.log('node',...args);
  const result=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exitCode=1;
  return result.status===0;
}
copy('package.json');
copy('scripts/asset-policy.mjs');
if(mode==='admin'){
  mkdirSync(join(root,'.wrangler/km02f'),{recursive:true});
  for(const sql of ['kwelq-desk/migrations/0001_local.sql','kwelq-final/migrations/0002_local.sql',
    'kwelq-admin/migrations/0003_up.sql','kwelq-admin/migrations/0003_down.sql'])copy(sql);
  run('--test','--test-skip-pattern=one-time keys','../../kwelq-admin/admin.test.mjs');
}else if(mode==='apps'||clean){
  copy('tsconfig.json');
  for(const pkg of ['hono','zod'])tree('node_modules/'+pkg,/\.(?:mjs|js|json|cjs)$/);
  for(const path of workerInputs('preview'))copy(path);
  for(const name of ['tsconfig.json','preview.jsonc','asset-policy.mjs','build.mjs','verify-closed.mjs','check-preview.mjs',
    'media.json','appearance.js','site.js','site.css','agency/theme.js','store/catalogue.js','store/catalogue.css',
    'store/showcase.js','store/showcase.css'])copy('apps/'+name);
  for(const site of Object.keys(publicMedia)){
    copy('apps/'+site+'/theme.css');
    copy('apps/'+site+'/wrangler.jsonc');
  }
  for(const file of new Set(Object.values(publicMedia).flat()))copy('apps/media/'+file);
  for(const name of ['categories','contact','developers','guides','ribbons','services','showcase','terrain'])copy('kwelq-visual/'+name+'.mjs');
  for(const name of ['motion.js','game-filter.js','site.css','details.css','identity.css','showcase.css','storefront.css','guides.css'])copy('kwelq-visual/'+name);
  copy('kwelq-classic/classic.css');
  copy('worker/src/domain/sanitize.ts');
  if(clean){
    for(const path of ['package-lock.json','kwelq-visual/isolate.mjs','kwelq-visual/compare-exports.mjs'])copy(path);
    writeFileSync(join(root,'inputs.json'),JSON.stringify(inputs,null,2),{flag:'wx'});
  }
  if(mode==='restore'){
    const source=process.argv[3];
    assert.match(source??'',/^prompt15a-clean-[A-Za-z0-9_-]+$/);
    // Never use a saved manifest to choose destination paths or execute saved tooling.
    for(const id of targets){
      const media=id==='preview'?new Set(Object.values(publicMedia).flat()):publicMedia[id];
      for(const name of ['index.js','sha256.json',...['site.js','site.css','appearance.js',...media].map(f=>'assets/'+f)]){
        const from=join(base,source,output(id),name),to=join(root,output(id),name);
        safe(from);
        const stat=lstatSync(from);
        assert.ok(stat.isFile()&&stat.nlink===1);
        mkdirSync(dirname(to),{recursive:true});
        copyFileSync(from,to,constants.COPYFILE_EXCL);
      }
    }
  }
  if((mode==='restore'||run('apps/build.mjs','build'))&&run('apps/build.mjs','verify')&&
    run('apps/verify-closed.mjs')&&mode==='apps'){
    for(const name of ['local.mjs','test.mjs','catalogue-review.mjs'])copy('apps/'+name);
    for(const name of ['catalogue.ts','free.ts','inventory.json'])copy('storefront-local/'+name);
    run('--test','apps/test.mjs');
  }
}else{
  for(const file of PUBLIC_FILES)copy(file);
  for(const name of ['asset-controls','build-assets','verify-assets'])copy('scripts/'+name+'.mjs');
  assert.ok(!existsSync(join(root,'dist')));
  if(run('scripts/build-assets.mjs',...(mode==='preview'?['--env=preview']:[]))&&mode!=='preview'){
    for(const file of ['wrangler.jsonc','tsconfig.json','tsconfig.node.json'])copy(file);
    for(const dir of ['migrations','fixtures','preview','register'])tree('worker/'+dir,/\.sql$/);
    tree('worker/src',/\.tsx?$/);
    const config=readFileSync('vitest.config.ts','utf8');
    assert.equal(config.split('miniflare: {').length,2);
    // Keep the original projects and bindings. Reject any unexpected Worker egress.
    writeFileSync(join(root,'vitest.config.ts'),config.replace('miniflare: {',
      "miniflare: { outboundService: () => { throw Error('External request blocked'); },"),{flag:'wx'});
    copy('worker/fixtures/products.synthetic.json');
    if(mode==='workers'||mode==='diagnostics')tree('worker/test/workers',/\.ts$/);
    else{
      copy('js/account.js');
      for(const file of LOCAL_IDENTITY)copy(file);
      for(const name of ['build-hosted-pages','worker-module','staff-offline','owner-provision','import-products','commerce-recovery'])
        copy('scripts/'+name+'.mjs');
      for(const test of ['assets','storefront-adapter','identity-separation','staff-offline','product-import-tool',
        'dev-server','hosted-pages-build','owner-provision','catalogue-e2e','commerce-recovery-tool','containment'])
        copy('worker/test/node/'+test+'.test.ts');
      // Two tests reference the CLI by a fixed relative path. Permit only disposable local D1 fixtures.
      const bin=join(root,'node_modules/wrangler/bin');
      mkdirSync(bin,{recursive:true});
      // Preserve the installed API for worker-module.mjs despite the local CLI guard.
      const api=createRequire(import.meta.url).resolve('wrangler');
      writeFileSync(join(bin,'../index.js'),'const api=require('+JSON.stringify(api)+');\n'+
        'exports.getPlatformProxy=api.getPlatformProxy;\nexports.unstable_startWorker=api.unstable_startWorker;\n',{flag:'wx'});
      writeFileSync(join(bin,'wrangler.js'),`
        const args=process.argv.slice(2);
        const {resolve,sep}=require('node:path');
        if(args[0]!=='d1'||!args.includes('--local')||args.includes('--remote')||
          !args.includes('--env')||args[args.indexOf('--env')+1]!=='development'||
          !args.includes('--persist-to')||!resolve(args[args.indexOf('--persist-to')+1]).startsWith(process.cwd()+sep))
          throw Error('Expected local test database');
        const cli=resolve('../../node_modules/wrangler/bin/wrangler.js');
        process.exitCode=require('node:child_process').spawnSync(process.execPath,[cli,...args],{stdio:'inherit'}).status??1;
      `,{flag:'wx'});
    }
    // The checkout ignore policy is checked at the real root. Never copy or open the legacy seed.
    const filter=mode==='legacy'?['--testNamePattern','^(?!.*(?:keeps local secrets|does not provision a shared legacy administrator))']: [];
    if(mode==='diagnostics')diagnostics();
    else run('../../node_modules/vitest/vitest.mjs','run','--project',mode==='workers'?'workers':'node','--maxWorkers=4',...filter);
  }
}

// Count engine messages by process. Parallel Vitest output can associate a
// diagnostic with the wrong test. Never persist or echo raw diagnostic text.
function diagnostics(){
  const [identity,lifecycle,upgrade]=['identity-review','account-lifecycle-seals','account-seals-upgrade-lifecycle']
    .map(name=>'worker/test/workers/'+name+'.test.ts');
  function check(label,files,passes,expected,pattern){
    const args=['../../node_modules/vitest/vitest.mjs','run','--project','workers','--maxWorkers=4',
      ...files,...(pattern?['--testNamePattern',pattern]:[])];
    const result=spawnSync(process.execPath,args,{cwd:root,env,encoding:'utf8',maxBuffer:16*1024*1024});
    if(result.error)throw result.error;
    const log=result.stdout+'\n'+result.stderr;
    const passed=Number(log.match(/Tests\s+(\d+) passed/)?.[1]??0);
    const diagnostics=log.match(/broken\.inputGateBroken/g)?.length??0;
    console.log(JSON.stringify({label,passed,diagnostics,exit:result.status}));
    if(result.status!==0||passed!==passes||diagnostics!==expected)process.exitCode=1;
  }
  check('identity',[identity],16,1);
  check('direct token claim',[identity],1,1,'direct token claim');
  check('lifecycle',[lifecycle],13,5);
  for(const pattern of ['bare completion marker','request without its seal','cancellation without its seal',
    'purge with a missing seal','never purges an operation'])check(pattern,[lifecycle],1,1,pattern);
  check('upgrade',[upgrade],5,1);
  // The upgrade file is ordered. Include its setup before testing the marker.
  check('upgrade setup',[upgrade],2,0,'prepares open|upgrades the populated');
  check('upgrade with marker',[upgrade],3,1,'prepares open|upgrades the populated|keeps upgraded rows');
  check('other Worker files',[identity,lifecycle,upgrade].flatMap(file=>['--exclude',file]),1151,0);
}
