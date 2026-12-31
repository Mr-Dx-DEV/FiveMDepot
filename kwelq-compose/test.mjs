// Run after starting node kwelq-compose/server.mjs --qa (isolated runtime).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {URL} from 'node:url';
import {readFileSync} from 'node:fs';
import {visibility,client,project} from '../.wrangler/km02f2/qa-runtime/layout.mjs';
import {validate} from '../.wrangler/km02f2/qa-runtime/engine.mjs';
import {can} from '../.wrangler/km02f2/qa-runtime/schema.mjs';
import {state} from '../.wrangler/km02f2/qa-runtime/control.mjs';
test('owner baseline is distinct from the directory',()=>{
 const config=state(false);
 assert.equal(config.items.length,156);
 assert.equal(config.items.filter(x=>x.active).length,52);
 assert.equal(config.items.filter(x=>x.state==='pending').length,89);
 assert.ok(config.items.every(x=>!x.active||x.allowed));
});
test('unlisted, private and dependent resources',()=>{
 const hide=new Set();
 visibility('store',[{id:'/resources/devyn-backitems',data:{access:'Private'}},{id:'/free',data:{access:'Unlisted'}}],hide,'/store/free',[]);
 assert.ok(!hide.has('/store/free'));assert.ok(hide.has('/docs/products/devyn-backitems'));
 visibility('store',[{id:'/free',data:{access:'Unlisted'}}],hide,'/store/',[]);
 assert.ok(hide.has('/store/free'));
});
test('filter only restricted literals, keep controllers',()=>{
 const input='X(".paths").addEventListener("focus",init);const records=[{slug:"devyn-backitems",title:"private"},{slug:"employment-lb-phone",title:"open"}],help=[["orders","private"],["faq","public"]];listen();';
 const output=client(input,new Set(['/store/resources/devyn-backitems','/support/orders']),null);
 assert.ok(!output.includes('private'));assert.match(output,/public/);assert.match(output,/listen\(\)/);assert.match(output,/employment-lb-phone/);
});
test('component identities survive unrelated siblings disappearing',()=>{
 const ctx={site:'store',sub:'/',layers:[],rows:[],routes:[],media:{},u:new URL('http://127.0.0.1/store/'),hidden:new Set()};
 const html='<html><head></head><body><main><nav><a href="/store/a">One</a><a href="/store/b">Two</a></nav></main></body></html>';
 const find=html=>project({...ctx,html,inspect:true}).parts.find(x=>x.name==='Two').id;
 const id=find(html);assert.equal(id,find(html.replace('<a href="/store/a">One</a>','')));
 const result=project({...ctx,html,layers:[{id:'/',data:{changes:{[id]:{text:'Safe & sound'}}}}]});
 assert.match(result,/Safe &amp; sound/);assert.match(result,/>One</);
});
test('constrained destinations and role boundaries',()=>{
 for(const url of ['/../admin','/store/__media/file','//outside','javascript:alert(1)','/api/view'])assert.throws(()=>validate('Button',{title:'Local',url}));
 assert.equal(validate('Button',{title:'Local',url:'/store/free'}).url,'/store/free');
 assert.equal(can('Read-only Auditor','store','Hosting plan'),false);
 assert.equal(can('Store Manager','agency','Game',true),false);
});
test('deployment inputs remain independent',()=>{
 const body=readFileSync('scripts/asset-policy.mjs','utf8');
 assert.doesNotMatch(body,/kwelq-compose|km02f2/);
});
