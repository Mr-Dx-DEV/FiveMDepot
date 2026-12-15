import { expect, it } from 'vitest';
import { count } from './support/identity-fixtures';
import { staffAuthenticator } from './support/staff-authenticator';
import { staffHarness } from './support/staff-harness';

it('uses the remaining key for step-up and refuses removal below two', async () => {
  const t = await staffHarness();
  const a = await t.owner();
  const live = await t.active(a);
  expect((await live.send(await live.signed('drop-key', a.first, a.second.id))).status).toBe(403);
  const replacement = await staffAuthenticator();
  await live.ok(await live.signed('register', a.first, undefined, replacement));
  expect(await count('staff_credentials')).toBe(3);
  const next = await t.active(a);
  await next.ok(await next.signed('drop-key', a.first, a.second.id));
  expect(await count('staff_credentials')).toBe(2);
  expect(await count('sessions', 'revoked_at IS NULL')).toBe(0);
});
