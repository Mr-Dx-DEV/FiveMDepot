// Compose only the approved local operator inputs. Keep previous source and evidence byte-stable.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import process from 'node:process';
import {pathToFileURL} from 'node:url';
const root='.wrangler/km02f1-motion/',test=process.argv.includes('--qa');
const read=path=>readFileSync(path,'utf8');
const expected=JSON.parse(read('.wrangler/km02f1/acceptance.json'));
for(const [file,hash] of Object.entries(expected)){
 if(file.startsWith('kwelq-classic/')&&createHash('sha256').update(readFileSync(file)).digest('hex')!==hash)throw Error('Prior store input changed: '+file);
}
const replace=(text,anchor,value)=>{
 if(!text.includes(anchor))throw Error('Missing KM02F.1 input anchor: '+anchor);
 return text.replace(anchor,()=>value);
};
const dir=root+(test?'qa-runtime/':'runtime/');
mkdirSync(dir,{recursive:true});
let panel=read('kwelq-classic/panel.js');
panel=replace(panel,'const current=db.look.classic;', 'motionControls(c);const current=db.look.classic;');
panel=replace(panel,'for(const [tag,name]', 'motionEvidence(main);for(const [tag,name]');
panel=replace(panel,"const src='/classic-review/'+value","const src=(i?'/motion-review/':'/classic-review/')+value");
writeFileSync(dir+'extended.js',"import {motionControls,motionEvidence} from './motion-panel.js';\n"+panel);
writeFileSync(dir+'motion-panel.js',read('kwelq-dance/panel.js'));

let loader=read('kwelq-classic/server.mjs');
const adapters=[
 ["from './model.mjs'","from '../../kwelq-classic/model.mjs'"],
 ["const dir='.wrangler/km02f1/';","const dir='.wrangler/km02f1-motion/';"],
 ["read('kwelq-classic/panel.js')","read(runtime+'extended.js')"],
 ["await import('../'+runtime+'server.mjs')","await import('../../'+runtime+'server.mjs')"],
 ["../../../kwelq-classic/catalogue.mjs","../../../kwelq-dance/settings.mjs"],
 ["../../../kwelq-classic/store.mjs","../../../kwelq-dance/store.mjs"],
 ["const classic=site==='store'&&(await preset(db)).classic;","const look=site==='store'&&await preset(db);const classic=look?.classic;"],
 ["design(result.html,sub,rows,hidden,theme)","design(result.html,sub,rows,hidden,theme,look)"],
 ["if(classic)js=js.replace",`if(classic&&!look.particles)js=js.replace('.drawing,.cover,.media figure:first-child,.project-cover','.classic-unused');if(classic)js=js.replace`],
 ["  if(path==='/state'&&",`if(['/motion-review/sweep-close.png','/motion-review/reduced-close.png','/motion-review/after-home390.png','/motion-review/after-home1366.png','/motion-review/after-fivem390.png','/motion-review/after-fivem1366.png'].includes(path)){
   const image=readFileSync('.wrangler/km02f1-motion/'+path.split('/').at(-1));
   return send(200,image,'image/png',{'Content-Length':image.length});
  }
  if(['/motion-review/sweep.mp4','/motion-review/reduced.mp4'].includes(path)){
   const bytes=readFileSync('.wrangler/km02f1-motion/'+path.split('/').at(-1));
   return send(200,bytes,'video/mp4',{'Content-Length':bytes.length});
  }
  if(path==='/state'&&`],
 ["if(site==='store'&&sub==='/store'&&u.searchParams.size){",`if(classic&&sub==='/c/scripts'){
  templates=new Map(templates);
  templates.set(path,scriptListing(templates.get(path),templates.get('/store/c/free-assets')));
 }
 if(site==='store'&&(sub==='/store'||(classic&&['/c/scripts','/c/free-assets','/games/fivem'].includes(sub)))&&u.searchParams.size){`],
 ["templates=new Map(templates);templates.set(path,await listing.text());",`let html=await listing.text();
  if(classic&&(sub==='/c/scripts'||(sub==='/store'&&query.searchParams.get('category')==='scripts'))){
   if(sub==='/c/scripts')query.pathname='/store/c/free-assets';
   else query.searchParams.set('category','free-assets');
   const approved=await fetch(query,{redirect:'manual'});
   if(approved.ok)html=scriptListing(html,await approved.text());
  }
  templates=new Map(templates);templates.set(path,html);`],
 ['import {design,classicAssets,guardGames,discoverable}', 'import {design,classicAssets,guardGames,discoverable,scriptListing}'],
 ["writeFileSync(runtime+file,code);",`if(file==='server.mjs')code=code.replace("dir=root+(test?'qa/':'')", "dir=test?'.wrangler/km02f1-motion/qa/':root");
 writeFileSync(runtime+file,code);`]
];
for(const [anchor,value] of adapters)loader=replace(loader,anchor,value);
const file=root+(test?'start-qa.mjs':'start.mjs');
writeFileSync(file,loader);
await import(pathToFileURL(file).href);
