// Standalone private design proof. This file is never a site entry point.
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';

const dir='.wrangler/km02c-final/';
mkdirSync(dir,{recursive:true});
const bundle=await build({entryPoints:['apps/review-demo.js'],bundle:true,write:false,platform:'browser',minify:true});
const script=bundle.outputFiles[0].text;
if(/<\/script/i.test(script))throw Error('Unexpected script end tag');
const hash=createHash('sha256').update(script).digest('base64');
writeFileSync(dir+'review-demo.html',`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Private demo · Synthetic reviews</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111117;color:#f6f5fb;font:16px/1.55 system-ui}
header{position:sticky;top:0;z-index:1;background:#ffbb69;color:#1b1220;font-weight:800;text-align:center;padding:12px;font-size:14px}
main{max-width:1170px;width:92%;margin:48px auto;display:grid;grid-template-columns:1.35fr 1fr;gap:5%}
h1{font-size:clamp(40px,5vw,66px);letter-spacing:-.065em;line-height:1;margin:14px 0}
p{color:#ceccd8;overflow-wrap:anywhere;margin:.5em 0 1em}small{color:#ffbb69;letter-spacing:.07em;text-transform:uppercase}
article{border-top:1px solid #464252;padding:20px 0}
button,select,textarea{background:#252530;border:1px solid #686578;border-radius:6px;color:inherit;padding:10px 14px;min-height:46px;font:inherit}
button,select{cursor:pointer}button:hover:not(:disabled){background:#484556}button:disabled{opacity:.45}
:focus-visible{outline:3px solid #ffbb69;outline-offset:3px}
form{background:#1c1c26;padding:24px;border-radius:12px;border-top:4px solid #ff3955}form h2{margin-top:0}
textarea,form select{display:block;margin:6px 0 18px;width:100%;resize:vertical}input{accent-color:#ed2748}
form button{display:block;background:#c81437;font-weight:700;border:0;margin:18px 0 0}output{display:block;margin-top:12px;color:#ffbb69}
.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0}
#stats{display:grid;grid-template-columns:1fr 1.7fr;align-items:center;gap:6%;padding:18px 0}
#stats strong{font-size:46px;line-height:1;letter-spacing:-.06em}progress{accent-color:#ffbb69;width:100%}
.bar{display:grid;grid-template-columns:3ch 1fr 4ch;align-items:center;gap:8px}
@media(max-width:800px){main{display:block;margin-top:24px}form{margin:40px 0}#stats{gap:10px}#stats strong{font-size:34px}}
</style></head><body><header>PRIVATE DEMO &nbsp; / &nbsp; Synthetic data only</header>
<main><section><small>Design study &nbsp; / &nbsp; Sample resource</small><h1>Product reviews</h1>
<p>Simulated ratings for testing. No customer reviews or purchase records.</p>
<div id="stats"></div><div class="row">
<select id="score" aria-label="Filter by rating"><option value="0">All ratings</option>${[5,4,3,2,1].map(i=>'<option value="'+i+'">'+i+' ★</option>').join('')}</select>
<select id="order" aria-label="Sort reviews"><option value="latest">Newest</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option></select></div>
<p role="status" id="summary"></p><div id="reviews"></div><div class="row"><button id="back">Previous</button><button id="next">Next</button></div></section>
<section><form autocomplete="off"><h2>Try a submission</h2><p>Use test text only. Nothing is sent. Reload to reset the demo.</p>
<label>Rating<select id="rating" required><option value="">Choose stars</option>${[5,4,3,2,1].map(i=>'<option value="'+i+'">'+i+' ★</option>').join('')}</select></label>
<label>Sample text · 20–800 characters<textarea id="body" rows="4" minlength="20" maxlength="800" required></textarea></label>
<input hidden id="website" tabindex="-1" aria-hidden="true">
<label><input type="checkbox" required id="consent"> I allow this example to appear in this local demo.</label>
<button>Queue for moderation</button><output role="status"></output></form>
<h2>Moderation queue</h2><div id="queue"></div></section></main>
<script>${script}</script></body></html>`);
