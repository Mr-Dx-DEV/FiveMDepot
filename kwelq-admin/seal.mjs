/* global console,fetch */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import process from 'node:process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const dir='.wrangler/km02f/',manifest=dir+'acceptance.json';
const evidence=['product','theme','visibility','mobile'].map(f=>f+'.mp4')
 .concat(['product-detail','product-overview','theme-editor','history','mobile-dark','mobile-library','tour'].map(f=>f+'.png'))
 .concat(['roles','flow','pins','editorCase','tour-test','persistCheck','workCase','handoff','final-matrix'].map(f=>f+'.json'))
 .concat(['roles','flow','pinsCase','editorCase','tourcheck','persistCheck','workCase','final-matrix','film'].map(f=>f+'.cjs'))
 .concat(['package-lock.json','regression.exit','focused.log']);
const paths=['KWELQ_KM02F','KWELQ_KM02G'].map(f=>'docs/project/'+f+'.md').concat(evidence.map(f=>dir+f));
for(const folder of ['kwelq-admin/','kwelq-admin/migrations/']){
 for(const f of readdirSync(folder))if(/^[a-z0-9_.-]+\.(?:m?js|css|html|sql)$/.test(f))paths.push(folder+f);
}
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const json=f=>JSON.parse(readFileSync(f,'utf8'));
const data=Object.fromEntries(paths.sort().map(f=>[f,hash(f)]));
const {errors,issues,axe,routes}=json(dir+'final-matrix.json');
assert.equal(routes.length,434);
assert.equal(axe.length,20);
assert.deepEqual([...errors,...issues,...axe.flatMap(x=>x[1]),...json(dir+'handoff.json').errors,...json(dir+'pins.json').findings],[]);
assert.equal(json(dir+'flow.json').sequence.length,20);
assert.equal(json(dir+'persistCheck.json').ticketAfterServerRestart,true);
assert.equal(readFileSync(dir+'regression.exit','utf8').trim(),'0');
const log=readFileSync(dir+'focused.log');
const report=log.toString(log[0]===255?'utf16le':'utf8');
assert(/^# pass 42\s*$/m.test(report)&&/^# fail 0\s*$/m.test(report),'Focused suite result differs');
const base='http://127.0.0.1:';
for(const route of ['8840/','8841/agency/','8841/store/','8841/docs/','8841/support/']){
 const r=await fetch(base+route);assert.equal(r.status,200);assert.match(r.headers.get('x-robots-tag'),/noindex/);
}
for(const route of ['8840/state','8840/evidence/product.mp4','8840/api/view?site=agency','8833/store/']){
 const r=await fetch(base+route);assert([401,403].includes(r.status));
}
if(process.argv.includes('--record'))writeFileSync(manifest,JSON.stringify(data,null,2),{flag:'wx'});
assert.deepEqual(json(manifest),data);
console.log(paths.length,'local hashes and 9 HTTP boundaries verified',hash(manifest));
