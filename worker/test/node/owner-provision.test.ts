/** The owner's provisioning tool against disposable databases. It never opens a remote one here. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/owner-provision.mjs');
interface Tool {
  TARGET: { environment: string; name: string; id: string };
  parseCommand(args: string[], read?: (path: string) => Uint8Array): { kind: string; confirm: string };
  apply(db: unknown, command: unknown, now: Date): Promise<boolean>;
}
const tool = await import(/* @vite-ignore */ pathToFileURL(SCRIPT).href) as Tool;
const legal = (text = 'Approved legal text. '.repeat(20)) => () => Buffer.from(text);

/** The part of D1 the tool uses: prepared statements and a batch that is one transaction. */
function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of readdirSync('worker/migrations').filter((n) => n.endsWith('.sql')).sort()) sqlite.exec(readFileSync(join('worker/migrations', name), 'utf8'));
  const prepare = (sql: string) => {
    const bound = (values: SQLInputValue[]) => ({ run: async () => execute(sql, values), execute: () => execute(sql, values), bind: (...next: SQLInputValue[]) => bound(next) });
    return bound([]);
  };
  const execute = (sql: string, values: SQLInputValue[]) => /^\s*SELECT/i.test(sql) ? sqlite.prepare(sql).all(...values) : sqlite.prepare(sql).run(...values);
  const d1 = {
    prepare,
    async batch(list: Array<{ execute(): unknown }>) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = list.map((s) => s.execute());
        sqlite.exec('COMMIT');
        return out;
      } catch (error) {
        if (sqlite.isTransaction) sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const count = (sql: string, ...values: SQLInputValue[]) => Number(sqlite.prepare(`SELECT count(*) AS n FROM ${sql}`).get(...values)!.n);
  return { sqlite, d1, count };
}

/** A verified account without the sign-up that the identity tests cover. The staff guards stay in place. */
function verifiedUser(sqlite: DatabaseSync) {
  const guards = sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'users' AND sql LIKE '%BEFORE INSERT%'`).all();
  for (const { name } of guards) sqlite.exec(`DROP TRIGGER ${String(name)}`);
  const id = crypto.randomUUID();
  const at = new Date(Date.now() - 60_000).toISOString();
  sqlite.prepare(`INSERT INTO users (id, email, display_name, status, email_verified_at, created_at, updated_at) VALUES (?, ?, 'Synthetic', 'active', ?, ?, ?)`)
    .run(id, `${id}@example.invalid`, at, at, at);
  return id;
}

describe('commands', () => {
  it('are fixed to the preview database and refuse everything unexpected', () => {
    expect(tool.TARGET).toMatchObject({ environment: 'preview', name: 'fivemdepot-dev' });
    expect(readFileSync('wrangler.jsonc', 'utf8')).toContain(`"database_id": "${tool.TARGET.id}"`);
    const id = crypto.randomUUID();
    for (const args of [[], ['invite'], ['invite', 'not-an-id'], ['invite', id, 'extra'], ['transfer', id], ['bootstrap', id, '--env=production'],
      ['publish', 'terms', 'v1', 'f', 'tomorrow', 'approval'], ['publish', 'cookies', 'v1', 'f', '2027-01-01T00:00:00Z', 'approval'],
      ['publish', 'terms', 'v1', 'f', '2027-01-01T00:00:00Z', 'x'], ['publish', 'terms', 'bad version', 'f', '2027-01-01T00:00:00Z', 'approval']]) {
      expect(() => tool.parseCommand(args, legal()), args.join(' ')).toThrow();
    }
    expect(() => tool.parseCommand(['publish', 'terms', 'v1', 'f', '2027-01-01T00:00:00Z', 'approval'], legal('TODO'))).toThrow(/too short/);
    for (const sample of ['Synthetic text. ', 'Placeholder. ', 'TODO: write this. ']) {
      expect(() => tool.parseCommand(['publish', 'refunds', 'v1', 'f', '2027-01-01T00:00:00Z', 'approval'], legal(sample.repeat(30)))).toThrow(/sample/);
    }
  });

  it('print only, by default, and --apply needs a person at a terminal', () => {
    const id = crypto.randomUUID();
    const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', input: id + '\n' });
    const dry = run('invite', id);
    expect(dry.status, dry.stderr).toBe(0);
    for (const text of ['fivemdepot-dev', tool.TARGET.id, id, 'Dry run']) expect(dry.stdout).toContain(text);
    const unattended = run('invite', id, '--apply');
    expect(unattended.status).toBe(2);
    expect(unattended.stderr).toContain('person at a terminal');
    expect(run('transfer', id).status).toBe(2);
  });
});

describe('first owner', () => {
  it('needs a verified user, an invitation and ten recovery codes, and happens once', async () => {
    const { sqlite, d1, count } = database();
    const invite = (id: string) => tool.apply(d1, tool.parseCommand(['invite', id]), new Date());
    const bootstrap = (id: string) => tool.apply(d1, tool.parseCommand(['bootstrap', id]), new Date());
    expect(await invite(crypto.randomUUID())).toBe(false);
    const id = verifiedUser(sqlite);
    expect(await bootstrap(id)).toBe(false);
    const both = await Promise.all([invite(id), invite(id)]);
    expect(both.sort()).toEqual([false, true]);
    expect(await invite(verifiedUser(sqlite))).toBe(false);
    // Invited, but no keys and codes yet.
    expect(await bootstrap(id)).toBe(false);
    expect(count('staff_roles')).toBe(0);
    expect(count('staff_bootstrap')).toBe(0);
    expect(count(`activity_log WHERE action = 'invite' AND json_extract(details, '$.result') = 'success'`)).toBe(1);
    expect(count(`activity_log WHERE json_extract(details, '$.result') = 'denied'`)).toBe(5);
    sqlite.close();
  });

  it('changes nothing when the audit cannot be written', async () => {
    const { sqlite, d1, count } = database();
    const id = verifiedUser(sqlite);
    sqlite.exec(`CREATE TRIGGER no_audit BEFORE INSERT ON activity_log BEGIN SELECT RAISE(ABORT, 'outage'); END`);
    await expect(tool.apply(d1, tool.parseCommand(['invite', id]), new Date())).rejects.toThrow();
    expect(count('staff_members')).toBe(0);
    sqlite.close();
  });
});

describe('legal versions', () => {
  const publish = (version: string, effective: Date, document = 'terms') =>
    tool.parseCommand(['publish', document, version, 'file', effective.toISOString(), 'Owner approval 2026-12-17'], legal());

  it('saves the checksum and approval once, never a version from the past', async () => {
    const { sqlite, d1, count } = database();
    const now = new Date();
    expect(await tool.apply(d1, publish('2026-12', now), now)).toBe(true);
    expect(await tool.apply(d1, publish('2026-12', new Date(now.getTime() + 60_000)), now)).toBe(false);
    expect(await tool.apply(d1, publish('2026-11', new Date(now.getTime() - 86_400_000)), now)).toBe(false);
    expect(count('consent_documents')).toBe(1);
    // The same text is what the site shows. The refund policy and the contact page need no consent version.
    expect(sqlite.prepare('SELECT document, version, body, synthetic FROM legal_texts').all()).toEqual([{ document: 'terms', version: '2026-12', body: 'Approved legal text. '.repeat(20), synthetic: 0 }]);
    expect(await tool.apply(d1, publish('2026-12', now, 'refunds'), now)).toBe(true);
    expect([count('consent_documents'), count('legal_texts')]).toEqual([1, 2]);
    const row = sqlite.prepare(`SELECT details FROM activity_log WHERE action = 'legal.publish' AND entity_id = 'terms:2026-12' ORDER BY rowid LIMIT 1`).get()!;
    expect(JSON.parse(String(row.details))).toMatchObject({ result: 'success', approval: 'Owner approval 2026-12-17', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(count(`activity_log WHERE action = 'legal.publish' AND json_extract(details, '$.result') = 'denied'`)).toBe(2);
    sqlite.close();
  });

  it('reads the approved text from a file', () => {
    const folder = mkdtempSync(join(tmpdir(), 'legal-'));
    try {
      const file = join(folder, 'terms.txt');
      writeFileSync(file, 'Approved legal text. '.repeat(20));
      expect(tool.parseCommand(['publish', 'privacy', 'v1', file, '2027-01-01T00:00:00Z', 'approval']).kind).toBe('publish');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
