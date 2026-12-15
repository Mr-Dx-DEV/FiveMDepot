// Synthetic CTAP2 enrollment fixture for Chrome builds whose virtual authenticator
// cannot produce packed *self* attestation. No Worker or HTTP responses are stubbed.
// A fresh test-only key is registered with CDP for native navigator.credentials.get.
import { generateKeyPairSync, createHash, randomBytes, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { origin } from './identity-lab.mjs';

/** @typedef {Awaited<ReturnType<Awaited<ReturnType<typeof import('./identity-chrome.mjs').chrome>>['page']>>} LabPage */
/** @param {string|Uint8Array} input */
const sha = input => createHash('sha256').update(input).digest();
/** @param {LabPage} page @param {string} authenticatorId */
export async function enroll(page,authenticatorId) {
  await page.evaluate(`navigator.credentials.create = ({publicKey}) => new Promise(resolve => {
    window.packedRequest = {rp:publicKey.rp.id, uv:publicKey.authenticatorSelection.userVerification,
      challenge:Array.from(new Uint8Array(publicKey.challenge)), user:Array.from(new Uint8Array(publicKey.user.id))};
    window.finishPacked = result => {
      delete navigator.credentials.create;
      delete window.packedRequest;
      delete window.finishPacked;
      resolve({toJSON:()=>result});
    };
  });true`);
  await page.click('#register');
  await page.wait('!!window.packedRequest');
  const {rp,uv,challenge,user} = await page.evaluate('window.packedRequest');
  assert.equal(rp,'localhost');
  assert.equal(uv,'required');
  const {privateKey,publicKey} = generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const {x,y} = publicKey.export({format:'jwk'});
  assert(x && y);
  /** @type {Map<number, number | Uint8Array>} */
  const key = new Map();
  key.set(1,2).set(3,-7).set(-1,1).set(-2,new Uint8Array(Buffer.from(x,'base64url'))).set(-3,new Uint8Array(Buffer.from(y,'base64url')));
  const cose = isoCBOR.encode(key);
  const id = randomBytes(32);
  const client = Buffer.from(JSON.stringify({type:'webauthn.create',challenge:Buffer.from(challenge).toString('base64url'),origin,crossOrigin:false}));
  const data = Buffer.concat([sha(rp),Buffer.from([0x45]),Buffer.alloc(20),Buffer.from([0,32]),id,cose]);
  const signature = sign('sha256',Buffer.concat([data,sha(client)]),privateKey);
  const statement = new Map().set('alg',-7).set('sig',new Uint8Array(signature));
  const object = isoCBOR.encode(new Map().set('fmt','packed').set('attStmt',statement).set('authData',new Uint8Array(data)));
  const result = {id:id.toString('base64url'),rawId:id.toString('base64url'),type:'public-key',clientExtensionResults:{},
    response:{clientDataJSON:client.toString('base64url'),attestationObject:Buffer.from(object).toString('base64url')}};
  await page.cdp('WebAuthn.addCredential',{authenticatorId,credential:{
    credentialId:id.toString('base64'),isResidentCredential:true,rpId:rp,userHandle:Buffer.from(user).toString('base64'),
    privateKey:privateKey.export({format:'der',type:'pkcs8'}).toString('base64'),signCount:0
  }});
  await page.evaluate('window.finishPacked('+JSON.stringify(result)+');true');
}
