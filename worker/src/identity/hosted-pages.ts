import type { Context } from 'hono';
import type { App, AppEnv } from '../app';
import { ApiError, MESSAGES } from '../lib/errors';
import { resolveHostedRuntime } from '../lib/hosted-identity-factory';
import { hostedParts } from '../lib/hosted-runtime';
import { tokenDigest } from '../lib/identity-crypto';
import { readIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import { authPageRoute } from '../routes/auth-page';
import { executionContext } from './routes';
import type { IdentityRuntimeFactory } from './runtime';
import { staffRouter } from './staff';

// Hosted pages and staff access for the preview Worker only (worker/src/preview.ts). Every path here
// answers 404 unless the complete hosted configuration is valid, exactly like the identity API.

/** Pages of authPageRoute. `/auth/<provider>/callback` is not one: its router has its own gate. */
const PAGE = /^\/(?:auth(?:\.html|\/[^/]*)?|(?:account|staff)(?:\.html|\/.*)?|dashboard(?:\/|\/buyer(?:\.html)?)?)$/;
const TURNSTILE = 'https://challenges.cloudflare.com';
/** Kept in step with SITE_KEY_SLOT in scripts/build-hosted-pages.mjs. */
const SITE_KEY_SLOT = '{{TURNSTILE_SITE_KEY}}';

async function hosted(c: Context<AppEnv>, factory: IdentityRuntimeFactory) {
  const rt = await resolveHostedRuntime(factory, c.env, c.var.config, executionContext(c));
  const parts = rt && hostedParts(c.env, { fetchImpl: fetch });
  return rt && parts ? { rt, parts } : null;
}

export function hostedPages(app: App, files: Record<string, string>, factory: IdentityRuntimeFactory): void {
  app.use('*', async (c, next) => {
    const path = c.req.path;
    if (!PAGE.test(path)) return next();
    const site = await hosted(c, factory);
    if (!site || new URL(c.req.url).origin !== site.rt.origin) return c.notFound();
    if (path.startsWith('/staff') && !await site.parts.verifyAccess(c.req.raw, site.rt.clock().getTime())) return c.notFound();
    await next();
    const policy = c.res.headers.get('Content-Security-Policy');
    if (c.res.status !== 200 || !policy?.includes("script-src 'nonce-")) return;
    const html = (await c.res.text()).replace(SITE_KEY_SLOT, site.parts.config.turnstile.siteKey);
    c.res = new Response(html, c.res);
    // Only the sign-in pages show the widget, so only they may load its script and frame.
    // https://developers.cloudflare.com/turnstile/reference/content-security-policy/
    if (path.startsWith('/auth')) {
      c.res.headers.set('Content-Security-Policy',
        policy.replace(/script-src ('nonce-[^']+')/, `script-src $1 ${TURNSTILE}; frame-src ${TURNSTILE}`));
    }
  });
  authPageRoute(app, files);
}

export function hostedStaff(app: App, factory: IdentityRuntimeFactory): void {
  // The customer session lookup excludes staff. A customer tab left open must not clear the staff
  // cookie as stale, so it is sent back to the staff page instead.
  app.use('/api/v2/auth/*', async (c, next) => {
    const digest = await tokenDigest(readIdentityCookie(c.req.header('Cookie'), SESSION_COOKIE));
    const site = digest && await hosted(c, factory);
    if (site) {
      const at = site.rt.clock().toISOString();
      if (await site.rt.db.prepare(`SELECT 1 FROM sessions WHERE token_hash=? AND kind='staff'
        AND revoked_at IS NULL AND idle_expires_at>? AND absolute_expires_at>?`).bind(digest, at, at).first())
        return c.json({ error: { code: 403, type: 'staff_session', message: 'Return to staff access.' } }, 403);
    }
    await next();
  });
  // staffRouter checks the exact origin, the Access assertion, the session and CSRF on every call.
  app.all('/api/v2/admin/session', async (c) => {
    const site = await hosted(c, factory);
    if (!site) throw new ApiError(404, 'not_found', MESSAGES.notFound);
    const { rt, parts } = site;
    return staffRouter({
      environment: 'preview', rp: parts.relyingParty, db: rt.db, keys: rt.keys, clock: rt.clock, access: parts.verifyAccess,
    }).fetch(c.req.raw);
  });
}
