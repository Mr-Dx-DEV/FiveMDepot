/** Terms, Privacy Policy, Refund Policy and contact page: what is shown, and what stays closed without them. */
import { SELF } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { legalHtml } from '../../src/domain/legal-html';
import { currentLegalTexts, legalComplete } from '../../src/lib/legal-store';
import { publishAllLegal, publishLegal } from './support/legal-fixtures';
import { mockEnv } from './support/commerce-data';
import { db, migrate } from './support/identity-fixtures';

const PAGES = [['/terms', 'Terms of Service'], ['/privacy', 'Privacy Policy'], ['/refunds', 'Refund Policy'], ['/contact', 'Contact us']] as const;
const day = (n: number) => new Date(Date.now() + n * 86_400_000);
const get = async (path: string, environment = 'development') => {
  const res = await createApp().fetch(new Request('https://shop.example.invalid' + path), { ...mockEnv, ENVIRONMENT: environment, ...(environment === 'production' ? { SITE_ORIGIN: 'https://fivemdepot.com' } : {}) } as never);
  return { status: res.status, location: res.headers.get('location'), robots: res.headers.get('x-robots-tag'), body: await res.text() };
};
beforeAll(migrate);

it('every page says truthfully that nothing is published yet, also without a database', async () => {
  for (const [path, title] of PAGES) {
    const { status, body } = await get(path);
    expect(status).toBe(200);
    expect(body).toContain(`<h1>${title}</h1>`);
    expect(body).toContain('This page is not published yet. New accounts and purchases stay closed until it is.');
    expect(body).toContain('noindex');
  }
  const bare = await createApp().fetch(new Request('https://shop.example.invalid/terms'), { ...env, DB: undefined } as never);
  expect(await bare.text()).toContain('not published yet');
  expect((await get('/sitemap.xml')).body).not.toContain('/terms');
  expect(await legalComplete(db, new Date(), 'development')).toBe(false);
});

it('the old addresses lead to the right page', async () => {
  for (const [from, to] of [['/refund', '/refunds'], ['/refund-policy', '/refunds'], ['/support', '/contact']]) {
    expect(await get(from!)).toMatchObject({ status: 301, location: to });
  }
  expect((await SELF.fetch('https://shop.example.invalid/contact')).status).toBe(200);
});

it('a sample is marked, counts in development only and never enters the sitemap', async () => {
  await publishAllLegal(db, 'sample.1', day(-3), { synthetic: true });
  const { body } = await get('/terms');
  expect(body).toContain('Sample for local tests. This is not a legal text, and nobody approved it.');
  expect(body).toContain('data-legal="sample"');
  for (const environment of ['preview', 'production']) {
    expect((await get('/terms', environment)).body).toContain('not published yet');
    expect(await legalComplete(db, new Date(), environment)).toBe(false);
  }
  expect(await legalComplete(db, new Date(), 'development')).toBe(true);
  expect((await get('/sitemap.xml')).body).not.toContain('/refunds');
});

it('an approved text is shown as published and counts everywhere, once all four are in force', async () => {
  for (const document of ['terms', 'privacy', 'refunds'] as const) await publishLegal(db, document, 'v1', day(-2));
  expect(await legalComplete(db, new Date(), 'preview')).toBe(false);
  await publishLegal(db, 'contact', 'v1', day(-2));
  expect(await legalComplete(db, new Date(), 'preview')).toBe(true);
  const { body } = await get('/contact', 'production');
  expect(body).toContain('data-legal="published"');
  expect(body).toContain('<h2>Sample heading</h2><ul><li>Sample item</li><li>Another sample item</li></ul>');
  expect(body).toContain('<a href="mailto:contact@example.invalid">contact@example.invalid</a>.');
  expect(body).not.toContain('noindex');
  for (const [path] of PAGES) expect((await get('/sitemap.xml', 'production')).body).toContain(`<loc>https://fivemdepot.com${path}</loc>`);
});

it('a later version replaces it only when it takes effect, and nothing can be changed or backdated', async () => {
  await publishLegal(db, 'refunds', 'v2', day(1), new Date());
  expect((await currentLegalTexts(db, new Date(), 'preview')).refunds?.version).toBe('v1');
  expect((await currentLegalTexts(db, day(2), 'preview')).refunds?.version).toBe('v2');
  for (const sql of [`UPDATE legal_texts SET body = 'Other'`, 'DELETE FROM legal_texts']) await expect(db.prepare(sql).run()).rejects.toThrow(/legal_text_immutable/);
  await expect(publishLegal(db, 'contact', 'v0', day(-5))).rejects.toThrow(/legal_text_immutable/);
  // A text for the terms needs the version accounts agree to, with the same fingerprint.
  await expect(db.prepare(`INSERT INTO legal_texts (document, version, body, content_sha256, approval, effective_at, created_at) VALUES ('terms', 'v9', 'Body', ?, 'Approval', ?, ?)`)
    .bind('0'.repeat(64), day(3).toISOString(), new Date().toISOString()).run()).rejects.toThrow(/legal_text_immutable/);
});

it('a text that no longer has its fingerprint, or a version without its text, closes everything', async () => {
  const at = new Date(Date.now() - 1000).toISOString();
  await db.prepare(`INSERT INTO legal_texts (document, version, body, content_sha256, approval, effective_at, created_at) VALUES ('contact', 'broken', 'Body', ?, 'Approval', ?, ?)`)
    .bind('0'.repeat(64), at, at).run();
  expect((await currentLegalTexts(db, new Date(), 'preview')).contact).toBeUndefined();
  expect((await get('/contact')).body).toContain('not published yet');
  await db.prepare(`INSERT INTO consent_documents (document, version, content_sha256, effective_at, created_at) VALUES ('terms', 'no-text', ?, ?, ?)`).bind('1'.repeat(64), at, at).run();
  expect((await currentLegalTexts(db, new Date(), 'preview')).terms).toBeUndefined();
  expect(await legalComplete(db, new Date(), 'preview')).toBe(false);
});

it('escapes everything in a text', () => {
  const html = legalHtml('A & B', { body: '<script>x</script> https://example.invalid/a?b=1&c=2. "q"\n\n# <b>\n\n- <i>\n- ok', version: '1"', effectiveAt: '2026-12-01T00:00:00.000Z', synthetic: false });
  expect(html).not.toMatch(/<script|<b>|<i>/);
  expect(html).toContain('<a href="https://example.invalid/a?b=1&amp;c=2">');
  expect(html).toContain('A &amp; B');
});
