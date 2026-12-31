import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { matchedRoutes } from 'hono/route';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { getConfig, type Bindings, type Config } from './lib/config';
import { ApiError, ConfigError, MESSAGES } from './lib/errors';
import { errorBody } from './lib/http';
import { createLogger, type Logger } from './lib/logger';
import { errorPageHtml } from './domain/seo';
import { catalogueRoutes } from './routes/catalogue';
import { healthRoutes } from './routes/health';
import { fromAssets, pageRoutes } from './routes/pages';

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    requestId: string;
    config: Config;
    log: Logger;
    /** Set by the error handler: the stable error type of a handled ApiError. */
    errorType: string | undefined;
    /** Purchases are open on this deployment. The catalogue tells the storefront. */
    storeOpen: boolean | undefined;
  };
}

export type App = Hono<AppEnv>;

/** Max JSON request body for the API (uploads will use R2 multipart, not the Worker body). */
export const API_BODY_LIMIT = 1024 * 1024;

const LEGACY_PHP = /^\/api\/.*\.php$/i;

/** Handled 5xx answers that are part of normal operation during the migration. */
// catalogue_unavailable: no D1 is bound outside local development until the remote databases exist.
const EXPECTED_ERRORS = new Set<string>(['legacy_api_unavailable', 'catalogue_unavailable']);

const isApiPath = (path: string) => path === '/api' || path.startsWith('/api/');
/** Identity and account responses (success, error, disabled or not found alike). */
const isAuthPath = (path: string) => path === '/api/v2/auth' || path.startsWith('/api/v2/auth/')
  || path === '/api/v2/account' || path.startsWith('/api/v2/account/');
/** Protect private paths including aliases, callbacks and unmatched routes. */
const isPrivatePage = (path: string) => /^\/(auth|account|staff)(?:\.html|\/.*)?$/.test(path) ||
  /^\/dashboard(?:\/?|\/buyer(?:\.html)?)$/.test(path);

/** R7: never cached or framed, no referrer, no active content. Set last so nothing overrides. */
function applyAuthHardening(h: Headers): void {
  h.set('Cache-Control', 'no-store');
  h.set('Pragma', 'no-cache');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
}

/** Headers on every API response (static assets get theirs from _headers). */
function applyApiHeaders(res: Response, path = ''): void {
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'DENY');
  h.set('X-Robots-Tag', 'noindex');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  if (isAuthPath(path) || path.startsWith('/api/v2/admin/')) applyAuthHardening(h);
}

/**
 * Headers on HTML pages and crawl files the Worker renders or passes through (same baseline as
 * _headers). Only production pages may be indexed.
 */
function applyPageHeaders(res: Response, indexable: boolean): void {
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (indexable) h.delete('X-Robots-Tag');
  else h.set('X-Robots-Tag', 'noindex, nofollow');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-cache');
}

export interface CreateAppOptions {
  /** Extra routes registered before the API catch-all (used by tests; later by feature modules). */
  register?: (app: App) => void;
  /** Whether purchases are open. Absent in production, whose bundle holds no purchase code. */
  storeOpen?: (env: Bindings) => boolean;
}

export function createApp(options: CreateAppOptions = {}): App {
  const app = new Hono<AppEnv>();

  // 1. Request context: id, config, logger, access log.
  app.use('*', async (c, next) => {
    const ray = c.req.header('cf-ray');
    const requestId = ray && /^[a-f0-9]{6,32}-[A-Z]{3}$/i.test(ray) ? ray : crypto.randomUUID();
    c.set('requestId', requestId);
    const started = Date.now();

    let config: Config;
    try {
      config = getConfig(c.env);
    } catch (err) {
      // Misconfigured deployment: log key names only, answer with a generic 503.
      const log = createLogger({ level: 'error', base: { requestId } });
      log.error('config.invalid', { issues: err instanceof ConfigError ? err.issues : [{ key: '(unknown)', problem: 'unreadable' }] });
      const res = c.json(errorBody(503, 'service_unavailable', MESSAGES.unavailable, undefined, requestId), 503);
      applyApiHeaders(res, c.req.path);
      if (isPrivatePage(c.req.path)) applyAuthHardening(res.headers);
      res.headers.set('X-Request-Id', requestId);
      return res;
    }
    c.set('config', config);
    c.set('storeOpen', options.storeOpen?.(c.env));

    const log = createLogger({ level: config.logLevel, base: { requestId, env: config.environment } });
    c.set('log', log);

    await next();

    if (isApiPath(c.req.path)) applyApiHeaders(c.res, c.req.path);
    else {
      applyPageHeaders(c.res, config.environment === 'production');
      if (isPrivatePage(c.req.path)) {
        const policy = c.res.headers.get('Content-Security-Policy');
        applyAuthHardening(c.res.headers);
        c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
        if (policy?.includes("script-src 'nonce-") && (config.environment === 'development' || config.environment === 'preview') && c.res.status === 200)
          c.res.headers.set('Content-Security-Policy', policy);
      }
    }
    c.res.headers.set('X-Request-Id', requestId);
    const status = c.res.status;
    const errorType = c.get('errorType');
    // The middleware resumes on its own wildcard. Only use registered route templates.
    const path = matchedRoutes(c).findLast((r) => !r.path.includes('*'))?.path ?? '/api/*';
    const fields = { method: c.req.method, path, status, durationMs: Date.now() - started, ...(errorType ? { errorType } : {}) };
    // error: unexpected failures only; warn: handled 5xx; info: everything else, incl. the expected
    // legacy-PHP 503 while the new API is built.
    if (status >= 500 && !errorType) log.error('request', fields);
    else if (status >= 500 && !EXPECTED_ERRORS.has(errorType ?? '')) log.warn('request', fields);
    else log.info('request', fields);
  });

  // 2. Bounded request bodies on the API.
  const bounded = bodyLimit({
    maxSize: API_BODY_LIMIT,
    onError: () => { throw new ApiError(413, 'payload_too_large', 'The request body is too large'); },
  });
  // The isolated identity router enforces a smaller streamed limit itself.
  // Unmounted auth requests go to the API catch-all without reading a body.
  app.use('/api/*', (c, next) => isAuthPath(c.req.path) ? next() : bounded(c, next));

  // 3. Routes.
  app.route('/api', healthRoutes);
  app.route('/api/v2/catalogue', catalogueRoutes);
  app.all('/api/health', (c) => {
    c.header('Allow', 'GET, HEAD');
    throw new ApiError(405, 'method_not_allowed', 'Method not allowed');
  });
  options.register?.(app);

  // 4. Legacy PHP endpoints (api/store.php, api/v1.php, OAuth, webhook) no longer run here.
  //    Answer with the JSON envelope the existing frontend already displays.
  app.all('/api/*', (c) => {
    if (LEGACY_PHP.test(c.req.path)) {
      throw new ApiError(503, 'legacy_api_unavailable', MESSAGES.legacy);
    }
    throw new ApiError(404, 'not_found', MESSAGES.notFound);
  });

  // 5. Storefront pages, legacy redirects and crawl files (listed in assets.run_worker_first).
  app.route('/', pageRoutes);

  // 6. Anything else that reaches the Worker: defer to static assets so their 404 page and html
  //    handling still apply (copied, so the page headers above can be added).
  app.notFound((c) => fromAssets(c, c.req.raw));

  // 7. Errors: safe messages only; details go to the log. Pages get HTML, the API gets JSON.
  app.onError((err, c) => {
    const requestId = c.get('requestId');
    const log = c.get('log') ?? createLogger({ level: 'error', base: { requestId } });

    if (!isApiPath(c.req.path)) {
      const status = err instanceof ApiError && err.status < 500 ? err.status : 500;
      if (err instanceof ApiError) c.set('errorType', err.type);
      else log.error('unhandled', { errorType: 'internal_error', method: c.req.method });
      return c.html(errorPageHtml(status, status === 500 ? 'Something went wrong' : 'Request failed', MESSAGES.internal), status as ContentfulStatusCode);
    }
    if (err instanceof ApiError) {
      c.set('errorType', err.type);
      return c.json(errorBody(err.status, err.type, err.message, err.fields, requestId), err.status as ContentfulStatusCode);
    }
    if (err instanceof HTTPException && err.status < 500) {
      c.set('errorType', 'bad_request');
      return c.json(errorBody(err.status, 'bad_request', 'Bad request', undefined, requestId), err.status as ContentfulStatusCode);
    }
    log.error('unhandled', { errorType: 'internal_error', method: c.req.method });
    return c.json(errorBody(500, 'internal_error', MESSAGES.internal, undefined, requestId), 500);
  });

  return app;
}
