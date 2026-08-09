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
 * Generated markup that leans on utility classes needs the Tailwind runtime.
 * The runtime is NOT inlined here — storing 400KB+ inside every artifact is
 * pure duplication. The web layer injects it at render time instead; this
 * pattern is exported so both sides share one definition of "needs utilities".
 */
export const UTILITY_CLASS_PATTERN =
  /class="[^"]*\b(?:flex|grid|h-screen|px-\d|py-\d|rounded-|bg-(?:slate|gray|zinc|white|black|\[)|text-(?:xl|2xl|3xl|sm|xs|\[))/;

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

  // Google Fonts URLs contain semicolons (wght@400;500), so the statement
  // must be consumed through its closing quote/paren — never stop at the
  // first semicolon or a fragment survives and poisons the whole stylesheet.
  out = out.replace(
    /@import\s+(?:url\(\s*)?["']?(?:https?:)?\/\/[^"')]+["']?\s*\)?\s*;?/gi,
    "",
  );

  out = out.replace(
    /<img\b[^>]*\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi,
    (match, _q, dq, sq, bare) => (isExternal(dq ?? sq ?? bare ?? "") ? "" : match),
  );

  return injectRuntimeGuards(out);
}

/**
 * Two guards every generated document needs:
 * - a CSP meta tag so "no network requests" is enforced, not just requested
 *   (static stripping can't catch JS-assigned URLs or CSS url());
 * - an in-memory localStorage/sessionStorage shim, because the sandboxed
 *   iframe has an opaque origin where touching real storage throws and kills
 *   the whole script.
 */
const RUNTIME_GUARDS = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:;"><script>(function(){function mem(){var s={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[k]=String(v)},removeItem:function(k){delete s[k]},clear:function(){s={}},key:function(i){return Object.keys(s)[i]||null},get length(){return Object.keys(s).length}}}try{window.localStorage.length}catch(e){Object.defineProperty(window,"localStorage",{value:mem()})}try{window.sessionStorage.length}catch(e){Object.defineProperty(window,"sessionStorage",{value:mem()})}})();</script>`;

function injectRuntimeGuards(html: string): string {
  return injectHead(html, RUNTIME_GUARDS);
}

function injectHead(html: string, payload: string): string {
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) {
    const at = head.index + head[0].length;
    return html.slice(0, at) + payload + html.slice(at);
  }
  const doc = /<html\b[^>]*>/i.exec(html);
  if (doc) {
    const at = doc.index + doc[0].length;
    return html.slice(0, at) + `<head>${payload}</head>` + html.slice(at);
  }
  return payload + html;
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
