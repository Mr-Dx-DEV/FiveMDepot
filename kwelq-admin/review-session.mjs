import {z} from 'zod';
import {reviewRecords} from '../apps/catalogue-review.mjs';
import {serviceNames,reviewList} from '../apps/review-panel.mjs';
import {validated} from './recruitment.mjs';

export const reviewSubjects={
  agency:serviceNames,
  store:Object.fromEntries(reviewRecords().filter(r=>r.path.startsWith('/products/')).map(r=>[r.path,r.title]))
};
const id=z.int().positive();
const actions={list:{filters:z.unknown()},details:{id},decide:{id,decision:z.unknown()},
  note:{id,text:z.string().max(800)},respond:{id,text:z.string().max(800)}};
const command=z.discriminatedUnion('action',Object.entries(actions).map(([action,fields])=>
  z.strictObject({site:z.enum(['agency','store']),action:z.literal(action),...fields})));

export function reviewDispatch(inbox,owners,input){
  const cmd=validated(command,input);
  const owner=owners.get(cmd.site);
  if(!owner||owner.site!==cmd.site)throw Error('Unavailable');
  switch(cmd.action){
    case 'list':return {items:inbox.reviewList(owner,cmd.filters),subjects:reviewSubjects[cmd.site]};
    case 'details':return inbox.reviewDetails(owner,cmd.id);
    case 'decide':return inbox.moderate(owner,cmd.id,cmd.decision);
    case 'note':return inbox.reviewNote(owner,cmd.id,cmd.text);
    case 'respond':return inbox.respond(owner,cmd.id,cmd.text);
  }
}
const customer=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('page'),page:id,subject:z.string().max(200)}),
  z.strictObject({action:z.literal('submit'),input:z.unknown()})
]);
export function customerDispatch(inbox,principal,input){
  const cmd=validated(customer,input);
  if(cmd.action==='submit'){
    inbox.submit(principal,'review',cmd.input);
    return;
  }
  return reviewList(inbox.homepage(principal.site,{subject:cmd.subject||undefined,page:cmd.page}));
}
