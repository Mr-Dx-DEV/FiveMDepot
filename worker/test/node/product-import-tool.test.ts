/** The import command knows one place only: the local development database. The rules are in product-import.test.ts. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const FILE = 'worker/fixtures/products.synthetic.json';
const run = (...args: string[]) => spawnSync(process.execPath, ['scripts/import-products.mjs', ...args], { encoding: 'utf8' });

it.each([
  ['a remote database', [FILE, '--owner', 'x', '--remote']],
  ['production', [FILE, '--owner', 'x', '--env', 'production', '--apply']],
  ['production in one word', [FILE, '--owner', 'x', '--env=production']],
  ['no owner', [FILE, '--apply']],
  ['no file', ['--owner', 'x']],
])('refuses %s before it opens anything', (_name, args) => {
  const { status, stderr, stdout } = run(...args);
  expect(status).toBe(2);
  expect(stderr).toContain('local development database only');
  expect(stdout).toBe('');
});

it('asks for the development environment only, without remote bindings', () => {
  const source = readFileSync('scripts/worker-module.mjs', 'utf8');
  expect(source).toContain("environment: 'development', remoteBindings: false");
  expect(readFileSync('scripts/import-products.mjs', 'utf8')).toContain("environment: 'development', owner");
});
