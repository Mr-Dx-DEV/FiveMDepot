import { URL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
const { offlineAttempt } = await import(new URL('../worker/src/lib/staff-operator.ts', import.meta.url).href);

// This command only rehearses offline changes on a disposable copy. Never open Wrangler state.
const file = resolve('.wrangler/fourh/operator.sqlite');
if (realpathSync(file) !== file) throw new Error('Expected an isolated operator copy');
const [environment, action, target, from, approval, ...extra] = process.argv.slice(2);
const { list, denial } = offlineAttempt({ environment, action, target, from, approval }, new Date(), extra.length > 0);
const db = new DatabaseSync(file);

/** @param {typeof denial} statements */
function transaction(statements) {
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [sql, values] of statements) db.prepare(sql).run(...values);
    db.exec('COMMIT');
  } catch {
    if (db.isTransaction) db.exec('ROLLBACK');
    return false;
  }
  return true;
}

try {
  db.exec('PRAGMA foreign_keys=ON');
  if (list && transaction(list)) {
    console.log('Offline rehearsal committed on isolated development copy');
  } else {
    if (!transaction(denial)) throw new Error();
    process.exitCode = 1;
    console.error('Offline rehearsal refused');
  }
} catch {
  process.exitCode = 2;
  console.error('Offline rehearsal unavailable. Check the audit records before retrying.');
} finally {
  db.close();
}
