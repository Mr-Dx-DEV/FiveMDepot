import { z } from 'zod';
import { normalizeEmail } from '../domain/email-address';
import { recordDelivery, type ReportedState } from './mail-delivery';
import { renderMail, validContent, type MailMessage, type MailOutcome, type MailSender } from './mailer';

// Resend adapter (Phase 14). Default off: nothing constructs it unless validated hosted config
// exists. No live call happens in tests: `fetchImpl` is always a synthetic fake. Rules:
//  * fixed host and path, no redirects, bounded time, bounded response read;
//  * the API key, recipient, subject, body and provider answer never reach logs or errors;
//  * only a definite non-acceptance is 'rejected'. Network errors, timeouts, 5xx and unknown
//    answers are 'unknown' and are NEVER retried (a retry could mail twice and spend budget);
//  * the Idempotency-Key is the delivery id, so even a caller bug cannot send one record twice.

const ENDPOINT = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 8_000;
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export interface ResendOptions {
  apiKey: string;
  /** Validated sender address from HostedConfig. */
  from: string;
  /** Exact application origin; proof links must match it (same rule as the capture mailer). */
  origin: string;
  fetchImpl: typeof fetch;
}

export function createResendSender(options: ResendOptions): MailSender {
  if (options.apiKey.length < 32 || !normalizeEmail(options.from) || options.from.endsWith('@example.invalid')) {
    throw new Error('invalid resend configuration');
  }
  return {
    transport: 'resend',
    async send(message: MailMessage): Promise<MailOutcome> {
      const to = normalizeEmail(message.to);
      if (to === null || to !== message.to || to.endsWith('@example.invalid') || !UUID.test(message.idempotencyKey)
        || !validContent(message, options.origin)) return 'rejected';
      const { subject, text } = renderMail(message);
      let response: Response;
      const { fetchImpl } = options; // workerd refuses global fetch called as a method
      try {
        response = await fetchImpl(ENDPOINT, {
          method: 'POST',
          redirect: 'manual', // workerd refuses 'error'; a 3xx falls through to 'unknown' below
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          headers: {
            authorization: 'Bearer ' + options.apiKey,
            'content-type': 'application/json',
            'idempotency-key': message.idempotencyKey,
          },
          body: JSON.stringify({
            from: options.from, to: [to], subject: subject.replace(/^\[Dev\] /, ''), text,
            tags: [{ name: 'delivery_id', value: message.idempotencyKey }],
          }),
        });
      } catch {
        return 'unknown';
      }
      // Drain nothing: the body is never read, so a hostile answer cannot cost memory or leak.
      void response.body?.cancel().catch(() => undefined);
      const status = response.status;
      if (status === 200 || status === 201) return 'sent';
      // Definite non-acceptance, nothing was queued: safe to treat as rejected.
      if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422 || status === 429) return 'rejected';
      // 409 (concurrent or conflicting idempotent request), 5xx, redirects and anything else: unknown.
      return 'unknown';
    },
  };
}

// ---- Webhook (Svix signing) ------------------------------------------------------------------

const MAX_WEBHOOK_BYTES = 65_536;
const TOLERANCE_SECONDS = 300;
const decoder = new TextDecoder();

const b64 = (v: string): Uint8Array | null => {
  try {
    return Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};
const same = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!;
  return d === 0;
};

/** True only for a fresh, exactly signed delivery of this raw body. Never throws. */
export async function verifyResendSignature(
  rawBody: Uint8Array, headers: Headers, secret: string, nowMs: number,
): Promise<boolean> {
  try {
    const id = headers.get('svix-id');
    const timestamp = headers.get('svix-timestamp');
    const signatures = headers.get('svix-signature');
    if (!id || !timestamp || !signatures || id.length > 128 || !/^\d{1,12}$/.test(timestamp) || rawBody.length > MAX_WEBHOOK_BYTES) return false;
    if (Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > TOLERANCE_SECONDS) return false;
    const keyBytes = b64(secret.startsWith('whsec_') ? secret.slice(6) : secret);
    if (!keyBytes || keyBytes.length < 16) return false;
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const prefix = new TextEncoder().encode(`${id}.${timestamp}.`);
    const signed = new Uint8Array(prefix.length + rawBody.length);
    signed.set(prefix);
    signed.set(rawBody, prefix.length);
    const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, signed));
    // Several space-separated "v1,<base64>" entries may be present (key rotation). Check them all.
    let ok = false;
    for (const entry of signatures.split(' ').slice(0, 8)) {
      const [version, value] = entry.split(',');
      const got = version === 'v1' && value ? b64(value) : null;
      if (got && same(got, expected)) ok = true;
    }
    return ok;
  } catch {
    return false;
  }
}

const event = z.object({
  type: z.string().max(64),
  data: z.object({
    tags: z.union([
      z.array(z.object({ name: z.string().max(64), value: z.string().max(256) })).max(20),
      z.record(z.string().max(64), z.string().max(256)),
    ]).optional(),
  }).passthrough(),
}).passthrough();

/** Forward-only state per provider event. Open and click events are ignored (tracking stays off). */
const STATE_OF_EVENT: Readonly<Record<string, ReportedState>> = {
  'email.sent': 'accepted', 'email.delivered': 'accepted', 'email.delivery_delayed': 'delayed',
  'email.bounced': 'rejected', 'email.failed': 'rejected', 'email.suppressed': 'suppressed', 'email.complained': 'suppressed',
};

export type WebhookResult = { status: 200; applied: boolean } | { status: 400 | 401 };

/**
 * Verify, then reconcile one provider event into mail_deliveries. Unknown events, unknown ids and
 * replays answer 200 and change nothing, so the caller cannot probe which delivery ids exist.
 * Bad signature: 401 before any parse. Malformed body: 400.
 */
export async function processResendWebhook(
  db: D1Database, input: { rawBody: Uint8Array; headers: Headers; secret: string; now: Date },
): Promise<WebhookResult> {
  if (!(await verifyResendSignature(input.rawBody, input.headers, input.secret, input.now.getTime()))) return { status: 401 };
  let parsed: z.infer<typeof event>;
  try {
    parsed = event.parse(JSON.parse(decoder.decode(input.rawBody)));
  } catch {
    return { status: 400 };
  }
  const state = STATE_OF_EVENT[parsed.type];
  const tags = parsed.data.tags;
  const id = Array.isArray(tags) ? tags.find((t) => t.name === 'delivery_id')?.value : tags?.delivery_id;
  if (!state || !id || !UUID.test(id)) return { status: 200, applied: false };
  // A held notice was never sent, so no provider can know it: a provider event may never move it.
  if ((await db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(id).first<string>('state')) === 'held') return { status: 200, applied: false };
  return { status: 200, applied: await recordDelivery(db, id, state, input.now) };
}
