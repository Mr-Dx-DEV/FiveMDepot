import {readFileSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';
import console from 'node:console';
import assert from 'node:assert/strict';
import {templates} from '../kwelq-final/imports.mjs';
const root='.wrangler/km02h/',read=name=>JSON.parse(readFileSync(root+name+'.json','utf8'));
const menu={home:'Overview',layout:'Visual editor',content:'Content library',media:'Media library',themes:'Themes',reviews:'Feedback',seo:'Search & SEO',github:'GitHub',studio:'Catalogue studio',assistant:'AI control center',activity:'Activity',tour:'Gallery',settings:'Settings',access:'Access',recovery:'Recovery'};
const extras={store:{catalogue:'Products',classic:'Classic Motion',games:'Games & hosting',community:'Community',tebex:'Tebex'},agency:{catalogue:'Catalogue',business:'Services'},docs:{articles:'Documentation'},support:{tickets:'Tickets'}};
const admin=Object.fromEntries(Object.entries(extras).map(([site,more])=>[site,Object.entries({...menu,...more}).map(([key,label])=>[label,'/#'+site+'/'+key])]));

const {rows,summary,xml}=read('routes');
assert.equal(rows.length,127);assert.equal(summary.faults.length,0);
const routes=rows.map(({route,title,canonical},index)=>({route,title,canonical,index}));
const scans=routes.map(({index:i,route})=>{
 const id=String(i).padStart(3,'0'),r=read('scan/'+id);
 assert.equal(r.route,route);
 assert.ok(!r.errors.length&&!r.images.length&&!r.overflow.length&&!r.axe.some(a=>a[1].length));
 for(const mode of ['mobile','desktop'])assert.ok(existsSync(root+'review/'+mode+'/'+id+'.webp'));
 return r.axe.length
});
const kinds=Object.entries(read('../km02f2/inventory').counts).map(([kind,count])=>({kind,count,scope:'Baseline occurrences · representative draft checked'}));
const perf=read('performance');
const decisions=[
 ['A · Local development','Review the four local apps, admin and simulated assistants. No production authority.','Local review'],
 ['B · Protected preview','Needs a new isolated build, independent K10, separate approval and proof of full-host Access, MFA, deny rules, endpoint coverage and rollback.','Blocked'],
 ['C · Public free resources','Resolve public legacy exposure, domain and policy approval. Review current release provenance, source notices and media rights for pins. Recheck external links and attribution before launch.','Blocked'],
 ['D · Agency enquiries','Confirm legal business details, monitored destination, privacy notice, consent, retention, rate limits and separate inbound and outbound delivery evidence. No submissions leave the browser.','Drafts only'],
 ['E · Paid products','Obtain Creator catalogue and Cfx.re mapping evidence, licence and media clearance, delivery and revocation checks. Stripe remains deferred for eligible offerings. MP34B HOLD continues.','Blocked'],
 ['F · Live AI','Provider and processing approvals, privacy and retention review, budget, credentials, distributed limits and language tests required. No microphone or live generation.','Simulation only'],
 ['G · Hosting','No public service. Require operator, regions, lawful plans, capacity, costs, tax, terms, security, support, provisioning and cancellation design.','Disabled']
];
const checks=[
 ['Application regression','1,332 tests in 109 files including the legacy Worker and Node suites. Separate local identity and commerce browser suites passed. 67 focused tests plus seven integration checks.'],
 ['Route audit',routes.length+' pages including four search handlers. '+summary.links+' internal link and form occurrences. '+summary.assets+' distinct referenced asset paths. No missing internal destinations or fragment targets in the HTML crawl. External providers were not contacted.'],
 ['Search and social','123 planned canonical URLs. Four search routes with no canonical or structured data. '+Object.values(xml).flat().length+' entries across local filtered sitemaps. All managed responses use no-store and noindex. Admin and preview remain private.'],
 ['Accessibility',scans.reduce((a,b)=>a+b,0)+' automated page scans and 16 widget checks. No final axe findings in the page matrix. Keyboard, touch, mobile search, reduced motion and menu flows were sampled. This is not conformance certification.'],
 ['Administration','69 workspace destinations opened. 12 visual component types exercised. Record edits, visibility controls, theme restoration, media persistence, draft isolation and simulated database restore tested on disposable QA data. Coverage is representative.'],
 ['Security','Eight roles, revocation, CSRF, cross-workspace denial, malformed uploads and assistant safety limits tested. Public legacy administrator seed exposure remains unresolved in historical evidence. No exposed credentials were examined or tested.'],
 ['Diagnostics','Seven deferred-constraint input-gate diagnostics remain visible in the Worker log. The earlier isolated reproduction and the current count agree. Node experimental SQLite and binary-body test warnings retained.'],
 ['Provider boundaries','OpenAI and Workers AI remain unbound. Audio is simulated. No real orders, customers, keys, account access or delivery actions. No remote changes.']
];
const actions=[
 ['1 · Candidate','Review desktop, mobile, administration and source attribution. Decide whether to authorize KM03 Refresh separately.'],
 ['2 · Rights','Keep superpowers pending. Resolve devyn-backitems placement separately while preserving its approved link and upstream credit. Provide licence and media clearance where needed.'],
 ['3 · Catalogue','Use the blank CSV with one row per category and package association. Include all disabled, hidden and locked items, currency, base and final prices, availability, discounts, subscription, Cfx.re IDs, dependencies and delivery eligibility. Supply redacted lock, delivery and revocation evidence separately. No keys, customers or order data.'],
 ['4 · Security','Provide issuer retirement or rotation evidence, old administrator removal and repository exposure remediation. Require a fresh independent review before any hosted action.'],
 ['5 · Business','Confirm the legal entity, permitted address, policies, supported markets and verified routing mailbox. Prove inbound and outbound delivery separately. Keep AI spending and hosting disabled.']
];
const report={admin,routes,kinds,perf,checks,decisions,actions,...read('reconciliation')};
for(const ext of ['html','css','js'])copyFileSync('kwelq-integrate/index.'+ext,root+'review/index.'+ext);
writeFileSync(root+'review/report.json',JSON.stringify(report));
writeFileSync(root+'review/tebex.csv',templates.csv.split(/\r?\n/)[0]+'\r\n');
console.log(scans.reduce((a,b)=>a+b,0),'axe scans, protected snapshot ready');
