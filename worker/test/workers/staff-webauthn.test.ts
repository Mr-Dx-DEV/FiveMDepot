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
      rp: { id: 'staff.example.invalid' }, attestation: 'direct',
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
