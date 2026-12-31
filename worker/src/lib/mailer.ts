import { normalizeEmail } from '../domain/email-address';

// Local email capture (Phase 4D, extended in 4F). No provider, no network and no delivery:
// messages stay in a bounded in-memory outbox for tests. Only synthetic example.invalid
// recipients are accepted, so real customer addresses can never be captured. A proof secret rides
// only in the URL fragment of a first-party /auth/ landing page (never a query string, so never
// sent to a server or referrer). Notices carry no link at all.

export type ProofTemplate = 'signup-verify' | 'magic-link' | 'reauth-confirm';
export type NoticeTemplate = 'new-sign-in' | 'deletion-scheduled' | 'deletion-cancelled' | OrderTemplate;
export const ORDER_NOTICES = ['order-confirmation', 'order-review', 'order-disputed', 'order-restored', 'order-refunded', 'order-charged-back', 'order-case'] as const;
export type OrderTemplate = (typeof ORDER_NOTICES)[number];
export type MailTemplate = ProofTemplate | NoticeTemplate;

export interface MailMessage {
  to: string;
  template: MailTemplate;
  /** Proof templates only. */
  link?: string;
  /** Notice templates only: what happened and when. Never an IP, device, country or link. `order` is the order ID. */
  notice?: { at: string; method?: 'google' | 'discord' | 'email_link'; purgeAfter?: string; order?: string };
  /** One message per logical send (the proof or notice id). A repeat is refused, never sent twice. */
  idempotencyKey: string;
}

/** Plain text: no images, tracking, remote assets or greeting. */
export function renderMail(m: MailMessage): { subject: string; text: string } {
  const ignore = 'If this was not you, you can ignore this email.';
  switch (m.template) {
    case 'signup-verify':
      return { subject: 'Confirm your email', text: `Open this link within 30 minutes, in the same browser:\n${m.link}\n${ignore}` };
    case 'magic-link':
      return { subject: 'Your sign-in link', text: `This single-use link works for 15 minutes, in the same browser:\n${m.link}\n${ignore}` };
    case 'reauth-confirm':
      return { subject: 'Confirm it is you', text: `Confirm this account action within 15 minutes, in the same signed-in browser:\n${m.link}\n${ignore}` };
    case 'new-sign-in':
      return { subject: 'New sign-in to your account', text: `A new sign-in happened at ${m.notice?.at} using ${m.notice?.method ?? 'your account'}.` };
    case 'deletion-scheduled':
      return { subject: 'Account deletion scheduled', text: `Deletion was requested at ${m.notice?.at}. Data may be removed after ${m.notice?.purgeAfter ?? 'the grace period'}. Sign in to cancel.` };
    case 'deletion-cancelled':
      return { subject: 'Account deletion cancelled', text: `The deletion request was cancelled at ${m.notice?.at}.` };
    case 'order-confirmation':
      return { subject: 'Your order is confirmed', text: `We confirmed your order ${m.notice?.order} at ${m.notice?.at}. Check your account library for current access. The receipt comes from Tebex, who processed the payment.` };
    case 'order-review':
      return { subject: 'Your order is being checked', text: `Your order ${m.notice?.order} was placed under review at ${m.notice?.at}. Access through this order is on hold. Please do not pay for it again.` };
    case 'order-disputed':
      return { subject: 'Your order is in dispute', text: `We recorded a dispute for order ${m.notice?.order} at ${m.notice?.at}. Access through this order is on hold. Tebex, who processed the payment, handles the dispute.` };
    case 'order-restored':
      return { subject: 'Your order is open again', text: `Your order ${m.notice?.order} was settled at ${m.notice?.at}. Check your account library for current access.` };
    case 'order-charged-back':
      return { subject: 'Tebex reported a chargeback', text: `Tebex, who processed the payment, reported a chargeback of your order ${m.notice?.order}. This order provides no access as of ${m.notice?.at}.` };
    case 'order-refunded':
      return { subject: 'Tebex reported your refund', text: `Tebex, who processed the payment, reported the refund of your order ${m.notice?.order}. This order provides no access as of ${m.notice?.at}. The time your bank needs can vary.` };
    case 'order-case':
      return { subject: 'News about your order', text: `There is news about your order ${m.notice?.order} as of ${m.notice?.at}. Sign in and open your orders to see the case number and what happens next. This is not a refund, and you do not need to pay again.` };
  }
}

/**
 * 'unknown' (Phase 4E): the transport threw or timed out, so delivery cannot be known. Never
 * retried automatically (a retry could duplicate mail and budget); the proof stays valid until
 * expiry and the person may resend after the same-browser minimum, which supersedes it.
 */
export type MailOutcome = 'sent' | 'duplicate' | 'rejected' | 'suppressed' | 'delayed' | 'unknown';
export type MockScript = 'accept' | 'reject' | 'suppress' | 'delay' | 'throw' | 'hang';
export const MAIL_TIMEOUT_MS = 10_000;

/** Bounded delivery attempt. Any throw or timeout is 'unknown'; nothing is logged but the slug. */
export async function deliver(sender: MailSender, message: MailMessage): Promise<MailOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      sender.send(message),
      new Promise<MailOutcome>((resolve) => {
        timer = setTimeout(() => resolve('unknown'), MAIL_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return 'unknown';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface MailSender {
  /** Type-level guard. Only 'capture' passes the local resolveRuntime gate; 'resend' needs hosted config. */
  readonly transport: 'capture' | 'resend';
  send(message: MailMessage): Promise<MailOutcome>;
}

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const LINK_PATH: Readonly<Record<ProofTemplate, string>> = { 'signup-verify': '/auth/verify', 'magic-link': '/auth/sign-in', 'reauth-confirm': '/auth/reauth' };
const NOTICES: readonly string[] = ['new-sign-in', 'deletion-scheduled', 'deletion-cancelled', ...ORDER_NOTICES];
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function proofLink(origin: string, template: ProofTemplate, token: string): string {
  return `${origin}${LINK_PATH[template]}#token=${token}`;
}

export function validContent(m: MailMessage, origin: string): boolean {
  if (NOTICES.includes(m.template)) {
    return m.link === undefined && m.notice !== undefined && INSTANT.test(m.notice.at)
      && (m.notice.purgeAfter === undefined || INSTANT.test(m.notice.purgeAfter))
      && ((ORDER_NOTICES as readonly string[]).includes(m.template) ? UUID.test(m.notice.order ?? '') : m.notice.order === undefined);
  }
  if (!Object.hasOwn(LINK_PATH, m.template) || m.notice !== undefined || m.link === undefined) return false;
  const url = parseUrl(m.link);
  return url !== null && !url.username && !url.password && url.origin === origin && url.pathname === LINK_PATH[m.template as ProofTemplate]
    && url.search === '' && /^#token=[A-Za-z0-9_-]{43}$/.test(url.hash);
}

export function createCaptureMailer(options: { origin: string; capacity?: number; script?: (message: MailMessage) => MockScript }) {
  const capacity = options.capacity ?? 50;
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 1000) throw new Error('invalid capture capacity');
  const outbox: MailMessage[] = [];
  const seen = new Set<string>();
  const sender: MailSender & { drain(): MailMessage[]; readonly size: number } = {
    transport: 'capture',
    async send(message) {
      const to = normalizeEmail(message.to);
      const valid = to !== null && to === message.to && to.endsWith('@example.invalid') && UUID.test(message.idempotencyKey)
        && validContent(message, options.origin);
      if (!valid) return 'rejected';
      const script = options.script?.(message) ?? 'accept';
      if (script === 'reject') return 'rejected';
      if (script === 'suppress') return 'suppressed';
      if (script === 'throw') throw new Error('synthetic transport failure');
      if (script === 'hang') return new Promise<MailOutcome>(() => {});
      if (seen.has(message.idempotencyKey)) return 'duplicate';
      // Lifetime cap also bounds deduplication state after draining the outbox.
      if (seen.size >= capacity) return 'rejected';
      seen.add(message.idempotencyKey);
      outbox.push({ ...message });
      return script === 'delay' ? 'delayed' : 'sent';
    },
    drain: () => outbox.splice(0),
    get size() {
      return outbox.length;
    },
  };
  return sender;
}
