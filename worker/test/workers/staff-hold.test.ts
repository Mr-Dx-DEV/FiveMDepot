import { expect, it } from 'vitest';
import { scheduled, setDeletionHold } from './support/account-owner-fixtures';
import { count, db, MIN } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('denies legacy and direct changes, requires the exact proof and all notices for both hold transitions', async () => {
  const t = await staffHarness();
  const a = await t.owner();
  const b = await t.active(a);
  const pending = await scheduled(t.h, { preference: true });
  const target = pending.requestId;
  for (const action of ['hold', 'release']) {
    const value = action === 'hold';
    const before = await count('activity_log');
    expect(await setDeletionHold(db, target, value, t.h.now())).toBe(false);
    await expect(db.prepare('UPDATE deletion_requests SET hold=?,hold_changed_at=? WHERE id=?')
      .bind(Number(value), t.h.now().toISOString(), target).run()).rejects.toThrow(/staff_proof/);
    expect(await count('activity_log')).toBe(before);
    const expired = await b.signed(action, a.first, target);
    t.h.tick(5 * MIN);
    expect((await b.send(expired)).status).toBe(403);
    const signed = await b.signed(action, a.first, target);
    for (const intent of [{ action, target: crypto.randomUUID() }, { action: value ? 'release' : 'hold', target }]) {
      expect((await b.send({ ...signed, intent })).status).toBe(403);
    }
    const proofs = await count('staff_proofs');
    const alerts = await count('staff_alerts');
    await db.prepare(`CREATE TRIGGER missing_subject BEFORE INSERT ON staff_alerts
      WHEN NEW.recipient IN (SELECT user_id FROM deletion_requests) BEGIN SELECT RAISE(IGNORE); END`).run();
    expect((await b.send(signed)).status).toBe(403);
    expect(await count('staff_proofs')).toBe(proofs);
    expect(await count('staff_alerts')).toBe(alerts);
    expect(await count('deletion_requests', 'id=? AND hold=?', target, Number(!value))).toBe(1);
    await db.prepare('DROP TRIGGER missing_subject').run();
    await b.ok(signed);
    expect((await b.send(signed)).status).toBe(403);
    const receipts = await db.prepare(`SELECT l.id FROM activity_log l JOIN staff_proofs p ON l.id=p.operation
      JOIN deletion_requests d ON d.id=l.entity_id AND d.hold_changed_at=l.created_at
      WHERE l.action=? AND l.entity_id=? AND l.user_id=? AND d.hold=? AND json_extract(l.details,'$.result')='success'`)
      .bind(action, target, a.uid, Number(value)).all<{ id: string }>();
    expect(receipts.results).toHaveLength(1);
    const op = receipts.results[0]!.id;
    for (const id of [pending.uid, a.uid]) expect(await count('staff_alerts', 'operation=? AND recipient=?', op, id)).toBe(1);
    await expect(db.prepare("UPDATE activity_log SET action='changed' WHERE id=?").bind(op).run()).rejects.toThrow(/audit_immutable/);
  }
});
