export const profiles={
 agency:{title:'Kwelq Studio',greeting:'What are you building?',sources:'/services, /blog, /contact, /quote',escalation:'/contact'},
 store:{title:'N3X Scout',greeting:'Looking for a resource for your server?',sources:'/resources, /free, /tutorials',escalation:'/free'},
 docs:{title:'Guide',greeting:'Which guide or version do you need?',sources:'/products, /installation, /configuration, /compatibility, /versions, /troubleshooting',escalation:'/products'},
 support:{title:'Kwelq Help',greeting:'What can I help you resolve?',sources:'/orders, /delivery, /refunds, /products, /agency, /contact, /knowledge, /faq',escalation:'/contact'}
};
export const initial=site=>({...profiles[site],enabled:true,kill:false,limit:'100',rate:'20',perSession:'8',budget:'0',retention:'0',
 languages:'English, বাংলা, Banglish',voice:'Silent simulation',theme:'Site',length:'Standard',instructions:'Use source links and plain language.',welcome:true,
 launcher:'',suggestions:'',style:'Guide'});
export const languages={'English':'en','বাংলা':'bn','Banglish':'mix'};
export const split=x=>String(x||'').split(',').map(v=>v.trim()).filter(Boolean);
export const settingsFields={
 title:['Assistant name'],enabled:['Enable local assistant','check',true],kill:['Emergency off','check',true],
 greeting:['Welcome message'],welcome:['Show greeting once per tab','check',true],launcher:['Launcher label · optional'],avatar:['Avatar · published image','image'],
 theme:['Appearance',['Site','Light','Dark'],'Site'],languages:['Languages · comma separated'],voice:['Voice mode',['Text only','Silent simulation'],'Text only'],
 sources:['Knowledge paths · comma separated','area'],instructions:['Guidance · local style keywords only','area'],style:['Answer style',['Guide','Checklist','Summary'],'Guide'],length:['Response length',['Brief','Standard','Detailed'],'Standard'],
 suggestions:['Suggested questions · one per line','area'],escalation:['Local handoff path'],
 limit:['Daily requests per site','number','100'],rate:['Per site per minute','number','20'],perSession:['Per session per minute','number','8'],
 budget:['Monthly USD ceiling · no paid adapters','number','0'],retention:['Maximum history days · 0 for current chat only','number','0']
};
export const pathOK=p=>/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(p)&&!/^\/(?:admin|studio|api|preview|internal|hosting|payments|checkout|private|administer)(?:\/|$)/.test(p);
export function valid(d){
 const langs=split(d.languages),paths=split(d.sources);
 return langs.length>0&&langs.length<=3&&langs.every(x=>Object.hasOwn(languages,x))&&paths.length<=32&&paths.every(pathOK)&&
 (!d.escalation||pathOK(d.escalation))&&+d.retention<=30&&+d.rate<=120&&+d.perSession<=60&&+d.limit<=5000&&
 d.title.length<=44&&d.greeting.length<=180&&d.launcher.length<=32&&d.suggestions.length<=500&&d.suggestions.split('\n').length<=5&&
 [d.title,d.launcher,d.greeting,d.suggestions].every(v=>!/[<>]|https?:|javascript:|\d{8}/i.test(v));
}