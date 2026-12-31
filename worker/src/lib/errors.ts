/**
 * Error model for the JSON API.
 *
 * Every failure leaves the Worker as the legacy-compatible envelope
 *   { "error": { "code": <HTTP status>, "type": "<stable id>", "message": "<safe text>", "fields"?: {...}, "requestId": "..." } }
 * `code` and `message` (and `fields`) match the PHP API, so the existing frontend keeps working.
 * `type` and `requestId` are additive.
 */

export type ErrorType =
  | 'bad_request'
  | 'validation_failed'
  | 'unsupported_media_type'
  | 'payload_too_large'
  | 'not_found'
  | 'method_not_allowed'
  | 'legacy_api_unavailable'
  | 'service_unavailable'
  | 'catalogue_unavailable'
  | 'csrf_failed'
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid_or_expired_token'
  | 'turnstile_failed'
  | 'rate_limited'
  | 'consent_outdated'
  | 'reauthentication_required'
  | 'account_pending_deletion'
  | 'reauth_pending'
  | 'reauth_action_unavailable'
  | 'deletion_already_requested'
  | 'deletion_not_requested'
  | 'export_limited'
  | 'commerce_unavailable'
  | 'legal_unpublished'
  | 'already_owned'
  | 'checkout_conflict'
  | 'delivery_unavailable'
  | 'internal_error';

export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  readonly status: number;
  readonly type: ErrorType;
  readonly fields: FieldErrors | undefined;

  constructor(status: number, type: ErrorType, message: string, fields?: FieldErrors) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.type = type;
    this.fields = fields && Object.keys(fields).length ? fields : undefined;
  }
}

/** Configuration problems: carries key names and reasons, never values. */
export class ConfigError extends Error {
  readonly issues: ReadonlyArray<{ key: string; problem: string }>;

  constructor(issues: ReadonlyArray<{ key: string; problem: string }>) {
    super(`Invalid configuration: ${issues.map((i) => i.key).join(', ')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

export const MESSAGES = {
  validation: 'Please fix the highlighted fields',
  notFound: 'Not found',
  internal: 'Something went wrong. Please try again.',
  unavailable: 'The service is temporarily unavailable. Please try again later.',
  legacy:
    'This part of FiveMDepot is being upgraded and is temporarily unavailable. Please try again later.',
} as const;
