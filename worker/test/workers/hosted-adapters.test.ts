import { describe, expect, it } from 'vitest';
import { createAccessKeySource, verifyHostedAccess } from '../../src/lib/access-keys';
import { base64urlEncode } from '../../src/lib/identity-crypto';
import { createLiveTransport, DISCORD_ME, PROVIDER_METADATA } from '../../src/lib/oauth-provider';
import { createSiteverifyTurnstile, verifyTurnstile } from '../../src/lib/turnstile';

const enc = new TextEncoder();
const json = (v: unknown, status = 200, type = 'application/json') => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status, headers: { 'content-type': type } });

describe('Turnstile Siteverify adapter', () => {
  const secret = 's'.repeat(40);
  const now = new Date('2026-12-16T10:00:00.000Z');
  const expected = { hostname: 'auth-preview.fivemdepot.com', action: 'signup', now };
  const answer = (over: Record<string, unknown> = {}) => ({ success: true, hostname: expected.hostname, action: 'signup', challenge_ts: '2026-12-16T09:59:00.000Z', ...over });
  function verifier(respond: (init: RequestInit) => Response | Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    const v = createSiteverifyTurnstile({ secret, fetchImpl: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return respond(init); }) as unknown as typeof fetch });
    return { v, calls };
  }
  const run = (v: ReturnType<typeof verifier>['v'], over: Partial<Parameters<typeof verifyTurnstile>[1]> = {}) =>
    verifyTurnstile(v, { token: 'tok', remoteIp: '203.0.113.9', idempotencyKey: crypto.randomUUID(), ...over }, expected);

  it('posts the fixed endpoint with the secret in the body only, and passes a fresh matching answer', async () => {
    const { v, calls } = verifier(() => json(answer()));
    expect(await run(v)).toBe('pass');
    expect(calls[0]!.url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(calls[0]!.init.redirect).toBe('manual');
    const body = new URLSearchParams(String(calls[0]!.init.body));
    expect(body.get('secret')).toBe(secret);
    expect(body.get('response')).toBe('tok');
    expect(body.get('remoteip')).toBe('203.0.113.9');
    expect(calls[0]!.url).not.toContain(secret);
    expect(v.transport).toBe('siteverify');
  });

  it('fails closed for every refusal, wrong binding, stale answer, bad status or transport fault', async () => {
    const cases: [string, () => Response | Promise<Response>][] = [
      ['denied', () => json(answer({ success: false, 'error-codes': ['invalid-input-response'] }))],
      ['hostname', () => json(answer({ hostname: 'fivemdepot.com' }))],
      ['action', () => json(answer({ action: 'login' }))],
      ['stale', () => json(answer({ challenge_ts: '2026-12-16T09:50:00.000Z' }))],
      ['future', () => json(answer({ challenge_ts: '2026-12-16T10:05:00.000Z' }))],
      ['500', () => json(answer(), 500)],
      ['html', () => json('<html>', 200, 'text/html')],
      ['not json', () => json('nope')],
      ['oversize', () => json('{"x":"' + 'a'.repeat(5000) + '"}')],
      ['throw', () => { throw new Error('network'); }],
      ['array', () => json([])],
    ];
    for (const [name, respond] of cases) expect(await run(verifier(respond).v), name).toBe('fail');
    expect(await run(verifier(() => json(answer())).v, { token: '' })).toBe('fail');
    expect(() => createSiteverifyTurnstile({ secret: 'short', fetchImpl: fetch })).toThrow();
  });
});

describe('live OAuth transport', () => {
  it('permits only the four pinned provider URLs and forbids redirects', async () => {
    const seen: RequestInit[] = [];
    const t = createLiveTransport((async (_url: string, init: RequestInit) => { seen.push(init); return json({}); }) as unknown as typeof fetch);
    expect(t.kind).toBe('live');
    for (const url of [PROVIDER_METADATA.google.token_endpoint!, PROVIDER_METADATA.google.jwks_uri!, PROVIDER_METADATA.discord.token_endpoint!, DISCORD_ME]) {
      await t.fetch(url, {} as never);
    }
    expect(seen).toHaveLength(4);
    expect(seen.every((i) => i.redirect === 'manual')).toBe(true);
    for (const url of ['https://evil.example.com/token', 'http://oauth2.googleapis.com/token', 'https://oauth2.googleapis.com.evil.com/token',
      'https://discord.com/api/v10/users/@me/guilds', 'https://accounts.google.com/o/oauth2/v2/auth', 'https://oauth2.googleapis.com/tokeninfo']) {
      await expect(t.fetch(url, {} as never), url).rejects.toThrow('provider url refused');
    }
    expect(seen).toHaveLength(4);
  });

  it('refuses an oversized provider response', async () => {
    const t = createLiveTransport((async () => new Response('x', { headers: { 'content-length': '70000' } })) as unknown as typeof fetch);
    await expect(t.fetch(DISCORD_ME, {} as never)).rejects.toThrow('too large');
  });

  it('refuses every answer but 200, including the real 3xx that workerd returns for redirect manual', async () => {
    for (const status of [201, 301, 302, 307, 400, 401, 500]) {
      const t = createLiveTransport((async () => new Response(null, { status, headers: { location: 'https://evil.example.com/' } })) as unknown as typeof fetch);
      await expect(t.fetch(DISCORD_ME, {} as never), String(status)).rejects.toThrow('provider status refused');
    }
  });
});

describe('Cloudflare Access verification (hosted)', () => {
  const team = 'fivemdepot.cloudflareaccess.com';
  const cfg = { issuer: 'https://' + team, audience: 'a'.repeat(64), ownerSubject: 'owner-subject-0001' };
  const T = Date.UTC(2026, 11, 16, 10, 0, 0);
  const sec = Math.floor(T / 1000);
  async function rsa() {
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey) as JsonWebKey;
    return { priv: pair.privateKey, jwk };
  }
  async function token(priv: CryptoKey, kid: string, claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) {
    const h = base64urlEncode(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid, ...header })));
    const p = base64urlEncode(enc.encode(JSON.stringify({
      type: 'app', iss: cfg.issuer, sub: cfg.ownerSubject, aud: [cfg.audience], iat: sec - 10, nbf: sec - 10, exp: sec + 600, ...claims,
    })));
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', priv, enc.encode(h + '.' + p)));
    return `${h}.${p}.${base64urlEncode(sig)}`;
  }
  const req = (jwt?: string) => new Request('https://auth-preview.fivemdepot.com/api/v2/admin/session', jwt ? { headers: { 'Cf-Access-Jwt-Assertion': jwt } } : {});
  function source(sets: { kid: string; jwk: JsonWebKey }[][], clock: { t: number }) {
    let i = 0;
    const calls: string[] = [];
    const src = createAccessKeySource({
      teamDomain: team, now: () => clock.t,
      fetchImpl: (async (url: string) => {
        calls.push(url);
        const set = sets[Math.min(i++, sets.length - 1)];
        if (!set) return json('down', 503);
        return json({ keys: set.map(({ kid, jwk }) => ({ kid, kty: 'RSA', alg: 'RS256', n: jwk.n, e: jwk.e })) });
      }) as unknown as typeof fetch,
    });
    return { src, calls };
  }

  it('does not deny concurrent cold-start requests, then honours the cooldown', async () => {
    const k = await rsa();
    const clock = { t: T };
    const { src, calls } = source([[{ kid: 'k1', jwk: k.jwk }]], clock);
    const jwt = await token(k.priv, 'k1');
    expect(await Promise.all([1, 2, 3].map(() => verifyHostedAccess(req(jwt), cfg, src, T)))).toEqual([true, true, true]);
    const spent = calls.length;
    expect(await verifyHostedAccess(req(jwt), cfg, src, T)).toBe(true);
    expect(calls).toHaveLength(spent);

    const down = source([], clock);
    expect(await verifyHostedAccess(req(jwt), cfg, down.src, T)).toBe(false);
    expect(await verifyHostedAccess(req(jwt), cfg, down.src, T)).toBe(false);
    expect(down.calls).toHaveLength(1);
  });

  it('accepts only an exactly valid owner assertion', async () => {
    const k = await rsa();
    const clock = { t: T };
    const { src, calls } = source([[{ kid: 'k1', jwk: k.jwk }]], clock);
    expect(await verifyHostedAccess(req(await token(k.priv, 'k1')), cfg, src, T)).toBe(true);
    expect(calls).toEqual([`https://${team}/cdn-cgi/access/certs`]);
    const bad: Record<string, unknown>[] = [
      { iss: 'https://evil.cloudflareaccess.com' }, { aud: ['b'.repeat(64)] }, { sub: 'someone-else' }, { exp: sec - 1 }, { nbf: sec + 60 }, { iat: sec + 60 },
      { type: 'service' }, { common_name: 'service-token' }, { aud: [] },
    ];
    for (const claims of bad) expect(await verifyHostedAccess(req(await token(k.priv, 'k1', claims)), cfg, src, T), JSON.stringify(claims)).toBe(false);
    const good = await token(k.priv, 'k1');
    const [h, p, s] = good.split('.');
    expect(await verifyHostedAccess(req(`${h}.${p}.${s!.slice(0, -2)}AA`), cfg, src, T)).toBe(false);
    expect(await verifyHostedAccess(req(`${base64urlEncode(enc.encode('{"alg":"none","typ":"JWT","kid":"k1"}'))}.${p}.`), cfg, src, T)).toBe(false);
    expect(await verifyHostedAccess(req(await token(k.priv, 'k1', {}, { alg: 'HS256' })), cfg, src, T)).toBe(false);
    expect(await verifyHostedAccess(req(), cfg, src, T)).toBe(false);
    expect(await verifyHostedAccess(req('x.y'), cfg, src, T)).toBe(false);
    expect(await verifyHostedAccess(req(good), { ...cfg, issuer: 'https://localhost' }, src, T)).toBe(false);
    // A different key under the same kid fails.
    const other = await rsa();
    expect(await verifyHostedAccess(req(await token(other.priv, 'k1')), cfg, src, T)).toBe(false);
  });

  it('refreshes once on key rotation, respects the cooldown and fails closed when keys disappear', async () => {
    const a = await rsa();
    const b = await rsa();
    const clock = { t: T };
    const { src, calls } = source([[{ kid: 'k1', jwk: a.jwk }], [{ kid: 'k2', jwk: b.jwk }], [{ kid: 'k2', jwk: b.jwk }]], clock);
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, src, T)).toBe(true);
    // Unknown kid inside the cooldown does not trigger another fetch.
    expect(await verifyHostedAccess(req(await token(b.priv, 'k2')), cfg, src, T)).toBe(false);
    expect(calls).toHaveLength(1);
    clock.t += 61_000;
    expect(await verifyHostedAccess(req(await token(b.priv, 'k2', { iat: sec + 50, nbf: sec + 50, exp: sec + 900 })), cfg, src, T + 61_000)).toBe(true);
    expect(calls).toHaveLength(2);
    // The retired key no longer verifies after rotation.
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, src, T + 61_000)).toBe(false);
  });

  it('fails closed when the certs endpoint is down, malformed or stale beyond the window', async () => {
    const a = await rsa();
    const down = { t: T };
    const downSrc = createAccessKeySource({ teamDomain: team, now: () => down.t, fetchImpl: (async () => json('x', 503)) as unknown as typeof fetch });
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, downSrc, T)).toBe(false);
    const bad = createAccessKeySource({ teamDomain: team, now: () => down.t, fetchImpl: (async () => json({ keys: [{ kid: 'k1', kty: 'EC' }] })) as unknown as typeof fetch });
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, bad, T)).toBe(false);
    const fetchThrows = createAccessKeySource({ teamDomain: team, now: () => down.t, fetchImpl: (async () => { throw new Error('x'); }) as unknown as typeof fetch });
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, fetchThrows, T)).toBe(false);
    // Good keys, then outage for more than an hour: nothing verifies.
    let up = true;
    const clock = { t: T };
    const flaky = createAccessKeySource({
      teamDomain: team, now: () => clock.t,
      fetchImpl: (async () => (up ? json({ keys: [{ kid: 'k1', kty: 'RSA', n: a.jwk.n, e: a.jwk.e }] }) : json('x', 503))) as unknown as typeof fetch,
    });
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1')), cfg, flaky, T)).toBe(true);
    up = false;
    clock.t += 30 * 60_000;
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1', { exp: sec + 7200 })), cfg, flaky, clock.t)).toBe(true); // stale but inside the window
    clock.t += 31 * 60_000;
    expect(await verifyHostedAccess(req(await token(a.priv, 'k1', { exp: sec + 7200 })), cfg, flaky, clock.t)).toBe(false);
    expect(() => createAccessKeySource({ teamDomain: 'evil.example.com', fetchImpl: fetch, now: Date.now })).toThrow();
  });
});
