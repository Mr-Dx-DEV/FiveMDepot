import { applyD1Migrations } from 'cloudflare:test';
import { beforeAll, expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { CLEANUP, purgeBatch, rows, schema, scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Exercise the 0012 purge guard on an isolated 0013 database before lifecycle seals.
const migrations = testEnv.TEST_MIGRATIONS.slice(0, 13);

// One real fixture on this file's isolated D1. Keep dependent operations together.
async function prepareFixture() {
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(13);
  const originalSchema = await schema();
  await publishSyntheticConsent();
  const h = await authHarness();
  await h.flush();
  return { h, originalSchema };
}

let fixture: Awaited<ReturnType<typeof prepareFixture>>;
beforeAll(async () => { fixture = await prepareFixture(); });

it('0012 refuses a purge that keeps a session, a proof, or a preference, and rolls the batch back', async () => {
  const { h, originalSchema } = fixture;
  for (const [name, keep, setup] of [
    ['session', CLEANUP.sessions, {}],
    ['proof', CLEANUP.proofs, {}],
    ['preference', CLEANUP.preferences, { preference: true }],
  ] as const) {
    const a = await scheduled(h, setup);
    const before = await rows();
    await expect(purgeBatch(a.uid, a.requestId, a.purgeAfter, [keep]), name).rejects.toThrow(/account_purge_invalid/);
    expect(await rows(), `${name}: rolled back`).toEqual(before);
    expect(await count('users', "id = ? AND status <> 'deleted'", a.uid), name).toBe(1);
    expect(await count('deletion_requests', 'user_id = ? AND purged_at IS NULL', a.uid), name).toBe(1);
  }
  expect(await schema()).toEqual(originalSchema);
  expect(await count('d1_migrations')).toBe(13);
  await h.flush();
  expect(h.pending()).toBe(0);
});
