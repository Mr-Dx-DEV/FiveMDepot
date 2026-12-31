/** A backup of the whole test database, and a real restore of it. A restore asks no trigger for permission. */
import { db } from './identity-fixtures';

type Row = Record<string, unknown>;
export type Copy = Record<string, Row[]>;

const tablesOf = async () => (await db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY rowid`)
  .all<{ name: string }>()).results.map((r) => r.name);

export async function backup(): Promise<Copy> {
  const names = await tablesOf();
  // Without the columns that the database computes itself.
  const columns = await db.batch<{ name: string }>(names.map((n) => db.prepare('SELECT name FROM pragma_table_xinfo(?) WHERE hidden = 0 ORDER BY cid').bind(n)));
  const rows = await db.batch<Row>(names.map((n, i) => db.prepare(`SELECT ${columns[i]!.results.map((c) => `"${c.name}"`).join(', ')} FROM "${n}"`)));
  return Object.fromEntries(names.map((n, i) => [n, rows[i]!.results]));
}

/** Tables that others refer to come first. */
async function parentsFirst(names: string[]): Promise<string[]> {
  const refs = new Map<string, string[]>();
  for (const n of names) refs.set(n, (await db.prepare(`SELECT "table" AS t FROM pragma_foreign_key_list(?)`).bind(n).all<{ t: string }>()).results.map((r) => r.t).filter((t) => t !== n));
  const order: string[] = [];
  for (let left = names; left.length;) {
    const ready = left.filter((n) => refs.get(n)!.every((t) => order.includes(t) || !names.includes(t)));
    const next = ready.length ? ready : left; // a cycle is checked at the end of the transaction
    order.push(...next);
    left = left.filter((n) => !next.includes(n));
  }
  return order;
}

export async function restoreTo(copy: Copy): Promise<void> {
  const names = await parentsFirst(Object.keys(copy));
  const triggers = (await db.prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger'`).all<{ name: string; sql: string }>()).results;
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = on'),
    ...triggers.map((t) => db.prepare(`DROP TRIGGER "${t.name}"`)),
    ...[...names].reverse().map((n) => db.prepare(`DELETE FROM "${n}"`)),
    ...names.flatMap((n) => copy[n]!.map((row) => {
      const columns = Object.keys(row);
      return db.prepare(`INSERT INTO "${n}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).bind(...Object.values(row));
    })),
    ...triggers.map((t) => db.prepare(t.sql)),
  ]);
}

/** Back to a database without any table, for tests of the migrations themselves. */
export async function emptyDatabase(): Promise<void> {
  const names = await parentsFirst(await tablesOf());
  const views = (await db.prepare(`SELECT type, name FROM sqlite_master WHERE type IN ('view', 'trigger')`).all<{ type: string; name: string }>()).results;
  if (!names.length) return;
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = on'),
    ...views.map((v) => db.prepare(`DROP ${v.type} "${v.name}"`)),
    ...[...names].reverse().map((n) => db.prepare(`DROP TABLE "${n}"`)),
  ]);
}
