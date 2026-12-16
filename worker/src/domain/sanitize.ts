/**
 * Rich-text sanitiser (parity CAT-8, port of clean_html() / description_html() in core/catalog.php).
 *
 * Safe by construction: the input is tokenised and the output is re-serialised by this module, so
 * it can only contain allowlisted tags with allowlisted attributes whose values are re-encoded
 * here. Everything else becomes escaped text or is dropped. Pure and synchronous (unit-tested in
 * worker/test/workers/sanitize.test.ts).
 *
 * Legacy rules kept:
 *   tags        p br b strong i em u s h2 h3 h4 ul ol li blockquote code pre a img hr
 *   attributes  a[href], img[src, alt]
 *   URLs        http(s); mailto: on links only; relative URLs without a scheme (not //host)
 *   links       external http(s) links get rel="noopener nofollow" target="_blank"
 *   dropped     script style iframe object embed form svg math (with their content), comments
 *   plain text  stored descriptions without tags are escaped and keep their line breaks
 * Additions: raw-text elements (textarea, title, noscript, template, xmp, …) are dropped with their
 * content, control characters and whitespace inside URLs are removed before the scheme check, and
 * backslashes count as slashes (browsers treat /\host as //host).
 */

const ALLOWED = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'a', 'img', 'hr']);
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'base', 'area', 'col', 'embed', 'source', 'track', 'wbr', 'param', 'keygen']);
/** Dropped together with everything up to their end tag. */
const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math', 'textarea', 'title', 'noscript',
  'template', 'xmp', 'noembed', 'noframes', 'plaintext', 'select', 'head', 'frameset', 'applet',
]);
const KEEP_ATTRS: Record<string, readonly string[]> = { a: ['href'], img: ['src', 'alt'] };

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™',
  hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•',
  middot: '·', euro: '€', pound: '£', colon: ':', tab: '\t', newline: '\n', sol: '/', lpar: '(', rpar: ')',
};

/** Decode character references. Unknown named references are kept literally. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{0,31});?/g, (m, ref: string) => {
    if (ref[0] === '#') {
      const cp = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(cp) || cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '�';
      return String.fromCodePoint(cp);
    }
    const hit = NAMED[ref];
    return hit !== undefined && m.endsWith(';') ? hit : m;
  });
}

/** Escape text for an HTML text node or a double-quoted attribute value. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Text: keep well-formed character references as written, escape everything else. */
function escapeText(s: string): string {
  return s.replace(/&(?!(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{0,31});)|[<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

/** Shared by media fields and links in rich text. Reject ambiguous encodings and private paths. */
export function isPublicPath(url: URL): boolean {
  if (url.username || url.password) return false;
  try {
    const path = decodeURIComponent(url.pathname);
    if (/[\\%]/.test(path) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) return false;
    if (/(?:^|\/)(?:images\/+(?:products|articles)|uploads|api|downloads?|private)(?:\/|$)/i.test(path)) return false;
    if (/\.(?:zip|rar|7z|tar|gz|sql|db|php)$/i.test(path)) return false;
    return !Array.from(url.searchParams.keys()).some((k) => /token|signature|credential|secret|api[_-]?key/i.test(k));
  } catch { return false; }
}

/** Is the (decoded) attribute value a URL the legacy rules allow? Returns the cleaned URL or null. */
export function safeUrl(value: string, kind: 'href' | 'src'): string | null {
  // WHATWG URL parsing removes tab/CR/LF anywhere and trims C0 controls and spaces at both ends.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point here
  const v = value.replace(/[\t\n\r]/g, '').replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
  if (v === '') return null;
  const slashes = v.replace(/\\/g, '/');
  if (v.includes('\\')) return null;
  try {
    if (!isPublicPath(new URL(v, 'https://catalogue.invalid/'))) return null;
  } catch { return null; }
  if (/^https?:\/\//i.test(slashes)) return v;
  if (kind === 'href' && /^mailto:/i.test(v)) return v;
  if (/^[^/?#]*:/.test(slashes) || slashes.startsWith('//')) return null;
  return v;
}

interface Token { kind: 'text' | 'start' | 'end'; value: string; attrs?: Array<[string, string]>; selfClosing?: boolean }

const NAME = /[A-Za-z][A-Za-z0-9-]*/y;

/** Minimal HTML tokenizer. Unterminated tags at the end of the input are dropped. */
function* tokenize(html: string): Generator<Token> {
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { yield { kind: 'text', value: html.slice(i) }; return; }
    if (lt > i) yield { kind: 'text', value: html.slice(i, lt) };
    i = lt;
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    const next = html[i + 1] ?? '';
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', i + 2);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (next === '/' && /[A-Za-z]/.test(html[i + 2] ?? '')) {
      NAME.lastIndex = i + 2;
      const m = NAME.exec(html);
      const end = html.indexOf('>', i + 2);
      if (!m || end === -1) return;
      yield { kind: 'end', value: m[0].toLowerCase() };
      i = end + 1;
      continue;
    }
    if (!/[A-Za-z]/.test(next)) { yield { kind: 'text', value: '<' }; i += 1; continue; }

    NAME.lastIndex = i + 1;
    const name = (NAME.exec(html) as RegExpExecArray)[0].toLowerCase();
    let j = i + 1 + name.length;
    const attrs: Array<[string, string]> = [];
    let closed = false;
    let selfClosing = false;
    while (j < n) {
      const ch = html[j] as string;
      if (ch === '>') { closed = true; j += 1; break; }
      if (/[\s/]/.test(ch)) { if (ch === '/' && html[j + 1] === '>') selfClosing = true; j += 1; continue; }
      const am = /[^\s/>"'=][^\s/>"'=]*/y;
      am.lastIndex = j;
      const an = am.exec(html);
      if (!an) { j += 1; continue; } // stray quote or '=': skip it
      j += an[0].length;
      while (j < n && /\s/.test(html[j] as string)) j += 1;
      let value = '';
      if (html[j] === '=') {
        j += 1;
        while (j < n && /\s/.test(html[j] as string)) j += 1;
        const q = html[j];
        if (q === '"' || q === "'") {
          const end = html.indexOf(q, j + 1);
          if (end === -1) return;
          value = html.slice(j + 1, end);
          j = end + 1;
        } else {
          const um = /[^\s>]*/y;
          um.lastIndex = j;
          value = (um.exec(html) as RegExpExecArray)[0];
          j += value.length;
        }
      }
      attrs.push([an[0].toLowerCase(), decodeEntities(value)]);
    }
    if (!closed) return;
    i = j;
    if (DROP_WITH_CONTENT.has(name) && VOID.has(name)) continue; // e.g. <embed>: no content to skip
    if (DROP_WITH_CONTENT.has(name)) {
      // Skip to the matching end tag (case-insensitive) or to the end of the input. A self-closing
      // slash is ignored on purpose: browsers still open <script/> and <textarea/> as raw text.
      const re = new RegExp(`</${name}(?=[\\s/>])[^>]*>`, 'ig');
      re.lastIndex = i;
      const m = re.exec(html);
      i = m ? m.index + m[0].length : n;
      continue;
    }
    yield { kind: 'start', value: name, attrs, selfClosing };
  }
}

/** Sanitise rich HTML to the allowlist. */
export function cleanHtml(input: string): string {
  const html = input.trim();
  if (html === '') return '';
  let out = '';
  const stack: string[] = [];
  for (const t of tokenize(html)) {
    if (t.kind === 'text') { out += escapeText(t.value); continue; }
    const tag = t.value;
    if (t.kind === 'end') {
      if (!ALLOWED.has(tag) || VOID.has(tag)) continue;
      const at = stack.lastIndexOf(tag);
      if (at === -1) continue;
      while (stack.length > at) out += `</${stack.pop()}>`;
      continue;
    }
    if (!ALLOWED.has(tag)) continue;
    let attrs = '';
    let external = false;
    for (const [name, raw] of t.attrs ?? []) {
      if (!(KEEP_ATTRS[tag] ?? []).includes(name) || attrs.includes(` ${name}=`)) continue;
      if (name === 'href' || name === 'src') {
        const url = safeUrl(raw, name);
        if (url === null) continue;
        if (tag === 'a' && /^https?:\/\//i.test(url.replace(/\\/g, '/'))) external = true;
        attrs += ` ${name}="${escapeHtml(url)}"`;
      } else {
        attrs += ` ${name}="${escapeHtml(raw)}"`;
      }
    }
    if (external) attrs += ' rel="noopener nofollow" target="_blank"';
    out += `<${tag}${attrs}>`;
    if (!VOID.has(tag)) stack.push(tag);
  }
  while (stack.length) out += `</${stack.pop()}>`;
  return out;
}

const LOOKS_LIKE_HTML = /<[a-z][\s\S]*>/i;

/** Legacy descriptions were stored as escaped plain text; newer ones are rich HTML. */
export function descriptionHtml(d: string | null | undefined): string {
  const s = String(d ?? '');
  if (s === '') return '';
  if (!LOOKS_LIKE_HTML.test(s)) return escapeHtml(decodeEntities(s)).replace(/\r?\n/g, '<br>\n');
  return cleanHtml(s);
}

/** Visible text of rich HTML (for excerpts and meta descriptions). Whitespace is collapsed. */
export function htmlToText(d: string | null | undefined): string {
  const s = String(d ?? '');
  if (!LOOKS_LIKE_HTML.test(s)) return decodeEntities(s).replace(/\s+/g, ' ').trim();
  let text = '';
  for (const t of tokenize(s)) {
    if (t.kind === 'text') text += decodeEntities(t.value);
    else if (['p', 'br', 'li', 'h2', 'h3', 'h4', 'div', 'blockquote', 'pre', 'tr'].includes(t.value)) text += ' ';
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** First `max` characters of the visible text (by code point), like the legacy 140-char excerpt. */
export function excerpt(d: string | null | undefined, max = 140): string {
  return Array.from(htmlToText(d)).slice(0, max).join('');
}
