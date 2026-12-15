import { isoCBOR } from '@simplewebauthn/server/helpers';
import { base64urlEncode } from '../../../src/lib/identity-crypto';

const encoder = new TextEncoder();
const digest = async (data: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const rp = 'staff.example.invalid';

// Web Crypto emits P1363 r || s. WebAuthn ES256 carries two positive ASN.1 INTEGERs.
function derSignature(raw: Uint8Array) {
  function integer(part: Uint8Array) {
    let start = 0;
    while (!part[start] && start < part.length - 1) start++;
    const value = [...part.subarray(start)];
    if (value[0]! >= 128) value.unshift(0);
    return [2, value.length, ...value];
  }
  const pair = [...integer(raw.subarray(0, 32)), ...integer(raw.subarray(32))];
  return new Uint8Array([48, pair.length, ...pair]);
}

interface Overrides {
  type?: string;
  origin?: string;
  crossOrigin?: boolean;
  rpID?: string;
  flags?: number;
  counter?: number;
  algorithm?: number;
  tamper?: boolean;
}

/** Ephemeral virtual authenticator for synthetic signed ceremonies in workerd. */
export async function staffAuthenticator({ synced = false } = {}) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  if (!('privateKey' in pair)) throw new Error('Expected ECDSA pair');
  const { privateKey, publicKey } = pair;
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey) as ArrayBuffer);
  const credentialId = crypto.getRandomValues(new Uint8Array(32));
  const id = base64urlEncode(credentialId);
  const envelope = { id, rawId: id, type: 'public-key' as const, clientExtensionResults: {} };
  let userHandle = '';
  let count = 0;

  async function sign(challenge: string, create: boolean, opts: Overrides) {
    const client = encoder.encode(JSON.stringify({
      type: opts.type ?? (create ? 'webauthn.create' : 'webauthn.get'), challenge,
      origin: opts.origin ?? 'https://' + rp, crossOrigin: opts.crossOrigin ?? false,
    }));
    const hash = await digest(encoder.encode(opts.rpID ?? rp));
    const flags = opts.flags ?? (synced ? 0x1d : 0x05);
    const counter = new Uint8Array(4);
    new DataView(counter.buffer).setUint32(0, opts.counter ?? (create ? 0 : ++count));
    const data = [...hash, flags | (create ? 0x40 : 0), ...counter];
    if (create) {
      const key = isoCBOR.encode(new Map<number, number | Uint8Array>([
        [1, 2], [3, opts.algorithm ?? -7], [-1, 1], [-2, point.slice(1, 33)], [-3, point.slice(33)],
      ]));
      data.push(...new Uint8Array(16), 0, credentialId.length, ...credentialId, ...key);
    }
    const message = new Uint8Array([...data, ...await digest(client)]);
    const raw = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, message);
    const signature = derSignature(new Uint8Array(raw));
    if (opts.tamper) signature[signature.length - 1] = signature.at(-1)! ^ 1;
    return { signature, authData: new Uint8Array(data), clientDataJSON: base64urlEncode(client) };
  }

  return {
    id,
    async register(options: { challenge: string; user: { id: string } }, opts: Overrides = {}) {
      userHandle = options.user.id;
      const { clientDataJSON, authData, signature } = await sign(options.challenge, true, opts);
      const attStmt = new Map<string, number | Uint8Array>([['alg', opts.algorithm ?? -7], ['sig', signature]]);
      const object = isoCBOR.encode(new Map<string, string | Uint8Array | typeof attStmt>([
        ['fmt', 'packed'], ['attStmt', attStmt], ['authData', authData],
      ]));
      return { ...envelope, response: { clientDataJSON, attestationObject: base64urlEncode(object) } };
    },
    async authenticate(options: { challenge: string }, opts: Overrides = {}) {
      const { clientDataJSON, authData, signature } = await sign(options.challenge, false, opts);
      return {
        ...envelope, response: {
          clientDataJSON, userHandle, authenticatorData: base64urlEncode(authData), signature: base64urlEncode(signature),
        }
      };
    },
  };
}
