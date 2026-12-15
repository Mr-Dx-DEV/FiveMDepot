import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {
  COSEALG, cose, decodeAttestationObject, decodeClientDataJSON, decodeCredentialPublicKey, isoCBOR,
} from '@simplewebauthn/server/helpers';
import { z } from 'zod';
import { base64urlDecode, base64urlEncode, decodeToken } from './identity-crypto';

// Synthetic ceremonies only. Never infer these from Host, Origin or a caller-supplied RP.
export function relyingParty(loopback = false) {
  return {
    expectedRPID: loopback ? 'localhost' : 'staff.example.invalid',
    expectedOrigin: loopback ? 'http://localhost:8787' : 'https://staff.example.invalid',
    requireUserVerification: true,
  };
}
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

export async function registrationOptions(userId: string, ids: string[], loopback = false) {
  const userID = await userHandle(userId);
  return generateRegistrationOptions({
    rpID: relyingParty(loopback).expectedRPID, rpName: 'FiveMDepot Local', userID, userName: base64urlEncode(userID), userDisplayName: 'FiveMDepot staff',
    challenge: await registrationChallenge(userID, crypto.getRandomValues(new Uint8Array(16))),
    attestationType: 'direct', supportedAlgorithmIDs,
    authenticatorSelection: { userVerification: 'required', residentKey: 'required' },
    excludeCredentials: ids.map((id) => ({ id })),
  });
}

export async function authenticationOptions(ids: string[], loopback = false) {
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
  userId: string, challenge: string, input: unknown, loopback = false,
): Promise<StaffCredential | null> {
  try {
    const response = registration.parse(input);
    const bytes = decodeToken(challenge);
    if (!bytes || !sameOrigin(response.response.clientDataJSON)) return null;
    const bound = await registrationChallenge(await userHandle(userId), bytes.subarray(0, 16));
    if (base64urlEncode(bound) !== challenge) return null;

    // Only signed packed self-attestation is in scope for the isolated virtual authenticator.
    // Reject certificate-bearing formats before the library can attempt certificate checks.
    const attestation = decodeAttestationObject(new Uint8Array(base64urlDecode(response.response.attestationObject)!));
    const statement = attestation.get('attStmt');
    if (attestation.get('fmt') !== 'packed' || statement.size !== 2 ||
      statement.get('alg') !== COSEALG.ES256 || !(statement.get('sig') instanceof Uint8Array)) return null;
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
  userId: string, challenge: string, credential: StaffCredential, input: unknown, loopback = false,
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
