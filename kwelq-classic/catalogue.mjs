import {audit,append,current} from '../kwelq-admin/db.mjs';
import {defaults} from '../kwelq-admin/schema.mjs';
import {games,key} from './model.mjs';
import {z} from 'zod';
import {check} from '../kwelq-admin/engine.mjs';
export async function initializeStore(db){
 const records=await current(db,'store');
 const missing=games.filter(name=>!records.some(r=>r.id==='game-'+key(name)));
 if(missing.length)await db.batch(missing.map(title=>append(db,{site:'store',kind:'Game',id:'game-'+key(title),status:'Published',data:{...defaults('Game'),title,enabled:title==='FiveM',order:String(games.indexOf(title)+1)},v:0})));

}
export async function preset(db){
 const row=await db.prepare("SELECT v,payload FROM revisions WHERE site='store' AND id='look' ORDER BY v DESC LIMIT 1").first();
 return row?{v:row.v,classic:JSON.parse(row.payload).classic}:{classic:true,v:0};
}
export async function setPreset(db,s,request){
 check(s.sites.includes('store')&&['Owner','Administrator'].includes(s.role));
 const next=z.strictObject({v:z.int().nonnegative(),classic:z.boolean()}).parse(request);
 check(next.v===(await preset(db)).v,'Preset changed. Reload the page.');
 await db.batch([append(db,{site:'store',id:'look',v:next.v,kind:'Store look',status:'Draft',data:{classic:next.classic}}),audit(db,'store',s.role,'Store preset',next.classic?'N3X Classic Motion':'KM02F')]);
 return preset(db);
}
