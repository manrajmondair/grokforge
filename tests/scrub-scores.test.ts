import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { stripScores } from "../apps/web/lib/scrub-scores.ts";

/**
 * The product carries no numeric scores, but runs stored before that rule
 * landed still do, and those blobs are immutable. These cases are the shapes
 * the old generator actually wrote.
 */
describe("stripScores", () => {
  it("cuts the score clause and leaves the reasoning intact", () => {
    const stored =
      "Your post seems sarcastic with the emoji so this is risky at 35/100.";
    assert.equal(
      stripScores(stored),
      "Your post seems sarcastic with the emoji so this is risky.",
    );
  });

  it("removes a bare score with no preposition", () => {
    assert.equal(stripScores("Demand looks thin 12/100."), "Demand looks thin.");
  });

  it("drops a label left orphaned by the cut", () => {
    assert.equal(stripScores("Worth building. Score: 88/100."), "Worth building.");
  });

  it("drops an orphaned label written without a separator", () => {
    assert.equal(stripScores("Worth building. Score 88/100."), "Worth building.");
  });

  it("keeps a bare 'score' that is a real word, not a label", () => {
    assert.equal(
      stripScores("Demand 20/100 and the feasibility score."),
      "Demand and the feasibility score.",
    );
  });

  it("never leaves a doubled full stop where a sentence was removed", () => {
    assert.ok(!stripScores("Worth building. Score: 88/100.").includes(".."));
  });

  it("leaves text without a score byte-identical", () => {
    const clean = "One developer could ship this in a weekend.";
    assert.equal(stripScores(clean), clean);
  });

  it("does not touch the 280-character budget or other ratios", () => {
    const text = "It fits in 240 / 280 characters and uses 3/4 of the width.";
    assert.equal(stripScores(text), text);
  });

  it("handles several scores in one reply", () => {
    assert.equal(
      stripScores("Demand 20/100 and feasibility 90/100 disagree."),
      "Demand and feasibility disagree.",
    );
  });

  it("never leaves a slash-100 behind, whatever the spacing", () => {
    for (const raw of ["risky at 35 / 100.", "rated 7/100", "scored 100/100!"]) {
      assert.ok(!stripScores(raw).includes("/100"), raw);
      assert.ok(!/\d\s*\/\s*100/.test(stripScores(raw)), raw);
    }
  });
});
