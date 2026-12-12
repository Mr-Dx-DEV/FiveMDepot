import { Hono } from 'hono';
import type { AppEnv } from '../app';
import { ok } from '../lib/http';

/**
 * GET /api/health: liveness for monitoring and deploy checks.
 *
 * Safe by design: no secrets, no configuration values beyond the environment name, no upstream
 * calls (so it cannot be used to probe or overload dependencies), never cached.
 * Returns 503 (through the config middleware) when the deployment is misconfigured.
 */
export const healthRoutes = new Hono<AppEnv>();

healthRoutes.get('/health', (c) => {
  const version = c.env.CF_VERSION_METADATA;
  return ok(c, {
    status: 'ok',
    service: 'fivemdepot',
    environment: c.get('config').environment,
    version: version?.id ? { id: version.id, tag: version.tag || null } : null,
    time: new Date().toISOString(),
  });
});
