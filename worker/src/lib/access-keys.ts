import { z } from 'zod';
import { base64urlDecode } from './identity-crypto';
import { validAccessIssuer, verifyStaffAccess, type StaffAccessPolicy } from './staff-access';

// Cloudflare Access verification keys for hosted use (Phase 14). Keys come only from
// https://<team>.cloudflareaccess.com/cdn-cgi/access/certs, are cached briefly, refreshed once
// when an unknown key id appears (rotation) and never trusted from the request. No key, no
// access: every failure is `false` from verifyHostedAccess. Access proves ingress only. It conveys
// no application identity, role, MFA or step-up (see verifyStaffAccess).

const TTL_MS = 10 * 60_000;
const STALE_MS = 60 * 60_000;
const REFRESH_COOLDOWN_MS = 60_000;
const jwks = z.object({
  keys: z.array(z.object({ kid: z.string().min(1).max(128), kty: z.literal('RSA'), alg: z.literal('RS256').optional(), n: z.string().max(1024), e: z.string().max(16) }).passthrough()).min(1).max(20),
});

export interface AccessKeySource {
  keys(wantedKid?: string): Promise<ReadonlyMap<string, CryptoKey>>;
}

export function createAccessKeySource(options: { teamDomain: string; fetchImpl: typeof fetch; now: () => number }): AccessKeySource {
  if (!validAccessIssuer('https://' + options.teamDomain)) throw new Error('invalid access team domain');
  let keys: ReadonlyMap<string, CryptoKey> = new Map();
  let fetchedAt = 0;
  let attemptedAt = -Infinity;
  let refreshing = 0;
  const { fetchImpl } = options; // workerd refuses global fetch called as a method

  async function refresh() {
    attemptedAt = options.now();
    const response = await fetchImpl(`https://${options.teamDomain}/cdn-cgi/access/certs`, {
      redirect: 'manual', signal: AbortSignal.timeout(5_000), headers: { accept: 'application/json' },
    });
    const text = await response.text();
    if (response.status !== 200 || text.length > 65_536) throw new Error('certs unavailable');
    const parsed = jwks.parse(JSON.parse(text));
    const next = new Map<string, CryptoKey>();
    for (const jwk of parsed.keys) {
      try {
        next.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
      } catch { /* skip an unusable key; verifyStaffAccess enforces the 2048-bit minimum */ }
    }
    if (!next.size) throw new Error('no usable keys');
    keys = next;
    fetchedAt = options.now();
  }

  return {
    async keys(wantedKid) {
      const now = options.now();
      const fresh = keys.size > 0 && now - fetchedAt < TTL_MS;
      const unknown = wantedKid !== undefined && !keys.has(wantedKid);
      // A cold start may serve several requests at once: without keys, do not deny them just because
      // another request is already fetching. A finished failure still starts the cooldown.
      const coldStart = keys.size === 0 && refreshing > 0;
      if ((!fresh || unknown) && (coldStart || now - attemptedAt >= REFRESH_COOLDOWN_MS)) {
        refreshing++;
        try {
          await refresh();
        } catch {
          // Serve stale keys only briefly; after that nothing verifies (fail closed).
          if (now - fetchedAt >= STALE_MS) keys = new Map();
        } finally {
          refreshing--;
        }
      }
      return keys;
    },
  };
}

/** Key id of an Access assertion, only to choose which key to fetch; it grants nothing. */
function kidOf(request: Request): string | undefined {
  try {
    const header = request.headers.get('Cf-Access-Jwt-Assertion')?.split('.')[0];
    const bytes = header ? base64urlDecode(header) : null;
    const kid = bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { kid?: unknown }).kid : undefined;
    return typeof kid === 'string' ? kid : undefined;
  } catch {
    return undefined;
  }
}

export async function verifyHostedAccess(
  request: Request, config: { issuer: string; audience: string; ownerSubject: string }, source: AccessKeySource, nowMs: number,
): Promise<boolean> {
  try {
    const keys = await source.keys(kidOf(request));
    const policy: StaffAccessPolicy = { issuer: config.issuer, audience: config.audience, ownerSubject: config.ownerSubject, keys };
    return await verifyStaffAccess(request, policy, nowMs);
  } catch {
    return false;
  }
}
