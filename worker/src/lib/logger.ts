import type { LogLevel } from './config';

/**
 * Structured JSON logging for Workers Logs.
 *
 * Rules: one JSON object per line; never log secrets, tokens, cookies, passwords, signed URLs,
 * email addresses, IP addresses or request/response bodies. Sensitive keys are redacted by name
 * and email addresses / bearer tokens are masked inside string values as a safety net.
 */

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY_PARTS = ['password', 'passwd', 'secret', 'token', 'authorization', 'cookie', 'apikey', 'privatekey', 'signature', 'csrf', 'credential'];
// A fallback for structured metadata. Callers must still omit payloads entirely.
const SENSITIVE_KEYS_EXACT = new Set([
  'pass', 'pwd', 'session', 'sessionid', 'email', 'ip', 'ipaddress', 'clientip', 'otp', 'card', 'cardnumber', 'cvc', 'iban',
  'userip', 'cfconnectingip', 'xforwardedfor', 'cfaccessjwtassertion', 'agencyfrom', 'agencynotifyto',
  'cv', 'privatecv', 'cvlink', 'cvurl', 'cvtext', 'cvbytes', 'document', 'attachment', 'signedurl', 'portfolio', 'github',
  'phone', 'fullname', 'contact', 'notes', 'privatenote', 'privatenotes', 'brief', 'introduction', 'reply',
  'body', 'requestbody', 'responsebody', 'payload', 'headers', 'requestheaders', 'responseheaders',
]);

export const REDACTED = '[REDACTED]';
const MAX_DEPTH = 6;
const MAX_STRING = 2000;

function isSensitiveKey(key: string): boolean {
  const k = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEYS_EXACT.has(k) || SENSITIVE_KEY_PARTS.some((part) => k.includes(part));
}

function maskString(s: string): string {
  const masked = s
    .replace(/https?:\/\/[^\s<>"']+/gi, '[url]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 ' + REDACTED);
  return masked.length > MAX_STRING ? masked.slice(0, MAX_STRING) + '…' : masked;
}

/** Deep-copy a value with sensitive keys redacted and strings masked. */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return maskString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return { name: value.name, message: maskString(value.message) };
  if (depth >= MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k) ? REDACTED : redact(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

export type LogSink = (level: LogLevel, line: string) => void;

const consoleSink: LogSink = (level, line) => {
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
};

export function createLogger(options: { level: LogLevel; base?: LogFields; sink?: LogSink }): Logger {
  const min = LEVEL_ORDER[options.level];
  const base = options.base ?? {};
  const sink = options.sink ?? consoleSink;

  const emit = (level: LogLevel, msg: string, fields?: LogFields) => {
    if (LEVEL_ORDER[level] < min) return;
    const record = { ...(redact({ ...base, ...fields }) as LogFields), ts: new Date().toISOString(), level, msg: maskString(msg) };
    sink(level, JSON.stringify(record));
  };

  return {
    debug: (m, f) => emit('debug', m, f),
    info: (m, f) => emit('info', m, f),
    warn: (m, f) => emit('warn', m, f),
    error: (m, f) => emit('error', m, f),
    child: (fields) => createLogger({ level: options.level, base: { ...base, ...fields }, sink }),
  };
}
