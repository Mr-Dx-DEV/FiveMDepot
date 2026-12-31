/**
 * Entry point of the named preview Worker only (fivemdepot-preview, env.preview in wrangler.jsonc).
 * It holds all hosted identity code; the production entry (index.ts) imports none of it.
 *
 *   - Outside ENVIRONMENT=preview every request is refused (503).
 *   - Without a complete hosted configuration every identity page and API answers 404.
 *   - The page files are bundled into this Worker and are never public static assets.
 */
import { createApp } from './app';
import type { Bindings } from './lib/config';
import { createHostedRuntimeFactory, resolveHostedRuntime, hostedProviderEnabled } from './lib/hosted-identity-factory';
import { identityRoutes } from './identity/routes';
import { accountRoutes } from './identity/account';
import { oauthCallbackRoutes } from './identity/oauth-callback';
import { hostedPages, hostedStaff } from './identity/hosted-pages';
import { hostedWebhookRoutes } from './identity/hosted-webhook';
import { createHostedScheduledHandler } from './identity/hosted-scheduled';
import { commerceRoutes } from './routes/store-commerce';
import { webhookTebexRoutes } from './routes/webhooks-tebex';
import { createCommerceSessionResolver } from './lib/commerce-auth';
import { storeIsOpen } from './lib/commerce-config';
import { hostedParts } from './lib/hosted-runtime';
import pages from '../../dist/hosted-pages.json';

const hostedFactory = createHostedRuntimeFactory();
// Staff commerce requests pass the same Access check as the staff page.
const commerceSessions = createCommerceSessionResolver(hostedFactory, resolveHostedRuntime, (c) => {
  const parts = hostedParts(c.env, { fetchImpl: fetch });
  return parts && { environment: 'preview', rp: parts.relyingParty, access: parts.verifyAccess };
});

const app = createApp({
  // Buying needs an account, so both parts must be configured.
  storeOpen: (env) => storeIsOpen(env) && hostedParts(env, { fetchImpl: fetch }) !== null,
  register(a) {
    hostedStaff(a, hostedFactory);
    a.route('/api/v2/auth', identityRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    a.route('/api/v2/account', accountRoutes(hostedFactory, resolveHostedRuntime));
    // Browser-navigated GET without an Origin header: authenticated by the state token.
    a.route('/auth', oauthCallbackRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    a.route('/api/v2/webhooks', hostedWebhookRoutes());
    a.route('/api/v2', commerceRoutes(commerceSessions));
    a.route('/api/v2/webhooks', webhookTebexRoutes());
    hostedPages(a, pages, hostedFactory);
  },
});

export default {
  fetch(request, env, ctx) {
    if (env.ENVIRONMENT !== 'preview') return new Response('Service unavailable', { status: 503 });
    return app.fetch(request, env, ctx);
  },
  scheduled: createHostedScheduledHandler(),
} satisfies ExportedHandler<Bindings>;
