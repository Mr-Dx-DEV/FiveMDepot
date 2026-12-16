import { expect } from 'vitest';
import { count, db, testEnv } from './identity-fixtures';

// Ordered stages share one isolated D1. A stage may only run on the exact state its predecessors
// left, so every dependent stage must (1) see the predecessor's success flag, set only after all of
// that predecessor's assertions passed, and (2) verify the real database boundary. A filtered,
// reordered or failed predecessor therefore fails the dependent stage; it can never pass vacuously.
export function stageGuard(scope: string) {
  const passed = new Set<string>();
  return {
    /** Call as the last statement of a stage, after every assertion in it. */
    pass(stage: string) { passed.add(stage); },
    /** Fails unless every named predecessor completed in this file run. */
    require(...stages: string[]) {
      for (const stage of stages) {
        expect(passed.has(stage), `${scope}: predecessor stage "${stage}" has not passed in this run`).toBe(true);
      }
    },
  };
}

/** Exact migration boundary: ledger holds exactly the first `n` migrations, in order, with no extras. */
export async function expectLedgerAt(n: number) {
  expect(await count('d1_migrations')).toBe(n);
  const names = (await db.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>()).results.map((r) => r.name);
  expect(names).toEqual(testEnv.TEST_MIGRATIONS.slice(0, n).map((m: { name: string }) => m.name));
}
