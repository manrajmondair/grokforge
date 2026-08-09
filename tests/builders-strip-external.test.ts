import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { stripExternalRequests } from "../packages/builders/src/index.ts";
import { TAILWIND_RUNTIME_JS } from "../packages/builders/src/tailwind-runtime.ts";

const CSP_MARKER = 'http-equiv="Content-Security-Policy"';
const SHIM_MARKER = 'Object.defineProperty(window,"localStorage"';

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function styleBody(html: string): string {
  const match = /<style>([\s\S]*?)<\/style>/i.exec(html);
  assert.ok(match, "expected a <style> block to survive");
  return match[1] as string;
}

describe("stripExternalRequests", () => {
  it("removes script tags pointing at a remote host", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><script src="https://cdn.tailwindcss.com"></script></head><body>hi</body></html>`,
    );
    assert.ok(!out.includes("cdn.tailwindcss.com"));
    assert.ok(!out.includes("<script src="));
  });

  it("removes protocol-relative and single-quoted external sources", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><script src='//unpkg.com/htmx.org'></script>` +
        `<link rel="stylesheet" href="//cdn.jsdelivr.net/npm/a.css"></head><body>hi</body></html>`,
    );
    assert.ok(!out.includes("unpkg.com"));
    assert.ok(!out.includes("jsdelivr.net"));
  });

  it("removes external stylesheet links and remote images", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"></head>` +
        `<body><img src="https://images.example.com/hero.png" alt="hero"></body></html>`,
    );
    assert.ok(!out.includes("fonts.googleapis.com"));
    assert.ok(!out.includes("images.example.com"));
    assert.ok(!out.includes("<img"));
  });

  // Regression: the @import stripper used to stop at the first ";", but a
  // Google Fonts URL carries semicolons inside the weight axis
  // (wght@400;500;700). The tail "500;700&display=swap');" survived and
  // poisoned every rule after it in the stylesheet.
  it("removes a Google Fonts @import whose URL contains semicolons, leaving no residue", () => {
    const css = "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap');";
    const out = stripExternalRequests(
      `<!doctype html><html><head><style>${css}\nbody{background:#0a0a0a;color:#fff}</style></head><body>hi</body></html>`,
    );

    assert.equal(styleBody(out).trim(), "body{background:#0a0a0a;color:#fff}");
    assert.ok(!out.includes("@import"), "no @import keyword survives");
    assert.ok(!out.includes("fonts.googleapis.com"), "no host survives");
    assert.ok(!out.includes("500;700"), "no weight-axis fragment survives");
    assert.ok(!out.includes("display=swap"), "no query fragment survives");
    assert.ok(!out.includes("');"), "no orphaned url() terminator survives");
  });

  it("removes a bare @import url(...) with no quotes and a double-quoted one", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><style>@import url(https://a.example/x.css);` +
        `@import "https://b.example/y.css";h1{margin:0}</style></head><body>hi</body></html>`,
    );
    assert.equal(styleBody(out).trim(), "h1{margin:0}");
    assert.ok(!out.includes("a.example"));
    assert.ok(!out.includes("b.example"));
  });

  it("keeps inline scripts, inline styles, local links, and data: images", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><link rel="icon" href="/favicon.ico">` +
        `<style>.card{border-radius:14px}</style>` +
        `<script>const state={count:0};</script></head>` +
        `<body><img src="data:image/png;base64,iVBORw0KGgo=" alt="chip"></body></html>`,
    );
    assert.ok(out.includes('<link rel="icon" href="/favicon.ico">'));
    assert.ok(out.includes("<script>const state={count:0};</script>"));
    assert.ok(out.includes(".card{border-radius:14px}"));
    assert.ok(out.includes('src="data:image/png;base64,iVBORw0KGgo="'));
  });

  it("injects the CSP and storage guards exactly once, inside <head>", () => {
    const out = stripExternalRequests(
      `<!doctype html><html><head><title>t</title></head><body>hi</body></html>`,
    );
    assert.equal(occurrences(out, CSP_MARKER), 1);
    assert.equal(occurrences(out, SHIM_MARKER), 1, "the storage shim is installed once");
    assert.equal(occurrences(out, 'Object.defineProperty(window,"sessionStorage"'), 1);
    assert.ok(
      out.indexOf(CSP_MARKER) < out.indexOf("<title>"),
      "guards go in at the top of <head>",
    );
    assert.ok(out.includes("default-src 'none'"));
  });

  it("creates a <head> for the guards when the document has none", () => {
    const out = stripExternalRequests(`<!doctype html><html><body>hi</body></html>`);
    assert.equal(occurrences(out, CSP_MARKER), 1);
    assert.ok(out.includes("<head>"));
    assert.ok(out.indexOf(CSP_MARKER) < out.indexOf("<body>"));
  });

  it("does not inline the Tailwind runtime", () => {
    const input =
      `<!doctype html><html><head></head><body class="flex h-screen bg-slate-950">` +
      `<div class="px-4 py-2 rounded-lg text-2xl">utility classes everywhere</div></body></html>`;
    const out = stripExternalRequests(input);

    assert.ok(!out.includes(TAILWIND_RUNTIME_JS.slice(0, 80)), "runtime prologue is absent");
    assert.ok(out.length < input.length + 1500, "output only grew by the guard payload");
    assert.ok(out.includes('class="flex h-screen bg-slate-950"'), "utility classes are preserved");
  });
});
