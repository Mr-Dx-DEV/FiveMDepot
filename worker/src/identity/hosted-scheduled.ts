import type { Bindings } from '../lib/config';
import { createLogger } from '../lib/logger';
import { createHostedRuntimeFactory } from '../lib/hosted-identity-factory';
import { runIdentityScheduled } from './scheduled';

// Phase 15B: Scheduled Worker handler for the hosted preview environment. Calls the
// count-only identity maintenance tasks and writes an audit row before and after each run.
// Runs only when createHostedRuntimeFactory produces a valid runtime (hosted config valid).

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

    let status: 'completed' | 'error' = 'completed';
    let errorMessage: string | null = null;

    try {
      await runIdentityScheduled(rt, log);
    } catch (err) {
      status = 'error';
      errorMessage = err instanceof Error ? err.message : 'unknown';
      log.error('identity.scheduled_error', { error: errorMessage });
    }

    // Write the FINISH audit row.
    try {
      await db.prepare(
        `UPDATE identity_scheduled_runs SET finished_at = ?, status = ?, error_message = ? WHERE id = ?`
      ).bind(new Date().toISOString(), status, errorMessage, runId).run();
    } catch {
      // Best effort.
    }
  };
}
