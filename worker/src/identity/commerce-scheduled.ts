/**
 * Scheduled commerce work of the preview Worker. Nothing here registers a Cron Trigger. The parts
 * are independent: one that fails is logged by name and the others still run.
 */
import type { Bindings } from '../lib/config';
import { isRace } from '../lib/commerce-store';
import { remind } from '../lib/commerce-cases';
import { syncPackages } from '../lib/commerce-catalogue';
import { getCommerceConfig } from '../lib/commerce-config';
import { reconcileCheckouts, reconcileOrders } from '../lib/commerce-reconcile';
import { requireReconciledData } from '../lib/commerce-restore';
import { registerAccounts, registerOf, settleRegister, type Register } from '../lib/decision-register';
import type { Logger } from '../lib/logger';
import { createTebexClient } from '../lib/tebex-headless';
import { sendOrderNotices } from './notices';
import type { IdentityRuntime } from './runtime';

const SYNC_EVERY_MS = 60 * 60 * 1000;
const PAGE = 10;

export async function runCommerceScheduled(env: Bindings, rt: IdentityRuntime, log: Logger): Promise<void> {
  const commerce = getCommerceConfig(env);
  if (!commerce) return;
  const { db } = rt;
  const part = async (name: string, run: () => Promise<object | number>) => {
    try {
      log.info('commerce.scheduled', { part: name, result: JSON.stringify(await run()) });
    } catch (error) {
      log.warn('commerce.scheduled_failed', { part: name, reason: isRace(error) ? 'overtaken' : 'error' });
    }
  };
  let register: Register;
  try {
    register = registerOf(env, commerce);
    await requireReconciledData(db, commerce.dataEpoch);
  } catch {
    log.warn('commerce.scheduled_failed', { part: 'all', reason: 'data_not_reconciled' });
    return;
  }
  const now = rt.clock();
  await part('register', () => settleRegister(db, register, new Date()));
  await part('accounts', () => registerAccounts(db, register));
  await part('reminders', () => remind(db, now));
  // The mock knows no store: copying or comparing with it would undo real data.
  if (!commerce.useMock) {
    const tebex = createTebexClient(commerce);
    const copied = await db.prepare(`SELECT checked_at FROM commerce_checks WHERE kind = 'packages' AND ref = 'all'`).first<string>('checked_at');
    if (!copied || copied < new Date(now.getTime() - SYNC_EVERY_MS).toISOString()) await part('packages', () => syncPackages(db, tebex, now));
    if (commerce.projectId) await part('orders', () => reconcileOrders(db, tebex, now, PAGE));
    await part('checkouts', () => reconcileCheckouts(db, tebex, now, PAGE));
  }
  await part('notices', () => sendOrderNotices(rt, log, PAGE, register));
}
