import assert from 'node:assert/strict';
import {json} from './common.mjs';
import console from 'node:console';
const deps=Object.entries(json('package-lock.json').packages).filter(([p])=>p);
for(const [,dep] of deps){
 assert(/^https:\/\/registry\.npmjs\.org\//.test(dep.resolved)&&/^sha512-/.test(dep.integrity),'Unpinned dependency source');
}
for(const name of ['esbuild','miniflare','wrangler','typescript','zod']){
 const p='node_modules/'+name;
 assert.equal(json(p+'/package.json').version,json('package-lock.json').packages[p].version);
}
console.log(deps.length,'registry entries have SHA512 integrity. Core tool versions match lock.');