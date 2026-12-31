import { assertOne } from './atomic-guard';
import { touchWindow, type PrimaryMethod, type SessionState } from '../domain/identity-policy';
import { isCommerceIntent, mayPerform, type Intent, type StaffAction } from '../domain/staff-policy';
import { hmacHex, randomToken, tokenDigest, type IdentityKeys } from './identity-crypto';
import { newSessionStatement } from './session-store';
import {
  authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration, type RelyingParty, type StaffCredential,
} from './staff-webauthn';

export interface StaffService {
  loopback?: boolean;
  /** Validated hosted relying party (lib/hosted-config.ts). Takes precedence over `loopback`. */
  rp?: RelyingParty;
  db: D1Database;
  keys: IdentityKeys;
  clock: () => Date;
}
/** How long a commerce confirmation can be used. The database allows no more than this. */
const CONFIRMATION_TTL_MS = 5 * 60_000;
type Actor = {
  id: string; uid: string; version: number; kind: 'customer' | 'staff'; state: SessionState;
  method: PrimaryMethod; proof: string; generation: string; phase: string; role: string | null;
  lastSeenAt: string; idleExpiresAt: string; absoluteExpiresAt: string;
};
const live = `FROM sessions s JOIN staff_members m ON m.user_id=s.user_id
 JOIN staff_verified v ON v.id=m.user_id JOIN users u ON u.id=v.id
 LEFT JOIN staff_roles r ON r.user_id=u.id LEFT JOIN staff_bindings b ON b.session_id=s.id
 WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.security_version=u.security_version
 AND s.created_at<=? AND s.idle_expires_at>? AND s.absolute_expires_at>?
 AND ((s.kind='customer' AND s.state='active' AND s.proof_at>?
   AND EXISTS(SELECT 1 FROM auth_tokens t WHERE t.user_id=s.user_id AND t.purpose='login' AND t.consumed_at=s.proof_at
     AND t.binding_hash=? AND t.security_version=s.security_version AND s.primary_method='email_link')
   AND (m.state='invited' OR r.role='owner'))
 OR (s.kind='staff' AND b.binding=? AND (
   (s.state='enrollment' AND m.state='invited' AND r.role IS NULL)
   OR (r.role='owner' AND (s.state='mfa_pending' OR (s.state='recovery' AND m.state='recovering')
     OR (s.state='active' AND s.mfa_verified_at IS NOT NULL AND EXISTS(SELECT 1 FROM staff_owners WHERE user_id=u.id)))))))`;

function requireStaff(value: unknown): asserts value {
  if (!value) throw new Error('staff_denied');
}

export async function staffSession(service: StaffService, token: string, browser: string, ip: string) {
  const { db, keys, clock } = service;
  const digest = await tokenDigest(token);
  const binding = await tokenDigest(browser);
  requireStaff(digest && binding);
  const ipHash = await hmacHex(keys.rateLimit, 'staff-ip/' + ip);
  const at = clock();
  const params = (now: Date) => [digest, now.toISOString(), now.toISOString(), now.toISOString(),
    new Date(now.getTime() - 300000).toISOString(), binding, binding];
  const session = await db.prepare(`SELECT s.id, u.id uid, s.security_version version,s.kind,s.state,
    s.primary_method method,s.proof_at proof,m.generation,m.state phase,r.role,
    s.last_seen_at lastSeenAt,s.idle_expires_at idleExpiresAt,s.absolute_expires_at absoluteExpiresAt ${live}`)
    .bind(...params(at)).first<Actor>();
  requireStaff(session);
  const actor = session;
  const { uid, id, state, version, generation, role, phase } = actor;
  const csrf = await hmacHex(keys.csrf, 'staff/' + digest + '/' + binding);
  const stmt = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);
  const codeHash = (code: string) => hmacHex(keys.authToken, 'staff-code/' + uid + '/' + code);
  const op = crypto.randomUUID();
  // A fresh service instance is created for one request. Only commit() writes,
  // after repeating the complete authority check inside the same transaction.
  const batch: D1PreparedStatement[] = [];
  function check(predicate: string, ...args: unknown[]) {
    batch.push(stmt('INSERT INTO staff_assert SELECT 0 WHERE NOT (' + predicate + ')', ...args));
  }
  function alert(target: string) {
    batch.push(stmt('INSERT OR IGNORE INTO staff_alerts SELECT ?,user_id FROM staff_roles UNION SELECT ?,?', op, op, target));
  }
  function bump(target: string, now: Date) {
    batch.push(stmt('UPDATE users SET security_version=security_version+1,updated_at=? WHERE id=?', now.toISOString(), target), assertOne(db));
    alert(target);
  }
  async function commit(action: string, target = uid, successor: string | null = null, now = clock()) {
    const t = now.toISOString();
    await db.batch([
      stmt(`INSERT INTO staff_assert SELECT 0 WHERE NOT EXISTS(SELECT 1 ${live}
        AND s.id=? AND u.id=? AND m.generation=? AND m.state=? AND r.role IS ?)`, ...params(now), id, uid, generation, phase, role),
      stmt(`INSERT INTO activity_log(id,user_id,actor_type,action,entity_type,entity_id,details,ip_hash,created_at)
        VALUES(?,?,'admin',?,'staff',?,?,?,?)`, op, uid, action, target, JSON.stringify({ operation: op, result: 'success' }), ipHash, t),
      stmt('INSERT INTO staff_context VALUES(1,?,?,?,?,?,?,?,?)', op, action, uid, target, id, successor, binding, t),
      ...batch,
      stmt('DELETE FROM staff_context'), assertOne(db),
    ]);
  }
  async function rotate(next: 'active' | 'mfa_pending' | 'recovery' | 'enrollment', action: string) {
    const now = clock();
    const fresh = await newSessionStatement(db, {
      userId: uid, kind: 'staff', state: next, method: actor.method,
      securityVersion: next === 'recovery' ? version + 1 : version, proofAt: new Date(actor.proof), mfaVerifiedAt: next === 'active' ? now : null
    }, now);
    batch.push(fresh.statement, assertOne(db));
    await commit(action, uid, fresh.sessionId, now);
    return { token: fresh.token, state: next };
  }
  async function credentials() {
    const rows = await stmt('SELECT id,public_key publicKey,counter,synced FROM staff_credentials WHERE user_id=? AND generation=?', uid, generation)
      .all<StaffCredential>();
    return rows.results.map(k => ({ ...k, synced: Boolean(k.synced) }));
  }
  async function codes() {
    const values = Array.from({ length: 10 }, () => randomToken());
    const hashes = await Promise.all(values.map(codeHash));
    batch.push(stmt('DELETE FROM staff_codes WHERE user_id=?', uid),
      stmt('INSERT INTO staff_codes SELECT value,? FROM json_each(?)', uid, JSON.stringify(hashes)));
    check('(SELECT count(*) FROM staff_codes WHERE user_id=?)=10', uid);
    return values;
  }
  async function options(intent: Intent) {
    requireStaff(actor.kind === 'staff' && mayPerform(state, role, intent.action));
    if (intent.action === 'authenticate') requireStaff(phase === 'ready');
    // Match the transaction's staging cleanup even when another ceremony has just expired.
    const ids = intent.action === 'register' ? (await stmt(`SELECT k.id FROM staff_credentials k
      LEFT JOIN staff_staging s ON s.id=k.id WHERE k.user_id=? AND (s.id IS NULL OR s.deadline>?)`,
      uid, clock().toISOString()).all<{ id: string }>()).results.map(k => k.id) : [];
    const registration = intent.action === 'register' ? await registrationOptions(uid, ids, service.rp ?? service.loopback) : undefined;
    const assertion = !registration || state === 'active' ? await authenticationOptions((await credentials()).map(k => k.id), service.rp ?? service.loopback) : undefined;
    const now = clock();
    const nonce = JSON.stringify({ create: registration?.challenge, get: assertion?.challenge });
    batch.push(stmt('DELETE FROM staff_challenges WHERE session_id=?', id),
      stmt('INSERT INTO staff_challenges VALUES(?,?,?,?,?)', id, nonce, JSON.stringify(intent), now.toISOString(), new Date(now.getTime() + 300000).toISOString()));
    await commit('options');
    return { registration, assertion };
  }
  async function finish(intent: Intent, response: unknown, proof: unknown) {
    const { action } = intent;
    requireStaff(actor.kind === 'staff' && mayPerform(state, role, action));
    const encoded = JSON.stringify(intent);
    const nonce = await stmt('SELECT nonce FROM staff_challenges WHERE session_id=? AND intent=?', id, encoded).first<string>('nonce');
    requireStaff(nonce);
    const challenge = JSON.parse(nonce) as { create?: string; get?: string };
    check(`EXISTS(SELECT 1 FROM staff_challenges c,staff_context x WHERE c.session_id=? AND c.nonce=? AND c.intent=?
      AND c.issued<=x.at_time AND c.expires>x.at_time)`, id, nonce, encoded);
    batch.push(stmt('DELETE FROM staff_challenges WHERE session_id=?', id), assertOne(db));
    if (action !== 'register' || state === 'active') {
      requireStaff(challenge.get && phase === 'ready');
      const key = (await credentials()).find(k => k.id === (proof as { id?: unknown })?.id);
      requireStaff(key);
      const verified = await verifyAuthentication(uid, challenge.get, key, proof, service.rp ?? service.loopback);
      requireStaff(verified);
      check('EXISTS(SELECT 1 FROM staff_credentials WHERE user_id=? AND generation=? AND id=? AND counter=? AND public_key=?)',
        uid, generation, key.id, key.counter, key.publicKey);
      batch.push(stmt('UPDATE staff_credentials SET counter=? WHERE id=?', verified.counter, key.id), assertOne(db));
    }
    if (action === 'authenticate') { alert(uid); return rotate('active', action); }
    const now = clock();
    if (action === 'register') {
      requireStaff(challenge.create);
      const key = await verifyRegistration(uid, challenge.create, response, service.rp ?? service.loopback);
      requireStaff(key);
      // Restricted enrollment stages both keys under this session; abandoned ceremonies cannot mix.
      const group = state === 'active' ? generation : id;
      batch.push(stmt('INSERT INTO staff_credentials VALUES(?,?,?,?,?,?)', key.id, uid, group, key.publicKey, key.counter, Number(key.synced)), assertOne(db));
      if (state !== 'active') {
        const n = await stmt('SELECT count(*) n FROM staff_credentials WHERE user_id=? AND generation=?', uid, id).first<number>('n');
        check('(SELECT count(*) FROM staff_credentials WHERE user_id=? AND generation=?)=?', uid, id, Number(n) + 1);
        if (!n) { alert(uid); await commit(action); return { remaining: 1 }; }
        requireStaff(n === 1);
        batch.push(stmt("UPDATE staff_members SET state='ready',generation=?,failures=0,retry_at=NULL WHERE user_id=?", id, uid),
          stmt('DELETE FROM staff_credentials WHERE user_id=? AND generation<>?', uid, id));
      }
    }
    const freshCodes = action === 'codes' || (action === 'register' && state !== 'active') ? await codes() : undefined;
    if (action === 'drop-key') {
      check('EXISTS(SELECT 1 FROM staff_credentials WHERE user_id=? AND generation=? AND id=?)', uid, generation, intent.target);
      batch.push(stmt('DELETE FROM staff_credentials WHERE user_id=? AND id=?', uid, intent.target), assertOne(db));
    }
    if (action === 'drop-key' || action === 'register' || action === 'codes') {
      bump(uid, now);
      await commit(action);
      return { signedOut: true, codes: freshCodes };
    }
    if (isCommerceIntent(intent)) {
      // The proof is spent here and becomes one confirmation. The commerce change uses it up in its
      // own transaction (confirm below), so a change that fails leaves nothing half done.
      const at = now.toISOString();
      const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MS).toISOString();
      batch.push(stmt('INSERT INTO staff_confirmations (operation,session_id,actor,action,target,issued_at,expires_at) VALUES (?,?,?,?,?,?,?)',
        op, id, uid, intent.action, intent.target, at, expiresAt));
      await commit(intent.action, intent.target, null, now);
      return { confirmed: true, expiresAt };
    }
    requireStaff('target' in intent);
    const target = intent.target;
    if (action === 'hold' || action === 'release') {
      const value = Number(action === 'hold');
      check('EXISTS(SELECT 1 FROM deletion_requests WHERE id=? AND hold<>? AND cancelled_at IS NULL AND purged_at IS NULL)', target, value);
      batch.push(stmt('UPDATE deletion_requests SET hold=?,hold_changed_at=? WHERE id=?', value, now.toISOString(), target), assertOne(db));
      batch.push(stmt(`INSERT OR IGNORE INTO staff_alerts SELECT ?,user_id FROM staff_roles
        UNION SELECT ?,user_id FROM deletion_requests WHERE id=?`, op, op, target));
    } else {
      requireStaff(target !== uid);
      check("EXISTS(SELECT 1 FROM users WHERE id=? AND status IN ('active','suspended','banned'))", target);
      if (action === 'invite') {
        check('EXISTS(SELECT 1 FROM staff_verified WHERE id=?)', target);
        batch.push(stmt("INSERT INTO staff_members(user_id,state,generation) VALUES(?,'invited',?)", target, op), assertOne(db));
      } else if (action === 'grant') {
        check('(SELECT count(*) FROM staff_codes WHERE user_id=?)=10', target);
        batch.push(stmt("INSERT INTO staff_roles VALUES(?,'owner',?)", target, op), assertOne(db));
      } else {
        if (action === 'remove') check('EXISTS(SELECT 1 FROM staff_members WHERE user_id=?)', target);
        if (action !== 'restore') {
          batch.push(stmt('DELETE FROM staff_roles WHERE user_id=?', target), stmt('DELETE FROM staff_members WHERE user_id=?', target));
        }
        if (action !== 'remove') {
          const status = { restore: 'active', ban: 'banned', suspend: 'suspended' }[action as 'restore' | 'ban' | 'suspend'];
          check('EXISTS(SELECT 1 FROM users WHERE id=? AND status<>?)', target, status);
          batch.push(stmt('UPDATE users SET status=?,updated_at=? WHERE id=?', status, now.toISOString(), target), assertOne(db));
        }
      }
      bump(target, now);
    }
    await commit(action, target);
    return { ok: true };
  }
  async function recover(code: string) {
    requireStaff(actor.kind === 'staff' && mayPerform(state, role, 'recover'));
    const hash = await codeHash(code);
    const now = clock();
    check('EXISTS(SELECT 1 FROM staff_members WHERE user_id=? AND (retry_at IS NULL OR retry_at<=?))', uid, now.toISOString());
    if (!await stmt('SELECT 1 FROM staff_codes WHERE user_id=? AND digest=?', uid, hash).first()) {
      batch.push(stmt(`UPDATE staff_members SET failures=(failures+1)%5,
        retry_at=CASE WHEN failures>=4 THEN ? ELSE retry_at END WHERE user_id=?`, new Date(now.getTime() + 900000).toISOString(), uid));
      await commit('invalid-code');
      throw new Error('staff_denied');
    }
    // Serialize the last-owner decision with the claim. A sole grant can enter
    // restricted recovery, but multiple grants must retain an eligible owner.
    check(`NOT EXISTS(SELECT 1 FROM staff_roles WHERE user_id<>?)
      OR EXISTS(SELECT 1 FROM staff_owners WHERE user_id<>?)`, uid, uid);
    check('EXISTS(SELECT 1 FROM staff_codes WHERE user_id=? AND digest=?)', uid, hash);
    batch.push(stmt('DELETE FROM staff_codes WHERE user_id=? AND digest=?', uid, hash), assertOne(db),
      stmt("UPDATE staff_members SET state='recovering',failures=0,retry_at=NULL WHERE user_id=?", uid), assertOne(db));
    // Revoke old browser sessions and outstanding mailbox proofs before the recovery rotation.
    bump(uid, now);
    return rotate('recovery', 'recover');
  }
  /**
   * Statements that use up a live confirmation for exactly this action and target. They belong first
   * in the batch of the change they confirm. Null: this session holds no such confirmation.
   */
  async function confirm(action: StaffAction, target: string): Promise<{ operation: string; statements: D1PreparedStatement[] } | null> {
    if (actor.kind !== 'staff' || !mayPerform(state, role, action)) return null;
    const now = clock().toISOString();
    const operation = await stmt(`SELECT operation FROM staff_confirmations WHERE session_id=? AND actor=? AND action=? AND target=?
      AND used_at IS NULL AND issued_at<=? AND expires_at>? ORDER BY issued_at DESC LIMIT 1`, id, uid, action, target, now, now).first<string>('operation');
    if (!operation) return null;
    return { operation, statements: [
      // 0022 refuses this when it was already used or the owner's session, role or account changed.
      stmt('UPDATE staff_confirmations SET used_at=? WHERE operation=?', now, operation),
      stmt(`INSERT INTO commerce_assert (ok) SELECT 0 WHERE NOT EXISTS(
        SELECT 1 FROM staff_confirmations WHERE operation=? AND used_at=?)`, operation, now),
    ] };
  }
  return {
    actor, csrf, options, finish, recover, confirm,
    async factors() {
      requireStaff(actor.kind === 'staff' && mayPerform(state, role, 'drop-key'));
      return (await credentials()).map(({ id, synced }) => ({ id, synced }));
    },
    async start() {
      requireStaff(actor.kind === 'customer');
      return rotate(phase === 'invited' ? 'enrollment' : 'mfa_pending', 'start');
    },
    async logout() {
      requireStaff(actor.kind === 'staff');
      batch.push(stmt("UPDATE sessions SET revoked_at=?,revoke_reason='logout' WHERE id=?", at.toISOString(), id),
        stmt('DELETE FROM staff_credentials WHERE user_id=? AND generation=? AND generation<>?', uid, id, generation));
      await commit('logout');
    },
    async refresh() {
      if (actor.kind !== 'staff') return;
      const w = touchWindow(actor, at);
      if (w) {
        batch.push(stmt('UPDATE sessions SET last_seen_at=?,idle_expires_at=? WHERE id=? AND last_seen_at=?', w.lastSeenAt, w.idleExpiresAt, id, actor.lastSeenAt), assertOne(db));
        await commit('refresh');
        actor.idleExpiresAt = w.idleExpiresAt;
      }
    },
  };
}
