import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { isAllowed } from '../../../scripts/asset-policy.mjs';
import { verifyDirectory } from '../../../scripts/verify-assets.mjs';

const dirs: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'depot-test-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

it('publishes only reviewed files, even under public folders', () => {
  for (const file of ['debug.html', 'admin/export.js', 'js/private.js', 'images/photos/notes.txt',
    'images/photos/private.jpg', 'images/store/draft.svg', 'dashboard/staff.html', 'js/../config.js',
    'images/articles/account-and-security.webp', 'images/products/cayo-perico-bridge-1.webp',
    'uploads/files/file.zip', 'worker/src/index.ts', '.env', '.dev.vars.preview', 'database.sql']) {
    expect(isAllowed(file), file).toBe(false);
  }
  expect(isAllowed('images/photos/hero-city.jpg')).toBe(true);
});

it('rejects a custom output path before clearing anything', () => {
  const dir = scratch();
  writeFileSync(join(dir, 'sentinel'), 'keep');
  const result = spawnSync(process.execPath, ['scripts/build-assets.mjs', '--out=' + dir]);
  expect(result.status).toBe(1);
  expect(readFileSync(join(dir, 'sentinel'), 'utf8')).toBe('keep');
});

it('rejects linked directories without traversing them', () => {
  const dir = scratch();
  symlinkSync(scratch(), join(dir, 'js'), 'junction');
  expect(() => verifyDirectory(dir)).toThrow(/link/i);
});

it('blocks incomplete, drifted and stale deployment artifacts even with permitted filenames', () => {
  const dir = scratch();
  const assets = join(dir, 'public');
  const verify = () => spawnSync(process.execPath, ['scripts/verify-assets.mjs', assets]).status;
  cpSync('dist/public', assets, { recursive: true });
  expect(verify()).toBe(1); // missing manifest
  const manifest = join(dir, 'asset-manifest.json');
  cpSync('dist/asset-manifest.json', manifest);
  expect(verify()).toBe(0);
  writeFileSync(join(assets, '_redirects'), '');
  expect(verify()).toBe(1);
  cpSync('dist/public/_redirects', join(assets, '_redirects'));
  // A self-consistent old manifest cannot authorize a different local source.
  const stale = 'old dashboard';
  const data = JSON.parse(readFileSync(manifest, 'utf8'));
  const entry = data.files.find((f: {path: string}) => f.path === 'dashboard/buyer.html');
  entry.size = stale.length;
  entry.sha256 = createHash('sha256').update(stale).digest('hex');
  writeFileSync(manifest, JSON.stringify(data));
  writeFileSync(join(assets, entry.path), stale);
  expect(verify()).toBe(1);
});

it('detects leaked runtime secrets without including their values in diagnostics', () => {
  const dir = scratch();
  mkdirSync(join(dir, 'js'));
  const dummy = 'synthetic'.repeat(5);
  for (const name of ['SESSION_SECRET', 'CLOUDFLARE_API_TOKEN', 'TURNSTILE_SECRET_KEY', 'DB_PASS', 'EMAIL_API_KEY']) {
    writeFileSync(join(dir, 'js/store.js'), JSON.stringify({ [name]: dummy }));
    const problems = verifyDirectory(dir).join('\n');
    expect(problems).toContain('js/store.js: matches secret pattern');
    expect(problems).not.toContain(dummy);
  }
});

it('keeps local secrets, backups and dumps out of Git', () => {
  const files = ['.env.local', '.dev.vars.preview', 'config.local.php', 'tmp/test.pem', 'db.sqlite-wal',
    'customer.dump', 'credentials.json', 'backups/users.sql', 'uploads/proofs/test.png', 'local.key', 'db.sql.gz'];
  const ignored = execFileSync('git', ['check-ignore', '--no-index', ...files], { encoding: 'utf8' });
  expect(ignored.trim().split(/\r?\n/)).toEqual(files);
});

it('does not provision a shared legacy administrator', () => {
  const schema = readFileSync('database.sql', 'utf8');
  expect(/default admin|INSERT\s+(?:IGNORE\s+)?INTO\s+.?users\b|\$2[aby]\$\d{2}\$/i.test(schema)).toBe(false);
});
