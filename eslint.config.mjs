// ESLint flat config for the new platform code only. The legacy site (js/, admin/, PHP) is the
// behavioural reference and is not linted here.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**', 'dist/**', 'apps/**/dist/**', 'apps/**/.wrangler/**', '.wrangler/**', 'coverage/**',
      'js/**', 'admin/**', 'dashboard/**', 'css/**', 'images/**', 'api/**', 'core/**', 'migrations/**', 'uploads/**', 'tools/**', 'docs/**',
      'worker/worker-configuration.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    files: ['worker/test/**/*.ts'],
    rules: {
      // Tests read loosely-typed JSON bodies; `any` keeps assertions readable there only.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': 'off',
    },
  },
);
