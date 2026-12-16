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
import pages from '../../dist/hosted-pages.json';

const hostedFactory = createHostedRuntimeFactory();

const app = createApp({
  register(a) {
    hostedStaff(a, hostedFactory);
    a.route('/api/v2/auth', identityRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    a.route('/api/v2/account', accountRoutes(hostedFactory, resolveHostedRuntime));
    // Browser-navigated GET without an Origin header: authenticated by the state token.
    a.route('/auth', oauthCallbackRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    a.route('/api/v2/webhooks', hostedWebhookRoutes());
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
