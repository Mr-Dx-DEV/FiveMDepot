// One-time local integrity seal. This is not a K10 signature.
import {generateKeyPairSync,sign,verify} from 'node:crypto';
import {Buffer} from 'node:buffer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import process from 'node:process';
import console from 'node:console';
import {read,sha} from './verify-package.mjs';

const dir='.wrangler/km03-local/';
const path=dir+'local-record.json';
const paths=[
 ...['KM03_LOCAL','KM04','OWNER'].map(n=>'docs/project/KWELQ_'+n+'.md'),
 ...['record','prepare','review','verify-package','containment','checkpoint','prepare.test'].map(n=>'ops/kwelq/'+n+'.mjs'),
 ...['cloud.json','github.json','containment-Ad57uQ/summary.json','focus.log','recheck.log',
   'packages-W5BFJx/plan.json','packages-W5BFJx/checks.json'].map(f=>dir+f),
 ...['manifest.json','checkpoint.zip','identity.json','check.log','check.exit','remaining-ci.log','verify.log','closed.log','preview-dry.log']
   .map(f=>dir+'review-uAqL0u/'+f),
 ...['agency','docs','support','store','preview'].map(n=>dir+'packages-W5BFJx/'+n+'.log')
];
const record={decision:'HOLD',k10:'pending',files:Object.fromEntries(paths.map(p=>[p,sha(read(p))]))};
const bytes=Buffer.from(JSON.stringify(record));
if(process.argv[2]==='--seal'){
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  fs.writeFileSync(path,JSON.stringify({record,signature:sign(null,bytes,privateKey).toString('base64'),
    publicKey:publicKey.export({type:'spki',format:'pem'})},null,2)+'\n',{flag:'wx'});
}
const data=JSON.parse(read(path));
assert.deepEqual(data.record,record);
assert(verify(null,bytes,data.publicKey,Buffer.from(data.signature,'base64')));
console.log('KM03 local integrity only. K10 pending.',paths.length,sha(read(path)));
