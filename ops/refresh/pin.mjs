import assert from 'node:assert/strict';
import {root,json,read,tree,write,sha,dump} from './common.mjs';
const base=root+'first/input/',h='.wrangler/km02h/';
const a=tree(base);assert.deepEqual(a,tree(root+'repeat/input/'));
const input=json(base+'files.json'),pages={};
assert.equal(Object.keys(input).length,208);
for(const r of json(h+'routes.json').rows){
 assert(input[r.route]);
 if(!r.route.endsWith('/search'))pages[r.route]={title:r.title,desc:r.desc};
}
assert.equal(Object.keys(pages).length,123);
for(const {file,sha256,sites} of json('apps/media.json'))for(const site of sites)assert.equal(input[site+'/'+file].hash,sha256);
const source=read('apps/preview.ts');
const gate=source.slice(source.indexOf('const trust='),source.indexOf('export default')).replace('&&(claims.nbf??0)<=now;','&&(claims.nbf??0)<=now?claims.sub:false;');
assert(gate.includes('?claims.sub:false'));
write('ops/refresh/access.source',"import {z} from 'zod';\n"+gate);
write('ops/refresh/approved.json',dump({version:1,base:sha(dump(a)),files:a,pages}));
