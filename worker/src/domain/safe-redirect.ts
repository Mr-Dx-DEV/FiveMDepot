// R7: internal return destinations only. Anything that could leave the origin, carry a scheme,
// smuggle a host through backslashes or encoded separators, or loop into /auth/ or the API falls
// back to the default. The result never includes a fragment.

const BASE = 'https://internal.invalid';
export const DEFAULT_RETURN_TO = '/account';

const hasControl = (value: string) => Array.from(value).some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);

export function safeReturnTo(input: unknown, fallback: string = DEFAULT_RETURN_TO): string {
  if (fallback !== DEFAULT_RETURN_TO) fallback = safeReturnTo(fallback);
  if (typeof input !== 'string' || input.length < 1 || input.length > 512) return fallback;
  if (input[0] !== '/' || input[1] === '/' || input[1] === '\\') return fallback;
  if (input.includes('\\') || /\s/.test(input) || hasControl(input) || /%(?:2f|5c|00|0d|0a|09)/i.test(input)) return fallback;
  let url: URL;
  try {
    url = new URL(input, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE || url.username || url.password || url.pathname.startsWith('//')) return fallback;
  // Refuse ambiguous multi-decode paths and keep credential-like query data out of next.
  if (/%(?:25|[01][\da-f]|7f)/i.test(input)) return fallback;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname).toLowerCase();
    decodeURIComponent(url.search);
  } catch {
    return fallback;
  }
  for (const key of url.searchParams.keys()) {
    if (!/^(?:tab|page|sort|category|tag|q)$/i.test(key)) return fallback;
  }
  if (path === '/auth' || path.startsWith('/auth/') || path === '/api' || path.startsWith('/api/')) return fallback;
  return url.pathname + url.search;
}
