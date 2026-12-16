import { normalizeEmail } from '../domain/email-address';
import { createAccessKeySource, verifyHostedAccess, type AccessKeySource } from './access-keys';
import { hostedConfig, type HostedConfig } from './hosted-config';
import { createLiveTransport, type ProviderTransport } from './oauth-provider';
import { createResendSender } from './resend';
import type { MailSender } from './mailer';
import type { RelyingParty } from './staff-webauthn';
import { createSiteverifyTurnstile, type TurnstileVerifier } from './turnstile';

// Composition of the hosted adapters from a validated HostedConfig (Phase 14). Default OFF:
// anything short of a fully valid preview configuration returns null and constructs nothing.
// Construction performs no network call.

/** One source per isolate (workerd passes the same env object to every request), or its key cache and cooldown never apply. */
const accessKeySources = new WeakMap<object, AccessKeySource>();

export interface HostedParts {
  config: Extract<HostedConfig, { mode: 'hosted' }>;
  relyingParty: RelyingParty;
  mailer: MailSender;
  turnstile: TurnstileVerifier;
  oauth: { transport: ProviderTransport; clients: { google: { clientId: string; clientSecret: string }; discord: { clientId: string; clientSecret: string } } };
  recipients: (email: string) => boolean;
  resendWebhookSecret: string;
  accessKeys: AccessKeySource;
  verifyAccess: (request: Request, nowMs: number) => Promise<boolean>;
}

export function hostedParts(env: unknown, deps: { fetchImpl: typeof fetch; now?: () => number }): HostedParts | null {
  const config = hostedConfig(env);
  if (config.mode !== 'hosted') return null;
  const e = env as Record<string, string>;
  const accessKeys = accessKeySources.get(e)
    ?? createAccessKeySource({ teamDomain: config.access.teamDomain, fetchImpl: deps.fetchImpl, now: deps.now ?? Date.now });
  accessKeySources.set(e, accessKeys);
  return {
    config,
    relyingParty: { rpId: config.rpId, origin: config.origin, rpName: config.rpName },
    mailer: createResendSender({ apiKey: e.EMAIL_API_KEY!, from: config.email.from, origin: config.origin, fetchImpl: deps.fetchImpl }),
    turnstile: createSiteverifyTurnstile({ secret: e.TURNSTILE_SECRET_KEY!, fetchImpl: deps.fetchImpl }),
    oauth: {
      transport: createLiveTransport(deps.fetchImpl),
      clients: {
        google: { clientId: config.googleClientId, clientSecret: e.GOOGLE_CLIENT_SECRET! },
        discord: { clientId: config.discordClientId, clientSecret: e.DISCORD_CLIENT_SECRET! },
      },
    },
    // Hosted recipients must be normalised real addresses; the synthetic domain is never mailed.
    recipients: (email) => normalizeEmail(email) === email && !email.endsWith('@example.invalid'),
    resendWebhookSecret: e.RESEND_WEBHOOK_SECRET!,
    accessKeys,
    verifyAccess: (request, nowMs) => verifyHostedAccess(request, config.access, accessKeys, nowMs),
  };
}
