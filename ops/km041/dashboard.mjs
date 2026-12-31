// Static, read-only local report. No directory serving or privileged proxy.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {json} from './common.mjs';
const file='../delivery/',entries=json(file+'findings.json');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const css=`
*{box-sizing:border-box}html{scroll-padding:20px}body{margin:0;background:#f4f5f9;color:#152339;font:16px/1.55 system-ui,sans-serif}
main,nav{max-width:1180px;margin:auto;padding:24px clamp(16px,4vw,54px)}
nav,.strip,.links{display:flex;gap:12px 22px;align-items:center;flex-wrap:wrap}nav b{letter-spacing:.16em;margin-right:auto}
a{color:#114ca3;text-underline-offset:4px;font-weight:600}a:hover{color:#8e2138}
header{background:#111e36;color:white;border-radius:18px;padding:clamp(22px,5vw,58px);position:relative;overflow:hidden}
header:after{content:'';position:absolute;right:-66px;top:-220px;width:360px;height:360px;transform:rotate(33deg);border:2px solid #4351a0;box-shadow:0 0 0 20px #192746,0 0 0 21px #384981,0 0 0 40px #162344;pointer-events:none}
header>*{position:relative;z-index:1}small{font:bold 13px/1.4 ui-monospace,monospace;letter-spacing:.09em}
header small{color:#ffca8f}h1{font-size:clamp(36px,6vw,68px);margin:18px 0;line-height:1.06;letter-spacing:-.05em}
h2{letter-spacing:-.03em;margin:38px 0 14px;font-size:28px}p{margin:8px 0;max-width:80ch}
.strip{border-top:1px solid #51617d;margin-top:30px;padding-top:18px;gap:16px 38px}.strip strong{display:block;font-size:30px}
.links{padding:16px;background:white;border-radius:12px;margin-top:14px}.links a{padding:5px}
.box{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,284px),1fr));gap:16px}
article,details{padding:18px 20px;border:1px solid #dce1eb;border-radius:10px;background:white;overflow-wrap:anywhere}
article h3{margin:6px 0 12px;line-height:1.22}details{margin:8px 0}details[open]{border-color:#6c87bc}
summary{cursor:pointer;font-weight:650}summary span{display:inline-block;font-size:14px;color:#455877;margin-left:10px}
summary small{color:#8b2636;display:inline-block;min-width:126px}summary small.done{color:#136042}
details p{margin-top:14px}article small{color:#415878}a:focus-visible,summary:focus-visible{outline:3px solid #ce6605;outline-offset:4px}
li{padding:5px 0}footer{padding:32px 0}
@media(max-width:600px){nav{font-size:14px}nav b{width:100%}main{padding-top:0}summary span,summary small{display:block;margin:4px 0}.strip{gap:14px 20px}.strip div{width:45%;font-size:14px}.strip strong{font-size:clamp(18px,5.6vw,28px);white-space:nowrap}header:after{opacity:.22}}
`;
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KM04.1 • Kwelq review desk</title><link rel="stylesheet" href="/desk.css">
<nav><b>KWELQ / ENGINEERING</b><a href="#work">Results</a><a href="#findings">20 findings</a><a href="#owner">Owner actions</a></nav>
<main><header><small>KM04.1  /  LOCAL ONLY  •  MP34B HOLD</small><h1>Release on hold</h1>
<p>Six packages reproduced. All seven store redirects restored. The two critical findings and ten high findings still need evidence or clearance.</p>
<div class="strip"><div><strong>402 / 402</strong>matching files</div><div><strong>127</strong>website routes</div><div><strong>4 / 20</strong>verified locally</div><div><strong>16</strong>open findings</div></div></header>
<div class="links"><b>Local previews</b>${['agency','store','docs','support'].map((s,i)=>'<a href="http://127.0.0.1:8861/'+s+'/">'+['Agency','N3X','Docs','Support'][i]+'</a>').join('')}<a href="http://127.0.0.1:8860/">Administration</a></div>
<h2 id="work">What changed</h2><div class="box">
<article><small>01 / COMPATIBILITY</small><h3>Seven missing routes → 84 passing checks</h3><p>Permanent redirects discard legacy queries. Anonymous preview requests remain denied.</p><a href="/routes.json">Route results</a></article>
<article><small>02 / ACCESS</small><h3>Session and workspace checks</h3><p>Short-lived grants, role checks and emergency locks tested with local identities. Hosted admin and preview remain denied.</p><a href="/tests.json">Test record</a></article>
<article><small>03 / RECOVERY</small><h3>Restore beyond database rows</h3><p>Encrypted rehearsal verified media and permissions. The second profile restored 160 current records across four sites.</p><a href="/profile.json">Profile results</a> · <a href="/recovery.json">Recovery</a></article>
</div>
<h2 id="findings">Findings register</h2><p>Open a row to compare the original impact with the work completed and the evidence still required.</p>
<div class="links"><a href="/Findings.csv">Download register</a><a href="/report">Engineering report</a><a href="/inventory.json">Catalogue</a><a href="/comparison.json">Build manifests</a></div>
${entries.map(r=>`<details><summary><small class="${r.Disposition.startsWith('Remediated')?'done':''}">${esc(r.ID)} / ${esc(r.Severity)}</small> ${esc(r.Component)}<span>${esc(r.Disposition)}</span></summary>
<p><b>Before</b> · ${esc(r.Impact)}</p><p><b>Now</b> · ${esc(r.Work)}</p><p><b>Remaining</b> · ${esc(r.Remaining)}</p><p>${esc(r['Responsible party'])} · ${esc(r['Required verification'])}</p></details>`).join('')}
<h2 id="owner">Required owner actions</h2><ol>
<li>Prioritize database and shared administrator retirement. Collect separate issuer decisions for signing, mail, Google, host and repository access.</li>
<li>Assign independent digest custody and a clean Windows runner. Keep hosted access, uploads and live assistants disabled.</li>
<li>Decide attribution and placement for the two pins. Obtain revision and media rights, business policies and sanitized Creator evidence for the 29 held packages.</li>
<li>Approve backup custody and recovery targets before considering hosted state. No release is authorized.</li></ol>
<div class="links"><a href="/checklist">Credential and owner checklist</a><a href="/review">Independent review assignment</a><a href="#work">Back to results</a></div>
<footer>KM04.1 · Local engineering evidence only · No KM05 activity</footer></main></html>`;
const views=new Map([['/report','KM04.1.md'],['/review','REVERIFY.md'],['/checklist','OWNER.md'],...['Findings.csv','routes.json','tests.json','profile.json','recovery.json','inventory.json','comparison.json'].map(f=>['/'+f,f])]);
createServer((req,res)=>{
 const send=(code,body='',mime='text/plain')=>{
  res.writeHead(code,{'Content-Type':mime+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'",'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
  res.end(body);
 };
 if(req.headers.host!=='127.0.0.1:8851'||req.socket.remoteAddress!=='127.0.0.1'||req.method!=='GET')return send(403);
 if(req.url==='/')return send(200,html,'text/html');
 if(req.url==='/desk.css')return send(200,css,'text/css');
 if(!views.has(req.url))return send(404);
 try{
  const mime=req.url.endsWith('.json')?'application/json':req.url.endsWith('.csv')?'text/csv':'text/plain';
  send(200,readFileSync(file+views.get(req.url)),mime);
 }catch{send(503)}
}).listen(8851,'127.0.0.1');
