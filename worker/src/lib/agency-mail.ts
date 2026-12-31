import { z } from 'zod';

export type Message={kind:'notice'|'ack'|'reply';reference:string;email:string;body:string};
export type Receipt={state:'captured'|'accepted'|'unknown'|'failed';providerId?:string};
export type Transport={mode:'capture'|'brevo';send:(m:Message)=>Promise<Receipt>};
type Post=(url:string,init:RequestInit)=>Promise<Response>;
const settings=z.object({
  AGENCY_DELIVERY:z.literal('brevo'),BREVO_API_KEY:z.string().trim().min(1),
  AGENCY_FROM:z.email(),AGENCY_NOTIFY_TO:z.email()
});

// No implicit fetch or environment lookup. Production wiring requires a
// separately approved composition root and a verified sender and destination.
export function brevo(config:unknown,post?:Post):Transport|null {
  const result=settings.safeParse(config);
  if(!result.success||!post)return null;
  const cfg=result.data;
  return {mode:'brevo',async send(m){
    const notice=m.kind==='notice';
    const subject=(notice?'New agency enquiry':m.kind==='ack'?'Enquiry received':'Your agency enquiry')+' · '+m.reference;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try {
      const response=await post('https://api.brevo.com/v3/smtp/email',{
        method:'POST',redirect:'error',signal:controller.signal,
        headers:{'api-key':cfg.BREVO_API_KEY,'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify({sender:{name:'Kwelq',email:cfg.AGENCY_FROM},replyTo:{email:cfg.AGENCY_FROM},
          to:[{email:notice?cfg.AGENCY_NOTIFY_TO:m.email}],subject,textContent:m.body})
      });
      if(response.status===201){
        const body=z.object({messageId:z.string().min(1).max(256)}).safeParse(await response.json());
        if(body.success)return {state:'accepted',providerId:body.data.messageId};
      }
      // Timeouts, malformed success and ambiguous server failures require
      // reconciliation. Never blindly resend a possibly accepted message.
      return {state:[400,401,403,422,429].includes(response.status)?'failed':'unknown'};
    } catch {return {state:'unknown'}}
    finally {clearTimeout(timeout)}
  }};
}

export async function dispatch(db:D1Database,transport:Transport,id:string,now:string){
  const claimed=await db.prepare(`UPDATE agency_outbox SET state='sending',attempts=attempts+1,updated=?
    WHERE id=? AND state='queued' AND attempts<3 AND EXISTS
    (SELECT 1 FROM agency_enquiries e WHERE e.reference=agency_outbox.reference AND e.expires>?)
    RETURNING kind,reference,body`).bind(now,id,now).first<Pick<Message,'kind'|'reference'|'body'>>();
  if(!claimed)return;
  const target=await db.prepare('SELECT email FROM agency_enquiries WHERE reference=? AND expires>?')
    .bind(claimed.reference,now).first<{email:string}>();
  if(!target)return;
  let receipt:Receipt;
  try {receipt=await transport.send({...claimed,email:claimed.kind==='notice'?'':target.email})}
  catch {receipt={state:'unknown'}}
  await db.prepare("UPDATE agency_outbox SET state=?,provider_id=? WHERE id=? AND state='sending'")
    .bind(receipt.state,receipt.providerId??null,id).run();
}
