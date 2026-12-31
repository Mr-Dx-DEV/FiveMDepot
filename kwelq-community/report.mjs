import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {read,root,save} from './io.mjs';
import {state} from './control.mjs';
import {totals} from './totals.mjs';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {items,profiles,job}=state();
 const rows=totals(items,profiles);
 const urls=read('outbound',[]);
 const active=items.filter(r=>r.active);
 if(active.some(r=>!urls.some(u=>u.ok&&u.url===r.url&&u.id===r.id)))throw Error('Verify outbound links before reporting.');
 const csv=(name,lines)=>writeFileSync(root+name+'.csv',lines.map(row=>row.map(v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'));
 csv('inventory',[['ID','Name','Canonical ID','Source games','Seed','Directory games','State','Reason','Category','Type','License','Stars','Last push','Checked','Source revision','Verified URL'],
 ...items.map(r=>[r.id,r.name,r.canonical,[...new Set(r.matches.map(x=>x.game))].join(' / '),!!r.seed,r.enabled.join(' / '),r.state,r.why,r.category,r.kind,r.license,r.stars,r.updated,r.checked,r.head,r.active?r.url:''])]);
 csv('games',[Object.keys(rows[0]),...rows.map(r=>Object.values(r))]);
 save('inventory-report',{job,rows,verified:urls.length,seeds:items.filter(r=>r.seed).length,releaseLinks:active.filter(r=>r.tag).length,rules:active.filter(r=>r.why==='Rule match').length});
 console.table(rows);
}
