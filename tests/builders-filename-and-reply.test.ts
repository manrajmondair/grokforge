import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toFilename } from "../packages/builders/src/index.ts";
import { normalizeReply } from "../packages/builders/src/reply.ts";

/** X counts code points, not UTF-16 units — so must every assertion here. */
function codePoints(text: string): number {
  return Array.from(text).length;
}

describe("toFilename", () => {
  it("slugifies a product name", () => {
    assert.equal(toFilename("Sidebar Studio"), "sidebar-studio.html");
  });

  it("drops apostrophes rather than turning them into separators", () => {
    assert.equal(toFilename("Ben's Flock Map"), "bens-flock-map.html");
    assert.equal(toFilename("Ben’s Flock Map"), "bens-flock-map.html");
  });

  it("collapses runs of punctuation and trims the edges", () => {
    assert.equal(toFilename("  Cap Table -> Cash!!  "), "cap-table-cash.html");
  });

  it("falls back to a generic name when nothing survives slugification", () => {
    assert.equal(toFilename(""), "prototype.html");
    assert.equal(toFilename("***"), "prototype.html");
  });

  it("caps the slug at 60 characters", () => {
    const slug = toFilename("A".repeat(90));
    assert.equal(slug, "a".repeat(60) + ".html");
  });
});

describe("normalizeReply", () => {
  it("leaves a clean short reply alone", () => {
    const text = "@brian_lovin built the sidebar-only app. It renders, it resizes, and it is genuinely useless in a fun way.";
    assert.equal(normalizeReply(text), text);
  });

  it("strips hashtags", () => {
    assert.equal(
      normalizeReply("Shipped the prototype. #buildinpublic #AI #100DaysOfCode"),
      "Shipped the prototype.",
    );
    assert.ok(!normalizeReply("works great #ai today").includes("#"));
  });

  it("unwraps a reply the model wrapped in quotes", () => {
    assert.equal(normalizeReply('"@sockspuns dual-camera capture works."'), "@sockspuns dual-camera capture works.");
    assert.equal(normalizeReply("“@sockspuns it works.”"), "@sockspuns it works.");
  });

  it("collapses newlines and repeated spaces into single spaces", () => {
    assert.equal(normalizeReply("line one\n\n   line two    spaced"), "line one line two spaced");
  });

  it("keeps the first emoji and removes the rest", () => {
    assert.equal(normalizeReply("nice \u{1F680} work \u{1F525} here \u{1F389}"), "nice \u{1F680} work here");
  });

  it("keeps a lone emoji", () => {
    const out = normalizeReply("shipped it \u{1F680}");
    assert.equal(out, "shipped it \u{1F680}");
  });

  it("clamps to 280 code points at a word boundary, never mid-word", () => {
    const long =
      "@iamnotstatic built a working prototype that turns locked equity into spendable balance " +
      "with rent flights and groceries wired to a live vesting ledger and an instant settlement " +
      "rail that clears in seconds and the verdict is risky because the securities exposure is " +
      "real and completely unresolved today";

    assert.ok(codePoints(long) > 280, "fixture must actually need clamping");

    const out = normalizeReply(long);
    assert.ok(codePoints(out) <= 280);
    assert.ok(codePoints(out) > 240, "clamp should not be overly aggressive");
    assert.ok(long.startsWith(out), "clamped text is a prefix of the original");
    assert.ok(!/\s$/.test(out), "no trailing whitespace");
    assert.ok(
      long[out.length] === " " || long[out.length] === undefined,
      "the cut lands on a word boundary",
    );
  });

  it("prefers the last sentence boundary when one sits past 60% of the limit", () => {
    const first =
      "@AtRealBen mapped every reported flock camera into a single searchable layer with " +
      "county filters, install dates, and a diff view so you can see exactly what went up " +
      "in your own county this week.";
    const second =
      "It runs entirely client side with no account and no tracking of any kind whatsoever, " +
      "which felt like the point.";
    const long = first + " " + second;

    assert.ok(codePoints(first) > 280 * 0.6, "the sentence must end past the 60% threshold");
    assert.ok(codePoints(first) < 280);
    assert.ok(codePoints(long) > 280, "fixture must actually need clamping");

    const out = normalizeReply(long);
    assert.equal(out, first);
    assert.ok(out.endsWith("."));
  });

  it("counts code points, not UTF-16 units, when clamping", () => {
    // Astral, non-pictographic characters: two UTF-16 units each, one code
    // point each. A UTF-16-based clamp would cut this roughly in half.
    const word = "\u{1D518}".repeat(4);
    const long = Array.from({ length: 70 }, () => word).join(" ");

    assert.equal(codePoints(long), 349);
    assert.equal(long.length, 629, "fixture is astral");

    const out = normalizeReply(long);
    assert.ok(codePoints(out) <= 280);
    assert.ok(codePoints(out) > 270, "a UTF-16 clamp would land near 140");
  });

  it("returns an empty string for empty input", () => {
    assert.equal(normalizeReply("   \n  "), "");
  });
});
