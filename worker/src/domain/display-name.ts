// OD-11: display names only, no unique public handle. Rendered escaped wherever shown.
const CONTROL = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;

/** NFC, collapsed whitespace, 1-50 code points, no control or format characters. */
export function normalizeDisplayName(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 200) return null;
  const value = input.normalize('NFC').replace(/\s+/gu, ' ').trim();
  const length = Array.from(value).length;
  if (length < 1 || length > 50 || CONTROL.test(value)) return null;
  return new TextEncoder().encode(value).length <= 200 ? value : null;
}
