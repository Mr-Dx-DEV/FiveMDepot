import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ErrorType, FieldErrors } from './errors';

/** Success envelope (same shape as the PHP API): { data, meta? }. */
export interface SuccessBody<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ErrorBody {
  error: {
    code: number;
    type: ErrorType;
    message: string;
    fields?: FieldErrors;
    requestId?: string;
  };
}

export function ok<T>(c: Context, data: T, meta?: Record<string, unknown>, status: ContentfulStatusCode = 200) {
  const body: SuccessBody<T> = meta ? { data, meta } : { data };
  return c.json(body, status);
}

export function errorBody(
  status: number,
  type: ErrorType,
  message: string,
  fields: FieldErrors | undefined,
  requestId: string | undefined,
): ErrorBody {
  return {
    error: {
      code: status,
      type,
      message,
      ...(fields ? { fields } : {}),
      ...(requestId ? { requestId } : {}),
    },
  };
}
