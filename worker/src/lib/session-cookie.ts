import { decodeToken } from './identity-crypto';

// First-party host-only cookies (R7, security contract §3). __Host- requires Secure, Path=/ and
// no Domain. No Max-Age or Expires: OD-6 disables persistent login, so the browser drops the
// cookie at the end of its session while D1 enforces idle and absolute expiry.

export const SESSION_COOKIE = '__Host-fd_session';
export const BINDING_COOKIE = '__Host-fd_bind';
export type IdentityCookie = typeof SESSION_COOKIE | typeof BINDING_COOKIE;

const ATTRIBUTES = 'Path=/; Secure; HttpOnly; SameSite=Lax';

/** Set-Cookie value. Call only after the D1 batch that created the session committed (R2). */
export function serializeIdentityCookie(name: IdentityCookie, token: string): string {
  if (!decodeToken(token)) throw new Error('refusing to serialize a malformed identity token');
  return `${name}=${token}; ${ATTRIBUTES}`;
}

export function clearIdentityCookie(name: IdentityCookie): string {
  return `${name}=; ${ATTRIBUTES}; Max-Age=0`;
}

/**
 * Reads one identity cookie. Ambiguity fails closed: a repeated name (for example a shadowing
 * cookie planted by a sibling host) or a malformed value yields null.
 */
export function readIdentityCookie(header: string | null | undefined, name: IdentityCookie): string | null {
  if (!header || header.length > 8192) return null;
  let found: string | null = null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq).trim() !== name) continue;
    if (found !== null) return null;
    found = part.slice(eq + 1).trim();
  }
  return found !== null && decodeToken(found) ? found : null;
}
