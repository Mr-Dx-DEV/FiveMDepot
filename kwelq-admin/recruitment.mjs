// Server-only synthetic policy. No document parser, URL retrieval or public object path.
import {Buffer} from 'node:buffer';
import {z} from 'zod';
import {tracks,availability} from '../kwelq-visual/developers.mjs';

export function validated(schema,input){
  const result=schema.safeParse(input);
  if(!result.success)throw Error('Invalid sample');
  return result.data;
}
const days=z.int().min(1).max(365);
export const retention=z.strictObject({
  pending:days.default(30),accepted:days.default(90),declined:days.default(7)
});
export const sample=(min,max)=>z.string().trim().min(min).max(max).startsWith('TEST DATA ')
  .refine(v=>!/[<>\p{Cc}\p{Cf}]/u.test(v));
const paragraph=max=>z.string().max(max).transform(v=>v.replace(/\r\n?/g,'\n').trim())
  .pipe(z.string().min(20).startsWith('TEST DATA ').refine(v=>!/[<>\p{Cc}\p{Cf}]/u.test(v.replaceAll('\n',''))));
const link=z.string().max(500).regex(/^https:\/\/example\.invalid\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i);
const github=z.string().max(500).regex(/^https:\/\/github\.example\.invalid\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)?$/i);
const limit=2*1024*1024;
const transcript='TEST DATA - Fictional CV - Designed a sample interface in a local sandbox.';

// Generate a single inert, one-page ASCII fixture. Exact equality is the entire allowlist.
// Do not replace with header sniffing or accept arbitrary PDF bytes without quarantine and scanning.
export function fictionalPDF(){
  const stream='BT /F1 10 Tf 36 740 Td ('+transcript+') Tj ET\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'
  ];
  let pdf='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return Buffer.from(pdf+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}
const document=z.strictObject({
  name:z.literal('sample.pdf'),type:z.literal('application/pdf'),
  bytes:z.instanceof(Uint8Array).refine(b=>b.length>0&&b.length<=limit&&fictionalPDF().equals(b))
});
export function application(site,input){
  const {cv,document:file,...fields}=validated(z.strictObject({
    name:sample(11,70),email:z.email().max(160).regex(/^sample[-a-z0-9]*@example\.invalid$/),
    skills:sample(12,240),experience:paragraph(800),introduction:paragraph(600),
    specialization:z.enum(tracks[site]),availability:z.enum(availability),
    portfolio:link.optional(),github:github.optional(),cv:link.optional(),document:document.optional(),
    rosterConsent:z.literal(true)
  }).refine(v=>!(v.cv&&v.document)),input);
  return {fields,attachment:file?Buffer.from(file.bytes):cv};
}
export function privateText(value){
  if(typeof value==='string')return validated(link,value);
  if(!value||value.length>limit||!fictionalPDF().equals(value))throw Error('Unavailable');
  return transcript;
}
export const filters=z.strictObject({
  search:z.string().trim().max(120).default(''),
  status:z.enum(['all','pending','reviewing','accepted','declined']).default('all')
});
