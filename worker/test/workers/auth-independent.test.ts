import { beforeAll, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { createApp } from '../../src/app';
import { checkOAuthCallback, validateGoogleClaims } from '../../src/domain/oauth';
import { safeReturnTo } from '../../src/domain/safe-redirect';
import { consentRecordStatements, currentConsentVersions } from '../../src/lib/consent-store';
import { newOperation } from '../../src/lib/atomic-guard';
import { startTransaction } from '../../src/lib/oauth-provider';
import { sourceSubject } from '../../src/lib/rate-limit';
import { rotateSession } from '../../src/lib/session-store';
import { activateUserStatements } from '../../src/lib/user-store';
import { evaluateTurnstile } from '../../src/lib/turnstile';
import { authHarness, ORIGIN, publishSyntheticConsent, TEST_LIMITS } from './support/auth-harness';
import { count, db, migrate, MIN, onboardedUser, syntheticEmail, T0, testKeys } from './support/identity-fixtures';

beforeAll(async () => { await migrate(); await publishSyntheticConsent(); });

it('cannot switch from a live onboarding session using a saved pre-auth context', async () => {
  const h = await authHarness();
  const b = await h.browser();
  const csrf = b.csrf;
  const email = syntheticEmail();
  await h.register(b, email);
  await h.verify(b, h.tokenOf(h.inbox(email)[0]!));
  const res = await h.request(b, 'POST', '/magic-link', { csrf, body: { email, turnstileToken: h.challenge('magic_link') } });
  expect(res.status).toBe(419);
  expect(h.pending()).toBe(0);
});

it('stops completion as soon as signup is disabled', async () => {
  const h = await authHarness();
  const { browser } = await h.onboarding();
  h.rt.features.signup = false;
  expect((await h.complete(browser)).status).toBe(404);
  expect((await h.refresh(browser)).state).toBe('onboarding');
});

it('never renews an idle session on rejected mutations, scanner GETs or HEAD', async () => {
  const h = await authHarness();
  const { browser } = await h.onboarding();
  h.tick(10 * MIN);
  expect((await h.request(browser, 'POST', '/logout', { csrf: null })).status).toBe(419);
  await h.request(browser, 'GET', '/verify-email');
  await h.request(browser, 'HEAD', '/session');
  h.tick(6 * MIN);
  expect((await h.refresh(browser)).state).toBe('anonymous');
});

it('reports the committed sliding deadline and rejects alias or cross-site session reads', async () => {
  const h = await authHarness();
  const { browser } = await h.onboarding();
  const prior = (await h.refresh(browser)).session.idleExpiresAt;
  h.tick(6 * MIN);
  expect((await h.refresh(browser)).session.idleExpiresAt > prior).toBe(true);
  for (const o of [{ url: 'http://127.0.0.1:8787' }, { headers: { 'Sec-Fetch-Site': 'cross-site' } }, { origin: 'null' }]) {
    expect((await h.request(browser, 'GET', '/session', o)).status).toBe(419);
  }
});

it('keeps auth headers on a configuration failure and leaves all normal app routes unmounted', async () => {
  const app = createApp();
  for (const path of ['session','register','verify-email','onboarding/complete','magic-link','magic-link/consume','logout','logout-all']) {
    const url = ORIGIN + '/api/v2/auth/' + path;
    for (const environment of ['development','preview','production']) {
      const res = await app.request(url, { method: path === 'session' ? 'GET' : 'POST' },
        { ...env, ENVIRONMENT: environment, SITE_ORIGIN: environment === 'development' ? ORIGIN : 'https://example.invalid' });
      expect(res.status).toBe(404);
      expect(res.headers.has('Set-Cookie')).toBe(false);
    }
  }
  const res = await app.request(ORIGIN + '/api/v2/auth/session', {}, { ...env, ENVIRONMENT: 'broken' });
  expect(res.status).toBe(503);
  expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
  expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
});

it('does not reflect arbitrary property names or allow query credentials', async () => {
  const h = await authHarness();
  const b = await h.browser();
  const marker = syntheticEmail('private');
  const res = await h.request(b, 'POST', '/register', { body: { [marker]: true } });
  expect(res.status).toBe(422);
  expect((await res.text()).includes(marker)).toBe(false);
  expect((await h.request(b, 'GET', '/session?token=synthetic')).status).toBe(400);
});

it('checks optional logout bodies before doing any revocation', async () => {
  const h = await authHarness();
  const { browser } = await h.customer();
  expect((await h.request(browser, 'POST', '/logout', { rawBody: '{', contentType: 'application/json' })).status).toBe(400);
  expect((await h.request(browser, 'POST', '/logout-all', { body: { role: 'staff' } })).status).toBe(422);
  expect((await h.refresh(browser)).state).toBe('active');
});

it('never returns a successful logout if the last audit write rolled back', async () => {
  const h = await authHarness();
  const { browser } = await h.customer();
  await db.prepare("CREATE TRIGGER fail_logout BEFORE INSERT ON security_events WHEN NEW.event='session.revoked' BEGIN SELECT RAISE(ABORT,'append_only'); END").run();
  try {
    for (const route of ['/logout','/logout-all']) {
      const res = await h.request(browser, 'POST', route);
      expect(res.status).toBe(503);
      expect(res.headers.has('Set-Cookie')).toBe(false);
      expect((await h.refresh(browser)).state).toBe('active');
    }
  } finally { await db.prepare('DROP TRIGGER fail_logout').run(); }
});

it('rejects activation and rotation if both consent effects are missing', async () => {
  const u = await onboardedUser(await testKeys());
  const op = newOperation('user.transition','user',u.userId);
  const result = await rotateSession(db,{...u.session,userId:u.userId},
    {userId:u.userId,kind:'customer',state:'active',method:'email_link',securityVersion:1,proofAt:T0},T0,
    () => activateUserStatements(db,op,{userId:u.userId,displayName:'Synthetic'},T0));
  expect(result.ok).toBe(false);
  expect(await count('users',"id=? AND status='onboarding'",u.userId)).toBe(1);
});

it('preserves a live login link across the proposed cross-browser hold', async () => {
  const h = await authHarness();
  const { email } = await h.customer();
  const b = await h.browser();
  await h.requestLink(b,email);
  const token = h.tokenOf(h.inbox(email)[0]!);
  h.tick(6 * MIN);
  await h.requestLink(await h.browser(),email);
  expect(h.inbox(email).length).toBe(0);
  expect((await h.consume(b,token)).status).toBe(200);
});

it('does not drain the mail budget on a held slot or an ineligible address', async () => {
  const h = await authHarness({limits:{...TEST_LIMITS,mail:[{windowSeconds: 7200,cap:2}]}});
  const email = syntheticEmail();
  await h.register(await h.browser(),email);
  await h.register(await h.browser(),email);
  await h.requestLink(await h.browser(),syntheticEmail());
  const other = syntheticEmail();
  await h.register(await h.browser(),other);
  expect(h.inbox(other).length).toBe(1);
});

it('does not issue an earlier queued login intent after logout-all', async () => {
  const h = await authHarness();
  const { browser,email } = await h.customer();
  const b = await h.browser();
  await h.request(b,'POST','/magic-link',{body:{email,turnstileToken:h.challenge('magic_link')}});
  expect((await h.request(browser,'POST','/logout-all')).status).toBe(204);
  await h.flush();
  expect(h.inbox(email).length).toBe(0);
});

it('requires both silent budgets even if a test runtime was misconfigured', async () => {
  for (const dim of ['emailTarget','mail']) {
    const h = await authHarness({limits:{...TEST_LIMITS,[dim]:[]}});
    expect((await h.register(await h.browser(),syntheticEmail())).status).toBe(503);
    expect(h.mailer.size).toBe(0);
  }
});

it('binds the OAuth callback to the actual state parameter and fails closed on invalid time', async () => {
  const g = await startTransaction({provider:'google', intent:'login', clientId:'synthetic',redirectUri:ORIGIN+'/auth/google/callback',
    bindingHash:'b'.repeat(64),sessionId:null,returnTo:'//elsewhere.invalid',now:T0.getTime()});
  const tx = g.transaction;
  const input = {provider:tx.provider,stateHash:tx.stateHash,bindingHash:tx.bindingHash,sessionId:null,now:T0.getTime()};
  for (const state of ['', 'different', g.state]) {
    const params = new URLSearchParams({ code:'synthetic',state });
    const result = await checkOAuthCallback(tx,{...input,params,now:state===g.state ? NaN : input.now});
    expect(result.ok).toBe(false);
  }
  expect(tx.returnTo).toBe('/account');
});

it('rejects not-yet-valid Google assertions and invalid provider timestamps', () => {
  const now = T0.getTime();
  const claims = {iss:'https://accounts.google.com',aud:'test',exp:now/1000+600,iat:now/1000,nonce:'test',sub:'1',nbf:now/1000+300};
  expect(validateGoogleClaims(claims,{clientId:'test',nonce:'test',now}).ok).toBe(false);
  for(const challenge_ts of ['2026-12-14 10:00:00Z',new Date(now+1000).toISOString()]) {
    expect(evaluateTurnstile({success:true,action:'register',hostname:'localhost',challenge_ts},{action:'register',hostname:'localhost',now:T0})).toBe('fail');
  }
});

it('rejects encoded auth loops, unsafe fallbacks and secret-bearing destinations', () => {
  for (const path of ['/%61uth/verify','/%2561pi/v2','/store?token=synthetic','/store?%63ode=x','/%zz']) {
    expect(safeReturnTo(path)).toBe('/account');
  }
  expect(safeReturnTo(null,'//elsewhere.invalid')).toBe('/account');
});

it('normalizes padded IPv6 with the same prefix and rejects padded IPv4', () => {
  expect(sourceSubject('0200:0abc:0:0::2')).toBe('v6:0200:0abc:0000:0000::/64');
  expect(sourceSubject('010.0.0.1')).toBeNull();
});

it('restores the signup proof and user state on late audit failure', async () => {
  const h = await authHarness();
  const b = await h.browser();
  const email = syntheticEmail();
  await h.register(b, email);
  const token = h.tokenOf(h.inbox(email)[0]!);
  await db.prepare("CREATE TRIGGER fail_issue BEFORE INSERT ON security_events WHEN NEW.event='session.issued' BEGIN SELECT RAISE(ABORT,'append_only'); END").run();
  try {
    expect((await h.verify(b, token)).ok).toBe(false);
    expect(await count('users','email=?',email)).toBe(0);
    expect(await count('auth_tokens','target_email=? AND consumed_at IS NULL',email)).toBe(1);
  } finally { await db.prepare('DROP TRIGGER fail_issue').run(); }
  expect((await h.verify(b, token)).status).toBe(200);
});

it('never reissues a session when the claimant loses the committed login response', async () => {
  const h = await authHarness();
  const { email } = await h.customer();
  const b = await h.browser();
  await h.requestLink(b,email);
  const token = h.tokenOf(h.inbox(email)[0]!);
  const lost = { ...b, cookies: new Map(b.cookies) };
  expect((await h.consume(lost,token)).status).toBe(200);
  expect((await h.consume(b,token)).status).toBe(400);
  expect((await h.refresh(b)).state).toBe('anonymous');
  expect(await count('sessions',"revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE email=?)",email)).toBe(2);
});

it('rejects a partially recorded acceptance and restores the old session', async () => {
  const u = await onboardedUser(await testKeys());
  const op = newOperation('user.transition', 'user', u.userId);
  const versions = await currentConsentVersions(db, T0, 'development');
  const [activate, seal] = activateUserStatements(db, op, {userId:u.userId,displayName:'Synthetic'}, T0);
  const records = consentRecordStatements(db, op, {
    userId: u.userId, termsVersion: versions.terms!, privacyVersion: versions.privacy!,
  }, T0);
  const result = await rotateSession(db, {...u.session,userId:u.userId},
    {userId:u.userId,kind:'customer',state:'active',method:'email_link',securityVersion:1,proofAt:T0}, T0,
    () => [activate!, records[0]!, seal!]);
  expect(result.ok).toBe(false);
  expect(await count('sessions', 'id=? AND revoked_at IS NULL', u.session.sessionId)).toBe(1);
  expect(await count('consent_records','user_id=?',u.userId)).toBe(0);
});

it('checks the proof deadline again after admission work', async () => {
  const h = await authHarness();
  const b = await h.browser();
  const email = syntheticEmail();
  await h.register(b,email);
  const token = h.tokenOf(h.inbox(email)[0]!);
  const entered = h.now();
  let reads = 0;
  h.rt.clock = () => ++reads === 1 ? entered : new Date(entered.getTime()+31*MIN);
  expect((await h.verify(b,token)).status).toBe(400);
  expect(await count('users','email=?',email)).toBe(0);
});

it('bounds actual UTF-8 bytes even for a short declared body', async () => {
  const h = await authHarness();
  const b = await h.browser();
  const res = await h.request(b,'POST','/register',{
    headers:{'Content-Length':'30'},contentType:'application/json',
    rawBody:JSON.stringify({email:'\u00e9'.repeat(2050)}),
  });
  expect(res.status).toBe(413);
  expect(h.pending()).toBe(0);
});
