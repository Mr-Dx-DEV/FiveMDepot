import type { Bindings } from '../lib/config';
import { createLogger } from '../lib/logger';
import { createHostedRuntimeFactory } from '../lib/hosted-identity-factory';
import { runCommerceScheduled } from './commerce-scheduled';
import { runIdentityScheduled } from './scheduled';

// Phase 15B: Scheduled Worker handler for the hosted preview environment. Calls the
// count-only identity maintenance tasks and writes an audit row before and after each run.
// Runs only when createHostedRuntimeFactory produces a valid runtime (hosted config valid).

const RUN_LOG_RETENTION_MS = 90 * 86_400_000;

export function createHostedScheduledHandler(fetchImpl?: typeof fetch): ExportedHandlerScheduledHandler<Bindings> {
  const factory = createHostedRuntimeFactory(fetchImpl);
  return async (event, env) => {
    const rt = await factory(env);
    if (!rt) return; // Not in hosted mode; silently skip.

    const db = rt.db;
    const scheduledAt = new Date(event.scheduledTime);
    const runId = crypto.randomUUID();
    const log = createLogger({ level: 'info', base: { runId, env: 'preview' } });

    // Write the START audit row (best effort — a failed audit never blocks maintenance).
    try {
      await db.prepare(
        `INSERT INTO identity_scheduled_runs (id, scheduled_at, started_at, status) VALUES (?, ?, ?, 'running')`
      ).bind(runId, scheduledAt.toISOString(), new Date().toISOString()).run();
    } catch {
      // Audit failure is non-blocking.
    }
    // Prunes only this run log (0019): ids, times and status, no user data. Identity records stay count-only.
    try {
      await db.prepare('DELETE FROM identity_scheduled_runs WHERE scheduled_at < ?')
        .bind(new Date(Date.now() - RUN_LOG_RETENTION_MS).toISOString()).run();
    } catch {
      // Best effort.
    }

    let status: 'completed' | 'error' = 'completed';
    // A fixed code: exception text can carry internal details into the table and the log.
    let errorCode: string | null = null;

    try {
      await runIdentityScheduled(rt, log);
    } catch {
      status = 'error';
      errorCode = 'exception';
      log.error('identity.scheduled_error', { errorCode });
    }
    // Separate from the run status above: it never throws and logs its own failures.
    await runCommerceScheduled(env, rt, log);

    // Write the FINISH audit row.
    try {
      await db.prepare(
        `UPDATE identity_scheduled_runs SET finished_at = ?, status = ?, error_message = ? WHERE id = ?`
      ).bind(new Date().toISOString(), status, errorCode, runId).run();
    } catch {
      // Best effort.
    }
  };
}
