import { expect, it } from 'vitest';
import { count, db } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('pairs refused and failed offline writes with a private security event after rollback or fails closed', async () => {
  const t = await staffHarness();
  const a = await t.enroll();
  const receipts = await count('staff_receipts');
  const alerts = await count('staff_alerts');
  await db.prepare("CREATE TRIGGER late_failure BEFORE INSERT ON staff_alerts BEGIN SELECT RAISE(ABORT,'private'); END").run();
  expect(await t.operator('bootstrap', a.uid)).toBe(false);
  expect(await count('staff_bootstrap')).toBe(0);
  expect(await count('staff_roles')).toBe(0);
  expect(await count('staff_receipts')).toBe(receipts);
  expect(await count('staff_alerts')).toBe(alerts);
  await db.prepare('DROP TRIGGER late_failure').run();
  expect(await t.operator('bootstrap', a.uid)).toBe(true);
  const events = await count('security_events'), audit = await count('activity_log');
  expect(await t.operator('bootstrap', a.uid)).toBe(false);
  expect(await count('security_events')).toBe(events + 1);
  expect(await count('activity_log')).toBe(audit + 1);
  expect(await t.operator('bootstrap', a.email)).toBe(false);
  const pairs = await db.prepare(`SELECT a.id,a.action,a.details,a.entity_id,e.details event_details FROM activity_log a
    JOIN security_events e ON e.operation_id=a.id AND e.created_at=a.created_at
    WHERE a.user_id='offline' AND a.ip_hash IS NULL AND json_extract(a.details,'$.result')='denied'
    AND e.event='staff.denied' AND e.outcome='blocked' AND e.user_id IS NULL AND e.method IS NULL ORDER BY a.rowid`).all();
  expect(pairs.results.map(r => r.action)).toEqual(['bootstrap', 'bootstrap', 'invalid-command']);
  for (const row of pairs.results) {
    expect(row.event_details).toBeNull();
    expect(JSON.parse(String(row.details))).toEqual({ operation: row.id, result: 'denied' });
  }
  expect(JSON.stringify(pairs.results)).not.toContain(a.email);
  expect(JSON.stringify(pairs.results)).not.toContain('private');
  await db.prepare("CREATE TRIGGER no_events BEFORE INSERT ON security_events BEGIN SELECT RAISE(IGNORE); END").run();
  await expect(t.operator('bootstrap', a.uid)).rejects.toThrow(/audit unavailable/);
  expect(await count('activity_log')).toBe(audit + 2);
  expect(await count('security_events')).toBe(events + 2);
  expect(await count('staff_bootstrap')).toBe(1);
  expect(await count('staff_owners')).toBe(1);
});
