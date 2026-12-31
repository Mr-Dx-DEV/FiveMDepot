import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {all,database,readDesk} from '../kwelq-desk/db.mjs';
import {catalogue} from '../kwelq-selection/catalogue.mjs';
import {initialize,workspace,write} from './editor.mjs';
import {parseFile,ingest,templates} from './imports.mjs';
import {pull,snapshot} from '../kwelq-desk/sync.ts';

const sample={captured:'2026-01-01T00:00:00Z',category_id:'42',category:'Demo category',title:'Test only',package_id:'31',currency:'EUR',base_price:'10.00',total_price:'9.25',availability:'hidden',delivery:'unknown'};
const repos=catalogue();
const payload=rows=>({op:'import',format:'json',text:JSON.stringify(rows)});
const library={docs:['/docs/'],images:['backitems.webp'],videos:['demo.mp4']};
const rowsOf=async db=>{const d=await readDesk(db,repos,null);return {...d,work:await workspace(db,d,library)}};
const local=async fn=>{const {mf,db}=await database();try{await initialize(db);await fn(db)}finally{await mf.dispose()}};
const key=r=>({id:r.id,stamp:r.stamp});

test('CSV handles quotes, BOM, commas, line breaks and empty parent categories',()=>{
 const a={...sample,description:'First line, "quoted"\nNext line',parent_id:'40'};
 const keys=Object.keys(a),rows=[{captured:a.captured,category_id:'40',category:'Parent'},a];
 const csv='\ufeff'+keys.join(',')+'\r\n'+rows.map(r=>keys.map(k=>'"'+(r[k]||'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 assert.deepEqual(parseFile('csv',csv),parseFile('json',JSON.stringify(rows)));
 assert.equal(parseFile('csv',csv).length,3);
});

test('malformed files, template examples, duplicate IDs, secret patterns, sensitive columns and orphan categories fail closed',()=>{
 for(const [format,file] of Object.entries(templates))assert.throws(()=>parseFile(format,file));
 for(const raw of ['a,a\n1,1','title\n"test','title\n1,2'])assert.throws(()=>parseFile('csv',raw));
 for(const patch of [{currency:'usd'},{total_price:'-5.00'},{base_price:'2e5'},{customer:'ignored'},{delivery:'yes'},{parent_id:'88'},{description:'private@example.com'},{image:'http://127.0.0.1/local'},{discount:'secret=example'}])
  assert.throws(()=>parseFile('json',JSON.stringify([{...sample,...patch}])));
 assert.throws(()=>parseFile('json',JSON.stringify([sample,sample])));
});

test('dry run binds file and snapshot, applying never changes the recorded inventory or drops missing products',()=>local(async db=>{
 const original=JSON.stringify(all),req=payload([sample,{...sample,package_id:all[0].packageId}]);
 const preview=await ingest(db,req);
 assert.equal(preview.missing.length,28);
 assert.equal((await snapshot(db,'creator')).rows.length,0);
 await assert.rejects(ingest(db,{...payload([sample]),confirm:preview.fingerprint}));
 await ingest(db,{...req,confirm:preview.fingerprint});
 await assert.rejects(ingest(db,{...req,confirm:preview.fingerprint}));
 const next=payload([sample]);
 await ingest(db,{...next,confirm:(await ingest(db,next)).fingerprint});
 const data=await rowsOf(db);
 assert.equal(data.feeds.creator.rows.find(x=>x.id===all[0].packageId).status,'missing-review');
 assert.equal(data.work.records.length,91);
 assert.equal(data.work.records.find(x=>x.id==='t-31').route,'Tebex · held');
 assert.equal(JSON.stringify(all),original);
}));
test('no configured identifier makes no request and 403 never retries',async()=>{
 let count=0;
 const deny=async()=>{count++;return {ok:false,status:403}};
 await assert.rejects(pull('',deny),/no-store/);assert.equal(count,0);
 await assert.rejects(pull('sample123',deny),/provider-403/);assert.equal(count,1);
});
test('owner selection excludes private and false rows, locks pending and prevents source substitution',()=>local(async db=>{
 const data=await rowsOf(db);
 const privateRows=JSON.parse(readFileSync('.wrangler/km02e1/repos.json')).rows.filter(x=>x.private);
 assert.equal(privateRows.length,19);assert.equal(data.work.records.length,90);
 const sources=data.work.records.filter(x=>x.source==='GitHub');
 assert.equal(sources.length,61);
 for(const x of privateRows)assert(!sources.some(r=>r.fields.github===x.url));
 for(const x of JSON.parse(readFileSync('.wrangler/owner/kwelq-selection.json')).repositories.filter(x=>!x.keep))assert(!sources.some(r=>r.id==='g-'+x.id));
 const [a]=sources,pending=sources.find(x=>x.locked);
 await assert.rejects(write(db,data,{op:'edit',item:key(a),fields:{...a.fields,github:'https://github.com/example/unapproved'}}));
 await assert.rejects(write(db,data,{op:'bulk',items:[key(a),key(pending)],patch:{hidden:true}}));
 assert.equal((await rowsOf(db)).work.records[0].revision,0);
}));
test('local create, media, version history, categories, bulk archive and stale guards',()=>local(async db=>{
 let data=await rowsOf(db);
 await write(db,data,{op:'category',name:'Demo only',remove:false});
 data=await rowsOf(db);
 const fields={...data.work.records[0].fields,github:'',category:'Demo only',title:'Private fixture',version:'r1',video:'demo.mp4',docs:'/docs/',images:['backitems.webp']};
 const {id}=await write(db,data,{op:'create',site:'N3X',fields});
 data=await rowsOf(db);
 const record=data.work.records.find(r=>r.id===id);
 assert.match(record.route,/Unassigned/);
 await assert.rejects(write(db,data,{op:'category',name:'Demo only',remove:true}));
 for(const patch of [{provider:'Stripe'},{priceCents:5},{video:'https://example.org/video'},{images:['../other']},{docs:'/admin'}])await assert.rejects(write(db,data,{op:'edit',item:key(record),fields:{...fields,...patch}}));
 await write(db,data,{op:'edit',item:key(record),fields:{...fields,version:'r2',featured:true}});
 data=await rowsOf(db);
 await assert.rejects(write(db,data,{op:'edit',item:key(record),fields}));
 const candidate=data.work.records.find(r=>r.id===id),git=data.work.records[0];
 await write(db,data,{op:'bulk',items:[key(candidate),key(git)],patch:{state:'Archived'}});
 data=await rowsOf(db);
 const current=data.work.records.find(r=>r.id===id);
 assert.equal(current.history.length,3);assert.equal(current.fields.hidden,true);assert.equal(current.fields.featured,false);
 assert(data.decisions.some(d=>d.id===git.id.slice(2)&&d.value==='Hidden from preview'));
 assert.equal(data.history.filter(x=>x.scope==='editor').length,4);
}));
