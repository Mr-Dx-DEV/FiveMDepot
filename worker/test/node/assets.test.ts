import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { listFiles, verifyDirectory } from '../../../scripts/verify-assets.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const PUBLIC = join(ROOT, 'dist/public');

const list = listFiles;
const verify = verifyDirectory;

describe('built public artifact (dist/public)', () => {
  it('exists (run `npm run build` first)', () => {
    expect(existsSync(join(PUBLIC, 'index.html'))).toBe(true);
  });

  it('passes the allowlist, forbidden-type and secret checks', () => {
    expect(verify(PUBLIC)).toEqual([]);
  });

  it('contains the pages and shared assets of the existing site', () => {
    const files = list(PUBLIC);
    for (const f of [
      'index.html', 'category.html', 'product.html', 'cart.html', 'checkout.html', 'pricing.html',
      'server-packs.html', 'documentation.html', 'welcome.html', '404.html', 'favicon.svg',
      'js/store.js', 'css/store.css', 'admin/index.html', 'admin/app.js', 'admin/pages/products.js',
      'dashboard/buyer.html', 'images/store/cat-default.svg', 'images/photos/hero-city.jpg', '_headers', '_redirects',
    ]) {
      expect(files, f).toContain(f);
    }
    // Generated per environment by the Worker (noindex outside production), never a static file.
    expect(files).not.toContain('robots.txt');
    for (const file of ['auth.html', 'staff.html', 'account.html', 'css/identity.css', 'js/auth-client.js', 'js/auth.js', 'js/staff-auth.js', 'js/account-new.js', 'js/auth-api.js'])
      expect(files).not.toContain(file);
  });

  it('names no payment provider this site does not use', () => {
    expect(list(PUBLIC)).not.toContain('js/pricing.js');
    expect(readFileSync(join(ROOT, 'js/account.js'), 'utf8')).not.toMatch(/free trial|account\/subscription|data-tab="subscription"/i);
    for (const f of ['pricing.html', 'welcome.html', 'cart.html', 'checkout.html', 'dashboard/buyer.html']) {
      expect(readFileSync(join(PUBLIC, f), 'utf8'), f).not.toMatch(/lemon ?squeezy|merchant of record|pricing\.js|free trial|and subscription plans|\$10|unlimited downloads/i);
    }
  });

  it('contains no server-side, private or unauthorised files', () => {
    const files = list(PUBLIC);
    const bad = files.filter((f) =>
      /\.(php|sql|md|py|env|ts|mjs|map|zip|rar|7z|jsonc)$/i.test(f) ||
      /(^|\/)\./.test(f) ||
      /^(api|core|migrations|docs|tools|uploads|worker|scripts|node_modules)\//.test(f) ||
      /^images\/(products|articles)\//.test(f) ||
      /(^|\/)(config.*\.php|database\.sql|wrangler\.jsonc|package(-lock)?\.json|\.dev\.vars.*)$/i.test(f),
    );
    expect(bad).toEqual([]);
  });

  it('writes a manifest with a SHA-256 for every published file', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'dist/asset-manifest.json'), 'utf8')) as {
      env: string;
      files: Array<{ path: string; size: number; sha256: string }>;
    };
    expect(manifest.files.map((f) => f.path)).toEqual(list(PUBLIC));
    for (const f of manifest.files) expect(f.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('verifyDirectory catches leaks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fivemdepot-verify-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const put = (rel: string, content = 'x') => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  };

  it('reports every planted problem by file name', () => {
    put('index.html', '<!doctype html>');
    put('404.html', 'missing');
    put('config.php', '<?php');
    put('api/store.php', '<?php');
    put('database.sql', 'CREATE TABLE');
    put('.env', 'X=1');
    put('.dev.vars', 'X=1');
    put('docs/PLAN.md', '# plan');
    put('images/products/pack.webp', 'img');
    put('uploads/files/pack.zip', 'zip');
    put('js/leak.js', "var k = 'LEMONSQUEEZY_API_KEY=abcdefghijklmnop1234';");
    put('random.bin', 'binary');

    const problems = verify(dir).join('\n');
    for (const needle of ['config.php', 'api/store.php', 'database.sql', '.env', '.dev.vars', 'docs/PLAN.md', 'images/products/pack.webp', 'uploads/files/pack.zip', 'js/leak.js: matches secret pattern', 'random.bin: not in the public allowlist']) {
      expect(problems, needle).toContain(needle);
    }
    // Problems never echo file contents.
    expect(problems).not.toContain('abcdefghijklmnop1234');
  });
});

it('keeps catalogue fallback HTML free of unapproved identity and sales claims', () => {
  for (const file of ['index.html', 'category.html', 'product.html', '404.html', 'server-packs.html', 'documentation.html']) {
    const html = readFileSync(join(PUBLIC, file), 'utf8');
    expect(html, file).toContain('data-catalogue-only');
    expect(html, file).not.toMatch(/operated by|mailto:|Merchant of Record|instant downloads|href="\/?(?:terms|contact|privacy|refunds)"/i);
  }
});

it('builds development assets with preview noindex protection', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: { dev: string } };
  expect(pkg.scripts.dev).toContain('npm run build:preview && wrangler dev --env development');
});
