import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';

const { DB: db, TEST_MIGRATIONS: migrations } = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };

it('aborts a dirty 0001 upgrade without losing rows, then preserves every column and index on upgrade and replay', async () => {
  await applyD1Migrations(db, migrations.slice(0, 1));
  const read = async () => (await db.batch([
    db.prepare('SELECT * FROM site_settings'),
    db.prepare('SELECT * FROM activity_log'),
    db.prepare('SELECT * FROM webhook_events'),
    db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name"),
  ])).map((r) => r.results);
  await db.batch([
    db.prepare("INSERT INTO site_settings(key,value,updated_by) VALUES ('a','true','test')"),
    db.prepare("INSERT INTO activity_log(id,actor_type,action,details) VALUES ('audit','system','test','{}')"),
    db.prepare("INSERT INTO webhook_events(id,provider,event_id,event_type,payload_hash,status,attempts) VALUES ('evt','tebex','test','x',?,'failed',2)").bind('z'.repeat(64)),
  ]);
  const dirty = await read();
  await expect(applyD1Migrations(db, migrations.slice(0, 2))).rejects.toThrow(/CHECK constraint/);
  expect(await read()).toEqual(dirty);
  expect(await db.prepare('SELECT COUNT(*) AS n FROM d1_migrations').first('n')).toBe(1);
  await db.prepare('UPDATE webhook_events SET payload_hash=?').bind('01Ab'.repeat(16)).run();
  const clean = await read();
  await applyD1Migrations(db, migrations.slice(0, 2));
  await applyD1Migrations(db, migrations.slice(0, 2));
  expect(await read()).toEqual(clean);
  expect(await db.prepare('SELECT COUNT(*) AS n FROM d1_migrations').first('n')).toBe(2);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
