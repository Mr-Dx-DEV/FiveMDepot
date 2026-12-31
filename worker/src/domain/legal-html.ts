import { escapeHtml } from './sanitize';

/**
 * A published text as HTML. The text is plain: a blank line starts a paragraph, `# ` and `## ` start a
 * heading and `- ` a list item. Everything is escaped. Only email addresses and https addresses become links.
 */
const LINK = /\bhttps:\/\/[^\s<>"']+[^\s<>"'.,;:!?)]|\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

function inline(text: string): string {
  let out = '';
  let from = 0;
  for (const { 0: match, index } of text.matchAll(LINK)) {
    const shown = escapeHtml(match);
    out += `${escapeHtml(text.slice(from, index))}<a href="${match.startsWith('https://') ? '' : 'mailto:'}${shown}">${shown}</a>`;
    from = index + match.length;
  }
  return out + escapeHtml(text.slice(from));
}

function block(text: string): string {
  const heading = /^(#{1,2}) (.+)$/.exec(text);
  if (heading) return heading[1] === '#' ? `<h2>${inline(heading[2]!)}</h2>` : `<h3>${inline(heading[2]!)}</h3>`;
  const lines = text.split('\n');
  if (lines.every((line) => line.startsWith('- '))) return `<ul>${lines.map((line) => `<li>${inline(line.slice(2))}</li>`).join('')}</ul>`;
  return `<p>${lines.map(inline).join('<br>')}</p>`;
}

export function legalHtml(title: string, text: { body: string; version: string; effectiveAt: string; synthetic: boolean } | undefined): string {
  const page = (inner: string) => `<article class="panel panel-pad" data-legal="${text ? text.synthetic ? 'sample' : 'published' : 'missing'}"><h1>${escapeHtml(title)}</h1>${inner}</article>`;
  if (!text) return page('<p>This page is not published yet. New accounts and purchases stay closed until it is.</p>');
  const body = text.body.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean).map(block).join('');
  return page((text.synthetic ? '<p><strong>Sample for local tests. This is not a legal text, and nobody approved it.</strong></p>' : '') +
    `<p>Version ${escapeHtml(text.version)}, in force since ${escapeHtml(text.effectiveAt.slice(0, 10))}</p>${body}`);
}
