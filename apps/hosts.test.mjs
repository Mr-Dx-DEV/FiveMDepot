import assert from 'node:assert/strict';
import { test } from 'node:test';
import { URL } from 'node:url';
import { readdirSync } from 'node:fs';
import { agencyRedirect, protectedOrigins } from './hosts.mjs';
import agency from './agency/app.json' with { type: 'json' };
import store from './store/app.json' with { type: 'json' };
import docs from './docs/app.json' with { type: 'json' };
import support from './support/app.json' with { type: 'json' };

test('four isolated application plans, no publishing or data bindings', () => {
  const apps = { agency, store, docs, support };
  const dirs = readdirSync(new URL('.', import.meta.url), { withFileTypes: true });
  assert.deepEqual(dirs.filter(d => d.isDirectory() && !['dist','.wrangler','media'].includes(d.name)).map(d => d.name).sort(), Object.keys(apps).sort());
  for (const [key, app] of Object.entries(apps)) {
    assert.equal(app.origin, key === 'agency' ? 'https://kwelq.com' : 'https://' + key + '.kwelq.com');
    assert.equal(app.source, 'apps/' + key);
    assert.equal(app.output, 'apps/' + key + '/dist');
    assert.equal(app.publish, false);
    assert.deepEqual(app.bindings, key === 'store' ? ['ASSETS'] : []);
    assert.equal(app.redirectFrom, key === 'agency' ? 'https://www.kwelq.com' : undefined);
  }
  assert.equal(store.entry, 'apps/store/public.ts');
  assert.equal(store.brand, 'Kwelq Store');
  assert.deepEqual(protectedOrigins, { preview: 'https://preview.kwelq.com', admin: 'https://admin.kwelq.com' });
});

test('www redirects only to the agency, preserving paths and queries without changing authority', () => {
  for (const method of ['GET', 'HEAD']) {
    for (const scheme of ['http', 'https']) {
      for (const path of ['/', '/work/a%20b?q=1&q=2', '//other.invalid/path', '/%2F%2Fother.invalid']) {
        assert.deepEqual(agencyRedirect(scheme + '://www.kwelq.com' + path, method),
          { status: 301, location: 'https://kwelq.com' + path });
      }
    }
  }
  for (const url of [agency.origin, store.origin, docs.origin, support.origin, ...Object.values(protectedOrigins),
    'https://www.kwelq.com.invalid', 'https://www.kwelq.com:8080', 'https://user@www.kwelq.com',
    'https://fivemdepot.com', 'https://5mdepot.com', 'https://www.kwelq.com@other.invalid']) {
    assert.equal(agencyRedirect(url), null);
  }
  assert.equal(agencyRedirect(agency.redirectFrom, 'POST'), null);
});
