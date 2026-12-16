import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {
  COSEALG, cose, decodeAttestationObject, decodeClientDataJSON, decodeCredentialPublicKey, isoCBOR,
} from '@simplewebauthn/server/helpers';
import { z } from 'zod';
import { base64urlDecode, base64urlEncode, decodeToken } from './identity-crypto';

/**
 * Relying party for a ceremony. Never infer it from Host, Origin or a caller-supplied value: a
 * hosted caller passes the validated HostedConfig values (lib/hosted-config.ts). `true` is the
 * loopback fixture and `false` the synthetic example host used by unit tests.
 */
export interface RelyingParty { rpId: string; origin: string; rpName?: string }
export type RpSelector = boolean | RelyingParty;

export function relyingParty(rp: RpSelector = false) {
  const r = typeof rp === 'object' ? rp
    : rp ? { rpId: 'localhost', origin: 'http://localhost:8787' } : { rpId: 'staff.example.invalid', origin: 'https://staff.example.invalid' };
  return { expectedRPID: r.rpId, expectedOrigin: r.origin, requireUserVerification: true };
}
const rpName = (rp: RpSelector) => (typeof rp === 'object' ? rp.rpName ?? 'FiveMDepot' : 'FiveMDepot Local');

/**
 * Attestation policy (owner decision, 16 December 2026). Registration requests `none`
 * conveyance. The verifier still accepts, and cryptographically checks, the statement formats
 * real authenticators return. Trust is NOT established from a statement: no root store is
 * configured, so a certificate chain, an AAGUID or a format name proves neither a device model
 * nor physical independence. Independence rests on two separately enrolled credentials, at most
 * one synced, and a witnessed physical-device rehearsal. Formats outside this list (fido-u2f
 * cannot assert user verification, android-safetynet is retired) are refused.
 */
export const ACCEPTED_ATTESTATION_FORMATS = ['none', 'packed', 'apple', 'tpm', 'android-key'] as const;
const supportedAlgorithmIDs = [COSEALG.ES256];

export interface StaffCredential {
  id: string;
  publicKey: string;
  counter: number;
  /** Count every backup-eligible key as synced, even before the first backup. */
  synced: boolean;
}

const encoded = (limit: number) => z.string().max(limit).refine((v) => base64urlDecode(v) !== null);
const envelope = z.object({
  id: encoded(1364), rawId: encoded(1364), type: z.literal('public-key'), clientExtensionResults: z.object({}),
});
const registration = envelope.extend({
  response: z.object({ clientDataJSON: encoded(4096), attestationObject: encoded(8192) }),
});
const assertion = envelope.extend({
  response: z.object({
    clientDataJSON: encoded(4096), authenticatorData: encoded(4096), signature: encoded(128), userHandle: encoded(86),
  }),
});

async function userHandle(userId: string) {
  if (!userId) throw new Error('Missing staff identity');
  const input = new TextEncoder().encode('fivemdepot/staff/v1/' + userId);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input));
}

// Attestation has no userHandle. Bind the signed challenge to the intended opaque handle.
// This supplements the caller's one-use, expiring server record bound to user and session.
async function registrationChallenge(handle: Uint8Array, nonce: Uint8Array) {
  const challenge = new Uint8Array(32);
  challenge.set(nonce);
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array([...handle, ...nonce]));
  challenge.set(new Uint8Array(digest, 0, 16), 16);
  return challenge;
}

export async function registrationOptions(userId: string, ids: string[], loopback: RpSelector = false) {
  const userID = await userHandle(userId);
  return generateRegistrationOptions({
    rpID: relyingParty(loopback).expectedRPID, rpName: rpName(loopback), userID, userName: base64urlEncode(userID), userDisplayName: 'FiveMDepot staff',
    challenge: await registrationChallenge(userID, crypto.getRandomValues(new Uint8Array(16))),
    attestationType: 'none', supportedAlgorithmIDs,
    authenticatorSelection: { userVerification: 'required', residentKey: 'required' },
    excludeCredentials: ids.map((id) => ({ id })),
  });
}

export async function authenticationOptions(ids: string[], loopback: RpSelector = false) {
  if (!ids.length) throw new Error('Missing staff credentials');
  return generateAuthenticationOptions({ rpID: relyingParty(loopback).expectedRPID, userVerification: 'required', allowCredentials: ids.map((id) => ({ id })) });
}

function sameOrigin(data: string) {
  const { crossOrigin, topOrigin } = decodeClientDataJSON(data);
  return (crossOrigin === undefined || crossOrigin === false) && topOrigin === undefined;
}

// Normalize the verified point so extra COSE parameters cannot defeat key uniqueness.
function canonicalKey(bytes: Uint8Array<ArrayBuffer>) {
  const key = decodeCredentialPublicKey(bytes);
  const { kty, alg, crv, x, y } = cose.COSEKEYS;
  if (!cose.isCOSEPublicKeyEC2(key) || key.get(alg) !== COSEALG.ES256 || key.get(crv) !== 1) return null;
  const px = key.get(x);
  const py = key.get(y);
  if (!(px instanceof Uint8Array) || !(py instanceof Uint8Array) || px.length !== 32 || py.length !== 32) return null;
  return base64urlEncode(isoCBOR.encode(new Map<number, number | Uint8Array>([
    [kty, 2], [alg, COSEALG.ES256], [crv, 1], [x, px], [y, py],
  ])));
}

export async function verifyRegistration(
  userId: string, challenge: string, input: unknown, loopback: RpSelector = false,
): Promise<StaffCredential | null> {
  try {
    const response = registration.parse(input);
    const bytes = decodeToken(challenge);
    if (!bytes || !sameOrigin(response.response.clientDataJSON)) return null;
    const bound = await registrationChallenge(await userHandle(userId), bytes.subarray(0, 16));
    if (base64urlEncode(bound) !== challenge) return null;

    // Format allowlist and statement shape. The library then verifies the statement signature
    // (and, for certificate formats, the leaf certificate requirements). No trust is inferred.
    const attestation = decodeAttestationObject(new Uint8Array(base64urlDecode(response.response.attestationObject)!));
    const statement = attestation.get('attStmt');
    const format = attestation.get('fmt');
    if (!(ACCEPTED_ATTESTATION_FORMATS as readonly string[]).includes(format)) return null;
    if (format === 'none' && statement.size !== 0) return null;
    if (format === 'packed' && (statement.get('alg') !== COSEALG.ES256 || !(statement.get('sig') instanceof Uint8Array))) return null;
    const result = await verifyRegistrationResponse({
      ...relyingParty(loopback), response, expectedChallenge: challenge, requireUserPresence: true, supportedAlgorithmIDs,
    });
    if (!result.verified) return null;
    const { credential, credentialDeviceType } = result.registrationInfo;
    if (response.rawId !== response.id || response.id !== credential.id) return null;
    const publicKey = canonicalKey(credential.publicKey);
    return publicKey ? {
      id: credential.id, publicKey, counter: credential.counter, synced: credentialDeviceType === 'multiDevice',
    } : null;
  } catch {
    // Library exceptions can contain challenge data. Return one failure without logging.
    return null;
  }
}

// The caller loads a current credential belonging to this user and persists the new counter
// by compare-and-set in the same transaction that consumes the challenge.
export async function verifyAuthentication(
  userId: string, challenge: string, credential: StaffCredential, input: unknown, loopback: RpSelector = false,
): Promise<StaffCredential | null> {
  try {
    const response = assertion.parse(input);
    if (!decodeToken(challenge) || response.rawId !== response.id || response.id !== credential.id || !sameOrigin(response.response.clientDataJSON) ||
      response.response.userHandle !== base64urlEncode(await userHandle(userId))) return null;
    const publicKey = base64urlDecode(credential.publicKey);
    if (!publicKey || !Number.isSafeInteger(credential.counter) || credential.counter < 0) return null;
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      ...relyingParty(loopback), response, expectedChallenge: challenge,
      credential: { id: credential.id, publicKey: new Uint8Array(publicKey), counter: credential.counter },
    });
    if (!verified || (authenticationInfo.credentialDeviceType === 'multiDevice') !== credential.synced) return null;
    return { ...credential, counter: authenticationInfo.newCounter };
  } catch {
    return null;
  }
}
