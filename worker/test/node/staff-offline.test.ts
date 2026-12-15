import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';

it('runs the real offline CLI on a disposable schema and never leaves a half-written denial', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'staff-cli-'));
  const folder = join(cwd, '.wrangler', 'fourh');
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(join(folder, 'operator.sqlite'));
  try {
    for (const name of readdirSync('worker/migrations').filter(n => n.endsWith('.sql')).sort()) {
      db.exec(readFileSync(join('worker/migrations', name), 'utf8'));
    }
    const invoke = (target: string) => spawnSync(process.execPath,
      [resolve('scripts/staff-offline.mjs'), 'development', 'bootstrap', target], { cwd, encoding: 'utf8' });
    const absent = crypto.randomUUID();
    const refused = invoke(absent);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('Offline rehearsal refused');
    expect(refused.stderr).not.toContain(absent);
    const malformed = 'unvalidated@example.invalid';
    expect(invoke(malformed).status).toBe(1);
    const pairs = db.prepare(`SELECT a.action,a.entity_id,a.details,e.user_id,e.details AS metadata
      FROM activity_log a JOIN security_events e ON e.operation_id=a.id AND e.created_at=a.created_at
      WHERE a.actor_type='system' AND a.ip_hash IS NULL AND json_extract(a.details,'$.result')='denied'
      AND e.event='staff.denied' AND e.outcome='blocked' ORDER BY a.rowid`).all();
    expect(pairs.map(p => p.action)).toEqual(['bootstrap', 'invalid-command']);
    expect(pairs.every(p => p.user_id === null && p.metadata === null)).toBe(true);
    expect(JSON.stringify(pairs)).not.toContain(malformed);
    db.exec("CREATE TRIGGER broken BEFORE INSERT ON security_events BEGIN SELECT RAISE(ABORT,'sensitive diagnostic'); END");
    const unavailable = invoke(absent);
    expect(unavailable.status).toBe(2);
    expect(unavailable.stderr).toContain('unavailable');
    expect(unavailable.stderr).not.toContain('sensitive diagnostic');
    for (const table of ['activity_log', 'security_events']) expect(db.prepare('SELECT count(*) n FROM ' + table).get()?.n).toBe(2);
    for (const table of ['staff_context', 'staff_receipts', 'staff_bootstrap', 'staff_roles']) {
      expect(db.prepare('SELECT count(*) n FROM ' + table).get()?.n).toBe(0);
    }
  } finally {
    db.close();
    rmSync(cwd, { recursive: true, force: true });
  }
});
