/* global document */
import {n,p,label,link,btn,pill,select,input,say,section,row,empty,pairs} from '../kwelq-desk/ui.js';
const file=r=>'#resource/'+r.id;
const groups=['Agency','N3X','Review'];
const pending='Pending';
const site=r=>r.pending?pending:r.site;
const stage=(db,r,field)=>db.decisions.find(d=>d.scope==='selection'&&d.id===r.id&&d.fingerprint===r.fingerprint&&d.field===field)?.value||
 (field==='placement'?r.placements:r.visibility)[0];
const hidden=(db,r)=>stage(db,r,'visibility')==='Hidden from preview';
const url=r=>r.source+'/tree/'+r.a.head;
function art(r,lazy=false){
 const img=n('img','folio-art');
 img.alt='';img.width=720;img.height=400;img.loading=lazy?'lazy':'eager';img.src=r.hero;
 return n('div','plate',img);
}
function card(db,r){
 const a=link('',file(r),'folio '+r.site);
 const placement=stage(db,r,'placement');
 a.append(art(r,true),n('div','caption',
 row(label(site(r)+'   /   '+r.group),n('span','jump','↗')),
 n('h2','folio-title',r.title),n('small','slug',r.name),
 p(r.description),row(pill(r.hold,r.priority?'urgent':r.approved?'':'hold'),
 hidden(db,r)?pill('Hidden','hold'):null,placement&&placement!=='Unplaced'?pill(placement):null,
 r.fork?n('small','origin','Fork · '+r.a.upstream.split('/')[0]):null)));
 return a;
}
const memory=new Map();
export function gallery(main,db,arg){
 const {rows,at}=db.repos;
 const lens=groups.includes(arg)||['priority','flags','preview'].includes(arg)?arg:'all';
 const state=memory.get(lens)||{term:'',group:'All categories',test:'All records'};
 memory.set(lens,state);
 const views={
  all:['All retained',()=>true],Agency:['Agency',r=>r.site==='Agency'],N3X:['N3X',r=>r.site==='N3X'],
  Review:[pending,r=>r.pending],priority:['Key alerts',r=>r.priority],flags:['Placement notes',r=>!!r.advice],
  preview:['Local preview',r=>!r.pending&&!hidden(db,r)]
 };
 const options={'All records':()=>true,'Forks':r=>r.fork,'Server collections':r=>r.server,'Security signals':r=>r.signal,'Credential assignments':r=>r.a.flags['Credential-like assignment'],
 'Rights unresolved':r=>!r.identified,'Approved pins':r=>r.approved,'Hidden':r=>hidden(db,r),'Staged placement':r=>!r.pending&&stage(db,r,'placement')!=='Unplaced','No root README':r=>!r.a.files.some(f=>f.type==='README'&&!f.file.includes('/'))};
 const nav=n('div','views');
 
 for(const [key,[name,filter]] of Object.entries(views)){
  const a=link(name,'#github'+(key==='all'?'':'/'+key),key===lens?'chosen':'');
  a.append(n('span','',String(rows.filter(filter).length)));if(key===lens)a.setAttribute('aria-current','page');nav.append(a);
 }
 const rank=r=>r.approved?0:r.pending?2:r.advice?3:1;
 const scope=rows.filter(views[lens][1]).sort((x,y)=>rank(x)-rank(y)||x.title.localeCompare(y.title)),out=n('div','folios'),count=n('strong','count');
 count.setAttribute('role','status');
 function render(){
  const words=state.term.toLowerCase().trim().split(/\s+/);
  const items=scope.filter(r=>(state.group==='All categories'||state.group===r.group)&&options[state.test](r)&&
    words.every(w=>[r.group,r.title,r.name,r.description,r.licence,r.site,r.credit,r.id,r.origin.login,r.a.upstream,r.a.parent,r.language,r.hold,
      r.setup,r.advice,...r.a.keywords,stage(db,r,'placement')].join(' ').toLowerCase().includes(w)));
  count.textContent=items.length+' of '+scope.length;
  if(lens==='preview'&&items.length){
   out.replaceChildren();
   for(const destination of ['Agency','N3X']){
    const part=items.filter(r=>r.site===destination);
    for(const name of [...new Set(part.map(r=>stage(db,r,'placement')))].sort()){
     const set=part.filter(r=>stage(db,r,'placement')===name);
     out.append(n('h2','shelf',destination+'  /  '+name+' · '+set.length),...set.map(r=>card(db,r)));
    }
   }
  }else out.replaceChildren(...items.map(r=>card(db,r)));
  if(!items.length)out.append(empty('No retained resources match. Clear filters or select a different collection.'));
 }
 const search=input('Search projects, people or IDs',v=>{state.term=v;render()});
 search.value=state.term;
 const category=select('Category',['All categories',...new Set(scope.map(r=>r.group).sort())],v=>{state.group=v;render()},state.group);
 const filter=select('Review filter',Object.keys(options),v=>{state.test=v;render()},state.test);
 const clear=btn('Clear',()=>{state.group=category.value='All categories';state.test=filter.value='All records';state.term=search.value='';render();search.focus()});
 const text={priority:'Possible exposed keys or webhooks. Review file locations privately. Revoke and replace any genuine credentials before considering a release.',
 flags:'Recommendations only. The assigned destination stays unchanged until you revise the owner file.',
 preview:'Private placement rehearsal. Hidden and pending items are omitted here. Publication stays locked.'};
 main.append(n('div','register',p('72 public IDs verified · 11 excluded · '+at.slice(0,10)),link('Compare all 61 records →','#register')),nav,
 text[lens]?n('div','warning',text[lens]):nullNode(),
 n('div','tools finder',search,category,filter,clear,count),out);
 render();
}
function nullNode(){return document.createDocumentFragment()}
function controls(db,r,api){
 if(r.pending)return section('Pending owner review',p('Visibility and placement are locked. Only a revised owner selection can assign this repository.'));
 const form=section('Local placement',p('Destination locked to '+r.site+'. This affects the private preview only. The complete gallery retains every selection.'));
 const note=p('');note.setAttribute('role','status');
 for(const [field,name,values] of [['visibility','Visibility',r.visibility],['placement','Placement',r.placements]]){
  const picker=select(name,values,async value=>{
   const previous=stage(db,r,field);
   picker.disabled=true;
   try{
    const action={op:'stage',id:r.id,fingerprint:r.fingerprint,field,value};
    await api(action);
    db.decisions.unshift({...action,scope:'selection'});
    note.textContent='Saved locally · '+value;say(note.textContent);
    db.history=(await api()).history;
   }catch{picker.value=stage(db,r,field)||previous;note.textContent='Check the local audit trail and reload to confirm the saved choice.'}
   finally{picker.disabled=false}
  },stage(db,r,field));
  form.append(n('label','choice',name,picker));
 }
 form.append(note,row(link('View local preview →','#github/preview'),link('Audit trail','#audit')));
 return form;
}
function security(r){
 const a=r.a;
 const box=section('Security & privacy',p('Bounded text inspection only. No credential testing, binary execution, data export or full history scan.'));
 if(!a.files.length)box.append(empty('No readable sample. Manual review required.'));
 else if(!r.signal)box.append(p('No tracked pattern matched the inspected text. A full review is still required.'));
 if(r.priority||a.flags['Credential-like assignment'])box.append(n('div','alert','Treat matching credentials as exposed until verified. Revoke affected tokens or webhooks with the issuer. Replace dependent secrets securely, check logs, then plan history cleanup separately.'));
 for(const [kind,paths] of Object.entries(a.flags))box.append(n('h3','',kind),n('ul','paths',...paths.map(path=>n('li','',path))));
 if(r.signal)box.append(p('Patterns can include examples or public notices. Verify locally, remove personal identifiers from distributable files and keep the evidence restricted.'));
 box.append(pairs([['Sensitive file names',String(a.sensitivePaths??'Unknown')],['Binary or archive names',String(a.artifacts??'Unknown')],['Inspected text files',String(a.files.length)],['Tree entries',a.paths?String(a.paths)+(a.truncated?' · partial':''):'Unavailable']]));
 return box;
}
function setup(db,r){
 const pin=db.free.find(x=>x.repository===r.name);
 const box=section(pin?'Installation guide':'Installation review');
 if(!pin)box.append(p('Preparation only. No new installation or release has been cleared.'));
 const steps=[r.setup];
 if(r.server)steps.push('Record every script, map and model owner. Separate private configuration, remove live credentials and obtain a sanitized schema without player records.',
 'Only after clearance, prepare an isolated FXServer with no public endpoints, no external integrations and a blank test database. Check resource order against manifests before testing with fictional accounts.');
 if(pin){
  box.append(p(pin.compatibility),p(pin.requirements));steps.push(pin.note);
 }
 box.append(n('ol','steps',...steps.map(v=>n('li','',v))));
 if(pin)box.append(row(link('Installation guide ↗','http://127.0.0.1:8832/docs/products/'+pin.slug),
 link('Existing product ↗','http://127.0.0.1:8832/store/resources/'+pin.slug),link('Placement review','#free')));
 else box.append(p('Verify exact dependencies, versions and usage rights against the revision before proceeding.'));
 const tags=r.a.keywords.filter(t=>/^(?:FiveM|RedM|QBCore|QBox|ESX|ox_|qb-|oxmysql|Flutter|Android|Node.js|Rust|Python|gTTS|Gradle|CMake|OneSync|txAdmin|Swing|Packet Tracer)/i.test(t));
 if(tags.length)box.append(label('Text references only · compatibility unverified'),p(tags.join(' · ')));
 return box;
}
export function resource(main,db,id,api){
 const rows=db.repos.rows,r=rows.find(x=>x.id===id);
 if(!r){main.append(empty('This ID is outside the retained selection.'),link('All retained resources','#github'));return}
 const a=r.a,base='https://github.com/',guides=a.files.filter(f=>f.type==='README');
 const sourceLink=f=>link(f.file,r.source+'/blob/'+a.head+'/'+f.file.split('/').map(encodeURIComponent).join('/'));
 const related=rows.filter(x=>x.id!==id&&x.site===r.site).sort((x,y)=>Number(y.group===r.group)-Number(x.group===r.group)).slice(0,3);
 const intro=n('div','profile '+r.site,n('div','',art(r),n('small','',r.approved?'Approved resource cover':'Original editorial illustration · no product screenshot')),
 n('div','bio',row(label(site(r)+'   /   '+r.group),pill(r.hold,r.priority?'urgent':r.approved?'':'hold')),n('h2','',r.title),n('small','slug',r.name+' · ID '+r.id),p(r.description),
 row(link('GitHub ↗',r.source),a.head?link('Inspected revision ↗',url(r)):null)));
 const rights=section('Authorship & rights',pairs([['Publisher','Mr-Dx-DEV'],['Lineage',r.fork?'GitHub fork':'No GitHub fork recorded'],['Attribution',r.credit],
 ['Immediate parent',a.parent?link(a.parent,base+a.parent):'None recorded'],['Original repository',a.upstream?link(a.upstream,base+a.upstream):'Independent authorship unverified'],
 ['Earliest listed commit',r.origin.sha?link((r.origin.login?'@'+r.origin.login:'Unlinked account')+' · '+r.origin.sha.slice(0,8),r.source+'/commit/'+r.origin.sha):'Unavailable'],
 ['Root licence',r.licence],['Licence files in tree',String(a.licenseCount??'Unknown')]]),
 p('Git history is a clue to provenance. An initial importer may be different from the original creator.'),p(r.rights),p('Redistribution held. Confirm the author chain, third-party dependencies, media, notices and rights for this revision. A repository owner or licence label alone cannot establish ownership of every file.'));
 if(r.notice.length)rights.append(p('Recognized notice names · '+r.notice.join(', ')));
 const evidence=section('Revision evidence',pairs([['Commit',a.head||'No accessible commit'],['Language',r.language||'Unspecified'],['Release',r.release],['Repository updated',r.pushed?.slice(0,10)],
 ['Maintenance',r.archived?'Archived':r.disabled?'Disabled':'Support status unverified'],['README',guides.some(f=>!f.file.includes('/'))?'Root file inspected':guides.length?'Component guide only':'No readable guide in sample']]));
 const list=n('details','records',n('summary','','Inspected files · '+a.files.length));
 for(const f of a.files)list.append(p(label(f.type),Object.values(a.flags).some(paths=>paths.includes(f.file))?f.file:sourceLink(f)));
 if(a.files.length)evidence.append(list);
 if(a.warnings.length)evidence.append(p(a.warnings.join(' · ')));
 main.append(row(link('← All retained','#github'),link(site(r)+' collection','#github/'+r.site),link('Placement notes','#github/flags')),intro);
 if(r.advice)main.append(n('div','warning',n('strong','','Placement review · '),r.advice));
 main.append(n('div','dossier',n('div','stack',setup(db,r),rights,evidence),n('div','stack',controls(db,r,api),security(r))));
 if(related.length)main.append(n('h2','','More from '+r.site),n('div','folios',...related.map(x=>card(db,x))));
}
export function register(main,db,table){
 const rows=db.repos.rows;
 const total=fn=>rows.filter(fn).length;
 const metrics=n('div','stats');
 for(const [title,find,description] of [
  ['Root licences',r=>r.identified,'Recognized label and file'],
  ['Unresolved rights',r=>!r.identified,'Absent or mixed terms'],
  ['GitHub forks',r=>r.fork,'Upstream linked'],
  ['Key alerts',r=>r.priority,'Inspect privately']
 ])metrics.append(n('div','stat',label(title),n('strong','',String(total(find))),p(description)));
 const region=n('div','ledger');
 const match={
  'All records':()=>true,'Key alerts':r=>r.priority,'Credential assignments':r=>r.a.flags['Credential-like assignment'],
  'Contact or ID patterns':r=>r.a.flags['Contact or identifier pattern'],'Connection details':r=>r.a.flags['Connection details'],
  'No confirmed licence':r=>!r.identified,'Server packages':r=>r.server,'Missing text':r=>!r.a.files.length,
  'Placement advice':r=>r.advice,'Pinned resources':r=>r.approved
 };
 let filter='All records',needle='';
 const count=n('strong','count');count.setAttribute('role','status');
 function update(){
  const chosen=rows.filter(r=>match[filter](r)&&[r.name,r.id,r.site,r.licence,r.a.upstream,r.group].join(' ').toLowerCase().includes(needle));
  count.textContent=chosen.length+' of 61';
  region.replaceChildren(chosen.length?table(['Repository / ID','Destination','Origin','Root licence','Inspected','Review'],chosen.map(r=>[
   n('div','',link(r.name,file(r)),label(r.id)),site(r),r.a.upstream||'No recorded fork',r.licence,r.a.files.length+' files',
   n('div','',link(r.hold,file(r)),p(Object.keys(r.a.flags).join(' · ')||'No matching pattern reported'))
  ])):empty('No records match these filters.'));
 }
 main.append(row(link('← Owner selection','#github'),link('View key alerts','#github/priority'),link('Placement preview','#github/preview')),
 metrics,n('div','warning','No redistribution clearance is implied. Signals are unverified pattern matches in a bounded sample. Only the two earlier pins retain their existing permissions.'),
 n('div','tools finder',input('Search register',v=>{needle=v.trim().toLowerCase();update()}),select('Evidence type',Object.keys(match),v=>{filter=v;update()}),count),region);
 update();
}