import {z} from 'zod';
import {confirmed,digest,get,owner} from './owner.mjs';
import {briefs} from './briefs.mjs';
import {freeResources} from '../storefront-local/free.ts';

const collections={
 Agency:['Unplaced','Portfolio note','Engineering library','Learning archive'],
 N3X:['Unplaced','Resource library','Developer tools','Featured shelf'],
 Review:[]
};
const checks={
 MIT:'Check the copyright and permission notice for the exact source files.',
 'GPL-3.0':'Verify GPL version, source availability, modifications and linked dependencies.',
 'AGPL-3.0':'Review source obligations for distribution and network use, plus authorship of individual contributions.',
 'EPL-2.0':'Verify component notices, source availability and binary provenance.',
 'Apache-2.0':'Check attribution, notices, changes and any alternate licence files.',
 Unlicense:'Check the scope of the dedication and rights to external data and assets.'
};
export function catalogue(){
 const {hash,at}=get('verified.json');
 const rows=confirmed().map(r=>{
  const a=get('inspection/'+r.id+'.json'),copy=briefs.get(r.name);
  const origin=get('history-'+r.id+'.json');
  if(origin.id!==r.id||origin.head!==a.head)throw Error('History revision mismatch');
  const free=freeResources.find(x=>x.repository===r.name);
  if(a.id!==r.id||a.name!==r.name||!copy||(!a.head&&r.size!==0)||
     (a.head&&!/^[a-f0-9]{40}$/.test(a.head))||(free&&free.revision!==a.head)||
     (r.fork&&(!a.upstream||!a.parent)))throw Error('Missing or mismatched inspection');
  const fingerprint=digest(JSON.stringify([hash,r.id,r.site,a.head,a.flags]));
  const source='https://github.com/'+owner+'/'+r.name;
  const server=copy.group==='Server collection',pending=r.site==='Review';
  const root=a.files.filter(f=>f.type==='licence'),signal=Object.keys(a.flags).length>0;
  const identified=!!checks[r.license]&&root.length>0;
  const licence=identified?r.license:r.license==='NOASSERTION'?'Mixed or unclassified':'No confirmed root licence';
  const rights=identified?checks[r.license]:root.length?'Review the complete licence files individually. No single SPDX identifier confirmed.':'Obtain written permission or a licence covering this revision. Nested notices apply only to their own components.';
  const notice=[...new Set((a.notice||[]).map(s=>s==='microsoft'?'Microsoft':s))];
  const credit=free?.credit||(r.fork?a.upstream.split('/')[0]+' and upstream contributors':notice.length?notice.join(', ')+' · notice only':'Original authors unverified');
  const priority=!!a.flags['Key-like material'];
  const advice=copy.advice||(server?'Keep this server collection in private review. Clear each component before considering a resource listing.':null);
  const hold=pending?'Pending owner review':priority?'Security hold':server?'Server hold':free?'Approved pin only':!a.head?'Empty repository':!identified?'Rights hold':'Private review';
  const hero=free?(free.slug==='employment-lb-phone'?'/employment.webp':'/backitems.webp'):'/covers/'+r.id+'.svg';
  const release=free?.release|| (r.name==='qb-doorlock-OLD'?'qbus · historical tag, suitability unverified':'No release approved');
  return {...r,...copy,source,a,origin,credit,licence,identified,rights,notice,hero,fingerprint,server,pending,signal,priority,advice,hold,release,
   approved:free?.slug,placements:collections[r.site],visibility:pending?[]:['Review gallery','Hidden from preview']};
 });
 return {hash,at,rows};
}

export function metrics({rows}){
 const count=fn=>rows.filter(fn).length;
 const has=type=>r=>r.a.files.some(f=>f.type===type);
 return {retained:rows.length,agency:count(r=>r.site==='Agency'),store:count(r=>r.site==='N3X'),pending:count(r=>r.pending),
  attributedHistory:count(r=>r.origin.login),history:count(r=>r.origin.sha),forks:count(r=>r.fork),servers:count(r=>r.server),identified:count(r=>r.identified),mixed:count(r=>r.license==='NOASSERTION'),
  readable:count(r=>r.a.files.length),readmes:count(has('README')),rootGuides:count(r=>r.a.files.some(f=>f.type==='README'&&!f.file.includes('/'))),
  source:count(has('source')),files:rows.reduce((n,r)=>n+r.a.files.length,0),
  assignments:count(r=>r.a.flags['Credential-like assignment']),warnings:count(r=>r.signal),priority:count(r=>r.priority),paths:rows.reduce((n,r)=>n+(r.a.flags['Key-like material']?.length||0),0),
  advice:count(r=>r.advice),approved:count(r=>r.approved),truncated:count(r=>r.a.truncated)};
}

const stage=z.strictObject({op:z.literal('stage'),id:z.string().regex(/^\d+$/),fingerprint:z.string().regex(/^[a-f0-9]{64}$/),
 field:z.enum(['visibility','placement']),value:z.string().min(1).max(40)});
export async function stageReview(db,repos,body){
 const {id,fingerprint,field,value}=stage.parse(body);
 const r=repos.rows.find(x=>x.id===id);
 if(!r||r.pending||r.fingerprint!==fingerprint||!(field==='visibility'?r.visibility:r.placements).includes(value))
  throw Error('Decision is outside the retained private selection');
 const when=new Date().toISOString();
 await db.batch([
  db.prepare('INSERT INTO decisions VALUES(?,?,?,?,?,?,?) ON CONFLICT(scope,kind,id,fingerprint,field) DO UPDATE SET value=excluded.value,at=excluded.at')
    .bind('selection','repository',id,fingerprint,field,value,when),
  db.prepare('INSERT INTO feed_audit(scope,at,actor,result,detail) VALUES(?,?,?,?,?)')
    .bind('selection',when,'owner-local','staged',JSON.stringify({id,site:r.site,field,value,fingerprint}))
 ]);
 return {ok:true};
}
