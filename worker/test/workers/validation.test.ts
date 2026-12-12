import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app';
import { ok } from '../../src/lib/http';
import { validJson, validParams, validQuery } from '../../src/lib/validation';

// A test-only router mounted through createApp's `register` hook, so the real middleware,
// error handler and envelopes are exercised.
const app = createApp({
  register: (a) => {
    a.post(
      '/api/v2/test/items',
      validJson(z.object({ name: z.string().min(2, 'Enter a name'), qty: z.number().int().positive('Must be positive') })),
      (c) => ok(c, c.req.valid('json'), undefined, 201),
    );
    a.get('/api/v2/test/search', validQuery(z.object({ q: z.string().max(10, 'Too long'), page: z.coerce.number().int().min(1).default(1) })), (c) =>
      ok(c, c.req.valid('query')),
    );
    a.get('/api/v2/test/items/:id', validParams(z.object({ id: z.uuid('Invalid id') })), (c) => ok(c, c.req.valid('param')));
  },
});

const post = (body: BodyInit | null, type = 'application/json') =>
  app.request('/api/v2/test/items', { method: 'POST', headers: { 'Content-Type': type }, body }, env);

describe('request validation', () => {
  it('passes valid JSON through as typed data', async () => {
    const res = await post(JSON.stringify({ name: 'Police job', qty: 2 }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { name: 'Police job', qty: 2 } });
  });

  it('returns 422 with per-field messages (legacy envelope)', async () => {
    const res = await post(JSON.stringify({ name: 'x', qty: -1 }));
    expect(res.status).toBe(422);
    const body = (await res.json()) as any;
    expect(body.error).toMatchObject({
      code: 422,
      type: 'validation_failed',
      message: 'Please fix the highlighted fields',
      fields: { name: 'Enter a name', qty: 'Must be positive' },
    });
    expect(typeof body.error.requestId).toBe('string');
  });

  it('rejects a non-JSON content type with 415', async () => {
    const res = await post('name=x', 'application/x-www-form-urlencoded');
    expect(res.status).toBe(415);
    expect(((await res.json()) as any).error.type).toBe('unsupported_media_type');
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await post('{"name":');
    expect(res.status).toBe(400);
    expect(((await res.json()) as any).error).toMatchObject({ code: 400, type: 'bad_request' });
  });

  it('rejects bodies over the API limit with 413', async () => {
    const res = await post(JSON.stringify({ name: 'x'.repeat(1024 * 1024 + 10), qty: 1 }));
    expect(res.status).toBe(413);
    expect(((await res.json()) as any).error.type).toBe('payload_too_large');
  });

  it('validates and coerces query strings', async () => {
    const good = await app.request('/api/v2/test/search?q=abc&page=3', {}, env);
    expect(await good.json()).toEqual({ data: { q: 'abc', page: 3 } });
    const bad = await app.request('/api/v2/test/search?q=' + 'x'.repeat(20), {}, env);
    expect(bad.status).toBe(422);
    expect(((await bad.json()) as any).error.fields).toEqual({ q: 'Too long' });
  });

  it('validates route parameters', async () => {
    const res = await app.request('/api/v2/test/items/not-a-uuid', {}, env);
    expect(res.status).toBe(422);
    expect(((await res.json()) as any).error.fields).toEqual({ id: 'Invalid id' });
  });
});
