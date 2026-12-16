import { expect, it } from 'vitest';
import { mayPerform } from '../../src/domain/staff-policy';
import { issueSession } from '../../src/lib/session-store';
import { db, MIN } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('denies unknown roles, customer fallback, malformed ingress, stale primary and unproved sessions', async () => {
  for (const role of ['customer', 'admin', 'staff', '', null]) expect(mayPerform('active', role, 'grant')).toBe(false);
  expect(mayPerform('active', 'owner', 'unknown')).toBe(false);
  const t = await staffHarness();
  const { email } = await t.h.customer();
  const outsider = await t.login(email);
  expect((await outsider.send()).status).toBe(403);
  const a = await t.owner();
  const b = await t.login(a.email);
  await b.ok();
  const invalid: Record<string, string>[] = [{ 'cf-access-jwt-assertion': 'invalid' }, { origin: 'https://other.invalid' }, { 'x-csrf-token': 'wrong' }];
  for (const bad of invalid) {
    expect((await b.send({ command: 'start' }, bad)).status).toBe(403);
  }
  expect((await b.send({ command: 'options', intent: { action: 'grant', target: a.uid } })).status).toBe(403);
  expect((await b.send({ command: 'bootstrap' })).status).toBe(403);
  t.h.tick(5 * MIN);
  expect((await b.send({ command: 'start' })).status).toBe(403);
  const version = await db.prepare('SELECT security_version FROM users WHERE id=?').bind(a.uid).first<number>('security_version');
  for (const state of ['active', 'enrollment', 'mfa_pending', 'recovery'] as const) {
    const direct = await issueSession(db, {
      userId: a.uid, kind: 'staff', state, method: 'email_link', securityVersion: version!,
      proofAt: t.h.now(), mfaVerifiedAt: t.h.now()
    }, t.h.now());
    expect(direct.ok).toBe(false);
  }
});
