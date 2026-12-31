import { createApp } from '../../../src/app';
import type { Bindings } from '../../../src/lib/config';
import { identityRoutes } from '../../../src/identity/routes';
import { accountRoutes } from '../../../src/identity/account';
import { oauthCallbackRoutes } from '../../../src/identity/oauth-callback';
import { staffRouter } from '../../../src/identity/staff';
import type { IdentityRuntime } from '../../../src/identity/runtime';
import { authPageRoute } from '../../../src/routes/auth-page';
import { readIdentityCookie, SESSION_COOKIE } from '../../../src/lib/session-cookie';
import { deriveIdentityKeys, tokenDigest, sha256Hex } from '../../../src/lib/identity-crypto';
import { createCaptureMailer } from '../../../src/lib/mailer';
import { createMockTurnstile } from '../../../src/lib/turnstile';
import { publishAllLegal, publishLegal } from './legal-fixtures';
import { staffAccessFixture } from '../staff-access-fixture';
import { mockAuthorizationServer } from './mock-oauth';
import { createCommerceSessionResolver } from '../../../src/lib/commerce-auth';
import { commerceRoutes } from '../../../src/routes/store-commerce';
import { webhookTebexRoutes } from '../../../src/routes/webhooks-tebex';

const origin = 'http://localhost:8787';
const rule = { windowSeconds: 60, cap: 200 };
const oauthLimits = { source: rule, action: rule, daily: { windowSeconds: 86400, cap: 500 } };
let offset = 0;
// Synthetic values for the local payment rehearsal. The mock adapter never contacts Tebex.
const shop = { COMMERCE_ENABLED: 'enabled', TEBEX_SECRET_KEY: 'synthetic-lab', TEBEX_WEBHOOK_SECRET: 'synthetic-lab-webhook', TEBEX_USE_MOCK: 'true' };
const webhook = createApp({ register: a => a.route('/api/v2/webhooks', webhookTebexRoutes()) });
const clock = () => new Date(Date.now() + offset);

async function adapters(db: D1Database) {
  const keys = await deriveIdentityKeys(crypto.getRandomValues(new Uint8Array(32)), 'development');
  const access = await staffAccessFixture();
  const provider = await mockAuthorizationServer({ now: clock });
  const mailer = createCaptureMailer({ origin, capacity: 500 });
  if (!await db.prepare('SELECT 1 FROM consent_documents LIMIT 1').first()) {
    const at = clock();
    await publishAllLegal(db, 'local.1', at, { synthetic: true });
  }
  return { keys, access, provider, mailer };
}

// No route to issue sessions or grant staff roles. The local runner alone drains the outbox.
export function localWorker(files: Record<string,string>) {
  let state: ReturnType<typeof adapters> | undefined;
  let interrupted = false;
  let providers = true;
  return {
    async fetch(request: Request, env: Bindings & { LAB_CONTROL?: string }, ctx: ExecutionContext) {
      const url = new URL(request.url);
      const db = env.DB;
      if (!db || env.ENVIRONMENT !== 'development' || env.SITE_ORIGIN !== origin || url.origin !== origin)
        return new Response(null, { status: 404 });
      const { keys, access, provider, mailer } = await (state ??= adapters(db));
      if (env.LAB_CONTROL && request.headers.get('x-lab-control') === env.LAB_CONTROL && request.method === 'POST') {
        if (url.pathname === '/api/_lab/expire') {
          offset += 31 * 60000;
          return Response.json(true);
        }
        if (url.pathname === '/api/_lab/disable') {
          providers = false;
          return Response.json(true);
        }
        if (url.pathname === '/api/_lab/terms') {
          const at = clock();
          await publishLegal(db, 'terms', 'terms.updated', at, at, { synthetic: true });
          return Response.json(true);
        }
        if (url.pathname === '/api/_lab/mail') return Response.json(mailer.drain(), { headers: { 'Cache-Control': 'no-store' } });
        if (url.pathname === '/api/_lab/sell') {
          const { slug, minor } = await request.json<{ slug: string; minor: number }>();
          const id = 'lab-' + slug;
          await db.batch([
            db.prepare(`INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at) VALUES (?, ?, ?, ?, 'USD', ?)`)
              .bind(id, slug, minor, minor, clock().toISOString()),
            db.prepare('INSERT INTO product_packages (product_id, package_id) SELECT id, ? FROM products WHERE slug = ?').bind(id, slug),
          ]);
          return Response.json(id);
        }
        // Signs an event exactly as Tebex documents it and sends it through the real webhook route.
        if (url.pathname === '/api/_lab/tebex') {
          const body = await request.text();
          const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(shop.TEBEX_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
          const mac = new Uint8Array(await crypto.subtle.sign('HMAC', secret, new TextEncoder().encode(await sha256Hex(body))));
          const sent = await webhook.fetch(new Request(origin + '/api/v2/webhooks/tebex', { method: 'POST', body, headers: {
            'cf-connecting-ip': '18.209.80.3', 'x-signature': Array.from(mac, b => b.toString(16).padStart(2, '0')).join('') } }), { ...env, ...shop }, ctx);
          return Response.json(sent.status);
        }
        if (url.pathname === '/api/_lab/interrupt') {
          interrupted = !interrupted;
          return Response.json(interrupted);
        }
      }
      const challengeTime = clock().toISOString();
      const rt: IdentityRuntime = {
        db, keys, origin, environment: 'development', clock, mailer,
        defer: task => ctx.waitUntil(task()),
        features: { signup: true, magicLink: true, google: providers, discord: providers, oauthLink: false },
        oauth: provider.runtime,
        turnstile: createMockTurnstile(({ token }) => {
          const [action, nonce] = token.split(':');
          return { success: !!nonce && /^[a-f0-9-]{36}$/.test(nonce), action, hostname: 'localhost', challenge_ts: challengeTime };
        }),
        limits: { source: rule, action: rule, account: rule, emailTarget: [rule], mail: [rule],
          recovery: { target: [rule], global: [rule] }, oauth: { start: oauthLimits, callback: oauthLimits } },
        proofs: { signupTtlMs: 1800000, loginTtlMs: 900000 },
      };
      const app = createApp({ storeOpen: () => true, register(a) {
        // Customer lookup deliberately excludes staff. A background customer tab must
        // not clear the rotated staff cookie as stale, or attempt to downgrade it.
        a.use('/api/v2/auth/*', async (c,next) => {
          const digest = await tokenDigest(readIdentityCookie(c.req.header('Cookie'), SESSION_COOKIE));
          const at = clock().toISOString();
          if (digest && await db.prepare(`SELECT 1 FROM sessions WHERE token_hash=? AND kind='staff'
            AND revoked_at IS NULL AND idle_expires_at>? AND absolute_expires_at>?`).bind(digest,at,at).first())
            return c.json({ error:{ code:403, type:'staff_session', message:'Return to staff access.' } },403);
          await next();
        });
        a.route('/api/v2/auth', identityRoutes(() => rt));
        a.route('/api/v2/account', accountRoutes(() => rt));
        a.route('/api/v2', commerceRoutes(createCommerceSessionResolver(() => rt, () => rt,
          () => ({ environment: 'development', loopback: true, access: access.policy }))));
        a.route('/auth', oauthCallbackRoutes(() => rt));
        a.route('/', staffRouter({ environment: 'development', loopback: true, db, keys, access: access.policy, clock }));
        authPageRoute(a, files);
      } });
      const headers = new Headers(request.headers);
      headers.delete('cf-access-jwt-assertion');
      if (!interrupted && url.pathname.startsWith('/api/v2/admin/'))
        headers.set('cf-access-jwt-assertion', await access.assertion(Date.now()));
      const response = await app.fetch(new Request(request, { headers }), { ...env, ...shop }, ctx);
      // The mock basket page is outside this machine, so the lab stands in for it.
      if (url.pathname === '/api/v2/store/checkout' && response.ok) {
        const { data } = await response.json<{ data: { orderRef: string } }>();
        return Response.json({ data: { ...data, checkoutUrl: origin + '/account/checkout?ref=' + data.orderRef + '&status=complete' } }, response);
      }
      // Substitute only the synthetic authorization server. The real start transaction,
      // PKCE, signed exchange, callback and mailbox proof still run in the Worker.
      const match = /^\/api\/v2\/auth\/oauth\/(google|discord)\/start$/.exec(url.pathname);
      if (match && response.ok) {
        const { data } = await response.json<{ data: { authorizationUrl: string } }>();
        const { url: callback } = await provider.approve(data.authorizationUrl, {
          subject: match[1] === 'google' ? '123456789012345678901' : '123456789012345678',
          email: match[1] + '@example.invalid', emailVerified: true,
        });
        return Response.json({ data: { authorizationUrl: callback } }, { headers: response.headers });
      }
      return response;
    },
  };
}
