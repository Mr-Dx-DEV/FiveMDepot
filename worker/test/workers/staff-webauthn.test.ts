import { describe, expect, it } from 'vitest';
import {
  authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration,
} from '../../src/lib/staff-webauthn';
import { staffAuthenticator } from './support/staff-authenticator';

const user = 'synthetic-owner';
async function enrolled(synced = false) {
  const key = await staffAuthenticator({ synced });
  const creation = await registrationOptions(user, []);
  const response = await key.register(creation);
  const credential = await verifyRegistration(user, creation.challenge, response);
  if (!credential) throw new Error('Signed registration rejected');
  const options = await authenticationOptions([credential.id]);
  return { key, credential, options };
}

describe('isolated staff passkeys', () => {
  it('pins a dedicated RP and requires discoverable, user-verifying ES256 credentials', async () => {
    const { key, options, credential } = await enrolled();
    expect(credential).toMatchObject({ id: key.id, synced: false, counter: 0 });
    const creation = await registrationOptions(user, [key.id]);
    expect(creation).toMatchObject({
      rp: { id: 'staff.example.invalid' }, attestation: 'none',
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { userVerification: 'required', residentKey: 'required' },
      excludeCredentials: [{ id: key.id }],
    });
    expect(creation.user.id).not.toBe(user);
    expect(options).toMatchObject({
      rpId: 'staff.example.invalid', userVerification: 'required', allowCredentials: [{ id: key.id }],
    });
    expect((await registrationOptions(user, [])).challenge).not.toBe(creation.challenge);
    await expect(authenticationOptions([])).rejects.toThrow();
  });

  it.each([
    { flags: 0x01 }, { flags: 0x04 }, { flags: 0x15 }, { origin: 'https://other.example.invalid' },
    { origin: 'https://staff.example.invalid:444' }, { rpID: 'example.invalid' }, { rpID: 'workers.dev' },
    { crossOrigin: true }, { type: 'wrong' }, { tamper: true },
  ])('rejects invalid signed ceremonies %j', async (bad) => {
    const { key, options, credential } = await enrolled();
    const creation = await registrationOptions(user, []);
    expect(await verifyRegistration(user, creation.challenge, await key.register(creation, bad))).toBeNull();
    expect(await verifyAuthentication(user, options.challenge, credential, await key.authenticate(options, bad))).toBeNull();
  });

  it('rejects cancellation, algorithm substitution and mismatched registration challenge, user or id', async () => {
    const key = await staffAuthenticator();
    const options = await registrationOptions(user, []);
    const verify = (value: unknown) => verifyRegistration(user, options.challenge, value);
    const response = await key.register(options);
    expect(await verify(null)).toBeNull();
    expect(await verify(await key.register(options, { algorithm: -257 }))).toBeNull();
    expect(await verify({ ...response, id: options.challenge, rawId: options.challenge })).toBeNull();
    expect(await verifyRegistration('other', options.challenge, response)).toBeNull();
    expect(await verifyRegistration(user, (await registrationOptions(user, [])).challenge, response)).toBeNull();
  });

  // Owner policy 16 December 2026: none conveyance, and the statement formats real authenticators
  // return are verified but never trusted. Every other safeguard must still hold per format.
  it('enrolls with none attestation and keeps every ceremony safeguard', async () => {
    const key = await staffAuthenticator();
    const creation = await registrationOptions(user, []);
    const response = await key.register(creation, { format: 'none' });
    const credential = await verifyRegistration(user, creation.challenge, response);
    expect(credential).toMatchObject({ id: key.id, synced: false, counter: 0 });
    for (const bad of [{ flags: 0x01 }, { flags: 0x04 }, { origin: 'https://other.example.invalid' }, { rpID: 'workers.dev' },
      { crossOrigin: true }, { type: 'wrong' }, { algorithm: -257 }] as const) {
      expect(await verifyRegistration(user, creation.challenge, await key.register(creation, { ...bad, format: 'none' })), JSON.stringify(bad)).toBeNull();
    }
    expect(await verifyRegistration('other', creation.challenge, response)).toBeNull();
    expect(await verifyRegistration(user, (await registrationOptions(user, [])).challenge, response)).toBeNull();
    const synced = await staffAuthenticator({ synced: true });
    expect((await verifyRegistration(user, creation.challenge, await synced.register(creation, { format: 'none' })))?.synced).toBe(true);
  });

  it('refuses unsupported or malformed attestation statements', async () => {
    const key = await staffAuthenticator();
    const creation = await registrationOptions(user, []);
    for (const format of ['none-with-statement', 'packed-x5c', 'fido-u2f', 'android-safetynet'] as const) {
      expect(await verifyRegistration(user, creation.challenge, await key.register(creation, { format })), format).toBeNull();
    }
    expect(await verifyRegistration(user, creation.challenge, await key.register(creation))).not.toBeNull();
  });

  it('accepts a configured hosted relying party and no other', async () => {
    const rp = { rpId: 'auth-preview.fivemdepot.com', origin: 'https://auth-preview.fivemdepot.com' };
    const creation = await registrationOptions(user, [], rp);
    expect(creation).toMatchObject({ rp: { id: rp.rpId, name: 'FiveMDepot' }, attestation: 'none' });
    const key = await staffAuthenticator({ rp: rp.rpId });
    const credential = await verifyRegistration(user, creation.challenge, await key.register(creation, { format: 'none' }), rp);
    expect(credential).not.toBeNull();
    // The same ceremony fails against another RP selection (default synthetic host and loopback).
    expect(await verifyRegistration(user, creation.challenge, await key.register(creation, { format: 'none' }))).toBeNull();
    expect(await verifyRegistration(user, creation.challenge, await key.register(creation, { format: 'none' }), { ...rp, rpId: 'fivemdepot.com' })).toBeNull();
    const options = await authenticationOptions([credential!.id], rp);
    expect(options).toMatchObject({ rpId: rp.rpId, userVerification: 'required' });
    expect(await verifyAuthentication(user, options.challenge, credential!, await key.authenticate(options), rp)).not.toBeNull();
    expect(await verifyAuthentication(user, options.challenge, credential!, await key.authenticate(options, { origin: 'https://fivemdepot.com' }), rp)).toBeNull();
  });

  it('checks signed challenges, credential identity, owner handle, signature key and backup eligibility', async () => {
    const { key, options, credential } = await enrolled(true);
    expect(credential.synced).toBe(true);
    const response = await key.authenticate(options);
    const verify = (value: unknown) => verifyAuthentication(user, options.challenge, credential, value);
    expect(await verify(null)).toBeNull();
    expect(await verifyAuthentication('other', options.challenge, credential, response)).toBeNull();
    expect(await verify({ ...response, response: { ...response.response, userHandle: undefined } })).toBeNull();
    expect(await verify({ ...response, id: options.challenge, rawId: options.challenge })).toBeNull();
    expect(await verify(await key.authenticate(await authenticationOptions([credential.id])))).toBeNull();
    const other = await enrolled(true);
    expect(await verifyAuthentication(user, options.challenge, { ...credential, publicKey: other.credential.publicKey }, response)).toBeNull();
    expect(await verify(await key.authenticate(options, { flags: 0x05 }))).toBeNull();
    expect(await verify(await key.authenticate(options, { flags: 0x0d }))).toMatchObject({ synced: true });
  });

  it('permits zero-only counters and requires strict increases after the first positive count', async () => {
    const { key, options, credential } = await enrolled();
    const sign = (counter: number) => key.authenticate(options, { counter });
    expect(await verifyAuthentication(user, options.challenge, credential, await sign(0))).toEqual(credential);
    const updated = await verifyAuthentication(user, options.challenge, credential, await sign(2));
    expect(updated?.counter).toBe(2);
    for (const counter of [0, 1, 2]) {
      expect(await verifyAuthentication(user, options.challenge, updated!, await sign(counter))).toBeNull();
    }
    expect(await verifyAuthentication(user, options.challenge, updated!, await sign(3))).toMatchObject({ counter: 3 });
  });
});
