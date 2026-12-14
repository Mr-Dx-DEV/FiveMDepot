// Native Web Crypto helpers for identity (no dependency). Never log the values handled here.

export const TOKEN_BYTES = 32;
const TOKEN_LENGTH = 43; // base64url of 32 bytes, unpadded
const B64URL = /^[A-Za-z0-9_-]+$/;
const encoder = new TextEncoder();

export function base64urlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Strict decode: rejects padding, foreign characters and non-canonical trailing bits. */
export function base64urlDecode(text: string): Uint8Array | null {
  if (!B64URL.test(text) || text.length % 4 === 1) return null;
  let binary: string;
  try {
    binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return base64urlEncode(bytes) === text ? bytes : null;
}

/** A fresh 256-bit opaque token (session cookie, email capability, browser binding). */
export function randomToken(): string {
  return base64urlEncode(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

/** Decodes a presented token; anything but exactly 32 canonical bytes is rejected. */
export function decodeToken(token: unknown): Uint8Array | null {
  if (typeof token !== 'string' || token.length !== TOKEN_LENGTH) return null;
  const bytes = base64urlDecode(token);
  return bytes && bytes.length === TOKEN_BYTES ? bytes : null;
}

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data;
  return toHex(await crypto.subtle.digest('SHA-256', bytes));
}

/**
 * Database key of a session or binding token: SHA-256 of its 32 random bytes. A plain digest is
 * enough because the input has 256 bits of entropy; a D1 copy alone yields no usable cookie.
 */
export async function tokenDigest(token: unknown): Promise<string | null> {
  const bytes = decodeToken(token);
  return bytes ? sha256Hex(bytes) : null;
}

export interface IdentityKeys {
  /** CSRF tokens bound to a session or pre-auth binding. */
  csrf: CryptoKey;
  /** Lookup digests of email capabilities (HMAC, so a DB copy cannot test guesses offline). */
  authToken: CryptoKey;
  /** Rate-limit buckets (never a raw email or IP in D1). */
  rateLimit: CryptoKey;
}

const PURPOSES = { csrf: 'csrf/v1', authToken: 'auth-token/v1', rateLimit: 'rate-limit/v1' } as const;

/**
 * Domain-separated HMAC keys from one root secret with HKDF-SHA-256. The environment is part of
 * the salt so development, preview and production never share derived keys. The root secret must
 * hold at least 32 random bytes. Not wired to any binding in Phase 4C.
 */
export async function deriveIdentityKeys(root: Uint8Array, environment: string): Promise<IdentityKeys> {
  if (!(root instanceof Uint8Array) || root.length < 32) throw new Error('identity root secret too short');
  if (!/^[a-z]{3,20}$/.test(environment)) throw new Error('invalid identity environment');
  const base = await crypto.subtle.importKey('raw', root, 'HKDF', false, ['deriveKey']);
  const derive = (info: string) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('fivemdepot/identity/' + environment), info: encoder.encode(info) },
      base,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign', 'verify'],
    );
  const [csrf, authToken, rateLimit] = await Promise.all([derive(PURPOSES.csrf), derive(PURPOSES.authToken), derive(PURPOSES.rateLimit)]);
  return { csrf, authToken, rateLimit };
}

export async function hmac(key: CryptoKey, message: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

export async function hmacHex(key: CryptoKey, message: string): Promise<string> {
  return toHex(await hmac(key, message));
}

/** Constant-time verification through the platform (crypto.subtle.verify). */
export async function hmacVerify(key: CryptoKey, message: string, mac: Uint8Array): Promise<boolean> {
  return crypto.subtle.verify('HMAC', key, mac, encoder.encode(message));
}
