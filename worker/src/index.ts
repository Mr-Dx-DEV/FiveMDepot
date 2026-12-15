/**
 * FiveMDepot Worker entry point.
 *
 * Static pages, CSS, JS and images are served by Workers static assets (dist/public) without
 * invoking this code. Only paths listed in `assets.run_worker_first` (currently /api/*) reach it.
 *
 * Hosted identity routes (Phase 15B): mounted only when the preview environment has a valid
 * HostedConfig. In development and production, hostedParts returns null and all hosted routes
 * answer 404. The scheduled export calls the count-only identity maintenance under the same guard.
 */
import { createApp } from './app';
import type { Bindings } from './lib/config';
import { createHostedRuntimeFactory, resolveHostedRuntime, hostedProviderEnabled } from './lib/hosted-identity-factory';
import { identityRoutes } from './identity/routes';
import { accountRoutes } from './identity/account';
import { oauthCallbackRoutes } from './identity/oauth-callback';
import { hostedWebhookRoutes } from './identity/hosted-webhook';
import { createHostedScheduledHandler } from './identity/hosted-scheduled';

const hostedFactory = createHostedRuntimeFactory();

const app = createApp({
  register(a) {
    // Identity and account routes — resolve to 404 outside a valid preview configuration.
    a.route('/api/v2/auth', identityRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    a.route('/api/v2/account', accountRoutes(hostedFactory, resolveHostedRuntime));
    // OAuth callbacks: browser-navigated GET, no Origin header; authenticated by state token.
    a.route('/auth', oauthCallbackRoutes(hostedFactory, resolveHostedRuntime, hostedProviderEnabled));
    // Resend delivery-status webhook.
    a.route('/api/v2/webhooks', hostedWebhookRoutes());
  },
});

export default {
  fetch: app.fetch,
  scheduled: createHostedScheduledHandler(),
} satisfies ExportedHandler<Bindings>;
