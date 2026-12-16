import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';

// Integration tests through the real Worker entry point (bindings from wrangler.jsonc, env "development").
const fetchWorker = (path: string, init?: RequestInit) => exports.default.fetch(new Request('http://localhost' + path, init));

describe('GET /api/health', () => {
  it('reports ok with safe fields only', async () => {
    const res = await fetchWorker('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toMatch(/application\/json/);
    const body = (await res.json()) as any;
    expect(Object.keys(body)).toEqual(['data']);
    expect(Object.keys(body.data).sort()).toEqual(['environment', 'service', 'status', 'time', 'version']);
    expect(body.data).toMatchObject({ status: 'ok', service: 'fivemdepot', environment: 'development' });
    expect(Number.isNaN(Date.parse(body.data.time))).toBe(false);
  });

  it('is never cached and carries security headers and a request id', async () => {
    const res = await fetchWorker('/api/health');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(res.headers.get('X-Request-Id')).toBeTruthy();
  });

  it('uses the Cloudflare ray id as request id when present', async () => {
    const res = await fetchWorker('/api/health', { headers: { 'cf-ray': 'abc123-DAC' } });
    expect(res.headers.get('X-Request-Id')).toBe('abc123-DAC');
  });

  it('answers HEAD without a body', async () => {
    const res = await fetchWorker('/api/health', { method: 'HEAD' });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('');
  });

  it('does not leak configuration or binding details', async () => {
    const text = await (await fetchWorker('/api/health')).text();
    for (const needle of ['SITE_ORIGIN', 'LOG_LEVEL', 'localhost:8787', 'ASSETS', 'debug']) expect(text).not.toContain(needle);
  });
});

describe('API error handling', () => {
  it('rejects writes to the read-only health endpoint', async () => {
    const res = await fetchWorker('/api/health', { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, HEAD');
    expect(await res.json()).toMatchObject({ error: { type: 'method_not_allowed' } });
  });
  it('answers legacy PHP endpoints with a 503 envelope the old frontend can display', async () => {
    for (const path of ['/api/store.php?r=nav', '/api/v1.php?r=auth/me', '/api/google-login.php', '/api/pay/lemonsqueezy-webhook.php']) {
      const res = await fetchWorker(path, path.includes('webhook') ? { method: 'POST', body: '{}' } : undefined);
      expect(res.status, path).toBe(503);
      const body = (await res.json()) as any;
      expect(body.error).toMatchObject({ code: 503, type: 'legacy_api_unavailable' });
      expect(body.error.message).toMatch(/being upgraded/);
      expect(body.data).toBeUndefined();
    }
  });

  it('returns a JSON 404 for unknown API paths', async () => {
    const res = await fetchWorker('/api/v2/nope');
    expect(res.status).toBe(404);
    expect(((await res.json()) as any).error).toMatchObject({ code: 404, type: 'not_found', message: 'Not found' });
  });

  it('hides internal error details', async () => {
    const app = createApp({
      register: (a) =>
        a.get('/api/v2/test/boom', () => {
          throw new Error('db password is hunter2');
        }),
    });
    const res = await app.request('/api/v2/test/boom', {}, env);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('hunter2');
    expect(JSON.parse(text).error).toMatchObject({ code: 500, type: 'internal_error', message: 'Something went wrong. Please try again.' });
  });

  it('fails closed with a generic 503 when the configuration is invalid', async () => {
    const res = await createApp().request('/api/health', {}, { ...env, ENVIRONMENT: 'production', SITE_ORIGIN: '' });
    expect(res.status).toBe(503);
    const body = (await res.json()) as any;
    expect(body.error).toMatchObject({ code: 503, type: 'service_unavailable' });
    expect(JSON.stringify(body)).not.toContain('SITE_ORIGIN');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('structured access log', () => {
  afterEach(() => vi.restoreAllMocks());

  function captureConsole() {
    const lines: Array<{ stream: string; record: Record<string, unknown> }> = [];
    for (const stream of ['log', 'warn', 'error'] as const) {
      vi.spyOn(console, stream).mockImplementation((line: unknown) => {
        if (typeof line === 'string' && line.startsWith('{')) lines.push({ stream, record: JSON.parse(line) as Record<string, unknown> });
      });
    }
    return lines;
  }

  it('logs one JSON line per request without query strings, headers or personal data', async () => {
    const lines = captureConsole();
    await fetchWorker('/api/health?email=someone@example.com&token=abc', { headers: { cookie: 'sid=s3cr3t', authorization: 'Bearer xyz' } });
    const access = lines.filter((l) => l.record.msg === 'request');
    expect(access).toHaveLength(1);
    expect(access[0]!.stream).toBe('log');
    expect(access[0]!.record).toMatchObject({ level: 'info', method: 'GET', path: '/api/health', status: 200, env: 'development' });
    expect(typeof access[0]!.record.requestId).toBe('string');
    expect(typeof access[0]!.record.durationMs).toBe('number');
    const all = JSON.stringify(lines);
    for (const needle of ['someone', 'example.com', 'token=abc', 's3cr3t', 'xyz']) expect(all).not.toContain(needle);
  });

  it('keeps raw path parameters, error details and untrusted request ids out of logs', async () => {
    const lines = captureConsole();
    const app = createApp({ register: (a) => a.get('/api/claim/:code', () => { throw new Error('private-diagnostic'); }) });
    const res = await app.request('/api/claim/private-code', { headers: { 'cf-ray': 'private-id' } }, env);
    expect(res.headers.get('x-request-id')).not.toContain('private-id');
    expect(JSON.stringify(lines)).not.toContain('private-');
    expect(lines.find(l => l.record.msg === 'request')?.record.path).toBe('/api/claim/:code');
  });

  it('keeps the expected legacy 503 at info and unexpected failures at error', async () => {
    const lines = captureConsole();
    await fetchWorker('/api/v1.php?r=auth/me');
    expect(lines.find((l) => l.record.msg === 'request')).toMatchObject({ stream: 'log', record: { level: 'info', status: 503, errorType: 'legacy_api_unavailable' } });

    lines.length = 0;
    const app = createApp({ register: (a) => a.get('/api/v2/test/boom', () => { throw new Error('boom'); }) });
    await app.request('/api/v2/test/boom', {}, env);
    expect(lines.find((l) => l.record.msg === 'unhandled')).toMatchObject({ stream: 'error', record: { level: 'error', errorType: 'internal_error' } });
    expect(lines.find((l) => l.record.msg === 'request')).toMatchObject({ stream: 'error', record: { level: 'error', status: 500 } });
  });
});
