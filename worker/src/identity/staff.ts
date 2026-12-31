import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { intentSchema } from '../domain/staff-policy';
import { clearIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import { denialsLeft, openStaffSession, recordDenial, staffWriteAllowed, type StaffGate } from '../lib/staff-gate';

const body = z.discriminatedUnion('command', [
  z.strictObject({ command: z.enum(['start', 'logout', 'cancel']) }),
  z.strictObject({ command: z.literal('options'), intent: intentSchema }),
  z.strictObject({ command: z.literal('finish'), intent: intentSchema, registration: z.unknown().optional(), assertion: z.unknown().optional() }),
  z.strictObject({ command: z.literal('recover'), code: z.string().min(1).max(128) }),
]);

// Test mount (development) or hosted preview mount. Origin and environment are fixed independently of Host.
export function staffRouter(service: StaffGate) {
  const app = new Hono();
  app.all('/api/v2/admin/session', async c => {
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    c.header('X-Content-Type-Options', 'nosniff');
    const req = c.req.raw;
    let actor: string | null = null;
    let action = 'ingress';
    let target: string | null = null;
    try {
      if (new URL(req.url).search) throw new Error();
      const session = await openStaffSession(service, req);
      actor = session.actor.uid;
      if (req.method === 'GET') {
        await session.refresh();
        const { kind, state, idleExpiresAt, absoluteExpiresAt } = session.actor;
        const factors = (service.rp || service.loopback) && kind === 'staff' && state === 'active' ? await session.factors() : undefined;
        return c.json({ data: { factors, state: kind === 'customer' ? 'primary' : state, idleExpiresAt, absoluteExpiresAt, csrf: session.csrf } });
      }
      if (req.method !== 'POST' || !/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? '')
        || !staffWriteAllowed(req, session)) throw new Error();
      const raw = await boundedBody(req);
      const input = body.parse(JSON.parse(raw));
      action = 'intent' in input ? input.intent.action : input.command;
      target = 'intent' in input && 'target' in input.intent && input.intent.action !== 'drop-key' ? input.intent.target : actor;
      // No guess of a code or proof is evaluated without room to audit it. Signing out always works.
      if (input.command !== 'logout' && input.command !== 'cancel' && !await denialsLeft(service, req, actor)) return limited(c);
      if (input.command === 'options') return c.json({ data: await session.options(input.intent) });
      if (input.command === 'logout' || input.command === 'cancel') {
        await session.logout();
        c.header('Set-Cookie', clearIdentityCookie(SESSION_COOKIE));
        return c.json({ data: { signedOut: true } });
      }
      const data = input.command === 'finish' ? await session.finish(input.intent, input.registration, input.assertion)
        : input.command === 'recover' ? await session.recover(input.code) : await session.start();
      if ('token' in data) {
        c.header('Set-Cookie', serializeIdentityCookie(SESSION_COOKIE, data.token));
        return c.json({ data: { state: data.state } });
      }
      if ('signedOut' in data) c.header('Set-Cookie', clearIdentityCookie(SESSION_COOKIE));
      return c.json({ data });
    } catch {
      const audit = await recordDenial(service, req, { actor, action, target });
      if (audit === 'unavailable') return c.json({ error: { code: 'unavailable', message: 'Unavailable' } }, 503);
      if (audit === 'limited') return limited(c);
      return c.json({ error: { code: 'denied', message: 'Access denied' } }, 403);
    }
  });
  return app;
}

function limited(c: Context) {
  c.header('Retry-After', '600');
  return c.json({ error: { code: 'rate_limited', message: 'Too many refused requests. Please wait.' } }, 429);
}

async function boundedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('missing body');
  const bytes = new Uint8Array(32768);
  let size = 0;
  for (; ;) {
    const part = await reader.read();
    if (part.done) return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, size));
    if (part.value.length + size > bytes.length) {
      void reader.cancel().catch(() => { });
      throw new Error('body too large');
    }
    bytes.set(part.value, size);
    size += part.value.length;
  }
}
