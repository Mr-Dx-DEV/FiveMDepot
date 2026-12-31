// Compose from the approved local inputs into a sibling runtime, keeping the
// previous source, acceptance manifests, evidence and launch paths intact.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import {extend} from './extend.mjs';
const root='.wrangler/km02f2/';
const read=p=>readFileSync(p,'utf8');
for(const [path,hash] of Object.entries(JSON.parse(read('.wrangler/km02f1-motion/acceptance.json')))){
 if(path.startsWith('kwelq-dance/')&&createHash('sha256').update(readFileSync(path)).digest('hex')!==hash)throw Error('Motion input changed '+path);
}
const test=process.argv.includes('--qa');
const dir=root+(test?'qa-runtime/':'runtime/');
mkdirSync(dir,{recursive:true});mkdirSync(root+'qa',{recursive:true});
for(const [path,hash] of Object.entries(JSON.parse(read('.wrangler/km02f1b/acceptance.json')))){
 if(path.startsWith('kwelq-community/')&&createHash('sha256').update(readFileSync(path)).digest('hex')!==hash)throw Error('Directory input changed '+path);
}
for(const name of ['control.mjs','pages.mjs','community.js']){
 const source=read('kwelq-community/'+(name==='community.js'?'admin.js':name));
 writeFileSync(dir+name,extend(name,source));
}
for(const name of ['layout.js','layout.mjs'])writeFileSync(dir+name,read('kwelq-compose/'+name));
let loader=read('kwelq-dance/server.mjs');
for(const [a,b] of [
 ["const root='.wrangler/km02f1-motion/'","const root='.wrangler/km02f2/'"],
 ["const dir='.wrangler/km02f1-motion/';","const dir='.wrangler/km02f2/';"],
 [".wrangler/km02f1-motion/qa/",".wrangler/km02f2/qa/"],
 ["loader,anchor,value);\nconst file",`loader,anchor,value);
loader="import {extend} from '../../kwelq-compose/extend.mjs';\\n"+replace(loader,'writeFileSync(runtime+file,code);','writeFileSync(runtime+file,extend(file,code));');
const file`]
]){
 if(!loader.includes(a))throw Error('Missing local adapter anchor');
 loader=loader.replace(a,()=>b);
}
const file=root+(test?'compose-qa.mjs':'compose.mjs');
writeFileSync(file,loader);
await import(pathToFileURL(file).href);