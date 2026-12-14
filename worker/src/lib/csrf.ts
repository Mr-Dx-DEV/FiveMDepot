import type { Context, MiddlewareHandler } from 'hono';
import { ApiError } from './errors';
import { base64urlDecode, base64urlEncode, hmac, hmacVerify } from './identity-crypto';

// R7 foundation: exact configured Origin plus a context-bound X-CSRF-Token on every unsafe
// request, including anonymous and bodyless writes. Not mounted on any route in Phase 4C.

export const CSRF_HEADER = 'X-CSRF-Token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_MESSAGE = 'Your session security check failed. Refresh the page and try again.';

export type OriginFailure = 'bad_config' | 'host_mismatch' | 'origin_missing' | 'origin_mismatch' | 'cross_site_fetch';

/** The configured identity origin must be an exact serialized origin, never derived from Host. */
export function isExactOrigin(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') return false;
  try {
    const url = new URL(value);
    return url.origin === value && (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost'));
  } catch {
    return false;
  }
}

export function checkRequestOrigin(request: Request, expectedOrigin: string): OriginFailure | null {
  if (!isExactOrigin(expectedOrigin)) return 'bad_config';
  // Reject aliases and unexpected hosts (workers.dev versions, IPs, other zones).
  if (new URL(request.url).origin !== expectedOrigin) return 'host_mismatch';
  const origin = request.headers.get('Origin');
  if (origin === null || origin === '') return 'origin_missing';
  if (origin !== expectedOrigin) return 'origin_mismatch'; // includes "null" and repeated values
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null && site !== 'same-origin') return 'cross_site_fetch';
  return null;
}

const csrfMessage = (binding: string) => 'csrf|' + binding;

/** Token for the current context (session public id or pre-auth binding digest). */
export async function createCsrfToken(key: CryptoKey, binding: string): Promise<string> {
  if (!binding) throw new Error('CSRF binding required');
  return base64urlEncode(await hmac(key, csrfMessage(binding)));
}

export async function verifyCsrfToken(key: CryptoKey, binding: string | null, presented: string | null): Promise<boolean> {
  if (!binding || !presented || presented.length !== 43) return false;
  const mac = base64urlDecode(presented);
  return mac !== null && mac.length === 32 && hmacVerify(key, csrfMessage(binding), mac);
}

export interface CsrfOptions {
  origin: string;
  key: CryptoKey;
  /** Resolves the server-side context the token is bound to; null when there is none. */
  binding: (c: Context) => string | null | Promise<string | null>;
}

/** 419 csrf_failed for any Origin or token failure (R11). Safe methods pass through unchanged. */
export function requireOriginAndCsrf(options: CsrfOptions): MiddlewareHandler {
  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next();
    const fail = () => {
      throw new ApiError(419, 'csrf_failed', CSRF_MESSAGE);
    };
    if (checkRequestOrigin(c.req.raw, options.origin)) fail();
    const binding = await options.binding(c);
    if (!(await verifyCsrfToken(options.key, binding, c.req.header(CSRF_HEADER) ?? null))) fail();
    return next();
  };
}
