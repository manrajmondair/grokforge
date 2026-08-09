// Prototype documents are stored WITHOUT the vendored Tailwind runtime — a
// 400KB+ payload duplicated into every artifact, API response and archive
// entry. The runtime ships once with the app bundle and is spliced back in
// here, at the moment a document is handed to an iframe/blob.
//
// Deep-path imports are used deliberately: @forge/builders has no "exports"
// map (main/types both point at src/index.ts), so subpaths resolve fine, and
// reaching past the barrel keeps the server-only builder modules (grok,
// prototype, imagine) out of the client bundle.
import { TAILWIND_RUNTIME_JS } from "@forge/builders/src/tailwind-runtime";
import { UTILITY_CLASS_PATTERN } from "@forge/builders/src/html";

/**
 * Markers that mean a runtime is already present:
 * - `data-tw-runtime` is what this module writes;
 * - `data-__tw_runtime_injected` is what older captures carry inlined.
 *
 * Only the exact attribute counts. Sniffing for "tailwind" or for document
 * length is not reliable — prototypes legitimately mention Tailwind in copy,
 * and a large document is not evidence of anything.
 */
const RUNTIME_MARKER = /\bdata-(?:tw-runtime|__tw_runtime_injected)\b/;

const HEAD_OPEN = /<head\b[^>]*>/i;
const HTML_OPEN = /<html\b[^>]*>/i;

/**
 * `stripExternalRequests` parks its CSP meta + storage shim immediately after
 * `<head>`. The runtime has to land *after* that pair, exactly as it did when
 * the builder inlined it: the shim replaces localStorage/sessionStorage, which
 * throw outright on the sandbox's opaque origin, and the runtime must not be
 * the thing that trips over them first.
 */
const RUNTIME_GUARDS_BLOCK =
  /^\s*<meta\s+http-equiv="Content-Security-Policy"[^>]*>\s*<script>[\s\S]*?<\/script>/i;

/**
 * Return `html` with the Tailwind runtime inlined, or unchanged when it is
 * either unnecessary (no utility classes) or already there.
 */
export function withPrototypeRuntime(html: string): string {
  if (!html) return html;
  if (RUNTIME_MARKER.test(html)) return html;
  if (!UTILITY_CLASS_PATTERN.test(html)) return html;

  const payload = `<script data-tw-runtime>${TAILWIND_RUNTIME_JS}</script>`;

  const head = HEAD_OPEN.exec(html);
  if (head) {
    let at = head.index + head[0].length;
    const guards = RUNTIME_GUARDS_BLOCK.exec(html.slice(at));
    if (guards) at += guards[0].length;
    return html.slice(0, at) + payload + html.slice(at);
  }

  const doc = HTML_OPEN.exec(html);
  if (doc) {
    const at = doc.index + doc[0].length;
    return html.slice(0, at) + `<head>${payload}</head>` + html.slice(at);
  }

  return payload + html;
}
