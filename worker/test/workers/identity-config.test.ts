import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { identityBindings, identityConfig } from '../../src/lib/identity-config';
import { createIdentityMocks } from './support/identity-mocks';

const local = { ENVIRONMENT: env.ENVIRONMENT, SITE_ORIGIN: env.SITE_ORIGIN };
const mock = { ...local, IDENTITY_MODE: 'mock' };

it('keeps all live capabilities off even in mock mode', () => {
  for (const input of [undefined, local, mock, { ...local, IDENTITY_MODE: 'live' }]) {
    expect(Object.values(identityConfig(input).enabled).every(value => value === false)).toBe(true);
  }
  expect(identityConfig(local).mode).toBe('off');
});

it('rejects hosted environments, aliases, extra fields and credential mixing', () => {
  for (const ENVIRONMENT of ['preview', 'production', 'unknown', undefined]) {
    expect(createIdentityMocks({ ...mock, ENVIRONMENT })).toBeNull();
  }
  for (const SITE_ORIGIN of ['', undefined, 'http://127.0.0.1:8787', 'http://localhost:8787/', 'https://fivemdepot.com']) {
    expect(createIdentityMocks({ ...mock, SITE_ORIGIN })).toBeNull();
  }
  for (const key of [...identityBindings.public, ...identityBindings.secret, 'ENABLE_GOOGLE']) {
    expect(createIdentityMocks({ ...mock, [key]: 'synthetic' })).toBeNull();
  }
});

it('pins distinct callbacks, challenge defaults and RP to the development origin', () => {
  const { config } = createIdentityMocks(mock)!;
  expect(config.oauth.google.redirectUri).toBe('http://localhost:8787/auth/google/callback');
  expect(config.oauth.discord.redirectUri).toBe('http://localhost:8787/auth/discord/callback');
  expect(config.oauth.codeChallengeMethod).toBe('S256');
  expect(config.turnstile).toMatchObject({ hostname: 'localhost', defaultResult: 'deny' });
  expect(config.webauthn).toMatchObject({ rpId: 'localhost', expectedOrigin: local.SITE_ORIGIN, userVerification: 'required' });
});

it('captures only bounded synthetic mail metadata per fixture', () => {
  const a = createIdentityMocks(mock)!;
  const b = createIdentityMocks(mock)!;
  const mail = { to: 'test@example.invalid', template: 'magic-link' };
  expect(a.capture({ ...mail, to: 'test@example.org' })).toBe(false);
  expect(a.capture({ ...mail, body: 'unexpected' })).toBe(false);
  for (let i = 0; i < 10; i++) expect(a.capture(mail)).toBe(true);
  expect(a.capture(mail)).toBe(false);
  expect(b.drain()).toEqual([]);
  expect(a.drain()).toEqual(Array(10).fill(mail));
  expect(a.drain()).toEqual([]);
});

it('supports native random bytes and SHA-256 in local workerd', async () => {
  expect(crypto.getRandomValues(new Uint8Array(32))).toHaveLength(32);
  expect((await crypto.subtle.digest('SHA-256', new Uint8Array())).byteLength).toBe(32);
});
