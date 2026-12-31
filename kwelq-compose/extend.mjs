// Compose against the accepted runtime without altering its inputs.
import {extend as prior} from '../kwelq-community/extend.mjs';
export function extend(file,source){
 let code=prior(file,source.replaceAll('\r\n','\n'));
 const patch=(a,b)=>{
  if(!code.includes(a))throw Error(file+' missing anchor '+a);
  code=code.replace(a,()=>b);
 };
 if(file==='desk.js'){
  patch("if(site==='store')storeTools(c,page);",`if(site==='store'){
   storeTools(c,page);
   if(page==='games'&&can(auth.role,site,'Game',true)){
    main.append(box('Collection artwork & metadata',p('Link a game record to a community profile using its permanent slug. The matching record controls the collection title, cover, compatibility and availability. Empty profiles stay hidden.'),
    row(btn('Create game',()=>go('create/Game')),btn('All games',()=>go('content/Game')),btn('Categories',()=>go('content/Category')),auth.role==='Owner'?btn('Discovery profiles',()=>go('community')):null)));
   }
  }`);
 
  code="import {layout} from './layout.js';\n"+code.replaceAll("&&k!=='Game'",'');
  patch('const titles={',"const titles={layout:'Visual editor',");
  patch("['Workspace'],","['Workspace'],['layout','layers',['Owner','Administrator'].includes(auth.role)],");
  patch("   ['product','01 / Product management'",`   ['editor','Visual editor','Stage a CTA, undo and redo, hide a slide and preview the phone layout.','editor','editor-phone','store/layout'],
   ['queue','Community review','Filter the pending queue, inspect eligibility and compare the previous layout.','queue','previous','store/community'],
   ['product','01 / Product management'`);
  patch("if(page==='community'", "if(page==='layout'&&['Owner','Administrator'].includes(auth.role))return layout(c);if(page==='community'");
 }
 if(file==='schema.mjs'){
  patch('"VPS","Game hosting"','"VPS","Game hosting","Dedicated server"');
  patch('"region":["Region"]',`"region":["Region"],location:['Hosting location'],monthly:['Monthly · minor units','number','0'],annual:['Annual · minor units','number','0'],planned:['Visibility plan · offline',['Hidden','Internal shortlist'],'Hidden']`);
  patch("Game:{parent:", "Game:{compatibility:['Supported versions and platforms','area'],slug:['Community profile slug'],parent:");
 }
 if(file==='engine.mjs'){
  patch('if(out.when)check',`for(const k of ['url','destination','canonical','docs','support','escalation']){
  if(out[k])check(!/(?:^|\\/)(?:\\.{1,2}|admin|api|studio|__[^/]*)(?:\\/|#|$)/i.test(out[k]),'Use a public website destination.');
 }
 if(out.when)check`);
  patch("if(['backup','simulate','export','import'].includes(op))",`if(q.status==='Archived'){
  const targets=op==='batch'?q.items?.map(t=>t.id):[q.id];
  const ids=new Set(records.filter(r=>r.kind==='Media'&&targets?.includes(r.id)).map(r=>r.id));
  if(ids.size){
   const layouts=await current(db,'layout-'+site);
   check(!layouts.some(r=>Object.values(r.data.changes).some(d=>[d.video,d.poster,d.image,d.background].some(id=>ids.has(id)))),'Remove published visual editor references before archiving media.');
  }
 }
 if(['backup','simulate','export','import'].includes(op))`);
  patch("if(r.kind==='Hosting plan')",`if(r.kind==='Game'&&d.slug&&r.status!=='Archived')check(/^[a-z][a-z0-9-]{1,35}$/.test(d.slug)&&!list.some(x=>x.id!==r.id&&x.status!=='Archived'&&x.kind==='Game'&&x.data.slug===d.slug),'Use a unique game slug.');
  if(r.kind==='Hosting plan')`);
 }
 if(file==='control.mjs'){
  code=code.replaceAll("from './","from '../../../kwelq-community/");
  patch('root,prefs,read,save,date','root,prefs as inherited,read,save as persist,date');
  patch('const empty=',`const prefs=test=>read('../km02f2/'+(test?'qa-controls':'controls'),inherited(false));
const save=(key,data)=>persist('../km02f2/'+key,data);
const empty=`);
  patch('queries:z.array',`cadence:z.enum(['Manual','Daily','Weekly','Monthly']).optional(),featured:z.boolean().optional(),queries:z.array`);

 }
 if(file==='pages.mjs'){
  patch('../.wrangler/km02f/','../../km02f/');
  patch('../kwelq-admin/schema.mjs','./schema.mjs');
  patch("function data(test,existing,hidden)", "export function data(test,existing,hidden)");
  patch("const d=activeDirectory(test);",`const d=activeDirectory(test);
  d.rows=d.rows.filter(x=>!hidden.has('/store/free/resource/'+x.id));
  const gameFor=g=>existing.find(x=>x.kind==='Game'&&x.status!=='Archived'&&x.data.slug===g);
  d.profiles=d.profiles.map(p=>{
   const record=gameFor(p.game);
   return record?{...p,enabled:p.enabled&&active(record),name:record.data.title,featured:record.data.featured||p.featured}:p;
  });`);
  patch('p.enabled&&allowed(p)',"p.enabled&&!hidden.has('/store/free/'+p.game)&&allowed(p)");
  patch('const list=game?', "const entry=game&&existing.find(x=>x.kind==='Game'&&active(x)&&x.data.slug===game);const list=game?");
  patch("d.head.insertAdjacentHTML('beforeend',css);\n d.querySelector",`if(entry){
  const item=entry.data,spot=main.querySelector('.n3xdir-banner')||main.querySelector('section');
  if(spot){
   const img=existing.find(x=>x.id===item.image&&x.kind==='Media'&&active(x)&&x.data.proof);
   if(img){
    const art=d.createElement('img');art.src='/store/__media/'+img.id;art.alt=item.alt||img.data.alt;art.className='n3xdir-art';
    const old=spot.querySelector('svg');if(old)old.replaceWith(art);else spot.append(art);
   }
   for(const field of [item.summary,item.compatibility])if(field){const text=d.createElement('p');text.textContent=field;spot.firstElementChild.append(text)}
  }
 }
 d.head.insertAdjacentHTML('beforeend',css);
 d.querySelector`);
  patch('a.order-b.order','Number(!!b.featured)-Number(!!a.featured)||a.order-b.order');

 }
 if(file==='community.js'){
  patch("state:'',search:", "state:'',permission:'',reason:'',search:");
  patch('game.disabled=!!r;',`game.disabled=!!r;
  const cadence=select('Planned frequency',['Manual','Daily','Weekly','Monthly'],r?.cadence||'Manual');
  const featured=input('Featured placement',r?.featured||false,'checkbox');`);
  patch("field('Enable when eligible'", "field('Featured placement',featured),field('Planned frequency · scheduling disabled',cadence),field('Enable when eligible'");
  patch('profile:{game:', 'profile:{cadence:cadence.value,featured:featured.checked,game:');
  patch("if(!r.blocked)add('Recheck','recheck','Request public GitHub metadata only and stage a comparison?');","");
  patch('p(r.why),',`p(r.why),pill(r.allowed?'Evidence eligible · review required':'Approval held',r.allowed),
   small('Maintainer · '+(r.upstream||r.name).split('/')[0]),small('Games · '+r.games.join(', ')),
   small('Compatibility · '+([r.compat,r.frameworks,r.version].flat().filter(Boolean).join(' / ')||'Unconfirmed · review game and edition') ),
   small('Evidence gaps · '+([(!r.license||r.license==='NOASSERTION')&&'licence',!r.head&&'revision',!r.readme&&'README',!r.compat?.length&&'compatibility',r.state==='pending'&&r.why].filter(Boolean).join(' · ')||'None recorded')), `);
  code=code.slice(0,code.indexOf("   p('Requests run"))+`   p('Discovery paused in this offline workspace. Frequency is saved as a preference only.'),row(btn('Check status',refresh),changes?btn('Preview changes',review):null),
`+code.slice(code.indexOf("   p('Requests in last"));
  code=code.replace(/ {2}if\(!data.running.*Apply staged catalogue.*/,'').replace('changes,job,running','changes,job');
  patch("options('state'",`options('permission','Approval gate',['Eligible to review','Evidence missing']),
   options('reason','All reasons',[...new Set(items.map(x=>x.why).filter(Boolean))].sort()),
   options('state'`);
  patch("action('Hide selected'",`action('Reject selected','reject',ids,'Keep this selection excluded?'),ids.every(id=>items.find(r=>r.id===id)?.allowed)?action('Approve selected','approve',ids,'Confirm evidence for each selected revision and approve for local use?'):null,action('Hide selected'`);
  patch('(!filter.state||',`(!filter.permission||Boolean(r.allowed)===(filter.permission==='Eligible to review'))&&(!filter.reason||filter.reason===r.why)&&(!filter.state||`);
 }
 if(file==='render.mjs'){

  patch("if(original(r)||", "if(['Game'].includes(r.kind)||original(r)||");
  patch("if(redir)return", "if(redir&&hidden.has('/'+site+redir.data.destination))return null;if(redir)return");
  patch("if(!r)continue;\n   if(!active(r))","if(!r)continue;el.dataset.origin=r.id;\n   if(!active(r))");
  patch("if(r.data.url===path)","el.dataset.origin=r.id;if(r.data.url===path)");
  code=code.slice(0,code.indexOf(' const strict='))+` if(t?.sound)`+code.slice(code.indexOf("doc.body.append(create('<script defer"));
 }
 if(file==='server.mjs'){
  code="import {editor,project,visibility,client,style,canPreview} from './layout.mjs';\n"+code;
  patch('../../../kwelq-community/control.mjs','./control.mjs');
  patch('import {directory,decorate}', 'import {directory,decorate,data as publishedDirectory}');
  patch('../../../kwelq-community/pages.mjs','./pages.mjs');
  patch("read('kwelq-community/admin.css')","read('kwelq-community/admin.css')+read('kwelq-compose/layout.css')");
  patch('res.writeHead(status,',"if(!res)throw new Hold('Page unavailable. Check visibility or enabled games.');res.writeHead(status,");
  patch('managed(req,res,path,u,s){','managed(req,res,path,u,s,inspect=false){');
  patch('const hidden=new Set();',`const hidden=new Set(),layers=await current(db,'layout-'+site);
 const available=[];
 const finish=html=>{
  const value=project({html,site,sub,rows,hidden,layers,inspect,s,u,media,routes:available.filter(x=>!hidden.has(x))});
  if(inspect)return value;
  return value?send(value):respond(res,404);
 };`);
  patch('const offline=list.some',`for(const x of list)if(pages.includes(x.kind)&&active(x))available.push('/'+target+x.data.path);
  if(target==='store')available.push('/store/free');
  visibility(target,target===site?layers:await current(db,'layout-'+target),hidden,path,list);
  const offline=list.some`);
  patch('const productRows=',"if(inspect||canPreview(s,u,site,sub))hidden.delete(path);const productRows=");
  patch('const theme=themeOf(rows);',`if(hidden.has(path)||hidden.has(path.replace(/\\/$/,''))||sub==='/hosting'||sub.startsWith('/hosting/'))return respond(res,404);
 if(sub==='/__point.js')return send("window.addEventListener('message',event=>{if(event.origin!=="+JSON.stringify(origin(8840))+"||event.source!==parent||!/^u[a-f0-9]{18}$/.test(event.data?.part))return;const el=document.querySelector('[data-scan-'+event.data.part+']');if(el){el.scrollIntoView({block:'center'});if(!matchMedia('(prefers-reduced-motion:reduce)').matches)el.animate([{outline:'3px solid #557cff'}, {outline:'3px solid transparent'}],900)}})",'text/javascript');
 if(sub==='/__parts.css')return send(style(site,layers,rows,s,u,media),'text/css');
 const theme=themeOf(rows);`);

  patch('return send(page);','return finish(page);');
  patch('return send(result.html);','return finish(result.html);');
  patch("if(rows.some(r=>r.kind==='Settings'&&active(r)&&r.data.analytics","if(!inspect&&rows.some(r=>r.kind==='Settings'&&active(r)&&r.data.analytics");
  code=code.slice(0,code.indexOf('  if(hidden.size||'))+code.slice(code.indexOf('  let js=String('));
  patch("let js=String(desk.closed.get('assets/site.js'));",`let js=client(String(desk.closed.get('assets/site.js')),hidden,site==='store'?publishedDirectory(test,rows,hidden).rows.map(x=>x.id):null);`);
  patch("const bytes=readFileSync('.wrangler/km02f/'+path.slice(10));","const bytes=readFileSync((/^\\/evidence\\/(editor|queue|previous)/.test(path)?'.wrangler/km02f2/':'.wrangler/km02f/')+path.slice(10));");
  patch('product|theme|visibility|mobile','editor|queue|product|theme|visibility|mobile');
  patch('product-overview|product-detail','editor|editor-phone|queue|previous|product-overview|product-detail');
  patch("const q=await body(req);",`const q=await body(req);
  if(path==='/api/layout'){
   if(!['Owner','Administrator'].includes(s.role)||!see(s,q?.site))return json('Workspace denied',403);
   return json(await editor(db,s,q,origin(8841),route=>managed(null,null,route,new URL(route,origin(8841)),s,true)));
  }
  if(path==='/api/community'&&['apply','recover','refresh','resume','recheck'].includes(q?.op))return json('Offline workspace',403);`);
 }
 return code;
}
