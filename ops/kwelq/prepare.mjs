// Offline only. No Cloudflare credentials, deploy commands, routes or API client.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {config,files,pins,read,sha,verify} from './verify-package.mjs';

const root='.wrangler/km03-local';
const ids=Object.keys(pins);
const base='dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761';
const archive='186e8cc3931628b9deaa9ff8b346a8bf840007381e44a5ab2f51242aba55460c';
const manifest='e78e25c48d13011e396479de6e9c861f379c4db2b1567ac3679439cc0329fa03';
const write=(path,data)=>fs.writeFileSync(path,data,{flag:'wx'});
const json=data=>JSON.stringify(data,null,2)+'\n';

export function mailPlan(){
  const aliases=['hello','contact','sales','support','billing','privacy','security'];
  return {enabled:false,catchAll:false,outbound:false,destination:null,
    prerequisites:['verified external mailbox','fresh managed MX and TXT comparison','owner approval'],
    rules:aliases.map(a=>({enabled:false,matchers:[{type:'literal',field:'to',value:a+'@kwelq.com'}],
      actions:[{type:'forward',value:[]}]}))};
}
export function infrastructure(){
  return {
    mode:'offline-plan',repository:{name:'Mr-Dx-DEV/Kwelq',id:1384783106,base,archive,manifest,
      auto_build_enabled:false,previews_enabled:false},
    zone:{name:'kwelq.com',before:{ssl:'full',min_tls_version:'1.0',always_use_https:'off'},
      proposed:{ssl:'strict',min_tls_version:'1.2',always_use_https:'on'},reserved:['admin.kwelq.com']},
    workers:ids.map(id=>({name:config(id).name,enabled:false,build:'node apps/build.mjs build '+id,
      verify:'node apps/build.mjs verify '+id,manifest:pins[id],
      domains:(id==='agency'?['kwelq.com','www.kwelq.com']:[id+'.kwelq.com'])
        .map(pattern=>({pattern,custom_domain:true})),
      priorVersion:null,rollback:'withdraw new mapping and verify denial, preserve Worker and data'})),
    redirect:{from:'www.kwelq.com',to:'https://kwelq.com',status:301,methods:['GET','HEAD'],preservePathAndQuery:true},
    access:{domain:'preview.kwelq.com',type:'self_hosted',session_duration:'1h',
      policies:[{decision:'deny',include:[{everyone:{}}]}],futureNamedReviewers:[],
      bypass:false,serviceAuth:false,ACCESS_TRUST:null,maxReviewSeconds:86400,
      rollback:'block everyone, revoke sessions, remove trust, verify denial before withdrawal'},
    mail:mailPlan()
  };
}
export function prepare(work){
  assert(/^review-[a-zA-Z0-9]{6}$/.test(work));
  assert.equal(fs.realpathSync.native(root),resolve(root));
  const source=join(root,work);
  assert.equal(sha(read(join(source,'checkpoint.zip'))),archive);
  assert.equal(sha(read(join(source,'manifest.json'))),manifest);
  const inputs=JSON.parse(read(join(source,'manifest.json')));
  assert.equal(inputs.base,base);
  assert.equal(Object.keys(inputs.blobs).length,49);
  const clean=join(source,'regression');
  for(const [path,expected] of Object.entries(inputs.blobs))
    assert.equal(sha(read(join(clean,path))),expected.sha256,path);
  const out=fs.mkdtempSync(root+'/packages-');
  const checks={};
  for(const id of ids){
    const from=join(clean,'apps',id==='preview'?'':id,'dist');
    const names=files(from,id);
    const dir=join(out,id);
    fs.mkdirSync(join(dir,'dist/assets'),{recursive:true});
    for(const f of names) write(join(dir,'dist',f),read(join(from,f)));
    write(join(dir,'wrangler.jsonc'),json(config(id)));
    write(join(dir,'verify-package.mjs'),read('ops/kwelq/verify-package.mjs'));
    checks[id]=verify(dir,id);
  }
  const plan=json(infrastructure());
  write(join(out,'plan.json'),plan);
  const result=json({plan:sha(plan),hook:sha(read('ops/kwelq/verify-package.mjs')),checks});
  write(join(out,'checks.json'),result);
  console.log(out,sha(result));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) prepare(process.argv[2]);
