import { normalizeEmail } from '../domain/email-address';

// Local email capture (Phase 4D). No provider, no network and no delivery: messages stay in a
// bounded in-memory outbox for tests. Only synthetic example.invalid recipients are accepted, so
// real customer addresses can never be captured. The secret rides only in the URL fragment of a
// first-party /auth/ landing page (never a query string, so never sent to a server or referrer).

export type MailTemplate = 'signup-verify' | 'magic-link';

export interface MailMessage {
  to: string;
  template: MailTemplate;
  link: string;
  /** One message per issued proof (the proof id). A repeat is refused, never sent twice. */
  idempotencyKey: string;
}

/**
 * 'unknown' (Phase 4E): the transport threw or timed out, so delivery cannot be known. Never
 * retried automatically (a retry could duplicate mail and budget); the proof stays valid until
 * expiry and the person may resend after the same-browser minimum, which supersedes it.
 */
export type MailOutcome = 'sent' | 'duplicate' | 'rejected' | 'unknown';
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
  /** Type-level guard: only local capture can be constructed in Phase 4D. */
  readonly transport: 'capture';
  send(message: MailMessage): Promise<MailOutcome>;
}

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const LINK_PATH: Readonly<Record<MailTemplate, string>> = { 'signup-verify': '/auth/verify', 'magic-link': '/auth/sign-in' };

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function proofLink(origin: string, template: MailTemplate, token: string): string {
  return `${origin}${LINK_PATH[template]}#token=${token}`;
}

export function createCaptureMailer(options: { origin: string; capacity?: number }) {
  const capacity = options.capacity ?? 50;
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 1000) throw new Error('invalid capture capacity');
  const outbox: MailMessage[] = [];
  const seen = new Set<string>();
  const sender: MailSender & { drain(): MailMessage[]; readonly size: number } = {
    transport: 'capture',
    async send(message) {
      const to = normalizeEmail(message.to);
      const url = parseUrl(message.link);
      const valid = to !== null && to === message.to && to.endsWith('@example.invalid') && UUID.test(message.idempotencyKey)
        && url !== null && !url.username && !url.password && url.origin === options.origin && url.pathname === LINK_PATH[message.template]
        && url.search === '' && /^#token=[A-Za-z0-9_-]{43}$/.test(url.hash);
      if (!valid) return 'rejected';
      if (seen.has(message.idempotencyKey)) return 'duplicate';
      // Lifetime cap also bounds deduplication state after draining the outbox.
      if (seen.size >= capacity) return 'rejected';
      seen.add(message.idempotencyKey);
      outbox.push({ ...message });
      return 'sent';
    },
    drain: () => outbox.splice(0),
    get size() {
      return outbox.length;
    },
  };
  return sender;
}
