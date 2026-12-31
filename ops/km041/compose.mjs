// Derive a new loopback runtime in the isolated lab only. Original KM02H files stay untouched.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import process from 'node:process';
import {read,write,tree,dump} from './common.mjs';
const dst='.wrangler/km041/';
assert(fs.existsSync('../baseline.json')&&!fs.existsSync(dst+'runtime'),'Require fresh isolated lab');
const source='.wrangler/km02h/';
const records={};
for(const rt of ['runtime','qa-runtime']){
 const input=source+rt+'/';
 records[rt]=tree(input);
 for(const file of Object.keys(records[rt])){
  let text=read(input+file);
  const replace=(a,b)=>{assert(text.includes(a),'Missing input marker for '+file);text=text.replace(a,()=>b)};
  if(file==='media.mjs')text=read('ops/km041/media.mjs');
  if(file==='auth.mjs'){
   replace('clock()-s.last<1800000','clock()>=s.last&&clock()-s.last<1800000');

  }
  if(file==='assistant.mjs'){
   replace('s.site!==site||s.origin!==origin','s.site!==site||s.origin!==origin||s.tab!==tab');
   replace('s={site,origin,revision,','s={site,origin,tab,revision,');

  }
  if(file==='server.mjs'){
   text="import {destination} from '../../../ops/km041/aliases.mjs';\nimport {existsSync} from 'node:fs';\n"+text.replaceAll('.wrangler/km02h/',dst);
   replace('offset=test?10000:0','offset=test?10000:20');
   replace('const auth=sessions(db,dir)',"let adminOff=false,guideOff=false;\nconst auth=sessions(db,dir)");
   replace('s=auth.get(h);',"s=(adminOff||=(existsSync(dir+'shutdown')))?null:auth.get(h);");
   replace("if(['refresh','resume','recheck'].includes(q.op)&&!auth.allow('public-discovery',5))","if(['refresh','resume','recheck'].includes(q.op))");
   replace("if(!post&&req.method!=='GET')return send(405);",
    "if((port===8840||port===8833||port===8834)&&adminOff)return send(503);\n"+
    " if((port===8841||port===8832)&&path.startsWith('/store/')&&['GET','HEAD'].includes(req.method)){\n"+
    "  const mapped=destination(path.slice(6),true);if(mapped)return send(301,'','text/plain',{Location:mapped});\n }"+
    "\n if(!post&&req.method!=='GET')return send(405);");
   replace("if(!auth.allow('login',20))return json('Try again in a minute.',429);",
    "if(!auth.allow('login',20)){await audit(db,'global','Session','Login rate limited').run();return json('Try again in a minute.',429)}");
   replace("const result=await media.put(site,await body(req,true),h['content-type']);",
    "let result;try{result=await media.put(site,await body(req,true),h['content-type'])}catch{await audit(db,site,s.role,'Upload refused').run();return json('Invalid or unsupported media.',400)}");
   replace("const [,site,asset]=route;","const [,site,asset]=route;if(!asset&&(guideOff||=existsSync(dir+'disable-guide')))return send(503);");
   replace("return send(200,...media.get(id,site));","return send(200,...media.get(id,site),{'Content-Security-Policy':\"default-src 'none'; sandbox\"});");
   replace("console.log('KM02F ready on loopback');","console.log('KM04.1 local candidate on loopback');");
  }
  if(file==='control.mjs')text=text.replaceAll('../km02h/', '../km041/');
  write(dst+rt+'/'+file,text);
 }
}
for(const t of ['roles','security','boundaries','control-center','workflow','hide','special','kinds','ux','accessibility','verify','admin']){
 const src=source+t+'.cjs';
 if(fs.existsSync(src))write(dst+t+'.cjs',fs.readFileSync(src));
}
for(const dir of ['qa','operator'])fs.mkdirSync(dst+dir);
if(fs.existsSync(source+'controls.json'))write(dst+'controls.json',fs.readFileSync(source+'controls.json'));
write(dst+'origin.json',dump(records));
process.stdout.write('Private runtime generated\n');
