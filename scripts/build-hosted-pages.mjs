// Bundles the private identity pages into the preview Worker (dist/hosted-pages.json).
//
// The sources are the LOCAL_IDENTITY files. They are never in the public allowlist, so the ASSETS
// binding cannot serve them: only worker/src/preview.ts imports this output. Wrangler runs this
// script before every preview bundle (env.preview.build in wrangler.jsonc), so it cannot go stale.
// A missing file, a changed template or leftover local-lab wording fails the build.
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_IDENTITY, SECRET_PATTERNS } from './asset-policy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAB_BANNER = '<small>LOCAL DEVELOPMENT · SYNTHETIC ACCOUNTS</small>';
/** Replaced per request with the configured public site key. Its attribute selects hosted behaviour. */
export const SITE_KEY_SLOT = '{{TURNSTILE_SITE_KEY}}';

/**
 * Replace text that must occur exactly once.
 * @param {string} name @param {string} text @param {string} from @param {string} to
 */
function once(name, text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`${name}: expected exactly one ${from}`);
  return text.replace(from, () => to);
}

/** @param {string} [root] @returns {Record<string, string>} */
export function hostedPages(root = ROOT) {
  return Object.fromEntries(LOCAL_IDENTITY.map((name) => {
    let source = root;
    for (const part of name.split('/')) {
      source = join(source, part);
      if (lstatSync(source).isSymbolicLink()) throw new Error('Linked hosted page: ' + name);
    }
    if (!lstatSync(source).isFile()) throw new Error('Expected regular file: ' + name);
    let text = readFileSync(source, 'utf8');
    if (!text.trim()) throw new Error('Empty hosted page: ' + name);
    if (SECRET_PATTERNS.some((p) => p.test(text))) throw new Error('Secret pattern in hosted page: ' + name);
    if (name.endsWith('.html')) {
      text = once(name, text, LAB_BANNER, '<small>PRIVATE PREVIEW</small>');
      for (const slot of ['<!--app-->', '<!--style-->']) once(name, text, slot, '');
      text = once(name, text, '<html lang="en">', `<html lang="en" data-turnstile-sitekey="${SITE_KEY_SLOT}">`);
      if (/synthetic|local development|example\.invalid/i.test(text)) throw new Error('Local-lab wording in hosted page: ' + name);
    } else if (/<\/(?:script|style)/i.test(text)) {
      throw new Error('Inline source closes its own element: ' + name);
    }
    return [name, text];
  }));
}

/** Another process has the file open. Windows then refuses to replace it. */
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']);
const WAIT_MS = 25;
const MAX_WAIT_MS = 10_000;

/** @param {string} file */
function current(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (['ENOENT', ...HELD].includes(String(/** @type {NodeJS.ErrnoException} */ (error).code))) return null;
    throw error;
  }
}

/**
 * Puts `text` at `out` once, however many builds run at the same time. Several bundles of one checkout
 * share this file, so the same content is never written again: a bundle that has it open keeps reading
 * the whole file, and no build fights another one over it. Only different content replaces it, in one
 * step, as soon as nobody has it open. A file that stays held is an error, never a silent old copy.
 * @param {string} out @param {string} text @returns {'written' | 'unchanged'}
 */
export function publish(out, text) {
  mkdirSync(dirname(out), { recursive: true });
  const draft = `${out}.${process.pid}`;
  for (let waited = 0; ; waited += WAIT_MS) {
    if (current(out) === text) return 'unchanged';
    try {
      writeFileSync(draft, text);
      renameSync(draft, out);
      return 'written';
    } catch (error) {
      rmSync(draft, { force: true });
      if (waited >= MAX_WAIT_MS || !HELD.has(String(/** @type {NodeJS.ErrnoException} */ (error).code))) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAIT_MS);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(ROOT, 'dist/hosted-pages.json');
  const pages = hostedPages();
  const result = publish(out, JSON.stringify(pages));
  console.log(`build-hosted-pages: ${Object.keys(pages).length} private files → ${out}, ${result} (never public)`);
}
