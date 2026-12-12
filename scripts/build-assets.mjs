// Builds the public static site for the Worker into dist/public from an allowlist.
// Legacy files stay where they are; nothing outside the allowlist is ever copied.
//
// Usage: node scripts/build-assets.mjs [--env=production|preview]
// Output:
//   dist/public/               files served by Workers static assets (+ generated _headers, _redirects)
//   dist/asset-manifest.json   path, size and SHA-256 of every published file (CI comparison)
import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { headersFile, redirectsFile } from './asset-controls.mjs';
import { PUBLIC_FILES } from './asset-policy.mjs';
import { listFiles, verifyDirectory } from './verify-assets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string} name */
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const env = arg('env') ?? 'production';
if (!['production', 'preview'].includes(env)) {
  console.error(`build-assets: unknown --env=${env} (use production or preview)`);
  process.exit(1);
}
if (process.argv.slice(2).some((a) => !['--env=production', '--env=preview'].includes(a))) {
  throw new Error('Only --env=production or --env=preview is supported');
}
const outRoot = join(ROOT, 'dist');
const publicDir = join(outRoot, 'public');

// Check every ancestor too. A Windows junction on images/ would redirect a normal file.
for (const rel of PUBLIC_FILES) {
  let source = ROOT;
  for (const part of rel.split('/')) {
    source = join(source, part);
    if (lstatSync(source).isSymbolicLink()) throw new Error('Linked asset path: ' + rel);
  }
  if (!lstatSync(source).isFile()) throw new Error('Expected regular file: ' + rel);
}
for (const path of [outRoot, publicDir, join(outRoot, 'asset-manifest.json')]) {
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Linked build output');
}

rmSync(publicDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });

for (const rel of PUBLIC_FILES) {
  const dest = join(publicDir, rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(ROOT, rel), dest);
}
writeFileSync(join(publicDir, '_headers'), headersFile(env));
writeFileSync(join(publicDir, '_redirects'), redirectsFile());

const problems = verifyDirectory(publicDir);
if (problems.length) {
  console.error(`build-assets: verification failed with ${problems.length} problem(s):`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

const manifest = {
  env,
  files: listFiles(publicDir).map((rel) => {
    const bytes = readFileSync(join(publicDir, rel));
    return { path: rel, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }),
};
writeFileSync(join(outRoot, 'asset-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const total = manifest.files.reduce((n, f) => n + f.size, 0);
console.log(`build-assets: ${manifest.files.length} files (${(total / 1024 / 1024).toFixed(2)} MiB) → ${publicDir} [env=${env}]`);
console.log('build-assets: verification passed (allowlist, forbidden types, secret scan, size limits)');
