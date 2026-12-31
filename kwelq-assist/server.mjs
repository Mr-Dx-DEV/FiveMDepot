// The approved F.2 generator stays read-only. Both new profiles use isolated local storage.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
const read=file=>readFileSync(file,'utf8');
for(const [file,hash] of Object.entries(JSON.parse(read('.wrangler/km02f2/acceptance.json')))){
 if(file.startsWith('kwelq-compose/')&&createHash('sha256').update(readFileSync(file)).digest('hex')!==hash)throw Error('Changed input '+file);
}
const root='.wrangler/km02g/',qa=process.argv.includes('--qa');
mkdirSync(root+(qa?'qa/':'operator/'),{recursive:true});
const runtime=root+(qa?'qa-runtime/':'runtime/');
mkdirSync(runtime,{recursive:true});
for(const f of ['assistant.mjs','knowledge.mjs','settings.mjs'])writeFileSync(runtime+f,read('kwelq-assist/'+f));
const code=read('kwelq-compose/server.mjs').replaceAll('km02f2/','km02g/')
 .replace("from './extend.mjs'","from '../../kwelq-assist/extend.mjs'")
 .replace('kwelq-compose/extend.mjs','kwelq-assist/extend.mjs');
const file=root+(qa?'bootstrap-qa.mjs':'bootstrap.mjs');
writeFileSync(file,code);
await import(pathToFileURL(file).href);