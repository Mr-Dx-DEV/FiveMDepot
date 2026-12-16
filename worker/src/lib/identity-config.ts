import { z } from 'zod';

// Phase 4B definitions only. No live mode, request-derived defaults or secret values.
export const identityBindings = {
  public: ['GOOGLE_CLIENT_ID', 'DISCORD_CLIENT_ID', 'TURNSTILE_SITE_KEY', 'EMAIL_PROVIDER', 'EMAIL_FROM'],
  secret: ['SESSION_SECRET', 'GOOGLE_CLIENT_SECRET', 'DISCORD_CLIENT_SECRET', 'TURNSTILE_SECRET_KEY', 'EMAIL_API_KEY'],
} as const;

const origin = 'http://localhost:8787';
// Accept a dedicated config object, never an entire Worker env or request.
const local = z.strictObject({
  ENVIRONMENT: z.literal('development'),
  SITE_ORIGIN: z.literal(origin),
  IDENTITY_MODE: z.literal('mock'),
});

export function identityConfig(input: unknown) {
  const enabled = {
    session: false, google: false, discord: false, magicLink: false, password: false,
    customerPasskey: false, staffEnrollment: false, mailDelivery: false, turnstile: false,
  } as const;
  if (!local.safeParse(input).success) return { mode: 'off', enabled } as const;

  return {
    mode: 'mock', enabled, origin,
    session: { hostOnly: true, secure: true, httpOnly: true, sameSite: 'Lax', path: '/' },
    oauth: {
      responseType: 'code', codeChallengeMethod: 'S256',
      google: {
        issuer: 'https://accounts.google.com', scopes: ['openid', 'email'],
        redirectUri: origin + '/auth/google/callback', requireNonce: true, subject: 'sub',
      },
      discord: {
        issuer: 'https://discord.com', scopes: ['identify', 'email'],
        redirectUri: origin + '/auth/discord/callback', requireResponseIssuer: true, subject: 'id',
      },
    },
    email: { transport: 'capture', from: 'no-reply@example.invalid', plannedProvider: 'resend', tracking: false },
    turnstile: { transport: 'mock', hostname: 'localhost', preClearance: false, defaultResult: 'deny' },
    webauthn: { rpId: 'localhost', rpName: 'FiveMDepot Local', expectedOrigin: origin, userVerification: 'required' },
  } as const;
}
