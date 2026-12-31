import { describe, expect, it } from 'vitest';
import { createLogger, redact, REDACTED, type LogSink } from '../../src/lib/logger';

function capture() {
  const lines: Array<{ level: string; record: Record<string, unknown> }> = [];
  const sink: LogSink = (level, line) => lines.push({ level, record: JSON.parse(line) as Record<string, unknown> });
  return { lines, sink };
}

describe('redact', () => {
  it('redacts sensitive keys at any depth', () => {
    const out = redact({
      password: 'p',
      nested: { apiKey: 'k', Authorization: 'Bearer x', session_id: 's', email: 'a@b.co', user_ip: 'x', csrfToken: 't' },
      list: [{ secret: 's' }],
      ok: 'visible',
    }) as Record<string, any>;
    expect(out.password).toBe(REDACTED);
    expect(out.nested.apiKey).toBe(REDACTED);
    expect(out.nested.Authorization).toBe(REDACTED);
    expect(out.nested.session_id).toBe(REDACTED);
    expect(out.nested.email).toBe(REDACTED);
    expect(out.nested.user_ip).toBe(REDACTED);
    expect(out.nested.csrfToken).toBe(REDACTED);
    expect(out.list[0].secret).toBe(REDACTED);
    expect(out.ok).toBe('visible');
  });

  it('masks emails and bearer tokens inside free text', () => {
    expect(redact('failed for someone@example.com with Bearer abc.def-123')).toBe('failed for [email] with Bearer ' + REDACTED);
  });

  it('does not over-redact ordinary keys', () => {
    const out = redact({ description: 'd', zip: '1', status: 200, path: '/api/health' }) as Record<string, unknown>;
    expect(out).toEqual({ description: 'd', zip: '1', status: 200, path: '/api/health' });
  });

  it('serialises errors without stacks', () => {
    expect(redact(new TypeError('boom'))).toEqual({ name: 'TypeError', message: 'boom' });
  });

  it('truncates very deep structures', () => {
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 10; i++) deep = { d: deep };
    expect(JSON.stringify(redact(deep))).toContain('[truncated]');
  });
});

describe('createLogger', () => {
  it('omits private workflow fields and absolute links in structured records', () => {
    const { lines, sink } = capture();
    const fields = ['user_ip', 'cv', 'private_cv', 'cvLink', 'document', 'privateNotes', 'requestBody',
      'response_body', 'signedUrl', 'agency_notify_to', 'cf-access-jwt-assertion', 'CF-Connecting-IP', 'requestHeaders'];
    const metadata = Object.fromEntries(fields.map(k => [k, 'synthetic-private']));
    createLogger({ level: 'info', sink }).child({ data: [metadata] }).info('test https://example.invalid/private', {
      status: 200, error: new Error('test https://example.invalid/hidden'),
    });
    expect(lines[0]!.record).toMatchObject({
      msg: 'test [url]', status: 200, error: { message: 'test [url]' },
      data: [Object.fromEntries(fields.map(k => [k, REDACTED]))],
    });
    expect(JSON.stringify(lines)).not.toMatch(/synthetic-private|example\.invalid/);
  });

  it('writes one JSON record per call with level, message, timestamp and base fields', () => {
    const { lines, sink } = capture();
    createLogger({ level: 'info', base: { requestId: 'r1' }, sink }).info('hello', { status: 200 });
    expect(lines).toHaveLength(1);
    expect(lines[0]!.record).toMatchObject({ level: 'info', msg: 'hello', requestId: 'r1', status: 200 });
    expect(typeof lines[0]!.record.ts).toBe('string');
  });

  it('respects the minimum level', () => {
    const { lines, sink } = capture();
    const log = createLogger({ level: 'warn', sink });
    log.debug('d');
    log.info('i');
    log.warn('w');
    log.error('e');
    expect(lines.map((l) => l.level)).toEqual(['warn', 'error']);
  });

  it('child loggers inherit and redact fields', () => {
    const { lines, sink } = capture();
    createLogger({ level: 'debug', sink }).child({ requestId: 'r2', token: 'shh' }).debug('x');
    expect(lines[0]!.record).toMatchObject({ requestId: 'r2', token: REDACTED });
    expect(JSON.stringify(lines)).not.toContain('shh');
  });
});
