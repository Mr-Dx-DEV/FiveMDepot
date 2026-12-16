import { z } from 'zod';

// OD-15 / R8 Turnstile abstraction (Phase 4D, local). Only a deterministic mock transport exists:
// no site key, secret, widget or network call. A future Siteverify transport needs owner approval
// (threat model §6). Every outcome other than an exact, fresh, matching success fails closed.

export const TURNSTILE_MAX_AGE_MS = 300_000;
const VERIFY_TIMEOUT_MS = 5_000;
export const TURNSTILE_ACTION = /^[A-Za-z0-9_-]{1,32}$/;

export interface TurnstileRequest {
  token: string;
  /** Passed to Siteverify only; never stored or logged. */
  remoteIp: string | null;
  idempotencyKey: string;
}

/** Siteverify response shape (subset). */
const verdict = z.object({
  success: z.boolean(),
  hostname: z.string().max(253).optional(),
  action: z.string().max(32).optional(),
  challenge_ts: z.string().max(40).optional(),
  'error-codes': z.array(z.string().max(64)).max(16).optional(),
});
export type TurnstileVerdict = z.input<typeof verdict>;

export interface TurnstileVerifier {
  /** Type-level guard. Only 'mock' passes the local resolveRuntime gate; 'siteverify' needs hosted config. */
  readonly transport: 'mock' | 'siteverify';
  verify(request: TurnstileRequest): Promise<unknown>;
}

export interface TurnstileExpectation {
  hostname: string;
  action: string;
  now: Date;
}

/** Pure evaluation of a Siteverify-shaped answer. */
export function evaluateTurnstile(answer: unknown, expected: TurnstileExpectation): 'pass' | 'fail' {
  const parsed = verdict.safeParse(answer);
  if (!parsed.success) return 'fail';
  const v = parsed.data;
  if (v.success !== true || (v['error-codes']?.length ?? 0) > 0) return 'fail';
  if (v.hostname !== expected.hostname || v.action !== expected.action) return 'fail';
  if (!v.challenge_ts || !z.iso.datetime().safeParse(v.challenge_ts).success) return 'fail';
  const issued = Date.parse(v.challenge_ts);
  const age = expected.now.getTime() - issued;
  return age >= 0 && age < TURNSTILE_MAX_AGE_MS ? 'pass' : 'fail';
}

/** Calls the transport with a timeout. Errors, timeouts and malformed answers fail closed. */
export async function verifyTurnstile(verifier: TurnstileVerifier, request: TurnstileRequest, expected: TurnstileExpectation): Promise<'pass' | 'fail'> {
  if (!TURNSTILE_ACTION.test(expected.action) || request.token.length < 1 || request.token.length > 2048) return 'fail';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await Promise.race([
      verifier.verify(request),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), VERIFY_TIMEOUT_MS);
      }),
    ]);
    return evaluateTurnstile(answer, expected);
  } catch {
    return 'fail';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Deterministic local transport for tests. The resolver decides each answer; no network. */
export function createMockTurnstile(resolve: (request: TurnstileRequest) => unknown | Promise<unknown>): TurnstileVerifier {
  return { transport: 'mock', verify: async (request) => resolve(request) };
}

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Real Siteverify transport (Phase 14, default off, never constructed without hosted config). Any
 * non-200, redirect, oversized, non-JSON or thrown outcome throws, which verifyTurnstile turns
 * into 'fail'. The secret and token never appear in an error. The Siteverify answer is still
 * evaluated for hostname, action and freshness by evaluateTurnstile.
 */
export function createSiteverifyTurnstile(options: { secret: string; fetchImpl: typeof fetch }): TurnstileVerifier {
  if (options.secret.length < 32) throw new Error('invalid turnstile secret');
  return {
    transport: 'siteverify',
    async verify(request) {
      const form = new URLSearchParams({ secret: options.secret, response: request.token, idempotency_key: request.idempotencyKey });
      if (request.remoteIp) form.set('remoteip', request.remoteIp);
      const { fetchImpl } = options; // workerd refuses global fetch called as a method
      const response = await fetchImpl(SITEVERIFY, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
        headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form,
      });
      const text = await response.text();
      if (response.status !== 200 || text.length > 4096 || !/^application\/json\b/i.test(response.headers.get('content-type') ?? '')) {
        throw new Error('siteverify unavailable');
      }
      return JSON.parse(text) as unknown;
    },
  };
}
