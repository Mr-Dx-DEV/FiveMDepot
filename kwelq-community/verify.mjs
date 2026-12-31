// Optional operator-only verification of GitHub API canonical HTML URLs.
// No client request, HTTP navigation or asset download.
import {activeDirectory} from './control.mjs';
import {read,save,date} from './io.mjs';
import {request,limit} from './discover.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
import console from 'node:console';
import process from 'node:process';
const checks=[],prior=read('outbound',[]);
for(const item of activeDirectory().rows){
 const existing=process.argv.includes('--incremental')&&prior.find(x=>x.id===item.id&&x.ok&&x.url===item.url&&x.verified>=item.checked);
 if(existing){checks.push(existing);continue}
 const path=item.tag?'repos/'+item.name+'/releases/tags/'+encodeURIComponent(item.tag):'repositories/'+item.id;
 let response=await request(path);
 const delay=limit(response.status,response.headers);
 if(delay&&delay<90000){await sleep(delay);response=await request(path)}
 const {body,status}=response;
 const files=body?.assets?.filter(a=>a.state==='uploaded'&&a.size>0&&!/\.(sha256|asc|sig|md5|txt)$/i.test(a.name));
 const ok=status===200&&body?.html_url===item.url&&(item.tag?files?.length>0&&!body.draft&&!body.prerelease:
  String(body.id)===item.id&&body.visibility==='public'&&!body.archived&&!body.disabled&&!body.fork);
 checks.push({id:item.id,url:item.url,status,ok:!!ok,assets:files?.length,verified:date()});
 
 if(!ok)throw Error('Review link '+item.id+' HTTP '+status);
}
save('outbound',checks);
console.log(checks.length,'direct links checked via public metadata');
