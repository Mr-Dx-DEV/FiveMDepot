/* global URL */
// Host policy only. No DNS, Worker routes or Access policies are applied here.
import agency from './agency/app.json' with { type: 'json' };

export const previewOrigin='https://preview.kwelq.com';
export const protectedOrigins = /* @__PURE__ */ Object.freeze({
  preview: previewOrigin,
  admin: 'https://admin.kwelq.com',
});

export function agencyRedirect(input, method = 'GET') {
  const url = new URL(input);
  if (!['GET', 'HEAD'].includes(method) || url.username || url.password ||
      !['https:', 'http:'].includes(url.protocol) || url.host !== new URL(agency.redirectFrom).host) {
    return null;
  }
  // Assign the path separately so even a path beginning with // cannot change the host.
  const target = new URL(agency.origin);
  target.pathname = url.pathname;
  target.search = url.search;
  return { status: 301, location: target.href };
}
