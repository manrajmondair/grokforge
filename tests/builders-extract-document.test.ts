import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { extractDocument } from "../packages/builders/src/index.ts";

/** A body long enough to clear the 1500-character "is this real?" floor. */
function bigBody(): string {
  return `<main><h1>Sidebar Studio</h1><p>${"Every panel is a sidebar. ".repeat(70)}</p></main>`;
}

function doc(body: string): string {
  return `<!doctype html><html lang="en"><head><title>t</title></head><body>${body}</body></html>`;
}

describe("extractDocument", () => {
  it("returns the document untouched when the model behaves", () => {
    const html = doc(bigBody());
    const result = extractDocument(html);
    assert.equal(result.ok, true);
    assert.equal(result.reason, undefined);
    assert.equal(result.html, html);
  });

  it("strips markdown fences that wrap the document", () => {
    const html = doc(bigBody());
    const result = extractDocument("```html\n" + html + "\n```");
    assert.equal(result.ok, true);
    assert.equal(result.html, html);
    assert.ok(!result.html.includes("```"));
  });

  it("drops conversational preamble before the doctype", () => {
    const html = doc(bigBody());
    const result = extractDocument(
      "Sure! Here is the complete self-contained prototype you asked for:\n\n" + html,
    );
    assert.equal(result.ok, true);
    assert.ok(result.html.startsWith("<!doctype html>"));
    assert.ok(!result.html.includes("Sure!"));
  });

  it("drops trailing commentary after the closing tag", () => {
    const html = doc(bigBody());
    const result = extractDocument(html + "\n\nLet me know if you want a dark theme!");
    assert.equal(result.ok, true);
    assert.ok(result.html.endsWith("</html>"));
    assert.ok(!result.html.includes("dark theme"));
  });

  it("fails when there is no doctype at all", () => {
    const result = extractDocument("<html><body>" + bigBody() + "</body></html>");
    assert.equal(result.ok, false);
    assert.equal(result.html, "");
    assert.equal(result.reason, "no <!doctype html> found in the response");
  });

  it("fails when the response was cut off before </html>", () => {
    const result = extractDocument("<!doctype html><html><body>" + bigBody());
    assert.equal(result.ok, false);
    assert.equal(result.html, "");
    assert.equal(result.reason, "response is missing a closing </html> tag");
  });

  it("fails a document too small to be a working prototype, but hands back what it found", () => {
    const result = extractDocument("<!doctype html><html><body>tiny</body></html>");
    assert.equal(result.ok, false);
    assert.equal(result.reason, "document is too small to be a working prototype");
    assert.ok(result.html.includes("tiny"), "the salvaged html is returned for debugging");
  });

  it("fails a large document with no body element", () => {
    const result = extractDocument(
      `<!doctype html><html><head><style>${"a{color:red}".repeat(200)}</style></head></html>`,
    );
    assert.equal(result.ok, false);
    assert.equal(result.reason, "document has no <body> element");
  });
});
