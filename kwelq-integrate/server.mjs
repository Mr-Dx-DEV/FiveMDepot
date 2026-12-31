// Derive an isolated local preview from the sealed assistant candidate.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import process from 'node:process';
import {pathToFileURL} from 'node:url';
const read=p=>readFileSync(p,'utf8');
for(const [p,hash] of Object.entries(JSON.parse(read('.wrangler/km02g/acceptance.json')))){
 if(p.startsWith('kwelq-assist/')&&createHash('sha256').update(readFileSync(p)).digest('hex')!==hash)throw Error('KM02G source changed '+p);
}
const root='.wrangler/km02h/',qa=process.argv.includes('--qa');
mkdirSync(root,{recursive:true});
const launcher=root+(qa?'qa-entry.mjs':'entry.mjs');
const code=read('kwelq-assist/server.mjs')
 .replaceAll('km02g/','km02h/').replaceAll('kwelq-assist/extend.mjs','kwelq-integrate/extend.mjs')
 .replace("read('kwelq-assist/'+f)","f==='knowledge.mjs'?improve(read('kwelq-assist/'+f)):read('kwelq-assist/'+f)");
writeFileSync(launcher,"import {improve} from '../../kwelq-integrate/extend.mjs';\n"+code);
await import(pathToFileURL(launcher).href);
