/** Several preview bundles of one checkout share dist/hosted-pages.json and may be built at the same time. */
import { spawn } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { hostedPages, publish } from '../../../scripts/build-hosted-pages.mjs';

const script = pathToFileURL(resolve(import.meta.dirname, '../../../scripts/build-hosted-pages.mjs')).href;
let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'hosted-build-')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A separate process, like every Wrangler build command. Reads the file back the way a bundle does. */
const build = (out: string, marker: string, times: number) => new Promise<{ code: number | null; text: string }>((done) => {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { readFileSync } from 'node:fs';
    import { hostedPages, publish } from ${JSON.stringify(script)};
    const text = JSON.stringify({ ...hostedPages(), marker: ${JSON.stringify(marker)} });
    for (let i = 0; i < ${times}; i++) {
      publish(${JSON.stringify(out)}, text);
      const read = JSON.parse(readFileSync(${JSON.stringify(out)}, 'utf8'));
      if (!read['account.html'] || !read['js/staff-commerce.js']) throw new Error('incomplete');
    }`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let text = '';
  child.stdout.on('data', (b) => { text += b; });
  child.stderr.on('data', (b) => { text += b; });
  child.on('close', (code) => done({ code, text }));
});

it('twelve builds at once all succeed, and each reads the complete file', async () => {
  const out = join(dir, 'same.json');
  const results = await Promise.all(Array.from({ length: 12 }, () => build(out, 'same', 40)));
  expect(results.filter((r) => r.code !== 0).map((r) => r.text)).toEqual([]);
  expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual({ ...hostedPages(), marker: 'same' });
  expect(readdirSync(dir).filter((f) => f.startsWith('same.json.'))).toEqual([]); // no drafts left behind
});

it('builds with different content never leave a mixture', async () => {
  const out = join(dir, 'two.json');
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => build(out, i % 2 ? 'odd' : 'even', 15)));
  expect(results.filter((r) => r.code !== 0).map((r) => r.text)).toEqual([]);
  expect(['odd', 'even']).toContain((JSON.parse(readFileSync(out, 'utf8')) as { marker: string }).marker);
});

it('unchanged content is not written again, also while a bundle has the file open', () => {
  const out = join(dir, 'open.json');
  expect(publish(out, 'one')).toBe('written');
  const reader = openSync(out, 'r');
  try { expect(publish(out, 'one')).toBe('unchanged'); } finally { closeSync(reader); }
  expect(publish(out, 'two')).toBe('written');
  expect(readFileSync(out, 'utf8')).toBe('two');
});

it('a place that cannot be written is an error', () => {
  const file = join(dir, 'file');
  writeFileSync(file, '');
  expect(() => publish(join(file, 'pages.json'), 'x')).toThrow();
});
