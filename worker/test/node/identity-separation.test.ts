import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';

it('keeps identity settings absent and local D1 separate from deployable targets', () => {
  const parsed = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync('wrangler.jsonc', 'utf8'));
  expect(parsed.error).toBeUndefined();
  const root = parsed.config;
  const dev = root.env.development;
  const preview = root.env.preview;
  for (const target of [root, root.previews, preview, dev]) {
    expect(Object.keys(target.vars).sort()).toEqual(['ENVIRONMENT', 'LOG_LEVEL', 'SITE_ORIGIN']);
  }
  expect(dev.vars).toMatchObject({ ENVIRONMENT: 'development', SITE_ORIGIN: 'http://localhost:8787' });
  expect(preview.vars).toMatchObject({
    ENVIRONMENT: 'preview', SITE_ORIGIN: 'https://fivemdepot-preview.taneon88.workers.dev',
  });
  expect(root.previews.vars).toMatchObject({ ENVIRONMENT: 'preview', SITE_ORIGIN: '' });
  expect(root.vars).toMatchObject({ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' });
  expect(root.d1_databases).toBeUndefined();
  expect(root.previews.d1_databases).toBeUndefined();
  // The shop and the decision register. Both are local only, so neither has an ID.
  expect(dev.d1_databases.map((d: { binding: string }) => d.binding)).toEqual(['DB', 'REGISTER']);
  expect(dev.d1_databases[1].database_id).toBeUndefined();
  expect(dev.d1_databases[1].remote).not.toBe(true);
  expect(dev.d1_databases[0].database_id).toBeUndefined();
  expect(dev.d1_databases[0].remote).not.toBe(true);
  expect(preview.d1_databases[0].database_id).toBeTruthy();
});
