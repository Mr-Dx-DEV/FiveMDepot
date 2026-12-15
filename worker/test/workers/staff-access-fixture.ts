import { base64urlEncode } from '../../src/lib/identity-crypto';
import type { StaffAccessPolicy } from '../../src/lib/staff-access';

const encoder = new TextEncoder();
const encode = (obj: unknown) => base64urlEncode(encoder.encode(JSON.stringify(obj)));

/** Entirely synthetic issuer and ephemeral key pair, with no external key discovery. */
export async function staffAccessFixture() {
  const name = 'RSASSA-PKCS1-v1_5';
  const pair = await crypto.subtle.generateKey({
    name, modulusLength: 2048, hash: 'SHA-256', publicExponent: new Uint8Array([1, 0, 1]),
  }, false, ['sign', 'verify']);
  if (!('privateKey' in pair)) throw new Error('RSA key pair required');
  const { publicKey, privateKey } = pair;
  const kid = 'local-key';
  const policy: StaffAccessPolicy = {
    issuer: 'https://access.example.test', audience: 'local-admin', ownerSubject: 'synthetic-owner',
    keys: new Map([[kid, publicKey]]),
  };
  async function assertion(nowMs: number, claims: Record<string, unknown> = {}, headers: Record<string, unknown> = {}) {
    const now = Math.floor(nowMs / 1000);
    const header = encode({ alg: 'RS256', typ: 'JWT', kid, ...headers });
    const payload = encode({
      type: 'app', iss: policy.issuer, aud: [policy.audience], sub: policy.ownerSubject,
      iat: now, nbf: now, exp: now + 900, ...claims,
    });
    const input = header + '.' + payload;
    const signature = await crypto.subtle.sign(name, privateKey, encoder.encode(input));
    return input + '.' + base64urlEncode(new Uint8Array(signature));
  }
  return { policy, assertion };
}
