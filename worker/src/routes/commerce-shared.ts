/** Checks shared by the customer and staff commerce routes. */
import type { Context } from 'hono';
import type { z } from 'zod';
import type { AppEnv } from '../app';
import type { CommerceSessionContext, CommerceSessionResolver } from '../lib/commerce-auth';
import { getCommerceConfig } from '../lib/commerce-config';
import { requireReconciledData } from '../lib/commerce-restore';
import { registerOf } from '../lib/decision-register';
import { ApiError, MESSAGES } from '../lib/errors';

const MAX_BODY_CHARS = 16 * 1024;

export const invalid = (fields?: Record<string, string>) => new ApiError(422, 'validation_failed', MESSAGES.validation, fields);
export const notFound = () => new ApiError(404, 'not_found', MESSAGES.notFound);

/** JSON body of a commerce write, checked by `schema`. */
export async function readBody<S extends z.ZodType>(
  c: Context<AppEnv>, schema: S, fields?: (error: z.ZodError) => Record<string, string>,
): Promise<z.output<S>> {
  const tooLarge = () => new ApiError(413, 'payload_too_large', 'The request is too large');
  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY_CHARS) throw tooLarge();
  const text = await c.req.text();
  if (text.length > MAX_BODY_CHARS) throw tooLarge();
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* refused by the schema */ }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw invalid(fields?.(parsed.error));
  return parsed.data;
}

/** Commerce is switched on and this database is the reconciled one. */
export async function openCommerce(c: Context<AppEnv>) {
  const commerce = getCommerceConfig(c.env);
  if (!commerce) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
  c.header('Cache-Control', 'no-store');
  const db = c.env.DB;
  if (!db) throw new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
  const register = registerOf(c.env, commerce);
  await requireReconciledData(db, commerce.dataEpoch);
  return { commerce, db, register };
}

export async function requireWrite(c: Context<AppEnv>, session: CommerceSessionContext): Promise<void> {
  if (!session.verifyWrite || !(await session.verifyWrite(c.req.raw))) {
    throw new ApiError(419, 'csrf_failed', 'Your session security check failed. Refresh the page and try again.');
  }
}

/** Commerce switched on, signed in, data reconciled. */
export const signedIn = (resolve: CommerceSessionResolver) => async (c: Context<AppEnv>) => {
  if (!getCommerceConfig(c.env)) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
  c.header('Cache-Control', 'no-store');
  const session = await resolve(c);
  if (!session) throw new ApiError(401, 'unauthenticated', 'Authentication required');
  return { ...await openCommerce(c), session };
};
