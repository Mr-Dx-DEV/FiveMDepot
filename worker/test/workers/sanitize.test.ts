import { describe, expect, it } from 'vitest';
import { cleanHtml, decodeEntities, descriptionHtml, excerpt, htmlToText, safeUrl } from '../../src/domain/sanitize';

// CAT-8: parity with clean_html()/description_html() in core/catalog.php, plus hostile input.
const tagsIn = (html: string) => [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => (m[1] as string).toLowerCase());
const ALLOWED = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'a', 'img', 'hr']);

describe('cleanHtml keeps the legacy allowlist', () => {
  it('keeps allowed formatting', () => {
    const html = '<h2>Title</h2><p>Some <strong>bold</strong>, <em>em</em>, <u>u</u> and <s>s</s>.</p><ul><li>One</li></ul><ol><li>Two</li></ol>' +
      '<blockquote>q</blockquote><pre><code>x = 1</code></pre><hr><p>a<br>b</p>';
    expect(cleanHtml(html)).toBe(html);
  });

  it('unwraps unknown tags but keeps their text', () => {
    expect(cleanHtml('<div class="x"><span style="color:red">Hello</span> <font>world</font></div>')).toBe('Hello world');
  });

  it('keeps only href on links and src/alt on images', () => {
    expect(cleanHtml('<a href="/products/x" title="t" class="c" style="x">Link</a>')).toBe('<a href="/products/x">Link</a>');
    expect(cleanHtml('<img src="images/photos/a.jpg" alt="A" width="5" onerror="alert(1)">')).toBe('<img src="images/photos/a.jpg" alt="A">');
  });

  it('marks external links nofollow and opens them in a new tab', () => {
    expect(cleanHtml('<a href="https://example.com/x?a=1&amp;b=2">x</a>'))
      .toBe('<a href="https://example.com/x?a=1&amp;b=2" rel="noopener nofollow" target="_blank">x</a>');
    expect(cleanHtml('<a href="mailto:someone@example.invalid">mail</a>')).toBe('<a href="mailto:someone@example.invalid">mail</a>');
  });

  it('closes unclosed tags and ignores stray closers', () => {
    expect(cleanHtml('<p><strong>open')).toBe('<p><strong>open</strong></p>');
    expect(cleanHtml('</p>text</li><em>x</p></em>')).toBe('text<em>x</em>');
  });

  it('keeps character references and escapes bare markup characters', () => {
    expect(cleanHtml('<p>Fast &amp; light &lt;3 &copy; &unknown; 5 > 3 & 2</p>')).toBe('<p>Fast &amp; light &lt;3 &copy; &unknown; 5 &gt; 3 &amp; 2</p>');
    expect(cleanHtml('<p>a < b</p>')).toBe('<p>a &lt; b</p>');
  });
});

describe('cleanHtml removes active content', () => {
  const vectors: Array<[string, string]> = [
    ['<script>alert(1)</script>ok', 'ok'],
    ['<SCRIPT SRC=//evil.example></SCRIPT>ok', 'ok'],
    ['<script/>alert(1)</script>ok', 'ok'],
    ['<style>body{display:none}</style>ok', 'ok'],
    ['<iframe src="https://evil.example"></iframe>ok', 'ok'],
    ['<svg><script>alert(1)</script></svg>ok', 'ok'],
    ['<math><mtext><img src=x onerror=alert(1)></mtext></math>ok', 'ok'],
    ['<textarea><img src=x onerror=alert(1)></textarea>ok', 'ok'],
    ['<title><img src=x onerror=alert(1)></title>ok', 'ok'],
    ['<noscript><img src=x onerror=alert(1)></noscript>ok', 'ok'],
    ['<template><img src=x onerror=alert(1)></template>ok', 'ok'],
    ['<form action="https://evil.example"><input name=a></form>ok', 'ok'],
    ['<object data="x"></object><embed src="x">ok', 'ok'],
    ['<!-- <img src=x onerror=alert(1)> -->ok', 'ok'],
    // Browsers end <![CDATA[ at the first '>' too; the rest is inert text.
    ['<![CDATA[<script>alert(1)</script>]]>ok', 'alert(1)]]&gt;ok'],
    ['<?xml version="1.0"?>ok', 'ok'],
    ['<script>never closed', ''],
  ];
  for (const [input, expected] of vectors) {
    it(JSON.stringify(input), () => {
      const out = cleanHtml(input);
      expect(out).toBe(expected);
      expect(out).not.toMatch(/<script|onerror|javascript:/i);
    });
  }

  it('drops event handlers on allowed tags', () => {
    expect(cleanHtml('<p onclick="alert(1)" onmouseover=alert(1)>x</p>')).toBe('<p>x</p>');
  });

  it('never lets an attribute break out of its quotes', () => {
    expect(cleanHtml('<img alt=\'x" onerror="alert(1)\' src="a.jpg">')).toBe('<img alt="x&quot; onerror=&quot;alert(1)" src="a.jpg">');
    expect(cleanHtml('<a href="/x&quot;onmouseover=&quot;alert(1)">x</a>')).toBe('<a href="/x&quot;onmouseover=&quot;alert(1)">x</a>');
  });

  it('removes unsafe URL schemes, including obfuscated ones', () => {
    for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java&#x09;script:alert(1)',
      'jav&#x61;script:alert(1)', 'javascript&colon;alert(1)', '&#106;avascript:alert(1)', 'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox', '//evil.example/x', '/\\evil.example', '\\\\evil.example', 'mailto:x@example.invalid']) {
      const out = cleanHtml(`<img src="${href}" alt="a">`);
      expect(out, href).toBe('<img alt="a">');
    }
    expect(cleanHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(cleanHtml('<a href="&#14;javascript:alert(1)">x</a>')).toBe('<a>x</a>');
  });

  it('survives malformed and nested markup', () => {
    for (const input of ['<scr<script>ipt>alert(1)</script>', '<<img src=x onerror=alert(1)>>', '<img src=x onerror=alert(1)//', '<a href="x', '<p/onclick=alert(1)>x',
      '<IMG """><SCRIPT>alert(1)</SCRIPT>">', '<img src="x" alt="</p><script>alert(1)</script>">']) {
      const out = cleanHtml(input);
      expect(out, input).not.toMatch(/<script|onerror=|onclick=/i);
      for (const tag of tagsIn(out)) expect(ALLOWED.has(tag), `${input} → ${out}`).toBe(true);
    }
  });
});

describe('descriptionHtml', () => {
  it('escapes legacy plain text and keeps its line breaks', () => {
    expect(descriptionHtml('Fast &amp; light\nsecond <line')).toBe('Fast &amp; light<br>\nsecond &lt;line');
    expect(descriptionHtml('')).toBe('');
    expect(descriptionHtml(null)).toBe('');
  });

  it('sanitises rich text', () => {
    expect(descriptionHtml('<p>x</p><script>alert(1)</script>')).toBe('<p>x</p>');
  });
});

describe('text helpers', () => {
  it('decodes references, keeping unknown names', () => {
    expect(decodeEntities('&lt;b&gt; &#65;&#x42; &amp;amp; &nope; &#0;')).toBe('<b> AB &amp; &nope; �');
  });

  it('extracts visible text without script or style content', () => {
    expect(htmlToText('<p>Hello <b>world</b></p><script>var secret=1</script><style>p{}</style><p>Next&nbsp;line</p>')).toBe('Hello world Next line');
  });

  it('makes 140-character excerpts by code point', () => {
    expect(excerpt('<p>' + '😀'.repeat(200) + '</p>')).toHaveLength(280);
    expect(Array.from(excerpt('a'.repeat(500)))).toHaveLength(140);
  });

  it('accepts only safe URL forms', () => {
    expect(safeUrl('https://example.com', 'src')).toBe('https://example.com');
    expect(safeUrl('images/photos/a.jpg', 'src')).toBe('images/photos/a.jpg');
    expect(safeUrl('#reviews', 'href')).toBe('#reviews');
    expect(safeUrl('mailto:a@example.invalid', 'src')).toBeNull();
    expect(safeUrl('  ', 'href')).toBeNull();
  });
});

it('keeps held-back media and private file URLs out of rich descriptions', () => {
  for (const url of ['images/products/a.webp', '/images/articles/a.webp', 'https://example.com/images/%70roducts/a.webp', '/uploads/file.zip', '/api/download', 'https://example.com/file.zip']) {
    expect(cleanHtml('<img src="' + url + '"><a href="' + url + '">x</a>')).not.toMatch(/src=|href=/);
  }
});
