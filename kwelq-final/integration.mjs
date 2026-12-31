import {readFileSync,readdirSync,existsSync,lstatSync} from 'node:fs';
import {resolve} from 'node:path';
import {screen,sha} from '../apps/asset-policy.mjs';
const read=path=>readFileSync(path,'utf8');
export function entry(){
 // Small insertion points keep the sealed operator screens and their handlers intact.
 let source=read('kwelq-selection/desk.js');
 function insert(at,patch){
  if(source.split(at).length!==2)throw Error('Review the changed studio entry point');
  source=source.replace(at,patch);
 }
 insert('const pages={',`import {extend} from '../kwelq-final/panels.js';
 const pages={work:'Product workspace',imports:'Import catalogue',visual:'Visual acceptance',summary:'Inventory summary',`);
 insert("page=key==='resource'", "page=['guide','preview','edit'].includes(key)||key==='resource'");
 insert("const title=page==='resource'", "const title=({guide:'Setup & documentation',preview:'Private preview',edit:'Product editor'})[page]|| (page==='resource'");
 insert('review\':pages[page];',"review':pages[page]);");
 insert("(page==='resource'?'github'", "(['guide','preview','edit'].includes(page)?'work':page==='resource'?'github'");
 insert('resource(main,db,arg,api)',"resource(main,db,arg,async body=>{const result=await api(body);if(!body)db.work=result.work;return result})");
 insert("if(page==='next')next();",`if(page==='next')next();
 extend({main,db,page,arg,api,table,refresh:async()=>{db=await api()},draw});`);
 insert('Next assignment · KM02E.2','Next assignment · KM02F');
 insert('Run Headless and Creator dry runs, inspect all discrepancies, reconcile ID and category coverage, review evidence and freeze a fresh candidate. Obtain owner visual approval before returning to KM03 packaging and independent K10.',
  'Prepare centralized administration with scoped roles, review history and independent security checks. Resolve source evidence before publication. Keep all infrastructure and payments held.');

 return {contents:source,resolveDir:resolve('kwelq-selection'),loader:'js'};
}
export const styles=()=>read('kwelq-final/operator.css');
export async function studio(files){
 const path='assets/site.css',css=files.get(path)+'\n'+read('kwelq-final/finish.css');
 screen(css,path);files.set(path,css);files.delete('sha256.json');
 files.set('sha256.json',JSON.stringify(Object.fromEntries([...files].map(([k,v])=>[k,sha(v)])),null,2)+'\n');return files;
}
export function resources(files,templates){
 const root='.wrangler/km02e2/',library={images:['employment.webp','backitems.webp','agency.webp','hero-city.jpg','scripts-640.jpg'],videos:[],
  docs:JSON.parse(read('.wrangler/km02e/paths.json')).filter(x=>x.startsWith('docs/')).map(x=>'/'+x),captures:[]};
 for(const [format,value] of Object.entries(templates))files.set('/template.'+format,[value,format==='json'?'application/json':'text/csv; charset=utf-8']);
 if(existsSync(root+'media/approved.json')){
  const approved=JSON.parse(read(root+'media/approved.json'));
  for(const file of readdirSync(root+'media')){
   if(!/^[a-zA-Z0-9_-]{1,88}\.(?:jpg|png|webp|mp4|webm)$/.test(file)||!approved.includes(file)||files.has('/'+file))continue;
   const path=root+'media/'+file,info=lstatSync(path);
   if(!info.isFile()||info.size>35000000)continue;
   const ext=file.split('.').pop(),video=['mp4','webm'].includes(ext);
   library[video?'videos':'images'].push(file);
   files.set('/'+file,[readFileSync(path),(video?'video/':'image/')+(ext==='jpg'?'jpeg':ext)]);
  }
 }
 const index=root+'captures/index.json';
 if(existsSync(index))for(const item of JSON.parse(read(index))){
  if(!/^[a-z0-9-]+$/.test(item.key)||!/^#(?:resource|product)\/[0-9]+$|^http:\/\/127\.0\.0\.1:883[23]\/[a-z0-9/-]+$/.test(item.href))throw Error('Invalid capture reference');
  for(const width of [390,1440]){
   const file=item.key+'-'+width+'.webp';
   files.set('/shots/'+file,[readFileSync(root+'captures/'+file),'image/webp']);
  }
  library.captures.push(item);
 }
 return library;
}
