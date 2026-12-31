import {z} from 'zod';
import {audit,append} from '../kwelq-admin/db.mjs';
import {check} from '../kwelq-admin/engine.mjs';
export {initializeStore} from '../kwelq-classic/catalogue.mjs';

// Read earlier KM02F.1 revisions without rewriting them.
export async function preset(db){
 const row=await db.prepare("SELECT v,payload FROM revisions WHERE site='store' AND id='look' ORDER BY v DESC LIMIT 1").first();
 const value=row?JSON.parse(row.payload):{};
 return {v:row?.v||0,classic:value.classic??true,letters:value.letters??true,particles:value.particles??true};
}
const patch=z.strictObject({v:z.int().nonnegative(),classic:z.boolean().optional(),letters:z.boolean().optional(),particles:z.boolean().optional()});
export async function setPreset(db,s,request){
 check(s.sites.includes('store')&&['Owner','Administrator'].includes(s.role));
 const {v,...delta}=patch.parse(request);
 const prior=await preset(db);
 check(v===prior.v,'Settings changed. Refresh this page.');
 check(Object.keys(delta).length===1,'Change one setting at a time.');
 const data={classic:prior.classic,letters:prior.letters,particles:prior.particles,...delta};
 const setting=Object.keys(delta)[0];
 await db.batch([append(db,{site:'store',id:'look',v,kind:'Store look',status:'Draft',data}),audit(db,'store',s.role,'Store preset',setting+' '+(data[setting]?'on':'off'))]);
 return preset(db);
}