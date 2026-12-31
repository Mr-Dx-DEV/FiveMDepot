import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {confirmed,owner,selection,validate} from '../kwelq-selection/owner.mjs';
import {audit,now} from './db.mjs';
import {snapshot,sync} from '../kwelq-desk/sync.ts';
import {check} from './engine.mjs';
const run=promisify(execFile);
export async function github(db){
 const {stdout}=await run('gh',['api','--paginate','--slurp','users/'+owner+'/repos?type=owner&per_page=100'],{windowsHide:true,timeout:20000,maxBuffer:3000000});
 const remote=JSON.parse(stdout).flat().map(r=>({id:String(r.id),name:r.name,owner:r.owner.login,visibility:r.visibility,pushed:r.pushed_at,archived:r.archived,license:r.license?.spdx_id??null}));
 validate(selection(),remote);
 const rows=confirmed().map(r=>{
  const actual=remote.find(x=>x.id===r.id),changed=['pushed','archived','license'].filter(k=>actual[k]!==r[k]);
  return {id:r.id,name:r.name,site:r.site,pushed:actual.pushed,changed};
 });
 await audit(db,'global','Owner','GitHub preview',String(rows.filter(r=>r.changed.length).length)).run();
 return {rows};
}
export async function preserveFeed(db,scope){
 if(!['creator','headless'].includes(scope))return;
 const prior=await snapshot(db,scope);
 if(!prior.rows.length)return;
 const rows=prior.rows.filter(x=>x.status!=='missing-review').map(({kind,id,status,payload})=>({kind,id,status,payload}));
 const saved=JSON.stringify(rows).match(/[\s\S]{1,90000}/gu)||[];
 const key=scope+'-'+prior.state.version;
 await db.batch(saved.map((part,i)=>db.prepare('INSERT OR IGNORE INTO observation VALUES(?,?,?,?)').bind(key,i,part,now())));
}
export async function recoverFeed(db,key,dry){
 const scope=key.split('-')[0];check(['creator','headless'].includes(scope));
 const parts=(await db.prepare('SELECT body FROM observation WHERE key=? ORDER BY part').bind(key).all()).results;
 check(parts.length);
 const rows=JSON.parse(parts.map(x=>x.body).join(''));
 if(!dry)await preserveFeed(db,scope);
 const result=await sync(db,scope,'import',async()=>rows,dry);
 check(result.ok);return {changes:result.changes.length};
}