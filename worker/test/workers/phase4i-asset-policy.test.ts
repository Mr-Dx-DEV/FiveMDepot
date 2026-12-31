// Phase 4I: Asset policy regression tests
import { describe, it, expect } from 'vitest';
// @ts-expect-error - ESM JS module without types
import { isAllowed, LOCAL_IDENTITY, FORBIDDEN_EXTENSIONS, FORBIDDEN_TOP_DIRS, FORBIDDEN_NAMES } from '../../../scripts/asset-policy.mjs';

describe('Phase 4I asset policy', () => {
  describe('Local identity files are separate', () => {
    const required = [
      'auth.html',
      'account.html',
      'staff.html',
      'js/auth-client.js',
      'js/auth.js',
      'js/account-new.js',
      'js/account-commerce.js',
      'js/staff-commerce.js',
      'js/staff-auth.js',
      'css/identity.css',
    ];

    for (const file of required) {
      it(`isolates ${file}`, () => {
        expect(LOCAL_IDENTITY).toContain(file);
        expect(isAllowed(file)).toBe(false);
        expect(isAllowed('js/store.js')).toBe(true);
      });
    }
  });

  describe('Forbidden files are excluded', () => {
    it('blocks js/auth-api.js (removed duplicate client)', () => {
      expect(isAllowed('js/auth-api.js')).toBe(false);
    });

    it('blocks docs/', () => {
      expect(FORBIDDEN_TOP_DIRS).toContain('docs');
    });

    it('blocks worker/', () => {
      expect(FORBIDDEN_TOP_DIRS).toContain('worker');
    });

    it('blocks .ts files', () => {
      expect(FORBIDDEN_EXTENSIONS).toContain('.ts');
    });

    it('blocks .env files', () => {
      expect(FORBIDDEN_EXTENSIONS).toContain('.env');
    });

    it('blocks wrangler.jsonc', () => {
      expect(FORBIDDEN_NAMES).toContain('wrangler.jsonc');
    });
  });

  describe('Synthetic/test files must be excluded', () => {
    const forbidden = [
      'worker/test/fixtures/synthetic-credentials.json',
      'docs/design/auth-prototypes/index.html',
      '.wrangler/state/d1/fivemdepot-dev.sqlite3',
    ];

    for (const file of forbidden) {
      it(`blocks ${file}`, () => {
        expect(isAllowed(file)).toBe(false);
      });
    }
  });
});
