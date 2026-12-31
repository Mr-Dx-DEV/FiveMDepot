import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Rehearsal of a loss with the tool a person would use, on local state folders: the source is still
// readable, the database is unusable, or only an older copy and the independent exports are left.
// Everything is synthetic. The tool has no remote mode.

mkdirSync('.wrangler', { recursive: true });
const dir = mkdtempSync(resolve('.wrangler/recovery-tool-'));
const state = join(dir, 'state');
const EPOCH = 'synthetic-epoch-2';
const STORE = 'development:mock';
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const wrangler = (...args: string[]) => execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } });
const tool = (...args: string[]) => new Promise<{ code: number; out: string }>((done) => {
  execFile(process.execPath, ['scripts/commerce-recovery.mjs', ...args], { encoding: 'utf8' }, (error, stdout, stderr) => done({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr }));
});
const local = (...args: string[]) => tool(...args, '--persist-to', state);

/** One step inside the databases, in its own process like every other program that would use them. */
async function inside<T>(body: string, input: object = {}): Promise<T> {
  const file = join(dir, `step-${randomUUID()}.mjs`);
  writeFileSync(file, `import { load, localDatabases } from ${JSON.stringify(new URL('../../../scripts/worker-module.mjs', import.meta.url).href)};
    const { db, register, dispose } = await localDatabases(${JSON.stringify(state)});
    const input = ${JSON.stringify(input)};
    const store = await load('lib/commerce-store.ts'); const reg = await load('lib/decision-register.ts');
    const R = { db: register, store: ${JSON.stringify(STORE)}, epoch: 'initial' };
    try { const result = await (async () => { ${body} })(); console.log('RESULT' + JSON.stringify(result ?? null)); } finally { await dispose(); }`);
  const out = execFileSync(process.execPath, [file], { encoding: 'utf8' });
  return JSON.parse(out.slice(out.lastIndexOf('RESULT') + 6)) as T;
}

interface Sale { user: string; product: string; pkg: string; checkout: string; ref: string; tx: string }
const newSale = (): Sale => ({ user: randomUUID(), product: randomUUID(), pkg: String(1_000_000 + Math.floor(Math.random() * 1e9)), checkout: randomUUID(), ref: randomUUID(), tx: `tbx-${randomUUID()}` });
// Accounts exist only through a sign-up. This rehearsal is about orders, so its accounts are put in directly.
const SELL = `const guards = (await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'users'").all()).results;
await db.batch([...guards.map((g) => db.prepare('DROP TRIGGER "' + g.name + '"')),
  ...input.sales.map((s) => db.prepare("INSERT INTO users (id, email, display_name, status, email_verified_at) VALUES (?, ?, 'Synthetic', 'active', '2026-12-01T00:00:00.000Z')").bind(s.user, s.user + '@example.invalid')),
  ...guards.map((g) => db.prepare(g.sql))]);
for (const s of input.sales) {
  const lines = [{ packageId: s.pkg, productId: s.product, quantity: 1, baseMinor: 999, unitMinor: 999, currency: 'USD' }];
  const map = crypto.randomUUID();
  await reg.registered(db, R, { operation: map, action: 'package.map', actor: s.user, refs: { product: s.product, from: null, package: s.pkg } }, (receipt, seq, at) => db.batch([receipt,
    db.prepare("INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents) VALUES (?, ?, 'Synthetic', '', 'verified', 'published', ?, 999)").bind(s.product, 'item-' + s.pkg, at),
    db.prepare("INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at) VALUES (?, 'Package', 999, 999, 'USD', ?)").bind(s.pkg, at),
    db.prepare('INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)').bind(s.product, s.pkg),
    db.prepare("INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', 'commerce.package.map', 'product', ?, ?, ?)").bind(crypto.randomUUID(), s.user, s.product, JSON.stringify({ confirmation: map }), at)]));
  await reg.registered(db, R, { operation: s.checkout, action: 'checkout', actor: s.user, refs: { checkout: s.checkout, ref: s.ref, user: s.user, lines } }, (receipt) => db.batch([receipt,
    db.prepare("INSERT INTO checkouts (id, order_ref, user_id, basket_ident, fingerprint, lines, status, expires_at) VALUES (?, ?, ?, 'basket', 'fp', ?, 'redirected', '2099-01-01T00:00:00.000Z')").bind(s.checkout, s.ref, s.user, JSON.stringify(lines))]));
}
for (const e of input.events) await store.recordPaymentEvent(db, e);`;
const subject = (s: Sale, over: object = {}) => ({ transaction_id: s.tx, status: { id: 1 }, price: { amount: '9.99', currency: 'USD' }, price_paid: { amount: '9.99', currency: 'USD' },
  products: [{ id: Number(s.pkg), name: 'Package', quantity: 1, base_price: { amount: '9.99', currency: 'USD' }, paid_price: { amount: '9.99', currency: 'USD' } }], custom: { order_ref: s.ref }, ...over });
const event = (s: Sale, type: string, date: string) => ({ eventId: `evt-${randomUUID()}`, type, payloadHash: 'a'.repeat(64), date, subject: subject(s) });

const [paid, refunded, late] = [newSale(), newSale(), newSale()];
const before = [event(paid, 'payment.completed', '2026-12-02T10:00:00Z'), event(refunded, 'payment.completed', '2026-12-02T10:00:00Z')];
const after = [event(refunded, 'payment.refunded', '2026-12-05T10:00:00Z'), event(late, 'payment.completed', '2026-12-06T10:00:00Z')];
const events = [...before, ...after];
/** Where each situation starts: the state after everything, and an older copy of the main database only. */
const [whole, older] = [join(dir, 'whole'), join(dir, 'older')];

beforeAll(async () => {
  for (const name of ['fivemdepot-dev', 'fivemdepot-register-dev']) wrangler('d1', 'migrations', 'apply', name, '--local', '--env', 'development', '--persist-to', state);
  // Every product and account is in the copy. The last purchase is not.
  await inside(SELL, { sales: [paid, refunded, late], events: before });
  cpSync(state, older, { recursive: true });
  await inside('for (const e of input.events) await store.recordPaymentEvent(db, e);', { events: after });
  cpSync(state, whole, { recursive: true });
}, 120_000);

const use = (copy: string) => { rmSync(state, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); cpSync(copy, state, { recursive: true }); };
const deployNewEpoch = () => inside(`const { requireReconciledData } = await load('lib/commerce-restore.ts'); await requireReconciledData(db, input.epoch).catch(() => {});`, { epoch: EPOCH });

/** What the person fills in, from sources outside the database. */
function fillIn(folder: string, over: (input: any) => void = () => undefined) {
  const file = join(folder, 'input.json');
  const input = JSON.parse(readFileSync(file, 'utf8')) as any;
  const entries = JSON.parse(readFileSync(join(folder, 'register.json'), 'utf8')) as unknown[];
  Object.assign(input.meta, { revision: 'synthetic-revision', wayBack: 'Synthetic rehearsal', rollback: 'Synthetic copy of the closed database', closure: { at: input.meta.cutoff, lastSeq: entries.length, witness: 'Synthetic witness' } });
  for (const name of ['copy-a.json', 'copy-b.json']) cpSync(join(folder, 'register.json'), join(folder, name));
  input.copies = [{ holder: 'Synthetic Person A', file: 'copy-a.json' }, { holder: 'Synthetic Person B', file: 'copy-b.json' }];
  const list = [subject(paid), subject(refunded, { status: { id: 2 } }), subject(late)];
  writeFileSync(join(folder, 'tebex.json'), JSON.stringify({ from: '2020-01-01T00:00:00.000Z', to: input.meta.cutoff, pages: [3], pageCount: 1, total: 3, payments: list,
    events: events.map((e) => ({ id: e.eventId, type: e.type, date: e.date, subject: e.subject })), eventTotal: events.length }));
  writeFileSync(join(folder, 'accounts.json'), JSON.stringify({ through: input.meta.cutoff, source: 'Synthetic list', states: [], owners: [] }));
  input.provider = 'tebex.json'; input.accounts = 'accounts.json';
  over(input);
  writeFileSync(file, JSON.stringify(input));
}
const valueOf = (out: string) => /Value of this result: ([0-9a-f]{64})/.exec(out)![1]!;

it('source still readable: nothing is lost, nothing is held, and only complete files get through', async () => {
  use(whole);
  expect((await local('close', EPOCH)).out).toContain('Set COMMERCE_DATA_EPOCH');
  await deployNewEpoch();
  expect((await local('close', EPOCH)).out).toMatch(/last register entry 12\b/);
  const folder = join(dir, 'readable');
  expect((await local('export', folder)).code).toBe(0);
  expect((await tool('check', folder)).out).toMatch(/Stay closed: provider_missing/);
  fillIn(folder);
  const { out } = await tool('check', folder);
  expect(out).toContain('Case: mail_quarantined 3');
  expect(out).not.toMatch(/Stay closed:|Case: (?!mail_quarantined)/);
  expect((await local('copy', join(folder, 'copy-a.json'), 'Synthetic Person A')).out).toContain('entries 1 to 12');
  // Another value, another person's typo, a changed database: refused.
  expect((await local('apply', folder, 'f'.repeat(64), 'Synthetic Person A')).out).toContain('another result');
  await inside(`await db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").bind(input.user).run()`, { user: late.user });
  expect((await local('apply', folder, valueOf(out), 'Synthetic Person A')).out).toContain('changed after the export');
  await inside(`await db.prepare("UPDATE users SET status = 'active' WHERE id = ?").bind(input.user).run()`, { user: late.user });
  expect((await local('apply', folder, valueOf(out), 'Synthetic Person A')).out).toContain('Applied: 3 cases');
  // The second person works on their own copy of the folder.
  const theirs = join(dir, 'theirs');
  cpSync(folder, theirs, { recursive: true });
  expect((await local('second', valueOf((await tool('check', theirs)).out), 'Synthetic Person A')).out).toContain('another person');
  expect((await local('second', valueOf((await tool('check', theirs)).out), 'Synthetic Person B')).out).toContain('The owner can open the store');
  expect(await inside('return db.prepare("SELECT data_epoch AS epoch FROM commerce_state").first()')).toEqual({ epoch: 'closed' });
}, 120_000);

it('unusable database: an older copy of it with the register that went on', async () => {
  use(whole);
  // The main database is gone. The copy from before the last events takes its place, the register stays.
  const main = await inside<string>('return (await db.prepare("SELECT COUNT(*) AS n FROM orders").first("n")) + ""');
  expect(main).toBe('3');
  const entries = await inside<any[]>('return reg.readEntries(register)');
  use(older);
  const left = await inside<any[]>('return reg.readEntries(register)');
  expect(left).toEqual(entries); // no decision of ours came after the copy, only events of Tebex
  await deployNewEpoch();
  expect((await local('close', EPOCH)).code).toBe(0);
  const folder = join(dir, 'unusable');
  await local('export', folder);
  fillIn(folder);
  const { out } = await tool('check', folder);
  expect(out).toMatch(/Case: order_missing 1/);
  expect(out).toMatch(/Case: event_missing 2/);
  expect(out).toMatch(/Case: outcome_differs 1/);
  expect((await local('apply', folder, valueOf(out), 'Synthetic Person A')).out).toContain('Applied: 3 cases');
  expect(await inside(`return (await db.prepare("SELECT o.transaction_id AS tx FROM usable_access a JOIN order_lines l ON l.id = a.order_line_id JOIN orders o ON o.id = l.order_id").all()).results`)).toEqual([{ tx: paid.tx }]);
  expect((await local('apply', folder, valueOf(out), 'Synthetic Person A')).out).toContain('Applied: 3 cases'); // repeated
}, 120_000);

it('source and register lost: the independent copies show the missing end, so the store stays closed', async () => {
  use(whole);
  const kept = join(dir, 'kept.json');
  writeFileSync(kept, JSON.stringify(await inside('return reg.readEntries(register)')));
  use(older);
  // The register is recreated empty as well: both databases were restored from the same failed place.
  rmSync(state, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  for (const name of ['fivemdepot-dev', 'fivemdepot-register-dev']) wrangler('d1', 'migrations', 'apply', name, '--local', '--env', 'development', '--persist-to', state);
  await deployNewEpoch();
  await local('close', EPOCH);
  const folder = join(dir, 'lost');
  await local('export', folder);
  fillIn(folder, (input) => { input.meta.closure.lastSeq = 12; input.copies.forEach((c: { file: string }) => cpSync(kept, join(folder, c.file))); });
  const { out } = await tool('check', folder);
  for (const code of ['register_lost_tail', 'register_behind_copy']) expect(out).toContain(`Stay closed: ${code}`);
  expect(out).toMatch(/Case: order_missing 3/);
  expect((await local('copy', kept, 'Synthetic Person A')).out).toContain('does not hold the same entries');
  expect((await local('apply', folder, valueOf(out), 'Synthetic Person A')).out).toContain('Applied: 3 cases');
  expect((await local('second', valueOf(out), 'Synthetic Person B')).out).toContain('reasons to stay closed');
}, 120_000);

it('refuses unknown commands and never overwrites an export', async () => {
  for (const args of [[], ['open', EPOCH], ['close'], ['apply', 'x', 'y'], ['check', '--remote']]) expect((await tool(...args)).code).toBe(2);
  expect(existsSync(join(dir, 'lost', 'database.json'))).toBe(true);
  expect((await local('export', join(dir, 'lost'))).out).toContain('EEXIST');
  expect(readFileSync('scripts/commerce-recovery.mjs', 'utf8') + readFileSync('scripts/worker-module.mjs', 'utf8')).not.toMatch(/remote: ?true|--remote\b/);
}, 60_000);
