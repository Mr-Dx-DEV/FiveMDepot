import { Hono } from 'hono';
import type { AppEnv } from '../app';
import { hostedParts } from '../lib/hosted-runtime';
import { processResendWebhook } from '../lib/resend';

// Phase 15B: Resend delivery-status webhook (hosted only). Mounted at /api/v2/webhooks/resend.
// Never reaches this handler in development or production: hostedParts returns null outside preview.

export function hostedWebhookRoutes(fetchImpl?: typeof fetch): Hono<AppEnv> {
  const r = new Hono<AppEnv>();

  r.post('/resend', async (c) => {
    const parts = hostedParts(c.env, { fetchImpl: fetchImpl ?? fetch });
    if (!parts) return c.json({ error: { code: 'not_found', message: 'Not found' } }, 404);

    const db = (c.env as unknown as Record<string, unknown>).DB as D1Database | undefined;
    if (!db) return c.json({ error: { code: 'service_unavailable', message: 'No database' } }, 503);

    const rawBody = new Uint8Array(await c.req.raw.arrayBuffer());
    const result = await processResendWebhook(db, {
      rawBody,
      headers: c.req.raw.headers,
      secret: parts.resendWebhookSecret,
      now: new Date(),
    });

    if (result.status === 401) return c.json({ error: { code: 'unauthorized', message: 'Invalid webhook signature' } }, 401);
    if (result.status === 400) return c.json({ error: { code: 'bad_request', message: 'Malformed webhook body' } }, 400);
    return c.json({ data: { applied: result.status === 200 ? result.applied : false } }, 200);
  });

  return r;
}
