/**
 * Offline command plan shared by isolated SQLite, D1 tests and scripts/owner-provision.mjs. No HTTP adapter.
 * Operator plans are for development only. firstOwner() is the one way to use this code on the hosted
 * preview, and it can only invite and confirm the first owner.
 */
export type OperatorInput = {
  environment: 'development';
  action: 'invite' | 'bootstrap' | 'prepare-transfer' | 'transfer';
  target: string;
  from?: string;
  approval?: string;
};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
type Statements = [string, string[]][];

function offlineAudit(operation: string, at: string, action: string, target: string, result: 'success' | 'denied',
  from?: string, approval?: string): Statements[number] {
  return [
    `INSERT INTO activity_log(id,user_id,actor_type,action,entity_type,entity_id,details,ip_hash,created_at)
     VALUES(?,'offline','system',?,'user',?,?,NULL,?)`,
    [operation, action, target, JSON.stringify({ result, operation, from, approval }), at],
  ];
}

// Both adapters commit the refusal pair together after rollback. No network
// address or user session exists offline. Never include exception text or input bodies.
function refusal(operation: string, at: string, action: string, target: string): Statements {
  return [
    offlineAudit(operation, at, action, target, 'denied'),
    [`INSERT INTO security_events(id,event,outcome,operation_id,created_at)
      VALUES(?,'staff.denied','blocked',?,?)`, [crypto.randomUUID(), operation, at]],
    [`INSERT INTO staff_assert SELECT 0 WHERE NOT EXISTS(
      SELECT 1 FROM activity_log a JOIN security_events e ON e.operation_id=a.id
      WHERE a.id=? AND e.event='staff.denied' AND e.outcome='blocked')`, [operation]],
  ];
}

export function operatorPlan(input: OperatorInput, now: Date) {
  const { environment, action, target, from, approval } = input;
  const transfer = action === 'transfer';
  const preparing = action === 'prepare-transfer';
  if (environment !== 'development' || !['invite', 'bootstrap', 'prepare-transfer', 'transfer'].includes(action) || !uuid.test(target)
    || (transfer || preparing ? !from || !uuid.test(from) || target === from || !approval || !uuid.test(approval) : from || approval))
    throw new Error('Invalid offline command');
  const operation = crypto.randomUUID();
  const at = now.toISOString();
  const list: [string, string[]][] = [];
  function add(sql: string, ...values: string[]) { list.push([sql, values]); }
  // Refuse to operate on copies predating the database authority guards.
  add('SELECT approval FROM staff_transfer_preparations LIMIT 0');
  list.push(offlineAudit(operation, at, action, target, 'success', from, approval));
  add(`INSERT INTO staff_context(singleton,operation,action,actor,target,at_time) VALUES(1,?,?,'offline',?,?)`, operation, action, target, at);
  add('INSERT INTO staff_assert SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM staff_verified WHERE id=?)', target);
  if (preparing) {
    add(`INSERT INTO staff_transfer_preparations(approval,operation,source_grant,source_version)
      SELECT ?,?,operation,security_version FROM staff_loss_sources WHERE user_id=?`, approval!, operation, from!);
    add("INSERT INTO staff_members(user_id,state,generation,transfer_approval) VALUES(?,'invited',?,?)", target, operation, approval!);
  } else if (action === 'invite') {
    add(`INSERT INTO staff_assert SELECT 0 WHERE EXISTS(SELECT 1 FROM staff_bootstrap)
      OR EXISTS(SELECT 1 FROM staff_roles) OR EXISTS(SELECT 1 FROM staff_members)`);
    add("INSERT INTO staff_members(user_id,state,generation) VALUES(?,'invited',?)", target, operation);
  } else {
    add('INSERT INTO staff_assert SELECT 0 WHERE (SELECT count(*) FROM staff_codes WHERE user_id=?)<>10', target);
    if (transfer) {
      add('INSERT INTO staff_assert SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM staff_loss_sources WHERE user_id=?)', from!);
      add('INSERT INTO staff_transfers VALUES(?,?)', approval!, operation);
    } else {
      add('INSERT INTO staff_bootstrap VALUES(1,?)', operation);
    }
    add("INSERT INTO staff_roles VALUES(?,'owner',?)", target, operation);
    if (transfer) {
      add('DELETE FROM staff_roles WHERE user_id=?', from!);
      add('DELETE FROM staff_members WHERE user_id=?', from!);
    }
  }
  for (const id of transfer ? [target, from!] : [target]) {
    add('UPDATE users SET security_version=security_version+1,updated_at=? WHERE id=?', at, id);
    add('INSERT INTO staff_alerts VALUES(?,?)', operation, id);
  }
  add('INSERT OR IGNORE INTO staff_alerts SELECT ?,user_id FROM staff_roles', operation);
  add('DELETE FROM staff_context');
  return { list, denial: refusal(operation, at, action, target) };
}

// Never open another environment. Malformed development attempts are recorded
// without storing any unvalidated argument, including the supposed target.
export function offlineAttempt(input: OperatorInput, now: Date, extraArguments = false) {
  if (input.environment !== 'development') throw new Error('Invalid offline environment');
  try {
    if (extraArguments) throw new Error('Unexpected arguments');
    return operatorPlan(input, now);
  } catch {
    return { list: null, denial: refusal(crypto.randomUUID(), now.toISOString(), 'invalid-command', 'unknown') };
  }
}

/** The first owner of a hosted database. The database refuses it once any staff member, role or bootstrap exists. */
export function firstOwner(db: D1Database, action: 'invite' | 'bootstrap', target: string, now: Date) {
  if (action !== 'invite' && action !== 'bootstrap') throw new Error('Only the first owner can be provisioned');
  return staffOperator(db, { environment: 'development', action, target }, now);
}

export async function staffOperator(db: D1Database, input: OperatorInput, now: Date) {
  const { list, denial } = offlineAttempt(input, now);
  const batch = (statements: Statements) => db.batch(statements.map(([sql, values]) => db.prepare(sql).bind(...values)));
  if (list) {
    try {
      await batch(list);
      return true;
    } catch {
      // D1 rolled back the attempted mutation. Only report refusal after both records persist.
    }
  }
  try {
    await batch(denial);
  } catch {
    throw new Error('Offline audit unavailable');
  }
  return false;
}
