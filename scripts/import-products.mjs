// Brings a SYNTHETIC product list into the LOCAL development database, as drafts.
//
//   node scripts/import-products.mjs <list.json> --owner <account id>            checks and shows, changes nothing
//   node scripts/import-products.mjs <list.json> --owner <account id> --apply    writes all new drafts, or none
//
// --persist-to <folder>: another local state folder. There is deliberately no remote or production mode.
// Rights, the Tebex package and publishing stay three separate steps of an owner on the staff page.
// Format and rules: worker/src/lib/product-import.ts. Example: worker/fixtures/products.synthetic.json.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { load, localDatabases, option } from './worker-module.mjs';

const args = process.argv.slice(2);
const [persistTo, owner] = [option(args, 'persist-to'), option(args, 'owner')];
const apply = args.includes('--apply');
const [file, ...more] = args.filter((a) => a !== '--apply');
if (!file || !owner || more.length || file.startsWith('-')) {
  console.error('Usage: node scripts/import-products.mjs <list.json> --owner <account id> [--apply]. It works on the local development database only.');
  process.exit(2);
}
const { applyImport, planImport, ImportRefused } = await load('lib/product-import.ts');
const input = JSON.parse(readFileSync(file, 'utf8'));
const { db, dispose } = await localDatabases(persistTo);
try {
  const context = { environment: 'development', owner, mediaExists: (/** @type {string} */ path) => existsSync(join('.', path)) };
  const { report } = await planImport(db, input, context);
  for (const p of report.problems) console.log(`Problem: ${p}`);
  if (!report.problems.length) for (const p of report.create) console.log(`New draft: ${p.slug}, ${p.price} USD. Package ${p.packageId} and the rights still need an owner on the staff page`);
  for (const slug of report.unchanged) console.log(`Unchanged: ${slug}`);
  for (const r of report.review) console.log(`Please review: ${r.slug}, ${r.field} is "${r.now}", the file says "${r.file}". Not changed`);
  if (apply) {
    await applyImport(db, input, context, new Date());
    console.log(`Imported ${report.create.length} drafts`);
  } else console.log(report.problems.length ? 'Nothing can be imported until the problems are solved' : 'Check only. Nothing was changed. Add --apply to write the new drafts');
  if (report.problems.length) process.exitCode = 1;
} catch (error) {
  if (!(error instanceof ImportRefused)) throw error;
  console.error(/** @type {Error} */ (error).message);
  process.exitCode = 1;
} finally {
  await dispose();
}
