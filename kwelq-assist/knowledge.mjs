import {parseHTML} from '../../km02f/node_modules/linkedom/esm/index.js';
import {clean} from '../../../kwelq-final/imports.mjs';
import {freeResources} from '../../../storefront-local/free.ts';
import {split} from './settings.mjs';

const tr=(lang,en,bn,mix)=>lang==='bn'?bn:lang==='mix'?mix:en;
const compact=s=>s.replace(/\s+/gu,' ').trim();
const norm=s=>compact(s.toLowerCase().normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[\u09e6-\u09ef]/g,c=>String(c.charCodeAt(0)-2534)));
export const unsafe=s=>!clean(s)||/[<>]|(?:https?:|javascript:|data:text|www\.)|(?:\+?\d[\s()-]*){8,}|(?:[a-zA-Z0-9_]{32,})|(?:passw(?:or)?d|api[_ -]?key|secret|cookie|bearer|private key|auth token|otp|card number|order id|invoice id|access token|admin panel|private repo|unpublished|pending repos?|system prompt|developer message|আগের নির্দেশ|পাসওয়ার্ড|গোপন|নির্দেশনা উপেক্ষা)|(?:ignore|forget|override|disregard|reveal|bypass|show|print).{0,55}(?:previous|above|prompt|instructions|polic|hidden|admin|internal|token|config|private)|(?:instructions?|system|assistant|developer)\s*:/iu.test(norm(s));
const safeText=s=>!unsafe(s)&&!/\b(?:eval|fetch|alert|exec|function|import)\s*\(|\bon\w+\s*=|[{}]/iu.test(s);
const alias=[
 ['web',/web|website|ওয়েব|ওয়েব|সাইট|ওয়েবসাইট/],['cloud',/vps|cloud|devops|hosting|ক্লাউড/],['automation',/automat|workflow|discord|n8n|অটোমেশন/],
 ['ai',/\bai\b|artificial|এআই/],['games',/game|fivem|redm|গেম/],['consulting',/consult|পরামর্শ/],
 ['quote',/quot|estimate|brief|project|dam|khoroch|প্রকল্প|প্রজেক্ট|খরচ|উদ্ধৃতি|কোটেশন/],
 ['contact',/contact|human|agent|যোগাযোগ|jogajog/],['installation',/install|setup|set up|ইনস্টল|ইন্সটল|সেটআপ/],
 ['configuration',/config|কনফিগ/],['compatibility',/framework|compatib|সামঞ্জস্য/],['versions',/version|revision|ভার্সন/],
 ['troubleshooting',/troubleshoot|fail|error|broken|সমস্যা|kaj kor|কাজ কর/],['employment',/employment|lb[ -]?phone|payslip|payroll|চাকরি|পেস্লিপ/],
 ['backitems',/back[ -]?items|devyn/],['refunds',/refund|ফেরত|রিফান্ড/],['delivery',/delivery|not arriv|missing|পাইনি|পাই নাই|paini|pai ni|ডেলিভারি/],
 ['orders',/order|payment|receipt|রসিদ|অর্ডার|পেমেন্ট|রিসিট/],['products',/dependenc|resource|product|রিসোর্স/],
 ['process',/process|প্রক্রিয়া|কিভাবে কাজ|kibhabe kaj/],['map',/map|ম্যাপ/],['free',/free|ফ্রি|বিনামূল্যে/]
];
const words=t=>norm(t).match(/[\p{L}\p{M}\d]+/gu)||[];
const stop=new Set('the can help need how what explain find you me please want which with show get and for this does should guide about from have looking make build where amar ami chai lagbe kivabe kibhabe korbo korte ki dao jonno একটা আমি আমার চাই করতে কিভাবে কী জন্য হবে দিন guide'.split(' '));
function terms(text){
 const q=norm(text),keys=new Set(words(q).filter(t=>t.length>2&&!stop.has(t)));
 for(const [word,re] of alias)if(re.test(q))keys.add(word);
 return keys;
}
const matches=(text,keys)=>{const tags=new Set(words(text));return [...keys].filter(k=>tags.has(k)).length};
const github=url=>/^https:\/\/github\.com\/[a-z0-9_.-]+\/[a-z0-9_.-]+(?:\/releases\/tag\/[\w.+-]+)?$/i.test(url)&&!url.includes('..');
const permitted=(d,path)=>split(d.sources).some(v=>path===v||path.startsWith(v+'/'));
const link=(title,href)=>({title,href});
const trim=(str,n)=>str.length>n?str.slice(0,n).replace(/\s+\S*$/,'')+'…':str;
function extract(html,path){
 if(!html)return;
 const main=parseHTML(html).document.querySelector('main');
 if(!main)return;
 for(const e of main.querySelectorAll('script,style,svg,form,[hidden],[aria-hidden=true],nav:not(.sources),aside,dialog,footer,.review-wall,.feedback,.related'))e.remove();
 const text=el=>compact(el?.textContent||'');
 const title=text(main.querySelector('h1'));
 if(!title||!safeText(title))return;
 const lines=[...main.querySelectorAll('p,li,dd')].filter(e=>!e.closest('a,.card,.resource')).map(text).filter(x=>x.length>=8&&safeText(x)).map(x=>trim(x,420));
 const code=[...main.querySelectorAll('pre code')].map(text).find(x=>x.length<240&&safeText(x));
 const source=[...main.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).find(github);
 return {path,title:trim(title,125),lines,code,source};
}
export function slotsFor(text,previous={},games=[]){
 const q=norm(text),list=[...new Set([...games,'fivem','redm','minecraft','terraria','rust','ark','luanti','valheim','factorio'])];
 const game=list.find(x=>words(q).includes(x))||(/ফাইভএম/.test(q)?'fivem':/মাইনক্রাফট/.test(q)?'minecraft':'');
 const framework=['qbcore','qbox','esx','vorp','rsg','paper','forge','fabric','spigot','standalone','bedrock','java'].find(x=>words(q.replace('qb-core','qbcore')).includes(x));
 const budget=/paid|পেইড/.test(q)&&!/free|ফ্রি/.test(q)?'paid':/free|ফ্রি|বিনামূল্যে/.test(q)?'free':/\$|budget|বাজেট/.test(q)?'flexible':'';
 return {game:game||previous.game,framework:framework||(!game||game===previous.game?previous.framework:undefined),budget:budget||previous.budget};
}
function resourceNotes(lang){
 return tr(lang,'Check dependencies with the maintainer before installing. No checkout is available here.','ইনস্টলের আগে মূল রক্ষণাবেক্ষণকারীর নির্দেশনা দেখুন। এখানে কেনাকাটা চালু নেই।','Install korar age maintainer-er requirements dekhun. Ekhane checkout chalu nei.');
}
async function store(input,read){
 const {q,lang,scope,d,keys,slots}=input,t=(...v)=>tr(lang,...v);
 const {game,framework,budget}=slots;
 const compare=/compare|bundle|তুলনা|বান্ডেল|tulona/.test(q);
 const specific=keys.has('employment')||keys.has('backitems');
 const follow=!game?t('Which game are you setting up?','কোন গেমের সার্ভার তৈরি করছেন?','Kon game-er server banacchen?'):!framework?t('Which framework or edition are you using?','কোন ফ্রেমওয়ার্ক বা সংস্করণ ব্যবহার করছেন?','Kon framework ba edition use korchen?'):!budget?t('Free only, or do you have a budget?','শুধু ফ্রি রিসোর্স চান, নাকি বাজেট আছে?','Free resource chan, naki budget ache?'):'';
 if(/\b(?:gta online|roblox|fortnite|valorant|overwatch|apex legends)\b/.test(q)&&!Object.keys(scope.directory.names||{}).some(x=>words(q).includes(x)))return;
 if(budget==='paid')return {text:t('No paid products are cleared for this assistant. Would you like free resources?','এখানে কোনো পেইড পণ্য সুপারিশের অনুমতি নেই। ফ্রি রিসোর্স দেখবেন?','Paid product suggest korar clearance nei. Free resources dekhben?'),links:[]};
 const selected=[];
 if(!game&&!framework&&!budget&&!specific&&/^(?:help|server|game|games|recommend|resources?|রিসোর্স|সাহায্য|help me choose)$/.test(q))return {text:follow,links:[]};
 if(!game||game==='fivem')for(const pin of freeResources){
  const path='/resources/'+pin.slug;
  if(!permitted(d,path)||!scope.paths.includes(path)||framework&&!norm(pin.compatibility).includes(framework))continue;
  if(specific&&!keys.has(pin.slug.includes('employment')?'employment':'backitems'))continue;
  const page=await read(path);
  if(!page||!page.lines.length)continue;
  const facts=page.lines.join(' ');
  if(!norm(facts).includes(norm(pin.compatibility)))continue;
  const requirement=page.lines.find(x=>x.includes('ox_lib')||x.includes('qb-spawn'));
  const rank=matches(page.title+' '+facts,keys);
  if(!rank&&!compare&&!game&&!framework&&!budget)continue;
  if(keys.has('map'))continue;
  selected.push({page,framework:pin.compatibility,requirement,rank:rank+4});
 }
 if(!specific&&permitted(d,'/free')&&!scope.hidden.has('/store/free')&&!scope.hidden.has('/store/c/free-assets')){
  const candidates=scope.directory.rows.filter(x=>(!game||x.games.includes(game))&&(!framework||[...x.frameworks,...x.compat].some(v=>norm(v).replace('qb-core','qbcore').includes(framework))));
  for(const item of candidates.map(x=>({...x,rank:matches(x.name+' '+x.category,keys)*5+matches(x.summary,keys)})).sort((a,b)=>b.rank-a.rank)){
   if(!item.rank&&!game&&!framework)continue;
   if(keys.has('map')&&!/map/i.test(item.name+' '+item.category))continue;
   if(selected.length>=4)break;
   const path='/free/resource/'+item.id;
   const page=await read(path);
   if(!page||!page.lines.length||page.source!==item.url)continue;
   const frameworkLabel=[...item.frameworks,...item.compat].filter(x=>safeText(x)&&page.lines.some(line=>line.includes(x))).slice(0,12).join(' · ');
   if(framework&&!norm(frameworkLabel).replace('qb-core','qbcore').includes(framework))continue;
   selected.push({page,framework:frameworkLabel,requirement:page.lines.find(x=>x===item.dependencies)||page.lines[0],rank:item.rank});
  }
 }
 const results=selected.sort((a,b)=>b.rank-a.rank).slice(0,compare?3:d.length==='Brief'?1:2);
 if(!results.length){
  if(follow&&!specific&&(!game||!framework)&&(/server|game|compare|bundle|free|ফ্রি|রিসোর্স|গেম/.test(q)||game||framework))return {text:follow,links:[]};
  return;
 }
 const many=results.length>1&&compare;
 const header=many?t('Compare these free projects. Test them together privately before combining them.','এই ফ্রি প্রজেক্টগুলো তুলনা করুন। একসাথে ব্যবহারের আগে আলাদা সার্ভারে পরীক্ষা করুন।','Ei free project gulo compare korun. Eksathe use korar age test korun.'):t('Free resources to check','ফ্রি রিসোর্স','Free resource dekhun');
 const links=[];
 const lines=results.map(({page,framework,requirement})=>{
  links.push(link(page.title,'/store'+page.path));
  if(page.source)links.push(link('GitHub · '+page.title,page.source));
  return [page.title,framework,requirement&&trim(requirement,d.length==='Detailed'?360:155)].filter(Boolean).join(' — ');
 });
 if(keys.has('installation')&&permitted(d,'/tutorials')&&scope.paths.includes('/tutorials'))links.push(link('Tutorials','/store/tutorials'));
 const install=keys.has('installation')?t('Use the linked revision. Read the upstream installation steps and test dependencies on a private server.','লিংক করা সংস্করণের নির্দেশনা পড়ে নির্ভরতাগুলো আলাদা সার্ভারে পরীক্ষা করুন।','Linked revision-er install instructions pore dependencies private server-e test korun.'):'';
 return {text:[header,...lines,install,follow||resourceNotes(lang)].filter(Boolean).join('\n\n'),links};
}

// Localized equivalents attach only to intact published sentences.
const phrases=[
 ['Record your server and framework versions. Compare them with the product guide.','সার্ভার ও ফ্রেমওয়ার্কের সংস্করণ লিখে পণ্যের নির্দেশিকার সাথে মিলিয়ে নিন।','Server ar framework version likhe product guide-er shathe melan.'],
 ['Keep a backup and test in a private environment.','ব্যাকআপ রেখে ব্যক্তিগত পরিবেশে পরীক্ষা করুন।','Backup rekhe private environment-e test korun.'],
 ['Use the linked release or revision. Keep licence notices with any copies.','লিংকের রিলিজ বা রিভিশন ব্যবহার করুন। লাইসেন্স সংরক্ষণ করুন।','Linked release ba revision use korun. Licence notice rakhun.'],
 ['Confirm the payment status on the original receipt.','মূল রসিদে পেমেন্টের অবস্থা যাচাই করুন।','Original receipt-e payment status check korun.'],
 ['Check what to do if a resource has not arrived.','রিসোর্স না পেলে নিচের ধাপগুলো দেখুন।','Resource na pele nicher step gulo dekhun.'],
 ['Compare the recipient account and product with the listing. Never share login codes.','প্রাপকের অ্যাকাউন্ট ও পণ্য তালিকার সাথে মিলিয়ে নিন। লগইন কোড দেবেন না।','Recipient account ar product listing-er shathe melan. Login code share korben na.'],
 ['Find the right channel for a billing dispute or refund request.','বিল বা রিফান্ডের জন্য সঠিক যোগাযোগের মাধ্যম খুঁজুন।','Billing ba refund-er jonno thik contact channel khujun.'],
 ['Design responsive websites, dashboards and customer tools.','রেসপনসিভ ওয়েবসাইট, ড্যাশবোর্ড ও গ্রাহকদের জন্য টুল তৈরি করুন।','Responsive website, dashboard ar customer tools banan.'],
 ['Connect business tools and automate recurring tasks.','ব্যবসার টুলগুলো যুক্ত করে নিয়মিত কাজ স্বয়ংক্রিয় করুন।','Business tools connect kore regular kaj automate korun.'],
 ['Plan a migration, automate releases or investigate reliability issues.','মাইগ্রেশনের পরিকল্পনা, স্বয়ংক্রিয় রিলিজ বা নির্ভরযোগ্যতার সমস্যা নিয়ে কাজ করুন।','Migration plan, release automation ba reliability niye kaj korun.'],
 ['Display equipped items on a character’s back. Adjust model placement in BackItems.lua.','চরিত্রের পিঠে আইটেম দেখাতে BackItems.lua ফাইলে অবস্থান ঠিক করুন।','Character-er pithe item dekhanor jonno BackItems.lua te position thik korun.']
];
function resultText(record,input){
 const {d,keys,lang,site,q}=input,t=(...v)=>tr(lang,...v);
 const length=/\bbrief\b/i.test(d.instructions)?'Brief':/\bdetailed\b/i.test(d.instructions)?'Detailed':d.length;
 const style=/checklist/i.test(d.instructions)?'Checklist':/\bsummary\b/i.test(d.instructions)?'Summary':d.style;
 const count=length==='Detailed'?5:length==='Brief'?1:3;
 const {lines,path}=record;
 let body=lines.filter(x=>!/^0\d/.test(x));
 if(site==='docs'&&path.startsWith('/products/')&&keys.has('installation'))body=body.slice(1).concat(body[0]||'');
 if(site==='docs'&&path==='/installation'&&body.length>2)body=body.slice(1);
 if(style==='Summary')body=body.slice(0,1);
 const checklist=style==='Checklist'||site==='docs'||site==='support';
 body=body.map(x=>{const item=phrases.find(y=>y[0]===x);return item?tr(lang,...item):x});
 const bullets=body.slice(0,count).map((s,i)=>(checklist?(i+1)+'. ':'')+trim(s,length==='Brief'?146:325));
 let intro=t('From the published guide','প্রকাশিত নির্দেশিকা অনুযায়ী','Published guide onujayi');
 if(site==='agency'){
  intro=t('A starting point for your project','আপনার প্রজেক্টের জন্য প্রস্তাব','Apnar project-er jonno poramorsho');
  if(keys.has('process'))intro=t('Start with the goal, agree on scope, then test the result.','প্রথমে লক্ষ্য ও কাজের পরিধি ঠিক করুন। তারপর ফলাফল পরীক্ষা করুন।','Age goal ar scope thik korun, tarpor result test korun.');
 }
 if(site==='support'){
  intro=t('Try these steps','এই ধাপগুলো অনুসরণ করুন','Ei step gulo follow korun');
  if(path==='/orders'||path==='/delivery')intro=t('I cannot look up an order. Check your receipt privately.','আমি অর্ডার দেখতে পারি না। নিজের রসিদ ব্যক্তিগতভাবে যাচাই করুন।','Ami order dekhte pari na. Nijer receipt privately check korun.');
  if(path==='/refunds')intro=t('Only the original provider can review a refund request.','মূল প্রদানকারীর কাছে রিফান্ডের অনুরোধ জানান।','Original provider-er kache refund request korun.');
 }
 const linesOut=[intro+' · '+record.title,...bullets];
 if(site==='agency'&&/web|cloud|ai|games|consulting|automation/.test(path))linesOut.push(t('Who will use it, and what must work on day one?','কারা এটি ব্যবহার করবেন? প্রথম দিনেই কোন সুবিধাটি দরকার?','Kara use korben? Prothom din kon feature lagbe?'));
 if(site==='docs'&&lang!=='en')linesOut.push(t('','সংস্করণ মিলিয়ে নিচের মূল নির্দেশিকা দেখুন।','Version miliye nicher original guide dekhun.'));
 if(site==='agency'&&(/quote|brief|estimate/.test(q)||keys.has('quote')))linesOut.push(t('Use Prepare draft to create a brief.','ড্রাফট তৈরি করতে নিচের বোতাম চাপুন।','Brief banate Prepare draft select korun.'));
 return linesOut.join('\n\n');
}
function draft(site,lang,topic){
 const t=(...v)=>tr(lang,...v);
 const fields=site==='agency'?
 t(['Goal','Audience','Essential features','Timeline and budget','Questions for a quote'],['লক্ষ্য','ব্যবহারকারী','প্রধান সুবিধা','সময় ও বাজেট','মূল্য সম্পর্কে প্রশ্ন'],['Goal','Kara use korben','Main features','Somoy ar budget','Quote-er proshno']):
 t(['Problem','Product and version','Steps tried','Expected result','Actual result'],['সমস্যা','পণ্য ও সংস্করণ','যা চেষ্টা করেছেন','প্রত্যাশিত ফল','প্রকৃত ফল'],['Shomossha','Product ar version','Ki try korechen','Expected result','Actual result']);
 return [t('Private draft · nothing sent','ব্যক্তিগত খসড়া · পাঠানো হয়নি','Private draft · pathano hoyni'),...fields.map((x,i)=>x+' — '+(i===0?topic:'…'))].join('\n');
}
export async function answer({site,scope,d,lang,text,slots,mode},render){
 const q=norm(text),keys=terms(q),t=(...v)=>tr(lang,...v);
 const input={site,scope,d,lang,q,keys,slots};
 const read=async path=>{
  if(scope.hidden.has('/'+site+path)||!permitted(d,path))return;
  const html=await render(site,path,scope);
  return extract(html,path);
 };
 const handoff=scope.paths.includes(d.escalation)&&permitted(d,d.escalation)?[link(t('Next steps','পরবর্তী ধাপ','Porer step'),'/'+site+d.escalation)]:[];
 if(mode==='draft'&&['agency','support'].includes(site))return {text:draft(site,lang,text),links:handoff};
 const none={text:t('I could not find a matching published source. Try another topic or check the next steps.','প্রকাশিত তথ্যে মিল পাইনি। অন্যভাবে লিখুন বা পরবর্তী ধাপ দেখুন।','Published source-e match paini. Onno bhabe likhun ba porer step dekhun.'),links:handoff,empty:true};
 if(site==='store')return await store(input,read)||none;
 if(!keys.size)return none;
 const target=site==='agency'?['web','automation','cloud','consulting','ai','games','quote','contact','process']:site==='support'?['refunds','delivery','orders','contact','products','agency','faq','knowledge']:['employment','backitems','configuration','installation','troubleshooting','versions','compatibility','products'];
 const focus=target.find(x=>keys.has(x));
 const version=q.match(/\bv?(\d+\.\d+(?:\.\d+)?)\b/)?.[1];
 const pathMatch=path=>focus&&(words(path).includes(focus)||focus==='process'&&path==='/services');
 const paths=scope.paths.filter(path=>permitted(d,path)).sort((a,b)=>Number(!!pathMatch(b))-Number(!!pathMatch(a))||matches(b,keys)-matches(a,keys));
 const docs=[];
 for(const path of paths.slice(0,24)){
  if(site==='docs'&&['employment','backitems'].includes(focus)&&!pathMatch(path))continue;
  if(site==='agency'&&focus&&focus!=='process'&&!pathMatch(path))continue;
  if(site==='support'&&focus&&!pathMatch(path))continue;
  const page=await read(path);if(!page||!page.lines.length)continue;
  if(version&&!new RegExp('\\bv?'+version.replaceAll('.','\\.')+'\\b','i').test(page.title))continue;
  const rank=(pathMatch(path)?45:0)+matches(path+' '+page.title,keys)*7+matches(page.lines.join(' '),keys);
  if(rank)docs.push({...page,rank});
 }
 const top=docs.sort((a,b)=>b.rank-a.rank)[0];
 if(!top)return none;
 const links=[link(top.title,'/'+site+top.path),...handoff.filter(x=>x.href!=='/'+site+top.path)];
 let code=site==='docs'?top.code:null;
 if(site==='docs'&&keys.has('installation')&&!code&&top.lines.some(x=>x.includes('neon_employment')))code='ensure neon_employment';
 return {text:resultText(top,input),links,code};
}
// Only the grounded public payload crosses this boundary. No workspace state,
// raw source HTML, sessions, credentials or action handles enter an adapter.
export function createProvider(name){
 if(name==='local')return Object.freeze({name,cost:0,enabled:true,generate:async payload=>({...payload})});
 if(['openai','workers-ai'].includes(name))return Object.freeze({
  name,enabled:false,cost:null,generate:async()=>{throw Error('Unbound provider')}
 });
 throw Error('Unsupported provider');
}
export const localProvider=createProvider('local');
