export function extend(file,code){
 const patch=(a,b)=>{
  if(!code.includes(a))throw Error('Directory adapter mismatch '+file+' '+a);
  code=code.replace(a,()=>b);
 };
 if(file==='desk.js'){
  code="import {community} from './community.js';\n"+code;
  patch('const titles={',"const titles={community:'Community directory',");
  patch("['Operations'],","['Operations'],['community','globe',site==='store'&&auth.role==='Owner'],");
  patch("if(site==='store')storeTools(c,page);","if(page==='community'&&site==='store'&&auth.role==='Owner')return community(c);if(site==='store')storeTools(c,page);");
 }
 if(file==='server.mjs'){
  code=`import {state as directoryState,manage,canManage} from '../../../kwelq-community/control.mjs';
import {directory,decorate} from '../../../kwelq-community/pages.mjs';\n`+code;
  patch("appCSS=read('kwelq-admin/admin.css')","appCSS=read('kwelq-admin/admin.css')+read('kwelq-community/admin.css')");
  patch("send(classicAssets.js,", "send(classicAssets.js.replace('#navigation a,.tabs a,','#navigation a,.n3xdir-title,.tabs a,'),");
  patch("if(sub==='/robots.txt')",`const directoryPath=site==='store'&&(sub==='/free'||sub.startsWith('/free/'));
 if(directoryPath){
  if(hidden.has('/store/c/free-assets')||hidden.has('/store/free'))return respond(res,404);
  if(sub==='/free/ui.css')return send(read('kwelq-community/directory.css'),'text/css');
  if(sub==='/free/ui.js')return send(read('kwelq-community/directory.js'),'text/javascript');
  const shell=render({...ctx,hidden},site,'/c/free-assets',rows,'');
  if(!shell?.html)return respond(res,404);
  const html=classic?design(shell.html,'/c/free-assets',rows,hidden,theme,look):shell.html;
  const page=directory(html,sub,test,rows,hidden);
  if(!page)return respond(res,404,'Collection unavailable');
  return send(page);
 }
 if(sub==='/robots.txt')`);
  patch('if(result.redirect)return',`if(site==='store'&&result.html&&!hidden.has('/store/c/free-assets')&&!hidden.has('/store/free'))result.html=decorate(result.html,sub,test,rows,hidden);
 if(result.redirect)return`);
  patch("if(path==='/api/view'){",`if(path==='/api/community')return canManage(s)?json(directoryState(test)):json('Owner required',403);
  if(path==='/api/view'){`);
  patch("if(path==='/api/look')",`if(path==='/api/community'){
   if(!canManage(s))return json('Owner required',403);
   if(['refresh','resume','recheck'].includes(q.op)&&!auth.allow('public-discovery',5))return json('Refresh later',429);
   const result=manage(s,q,test);
   await audit(db,'store',s.role,'Community directory',q.op+' '+result.v).run();
   return json(result);
  }
  if(path==='/api/look')`);
 }
 return code;
}
