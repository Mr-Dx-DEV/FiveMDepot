import { applyD1Migrations } from 'cloudflare:test';
import { beforeAll, expect, it } from 'vitest';
import { rowIn, STATES } from './support/delivery-fixtures';
import { at, count, db, testEnv } from './support/identity-fixtures';

const ALLOWED = [
  'held>pending', 'held>rejected',
  'pending>accepted', 'pending>rejected', 'pending>suppressed', 'pending>delayed', 'pending>unknown',
  'unknown>accepted', 'unknown>rejected', 'unknown>suppressed', 'unknown>delayed',
  'delayed>accepted', 'delayed>rejected', 'delayed>suppressed',
  'accepted>rejected', 'accepted>suppressed',
];

beforeAll(async () => {
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS.slice(0, 11));
  expect(await count('d1_migrations')).toBe(11);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

it('rejects non-canonical update times on 0011', async () => {
  const pending = await rowIn('pending');
  // Values that sort after the current one, so the CHECK decides and not the ordering guard.
  for (const value of ['invalid', '2027-02-30T10:00:00.000Z', '2027-01-01T00:00:00Z']) {
    await expect(db.prepare("UPDATE mail_deliveries SET state = 'accepted', updated_at = ? WHERE id = ?").bind(value, pending).run())
      .rejects.toThrow(/CHECK constraint/);
  }
});

// Every pair starts from its own row, regardless of test order.
it.each(STATES)('enforces all seven transitions from %s on 0011', async (from) => {
  for (const to of STATES) {
    const id = await rowIn(from);
    const write = db.prepare('UPDATE mail_deliveries SET state = ?, updated_at = ? WHERE id = ?').bind(to, at(2).toISOString(), id).run();
    if (ALLOWED.includes(`${from}>${to}`)) await write;
    else await expect(write).rejects.toThrow(/mail_delivery_invalid/);
  }
});
