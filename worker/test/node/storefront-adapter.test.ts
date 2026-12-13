import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// js/store.js is plain browser JS (no build step). Load it into a sandbox with the few globals it
// reads at load time and check the URLs the storefront builds: clean page URLs and the v2 catalogue API.
const SOURCE = readFileSync(resolve(import.meta.dirname, '../../../js/store.js'), 'utf8');

interface StoreApi {
  me(): Promise<unknown>;
  productCard(item: Record<string, unknown>): string;
  api(route: string, params?: Record<string, unknown>): Promise<unknown>;
  catUrl(slug: string): string;
  listUrl(slug?: string): string;
  productUrl(slug: string): string;
}

function loadStore(scriptSrc: string, catalogueOnly = false) {
  const fetched: string[] = [];
  const storage = new Map<string, string>();
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {} };
  const sandbox = {
    window,
    document: { currentScript: { src: scriptSrc }, documentElement: { setAttribute() {}, getAttribute: () => null }, addEventListener() {}, querySelector: (selector: string) => catalogueOnly && selector === 'body[data-catalogue-only]' ? {} : null, getElementById: () => null, cookie: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    location: { href: scriptSrc, pathname: '/', search: '' },
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) },
    fetch: (url: string) => {
      fetched.push(url);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: { ok: true } }) });
    },
    setTimeout, clearTimeout, URLSearchParams, encodeURIComponent, decodeURIComponent, JSON, Promise, Object, Array, String, Number, Math, Date, RegExp, Error,
  };
  runInNewContext(SOURCE, sandbox, { filename: 'js/store.js' });
  return { store: window.Store as StoreApi, fetched };
}

describe('storefront URL adapter (js/store.js)', () => {
  const { store, fetched } = loadStore('http://localhost:8787/js/store.js?v=202612130400');

  it('builds clean catalogue page URLs from the site root', () => {
    expect(store.listUrl('all')).toBe('http://localhost:8787/store');
    expect(store.listUrl()).toBe('http://localhost:8787/store');
    expect(store.catUrl('scripts')).toBe('http://localhost:8787/c/scripts');
    expect(store.catUrl('server-packs')).toBe('http://localhost:8787/server-packs');
    expect(store.productUrl('example-police-job')).toBe('http://localhost:8787/products/example-police-job');
    expect(store.productUrl('a b/../c')).toBe('http://localhost:8787/products/a%20b%2F..%2Fc');
  });

  it('reads the catalogue from /api/v2/catalogue and keeps other routes on the legacy endpoint', async () => {
    fetched.length = 0;
    await store.api('nav');
    await store.api('home');
    await store.api('packs');
    await store.api('product', { slug: 'example-police-job' });
    await store.api('category', { slug: 'scripts', q: 'duty', tags: '', min: '', max: '5', sort: 'newest', page: 2, per_page: 24 });
    await store.api('category', {});
    await store.api('docs', { type: 'blog' });
    expect(fetched).toEqual([
      'http://localhost:8787/api/v2/catalogue/nav',
      'http://localhost:8787/api/v2/catalogue/home',
      'http://localhost:8787/api/v2/catalogue/packs',
      'http://localhost:8787/api/v2/catalogue/products/example-police-job',
      'http://localhost:8787/api/v2/catalogue/categories/scripts?q=duty&max=5&sort=newest&page=2&per_page=24',
      'http://localhost:8787/api/v2/catalogue/categories/all',
      'http://localhost:8787/api/store.php?r=docs&type=blog',
    ]);
  });

  it('resolves URLs from the script location on nested pages', () => {
    const nested = loadStore('https://example.test/js/store.js');
    expect(nested.store.catUrl('jobs')).toBe('https://example.test/c/jobs');
  });
});

it('keeps public catalogue browsing independent of the legacy identity and claims APIs', async () => {
  const { store, fetched } = loadStore('http://localhost:8787/js/store.js', true);
  expect(await store.me()).toBeNull();
  expect(fetched).toEqual(['http://localhost:8787/api/v2/catalogue/nav']);
  const card = store.productCard({ id: 'example', slug: 'free-item', title: 'Example', price: 0 });
  expect(card).toContain('href="http://localhost:8787/products/free-item"');
  expect(card).not.toContain('data-claim');
  const paid = store.productCard({ id: 'paid', slug: 'paid-item', title: 'A & B', price: 5 });
  expect(paid).toContain('aria-label="Add to cart — A &amp; B"');
});

it('keeps the cart URL rooted once, resolves nested art from the base and supports cents', () => {
  expect(SOURCE).not.toMatch(/ROOT\s*\+\s*productUrl\(/);
  const category = readFileSync(resolve(import.meta.dirname, '../../../js/category.js'), 'utf8');
  expect(category).toContain('new URL(S.catArt(c), document.baseURI)');
  expect(category.match(/step="0\.01"/g)).toHaveLength(2);
  const product = readFileSync(resolve(import.meta.dirname, '../../../js/product.js'), 'utf8');
  expect(product).not.toMatch(/'Offer'|schema.org\/InStock/);
});
