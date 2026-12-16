// Verifies that a built public directory contains only allowlisted, non-sensitive files.
// Usage: node scripts/verify-assets.mjs dist/public        (exit code 1 on any problem)
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { headersFile, redirectsFile } from './asset-controls.mjs';
import { fileURLToPath } from 'node:url';
import {
  FORBIDDEN_EXTENSIONS, FORBIDDEN_NAMES, FORBIDDEN_PREFIXES, FORBIDDEN_TOP_DIRS, GENERATED_FILES,
  PUBLIC_FILES, MAX_FILE_BYTES, MAX_FILE_COUNT, SECRET_PATTERNS, isAllowed,
} from './asset-policy.mjs';

const TEXT_EXTENSIONS = new Set(['.html', '.css', '.js', '.txt', '.svg', '']);

/**
 * List every file under dir as forward-slash relative paths, sorted.
 * @param {string} dir
 * @returns {string[]}
 */
export function listFiles(dir) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} d */
  const walk = (d) => {
    if (lstatSync(d).isSymbolicLink()) throw new Error('Linked asset directory');
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Linked asset: ' + entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/**
 * Check a built public directory. Returns a list of human-readable problems (empty = OK).
 * Problems name the file and the rule, never file contents.
 * @param {string} dir
 * @returns {string[]}
 */
export function verifyDirectory(dir) {
  /** @type {string[]} */
  const problems = [];
  const files = listFiles(dir);
  for (const required of [...PUBLIC_FILES, ...GENERATED_FILES]) {
    if (!files.includes(required)) problems.push(required + ' is missing');
  }
  if (files.length > MAX_FILE_COUNT) problems.push(`too many files: ${files.length} > ${MAX_FILE_COUNT}`);

  for (const rel of files) {
    const segments = rel.split('/');
    const name = segments[segments.length - 1] ?? rel;
    const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
    const generated = GENERATED_FILES.includes(rel);

    if (segments.some((s) => s.startsWith('.'))) problems.push(`${rel}: dotfile or dot-directory`);
    if (segments.length > 1 && FORBIDDEN_TOP_DIRS.includes(segments[0] ?? '')) problems.push(`${rel}: forbidden directory`);
    if (FORBIDDEN_NAMES.includes(name) || /^config.*\.php$/i.test(name) || /^\.?dev\.vars/i.test(name)) problems.push(`${rel}: forbidden file name`);
    if (FORBIDDEN_EXTENSIONS.includes(ext)) problems.push(`${rel}: forbidden file type ${ext}`);
    if (FORBIDDEN_PREFIXES.some((p) => rel.startsWith(p))) problems.push(`${rel}: excluded media folder (rights not documented)`);
    if (!generated && !isAllowed(rel)) problems.push(`${rel}: not in the public allowlist`);

    const size = statSync(join(dir, rel)).size;
    if (size > MAX_FILE_BYTES) problems.push(`${rel}: larger than 25 MiB (Workers asset limit)`);

    if (TEXT_EXTENSIONS.has(ext)) {
      const text = readFileSync(join(dir, rel), 'utf8');
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.test(text)) problems.push(`${rel}: matches secret pattern ${pattern.source.slice(0, 40)}…`);
      }
    }
  }
  return problems;
}

// Compare against the checkout as well as the manifest. An old copy step or stale
// dist directory must never substitute for this revision's reviewed inputs.
/** @param {string} dir */
function verifyManifest(dir) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const file = join(dirname(dir), 'asset-manifest.json');
  const problems = [];
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return ['missing asset manifest'];
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return ['invalid asset manifest'];
  }
  const files = listFiles(dir);
  if (!['preview', 'production'].includes(manifest?.env) || !Array.isArray(manifest.files)
      || manifest.files.length !== files.length) return ['unexpected manifest environment or file count'];
  for (const [i, rel] of files.entries()) {
    const entry = manifest.files[i];
    const bytes = readFileSync(join(dir, rel));
    const source = rel === '_headers' ? Buffer.from(headersFile(manifest.env))
      : rel === '_redirects' ? Buffer.from(redirectsFile()) : readFileSync(join(root, rel));
    if (entry?.path !== rel || entry.size !== bytes.length || !source.equals(bytes)
        || entry.sha256 !== createHash('sha256').update(bytes).digest('hex')) {
      problems.push(rel + ': build differs from source or manifest');
    }
  }
  return problems;
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const dir = resolve(process.argv[2] ?? 'dist/public');
  const problems = verifyDirectory(dir);
  if (!problems.length) problems.push(...verifyManifest(dir));
  if (problems.length) {
    console.error(`verify-assets: ${problems.length} problem(s) in ${dir}`);
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
  }
  console.log(`verify-assets: OK (${listFiles(dir).length} files, allowlist + secret scan + source + manifest passed)`);
}
