/**
 * The published Terms, Privacy Policy, Refund Policy and contact page (migration 0031). No wording lives
 * in this code. A text counts only when it is in force and still has its recorded fingerprint. A sample
 * for local tests counts in development only, so registration and checkout stay closed everywhere else.
 */
export const LEGAL_PAGES = {
  terms: 'Terms of Service', privacy: 'Privacy Policy', refunds: 'Refund Policy', contact: 'Contact us',
} as const;
export type LegalDocument = keyof typeof LEGAL_PAGES;
export const LEGAL_DOCUMENTS = Object.keys(LEGAL_PAGES) as LegalDocument[];

// On its own, because the production bundle serves these pages and holds no identity code.
const sha256Hex = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');

export interface LegalText { document: LegalDocument; version: string; body: string; effectiveAt: string; synthetic: boolean }
export type LegalTexts = Partial<Record<LegalDocument, LegalText>>;

/** The texts in force at `now`. For Terms and Privacy that is the version accounts agree to, or none. */
export async function currentLegalTexts(db: D1Database, now: Date, environment: string): Promise<LegalTexts> {
  const at = now.toISOString();
  const { results } = await db.prepare(
    `SELECT t.document, t.version, t.body, t.content_sha256 AS sha256, t.synthetic, t.effective_at AS effectiveAt FROM legal_texts t
     WHERE t.effective_at = (SELECT max(x.effective_at) FROM legal_texts x WHERE x.document = t.document AND x.effective_at <= ?1)
       AND (t.document NOT IN ('terms', 'privacy') OR t.effective_at = (SELECT max(d.effective_at) FROM consent_documents d
         WHERE d.document = t.document AND d.effective_at <= ?1)
         AND EXISTS (SELECT 1 FROM consent_documents d WHERE d.document = t.document AND d.effective_at = t.effective_at
           AND d.version = t.version AND d.content_sha256 = t.content_sha256))`,
  ).bind(at).all<{ document: LegalDocument; version: string; body: string; sha256: string; synthetic: number; effectiveAt: string }>();
  const texts: LegalTexts = {};
  for (const { sha256, synthetic, ...row } of results) {
    if ((synthetic && environment !== 'development') || await sha256Hex(row.body) !== sha256) continue;
    texts[row.document] = { ...row, synthetic: synthetic === 1 };
  }
  return texts;
}

/** Whether a customer can read everything a purchase refers to. */
export async function legalComplete(db: D1Database, now: Date, environment: string): Promise<boolean> {
  const texts = await currentLegalTexts(db, now, environment);
  return LEGAL_DOCUMENTS.every((document) => texts[document]);
}

/** Publishes a text. The owner's tool does the same with the approved file. */
export async function legalTextStatement(
  db: D1Database, input: { document: LegalDocument; version: string; body: string; approval: string; synthetic: boolean; effectiveAt: Date }, now: Date,
): Promise<D1PreparedStatement> {
  return db.prepare(`INSERT INTO legal_texts (document, version, body, content_sha256, approval, synthetic, effective_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(input.document, input.version, input.body, await sha256Hex(input.body), input.approval, input.synthetic ? 1 : 0, input.effectiveAt.toISOString(), now.toISOString());
}
