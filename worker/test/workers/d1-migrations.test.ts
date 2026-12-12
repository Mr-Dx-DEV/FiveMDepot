import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// Local D1 (Miniflare) from wrangler.jsonc env "development"; migrations come from
// vitest.config.ts (readD1Migrations('./worker/migrations')).
const testEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
const db = testEnv.DB;

const sha = 'a'.repeat(64);

describe('platform integrity', () => {
  const inserts = [
    ['settings', "INSERT INTO site_settings(key,value) VALUES (?,'false')"],
    ['audit', "INSERT INTO activity_log(id,actor_type,action) VALUES (?,'system','test')"],
    ['events', "INSERT INTO webhook_events(id,provider,event_id,event_type,payload_hash) VALUES (?,'tebex',hex(randomblob(16)),'x',hex(zeroblob(32)))"],
  ] as const;
  for (const [name, sql] of inserts) {
    it(name + ' rejects null keys', async () => {
      await expect(db.prepare(sql).bind(null).run()).rejects.toThrow(/NOT NULL constraint/);
    });
    it(name + ' rejects duplicate keys', async () => {
      const stmt = db.prepare(sql).bind('same-key');
      await stmt.run();
      await expect(stmt.run()).rejects.toThrow(/UNIQUE constraint/);
    });
  }
  it('rejects nonhex digests and noninteger attempt counts', async () => {
    const insert = db.prepare("INSERT INTO webhook_events(id,provider,event_id,event_type,payload_hash,attempts) VALUES ('bad','tebex','bad','x',?,?)");
    await expect(insert.bind('z'.repeat(64), 0).run()).rejects.toThrow(/CHECK constraint/);
    await expect(insert.bind(sha, 1.5).run()).rejects.toThrow(/CHECK constraint/);
  });
  it('enforces references to platform keys and prevents orphans in D1', async () => {
    // No production child table exists yet. Exercise the real parent with a test-only child.
    await db.prepare('CREATE TABLE test_ref (setting TEXT NOT NULL REFERENCES site_settings(key) ON DELETE RESTRICT)').run();
    await expect(db.prepare("INSERT INTO test_ref VALUES ('absent')").run()).rejects.toThrow(/FOREIGN KEY/);
    await db.prepare("INSERT INTO site_settings(key,value) VALUES ('parent','true')").run();
    await db.prepare("INSERT INTO test_ref VALUES ('parent')").run();
    await expect(db.prepare("DELETE FROM site_settings WHERE key='parent'").run()).rejects.toThrow(/FOREIGN KEY/);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });
});

beforeAll(async () => {
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
});

describe('D1 migrations', () => {
  it('records every migration file as applied', async () => {
    const { results } = await db.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(testEnv.TEST_MIGRATIONS.map((m) => m.name));
    expect(results[0]?.name).toBe('0001_platform.sql');
  });

  it('is idempotent (re-applying is a no-op)', async () => {
    await expect(applyD1Migrations(db, testEnv.TEST_MIGRATIONS)).resolves.toBeUndefined();
  });

  it('creates the platform tables', async () => {
    const { results } = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('site_settings', 'activity_log', 'webhook_events') ORDER BY name")
      .all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(['activity_log', 'site_settings', 'webhook_events']);
  });
});

describe('site_settings', () => {
  it('stores JSON values with an ISO-8601 UTC timestamp', async () => {
    await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind('store.name', JSON.stringify('FiveMDepot')).run();
    const row = await db.prepare('SELECT value, updated_at FROM site_settings WHERE key = ?').bind('store.name').first<{ value: string; updated_at: string }>();
    expect(JSON.parse(row!.value)).toBe('FiveMDepot');
    expect(row!.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('rejects values that are not JSON', async () => {
    await expect(db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)').bind('bad', 'not json').run()).rejects.toThrow(/CHECK constraint/);
  });

  it('upserts with ON CONFLICT', async () => {
    const upsert = db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    await upsert.bind('maintenance', 'false').run();
    await upsert.bind('maintenance', 'true').run();
    const row = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind('maintenance').first<{ value: string }>();
    expect(row!.value).toBe('true');
  });
});

describe('activity_log', () => {
  it('accepts a valid audit entry', async () => {
    const res = await db
      .prepare('INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), 'u-1', 'admin', 'product.update', 'product', 'p-1', JSON.stringify({ field: 'title' }))
      .run();
    expect(res.meta.changes).toBe(1);
  });

  it('rejects an unknown actor type and invalid details JSON', async () => {
    const insert = db.prepare('INSERT INTO activity_log (id, actor_type, action, details) VALUES (?, ?, ?, ?)');
    await expect(insert.bind(crypto.randomUUID(), 'robot', 'x', null).run()).rejects.toThrow(/CHECK constraint/);
    await expect(insert.bind(crypto.randomUUID(), 'system', 'x', '{oops').run()).rejects.toThrow(/CHECK constraint/);
  });
});

describe('webhook_events', () => {
  const insert = () =>
    db.prepare('INSERT INTO webhook_events (id, provider, event_id, event_type, payload_hash) VALUES (?, ?, ?, ?, ?)');

  it('defaults new events to received with zero attempts', async () => {
    await insert().bind(crypto.randomUUID(), 'tebex', 'evt-1', 'payment.completed', sha).run();
    const row = await db.prepare('SELECT status, attempts, processed_at FROM webhook_events WHERE event_id = ?').bind('evt-1').first();
    expect(row).toEqual({ status: 'received', attempts: 0, processed_at: null });
  });

  it('makes a replayed event a no-op (idempotency key: provider + event_id)', async () => {
    await expect(insert().bind(crypto.randomUUID(), 'tebex', 'evt-1', 'payment.completed', sha).run()).rejects.toThrow(/UNIQUE constraint/);
    const ignored = await db
      .prepare('INSERT OR IGNORE INTO webhook_events (id, provider, event_id, event_type, payload_hash) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), 'tebex', 'evt-1', 'payment.completed', sha)
      .run();
    expect(ignored.meta.changes).toBe(0);
  });

  it('rejects unknown providers, statuses and malformed hashes', async () => {
    await expect(insert().bind(crypto.randomUUID(), 'paypal', 'evt-2', 'x', sha).run()).rejects.toThrow(/CHECK constraint/);
    await expect(insert().bind(crypto.randomUUID(), 'tebex', 'evt-3', 'x', 'short').run()).rejects.toThrow(/CHECK constraint/);
    await expect(
      db.prepare("UPDATE webhook_events SET status = 'done' WHERE event_id = ?").bind('evt-1').run(),
    ).rejects.toThrow(/CHECK constraint/);
  });

  it('marks an event processed only through a conditional update', async () => {
    const mark = db.prepare(
      "UPDATE webhook_events SET status = 'processed', processed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE provider = ? AND event_id = ? AND status != 'processed'",
    );
    expect((await mark.bind('tebex', 'evt-1').run()).meta.changes).toBe(1);
    expect((await mark.bind('tebex', 'evt-1').run()).meta.changes).toBe(0);
  });
});
