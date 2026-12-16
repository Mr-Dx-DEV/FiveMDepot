import { securityEventStatement } from '../lib/security-events';
import { relyingParty } from '../lib/staff-webauthn';
import { Hono } from 'hono';
import { z } from 'zod';
import { intentSchema } from '../domain/staff-policy';
import { hmacHex } from '../lib/identity-crypto';
import { BINDING_COOKIE, clearIdentityCookie, readIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import { verifyStaffAccess, type StaffAccessPolicy } from '../lib/staff-access';
import { staffSession, type StaffService } from '../lib/staff-store';

const body = z.discriminatedUnion('command', [
  z.strictObject({ command: z.enum(['start', 'logout', 'cancel']) }),
  z.strictObject({ command: z.literal('options'), intent: intentSchema }),
  z.strictObject({ command: z.literal('finish'), intent: intentSchema, registration: z.unknown().optional(), assertion: z.unknown().optional() }),
  z.strictObject({ command: z.literal('recover'), code: z.string().min(1).max(128) }),
]);

// Test mount (development) or hosted preview mount. Origin and environment are fixed independently of Host.
// `access` is a fixed key policy in tests and the refreshable verifier (lib/access-keys.ts) when hosted.
export function staffRouter(service: StaffService & {
  access: StaffAccessPolicy | ((request: Request, nowMs: number) => Promise<boolean>); environment: 'development' | 'preview';
}) {
  const { access } = service;
  const ingress = typeof access === 'function' ? access
    : (request: Request, nowMs: number) => verifyStaffAccess(request, access, nowMs);
  const app = new Hono();
  app.all('/api/v2/admin/session', async c => {
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    c.header('X-Content-Type-Options', 'nosniff');
    const req = c.req.raw;
    const ip = req.headers.get('cf-connecting-ip') || 'unknown';
    let actor: string | null = null;
    let action = 'ingress';
    let target: string | null = null;
    try {
      const url = new URL(req.url);
      if ((service.environment !== 'development' && service.environment !== 'preview') || url.origin !== relyingParty(service.rp ?? service.loopback).expectedOrigin || url.search
        || (req.headers.has('origin') && req.headers.get('origin') !== url.origin)
        || (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin')
        || !await ingress(req, service.clock().getTime())) throw new Error();
      const cookies = req.headers.get('cookie');
      const session = await staffSession(service, readIdentityCookie(cookies, SESSION_COOKIE) ?? '', readIdentityCookie(cookies, BINDING_COOKIE) ?? '', ip);
      actor = session.actor.uid;
      if (req.method === 'GET') {
        await session.refresh();
        const { kind, state, idleExpiresAt, absoluteExpiresAt } = session.actor;
        const factors = (service.rp || service.loopback) && kind === 'staff' && state === 'active' ? await session.factors() : undefined;
        return c.json({ data: { factors, state: kind === 'customer' ? 'primary' : state, idleExpiresAt, absoluteExpiresAt, csrf: session.csrf } });
      }
      const supplied = req.headers.get('x-csrf-token') ?? '';
      if (req.method !== 'POST' || req.headers.get('origin') !== url.origin || !/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? '')
        || supplied.length !== session.csrf.length || !equal(supplied, session.csrf)) throw new Error();
      const raw = await boundedBody(req);
      const input = body.parse(JSON.parse(raw));
      action = 'intent' in input ? input.intent.action : input.command;
      target = 'intent' in input && 'target' in input.intent && input.intent.action !== 'drop-key' ? input.intent.target : actor;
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
      const id = crypto.randomUUID();
      try {
        await service.db.batch([service.db.prepare(`INSERT INTO activity_log(id,user_id,actor_type,action,entity_type,entity_id,details,ip_hash,created_at)
          VALUES(?,?,'admin',?,'staff',?,?,?,?)`).bind(id, actor, action, target, JSON.stringify({ operation: id, result: 'denied' }),
          await hmacHex(service.keys.rateLimit, 'staff-ip/' + ip), service.clock().toISOString()),
          securityEventStatement(service.db, { event: 'staff.denied', outcome: 'blocked', userId: actor, operationId: id }, service.clock())]);
      } catch {
        return c.json({ error: { code: 'unavailable', message: 'Unavailable' } }, 503);
      }
      return c.json({ error: { code: 'denied', message: 'Access denied' } }, 403);
    }
  });
  return app;
}

function equal(left: string, right: string) {
  let diff = 0;
  for (let i = 0; i < right.length; i++)diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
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
