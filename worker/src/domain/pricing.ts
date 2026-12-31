/** Pure money utilities. All stored amounts are integer minor units (e.g. 999 = $9.99). */

export type Currency = string; // ISO 4217, e.g. 'USD', 'GBP', 'EUR'

/** Parse a decimal price string from Tebex ("9.99") to integer minor units (999). */
export function decimalToMinor(value: string | number): number {
  const s = String(value).trim();
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new RangeError(`Invalid decimal price: ${s}`);
  // m[1] is always defined (non-optional capture group) but TS types it as string | undefined.
  const major = parseInt(m[1]!, 10);
  const frac = m[2];
  const cents = frac
    ? frac.length === 1 ? parseInt(frac, 10) * 10 : parseInt(frac, 10)
    : 0;
  return major * 100 + cents;
}

/** Format integer minor units to a human-readable display string. */
export function formatMoney(minorUnits: number, currency: Currency): string {
  const major = (minorUnits / 100).toFixed(2);
  if (currency === 'USD') return `$${major}`;
  if (currency === 'EUR') return `€${major}`;
  if (currency === 'GBP') return `£${major}`;
  return `${major} ${currency}`;
}

/** Returns true if the currency code is a plausible ISO 4217 code. */
export function isValidCurrency(c: unknown): c is Currency {
  return typeof c === 'string' && /^[A-Z]{3}$/.test(c);
}
