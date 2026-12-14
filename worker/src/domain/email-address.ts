// Canonical email form for uniqueness and lookup (one application policy, review §Database).
// Lower case, ASCII local part, IDNA (punycode) domain. No provider alias rules (dots and plus
// tags are kept): two spellings are two addresses, and nothing is ever merged by email.

const MAX_INPUT = 320;
const LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN_INPUT = /^[\p{L}\p{M}\p{N}.-]+$/u;
const LABEL = /^(?:[a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/;

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > MAX_INPUT) return null;
  const value = input.trim();
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return null;

  if (/[^ -~]/.test(value.slice(0, at))) return null;
  const local = value.slice(0, at).toLowerCase();
  if (local.length > 64 || !LOCAL.test(local)) return null;

  const rawDomain = value.slice(at + 1).normalize('NFC');
  if (!rawDomain || !DOMAIN_INPUT.test(rawDomain) || rawDomain.endsWith('.')) return null;
  let domain: string;
  try {
    domain = new URL('http://' + rawDomain).hostname;
  } catch {
    return null;
  }
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return null;
  const tld = labels[labels.length - 1]!;
  if (/^[0-9]+$/.test(tld)) return null; // IP literals and numeric TLDs

  const email = local + '@' + domain;
  return email.length <= 254 ? email : null;
}
