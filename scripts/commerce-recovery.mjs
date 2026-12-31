// The way back after a loss or a restore, for the LOCAL development database (docs/project/PHASE5_COMMERCE_RUNBOOK.md).
//
//   node scripts/commerce-recovery.mjs close <new epoch>                  closes commerce, prints what to note outside
//   node scripts/commerce-recovery.mjs export <new folder>                database.json, register.json and an input.json to fill in
//   node scripts/commerce-recovery.mjs copy <register.json> <holder>      records that this person holds this copy
//   node scripts/commerce-recovery.mjs check <folder>                     compares the files. Opens no database
//   node scripts/commerce-recovery.mjs apply <folder> <value> <person>    opens cases and holds for exactly this result
//   node scripts/commerce-recovery.mjs second <value> <person>            the result another person got from the same files
//
// --persist-to <folder>: another local state folder. Nothing here opens the store: the owner does that on the
// staff page. There is deliberately no remote mode. A recovery of a hosted database needs its own approval.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { load, localDatabases, option } from './worker-module.mjs';

const recovery = await load('lib/commerce-recovery.ts');
const { fingerprintOf, readEntries } = await load('lib/decision-register.ts');

/** @param {string} file */
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** @param {string} file @param {unknown} value */
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 1) + '\n', { flag: 'wx' });

/**
 * Puts the files of one folder together. The copies are compared entry by entry, so nobody has to say
 * themselves that a copy matches.
 * @param {string} folder
 */
export function readFolder(folder) {
  const database = readJson(join(folder, 'database.json'));
  const register = readJson(join(folder, 'register.json'));
  const { meta, copies, provider, accounts } = readJson(join(folder, 'input.json'));
  return {
    database,
    input: {
      meta, register,
      copies: copies.map((/** @type {{ holder: string, file: string }} */ copy) => {
        const entries = readJson(join(folder, copy.file));
        return { holder: copy.holder, throughSeq: entries.at(-1)?.seq ?? 0, matches: entries.every((/** @type {unknown} */ e, /** @type {number} */ i) => i >= register.length || JSON.stringify(e) === JSON.stringify(register[i])) };
      }),
      provider: provider ? readJson(join(folder, provider)) : null,
      accounts: accounts ? readJson(join(folder, accounts)) : null,
    },
  };
}

/** @param {string} folder */
const checkFolder = async (folder) => {
  const { database, input } = readFolder(folder);
  return { database, ...(await recovery.runCheck(database, input)) };
};

/** @param {{ blockers: { code: string, detail: string }[], findings: { code: string }[], counts: object }} report */
function print(report) {
  console.log('Counts:', JSON.stringify(report.counts));
  for (const b of report.blockers) console.log(`Stay closed: ${b.code}${b.detail ? ` (${b.detail})` : ''}`);
  /** @type {Record<string, number>} */
  const codes = {};
  for (const f of report.findings) codes[f.code] = (codes[f.code] ?? 0) + 1;
  for (const [code, n] of Object.entries(codes).sort()) console.log(`Case: ${code} ${n}`);
  if (!report.blockers.length && !report.findings.length) console.log('No difference found');
}

async function main() {
  const args = process.argv.slice(2);
  const persistTo = option(args, 'persist-to');
  const [command, ...rest] = args;
  const wanted = /** @type {Record<string, number>} */ ({ close: 1, export: 1, copy: 2, check: 1, apply: 3, second: 2 })[String(command)];
  if (wanted === undefined || rest.length !== wanted || rest.some((a) => a.startsWith('--'))) {
    console.error('Unknown command. The first lines of this file list the accepted ones.');
    process.exit(2);
  }
  const [first = '', second = '', third = ''] = rest;
  if (command === 'check') {
    const { report, fingerprint } = await checkFolder(first);
    print(report);
    console.log(`Value of this result: ${fingerprint}`);
    return;
  }
  const { db, register, dispose } = await localDatabases(persistTo);
  try {
    if (command === 'close') {
      await recovery.closeForRecovery(db, first);
      const last = (await readEntries(register)).at(-1)?.seq ?? 0;
      console.log(`Commerce is closed for epoch ${first}.\nNote outside this computer, with your name: ${new Date().toISOString()}, last register entry ${last}`);
    } else if (command === 'export') {
      const [snapshot, entries] = [await recovery.takeSnapshot(db), await readEntries(register)];
      mkdirSync(first);
      writeJson(join(first, 'database.json'), snapshot);
      writeJson(join(first, 'register.json'), entries);
      writeJson(join(first, 'input.json'), {
        meta: { store: entries[0]?.store ?? '', environment: 'development', revision: '', epoch: snapshot.state[0]?.refused_epoch ?? '', cutoff: new Date().toISOString(), wayBack: '', rollback: '', closure: null },
        copies: [], provider: null, accounts: null,
      });
      console.log(`Exported ${snapshot.orders.length} orders and ${entries.length} register entries.\nRegister value: ${await fingerprintOf(entries)}\nFill in ${join(first, 'input.json')}. What stays empty keeps the store closed.`);
    } else if (command === 'copy') {
      const copy = readJson(first);
      const own = (await readEntries(register)).slice(0, copy.length);
      const value = await fingerprintOf(copy);
      if (!copy.length || value !== await fingerprintOf(own)) throw new Error('This copy does not hold the same entries as the register');
      await register.prepare('INSERT INTO copies (through_seq, fingerprint, holder, confirmed_at) VALUES (?, ?, ?, ?)').bind(copy.length, value, second.trim(), new Date().toISOString()).run();
      console.log(`Recorded: ${second.trim()} holds the entries 1 to ${copy.length}`);
    } else if (command === 'apply') {
      const { database, report, fingerprint } = await checkFolder(first);
      if (fingerprint !== second) throw new Error('These files give another result than the one you named. Check again');
      if (JSON.stringify(await recovery.takeSnapshot(db)) !== JSON.stringify(database) && !await db.prepare('SELECT 1 FROM recovery_runs WHERE fingerprint = ?').bind(fingerprint).first()) {
        throw new Error('The database changed after the export. Export and check again');
      }
      print(report);
      const done = await recovery.applyFindings(db, { report, fingerprint }, third, new Date());
      console.log(`Applied: ${done.cases} cases. Run ${done.runId}. Everybody has to sign in again. The store is still closed`);
    } else {
      const run = await db.prepare(`SELECT id FROM recovery_runs WHERE state = 'checked'`).first('id');
      if (!run) throw new Error('No applied result waits for a second person');
      await recovery.confirmRun(db, run, first, second, new Date());
      console.log(`Confirmed. The owner can open the store on the staff page. Run ${run}`);
    }
  } finally {
    await dispose();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
