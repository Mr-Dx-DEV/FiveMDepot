/** Synthetic texts for tests. They contain no legal wording and are in no deployable file. */
import { publishConsentDocumentStatement } from '../../../src/lib/consent-store';
import { LEGAL_DOCUMENTS, legalTextStatement, type LegalDocument } from '../../../src/lib/legal-store';
import { sha256Hex } from '../../../src/lib/identity-crypto';

export const sampleText = (document: LegalDocument, version: string) =>
  `Synthetic ${document} text ${version}. It holds no legal wording.\n\n# Sample heading\n\n- Sample item\n- Another sample item\n\nWrite to ${document}@example.invalid.`;

/** A version with its text, the way the owner's tool publishes it. */
export async function publishLegal(db: D1Database, document: LegalDocument, version: string, effectiveAt: Date, createdAt = effectiveAt, over: { body?: string; synthetic?: boolean } = {}) {
  const body = over.body ?? sampleText(document, version);
  // Upgrade tests stop before 0031, where a version stands without its text.
  const texts = await db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'legal_texts'").first();
  await db.batch([
    ...(document === 'terms' || document === 'privacy'
      ? [publishConsentDocumentStatement(db, { document, version, contentSha256: await sha256Hex(body), effectiveAt }, createdAt)] : []),
    ...(!texts ? [] : [await legalTextStatement(db, { document, version, body, approval: 'Synthetic test approval', synthetic: over.synthetic ?? false, effectiveAt }, createdAt)]),
  ]);
}

export async function publishAllLegal(db: D1Database, version: string, effectiveAt: Date, over: { synthetic?: boolean } = {}) {
  for (const document of LEGAL_DOCUMENTS) await publishLegal(db, document, version, effectiveAt, effectiveAt, over);
}

/**
 * Upgrade tests run today's routes on a schema from before 0031. There the sample texts are answered from
 * the recorded versions. With the table present every read goes to the database unchanged.
 */
export function withOldTexts(db: D1Database): D1Database {
  const answer = (at: string) => ({
    async all() {
      if (await db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'legal_texts'").first()) return null;
      const { results } = await db.prepare(`SELECT document, version, content_sha256 AS sha256, effective_at AS effectiveAt FROM consent_documents d
        WHERE effective_at = (SELECT max(x.effective_at) FROM consent_documents x WHERE x.document = d.document AND x.effective_at <= ?)`)
        .bind(at).all<{ document: LegalDocument; version: string }>();
      return { results: results.map((r) => ({ ...r, body: sampleText(r.document, r.version), synthetic: 0 })) };
    },
  });
  const prepare = (sql: string) => sql.includes('FROM legal_texts t')
    ? { bind: (at: string) => ({ all: async () => await answer(at).all() ?? db.prepare(sql).bind(at).all() }) }
    : db.prepare(sql);
  return { prepare, batch: db.batch.bind(db), exec: db.exec.bind(db), withSession: db.withSession.bind(db) } as unknown as D1Database;
}
