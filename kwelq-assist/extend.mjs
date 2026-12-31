import {extend as accepted} from '../kwelq-compose/extend.mjs';
export function extend(file,raw){
 let code=accepted(file,raw);
 function patch(a,b){if(!code.includes(a))throw Error('Assistant adapter mismatch '+file+' '+a);code=code.replace(a,()=>b)}
 if(file==='control.mjs'){
  patch("read('../km02f2/'+(test?'qa-controls':'controls'),inherited(false))","read('../km02g/'+(test?'qa-controls':'controls'),read('../km02f2/controls',inherited(false)))");
  patch("persist('../km02f2/'","persist('../km02g/'");
 }
 if(file==='schema.mjs'){
  code="import {settingsFields} from './settings.mjs';\n"+code;
  const row=code.split('\n').find(x=>x.trim().startsWith('Assistant:{'));
  patch(row," Assistant:settingsFields,");
 }
 if(file==='engine.mjs'){
  code="import {valid} from './settings.mjs';\n"+code;
  patch("if(kind==='Theme'){",`if(kind==='Assistant')check(valid(out),'Review language names, local paths, text lengths and usage limits.');
 if(kind==='Theme'){`);
 }
 if(file==='db.mjs'){
  code="import {initial} from './settings.mjs';\n"+code;
  patch("add('Assistant','assistant',{title:'Local assistant'});","add('Assistant','assistant',initial(site),'Published');");
 }
 if(file==='desk.js'){
  patch("assistant:'Assistant'","assistant:'AI control center'");
  patch("   ['editor','Visual editor'",`   ['guide-desktop','Assistant · desktop','Local website search and simulated replies.','guide-wide','guide-admin','agency/assistant'],
   ['guide-mobile','Assistant · phone','Silent voice simulation and typed fallback.','guide-narrow','guide-voice','support/assistant'],
   ['editor','Visual editor'`);
 }
 if(file==='edit.js'){
  patch("if(data.mapping){",`if(kind==='Assistant'){
   const day=new Date().toISOString().slice(0,10);
   const count=db.counters.filter(x=>x.day===day&&x.metric==='mock').reduce((sum,x)=>sum+Number(x.n),0);
   info.append(pill(data.kill?'Emergency off':data.enabled?'Local only':'Disabled',data.enabled&&!data.kill),
   p(data.greeting),small(data.languages+' · '+data.voice),p('Today · '+count+' / '+data.limit+' local requests'),small('Monthly spend · $0 / $'+data.budget),
   a('Open saved assistant ↗',origin+'/'+site+'/?assistant=open','btn primary'),
   small('Publish to this local workspace to apply changes. Audio, paid providers and ticket sending stay disconnected.'));
  }
  if(data.mapping){`);
  patch("form.append(box('Content',n('div','fields',...standard.map(widget))));",`if(kind!=='Assistant')form.append(box('Content',n('div','fields',...standard.map(widget))));`);
  patch("if(extras[kind])form.append",`if(kind==='Assistant'){
   form.append(note('Local search with simulated replies. No external inference or audio. Leave sources empty to disable retrieval.'));
   for(const [title,keys,help] of [
    ['Identity and availability',['enabled','kill','title','launcher','greeting','welcome','avatar','theme'],'Use published images only. Emergency off takes precedence over every other setting.'],
    ['Conversation',['languages','voice','style','length','suggestions','instructions'],'Languages accept English, বাংলা and Banglish. Enter up to five suggested questions. The local adapter recognizes brief, detailed, checklist and summary. Other instructions remain private for review.'],
    ['Knowledge and handoff',['sources','escalation'],'Use same-site paths such as /installation. A path also selects its children. Only listed, approved sources can be retrieved.'],
    ['Limits and privacy',['limit','rate','perSession','budget','retention'],'Daily and monthly periods use UTC. Limits of zero block requests, except a zero budget allows the free local mock. History requires opt-in, up to 30 days with a shorter session timeout.']
   ])form.append(box(title,small(help),n('div','fields',...keys.map(widget))));
  }else if(extras[kind])form.append`);
  patch("form.append(box('Visibility'", "if(kind==='Assistant')form.append(box('Schedule',widget('when'),small('UTC · used for Scheduled visibility.')));else form.append(box('Visibility'");
  patch("n('h1','',kind)","n('h1','',kind==='Assistant'?'AI control center':kind)");
  patch("if(kind==='Assistant')form.append(btn('Try saved assistant',async()=>dialog('Local simulation',p((await c.command({op:'mock'})).reply))));",`if(kind==='Assistant'&&r&&!locked)form.prepend(btn('Emergency disable',async()=>{
   if(!window.confirm('Immediately disable the saved assistant in this workspace? Unsaved changes will be discarded.'))return;
   window.clearTimeout(timer);await act({op:'save',status:'Published',confirm:true,data:{...r.data,enabled:false,kill:true}});c.dirty=false;await c.reload();toast('Assistant disabled');
  }));`);
 }
 if(file==='server.mjs'){
  code="import {assistant,configured} from './assistant.mjs';\n"+code;
  patch("dir=test?'.wrangler/km02g/qa/':root","dir=test?'.wrangler/km02g/qa/':'.wrangler/km02g/operator/'");
  patch("const previewCSP=\"default-src 'none';","const previewCSP=\"default-src 'none'; connect-src 'self';");
  patch("const staging=new Map();",`const staging=new Map();
const widget=read('kwelq-assist/widget.js'),skin=read('kwelq-assist/widget.css');
const guide=assistant({db,test,media:media.data,inventory:()=>desk.inventory('docs',{role:'Owner'}),directory:publishedDirectory,
 render:async(site,sub,scope)=>{const path='/'+site+sub;return managed(null,null,path,new URL(path,origin(8841)),null,false,scope)}
});`);
  patch("s,inspect=false){","s,inspect=false,scope=null){");
  patch('const rows=await current(db,site);','const rows=scope?.rows||await current(db,site);');
  patch("const hidden=new Set(),layers=await current(db,'layout-'+site);","const hidden=new Set(scope?.hidden),layers=scope?.layers||await current(db,'layout-'+site);");
  patch('  if(inspect)return value;',`  if(inspect||scope)return value;
  if(value&&!snap&&!u.searchParams.has('canvas')&&configured(rows)){
   return send(value.replace('</body>','<script defer src="/'+site+'/__guide.js"></script></body>'));
  }`);
  patch(' for(const target of Object.keys(sites)){', ' if(scope)available.push(...scope.available);else for(const target of Object.keys(sites)){');
  patch("const productRows=await desk.inventory('docs',{role:'Owner'});","const productRows=scope?[]:await desk.inventory('docs',{role:'Owner'});");
  patch('if(!inspect&&rows.some','if(!scope&&!inspect&&rows.some');
  patch("if(port===8841||port===8832)return",`if(port===8841||port===8832){
   const route=path.match(/^\\/(agency|docs|store|support)\\/__guide(\\.js|\\.css)?$/);
   if(route){
    const [,site,asset]=route;
    if(asset)return post?send(405):send(200,asset==='.js'?widget:skin,asset==='.js'?'text/javascript':'text/css');
    if(u.search||h['sec-fetch-site']!=='same-origin'||h['x-guide']!=='local')return json('Request denied',403);
    const respondGuide=(data,status=200,headers={})=>json(data,status,headers);
    return guide({site,post,h,send:respondGuide,body:()=>body(req),origin:originURL});
   }
  }
  if(port===8841||port===8832)return`);
  patch("if(path==='/api/layout'){","if(path==='/api/command'&&q?.op==='mock')return json('Use the local assistant',403);if(path==='/api/layout'){");
  patch("editor|queue|product|theme","guide-desktop|guide-mobile|editor|queue|product|theme");
  patch("editor|editor-phone|queue|previous","guide-wide|guide-admin|guide-narrow|guide-voice|editor|editor-phone|queue|previous");
  patch("const bytes=readFileSync((/^\\/evidence", "const bytes=readFileSync(path.startsWith('/evidence/guide-')?'.wrangler/km02g/'+path.slice(10):(/^\\/evidence");
 }
 return code;
}