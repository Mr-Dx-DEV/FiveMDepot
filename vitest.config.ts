import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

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
