import { z } from 'zod';
import { base64urlDecode } from './identity-crypto';

// Test-mounted only. The trusted fixture provides verification keys. Hosted use needs
// a separate approved policy and key rotation from the configured team's certs endpoint.
export interface StaffAccessPolicy {
  readonly issuer: string;
  readonly audience: string;
  readonly ownerSubject: string;
  readonly keys: ReadonlyMap<string, CryptoKey>;
}

/**
 * Inventory for ingress, including static files, redirect stubs and legacy query routing
 * (/api/v1.php?r=admin/...). Apply before assets or redirects on every host and method.
 * Always verify on the privileged router itself, even for a newly introduced alias.
 */
export function requiresStaffAccess(pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    return true;
  }
  // Fail closed on ambiguous separators, dot segments or additional decoding.
  if (!path.startsWith('/') || path.includes('//') || /[%\\;?#\s]/.test(path)
    || /(?:^|\/)\.{1,2}(?:\/|$)/.test(path) || Array.from(path).some((c) => c.charCodeAt(0) < 32)) return true;
  return ['/admin', '/dashboard/admin', '/api/admin', '/api/v1', '/api/v2/admin',
    '/staff', '/api/v2/staff', '/api/v2/auth/staff', '/auth/staff'].some((prefix) => path.startsWith(prefix));
}

/** Hosted: the team's cloudflareaccess.com issuer. `.test` is the synthetic fixture issuer only. */
export const validAccessIssuer = (issuer: string) =>
  /^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.cloudflareaccess\.com$/.test(issuer) || /^https:\/\/[a-z0-9.-]+\.test$/.test(issuer);

const headerSchema = z.strictObject({ alg: z.literal('RS256'), typ: z.literal('JWT'), kid: z.string().min(1).max(128) });
const timestamp = z.int().nonnegative();
const claimsSchema = z.object({
  type: z.literal('app'), iss: z.string(), sub: z.string(), aud: z.array(z.string().min(1)).nonempty(),
  exp: timestamp, nbf: timestamp, iat: timestamp, common_name: z.never().optional(),
});
const algorithm = 'RSASSA-PKCS1-v1_5';
const encoder = new TextEncoder();

function decodeJson(segment: string): unknown {
  const bytes = base64urlDecode(segment);
  if (!bytes) return null;
  return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
}

/** Ingress only. Success conveys no application identity, role, MFA or step-up proof. */
export async function verifyStaffAccess(request: Request, policy: StaffAccessPolicy | undefined, nowMs: number): Promise<boolean> {
  try {
    if (!policy || !validAccessIssuer(policy.issuer)
      || !policy.audience.trim() || !policy.ownerSubject.trim() || !Number.isSafeInteger(nowMs)) return false;
    const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!assertion || assertion.length > 8192) return false;
    const parts = assertion.split('.');
    const [header, payload, signature] = parts;
    if (parts.length !== 3 || !header || !payload || !signature) return false;
    const { kid } = headerSchema.parse(decodeJson(header));
    const key = policy.keys.get(kid);
    const sig = base64urlDecode(signature);
    if (!key || key.type !== 'public' || key.algorithm.name !== algorithm || !('modulusLength' in key.algorithm)
      || key.algorithm.modulusLength < 2048 || key.algorithm.hash?.name !== 'SHA-256' || !sig) return false;
    if (!await crypto.subtle.verify(algorithm, key, sig, encoder.encode(header + '.' + payload))) return false;
    const claims = claimsSchema.parse(decodeJson(payload));
    const now = Math.floor(nowMs / 1000);
    return claims.iss === policy.issuer && claims.aud.includes(policy.audience) && claims.sub === policy.ownerSubject
      && claims.iat <= now && claims.nbf <= now && now < claims.exp;
  } catch {
    // Malformed input, configuration and crypto failures have the same public outcome.
    return false;
  }
}
