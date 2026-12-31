/**
 * Owner's tool for the preview database, run by hand on the owner's own computer. It invites and
 * confirms the first staff owner and publishes approved Terms, Privacy, Refund and contact texts.
 *
 *   node scripts/owner-provision.mjs invite <user ID>
 *   node scripts/owner-provision.mjs bootstrap <user ID>
 *   node scripts/owner-provision.mjs publish terms|privacy|refunds|contact <version> <file> <effective, ISO UTC> <approval reference>
 *
 * Without --apply it only prints what it would do and opens nothing. With --apply it asks for the
 * user ID (or the version) again and needs a real terminal, so no script or agent can answer.
 * The database is fixed below. Every change and its audit row are one transaction, and the database
 * itself allows one first owner ever. No part of this is in a deployed Worker.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { TextDecoder } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, URL } from 'node:url';

const { firstOwner } = await import(new URL('../worker/src/lib/staff-operator.ts', import.meta.url).href);

/** The only database this tool can open. Never the production database (fivemdepot-db). */
export const TARGET = { environment: 'preview', name: 'fivemdepot-dev', id: '142c2bc5-b4ed-4b07-b231-cfccac50188b' };

const USER_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const VERSION = /^[-A-Za-z0-9._]{1,40}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/**
 * @typedef {{ kind: 'staff', action: 'invite' | 'bootstrap', userId: string, confirm: string }
 *   | { kind: 'publish', document: 'terms' | 'privacy' | 'refunds' | 'contact', version: string, body: string, sha256: string, effectiveAt: string, approval: string, confirm: string }} Command
 */

/**
 * @param {string[]} args
 * @param {(path: string) => Uint8Array} read
 * @returns {Command}
 */
export function parseCommand(args, read = (path) => readFileSync(resolve(path))) {
  const [action, ...rest] = args;
  if ((action === 'invite' || action === 'bootstrap') && rest.length === 1 && USER_ID.test(rest[0] ?? '')) {
    return { kind: 'staff', action, userId: /** @type {string} */ (rest[0]), confirm: /** @type {string} */ (rest[0]) };
  }
  const [document, version = '', file = '', effective = '', approval = ''] = rest;
  const time = INSTANT.test(effective) ? new Date(effective) : null;
  if (action === 'publish' && rest.length === 5 && (document === 'terms' || document === 'privacy' || document === 'refunds' || document === 'contact') && VERSION.test(version)
    && time && !Number.isNaN(time.getTime()) && approval.trim().length >= 5 && approval.length <= 200) {
    // Exactly the text that people read: the site shows it, and this is its fingerprint.
    const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(read(file));
    if (body.length < (document === 'contact' ? 40 : 200)) throw new Error('This file is too short to be an approved text');
    if (body.length > 200_000 || body.includes('\0')) throw new Error('This file is not a plain text of at most 200000 characters');
    if (/synthetic|placeholder|lorem ipsum|\bTODO\b/i.test(body)) throw new Error('This file is a sample, not an approved text');
    const sha256 = createHash('sha256').update(body).digest('hex');
    return { kind: 'publish', document, version, body, sha256, effectiveAt: time.toISOString(), approval: approval.trim(), confirm: version };
  }
  throw new Error('Unknown command. The first lines of this file list the accepted ones.');
}

/** @param {Command} command */
export function describe(command) {
  const where = `Database: ${TARGET.name} (${TARGET.id}), environment ${TARGET.environment}`;
  return command.kind === 'staff'
    ? [`Action:   ${command.action} the first staff owner`, where, `User ID:  ${command.userId}`]
    : [`Action:   publish ${command.document} version ${command.version}`, where, `Content:  SHA-256 ${command.sha256}`,
      `In force: ${command.effectiveAt}`, `Approval: ${command.approval}`];
}

/**
 * Commits one command. False: refused, nothing changed except the audit of the refusal.
 * @param {import('@cloudflare/workers-types').D1Database} db
 * @param {Command} command
 * @param {Date} now
 * @returns {Promise<boolean>}
 */
export async function apply(db, command, now) {
  if (command.kind === 'staff') {
    return firstOwner(db, command.action, command.userId, now);
  }
  const { document, version, body, sha256, effectiveAt, approval } = command;
  const at = now.toISOString();
  /** @param {'success' | 'denied'} result */
  const audit = (result) => db.prepare(
    `INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at)
     VALUES (?, 'offline', 'system', 'legal.publish', 'legal_text', ?, ?, ?)`,
  ).bind(globalThis.crypto.randomUUID(), `${document}:${version}`, JSON.stringify({ result, sha256, effectiveAt, approval }), at);
  try {
    // A version takes effect now or later, never in the past: nobody agreed to it before.
    if (Date.parse(effectiveAt) < now.getTime() - 60_000) throw new Error('past');
    await db.batch([
      audit('success'),
      ...(document === 'terms' || document === 'privacy'
        ? [db.prepare('INSERT INTO consent_documents (document, version, content_sha256, effective_at, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(document, version, sha256, effectiveAt, at)] : []),
      db.prepare('INSERT INTO legal_texts (document, version, body, content_sha256, approval, effective_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(document, version, body, sha256, approval, effectiveAt, at),
    ]);
    return true;
  } catch {
    await audit('denied').run();
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--apply');
  const command = parseCommand(args.filter((a) => a !== '--apply'));
  console.log(describe(command).join('\n'));
  if (!write) {
    console.log('\nDry run: nothing was opened or changed. Add --apply to run it.');
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('--apply needs a person at a terminal');
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const typed = await prompt.question(`\nType the ${command.kind === 'staff' ? 'user ID' : 'version'} again to run this: `);
  prompt.close();
  if (typed.trim() !== command.confirm) throw new Error('The text does not match. Nothing was changed');

  // Its own configuration with this one binding, so wrangler.jsonc cannot point it anywhere else.
  // https://developers.cloudflare.com/workers/local-development/#remote-bindings
  const folder = mkdtempSync(join(tmpdir(), 'owner-provision-'));
  const configPath = join(folder, 'wrangler.json');
  writeFileSync(configPath, JSON.stringify({
    name: 'owner-provision', compatibility_date: '2026-12-08',
    d1_databases: [{ binding: 'DB', database_name: TARGET.name, database_id: TARGET.id, remote: true }],
  }));
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy({ configPath, persist: false, envFiles: [] });
  try {
    const done = await apply(/** @type {any} */ (proxy.env).DB, command, new Date());
    console.log(done ? 'Done. The change and its audit row are saved.' : 'Refused. Nothing was changed, and the refusal is in the audit.');
    if (!done) process.exitCode = 1;
  } finally {
    await proxy.dispose();
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Failed');
    process.exitCode = 2;
  }
}
