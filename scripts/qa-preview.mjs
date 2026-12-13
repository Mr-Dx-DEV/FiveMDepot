// Invoke from a local secret manager with {client_id,client_secret} on private stdin.
// Only fixed read-only requests go over the network. Node HTTPS never follows redirects.
import assert from 'node:assert/strict';
import { request } from 'node:https';
import { URL } from 'node:url';
import { text } from 'node:stream/consumers';

const origin = 'https://fivemdepot-preview.taneon88.workers.dev';
const catalogue = '/api/v2/catalogue';
const hidden = ['preview-draft', 'preview-unverified', 'preview-archived'];
let currentCheck = 'local inputs';
let checks = 0;

async function main() {
  const version = process.argv[2];
  assert.match(version ?? '', /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  assert.ok(!process.stdin.isTTY);
  const { client_id, client_secret } = JSON.parse(await text(process.stdin));
  for (const value of [client_id, client_secret]) {
    assert.equal(typeof value, 'string');
    assert.match(value, /^[A-Za-z0-9._-]+$/);
  }

  /** @param {string} path @param {number} [status] @param {'GET'|'HEAD'|'OPTIONS'} [method] */
  async function get(path, status = 200, method = 'GET') {
    currentCheck = method + ' ' + path;
    const url = new URL(path, origin);
    assert.ok(url.origin === origin && !url.username && !url.password);
    const response = await new Promise((resolve, reject) => {
      const req = request(url, {
        method,
        agent: false,
        signal: globalThis.AbortSignal.timeout(20000),
        headers: { 'CF-Access-Client-Id': client_id, 'CF-Access-Client-Secret': client_secret },
      }, resolve);
      req.on('error', reject);
      req.end();
    });
    try {
      assert.equal(response.statusCode, status);
      assert.ok(response.headers['cf-mitigated'] !== 'challenge');
      const body = await text(response);
      checks++;
      return { body, location: response.headers.location, robots: response.headers['x-robots-tag'] };
    } finally {
      response.destroy();
    }
  }

  /** @param {string} path */
  async function data(path) {
    const { body } = await get(catalogue + path);
    assert.ok(!hidden.some(slug => body.includes(slug)));
    assert.doesNotMatch(body, /"(?:rights_status|download_url|file_key|storage_key)"\s*:/);
    return JSON.parse(body).data;
  }

  const health = JSON.parse((await get('/api/health')).body).data;
  assert.ok(health.environment === 'preview' && health.status === 'ok' && health.version?.id === version);
  const first = await data('/categories/all');
  const last = await data('/categories/all?page=2');
  assert.deepEqual([first.meta.total, first.products.length, last.products.length], [25, 24, 1]);
  const products = [...first.products, ...last.products].map(p => p.slug);
  const expected = ['preview-ferry-job', 'preview-orchard-job', 'preview-bay-pack',
    ...Array.from({ length: 22 }, (_, i) => 'preview-sample-' + (i + 1))];
  assert.deepEqual(new Set(products), new Set(expected));
  for (const [filter, total] of Object.entries({
    scripts: 24, jobs: 2, 'free-assets': 1, 'coming-soon': 0, 'all?q=ferry': 1,
    'all?tags=qbcore': 2, 'all?tags=esx': 1, 'all?min=19.99&max=19.99': 1,
  })) assert.equal((await data('/categories/' + filter)).meta.total, total);
  assert.ok((await data('/products/preview-ferry-job')).related.length > 0);
  const home = await data('/home');
  assert.ok(home.featured.length && home.free.length === 1 && home.packs.length === 1);
  assert.equal((await data('/packs')).packs.length, 1);
  await get(catalogue + '/categories/all?page=-1', 422);
  await get(catalogue + '/categories/all', 405, 'OPTIONS');
  for (const slug of [...hidden, 'preview-not-found']) {
    for (const prefix of ['', catalogue]) await get(prefix + '/products/' + slug, 404);
  }
  for (const path of ['/images/products/cayo-perico-bridge-1.webp', '/images/articles/account-and-security.webp']) {
    await get(path, 404);
  }
  const sitemap = (await get('/sitemap.xml')).body;
  assert.equal(sitemap.split(origin + '/products/').length - 1, 25);
  assert.ok(expected.every(slug => sitemap.includes(origin + '/products/' + slug + '</loc>')));
  assert.doesNotMatch(sitemap, /fivemdepot\.com|\/admin|\/dashboard|preview-(draft|archived|unverified)/);
  assert.match((await get('/robots.txt')).body, /Disallow: \/(?:\s|$)/);
  for (const [from, to] of Object.entries({
    '/product.html?slug=preview-ferry-job': '/products/preview-ferry-job',
    '/category.html?c=jobs': '/c/jobs', '/sitemap.php': '/sitemap.xml',
    '/shop.html?category=script&search=ferry': '/c/scripts?q=ferry',
  })) {
    const { location } = await get(from, 301);
    assert.ok(typeof location === 'string' && new URL(location, origin).href === origin + to);
  }
  console.log('Hosted preview HTTP checks passed:', checks);
}

main().catch(() => {
  // HTTP errors and assertion objects can contain credentials or Access login URLs.
  console.error('Preview QA stopped at', currentCheck, 'after', checks, 'responses matched.');
  process.exitCode = 1;
});
