import { z } from 'zod';

export const lifecycle = ['New','Under Review','Awaiting Information','Accepted','In Progress','Completed','Declined','Archived'] as const;
export type Stage = typeof lifecycle[number];
export const next: Record<Stage,readonly Stage[]> = {
  New:['Under Review','Awaiting Information','Accepted','Declined'],
  'Under Review':['Awaiting Information','Accepted','Declined'],
  'Awaiting Information':['Under Review','Accepted','Declined'],
  Accepted:['In Progress','Archived'],
  'In Progress':['Completed','Archived'],
  Completed:['Archived'], Declined:['Archived'], Archived:[]
};
const line=(limit:number)=>z.string().trim().max(limit).regex(/^[^\p{Cc}\p{Cf}]*$/u);
const text=(limit:number)=>z.string().trim().min(1).max(limit)
  .refine(v=>!/\p{Cc}|\p{Cf}/u.test(v.replace(/[\r\n\t]/g,'')));
const optional=(limit:number)=>line(limit).optional().default('');
const referenceLink=z.string().max(500).refine(value=>{
  try {
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&!/\s/u.test(value);
  } catch {return false}
});
export const submission=z.strictObject({
  requestId:z.uuidv4(),name:line(100).min(2),email:z.email().max(160).toLowerCase(),
  company:optional(120),category:optional(90),description:text(4000).refine(v=>v.length>=20),
  budget:optional(100),timeline:optional(140),links:z.array(referenceLink).max(3).default([]),
  privacy:z.literal(true),website:z.literal('').optional()
});
export type Submission=z.infer<typeof submission>;
export const key=z.string().regex(/^KQ-[a-f0-9-]{36}$/);
const item={reference:key,version:z.int().positive()};
export const ownerCommand=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('list'),q:optional(100),status:z.enum(lifecycle).optional(),offset:z.int().min(0).max(100000).default(0)}),
  z.strictObject({action:z.literal('detail'),reference:key}),
  z.strictObject({action:z.literal('note'),...item,text:text(2000)}),
  z.strictObject({action:z.literal('reply'),...item,text:text(4000),confirm:z.literal(true)}),
  z.strictObject({action:z.literal('retry'),...item,message:z.uuidv4(),confirm:z.literal(true)}),
  z.strictObject({action:z.literal('status'),...item,status:z.enum(lifecycle)}),
  z.strictObject({action:z.literal('scope'),...item,scope:text(2000),minor:z.int().min(1).max(999999999),
    currency:z.enum(['USD','EUR','GBP','BDT']),timeline:line(140).min(1),delivery:text(800)}),
  z.strictObject({action:z.literal('assign'),...item,developer:line(80).min(1)})
]);
export type Command=z.infer<typeof ownerCommand>;
export class EnquiryError extends Error {
  constructor(readonly status:400|403|409|429|503, readonly code:string){ super(code) }
}
