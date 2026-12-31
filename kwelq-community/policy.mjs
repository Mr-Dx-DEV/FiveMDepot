import {validRepo} from './io.mjs';
import {notes} from './notes.mjs';
export const kinds=['Playable assets','Developer tools','Server tools'];
const licences=new Set('MIT Apache-2.0 GPL-2.0 GPL-3.0 LGPL-2.1 LGPL-3.0 AGPL-3.0 BSD-2-Clause BSD-3-Clause ISC MPL-2.0 Unlicense CC0-1.0 Zlib'.split(' '));
const unique=a=>[...new Set(a)];
const safeTag=s=>typeof s==='string'&&/^[a-zA-Z0-9_+-][a-zA-Z0-9_.+-]{0,63}$/.test(s);
export function destination(r){
 if(!validRepo(r.name))throw Error('Invalid GitHub name');
 const base='https://github.com/'+r.name;
 if(r.tag&&!safeTag(r.tag))throw Error('Invalid release');
 return r.tag?base+'/releases/tag/'+r.tag:base;
}
export const compare=(a,b)=> (b.stars??-1)-(a.stars??-1)||b.updated.localeCompare(a.updated)||a.name.localeCompare(b.name);
const reviewedTerms={'336524782':['paid','fbee1e146b82b760511fbb7b99095dc979095134'],'33965866':['unsupported','b6ded540d44d97d9a7cd1001e4766c3b20cf613a'],'153522614':['deprecated','185b48db30d86239753a312d41f9e470b3e7c705'],'476074439':['deprecated','a33597529af49c74b1f3769d200cc631246093fc']};
const risk=/cheat|cheating|crack(ed)?\b|leaked|hacked|hack client|hacked client|bypass|piracy|stolen|keylogger|malware|exploit|griefing|trainer\b|ransomware|dupe\b|stash.hunter|liquidbounce|meteor-client/i;
const includes=(value,term)=>value.toLowerCase().includes(term.toLowerCase());
function related(row,game,profile){
 const signals=row.signals||[],topics=row.topics||[];
 if(game==='rust')return signals.some(s=>['RustDedicated','Facepunch','uMod','Oxide','SteamCMD'].includes(s))&&signals.includes('Rust');
 if(game==='ark')return signals.includes('ARK')&&signals.some(s=>s.startsWith('Survival '));
 const words=game==='luanti'?['luanti','minetest']:[profile.name];
 return words.some(word=>signals.some(s=>s.toLowerCase()===word.toLowerCase())||topics.includes(word.toLowerCase()));
}
function assessment(r,profiles,decision,blocked){
 const curated=notes[r.id];
 const signals=r.signals||[],context=[r.name,r.description,...r.topics||[]].join(' ');
 const candidate=unique(r.matches.map(m=>m.game));
 const editorial=curated?.games;
 const matches=profiles.filter(p=>candidate.includes(p.game)&&related(r,p.game,p));
 const games=editorial||matches.map(p=>p.game);
 const reason=(state,why)=>({state,why,allowed:false,games:candidate});
 if(r.blocked||blocked.has(r.name.toLowerCase())||blocked.has(r.upstream?.toLowerCase()))return reason('duplicate','Reserved by owner selection or its upstream');
 if(r.missing||!r.canonical)return reason('pending','Public identity or availability needs recheck');
 if(r.fork||r.canonical!==r.id)return reason('duplicate','Fork · canonical upstream '+r.upstream);
 if(!validRepo(r.name)||!validRepo(r.upstream)||r.name!==r.upstream||r.seed&&r.name.toLowerCase()!==r.seed.toLowerCase())return reason('pending','Confirm name change and continuity');
 if(r.archived||r.disabled)return reason('rejected',r.archived?'Archived upstream':'Disabled upstream');
 if(risk.test(context.replace(/anti[- ]?cheat/gi,''))||signals.some(x=>['piracy','leaked','crack'].includes(x)))return reason('rejected','Restricted or suspicious terms');
 if(/mirror of|\bfork of|\blauncher\b|anti[- ]?cheat/i.test(context)||signals.some(x=>['bypass','cheat'].includes(x)))return reason('pending','Review distribution, safety and original provenance');
 if(['38936307','1486410064','615786433','437948617','810363572'].includes(r.id))return reason('rejected','Outside project scope or unrelated tooling');
 if(decision.status==='rejected')return reason('rejected','Owner exclusion');
 if(!licences.has(r.license))return reason('pending','Clarify licence and free access');
 if(!r.readme||!r.head||!r.updated||!Number.isFinite(Date.parse(r.updated)))return reason('pending','README, revision or activity unconfirmed');
 if(!games.length)return reason('pending','Insufficient evidence of game or edition');
 if(Date.parse(r.checked)-Date.parse(r.updated)>730*86400000)return reason('pending','No push in two years · check compatibility');
 const [cleared,sha]=reviewedTerms[r.id]||[];
 if(signals.some(x=>!(x===cleared&&sha===r.readme)&&['deprecated','unmaintained','discontinued','no longer maintained','purchase','paid','commercial','premium','unsupported','reverse engineering','exploit','hack'].includes(x)))return reason('pending','Review maintenance, access terms or safety');
 if(r.sourceChanged)return reason('pending','Original maintainer or licence has changed');
 if(r.tag&&!safeTag(r.tag))return reason('pending','Release URL needs review');
 const probableServer=signals.includes('server')&&signals.includes('Docker');
 const plugin=signals.includes('plugin')&&signals.includes('install');
 const mod=signals.includes('mod')&&signals.includes('install');
 const stack=signals.filter(s=>['QBCore','ESX','Qbox','VORP','RSG','Bukkit','Spigot','Paper','Fabric','Forge','NeoForge','BepInEx','tModLoader','Oxide','uMod','Docker'].includes(s));
 const edition=signals.filter(s=>['Java','Bedrock','Survival Evolved','Survival Ascended','Linux','Windows','macOS'].includes(s));
 // Require the game in the README and corroborating structured topics.
 const tags=r.topics||[];
 const has=word=>signals.includes(word);
 const topic=word=>tags.includes(word);
 const activity=(r.stars||0)>=20&&matches.length===1;
 let inferred;
 if(activity&&games.includes('luanti')&&has('Minetest')&&has('mod')&&has('install')&&has('license')&&(topic('minetest-mod')||topic('luanti-mod'))){
  inferred={category:'Mods',kind:0,compat:['Luanti'],stack:[],summary:'Extend a Luanti world with '+r.name.split('/')[1]+'. Check the mod’s installation notes before enabling it on an existing map.'};
 }
 if(activity&&games.includes('minecraft')&&has('Minecraft')&&has('Fabric')&&has('mod')&&has('license')&&topic('minecraft-mod')&&topic('java')){
  inferred={category:topic('world-generation')?'World generation':'Java mods',kind:0,compat:['Java Edition'],stack:['Fabric'],summary:topic('world-generation')?'Explore customizable terrain generation for a Java world.':topic('skyblock')?'Experiment with resource progression in a skyblock world.':'Explore a community mod for Minecraft Java Edition. Check loader versions before installing.'};
 }
 if(activity&&games.includes('valheim')&&has('Valheim')&&has('SteamCMD')&&has('Docker')&&has('dedicated')&&topic('valheim')&&topic('docker')){
  inferred={category:'Server deployment',kind:2,compat:['Valheim'],stack:['Docker'],summary:'Manage a containerized Valheim dedicated server. Check SteamCMD and persistent storage requirements.'};
 }
 const category=curated?.category||inferred?.category||(probableServer?'Server deployment':plugin?'Plugins':mod?'Mods':r.matches[0].category);
 const kind=curated?.kind??inferred?.kind??(probableServer?2:plugin||mod?0:1);
 const categoryText=['gameplay projects','development tools','server tools'][kind];
 const strong=matches.length===1&&(r.stars||0)>=20&&(probableServer||plugin||mod)&&stack.length&&signals.some(x=>['free','open source','license'].includes(x))&&
  (r.topics||[]).some(topic=>includes(topic,matches[0].game))&&(!games.includes('minecraft')||/minecraft-(java|bedrock)|java.edition|bedrock.edition/i.test(context));
 const summary=decision.summary||curated?.summary||inferred?.summary||'Explore '+category.toLowerCase()+' in '+r.name.split('/')[0]+'’s '+categoryText+'. Check the project guide for installation and build requirements.';
 const version=curated?.version||r.tag||'Source revision';
 const info={games,category,kind:kinds[kind],summary,version,
  frameworks:curated?.stack||inferred?.stack||stack,compat:curated?.compat||inferred?.compat||edition,
  dependencies:curated?.requires||'Check the upstream requirements for the selected revision.',
  featured:!!decision.featured,pin:decision.pin||'',allowed:true,url:destination(r)};
 if(decision.pin&&(r.head!==decision.pin||(decision.pinnedTag??'')!==(r.tag||'')))return {...info,allowed:false,state:'pending',why:'Pinned revision differs · review update'};
 if(decision.status==='hidden')return {...info,state:'hidden',why:'Hidden by owner'};
 if(decision.status==='approved'&&decision.head!==r.head)return {...info,state:'pending',why:'Revision changed since approval'};
 if(!curated&&!inferred&&!strong&&decision.status!=='approved')return {...info,state:'pending',why:'Confirm scope, dependencies and suitability'};
 return {...info,state:'eligible',why:decision.status==='approved'?'Owner reviewed':curated?'Editorial mapping':'Rule match'};
}
export function inventory(snapshot,config){
 const blocked=new Set(snapshot.blocked.map(n=>n.toLowerCase()));
 return Object.values(snapshot.items).map(r=>{
  const decision=config.decisions[r.id]||{};
  const view=assessment(r,config.profiles,decision,blocked);
  const enabled=view.games.filter(g=>config.profiles.some(p=>p.game===g&&p.enabled));
  const active=view.state==='eligible'&&enabled.length>0;
  const stars=Number.isSafeInteger(r.stars)&&r.stars>=0?r.stars:null;
  return {...r,...view,stars,decision,enabled,active};
 });
}
export function visible(items){
 return items.filter(x=>x.active).map(x=>({
  id:x.id,name:x.name,games:x.enabled,category:x.category,kind:x.kind,summary:x.summary,version:x.version,
  frameworks:x.frameworks,compat:x.compat,dependencies:x.dependencies,featured:x.featured,stars:x.stars,
  updated:x.updated,checked:x.checked,license:x.license,head:x.head,tag:x.tag,url:destination(x)
 })).sort(compare);
}
export function diff(a,b){
 const add=[],changed=[],missing=[],counts=[];
 for(const [id,r] of Object.entries(b.items)){
  const before=a.items[id];
  if(!before)add.push(id);
  else if(r.missing)missing.push(id);
  else if(['name','license','readme','head','archived','disabled','tag','canonical'].some(k=>r[k]!==before[k]))changed.push(id);
  else if(before.stars!==r.stars)counts.push(id);
 }
 for(const id in a.items)if(!(id in b.items))missing.push(id);
 return {add,changed,missing,counts};
}
