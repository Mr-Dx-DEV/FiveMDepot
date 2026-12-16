import { beforeAll, describe, expect, it } from 'vitest';
import { hostedParts } from '../../src/lib/hosted-runtime';
import { runIdentityScheduled } from '../../src/identity/scheduled';
import { sendNotice } from '../../src/identity/notices';
import { createLogger } from '../../src/lib/logger';
import { purgeExpiredIdentityRecords, countExpiredIdentityRecords, countDueDeletions } from '../../src/lib/identity-retention';
import { authHarness, publishSyntheticConsent, TEST_LIMITS } from './support/auth-harness';
import { count, DAY, db, HOUR, migrate, scheduledDeletionUser, testKeys } from './support/identity-fixtures';

const log = createLogger({ level: 'error' });
const good = (): Record<string, unknown> => ({
  HOSTED_IDENTITY: 'enabled', ENVIRONMENT: 'preview', SITE_ORIGIN: 'https://auth-preview.fivemdepot.com',
  RP_ID: 'auth-preview.fivemdepot.com', TRUSTED_ORIGINS: 'https://auth-preview.fivemdepot.com',
  OAUTH_CALLBACK_ORIGIN: 'https://auth-preview.fivemdepot.com',
  ACCESS_TEAM_DOMAIN: 'fivemdepot.cloudflareaccess.com', ACCESS_AUD: 'a'.repeat(64), ACCESS_OWNER_SUBJECT: 'owner-subject-0001',
  EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'no-reply@dev-mail.fivemdepot.com', TURNSTILE_SITE_KEY: '0x4AAAAAAAsynth',
  GOOGLE_CLIENT_ID: '1234-abc.apps.googleusercontent.com', DISCORD_CLIENT_ID: '123456789012345678',
  SESSION_SECRET: '1' + 'k'.repeat(40) + 'b', GOOGLE_CLIENT_SECRET: '2' + 'k'.repeat(40) + 'c', DISCORD_CLIENT_SECRET: '3' + 'k'.repeat(40) + 'd',
  TURNSTILE_SECRET_KEY: '4' + 'k'.repeat(40) + 'e', EMAIL_API_KEY: '5' + 'k'.repeat(40) + 'f', RESEND_WEBHOOK_SECRET: '6' + 'k'.repeat(40) + 'g',
});

describe('hosted runtime composition', () => {
  const neverFetch = (async () => { throw new Error('network is forbidden at construction'); }) as unknown as typeof fetch;

  it('constructs nothing unless the configuration is fully valid, and never touches the network', () => {
    expect(hostedParts(undefined, { fetchImpl: neverFetch })).toBeNull();
    expect(hostedParts({}, { fetchImpl: neverFetch })).toBeNull();
    expect(hostedParts({ ...good(), HOSTED_IDENTITY: undefined }, { fetchImpl: neverFetch })).toBeNull();
    expect(hostedParts({ ...good(), ENVIRONMENT: 'production' }, { fetchImpl: neverFetch })).toBeNull();
    expect(hostedParts({ ...good(), EMAIL_API_KEY: 'short' }, { fetchImpl: neverFetch })).toBeNull();
    const parts = hostedParts(good(), { fetchImpl: neverFetch })!;
    expect(parts.mailer.transport).toBe('resend');
    expect(parts.turnstile.transport).toBe('siteverify');
    expect(parts.oauth.transport.kind).toBe('live');
    expect(parts.relyingParty).toEqual({ rpId: 'auth-preview.fivemdepot.com', origin: 'https://auth-preview.fivemdepot.com', rpName: 'FiveMDepot' });
    expect(parts.config.purge).toBe('count-only');
  });

  it('admits only normalised real recipients, never the synthetic domain', () => {
    const { recipients } = hostedParts(good(), { fetchImpl: neverFetch })!;
    expect(recipients('person@gmail.com')).toBe(true);
    for (const bad of ['Person@Gmail.com', 'a@example.invalid', ' a@gmail.com', 'not-an-email', '']) expect(recipients(bad)).toBe(false);
  });

  it('keeps Access verification separate: no token, no key, no ingress', async () => {
    const parts = hostedParts(good(), { fetchImpl: (async () => new Response('down', { status: 503 })) as unknown as typeof fetch })!;
    expect(await parts.verifyAccess(new Request('https://auth-preview.fivemdepot.com/api/v2/admin/session'), Date.now())).toBe(false);
  });
});

describe('scheduled critical notices and count-only retention', () => {
  const tight = { ...TEST_LIMITS, criticalMail: [{ windowSeconds: 3600, cap: 1 }] };
  beforeAll(async () => {
    await migrate();
    await publishSyntheticConsent();
  });

  it('sends a held critical notice exactly once even when two runs race, and deletes nothing', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(400 * DAY);
    const keys = await testKeys();
    const filler = await scheduledDeletionUser(keys, h.now());
    await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: filler.userId, deletionRequestId: filler.requestId });
    h.notices(filler.email);
    const next = await scheduledDeletionUser(keys, h.now());
    await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: next.userId, deletionRequestId: next.requestId });
    expect(h.notices(next.email)).toHaveLength(0);
    expect(await count('mail_deliveries', "state = 'held' AND user_id = ?", next.userId)).toBe(1);

    h.tick(HOUR + 1);
    const before = { sessions: await count('sessions'), users: await count('users'), requests: await count('deletion_requests') };
    const [a, b] = await Promise.all([runIdentityScheduled(h.rt, log), runIdentityScheduled(h.rt, log)]);
    expect(a.criticalSent + b.criticalSent).toBe(1);
    expect(h.notices(next.email).map((m) => m.template)).toEqual(['deletion-scheduled']);
    expect(await count('mail_deliveries', "state = 'held'")).toBe(0);
    // A later run has nothing left to send and spends nothing.
    expect((await runIdentityScheduled(h.rt, log)).criticalSent).toBe(0);
    expect(h.notices(next.email)).toHaveLength(0);
    expect({ sessions: await count('sessions'), users: await count('users'), requests: await count('deletion_requests') }).toEqual(before);
    expect(a.mode).toBe('count-only');
  });

  it('counts due deletions and expired records without purging, and matches what a purge would remove', async () => {
    const h = await authHarness();
    h.tick(900 * DAY);
    const user = await scheduledDeletionUser(await testKeys(), new Date(h.now().getTime() - 30 * DAY));
    const due = await countDueDeletions(db, h.now());
    expect(due.due).toBeGreaterThanOrEqual(1);
    const report = await runIdentityScheduled(h.rt, log);
    expect(report.deletions).toEqual(await countDueDeletions(db, h.now()));
    expect(await count('deletion_requests', 'id = ? AND purged_at IS NULL', user.requestId)).toBe(1);
    const planned = await countExpiredIdentityRecords(db, h.now());
    const rows = (t: string) => count(t);
    const snapshot = { s: await rows('sessions'), e: await rows('security_events'), m: await rows('mail_deliveries') };
    expect(await countExpiredIdentityRecords(db, h.now())).toEqual(planned); // reading twice changes nothing
    expect({ s: await rows('sessions'), e: await rows('security_events'), m: await rows('mail_deliveries') }).toEqual(snapshot);
    // Parity: the destructive twin removes exactly what the count predicted (same predicates, same limit).
    // Row deltas, not D1 `changes`, which also counts cascaded child rows.
    const tables = { sessions: 'sessions', authTokens: 'auth_tokens', securityEvents: 'security_events', mailDeliveries: 'mail_deliveries', oauthTransactions: 'oauth_transactions', proofRequests: 'proof_requests' } as const;
    const beforeRows = Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([k, t]) => [k, await count(t)])));
    await purgeExpiredIdentityRecords(db, h.now());
    for (const [k, t] of Object.entries(tables)) {
      expect(beforeRows[k]! - (await count(t)), k).toBe(planned[k as keyof typeof planned]);
    }
    expect(await countExpiredIdentityRecords(db, h.now())).toMatchObject({ authTokens: 0, securityEvents: 0, mailDeliveries: 0 });
  });
});
