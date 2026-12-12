// Verifies that a built public directory contains only allowlisted, non-sensitive files.
// Usage: node scripts/verify-assets.mjs dist/public        (exit code 1 on any problem)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORBIDDEN_EXTENSIONS, FORBIDDEN_NAMES, FORBIDDEN_PREFIXES, FORBIDDEN_TOP_DIRS, GENERATED_FILES,
  MAX_FILE_BYTES, MAX_FILE_COUNT, SECRET_PATTERNS, isAllowed,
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
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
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
  if (files.length > MAX_FILE_COUNT) problems.push(`too many files: ${files.length} > ${MAX_FILE_COUNT}`);
  if (!files.includes('index.html')) problems.push('index.html is missing');
  if (!files.includes('404.html')) problems.push('404.html is missing (not_found_handling = 404-page)');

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

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const dir = resolve(process.argv[2] ?? 'dist/public');
  const problems = verifyDirectory(dir);
  if (problems.length) {
    console.error(`verify-assets: ${problems.length} problem(s) in ${dir}`);
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
  }
  console.log(`verify-assets: OK (${listFiles(dir).length} files, allowlist + secret scan passed)`);
}
