/* global document,window,location,navigator,sessionStorage,fetch,AbortController,URL,matchMedia,setTimeout,clearTimeout,setInterval,clearInterval */
(()=>{
'use strict';
const site=location.pathname.split('/')[1],home='/'+site+'/',endpoint=home+'__guide';
const page=new URL(location.href),mobile=matchMedia('(max-width: 620px)'),quiet=matchMedia('(prefers-reduced-motion: reduce)');
if(document.querySelector('kq-guide'))return;
const host=document.createElement('kq-guide'),root=host.attachShadow({mode:'open'});
const el=(tag,cls='',...parts)=>{const e=document.createElement(tag);e.className=cls;for(const p of parts)if(p)e.append(p);return e};
const css=el('link');css.rel='stylesheet';css.href=endpoint+'.css';root.append(css);
const path={
 spark:'M12 2C13 9 15 11 22 12C15 13 13 15 12 22C11 15 9 13 2 12C9 11 11 9 12 2Z',
 close:'M6 6l12 12M18 6L6 18',minus:'M4 12h16',up:'M12 20V4M5 11l7-7 7 7',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
 sound:'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3ZM16 10l6 6M16 16l6-6',stop:'M6 6h12v12H6Z',
 copy:'M9 9h11v12H9ZM5 16H3V3h11v2',again:'M4 10a8 8 0 1 1 1 7M3 4v7h7',
 clear:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
 history:'M12 7v5l3 2M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5',
 arrow:'M5 12h14m-5-5 5 5-5 5',check:'M4 12l5 5 11-11',pencil:'M4 16 17 3l4 4L8 20H4ZM13 7l4 4'
};
function svg(name){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');
 s.setAttribute('viewBox',name==='mark'?'0 0 40 40':'0 0 24 24');s.setAttribute('aria-hidden','true');
 const lines=name==='mark'?['M6 21C7 8 16 5 25 6C21 9 18 13 18 18C13 18 9 20 6 24Z','M34 19C33 32 24 35 15 34C19 31 22 27 22 22C27 22 31 20 34 16Z','M28 3Q29 11 37 12Q29 13 28 21Q27 13 19 12Q27 11 28 3Z','M11 22Q12 28 18 29Q12 30 11 36Q10 30 4 29Q10 28 11 22Z']:[path[name]];
 for(const d of lines){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);s.append(p)}
 return s;
}
const word=(en,bn,mix)=>lang==='bn'?bn:lang==='mix'?mix:en;
const label=(e,t)=>{e.title=t;e.setAttribute('aria-label',t);return e};
const button=(name,title,fn,cls='icon')=>{const b=label(el('button',cls,name&&svg(name)),title);b.type='button';b.onclick=fn;return b};
function emblem(){
 const art=el('div','signet',el('div','flare',mark()));
 const space='http://www.w3.org/2000/svg',bg=document.createElementNS(space,'svg');
 bg.setAttribute('viewBox','0 0 280 68');bg.setAttribute('aria-hidden','true');
 for(let n=0;n<10;n++){
  const line=document.createElementNS(space,'path'),x=n*7;
  const d={
    agency:'M'+(242-x)+' 4l34 18v26l-34 17-35-17V22zM'+(207-x)+' 22l35 18 34-18m-34 18v25',
    docs:'M'+(140+x*1.6)+' 56l24-44m16 0 25 22-25 22',
    store:'M85 '+(66-n*2)+' Q170 '+(58-n*6)+' 225 '+(22+n*3)+'T300 '+(2+n),
    support:'M'+(173+x)+' 8h18c36 0 36 43 0 43h-8l-17 12 5-16c-27-6-25-39 2-39Z'
  }[site];
  line.setAttribute('d',d);bg.append(line);
 }
 art.append(bg);return art;
}
const key='kwelq-guide:'+site+':';
function pref(name,v){try{if(v!==undefined)sessionStorage.setItem(key+name,v);return sessionStorage.getItem(key+name)}catch{return null}}
const tab=pref('tab')||window.crypto.randomUUID();pref('tab',tab);
const identity={agency:'KWELQ',store:'N3X',docs:'KWELQ / DOCS',support:'KWELQ / HELP'}[site];
const prompts={
 agency:[['Plan a web app','ওয়েব অ্যাপ তৈরি করতে চাই','Web app banate chai'],['Explore automation','অটোমেশন চাই','Automation lagbe'],['Prepare a quote brief','কোটেশন চাই','Quote brief chai']],
 store:[['Compare free FiveM QBCore scripts','ফ্রি FiveM QBCore স্ক্রিপ্ট তুলনা করুন','Free FiveM QBCore script compare korun'],['Minecraft Java maps','Minecraft Java ম্যাপ','Minecraft Java map chai'],['RedM VORP resources','RedM VORP রিসোর্স','RedM VORP resource chai']],
 docs:[['Installation checklist','ইনস্টল করার ধাপ','Install kivabe korbo'],['Employment v1.2.0 setup','Employment v1.2.0 সেটআপ','Employment v1.2.0 setup chai'],['Backitems requirements','Backitems এর জন্য কী দরকার','Backitems ki lagbe']],
 support:[['Missing delivery','অর্ডার পাইনি','Order paini'],['Find my receipt','রসিদ খুঁজছি','Receipt kothay pabo'],['Product dependencies','রিসোর্সের সমস্যা','Resource dependency lagbe']]
};
let cfg,lang='en',muted=false,remember=false,pending=null,turns=[],voice='',timer,watch,opened=false,warm=false,checking=false;
let log,box,entry,notice,go,mic,pad,tools,ask,heading,choices,listenTimer,settings,mute;
const launch=el('div','dock'),panel=el('dialog','panel'),bubble=el('div','bubble'),start=button('mark','Open assistant',open,'start');
panel.id='conversation';panel.setAttribute('aria-label',identity+' assistant');start.setAttribute('aria-controls',panel.id);
const mark=()=>{if(!cfg.avatar)return svg('mark');const img=el('img');img.alt='';img.src=cfg.avatar;img.onerror=()=>img.replaceWith(svg('mark'));return img};
function status(message){notice.textContent=message;notice.hidden=!message}
function dismiss(){pref('seen','1');bubble.remove()}
function greeting(){
 const text=word(cfg.greeting,'কীভাবে সাহায্য করতে পারি?','Kibhabe help korte pari?');
 return text||word('How can I help?','কীভাবে সাহায্য করতে পারি?','Kibhabe help korte pari?');
}
function theme(){
 if(cfg)host.dataset.theme=site==='docs'&&cfg.theme==='Site'&&document.body.classList.contains('dark')?'Dark':cfg.theme;
}
function setup(){
 host.dataset.site=site;theme();
 start.replaceChildren(mark());label(start,cfg.launcher||'Open '+cfg.name);start.setAttribute('aria-expanded',String(opened));
 launch.replaceChildren(start);
 if(cfg.welcome&&!pref('seen')&&!opened){
  const b=button('',cfg.name,open,'greet');b.removeAttribute('aria-label');b.append(el('strong','',cfg.name),el('span','',greeting()));
  bubble.replaceChildren(b,button('close','Dismiss greeting',dismiss));launch.prepend(bubble);pref('seen','1');
 }
}
async function request(input,signal){
 const h={'X-Guide':'local','X-Guide-Tab':tab};
 if(input){h['Content-Type']='application/json';h['X-Guide-Key']=cfg.csrf}
 const response=await fetch(endpoint,{method:input?'POST':'GET',headers:h,signal,cache:'no-store',body:input?JSON.stringify(input):undefined});
 if(!response.ok)throw Error(String(response.status));
 return (await response.json()).data;
}
function erase(){turns=[];remember=false;if(entry)entry.value='';if(log)log.replaceChildren()}
function disable(){cancel();erase();close();host.remove();clearInterval(watch);cfg=null;warm=true}
async function check(){
 if(checking||document.hidden||(!cfg&&warm))return;
 checking=true;
 try{
  const next=await request();
  if(!cfg||cfg.csrf!==next.csrf||cfg.revision!==next.revision){
   if(cfg){cancel();erase()}
   cfg=next;lang=cfg.languages.includes(pref('language'))?pref('language'):cfg.languages[0];
   if(!host.isConnected){
    await new Promise(resolve=>{css.onload=resolve;css.onerror=resolve;document.body.append(host)});
    if(!css.sheet){host.remove();cfg=null;return}
   }
   setup();if(opened)draw();
  }
  if(!warm){
   warm=true;
   if(['open','voice'].includes(page.searchParams.get('assistant')))open();
  }
 }catch{if(cfg)disable()}finally{checking=false}
}
function size(){
 if(!opened)return;
 if(panel.open)panel.close();
 if(mobile.matches)panel.showModal();else panel.show();
}
function open(){
 dismiss();opened=true;launch.hidden=true;start.setAttribute('aria-expanded','true');
 draw();size();if(!mobile.matches)entry.focus({preventScroll:true});else heading.focus({preventScroll:true});
 if(page.searchParams.get('assistant')==='voice'&&cfg.voice)voiceHelp();
 check();
}
function close(){
 if(!opened)return;
 cancel();opened=false;panel.close();launch.hidden=false;start.setAttribute('aria-expanded','false');start.focus({preventScroll:true});
}
function cancel(){
 endVoice();
 if(pending){pending.abort();pending=null;request({op:'stop'}).catch(()=>{});log?.querySelector('.loading')?.remove();busy(false)}
}
function busy(value){
 go.replaceChildren(svg(value?'stop':'up'));label(go,value?word('Stop generating','থামান','Thamun'):word('Send','পাঠান','Pathan'));
 entry.readOnly=value;if(mic)mic.disabled=value;log.setAttribute('aria-busy',String(value));
}
function scroll(){log.scrollTop=log.scrollHeight}
function questions(){
 const values=cfg.suggestions.length?cfg.suggestions:prompts[site].map(x=>word(...x));
 choices.replaceChildren(...values.map(text=>{
  const b=button('',text,()=>send(text),'chip');b.append(el('span','',text),svg('arrow'));return b;
 }));
}
function draw(){
 const head=el('div','head',el('span','stamp',mark()),el('div','name',el('small','',identity),el('strong','',cfg.name)));
 heading=button('minus',word('Minimize','ছোট করুন','Minimize'),close);
 const history=button('history',word('Conversation controls','কথোপকথন','Chat history'),()=>{settings.hidden=!settings.hidden;history.setAttribute('aria-expanded',String(!settings.hidden))});
 history.setAttribute('aria-expanded','false');
 head.append(history,heading);
 const language=label(el('select'), 'Language');
 for(const name of cfg.languages){
  const opt=el('option','',({en:'English',bn:'বাংলা',mix:'Banglish'})[name]);opt.value=name;language.append(opt);
 }
 language.value=lang;
 language.onchange=()=>{cancel();lang=language.value;pref('language',lang);draw();entry.focus()};
 const badge=el('span','badge',el('i'),word('Local search · Simulated AI','লোকাল সার্চ · সিমুলেশন','Local search · Simulation'));
 tools=el('div','bar',badge,language);
 const clear=button('clear',word('Clear conversation','কথা মুছুন','Chat muchun'),async()=>{
  cancel();erase();draw();try{await request({op:'clear'});status(word('Conversation cleared','মুছে ফেলা হয়েছে','Chat clear hoyeche'))}catch{status('Cleared here. Session unavailable.')}
 },'flat');clear.append(clear.title);
 const forget=button('',word('End session','সেশন শেষ করুন','Session shesh korun'),async()=>{
  cancel();erase();try{await request({op:'forget'})}catch{/* Memory expires independently. */}disable();
 },'flat');forget.append(forget.title);
 settings=el('div','settings',clear,forget);settings.hidden=true;
 if(cfg.history){
  const save=el('input');save.type='checkbox';save.checked=remember;
  save.onchange=async()=>{remember=save.checked;if(!remember){cancel();await request({op:'clear'}).catch(()=>{});erase();draw()}};
  const load=button('history','Restore recent',async()=>{try{
   const data=await request({op:'history'});turns=data.turns;remember=true;draw();status(turns.length?'Recent chat restored':'No saved replies');
  }catch{status('Session unavailable')}},'flat');load.append(load.title);
  settings.append(el('label','',save,' Remember up to 8 replies for this session'),load);
 }else settings.append(el('small','','Only this page keeps your chat. No saved transcript.'));
 choices=el('div','choices');questions();
 const welcome=el('section','welcome',emblem(),el('h2','',greeting()),choices);
 log=el('div','thread');log.setAttribute('role','log');log.setAttribute('aria-label','Conversation');log.setAttribute('aria-live','polite');log.tabIndex=0;
 if(!turns.length)log.append(welcome);
 for(const turn of turns)paint(turn);
 pad=el('div','sim');pad.hidden=true;notice=el('div','notice');notice.setAttribute('role','status');notice.hidden=true;
 entry=el('textarea');entry.rows=1;entry.maxLength=480;entry.placeholder=word('Ask a question…','প্রশ্ন লিখুন…','Proshno likhun…');label(entry,entry.placeholder);
 entry.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!pending)send(entry.value)}};
 go=button('up',word('Send','পাঠান','Pathan'),()=>pending?cancel():send(entry.value),'send');
 mic=null;
 if(cfg.voice){
  mic=button('mic','Push to talk · silent simulation',voiceHelp);
  mic.onpointerdown=e=>{if(e.button!==0)return;mic.setPointerCapture(e.pointerId);listenTimer=setTimeout(()=>listen(),220)};
  mic.onpointerup=()=>{clearTimeout(listenTimer);if(voice==='listen')processVoice()};
  mic.onpointercancel=()=>{clearTimeout(listenTimer);endVoice()};
  mute=button(muted?'mute':'sound',muted?'Unmute simulation':'Mute simulation',()=>{muted=!muted;endVoice();mute.replaceChildren(svg(muted?'mute':'sound'));label(mute,muted?'Unmute simulation':'Mute simulation');mute.setAttribute('aria-pressed',String(muted))});
  mute.setAttribute('aria-pressed',String(muted));tools.append(mute);
 }
 const composer=el('div','compose',mic,entry,go);
 const foot=el('small','foot',word('Public information only. Leave out private details.','ব্যক্তিগত তথ্য লিখবেন না।','Private details diben na.'));
 ask=el('div','bottom',pad,notice,composer,foot);
 box=el('div','inside',head,tools,settings,log,ask);
 panel.lang=lang==='bn'?'bn':'en';panel.replaceChildren(box);if(turns.length)scroll();
}

function wave(title,message,extra){
 const bars=el('span','bars');bars.setAttribute('aria-hidden','true');
 for(let i=0;i<14;i++)bars.append(el('i'));
 const stop=button('close','Cancel simulation',endVoice);
 pad.hidden=false;
 const line=el('div','wave',bars,el('strong','',title),stop);
 pad.replaceChildren(line,el('span','transcript',message));if(extra)pad.append(extra);
}
function endVoice(){
 clearTimeout(timer);clearTimeout(listenTimer);voice='';
 if(pad){pad.replaceChildren();pad.hidden=true}
}
function sample(){return prompts[site].map(x=>word(...x))[0]}
function voiceHelp(){
 if(voice)return;
 const demo=button('',word('Try sample','নমুনা দেখুন','Sample dekhun'),()=>listen(true),'flat');demo.append(demo.title);
 wave(word('Voice demo','ভয়েস ডেমো','Voice demo'),word('Silent simulation. Hold the mic or try a sample. No recording.','নীরব ডেমো। মাইক ধরে রাখুন। রেকর্ড হয় না।','Silent demo. Mic dhore rakhun. Recording hoy na.'),demo);
}
async function listen(auto=false){
 endVoice();voice='listen';
 wave('Listening · simulation','No microphone or audio data is used.');
 try{
  if(!auto&&navigator.permissions&&(await navigator.permissions.query({name:'microphone'})).state==='denied'){
   if(voice!=='listen')return;status(word('Microphone blocked. A sample is available, or type instead.','মাইক বন্ধ। লিখে প্রশ্ন করুন।','Mic bondho. Type korun.'));
  }
 }catch{/* This simulation does not need any permission. */}
 if(voice==='listen')timer=setTimeout(processVoice,auto?1250:5000);
}
function processVoice(){
 if(voice!=='listen')return;
 clearTimeout(timer);voice='process';wave('Processing · simulation','Preparing a sample transcript…');
 timer=setTimeout(()=>{
  voice='sample';
  const insert=button('pencil',word('Use transcript','লেখা ব্যবহার করুন','Text nin'),()=>{entry.value=sample();endVoice();entry.focus()},'flat');insert.append(insert.title);
  wave('Sample transcript',sample(),insert);
 },850);
}
function speak(text){
 endVoice();
 if(muted){status('Voice simulation is muted');return}
 const list=text.split(/\s+/);let i=0;voice='speak';
 function step(){
  wave('Speaking · silent simulation',list.slice(i,i+7).join(' '));
  i+=7;timer=setTimeout(i>=list.length?endVoice:step,1400);
 }
 step();
}
function addLink(src){
 if(!src?.href)return;
 const url=new URL(src.href,location.origin);
 const local=url.origin===location.origin&&url.pathname.startsWith(home);
 if(!local&&!(url.origin==='https://github.com'&&!url.username&&!url.password&&/^\/[\w.-]+\/[\w.-]+(?:\/releases\/tag\/[\w.+-]+)?$/.test(url.pathname)))return;
 const a=el('a','source',src.title,svg('arrow'));a.href=url.href;
 if(!local){a.target='_blank';a.rel='noopener noreferrer'}return a;
}
function paint(turn){
 const {q,result}=turn;
 const response=el('div','reply',el('div','by',svg('spark'),cfg.name),el('div','text',result.text));
 if(result.code)response.append(el('small','',word('Example only','শুধু উদাহরণ','Example only')),el('pre','',result.code));
 if(result.links?.length)response.append(el('div','sources',...result.links.map(addLink)));
 const copy=button('copy',word('Copy response','কপি করুন','Copy korun'),async()=>{
  try{await navigator.clipboard.writeText(result.text+(result.code?'\n'+result.code:''));copy.replaceChildren(svg('check'));status(word('Copied','কপি হয়েছে','Copied'))}
  catch{status('Select the reply and copy manually.')}
 });
 const again=button('again',word('Regenerate response','আবার চেষ্টা','Abar cheshta'),()=>send(q,turn.draft));
 const actions=el('div','actions',copy,again,cfg.voice&&button('sound','Read aloud · silent simulation',()=>speak(result.text)));
 if(!turn.draft&&['support','agency'].includes(site)){
  const draft=button('pencil',word('Prepare draft','খসড়া তৈরি','Draft banan'),()=>{
   endVoice();const agree=button('',word('Create locally','তৈরি করুন','Toiri korun'),()=>send(q,true),'flat');agree.append(agree.title);
   wave(word('Confirm draft','সম্মতি দিন','Confirm korun'),word('Use your question in an unsent draft?','প্রশ্ন দিয়ে একটি খসড়া তৈরি করব? পাঠানো হবে না।','Proshno diye draft korbo? Send hobe na.'),agree);
  },'flat');draft.append(draft.title);actions.append(draft);
 }
 response.append(actions);const group=el('div','turn',el('div','question',q),response);log.append(group);return group;
}
async function send(value,draft=false){
 const text=value.trim();if(!text||pending)return;
 if(text.length>480||/[<>@]|(?:\+?\d[\s()-]*){8,}|(?:api[_ -]?key|password|otp|bearer|https?:)/i.test(text)){
  status(word('Please remove private details, links or markup.','ব্যক্তিগত তথ্য বা লিংক সরান।','Private details ba link bad din.'));return;
 }
 status('');endVoice();entry.value='';settings.hidden=true;
 const controller=new AbortController();pending=controller;busy(true);
 const loading=el('div','loading',svg('spark'),word('Checking published sources…','তথ্য খুঁজছি…','Source khujchi…'));
 log.append(loading);scroll();
 let language=lang;
 if(/[\u0980-\u09ff]/u.test(text)&&cfg.languages.includes('bn'))language='bn';
 else if(/\b(ami|chai|kivabe|kibhabe|lagbe|korbo|korun|paini|kothay|amar)\b/i.test(text)&&cfg.languages.includes('mix'))language='mix';
 try{
  const result=await request({op:'ask',mode:draft?'draft':'answer',text,language,consent:draft,remember},controller.signal);
  if(controller!==pending)return;
  const turn={q:text,result,draft};turns.push(turn);
  if(turns.length>15){turns.shift();log.querySelector('.turn')?.remove()}
  log.querySelector('.welcome')?.remove();const node=paint(turn);
  log.scrollTo({top:log.scrollTop+node.getBoundingClientRect().top-log.getBoundingClientRect().top-14,behavior:quiet.matches?'instant':'smooth'});
 }catch(e){
  if(controller!==pending)return;
  const message={'429':'Request limit reached. Try again later.','422':'Please ask about a public topic without sensitive details.','409':'Sources changed. Please ask again.','403':'Session expired. Please retry.'}[e.message];
  status(message||word('Search unavailable. Try again or use the website.','সেবা পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।','Search unavailable. Abar try korun.'));
  if(['403','404','409'].includes(e.message))check();
 }finally{
  loading.remove();if(controller===pending){pending=null;busy(false);if(!mobile.matches)entry.focus({preventScroll:true})}
 }
}
root.append(launch,panel);
if(site==='docs')new window.MutationObserver(theme).observe(document.body,{attributes:true,attributeFilter:['class']});
panel.oncancel=e=>{e.preventDefault();close()};
root.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();if(!pad.hidden)endVoice();else close()}
 if(e.target===entry||e.target.tagName==='SELECT')e.stopPropagation();
});
mobile.addEventListener('change',size);
window.addEventListener('pagehide',()=>{cancel();erase();close()});
window.addEventListener('pageshow',e=>{if(e.persisted)check()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();else endVoice()});
watch=setInterval(()=>{if(opened||turns.length)check()},5000);
check();
})();
