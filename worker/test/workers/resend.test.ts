import { beforeAll, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { applyD1Migrations } from 'cloudflare:test';
import { createResendSender, processResendWebhook, verifyResendSignature } from '../../src/lib/resend';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { proofLink, type MailMessage } from '../../src/lib/mailer';
import { db, testEnv } from './support/identity-fixtures';

const origin = 'https://auth-preview.fivemdepot.com';
const apiKey = 'k'.repeat(40);
const secretBytes = crypto.getRandomValues(new Uint8Array(32));
const secret = 'whsec_' + btoa(String.fromCharCode(...secretBytes));
const enc = new TextEncoder();
const message = (over: Partial<MailMessage> = {}): MailMessage => ({
  to: 'person@gmail.com', template: 'magic-link', link: proofLink(origin, 'magic-link', 'A'.repeat(43)), idempotencyKey: crypto.randomUUID(), ...over,
});
type Call = { url: string; init: RequestInit };
function fake(status: number | 'throw') {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (status === 'throw') throw new Error('boom: ' + apiKey);
    return new Response('{"id":"x"}', { status });
  }) as unknown as typeof fetch;
  return { calls, sender: createResendSender({ apiKey, from: 'no-reply@dev-mail.fivemdepot.com', origin, fetchImpl }) };
}

async function sign(body: string, opts: { id?: string; ts?: number; key?: Uint8Array } = {}) {
  const id = opts.id ?? 'msg_' + crypto.randomUUID();
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey('raw', opts.key ?? secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${id}.${ts}.${body}`)));
  return new Headers({ 'svix-id': id, 'svix-timestamp': ts, 'svix-signature': 'v1,' + btoa(String.fromCharCode(...sig)) });
}

describe('Resend sender', () => {
  it('posts once to the fixed endpoint with idempotency, tag and no leaked secrets', async () => {
    const { calls, sender } = fake(200);
    const m = message();
    expect(await sender.send(m)).toBe('sent');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers['idempotency-key']).toBe(m.idempotencyKey);
    expect(headers.authorization).toBe('Bearer ' + apiKey);
    expect(calls[0]!.init.redirect).toBe('manual');
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body).toMatchObject({ from: 'no-reply@dev-mail.fivemdepot.com', to: ['person@gmail.com'], tags: [{ name: 'delivery_id', value: m.idempotencyKey }] });
    expect(body.subject).not.toMatch(/^\[Dev\]/);
  });

  it('maps definite refusals to rejected and every uncertain outcome to unknown, never retrying', async () => {
    for (const status of [400, 401, 403, 422, 429]) {
      const { calls, sender } = fake(status);
      expect(await sender.send(message()), String(status)).toBe('rejected');
      expect(calls).toHaveLength(1);
    }
    for (const status of [409, 500, 502, 503, 302, 204, 'throw'] as const) {
      const { calls, sender } = fake(status);
      expect(await sender.send(message()), String(status)).toBe('unknown');
      expect(calls).toHaveLength(1);
    }
  });

  it('refuses synthetic, malformed or off-origin messages before any network call', async () => {
    const { calls, sender } = fake(200);
    for (const m of [message({ to: 'a@example.invalid' }), message({ to: 'Person@Gmail.com' }), message({ idempotencyKey: 'not-a-uuid' }),
      message({ link: proofLink('https://evil.example.com', 'magic-link', 'A'.repeat(43)) }), message({ link: undefined }),
      message({ template: 'new-sign-in', link: proofLink(origin, 'magic-link', 'A'.repeat(43)) })]) {
      expect(await sender.send(m)).toBe('rejected');
    }
    expect(calls).toHaveLength(0);
    expect(() => createResendSender({ apiKey: 'short', from: 'a@dev-mail.fivemdepot.com', origin, fetchImpl: fetch })).toThrow();
    expect(() => createResendSender({ apiKey, from: 'a@example.invalid', origin, fetchImpl: fetch })).toThrow();
  });
});

describe('Resend webhook', () => {
  const body = (type: string, id: string) => JSON.stringify({ type, data: { tags: [{ name: 'delivery_id', value: id }] } });
  const post = async (text: string, headers?: Headers, now = new Date()) =>
    processResendWebhook(db, { rawBody: enc.encode(text), headers: headers ?? await sign(text), secret, now });
  const stateOf = (id: string) => db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(id).first<string>('state');
  async function row(state: 'pending' | 'held' = 'pending') {
    const id = crypto.randomUUID();
    const held = state === 'held';
    await deliveryStatement(db, { id, template: held ? 'deletion-scheduled' : 'magic-link', mailClass: held ? 'critical' : 'routine', userId: held ? crypto.randomUUID() : null, state }, new Date()).run();
    return id;
  }
  beforeAll(async () => { await applyD1Migrations(db, testEnv.TEST_MIGRATIONS); void env; });

  it('verifies signatures strictly', async () => {
    const text = body('email.delivered', crypto.randomUUID());
    const raw = enc.encode(text);
    const now = Date.now();
    expect(await verifyResendSignature(raw, await sign(text), secret, now)).toBe(true);
    expect(await verifyResendSignature(enc.encode(text + ' '), await sign(text), secret, now)).toBe(false);
    expect(await verifyResendSignature(raw, await sign(text, { key: crypto.getRandomValues(new Uint8Array(32)) }), secret, now)).toBe(false);
    expect(await verifyResendSignature(raw, await sign(text, { ts: Math.floor(now / 1000) - 301 }), secret, now)).toBe(false);
    expect(await verifyResendSignature(raw, await sign(text, { ts: Math.floor(now / 1000) + 301 }), secret, now)).toBe(false);
    expect(await verifyResendSignature(raw, new Headers(), secret, now)).toBe(false);
    const h = await sign(text);
    h.set('svix-signature', 'v2,' + h.get('svix-signature')!.slice(3));
    expect(await verifyResendSignature(raw, h, secret, now)).toBe(false);
    const rotated = await sign(text);
    rotated.set('svix-signature', 'v1,AAAA ' + rotated.get('svix-signature')!);
    expect(await verifyResendSignature(raw, rotated, secret, now)).toBe(true);
    expect(await verifyResendSignature(new Uint8Array(70_000), await sign(text), secret, now)).toBe(false);
    expect(await verifyResendSignature(raw, await sign(text), 'whsec_!!!', now)).toBe(false);
  });

  it('reconciles forward only, ignores replays, unknown ids and events, and answers uniformly', async () => {
    const id = await row();
    expect(await post(body('email.delivery_delayed', id))).toEqual({ status: 200, applied: true });
    expect(await stateOf(id)).toBe('delayed');
    expect(await post(body('email.delivered', id))).toEqual({ status: 200, applied: true });
    expect(await stateOf(id)).toBe('accepted');
    // Replay and late backwards events change nothing.
    expect(await post(body('email.delivered', id))).toEqual({ status: 200, applied: false });
    expect(await post(body('email.delivery_delayed', id))).toEqual({ status: 200, applied: false });
    expect(await stateOf(id)).toBe('accepted');
    // A later bounce is a legitimate forward move; a complaint after rejection is not.
    expect(await post(body('email.bounced', id))).toEqual({ status: 200, applied: true });
    expect(await post(body('email.complained', id))).toEqual({ status: 200, applied: false });
    expect(await stateOf(id)).toBe('rejected');
    // Unknown id, unknown event, opened/clicked, malformed tag: 200, no change, no existence leak.
    for (const text of [body('email.delivered', crypto.randomUUID()), body('email.opened', id), body('email.clicked', id),
      JSON.stringify({ type: 'email.delivered', data: { tags: { delivery_id: 'nope' } } }), JSON.stringify({ type: 'email.delivered', data: {} })]) {
      expect(await post(text)).toEqual({ status: 200, applied: false });
    }
  });

  it('never moves a held notice and never revives it from a provider event', async () => {
    const id = await row('held');
    expect(await post(body('email.delivered', id))).toEqual({ status: 200, applied: false });
    expect(await stateOf(id)).toBe('held');
    expect(await post(body('email.bounced', id))).toEqual({ status: 200, applied: false });
    expect(await post(body('email.suppressed', id))).toEqual({ status: 200, applied: false });
    expect(await stateOf(id)).toBe('held');
  });

  it('answers 401 for bad signatures before parsing and 400 for signed malformed bodies', async () => {
    const id = await row();
    const text = body('email.delivered', id);
    expect(await post(text, await sign(text, { key: crypto.getRandomValues(new Uint8Array(32)) }))).toEqual({ status: 401 });
    expect(await post('not json')).toEqual({ status: 400 });
    expect(await post('{"type":5}')).toEqual({ status: 400 });
    expect(await stateOf(id)).toBe('pending');
  });
});
