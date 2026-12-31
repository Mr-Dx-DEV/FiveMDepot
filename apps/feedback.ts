// Offline design model only. A future trusted service must supply the subject,
// author, moderation decisions, publication rights and settled purchase evidence.
type State = 'pending' | 'approved' | 'rejected' | 'hidden' | 'removed';
export type Review = {
  id:string; subject:string; author:string; source:string; submitted:number;
  score:number; text:string; consent:boolean; state:State;
};
type Receipt = Pick<Review,'subject'|'author'> & {review:string; settled:boolean};
export const normalizedText=(value:string)=>value.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
export function validatePublicText(value:string,min:number,max:number){
  const text=normalizedText(value);
  if(text.length<min||text.length>max||value.length>max||
    /@|[<>]|https?:|www\.|[\p{L}\d-]+\.[a-z]{2,}\b|(.)\1{7}|[\p{Cf}]|(?:\p{Nd}[\s.()+/-]*){7}/iu.test(text)||
    /[\p{Cc}]/u.test(value.replaceAll('\n','')))throw Error('Check length and remove contact information, links, markup or spam.');
  return value;
}
export function validateDraft(input:{score:number;text:string;consent:boolean;website:string}) {
  const text=validatePublicText(input.text,20,800);
  if(input.website || !input.consent) throw Error('Confirm permission to use this text.');
  if(!Number.isInteger(input.score)||input.score<1||input.score>5) throw Error('Choose a star rating.');
  return {text,score:input.score,consent:true,state:'pending' as const};
}
export function enqueue(records:Review[],context:Omit<Review,'text'|'score'|'consent'|'state'>,input:Parameters<typeof validateDraft>[0]){
  const draft=validateDraft(input);
  for(const r of records){
    if(r.id===context.id)throw Error('Duplicate review identifier.');
    if(r.author===context.author && context.submitted-r.submitted<30000)throw Error('Wait 30 seconds between submissions.');
    if(r.subject===context.subject && normalizedText(r.text)===normalizedText(draft.text))throw Error('This text has already been submitted.');
  }
  records.push({...context,...draft});
}
export function moderate(record:Review,next:State){
  if(record.state==='pending' && (next==='rejected'||next==='approved'))record.state=next;
  else if(record.state==='approved' && (next==='removed'||next==='hidden'))record.state=next;
  else if(record.state==='hidden' && (next==='approved'||next==='rejected'))record.state=next;
  else throw Error('Invalid moderation decision.');
}
type Query = {subject:string; score?:number; order?:'highest'|'lowest'|'latest'; page?:number};
export function reviewPage(records:readonly Review[],query:Query,evidence:ReadonlyMap<string,Receipt>=new Map()){
  const counts=[0,0,0,0,0];
  let sum=0;
  const approved=records.filter(r=>{
    if(r.subject!==query.subject||r.state!=='approved'||r.consent!==true||!r.source.trim()||
      !Number.isInteger(r.score)||r.score<1||r.score>5)return false;
    counts[r.score-1]=counts[r.score-1]!+1;
    sum+=r.score;
    return true;
  });
  const rows=approved.filter(r=>!query.score||r.score===query.score);
  const direction=query.order==='lowest'?1:query.order==='highest'?-1:0;
  rows.sort((a,b)=>direction*(a.score-b.score)||b.submitted-a.submitted||a.id.localeCompare(b.id));
  const limit=5;
  const pages=Math.max(1,Math.ceil(rows.length/limit));
  const page=Math.min(pages,Math.max(1,Math.floor(query.page||1)));
  const items=rows.slice((page-1)*limit,page*limit).map(r=>{
    const proof=evidence.get(r.id);
    return {id:r.id,text:r.text,score:r.score,source:r.source,submitted:r.submitted,
      verified:proof?.settled===true && !!r.author && proof.author===r.author &&
        proof.review===r.id && proof.subject===r.subject};
  });
  return {counts,total:approved.length,average:approved.length?sum/approved.length:null,
    pages,page,matched:rows.length,items};
}
