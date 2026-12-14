import { validator } from 'hono/validator';
import type { z } from 'zod';
import { ApiError, MESSAGES, type FieldErrors } from './errors';

/**
 * Request validation with Zod, returning the standard 422 envelope:
 *   { error: { code: 422, type: "validation_failed", message, fields: { "<path>": "<message>" } } }
 * Use with `c.req.valid('json' | 'query' | 'param')` in handlers.
 */

const JSON_TYPE = /^application\/([\w.-]+\+)?json$/i;

/** First message per field path ("_" for the whole object). */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.map(String).join('.') : '_';
    // Strict-object errors can echo caller-supplied key names, including credentials.
    fields[key] ??= issue.code === 'unrecognized_keys' ? 'Unexpected field' : issue.message;
  }
  return fields;
}

function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(422, 'validation_failed', MESSAGES.validation, fieldErrors(result.error));
  return result.data;
}

/** JSON body. Requires `Content-Type: application/json` (415 otherwise); malformed JSON → 400. */
export function validJson<S extends z.ZodType>(schema: S) {
  return validator('json', (value, c) => {
    const type = (c.req.header('Content-Type') ?? '').split(';')[0]?.trim() ?? '';
    if (!JSON_TYPE.test(type)) throw new ApiError(415, 'unsupported_media_type', 'Send the request body as application/json');
    return parseOrThrow(schema, value);
  });
}

/** Query string (repeated keys arrive as arrays). */
export function validQuery<S extends z.ZodType>(schema: S) {
  return validator('query', (value) => parseOrThrow(schema, value));
}

/** Route parameters. */
export function validParams<S extends z.ZodType>(schema: S) {
  return validator('param', (value) => parseOrThrow(schema, value));
}
