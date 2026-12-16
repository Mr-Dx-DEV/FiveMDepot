import { z } from 'zod';
import { identityConfig } from '../../../src/lib/identity-config';

const message = z.strictObject({
  to: z.string().regex(/^[a-z0-9-]{1,40}@example\.invalid$/),
  template: z.enum(['verify', 'magic-link', 'security-notice']),
});

// Per-test fixtures only. No real tokens, message bodies, logs or network adapters.
export function createIdentityMocks(input: unknown) {
  const config = identityConfig(input);
  if (config.mode !== 'mock') return null;
  const inbox: z.infer<typeof message>[] = [];
  return {
    config,
    google: { clientId: 'google.invalid', sub: 'synthetic-google' },
    discord: { clientId: 'discord.invalid', id: '9007199254740993' },
    turnstile: { outcomes: ['deny', 'pass', 'expired', 'duplicate', 'unavailable'] },
    webauthn: { outcomes: ['cancel', 'wrong-origin', 'missing-uv', 'verified'] },
    capture(input: unknown) {
      const result = message.safeParse(input);
      if (!result.success || inbox.length >= 10) return false;
      inbox.push(result.data);
      return true;
    },
    drain: () => inbox.splice(0),
  };
}
