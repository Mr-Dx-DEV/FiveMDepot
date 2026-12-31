import {extend as original} from '../kwelq-assist/extend.mjs';
export function improve(text){
 return text.replace('website|ওয়েব','website|landing page|ecommerce|online shop|e-commerce|ওয়েব')

  .replace('consult|পরামর্শ','consult|advice|poramorsho|পরামর্শ')
  .replace('quot|estimate','pricing|cost|daam|দাম|quot|estimate')
  .replace('install|setup','getting started|shuru|শুরু|ইনস্টলেশন|install|setup')
  .replace('delivery|not arriv','delivery|aseni|ashe nai|painai|পাইনাই|আসেনি|not received|never received|not arriv')
  .replace('ফেরত|রিফান্ড','ferot|ফেরত|রিফান্ড')
  .replace('troubleshoot|fail','does not work|cholche na|চলছে না|troubleshoot|fail')
  .replace('const q=norm(text),list=',"const q=norm(text).replace(/ফাইভ এম|ফাইভএম|five m/g,'fivem').replace(/রেডএম|রেড এম|red m/g,'redm').replace(/মাইনক্রাফট/g,'minecraft').replace(/কিউবিকোর|কিউবি কোর|qb core/g,'qbcore').replace(/জাভা/g,'java'),list=")
  .replace('free|ফ্রি|বিনামূল্যে/.test(q)', 'free|ফ্রি|বিনামূল্যে|বিনা মূল্যে|no cost/.test(q)')
  .replace('compare|bundle|তুলনা','compare|bundle|tulona|পার্থক্য|একসাথে|তুলনা');
}
export function extend(file,raw){
 let code=original(file,file==='server.mjs'?raw.replace("dir=test?'.wrangler/km02h/qa/':root","dir=test?'.wrangler/km02g/qa/':root"):raw);
 function patch(a,b){if(!code.includes(a))throw Error('KM02H anchor '+a);code=code.replace(a,()=>b)}
 if(file==='control.mjs'){
  patch("read('../km02g/'+(test?'qa-controls':'controls'),read('../km02f2/controls',inherited(false)))","read('../km02h/'+(test?'qa-controls':'controls'),read('../km02g/controls',read('../km02f2/controls',inherited(false))))");
  patch("persist('../km02g/'","persist('../km02h/'");
 }
 if(file==='pages.mjs'){
  patch("d.title=(project?",`if(project){
   const description=d.querySelector('meta[name=description]');
   if(description)description.setAttribute('content',project.name+' · '+project.summary.slice(0,145));
  }
  d.title=(project?`);
 }
 if(file==='render.mjs'){
  patch("if(search){","if(search){if(site==='docs')main.classList.add('reading');");
  patch("(hits.length?'':'No matches')", "(hits.length?'':'<p>No matches. Try a shorter phrase or browse the available pages.</p>')");
 }
 if(file==='desk.js')patch("main.append(n('h1','','Acceptance gallery'),","main.append(n('h1','','Acceptance gallery'),a('Open ecosystem review ↗','/acceptance','btn primary'),");
 if(file==='server.mjs'){
  code="import {enhance,missing,social,evidence,directoryPaths} from '../../../kwelq-integrate/site.mjs';\n"+code;
  patch("dir=test?'.wrangler/km02g/qa/':'.wrangler/km02g/operator/'","dir=test?'.wrangler/km02h/qa/':'.wrangler/km02h/operator/'");
  patch("import {enhance,missing","import {classicEdits,enhance,missing");
  patch("if(classic&&result.html)result.html=design(result.html,sub,rows,hidden,theme,look);",`if(classic&&result.html){
   const html=design(result.html,sub,rows,hidden,theme,look);
   result.html=sub==='/'?classicEdits(html,result.html,rows,ctx.builtins):html;
  }`);
  patch("const widget=read('kwelq-assist/widget.js')","const widget=read('kwelq-assist/widget.js').replace('if(opened||turns.length)check()', 'if(!document.hidden&&(opened||turns.length))check()').replace('function dismiss(){',\"window.addEventListener('scroll',()=>{if(window.scrollY>96&&bubble.isConnected)dismiss()},{passive:true});function dismiss(){\")");
  patch("skin=read('kwelq-assist/widget.css')","skin=read('kwelq-assist/widget.css').replace('animation:rise .4s .26s both','animation:hint-in .35s ease-out both')+'@keyframes hint-in{from{translate:0 8px}to{translate:0 0}}'");
  patch("const value=project({","let value=project({");
  patch("if(inspect||scope)return value;",`if(inspect||scope)return value;
  if(value){
   const listed=!snap&&!u.searchParams.has('canvas')&&!layers.some(r=>r.id===sub&&r.data.access!=='Listed')&&!['/search'].includes(sub);
   value=enhance(value,site,sub,listed,hidden,rows.find(r=>pages.includes(r.kind)&&r.data.path===sub)?.data||{});
  }`);
  // Brand fonts, global CSS and the public network status have no page data.
  // Check site visibility without rebuilding the product and navigation projection.
  patch("const hidden=new Set(scope?.hidden)",`if(!inspect&&!scope&&!rows.some(r=>r.kind==='Settings'&&active(r)&&!r.data.online)){
   if(sub==='/integration.css')return send(read('kwelq-integrate/site.css'),'text/css');
   if(sub==='/network.js')return send(read('kwelq-integrate/network.js'),'text/javascript');
   if(sub==='/site.css'||/^\\/[a-z0-9-]+\\.woff2$/i.test(sub)){
    const result=await fetch(base.origin+path,{redirect:'manual'});
    if(result.ok)return send(Buffer.from(await result.arrayBuffer()),result.headers.get('content-type'));
   }
  }
  const hidden=new Set(scope?.hidden)`);
  patch("const theme=themeOf(rows);",`if(sub==='/social.png')return send(await social(site),'image/png');
 const theme=themeOf(rows);`);
  patch("return send('<urlset",`const extra=site==='store'&&!hidden.has('/store/free')&&!hidden.has('/store/c/free-assets')?directoryPaths(publishedDirectory(test,rows,hidden)):[];
  const paths=exposed(rows).filter(r=>(!classic||discoverable(r.data.path||'',rows,hidden))&&pages.includes(r.kind)).map(r=>r.data.path);
  const included=[...new Set([...paths,...extra])].filter(p=>!hidden.has('/'+site+p)&&!['/search','/hosting'].includes(p));
  return send('<urlset`);
  const xml=code.split('\n').find(x=>x.includes('return send(\'<urlset'));
  patch(xml,`  return send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+included.map(p=>'<url><loc>'+esc(origin(8841)+'/'+site+p)+'</loc></url>').join('')+'</urlset>','application/xml');`);
  patch("if(!auth.allow(s.id,600))",`if(path==='/acceptance'||path.startsWith('/acceptance/')){
  if(s.role!=='Owner'||post)return send(403);
  const file=evidence(path);
  if(!file)return send(404);
  return send(200,...file);
 }
 if(!auth.allow(s.id,600))`);
  patch("if(!match)return respond(res,404);",`if(!match){
  if(/^\\/(store|agency|support|docs)$/.test(path)&&res)return respond(res,301,'','text/plain',{Location:path+'/'});
  return respond(res,404);
 }`);
  patch("const [,site,sub]=match;",`const [,site,sub]=match;
 if(res&&/^\\/(?:[a-z0-9-]+\\/)+$/.test(sub))return respond(res,301,'','text/plain',{Location:path.slice(0,-1)+u.search});
 const absent=()=>res&&!sub.includes('.')?respond(res,404,missing(site),'text/html; charset=utf-8',{'Content-Security-Policy':previewCSP}):respond(res,404);`);
  const start=code.indexOf(' const finish=html=>'),end=code.indexOf('async function router(');
  if(start<0||end<=start)throw Error('managed scope');
  code=code.slice(0,start)+code.slice(start,end).replace(/respond\(res,404(?:,'[^']*')?\)/g,'absent()')+code.slice(end);
 }
 return code;
}
