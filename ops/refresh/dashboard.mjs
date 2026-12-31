// Local summary only. No file browser, credentials, data APIs or external requests.
import {createServer} from 'node:http';
import {root,json,read} from './common.mjs';
import console from 'node:console';
const port=8850,host='127.0.0.1',summary=json(root+'sealed/comparison.json');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const rows=Object.values(summary.totals).map(x=>'<tr><th>'+x.host+'</th><td>'+x.html+'</td><td>'+x.files+'</td><td>'+x.assetBytes.toLocaleString('en')+'</td><td>'+x.gzipBytes.toLocaleString('en')+'</td><td>'+(['admin','preview'].includes(x.target)?'Deny by default':'Closed snapshot')+'</td></tr>').join('');
const css=read('ops/refresh/dashboard.css');
const js=read('ops/refresh/cost.js');
const doc=name=>escape(read('docs/project/'+name+'.md'));
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kwelq · Infrastructure review</title><link rel="stylesheet" href="/desk.css"><script defer src="/cost.js"></script><body><main>'+
'<nav><strong>KWELQ / 03</strong><a href="#builds">Packages</a><a href="#cost">Costs</a><a href="#report">Report</a><a href="#next">KM04</a></nav>'+
'<header><b>LOCAL REVIEW &nbsp; / &nbsp; WINDOWS · x64</b><h1>Infrastructure<br>review<span>.</span></h1><p>Two clean builds agree on 402 files. All six Workers passed a local dry run. Hosting, production access, payments and live AI remain disabled.</p>'+
'<div>'+['agency','store','docs','support','admin'].map(x=>'<a href="http://127.0.0.1:'+(x==='admin'?'8840/':'8841/'+x+'/')+'">'+x+' ↗</a>').join('')+'</div><small>Existing KM02H loopback applications · Separate from the six packages</small></header>'+
'<section id="builds"><b>01 &nbsp; BUILD RECORD</b><h2>Six isolated packages</h2><div class="scroll" tabindex="0" role="region" aria-label="Package table"><table><thead><tr><th>Planned domain</th><th>Pages</th><th>Files</th><th>Asset bytes</th><th>Worker gzip bytes</th><th>Access</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>www.kwelq.com → kwelq.com via 301. The four sites total 127 pages, mirrored under preview paths. Admin stays separate.</p><code>'+summary.packages+'</code><p><a href="/results">Inspect package and test evidence ↗</a></p></section>'+
'<section id="cost"><b>02 &nbsp; PLANNING ONLY</b><h2>Monthly cost worksheet</h2><p>Enter monthly quantities, included units and confirmed rates in one currency. Use a row per billable unit. A blank row is excluded. Values stay in this tab.</p><div id="lines"></div><output aria-live="polite">No rates supplied</output></section>'+
'<section id="report"><b>03 &nbsp; LOCAL ENGINEERING</b><h2>Readiness and owner actions</h2><pre>'+doc('KWELQ_KM03_REFRESH')+'</pre></section><section id="next"><b>04 &nbsp; AWAITING AUTHORIZATION</b><h2>Independent review prompt</h2><pre>'+doc('KWELQ_KM04_REFRESH')+'</pre></section></main></body></html>';
const metrics=['sealed/comparison','sealed/a','sealed/a.browser','dry-sealed/result','recovery-iFTP5F/result'];
const files=new Map([['/',['text/html',html]],['/desk.css',['text/css',css]],['/cost.js',['text/javascript',js]],['/results',['application/json',JSON.stringify(Object.fromEntries(metrics.map(x=>[x,json(root+x+'.json')])),null,2)]]]);
createServer((req,res)=>{
 const item=req.headers.host===host+':'+port&&['GET','HEAD'].includes(req.method)&&files.get(req.url);
 const [mime,body]=item||['text/plain','Unavailable'];
 res.writeHead(item?200:404,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
 res.end(req.method==='HEAD'?null:body);
}).listen(port,host,()=>console.log('Review ready on loopback',port));