import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// D1 migrations, handed to the workers tests as a binding and applied with applyD1Migrations().
// Each test file gets isolated local storage, so migrations run against a fresh database.
const d1Migrations = await readD1Migrations('./worker/migrations');
// The decision register is a database of its own (binding REGISTER).
const registerMigrations = await readD1Migrations('./worker/register');
// Synthetic catalogue fixtures (worker/fixtures), split into statements by the same parser.
const d1Fixtures = await readD1Migrations('./worker/fixtures');
const previewFixtures = await readD1Migrations('./worker/preview');

// Two projects:
//   workers: unit + Worker integration tests inside workerd (same runtime as production),
//            configured from wrangler.jsonc's local-only "development" environment.
//   node:    build-artifact checks and end-to-end tests that start the real Worker with static
//            assets through wrangler's unstable_startWorker (requires `npm run build` first).
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc', environment: 'development' },
            miniflare: {
              // In memory, tests only. No deployable environment binds R2 before Phase 6 is approved.
              r2Buckets: ['FILES'],
              bindings: { TEST_MIGRATIONS: d1Migrations, TEST_REGISTER: registerMigrations, TEST_FIXTURES: d1Fixtures, TEST_PREVIEW: previewFixtures },
            },
          }),
        ],
        test: {
          name: 'workers',
          include: ['worker/test/workers/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['worker/test/node/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
