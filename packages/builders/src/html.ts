// Post-processing for generated HTML: recover the document from any wrapper
// prose, then guarantee the "zero network requests" property the prototype
// relies on (it is rendered inside a sandboxed iframe srcdoc).

const DOCTYPE = /<!doctype\s+html/i;

export interface ExtractResult {
  ok: boolean;
  html: string;
  reason?: string;
}

/** Pull the HTML document out of a raw completion, dropping fences/preamble. */
export function extractDocument(raw: string): ExtractResult {
  let text = raw.replace(/\r\n/g, "\n").trim();

  // Drop markdown fences wherever they landed; fence markers are never valid
  // inside a document we asked for verbatim.
  text = text.replace(/^```[a-z]*\s*$/gim, "").trim();

  const start = text.search(DOCTYPE);
  if (start === -1) {
    return { ok: false, html: "", reason: "no <!doctype html> found in the response" };
  }

  const closeIndex = text.toLowerCase().lastIndexOf("</html>");
  if (closeIndex === -1 || closeIndex < start) {
    return { ok: false, html: "", reason: "response is missing a closing </html> tag" };
  }

  const html = text.slice(start, closeIndex + "</html>".length).trim();

  if (html.length < 1500) {
    return { ok: false, html, reason: "document is too small to be a working prototype" };
  }
  if (!/<body[\s>]/i.test(html)) {
    return { ok: false, html, reason: "document has no <body> element" };
  }

  return { ok: true, html };
}

const EXTERNAL_URL = /^(?:https?:)?\/\//i;

function isExternal(url: string): boolean {
  return EXTERNAL_URL.test(url.trim());
}

/**
 * Strip the tags that would otherwise make a network request. The iframe is
 * sandboxed without network access, so any survivor renders as a broken asset.
 */
export function stripExternalRequests(html: string): string {
  let out = html;

  out = out.replace(
    /<script\b[^>]*\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>\s*<\/script>/gi,
    (match, _q, dq, sq, bare) => (isExternal(dq ?? sq ?? bare ?? "") ? "" : match),
  );

  out = out.replace(
    /<link\b[^>]*\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi,
    (match, _q, dq, sq, bare) => (isExternal(dq ?? sq ?? bare ?? "") ? "" : match),
  );

  out = out.replace(
    /@import\s+(?:url\()?\s*["']?(?:https?:)?\/\/[^;]*;?/gi,
    "",
  );

  out = out.replace(
    /<img\b[^>]*\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi,
    (match, _q, dq, sq, bare) => (isExternal(dq ?? sq ?? bare ?? "") ? "" : match),
  );

  return out;
}

/** Lowercase, hyphenated filename derived from the product name. */
export function toFilename(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "prototype"}.html`;
}
