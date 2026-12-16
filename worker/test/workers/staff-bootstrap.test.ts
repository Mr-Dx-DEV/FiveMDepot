import { it, expect } from 'vitest';
import { count, db } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('requires prior enrollment, races bootstrap once and denies unproved writes', async () => {
  const t = await staffHarness();
  const a = await t.enroll();
  const race = await Promise.all([t.operator('bootstrap', a.uid), t.operator('bootstrap', a.uid)]);
  expect(race.sort()).toEqual([false, true]);
  expect(await count('staff_roles')).toBe(1);
  expect(await count('staff_bootstrap')).toBe(1);
  const b = await t.active(a);
  expect((await b.ok()).state).toBe('active');
  for (const sql of [
    'DELETE FROM staff_bootstrap', 'UPDATE staff_bootstrap SET singleton=1', 'DELETE FROM staff_roles',
    'UPDATE staff_roles SET role=role', 'DELETE FROM staff_credentials', 'UPDATE users SET status=\'banned\'',
    'DELETE FROM activity_log', 'UPDATE activity_log SET action=action',
    'INSERT OR REPLACE INTO activity_log SELECT * FROM activity_log LIMIT 1',
    "INSERT INTO staff_roles VALUES('x','owner','x')",
  ]) await expect(db.prepare(sql).run(), sql).rejects.toThrow();
  expect(await count('staff_owners')).toBe(1);
  expect(await count('staff_context')).toBe(0);
});
