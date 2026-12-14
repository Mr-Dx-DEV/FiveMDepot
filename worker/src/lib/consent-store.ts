import { iso } from '../domain/identity-policy';
import type { Operation } from './atomic-guard';

// OD-13 technical consent (Phase 4D, local). Immutable document versions and append-only records.
// Records are written only as effects of the guarded activation of the verified account
// (migration 0006 triggers bind them to that unsealed operation and to the current version).
// No legal wording lives here: versions are opaque labels plus a content digest.

export type ConsentDocument = 'terms' | 'privacy';
export const CONSENT_VERSION = /^[-A-Za-z0-9._]{1,40}$/;

export interface CurrentConsent {
  terms: string | null;
  privacy: string | null;
}

/** Versions in force at `now` (latest effective version per document). */
export async function currentConsentVersions(db: D1Database, now: Date): Promise<CurrentConsent> {
  const at = iso(now);
  const { results } = await db
    .prepare(
      `SELECT d.document AS document, d.version AS version FROM consent_documents d
       WHERE d.effective_at = (SELECT max(x.effective_at) FROM consent_documents x
         WHERE x.document = d.document AND x.effective_at <= ?)`,
    )
    .bind(at)
    .all<{ document: ConsentDocument; version: string }>();
  const current: CurrentConsent = { terms: null, privacy: null };
  for (const row of results) current[row.document] = row.version;
  return current;
}

/** Terms acceptance and a separate Privacy acknowledgement, bound to the activation operation. */
export function consentRecordStatements(
  db: D1Database,
  activation: Operation,
  input: { userId: string; termsVersion: string; privacyVersion: string },
  now: Date,
): D1PreparedStatement[] {
  if (activation.kind !== 'user.transition' || activation.actorUserId !== input.userId) throw new Error('consent needs the owner activation');
  const at = iso(now);
  const insert = (document: ConsentDocument, version: string, action: 'accepted' | 'acknowledged') =>
    db
      .prepare(
        `INSERT INTO consent_records (id, user_id, document, version, action, method, operation_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'signup', ?, ?)`,
      )
      .bind(crypto.randomUUID(), input.userId, document, version, action, activation.id, at);
  return [insert('terms', input.termsVersion, 'accepted'), insert('privacy', input.privacyVersion, 'acknowledged')];
}

/** Publishes a version (local fixtures and future reviewed operator tooling only). */
export function publishConsentDocumentStatement(
  db: D1Database,
  input: { document: ConsentDocument; version: string; contentSha256: string; effectiveAt: Date },
  now: Date,
) {
  if (!CONSENT_VERSION.test(input.version)) throw new Error('invalid consent version');
  return db
    .prepare('INSERT INTO consent_documents (document, version, content_sha256, effective_at, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(input.document, input.version, input.contentSha256, iso(input.effectiveAt), iso(now));
}
