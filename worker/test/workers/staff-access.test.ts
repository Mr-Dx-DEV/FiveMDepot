import { beforeAll, describe, expect, it } from 'vitest';
import { requiresStaffAccess, verifyStaffAccess } from '../../src/lib/staff-access';
import { staffAccessFixture } from './staff-access-fixture';

describe('administrative ingress inventory', () => {
  it('includes assets, redirects, legacy dispatch, prefix siblings and ambiguous paths', () => {
    for (const path of [
      '/admin', '/admin/', '/admin.html', '/admin/index.html', '/admin/app.css', '/admin/pages/site.js',
      '/admin-extra', '/dashboard/admin', '/dashboard/admin.html', '/dashboard/admin/',
      '/api/admin', '/api/v1.php', '/api/v1/admin/categories', '/api/v1/admin_sales.php', '/api/v1/support.php',
      '/api/v2/admin', '/api/v2/admin/users', '/api/v2/admin-alias', '/api/v2/staff', '/auth/staff', '/api/v2/auth/staff',
      '/ADMIN', '/%61dmin', '/api%2Fv2/admin', '/api/v2/%2561dmin', '/dashboard%5cadmin',
      '//admin', '/./admin', '/a/../admin', '/a/%2E./admin', '/%00admin', '/api/%', '/api/v2;/admin',
    ]) expect(requiresStaffAccess(path), path).toBe(true);
  });

  it('keeps ordinary customer and catalogue paths separate', () => {
    for (const path of ['/', '/dashboard/buyer.html', '/auth', '/api/v2/auth/session', '/api/v2/account/profile',
      '/api/v2/catalogue/home', '/products/admin-tools']) expect(requiresStaffAccess(path), path).toBe(false);
  });
});

describe('synthetic Access application assertions', () => {
  const now = Date.UTC(2026, 11, 15);
  const seconds = now / 1000;
  const request = (assertion: string) => new Request('https://local.example.test/admin', {
    headers: { 'Cf-Access-Jwt-Assertion': assertion },
  });
  let issuer: Awaited<ReturnType<typeof staffAccessFixture>>;
  beforeAll(async () => { issuer = await staffAccessFixture(); });

  it('matches the pinned owner and audience, honors nbf inclusively and exp exclusively', async () => {
    const { policy, assertion } = issuer;
    const req = request(await assertion(now, { aud: ['other', policy.audience] }));
    expect(await verifyStaffAccess(req, policy, now)).toBe(true);
    expect(await verifyStaffAccess(req, policy, now + 899_999)).toBe(true);
    expect(await verifyStaffAccess(req, policy, now + 900_000)).toBe(false);
  });

  it('denies missing or duplicate assertions, malformed data and absent policy', async () => {
    const { policy, assertion } = issuer;
    const signed = await assertion(now);
    const req = request(signed);
    expect(await verifyStaffAccess(req, undefined, now)).toBe(false);
    expect(await verifyStaffAccess(req, policy, Number.NaN)).toBe(false);
    req.headers.append('Cf-Access-Jwt-Assertion', signed);
    expect(await verifyStaffAccess(req, policy, now)).toBe(false);
    req.headers.delete('Cf-Access-Jwt-Assertion');
    req.headers.set('Cookie', 'CF_Authorization=' + signed);
    expect(await verifyStaffAccess(req, policy, now)).toBe(false);
    for (const value of ['', '.', 'a.b.c', 'e30.e30.00', 'x'.repeat(8193), signed + '.', signed + '=']) {
      expect(await verifyStaffAccess(request(value), policy, now)).toBe(false);
    }
  });

  it('rejects another signing key with the same kid, a retired key and changed signed content', async () => {
    const { policy, assertion } = issuer;
    const other = await staffAccessFixture();
    const signed = await assertion(now);
    expect(await verifyStaffAccess(request(signed), other.policy, now)).toBe(false);
    expect(await verifyStaffAccess(request(signed), { ...policy, keys: new Map() }, now)).toBe(false);
    const changed = (await assertion(now, { exp: seconds + 3600 })).split('.');
    changed[2] = signed.split('.')[2]!;
    expect(await verifyStaffAccess(request(changed.join('.')), policy, now)).toBe(false);
  });

  it('requires RS256 and a known key id without token-directed key sources', async () => {
    const { policy, assertion } = issuer;
    for (const header of [{ kid: undefined }, { kid: 'unknown' }, { alg: 'none' }, { alg: 'HS256' },
    { typ: 'other' }, { crit: ['b64'] }, { jku: 'https://other.example.test' }]) {
      expect(await verifyStaffAccess(request(await assertion(now, {}, header)), policy, now)).toBe(false);
    }
  });

  it('rejects valid signatures over wrong, missing, future or malformed claims and service identities', async () => {
    const { policy, assertion } = issuer;
    for (const claims of [
      { iss: policy.issuer + '/' }, { iss: undefined }, { aud: [] }, { aud: [policy.audience + '-other'] },
      { aud: policy.audience }, { aud: undefined }, { sub: 'other' }, { sub: '' }, { sub: undefined },
      { exp: seconds }, { exp: String(seconds + 900) }, { exp: undefined }, { iat: seconds + 1 }, { iat: undefined },
      { nbf: seconds + 1 }, { nbf: undefined }, { type: 'org' }, { common_name: 'service' },
    ]) expect(await verifyStaffAccess(request(await assertion(now, claims)), policy, now)).toBe(false);
  });
});
