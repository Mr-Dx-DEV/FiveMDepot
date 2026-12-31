/**
 * Tebex webhook endpoint (Phase 5; parity H2, H3, COM-5). PHASE5_COMMERCE_ARCHITECTURE §8.
 *
 *   1. Source IP must be one of the two documented Tebex addresses, otherwise 404.
 *   2. Body is capped, read once, and authenticated before it is parsed:
 *      X-Signature = HMAC-SHA256(webhook secret, hex SHA-256 of the raw body).
 *   3. validation.webhook answers {"id": <event id>} and touches nothing.
 *   4. Everything else goes to recordPaymentEvent, one guarded batch per event.
 *
 * A 2xx means the event is durably recorded. Anything else makes Tebex send it again.
 * Docs: https://docs.tebex.io/developers/webhooks/overview
 */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { paymentSubject, paymentFacts } from '../domain/payment-check';
import { isoDate } from '../domain/recovery-check';
import { ApiError, MESSAGES } from '../lib/errors';
import { getCommerceConfig } from '../lib/commerce-config';
import { recordPaymentEvent } from '../lib/commerce-store';
import { requireReconciledData, untilClosed } from '../lib/commerce-restore';

const TEBEX_SOURCE_IPS = new Set(['18.209.80.3', '54.87.231.232']);
const MAX_BODY_BYTES = 64 * 1024;

const envelope = z.object({
  id: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  date: z.unknown().optional(), // a signed undated opening still has to suspend access
  subject: z.unknown(),
});

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

/** Reads at most MAX_BODY_BYTES, whatever Content-Length claims. Null when the body is larger. */
async function readCapped(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = (request.body as ReadableStream<Uint8Array>).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function expectedSignature(secret: string, bodyHash: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(bodyHash)));
}

/** Constant-time comparison of equal-length strings. */
function sameSignature(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function webhookTebexRoutes(): Hono<AppEnv> {
  const h = new Hono<AppEnv>();

  h.post('/tebex', async (c) => {
    if (!TEBEX_SOURCE_IPS.has(c.req.header('cf-connecting-ip') ?? '')) {
      throw new ApiError(404, 'not_found', MESSAGES.notFound);
    }

    const commerce = getCommerceConfig(c.env);
    if (!commerce) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not configured');

    const raw = await readCapped(c.req.raw);
    if (!raw) throw new ApiError(413, 'payload_too_large', 'Webhook body is too large');
    const payloadHash = toHex(await crypto.subtle.digest('SHA-256', raw));
    const expected = await expectedSignature(commerce.webhookSecret, payloadHash);
    if (!sameSignature(expected, c.req.header('x-signature') ?? '')) {
      throw new ApiError(400, 'bad_request', 'Invalid webhook signature');
    }

    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      throw new ApiError(400, 'bad_request', 'Invalid JSON body');
    }
    const event = envelope.safeParse(body);
    if (!event.success) throw new ApiError(400, 'bad_request', 'Missing event id or type');
    const { id: eventId, type, date, subject } = event.data;
    if (type === 'validation.webhook') return c.json({ id: eventId });

    const db = c.env.DB;
    if (!db) throw new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
    try {
      await requireReconciledData(db, commerce.dataEpoch);
    } catch (error) {
      // Not applied and not answered with a 2xx, so Tebex sends it again. Noted, because an event during a
      // recovery makes the comparison stale (lib/commerce-recovery.ts).
      const parsed = paymentSubject.safeParse(subject);
      const facts = parsed.success ? JSON.stringify([parsed.data.transaction_id, isoDate(date), paymentFacts(parsed.data)]) : 'unknown';
      await db.prepare(`INSERT INTO refused_events (event_id, type, received_at, facts) VALUES (?, ?, ?, ?)
        ON CONFLICT (event_id) DO UPDATE SET received_at = excluded.received_at,
          facts = CASE WHEN type = excluded.type AND facts = excluded.facts THEN facts ELSE 'conflict' END`)
        .bind(eventId, type, new Date().toISOString(), facts).run();
      throw error;
    }

    const result = await untilClosed(recordPaymentEvent(db, { eventId, type, date, payloadHash, subject }));
    return c.json({ data: { received: true, ...(result === 'duplicate' ? { duplicate: true } : {}) } });
  });

  return h;
}
